#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SUPPORTED_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.html']);
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git']);

// High-risk emojis known to render as tofu boxes on Windows/Chromium
const HIGH_RISK_CHARS = new Set(['\u{1F6F7}', '\u{1F4D6}']); // 🛷, 📖
const EXTENDED_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/gu;
const BACKDROP_FILTER_RE = /(?:^|[^\w-])(?:-webkit-)?backdrop-filter\s*:/i;
const INNER_HTML_INTERP_RE = /\.innerHTML\s*\+?=\s*`[^`]*\$\{/;

// Modernization checks for Roblox-style bright/mobile UI
const LEGACY_GLOSS_HEIGHT_RE = /\bheight\s*:\s*(3[5-9]|4\d|5[0-5])%/i;
const WHITE_OVERLAY_RE = /(?:rgba\(\s*255\s*,\s*255\s*,\s*255\b|#fff(?:fff)?\b)/i;
const DARK_SLATE_BG_PROP_RE =
  /^\s*(?:background(?:-color)?|--rbx-panel(?:-[\w-]+)?)\s*:[^;]*(?:#0f172a\b|#1e293b\b|#172033\b|rgba\(\s*(?:15\s*,\s*23\s*,\s*42|30\s*,\s*41\s*,\s*59|20\s*,\s*32\s*,\s*58)\b)/i;
const TOUCH_TARGET_SELECTOR_RE = /(?:^|[.\s>,+~])[^\s{]*(?:btn|close|toggle)(?:--[\w-]+)?$/i;
const SMALL_PX_DIM_RE = /^\s*(?:min-)?(?:width|height)\s*:\s*(\d+(?:\.\d+)?)px\b/i;

function parseArgs(argv) {
  let targetDir = 'src/ui';
  let strict = false;
  for (const arg of argv) {
    if (arg === '--strict') {
      strict = true;
    } else if (!arg.startsWith('-')) {
      targetDir = arg;
    }
  }
  return { targetDir, strict };
}

function collectFiles(dirPath, out = []) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, out);
    } else if (entry.isFile() && SUPPORTED_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(fullPath);
    }
  }
  return out;
}

function isExtendedAEmoji(cp) {
  return cp >= 0x1fa70 && cp <= 0x1faff;
}

/** Replace CSS comments with spaces while preserving line breaks for accurate line numbers. */
function stripCssCommentsPreserveLines(cssText) {
  return cssText.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\r\n]/g, ' '));
}

function scanLine(line, lineNum, ext, relPath, findings) {
  // 1. High-risk ZWJ sequences (e.g. 🐻‍❄️)
  if (line.includes('\u200D')) {
    findings.push({
      severity: 'ERROR',
      file: relPath,
      line: lineNum,
      rule: 'zwj-emoji',
      detail: 'Contains Unicode ZWJ (U+200D) emoji sequence prone to tofu rendering; replace with CSS/SVG icon.',
    });
  }

  // 2. High-risk vs general Extended_Pictographic emojis (ignores CJK \u4E00-\u9FFF)
  const highRiskFound = new Set();
  const generalFound = new Set();

  for (const match of line.matchAll(EXTENDED_PICTOGRAPHIC_RE)) {
    const ch = match[0];
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (isExtendedAEmoji(cp) || HIGH_RISK_CHARS.has(ch)) {
      highRiskFound.add(`${ch} (U+${cp.toString(16).toUpperCase()})`);
    } else {
      generalFound.add(`${ch} (U+${cp.toString(16).toUpperCase()})`);
    }
  }

  if (highRiskFound.size > 0) {
    findings.push({
      severity: 'ERROR',
      file: relPath,
      line: lineNum,
      rule: 'high-risk-emoji',
      detail: `High-risk emoji(s): ${[...highRiskFound].join(', ')} — replace with CSS badge or inline SVG.`,
    });
  }

  if (generalFound.size > 0) {
    findings.push({
      severity: 'WARN',
      file: relPath,
      line: lineNum,
      rule: 'emoji-in-ui',
      detail: `Emoji(s) in UI source: ${[...generalFound].join(', ')} — verify glyph coverage on target OS or convert to SVG/CSS.`,
    });
  }

  // 3. backdrop-filter in CSS
  if (ext === '.css' && BACKDROP_FILTER_RE.test(line)) {
    findings.push({
      severity: 'WARN',
      file: relPath,
      line: lineNum,
      rule: 'backdrop-filter',
      detail: 'Avoid backdrop-filter over WebGL canvas (GPU fill-rate cost and not directly portable to Roblox UI).',
    });
  }

  // 4. Universal dark Tailwind Slate panel/surface backgrounds in CSS
  if (ext === '.css' && DARK_SLATE_BG_PROP_RE.test(line)) {
    findings.push({
      severity: 'INFO',
      file: relPath,
      line: lineNum,
      rule: 'dark-slate-panel',
      detail:
        'Dark Tailwind Slate surface color; prefer light ice/cream panels with colored-ink borders in bright/comedy worlds.',
    });
  }

  // 5. Potential unescaped innerHTML template interpolation
  if (
    (ext === '.ts' || ext === '.tsx' || ext === '.js' || ext === '.jsx') &&
    INNER_HTML_INTERP_RE.test(line) &&
    !line.includes('escapeHtml')
  ) {
    findings.push({
      severity: 'INFO',
      file: relPath,
      line: lineNum,
      rule: 'innerhtml-interpolation',
      detail: 'Template interpolation assigned to innerHTML without escapeHtml on this line; verify no untrusted input.',
    });
  }
}

