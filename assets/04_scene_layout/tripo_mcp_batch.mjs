#!/usr/bin/env node
/**
 * tripo_mcp_batch.mjs
 * Official OAuth 2.1 DCR + Streamable HTTP Tripo Studio MCP batch runner.
 * Stores tokens/state strictly in scratch dir; NEVER logs tokens, grant URLs, or signed URLs.
 *
 * Usage:
 *   node assets/04_scene_layout/tripo_mcp_batch.mjs login
 *   node assets/04_scene_layout/tripo_mcp_batch.mjs inspect-tools
 *   node assets/04_scene_layout/tripo_mcp_batch.mjs run [--only ASSET_ID] [--wave WAVE] [--limit N] [--concurrency 2]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import tls from 'node:tls';
import { execFile, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const CSV_PATH = path.join(ASSETS_DIR, '03_props', 'TRIPO3D_BATCH_SHEET.csv');
const INSPECT_SCRIPT = path.join(__dirname, 'inspect_glb.mjs');

const SCRATCH_DIR =
  'C:\\Users\\WIN10\\.gemini\\antigravity\\brain\\bb6d6767-1a2a-43cf-b7f5-d2004cca0c11\\scratch';
const GLTF_TRANSFORM_CMD = path.join(SCRATCH_DIR, 'gltf-tools', 'node_modules', '.bin', 'gltf-transform.cmd');
const TOKEN_PATH = path.join(SCRATCH_DIR, 'tripo_oauth_token.json');
const PENDING_AUTH_PATH = path.join(SCRATCH_DIR, 'tripo_oauth_pending.json');
const STATE_PATH = path.join(SCRATCH_DIR, 'tripo_mcp_state.json');

const MCP_URL = 'https://msapi.tripo3d.ai/mcp';
const RESOURCE_META_URL = 'https://msapi.tripo3d.ai/.well-known/oauth-protected-resource/mcp';
const OAUTH_META_URL = 'https://oauth.tripo3d.ai/.well-known/oauth-authorization-server';
const SCOPES = [
  'openid',
  'offline_access',
  'asset:read',
  'asset:download',
  'asset:upload',
  'asset:create',
  'asset:edit',
  'task:read',
  'task:cancel',
].join(' ');

const PROXY_URL = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || 'http://127.0.0.1:7897';

function b64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseCsvLine(line) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function loadBatchRows() {
  const raw = fs.readFileSync(CSV_PATH, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    obj.tripo_face_limit_tris = Number(obj.tripo_face_limit_tris);
    obj.albedo_px = Number(obj.albedo_px);
    return obj;
  });
}

function getTargetGlbPath(row) {
  return path.join(
    ASSETS_DIR,
    '03_props',
    row.zone_folder,
    row.asset_id,
    'model',
    `${row.asset_id}.glb`
  );
}

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text);
}

function openBrowserUrl(url) {
  execFile(
    'powershell.exe',
    ['-NoProfile', '-Command', `Start-Process '${url.replace(/'/g, "''")}'`],
    () => {}
  );
}

async function tryDeviceFlowLogin(authMeta, resource) {
  if (!authMeta.device_authorization_endpoint) {
    throw new Error('Server metadata lacks device_authorization_endpoint');
  }
  const regRes = await fetchJson(authMeta.registration_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: 'RollASnowball Tripo Batch Device',
      grant_types: ['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token'],
      response_types: [],
      token_endpoint_auth_method: 'none',
      scope: SCOPES,
    }),
  });

  const devRes = await fetchJson(authMeta.device_authorization_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: regRes.client_id,
      scope: SCOPES,
      resource,
    }).toString(),
  });

  const authUrl = devRes.verification_uri_complete || devRes.verification_uri;
  if (!devRes.device_code || !authUrl) {
    throw new Error('Device auth response missing device_code or verification_uri');
  }

  console.log('MODE=DEVICE_FLOW');
  console.log(`AUTH_URL=${authUrl}`);
  if (devRes.user_code) console.log(`USER_CODE=${devRes.user_code}`);
  openBrowserUrl(authUrl);

  let intervalSec = Math.max(5, Number(devRes.interval || 5));
  const deadline = Date.now() + Math.min(Number(devRes.expires_in || 300), 300) * 1000;

  while (Date.now() < deadline) {
    await sleep(intervalSec * 1000);
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: devRes.device_code,
      client_id: regRes.client_id,
      resource,
    });
    if (regRes.client_secret) body.set('client_secret', regRes.client_secret);

    const res = await fetch(authMeta.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const text = await res.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Unexpected non-JSON token response (HTTP ${res.status})`);
    }
    if (res.ok && data.access_token) {
      const expiresIn = Number(data.expires_in || 3600);
      saveJson(TOKEN_PATH, {
        access_token: data.access_token,
        refresh_token: data.refresh_token || null,
        token_type: data.token_type || 'Bearer',
        scope: data.scope || SCOPES,
        expires_at: Date.now() + expiresIn * 1000,
        client_id: regRes.client_id,
        client_secret: regRes.client_secret || null,
        token_endpoint: authMeta.token_endpoint,
        resource,
      });
      console.log('LOGIN_SUCCESS');
      return;
    }
    if (data.error === 'authorization_pending') {
      continue;
    }
    if (data.error === 'slow_down') {
      intervalSec += 5;
      continue;
    }
    throw new Error(`Device token error: ${data.error || res.status} ${data.error_description || ''}`);
  }
  throw new Error('Device authorization timed out');
}

async function exchangeAuthCode(pending, code) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: pending.redirect_uri,
    client_id: pending.client_id,
    code_verifier: pending.code_verifier,
    resource: pending.resource,
  });
  if (pending.client_secret) {
    body.set('client_secret', pending.client_secret);
  }
  const tokenRes = await fetchJson(pending.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const expiresIn = Number(tokenRes.expires_in || 3600);
  saveJson(TOKEN_PATH, {
    access_token: tokenRes.access_token,
    refresh_token: tokenRes.refresh_token || null,
    token_type: tokenRes.token_type || 'Bearer',
    scope: tokenRes.scope || SCOPES,
    expires_at: Date.now() + expiresIn * 1000,
    client_id: pending.client_id,
    client_secret: pending.client_secret || null,
    token_endpoint: pending.token_endpoint,
    resource: pending.resource,
  });
  if (fs.existsSync(PENDING_AUTH_PATH)) {
    fs.unlinkSync(PENDING_AUTH_PATH);
  }
  console.log('LOGIN_SUCCESS');
}

async function cmdExchange(args) {
  const rawInput = (args[0] || '').trim();
  if (!rawInput) {
    throw new Error('Usage: node tripo_mcp_batch.mjs exchange <callbackUrlOrCode>');
  }
  const pending = loadJson(PENDING_AUTH_PATH, null);
  if (!pending || !pending.code_verifier || !pending.client_id) {
    throw new Error(`Missing pending OAuth state at ${PENDING_AUTH_PATH}. Run login first.`);
  }
  let code = rawInput;
  if (rawInput.includes('://') || rawInput.includes('code=')) {
    const parsedUrl = new URL(rawInput.startsWith('http') ? rawInput : `http://localhost/callback?${rawInput.replace(/^\?/, '')}`);
    const err = parsedUrl.searchParams.get('error');
    if (err) {
      throw new Error(`OAuth callback returned error: ${err} ${parsedUrl.searchParams.get('error_description') || ''}`);
    }
    const urlState = parsedUrl.searchParams.get('state');
    if (urlState && pending.state && urlState !== pending.state) {
      throw new Error('OAuth callback state mismatch');
    }
    code = parsedUrl.searchParams.get('code') || '';
  }
  if (!code) {
    throw new Error('Could not extract authorization code from input');
  }
  await exchangeAuthCode(pending, code);
}

async function cmdLogin() {
  const resourceMeta = await fetchJson(RESOURCE_META_URL);
  const resource = resourceMeta.resource || MCP_URL;
  const authServerUrl = resourceMeta.authorization_servers?.[0]
    ? `${resourceMeta.authorization_servers[0].replace(/\/$/, '')}/.well-known/oauth-authorization-server`
    : OAUTH_META_URL;
  const authMeta = await fetchJson(authServerUrl);

  try {
    await tryDeviceFlowLogin(authMeta, resource);
    return;
  } catch (devErr) {
    console.log(`DEVICE_FLOW_UNAVAILABLE: ${devErr.message}`);
  }

  let codeResolve;
  let codeReject;
  const codePromise = new Promise((res, rej) => {
    codeResolve = res;
    codeReject = rej;
  });

  const expectedState = b64Url(crypto.randomBytes(24));
  const codeVerifier = b64Url(crypto.randomBytes(48));
  const codeChallenge = b64Url(crypto.createHash('sha256').update(codeVerifier).digest());

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    console.log(`[CALLBACK_HIT] pathname=${reqUrl.pathname}`);
    if (reqUrl.pathname !== '/callback') {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const err = reqUrl.searchParams.get('error');
    const errDesc = reqUrl.searchParams.get('error_description');
    const code = reqUrl.searchParams.get('code');
    const state = reqUrl.searchParams.get('state');

    if (err) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h2>授权失败: ${err}</h2><p>${errDesc || ''}</p>`);
      codeReject(new Error(`OAuth error: ${err} ${errDesc || ''}`));
      return;
    }
    if (!code || state !== expectedState) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2>Invalid state or missing code</h2>');
      codeReject(new Error('OAuth callback state mismatch or missing code'));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      '<!doctype html><html><meta charset="utf-8"><body style="font-family:sans-serif;padding:40px;text-align:center;"><h2>Tripo Studio MCP 授权成功！</h2><p>可以关闭此页面，回到工作区继续。</p></body></html>'
    );
    codeResolve(code);
  });

  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const redirectUri = `http://localhost:${port}/callback`;

  try {
    const regRes = await fetchJson(authMeta.registration_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'RollASnowball Tripo Batch',
        redirect_uris: [redirectUri],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: SCOPES,
      }),
    });

    const pending = {
      client_id: regRes.client_id,
      client_secret: regRes.client_secret || null,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
      state: expectedState,
      token_endpoint: authMeta.token_endpoint,
      resource,
    };
    saveJson(PENDING_AUTH_PATH, pending);

    const authUrlObj = new URL(authMeta.authorization_endpoint);
    authUrlObj.searchParams.set('response_type', 'code');
    authUrlObj.searchParams.set('client_id', regRes.client_id);
    authUrlObj.searchParams.set('redirect_uri', redirectUri);
    authUrlObj.searchParams.set('scope', SCOPES);
    authUrlObj.searchParams.set('state', expectedState);
    authUrlObj.searchParams.set('code_challenge', codeChallenge);
    authUrlObj.searchParams.set('code_challenge_method', 'S256');
    authUrlObj.searchParams.set('resource', resource);

    const authUrl = authUrlObj.toString();
    console.log('MODE=AUTH_CODE');
    console.log(`AUTH_URL=${authUrl}`);
    openBrowserUrl(authUrl);

    const timer = setTimeout(() => {
      codeReject(new Error('OAuth login timed out after 300 seconds'));
    }, 300000);

    const code = await codePromise;
    clearTimeout(timer);

    await exchangeAuthCode(pending, code);
  } finally {
    server.close();
  }
}

async function getValidAccessToken(forceRefresh = false) {
  const tok = loadJson(TOKEN_PATH, null);
  if (!tok || !tok.access_token) {
    throw new Error(`Not logged in. Missing token file at ${TOKEN_PATH}. Run login first.`);
  }
  const needsRefresh = forceRefresh || (tok.expires_at && Date.now() > tok.expires_at - 60000);
  if (!needsRefresh) return tok.access_token;

  if (!tok.refresh_token) {
    throw new Error('Access token expired and no refresh_token available. Run login again.');
  }
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: tok.refresh_token,
    client_id: tok.client_id,
    resource: tok.resource || MCP_URL,
  });
  if (tok.client_secret) body.set('client_secret', tok.client_secret);

  const refreshed = await fetchJson(tok.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const expiresIn = Number(refreshed.expires_in || 3600);
  tok.access_token = refreshed.access_token;
  if (refreshed.refresh_token) tok.refresh_token = refreshed.refresh_token;
  tok.expires_at = Date.now() + expiresIn * 1000;
  saveJson(TOKEN_PATH, tok);
  return tok.access_token;
}

class McpClient {
  constructor() {
    this.sessionId = null;
    this.nextId = 1;
  }

  async rawRequest(payload, isNotification = false, retryAuth = true) {
    const token = await getValidAccessToken(false);
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${token}`,
    };
    if (this.sessionId) {
      headers['Mcp-Session-Id'] = this.sessionId;
    }

    let res;
    try {
      res = await fetch(MCP_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
    } catch (err) {
      const cause = err?.cause ? ` (${err.cause.code || err.cause.message || err.cause})` : '';
      throw new Error(`MCP request failed: ${err.message}${cause}`);
    }

    if (res.status === 401 && retryAuth) {
      await getValidAccessToken(true);
      return this.rawRequest(payload, isNotification, false);
    }

    const newSid = res.headers.get('mcp-session-id');
    if (newSid) this.sessionId = newSid;

    if (isNotification && (res.status === 202 || res.status === 204 || res.status === 200)) {
      return null;
    }

    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`MCP HTTP ${res.status}: ${text.slice(0, 400)}`);
    }
    if (!text.trim()) return null;

    if (contentType.includes('text/event-stream')) {
      const frames = [];
      for (const line of text.split(/\r?\n/)) {
        if (line.startsWith('data:')) {
          const dataStr = line.slice(5).trim();
          if (dataStr) {
            try {
              frames.push(JSON.parse(dataStr));
            } catch {
              // ignore keepalive comments/non-JSON
            }
          }
        }
      }
      const match = frames.find((f) => f.id === payload.id) || frames[frames.length - 1];
      if (!match) throw new Error(`No JSON-RPC payload in SSE response: ${text.slice(0, 300)}`);
      if (match.error) throw new Error(`MCP error ${match.error.code}: ${match.error.message}`);
      return match.result;
    }

    const parsed = JSON.parse(text);
    const msg = Array.isArray(parsed)
      ? parsed.find((m) => m.id === payload.id) || parsed[0]
      : parsed;
    if (msg?.error) throw new Error(`MCP error ${msg.error.code}: ${msg.error.message}`);
    return msg?.result;
  }

  async initialize() {
    const res = await this.rawRequest({
      jsonrpc: '2.0',
      id: this.nextId++,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'RollASnowball-Tripo-Batch', version: '1.0.0' },
      },
    });
    await this.rawRequest(
      {
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      },
      true
    );
    return res;
  }

  async listTools() {
    const tools = [];
    let cursor;
    do {
      const result = await this.rawRequest({
        jsonrpc: '2.0',
        id: this.nextId++,
        method: 'tools/list',
        params: cursor ? { cursor } : {},
      });
      tools.push(...(result.tools || []));
      cursor = result.nextCursor;
    } while (cursor);
    return tools;
  }

  async callTool(name, args) {
    const result = await this.rawRequest({
      jsonrpc: '2.0',
      id: this.nextId++,
      method: 'tools/call',
      params: { name, arguments: args },
    });
    const textParts = (result?.content || [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text);
    let data = result?.structuredContent ?? null;
    if (!data && textParts.length > 0) {
      const joined = textParts.join('\n').trim();
      try {
        data = JSON.parse(joined);
      } catch {
        data = { rawText: joined };
      }
    }
    if (result?.isError) {
      throw new Error(
        `Tool ${name} error: ${typeof data === 'string' ? data : JSON.stringify(data).slice(0, 400)}`
      );
    }
    return data;
  }
}

async function cmdInspectTools() {
  const client = new McpClient();
  const initRes = await client.initialize();
  console.log('SERVER_INFO:', JSON.stringify(initRes?.serverInfo || {}));
  if (initRes?.instructions) {
    console.log('INSTRUCTIONS:', initRes.instructions.slice(0, 500));
  }
  const tools = await client.listTools();
  console.log(`TOTAL_TOOLS: ${tools.length}`);
  for (const t of tools) {
    console.log(`\n=== ${t.name} ===`);
    if (t.description) console.log(t.description.slice(0, 300));
    console.log(JSON.stringify(t.inputSchema, null, 2));
  }
}

const dohCache = new Map();
const dohInFlight = new Map();

function queryDirectAliDns(hostname) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: '223.5.5.5',
        port: 443,
        path: `/resolve?name=${encodeURIComponent(hostname)}&type=1`,
        method: 'GET',
        headers: { Host: 'dns.alidns.com', Accept: 'application/dns-json' },
        servername: 'dns.alidns.com',
        rejectUnauthorized: true,
        timeout: 6000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          if (res.statusCode !== 200) {
            reject(new Error(`AliDNS HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('AliDNS timed out')));
    req.on('error', reject);
    req.end();
  });
}

async function resolveViaDoH(hostname) {
  const cached = dohCache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.ips;
  }
  if (dohInFlight.has(hostname)) {
    return dohInFlight.get(hostname);
  }
  const promise = (async () => {
    const providers = [
      async () => {
        const res = await fetch(
          `https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=A`,
          { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) throw new Error(`dns.google HTTP ${res.status}`);
        return res.json();
      },
      () => queryDirectAliDns(hostname),
      async () => {
        const res = await fetch(
          `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`,
          { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) throw new Error(`cloudflare-dns HTTP ${res.status}`);
        return res.json();
      },
    ];
    const errs = [];
    for (const query of providers) {
      try {
        const data = await query();
        const ips = (data.Answer || [])
          .filter((a) => a.type === 1 && /^\d+\.\d+\.\d+\.\d+$/.test(a.data))
          .map((a) => a.data);
        if (ips.length > 0) {
          dohCache.set(hostname, { ips, expiresAt: Date.now() + 5 * 60 * 1000 });
          return ips;
        }
        errs.push('no A record');
      } catch (e) {
        errs.push(e.message);
      }
    }
    throw new Error(`All DoH queries failed for ${hostname}: ${errs.join(' | ')}`);
  })();
  dohInFlight.set(hostname, promise);
  try {
    return await promise;
  } finally {
    dohInFlight.delete(hostname);
  }
}

function buildFinalHeaders(parsed, headers, body) {
  const finalHeaders = { ...(headers || {}) };
  if (!Object.keys(finalHeaders).some((k) => k.toLowerCase() === 'host')) {
    finalHeaders.Host = parsed.host;
  }
  if (body && !Object.keys(finalHeaders).some((k) => k.toLowerCase() === 'content-length')) {
    finalHeaders['Content-Length'] = String(body.length);
  }
  return finalHeaders;
}

function executeHttpsRequest({ hostIp, customSocket, parsed, method, headers, body, outputPath }) {
  return new Promise((resolve, reject) => {
    const port = Number(parsed.port || 443);
    const reqOpts = {
      host: hostIp,
      port,
      servername: parsed.hostname,
      rejectUnauthorized: true,
      method,
      path: `${parsed.pathname}${parsed.search}`,
      headers: buildFinalHeaders(parsed, headers, body),
      timeout: 120000,
    };
    if (customSocket) {
      reqOpts.createConnection = () => customSocket;
    }

    const req = https.request(reqOpts, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400) {
        res.resume();
        reject(new Error(`Unexpected redirect HTTP ${res.statusCode}`));
        return;
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          reject(new Error(`HTTP ${res.statusCode}: ${Buffer.concat(chunks).toString('utf8').slice(0, 250)}`));
        });
        return;
      }
      if (outputPath) {
        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
        const ws = fs.createWriteStream(outputPath);
        res.pipe(ws);
        ws.on('finish', () => ws.close(() => resolve()));
        ws.on('error', (err) => {
          try { fs.unlinkSync(outputPath); } catch {}
          reject(err);
        });
        res.on('error', (err) => {
          ws.destroy();
          reject(err);
        });
      } else {
        res.resume();
        res.on('end', () => resolve());
      }
    });

    req.on('timeout', () => {
      req.destroy(new Error('HTTPS request timed out'));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function httpsRequestViaDirectDoH({ url, method, headers, body, outputPath }) {
  const parsed = new URL(url);
  const ips = await resolveViaDoH(parsed.hostname);
  let lastErr;
  for (let i = 0; i < Math.min(ips.length, 2); i++) {
    try {
      return await executeHttpsRequest({
        hostIp: ips[i],
        parsed,
        method,
        headers,
        body,
        outputPath,
      });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function openProxyTlsSocket(parsed) {
  return new Promise((resolve, reject) => {
    const proxy = new URL(PROXY_URL);
    const port = Number(parsed.port || 443);
    const connectReq = http.request({
      host: proxy.hostname,
      port: Number(proxy.port || 7897),
      method: 'CONNECT',
      path: `${parsed.hostname}:${port}`,
      timeout: 30000,
    });
    connectReq.on('connect', (res, sock) => {
      if (res.statusCode !== 200) {
        sock.destroy();
        reject(new Error(`Proxy CONNECT HTTP ${res.statusCode}`));
        return;
      }
      const tlsSock = tls.connect({
        socket: sock,
        servername: parsed.hostname,
        rejectUnauthorized: true,
      });
      tlsSock.once('secureConnect', () => resolve(tlsSock));
      tlsSock.once('error', reject);
    });
    connectReq.on('timeout', () => {
      connectReq.destroy(new Error('Proxy CONNECT timed out'));
    });
    connectReq.on('error', reject);
    connectReq.end();
  });
}

async function httpsRequestViaProxy({ url, method, headers, body, outputPath }) {
  if (!PROXY_URL) throw new Error('No PROXY_URL configured');
  const parsed = new URL(url);
  const tlsSock = await openProxyTlsSocket(parsed);
  return executeHttpsRequest({
    hostIp: parsed.hostname,
    customSocket: tlsSock,
    parsed,
    method,
    headers,
    body,
    outputPath,
  });
}

async function transferHttps({ url, method, headers, body = null, outputPath = null }) {
  const host = new URL(url).hostname;
  const preferDirect = host.endsWith('.amazonaws.com') || host === 'amazonaws.com';
  const fns = preferDirect
    ? [() => httpsRequestViaDirectDoH({ url, method, headers, body, outputPath }), () => httpsRequestViaProxy({ url, method, headers, body, outputPath })]
    : [() => httpsRequestViaProxy({ url, method, headers, body, outputPath }), () => httpsRequestViaDirectDoH({ url, method, headers, body, outputPath })];
  const errs = [];
  for (const fn of fns) {
    try {
      return await fn();
    } catch (err) {
      errs.push(err.message);
    }
  }
  throw new Error(`HTTPS ${method} failed (${host}): ${errs.join(' | ')}`);
}

async function uploadLocalPng(client, pngPath) {
  const bytes = fs.readFileSync(pngPath);
  const grantResp = await client.callTool('tripo_create_image_upload_grant', {
    content_type: 'image/png',
    size_bytes: bytes.length,
  });
  const grant = grantResp.upload_grant || grantResp;
  const uploadUrl = grant.upload_url;
  const objectKey = grant.object_key;
  const reqHeaders = { ...(grant.required_headers || {}) };
  if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-type')) {
    reqHeaders['Content-Type'] = 'image/png';
  }
  if (!uploadUrl || !objectKey) {
    throw new Error('Upload grant response missing upload_url or object_key');
  }
  await transferHttps({ url: uploadUrl, method: 'PUT', headers: reqHeaders, body: bytes });
  return objectKey;
}

async function downloadViaCurl(signedUrl, outputPath) {
  await transferHttps({ url: signedUrl, method: 'GET', headers: {}, outputPath });
}

function readGlbExtensions(glbPath) {
  try {
    const buf = fs.readFileSync(glbPath);
    if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'glTF') return { used: [], required: [] };
    const chunkLen = buf.readUInt32LE(12);
    const chunkType = buf.readUInt32LE(16);
    if (chunkType !== 0x4e4f534a || 20 + chunkLen > buf.length) return { used: [], required: [] };
    const gltf = JSON.parse(buf.subarray(20, 20 + chunkLen).toString('utf8'));
    return {
      used: gltf.extensionsUsed || [],
      required: gltf.extensionsRequired || [],
    };
  } catch {
    return { used: [], required: [] };
  }
}

function inspectGlbSummary(glbPath) {
  const out = execFileSync(process.execPath, [INSPECT_SCRIPT, glbPath], { encoding: 'utf8' });
  const triMatch = out.match(/Triangles\s*:\s*(\d+)/);
  const vertMatch = out.match(/Vertices\s*:\s*(\d+)/);
  const sizeMatch = out.match(/Size\s*:\s*\d+ bytes \(([\d.]+) MB\)/);
  const texMatch = out.match(/Textures\s*:\s*(\d+)/);
  const resultMatch = out.match(/RESULT:\s*(\w+)/);
  const ext = readGlbExtensions(glbPath);
  return {
    tris: triMatch ? Number(triMatch[1]) : 0,
    verts: vertMatch ? Number(vertMatch[1]) : 0,
    mb: sizeMatch ? sizeMatch[1] : '?',
    textures: texMatch ? Number(texMatch[1]) : 0,
    result: resultMatch ? resultMatch[1] : 'FAIL',
    extensionsUsed: ext.used,
    extensionsRequired: ext.required,
  };
}

function isTerminal(status) {
  return ['succeeded', 'success', 'failed', 'error', 'cancelled', 'canceled'].includes(
    String(status || '').toLowerCase()
  );
}

function isSuccess(status) {
  return ['succeeded', 'success'].includes(String(status || '').toLowerCase());
}

async function callToolWithRetry(client, name, args) {
  const maxAttempts = 8;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await client.callTool(name, args);
    } catch (err) {
      const msg = String(err?.message || err);
      const retryable = /concurrency|slot|rate|limit|429|busy/i.test(msg);
      if (!retryable || attempt === maxAttempts) {
        throw err;
      }
      console.log(`[RETRY ${attempt}/${maxAttempts}] ${name} waiting 15s (${msg.slice(0, 120)})`);
      await sleep(15000);
    }
  }
}

async function processAsset(client, row, state, saveStateFn, faceOverride = null) {
  const id = row.asset_id;
  const targetGlb = getTargetGlbPath(row);
  if (fs.existsSync(targetGlb) && fs.statSync(targetGlb).size > 0 && !faceOverride) {
    return { id, skipped: true };
  }

  state[id] = state[id] || {};
  const entry = state[id];
  const faceLimit = faceOverride ?? Math.min(row.tripo_face_limit_tris, 19500);
  const viewsDir = path.join(ASSETS_DIR, '03_props', row.zone_folder, id, 'views_8dir');

  // 1. Upload 4 views if no model_task_id yet (or if faceOverride requests fresh run)
  if (faceOverride || !entry.model_task_id) {
    const viewKeys = {};
    const slotMap = [
      ['front', '000_front.png'],
      ['left', '270_left.png'],
      ['right', '090_right.png'],
      ['back', '180_back.png'],
    ];
    for (const [slot, file] of slotMap) {
      const fullPath = path.join(viewsDir, file);
      if (!fs.existsSync(fullPath)) throw new Error(`Missing view: ${fullPath}`);
      viewKeys[slot] = await uploadLocalPng(client, fullPath);
    }

    const genKey = entry.gen_idempotency_key && !faceOverride
      ? entry.gen_idempotency_key
      : `${id}-gen-${crypto.randomUUID()}`;
    entry.gen_idempotency_key = genKey;
    saveStateFn();

    const genResp = await callToolWithRetry(client, 'tripo_multiview_to_model', {
      front: viewKeys.front,
      left: viewKeys.left,
      right: viewKeys.right,
      back: viewKeys.back,
      family: 'hd',
      model_version: 'v3.5-20261108',
      geometry_quality: 'detailed',
      face_limit: faceLimit,
      texture: true,
      pbr: false,
      delight: false,
      texture_quality: 'standard',
      idempotency_key: genKey,
    });
    const taskId = genResp.task_id || genResp.task?.task_id;
    if (!taskId) throw new Error(`Missing task_id from multiview_to_model: ${JSON.stringify(genResp)}`);
    entry.model_task_id = taskId;
    saveStateFn();
    console.log(`[SUBMIT] ${id} | task=${taskId} | face_limit=${faceLimit}`);
  }

  // 2. Poll model task
  if (faceOverride || !entry.model_id) {
    const start = Date.now();
    while (true) {
      const tResp = await client.callTool('tripo_get_model_task', {
        task_id: entry.model_task_id,
      });
      const task = tResp.task || tResp;
      const status = task.status;
      if (isTerminal(status)) {
        if (!isSuccess(status)) {
          throw new Error(`Model task failed for ${id}: ${JSON.stringify(task).slice(0, 300)}`);
        }
        const modelIds = task.model_ids || task.result?.model_ids || (task.model_id ? [task.model_id] : []);
        if (!modelIds.length) {
          throw new Error(`Succeeded model task has no model_ids for ${id}`);
        }
        entry.model_id = modelIds[0];
        saveStateFn();
        break;
      }
      if (Date.now() - start > 600000) {
        throw new Error(`Timed out waiting for model task ${entry.model_task_id}`);
      }
      await sleep(5000);
    }
  }

  // 3. Submit export task if no export_id yet
  if (faceOverride || !entry.export_id) {
    const expKey = entry.exp_idempotency_key && !faceOverride
      ? entry.exp_idempotency_key
      : `${id}-exp-${crypto.randomUUID()}`;
    entry.exp_idempotency_key = expKey;
    saveStateFn();

    const expResp = await callToolWithRetry(client, 'tripo_export_model', {
      source_model_id: entry.model_id,
      format: 'glb',
      name: id,
      texture_size: row.albedo_px === 512 ? 512 : 1024,
      idempotency_key: expKey,
    });
    const expTaskId = expResp.task_id || expResp.task?.task_id;
    if (!expTaskId) {
      if (expResp.export_id) {
        entry.export_id = expResp.export_id;
      } else {
        throw new Error(`Missing export task_id for ${id}: ${JSON.stringify(expResp)}`);
      }
    } else {
      const start = Date.now();
      while (true) {
        const tResp = await client.callTool('tripo_get_model_task', { task_id: expTaskId });
        const task = tResp.task || tResp;
        if (isTerminal(task.status)) {
          if (!isSuccess(task.status)) {
            throw new Error(`Export task failed for ${id}: ${JSON.stringify(task).slice(0, 300)}`);
          }
          entry.export_id = task.export_id || task.result?.export_id;
          if (!entry.export_id) {
            throw new Error(`Export task succeeded with no export_id for ${id}`);
          }
          saveStateFn();
          break;
        }
        if (Date.now() - start > 300000) {
          throw new Error(`Timed out waiting for export task ${expTaskId}`);
        }
        await sleep(3000);
      }
    }
  }

  // 4. Get export download URL and download via HTTP/2 curl
  const expAsset = await client.callTool('tripo_get_model_export', {
    export_id: entry.export_id,
  });
  const dlUrl = expAsset.download_url || expAsset.export?.download_url;
  if (!dlUrl) {
    throw new Error(`No download_url for export ${entry.export_id}`);
  }
  await downloadViaCurl(dlUrl, targetGlb);

  // 4b. Decode Meshopt / quantization extensions for Roblox Studio compatibility
  const preExt = readGlbExtensions(targetGlb);
  if (
    preExt.required.length > 0 ||
    preExt.used.includes('EXT_meshopt_compression') ||
    preExt.used.includes('KHR_mesh_quantization')
  ) {
    const rawTmp = `${targetGlb}.meshopt.tmp.glb`;
    fs.renameSync(targetGlb, rawTmp);
    try {
      execFileSync('cmd.exe', ['/c', GLTF_TRANSFORM_CMD, 'dequantize', rawTmp, targetGlb], {
        stdio: 'pipe',
      });
    } finally {
      if (fs.existsSync(rawTmp)) {
        try { fs.unlinkSync(rawTmp); } catch {}
      }
    }
  }

  // 5. Inspect GLB
  const summary = inspectGlbSummary(targetGlb);
  if (summary.result !== 'PASS' || summary.textures === 0 || summary.extensionsRequired.length > 0) {
    throw new Error(
      `inspect_glb failed for ${id}: result=${summary.result}, tris=${summary.tris}, textures=${summary.textures}, extReq=[${summary.extensionsRequired.join(',')}]`
    );
  }
  console.log(
    `[PASS] ${id} | tris=${summary.tris} | verts=${summary.verts} | size=${summary.mb} MB | textures=${summary.textures} | extReq=[${summary.extensionsRequired.join(',')}] | extUsed=[${summary.extensionsUsed.join(',')}]`
  );
  return { id, ...summary };
}

async function cmdRun(args) {
  let onlyId = null;
  let waveFilter = null;
  let limit = Infinity;
  let concurrency = 2;
  let faceOverride = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--only') onlyId = args[++i];
    else if (args[i] === '--wave') waveFilter = args[++i];
    else if (args[i] === '--limit') limit = Number(args[++i]);
    else if (args[i] === '--concurrency') concurrency = Math.max(1, Number(args[++i]));
    else if (args[i] === '--faces') faceOverride = Number(args[++i]);
  }

  const rows = loadBatchRows().filter((r) => {
    if (onlyId) return r.asset_id === onlyId;
    if (waveFilter && r.wave !== waveFilter) return false;
    const target = getTargetGlbPath(r);
    return !(fs.existsSync(target) && fs.statSync(target).size > 0);
  }).slice(0, limit);

  if (rows.length === 0) {
    console.log('Nothing to process (0 matching remaining assets).');
    return;
  }

  const state = loadJson(STATE_PATH, {});
  const saveStateFn = () => saveJson(STATE_PATH, state);

  const client = new McpClient();
  await client.initialize();

  console.log(`Queueing ${rows.length} assets with concurrency=${concurrency}...`);
  let idx = 0;
  const failures = [];

  async function worker() {
    while (idx < rows.length) {
      const row = rows[idx++];
      try {
        await processAsset(client, row, state, saveStateFn, faceOverride);
      } catch (err) {
        console.error(`[FAIL] ${row.asset_id}: ${err.message}`);
        failures.push({ id: row.asset_id, error: err.message });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, () => worker()));

  if (failures.length > 0) {
    console.error(`\nCompleted with ${failures.length} failure(s).`);
    process.exit(1);
  }
  console.log(`\nBatch completed cleanly (${rows.length} processed).`);
}

const [, , cmd, ...rest] = process.argv;
if (cmd === 'login') {
  cmdLogin().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
} else if (cmd === 'exchange') {
  cmdExchange(rest).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
} else if (cmd === 'inspect-tools') {
  cmdInspectTools().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
} else if (cmd === 'run') {
  cmdRun(rest).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
} else {
  console.error('Usage: node tripo_mcp_batch.mjs <login|exchange|inspect-tools|run>');
  process.exit(1);
}