/** Detect legacy 35%-55% white gloss pseudo-elements and <44px interactive button targets in CSS blocks. */
function scanCssBlocks(cssLines, relPath, findings) {
  const stack = [];
  let pendingHeader = '';

  for (let i = 0; i < cssLines.length; i++) {
    const line = cssLines[i];
    const lineNum = i + 1;
    const trimmed = line.trim();

    if (!trimmed) continue;

    if (line.includes('{')) {
      const beforeBrace = line.slice(0, line.indexOf('{')).trim();
      const selector = `${pendingHeader} ${beforeBrace}`.trim();
      pendingHeader = '';
      stack.push({
        selector,
        isAtRule: selector.startsWith('@'),
        isPseudo: /::?(?:before|after)\b/i.test(selector),
        isTouchControl: !/::?(?:before|after)\b/i.test(selector) && TOUCH_TARGET_SELECTOR_RE.test(selector),
        glossHeightLine: null,
        glossHeightPct: null,
        hasWhiteOverlay: false,
        reportedSmallTouch: false,
      });
    } else if (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (!top.isAtRule) {
        if (top.isPseudo) {
          const heightMatch = line.match(LEGACY_GLOSS_HEIGHT_RE);
          if (heightMatch) {
            top.glossHeightLine = lineNum;
            top.glossHeightPct = heightMatch[1];
          }
          if (WHITE_OVERLAY_RE.test(line)) {
            top.hasWhiteOverlay = true;
          }
        }
        if (top.isTouchControl && !top.reportedSmallTouch) {
          const dimMatch = line.match(SMALL_PX_DIM_RE);
          if (dimMatch) {
            const px = Number.parseFloat(dimMatch[1]);
            const prop = line.split(':')[0].trim().toLowerCase();
            if (px > 0 && px < 44) {
              top.reportedSmallTouch = true;
              findings.push({
                severity: 'INFO',
                file: relPath,
                line: lineNum,
                rule: 'small-touch-target',
                detail: `${top.selector} sets ${prop}: ${px}px (<44px mobile touch floor); verify mobile hit area.`,
              });
            }
          }
        }
      }
    } else if (!line.includes('}')) {
      pendingHeader = `${pendingHeader} ${trimmed}`.trim();
    }

    if (line.includes('}')) {
      const closed = stack.pop();
      if (closed && closed.isPseudo && closed.glossHeightLine !== null && closed.hasWhiteOverlay) {
        findings.push({
          severity: 'WARN',
          file: relPath,
          line: closed.glossHeightLine,
          rule: 'legacy-plastic-gloss',
          detail: `${closed.selector} uses a ${closed.glossHeightPct}% white gloss bar; prefer a crisp 1.5px-2px top-edge rim highlight.`,
        });
      }
      pendingHeader = '';
    }
  }
}

function main() {
  const { targetDir, strict } = parseArgs(process.argv.slice(2));
  const resolvedTarget = path.resolve(process.cwd(), targetDir);

  if (!fs.existsSync(resolvedTarget)) {
    console.error(`[ui-hygiene] Target path not found: ${resolvedTarget}`);
    process.exit(1);
  }

  const stat = fs.statSync(resolvedTarget);
  const files = stat.isDirectory() ? collectFiles(resolvedTarget) : [resolvedTarget];
  const findings = [];

  for (const filePath of files) {
    const rawContent = fs.readFileSync(filePath, 'utf8');
    const ext = path.extname(filePath).toLowerCase();
    const scanText = ext === '.css' ? stripCssCommentsPreserveLines(rawContent) : rawContent;
    const lines = scanText.split(/\r?\n/);
    const relPath = path.relative(process.cwd(), filePath).replaceAll('\\', '/');

    for (let i = 0; i < lines.length; i++) {
      scanLine(lines[i], i + 1, ext, relPath, findings);
    }
    if (ext === '.css') {
      scanCssBlocks(lines, relPath, findings);
    }
  }

  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  const counts = { ERROR: 0, WARN: 0, INFO: 0 };
  const ruleCounts = new Map();
  for (const f of findings) {
    counts[f.severity]++;
    ruleCounts.set(f.rule, (ruleCounts.get(f.rule) ?? 0) + 1);
    console.log(`[${f.severity}] ${f.file}:${f.line} (${f.rule}) - ${f.detail}`);
  }

  const ruleSummary =
    ruleCounts.size > 0
      ? [...ruleCounts.entries()].map(([rule, count]) => `${rule}=${count}`).join(', ')
      : 'none';

  console.log('\n--- UI Hygiene Summary ---');
  console.log(`Files scanned: ${files.length}`);
  console.log(`ERROR: ${counts.ERROR} | WARN: ${counts.WARN} | INFO: ${counts.INFO}`);
  console.log(`Rules: ${ruleSummary}`);

  if (strict && counts.ERROR > 0) {
    process.exit(1);
  }
}

main();
