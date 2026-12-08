import * as THREE from 'three';
import type { WorldId } from '../shared/types';

export interface SkyDomeHandle {
  readonly root: THREE.Group;
  update(
    dt: number,
    cameraPos: THREE.Vector3,
    topColor: string,
    midColor: string,
    bottomColor: string,
    activeWorldId: WorldId
  ): void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uTopColor;
uniform vec3 uMidColor;
uniform vec3 uBottomColor;
uniform vec3 uGlowColor;
uniform float uGlowStrength;
varying vec3 vWorldDir;

void main() {
  float h = vWorldDir.y;
  float lowerMix = smoothstep(-0.08, 0.24, h);
  float upperMix = smoothstep(0.22, 0.82, h);

  vec3 col = mix(uBottomColor, uMidColor, lowerMix);
  col = mix(col, uTopColor, upperMix);

  // Soft horizon glow band so sky blends brightly with distance fog
  float horizonBand = exp(-abs(h - 0.03) * 10.0) * uGlowStrength;
  col += uGlowColor * horizonBand;

  gl_FragColor = vec4(col, 1.0);
}
`;

const AURORA_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uPhase;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 pos = position;
  pos.y += sin(pos.x * 0.025 + uTime * 0.9 + uPhase) * 14.0;
  pos.z += cos(pos.x * 0.018 + uTime * 0.7 + uPhase) * 18.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
void main() {
  float edgeFade = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
  float vertFade = sin(vUv.y * 3.14159265);
  float shimmer = 0.68 + 0.32 * sin(vUv.x * 18.0 - uTime * 1.4);
  vec3 col = mix(uColorA, uColorB, vUv.y * 0.75 + 0.25 * sin(vUv.x * 6.0 + uTime * 0.5));
  gl_FragColor = vec4(col, edgeFade * vertFade * shimmer * uOpacity);
}
`;

interface CloudMeta {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  scale: number;
}

interface LanternMeta {
  angle: number;
  radius: number;
  yOffset: number;
  speedY: number;
  swayPhase: number;
  scale: number;
}

const CLOUD_PUFF_OFFSETS: ReadonlyArray<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [
  { x: 0, y: 0, z: 0, sx: 14, sy: 7.5, sz: 10 },
  { x: -10, y: -1.2, z: 1.5, sx: 10, sy: 6.0, sz: 8.5 },
  { x: 10.5, y: -1.5, z: -1.2, sx: 9.5, sy: 5.8, sz: 8.0 },
];

const BIOME_CLOUD_COLORS: Record<WorldId, string> = {
  w1: '#ffffff',
  plaza: '#fffaf0',
  w2: '#fffdf5',
  w3: '#e9d5ff',
  w4: '#fde68a',
};

const BIOME_GLOW_COLORS: Record<WorldId, string> = {
  w1: '#bae6fd',
  plaza: '#fde68a',
  w2: '#fef08a',
  w3: '#f0abfc',
  w4: '#fb923c',
};

/**
 * 构建 3-Stop 渐变天空穹顶 + 低模蓬松云朵 + 4 大生态天象奇观（0-GC 运行期更新）。
 */
export function createSkyDome(): SkyDomeHandle {
  const root = new THREE.Group();
  root.name = 'sky_dome_root';

  // --------------------------------------------------------------------------
  // 1. 3-Stop 渐变天空穹顶球 (r = 820m, BackSide, depthWrite = false)
  // --------------------------------------------------------------------------
  const currentTop = new THREE.Color('#1d4ed8');
  const currentMid = new THREE.Color('#60a5fa');
  const currentBottom = new THREE.Color('#e0f2fe');
  const currentGlow = new THREE.Color('#bae6fd');

  const targetTop = new THREE.Color('#1d4ed8');
  const targetMid = new THREE.Color('#60a5fa');
  const targetBottom = new THREE.Color('#e0f2fe');
  const targetGlow = new THREE.Color('#bae6fd');

  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms: {
      uTopColor: { value: currentTop },
      uMidColor: { value: currentMid },
      uBottomColor: { value: currentBottom },
      uGlowColor: { value: currentGlow },
      uGlowStrength: { value: 0.28 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(820, 28, 20), skyMat);
  domeMesh.name = 'sky_gradient_dome';
  domeMesh.frustumCulled = false;
  domeMesh.renderOrder = -100;
  root.add(domeMesh);

  // --------------------------------------------------------------------------
  // 2. 20 朵共享几何体低模蓬松飘浮云朵 (单次 InstancedMesh Draw Call)
  // --------------------------------------------------------------------------
  const CLOUD_COUNT = 20;
  const PUFFS_PER_CLOUD = CLOUD_PUFF_OFFSETS.length;
  const puffGeo = new THREE.IcosahedronGeometry(1, 0);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.9,
    fog: false,
    depthWrite: false,
  });
  const cloudTargetColor = new THREE.Color('#ffffff');

  const cloudInstances = new THREE.InstancedMesh(
    puffGeo,
    cloudMat,
    CLOUD_COUNT * PUFFS_PER_CLOUD
  );
  cloudInstances.name = 'sky_puffy_clouds';
  cloudInstances.frustumCulled = false;
  cloudInstances.renderOrder = -90;
  root.add(cloudInstances);

  const cloudMetas: CloudMeta[] = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    cloudMetas.push({
      angle: (i / CLOUD_COUNT) * Math.PI * 2 + (i % 3) * 0.14,
      radius: 280 + (i % 4) * 55,
      y: 102 + (i % 5) * 14,
      speed: 0.008 + (i % 3) * 0.004,
      scale: 0.85 + (i % 4) * 0.22,
    });
  }

  // --------------------------------------------------------------------------
  // 3. 4 大生态专属天象奇观（fog: false 保证远空清晰，跨区平滑渐显）
  // --------------------------------------------------------------------------

  // 3A. W1 / Plaza：极光双飘带 + 冬日暖阳
  const w1Group = new THREE.Group();
  w1Group.name = 'celestial_w1_aurora_sun';

  const winterSunMat = new THREE.MeshBasicMaterial({ color: '#fff7ed', fog: false });
  const winterSun = new THREE.Mesh(new THREE.IcosahedronGeometry(24, 1), winterSunMat);
  winterSun.position.set(220, 185, -490);
  const winterHaloMat = new THREE.MeshBasicMaterial({
    color: '#fde68a',
    transparent: true,
    opacity: 0.35,
    fog: false,
    depthWrite: false,
  });
  const winterHalo = new THREE.Mesh(new THREE.RingGeometry(28, 44, 28), winterHaloMat);
  winterHalo.position.copy(winterSun.position);
  winterHalo.lookAt(0, 0, 0);
  w1Group.add(winterSun, winterHalo);

  const auroraMatA = new THREE.ShaderMaterial({
    vertexShader: AURORA_VERTEX_SHADER,
    fragmentShader: AURORA_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: 0 },
      uColorA: { value: new THREE.Color('#34d399') },
      uColorB: { value: new THREE.Color('#38bdf8') },
      uOpacity: { value: 0.52 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const auroraMatB = new THREE.ShaderMaterial({
    vertexShader: AURORA_VERTEX_SHADER,
    fragmentShader: AURORA_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: 2.1 },
      uColorA: { value: new THREE.Color('#22d3ee') },
      uColorB: { value: new THREE.Color('#c084fc') },
      uOpacity: { value: 0.44 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const auroraGeo = new THREE.PlaneGeometry(520, 44, 28, 2);
  const auroraRibbonA = new THREE.Mesh(auroraGeo, auroraMatA);
  auroraRibbonA.position.set(-40, 175, -450);
  auroraRibbonA.rotation.set(0.32, 0.14, 0.08);
  const auroraRibbonB = new THREE.Mesh(auroraGeo, auroraMatB);
  auroraRibbonB.position.set(35, 198, -475);
  auroraRibbonB.rotation.set(0.38, -0.16, -0.06);
  w1Group.add(auroraRibbonA, auroraRibbonB);
  root.add(w1Group);

  // 3B. W2：热带巨大黄金太阳 + 双层日冕光环
  const w2Group = new THREE.Group();
  w2Group.name = 'celestial_w2_tropical_sun';
  const w2SunPos = new THREE.Vector3(-175, 205, -485);
  const w2Sun = new THREE.Mesh(
    new THREE.IcosahedronGeometry(36, 1),
    new THREE.MeshBasicMaterial({ color: '#fde047', fog: false })
  );
  w2Sun.position.copy(w2SunPos);
  const w2CoronaInner = new THREE.Mesh(
    new THREE.TorusGeometry(48, 2.6, 8, 32),
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.65,
      fog: false,
    })
  );
  w2CoronaInner.position.copy(w2SunPos);
  w2CoronaInner.lookAt(0, 0, 0);
  const w2CoronaOuter = new THREE.Mesh(
    new THREE.RingGeometry(56, 76, 32),
    new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
  );
  w2CoronaOuter.position.copy(w2SunPos);
  w2CoronaOuter.lookAt(0, 0, 0);
  w2Group.add(w2Sun, w2CoronaInner, w2CoronaOuter);
  root.add(w2Group);

  // 3C. W3：双环玩具土星 + 闪烁星辰点阵
  const w3Group = new THREE.Group();
  w3Group.name = 'celestial_w3_ringed_planet';
  const planetGroup = new THREE.Group();
  planetGroup.position.set(175, 190, -490);
  const planetCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(38, 1),
    new THREE.MeshBasicMaterial({ color: '#a855f7', fog: false })
  );
  const ringA = new THREE.Mesh(
    new THREE.TorusGeometry(62, 3.4, 8, 36),
    new THREE.MeshBasicMaterial({ color: '#22d3ee', fog: false })
  );
  ringA.rotation.set(Math.PI / 2.7, 0.35, 0);
  const ringB = new THREE.Mesh(
    new THREE.TorusGeometry(76, 2.1, 8, 36),
    new THREE.MeshBasicMaterial({ color: '#f0abfc', fog: false })
  );
  ringB.rotation.set(Math.PI / 2.4, -0.28, 0.2);
  planetGroup.add(planetCore, ringA, ringB);

  // 静态闪烁星辰
  const STAR_COUNT = 220;
  const starPositions = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const phi = 0.25 + ((i * 7) % 100) / 100 * 1.15;
    const r = 670;
    starPositions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    starPositions[i * 3 + 1] = Math.sin(phi) * r;
    starPositions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#e0e7ff',
    size: 5.5,
    transparent: true,
    opacity: 0.88,
    sizeAttenuation: true,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  w3Group.add(planetGroup, stars);
  root.add(w3Group);

  // 3D. W4：巨型灯笼大满月 + 14 盏缓升天灯
  const w4Group = new THREE.Group();
  w4Group.name = 'celestial_w4_lantern_moon';
  const moonPos = new THREE.Vector3(-150, 195, -500);
  const fullMoon = new THREE.Mesh(
    new THREE.IcosahedronGeometry(46, 1),
    new THREE.MeshBasicMaterial({ color: '#fef08a', fog: false })
  );
  fullMoon.position.copy(moonPos);
  const moonHalo = new THREE.Mesh(
    new THREE.RingGeometry(52, 72, 32),
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
  );
  moonHalo.position.copy(moonPos);
  moonHalo.lookAt(0, 0, 0);
  w4Group.add(fullMoon, moonHalo);

  const LANTERN_COUNT = 14;
  const skyLanternGeo = new THREE.CylinderGeometry(3.2, 2.2, 5.4, 6);
  const skyLanternMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.92,
    fog: false,
  });
  const skyLanterns = new THREE.InstancedMesh(skyLanternGeo, skyLanternMat, LANTERN_COUNT);
  skyLanterns.frustumCulled = false;
  const lanternMetas: LanternMeta[] = [];
  for (let i = 0; i < LANTERN_COUNT; i++) {
    lanternMetas.push({
      angle: -Math.PI * 0.85 + (i / LANTERN_COUNT) * Math.PI * 0.7,
      radius: 340 + (i % 3) * 65,
      yOffset: (i * 29) % 180,
      speedY: 10 + (i % 4) * 3.5,
      swayPhase: i * 1.1,
      scale: 0.85 + (i % 3) * 0.25,
    });
  }
  w4Group.add(skyLanterns);
  root.add(w4Group);

  // --------------------------------------------------------------------------
  // 4. 零分配复用对象与过渡状态
  // --------------------------------------------------------------------------
  const dummy = new THREE.Object3D();
  let elapsed = 0;
  let lastWorldKey = '';
  let lastTopHex = '';
  let lastMidHex = '';
  let lastBottomHex = '';
  let w1Weight = 1;
  let w2Weight = 0;
  let w3Weight = 0;
  let w4Weight = 0;

  return {
    root,
    update(
      dt: number,
      cameraPos: THREE.Vector3,
      topColor: string,
      midColor: string,
      bottomColor: string,
      activeWorldId: WorldId
    ) {
      elapsed += dt;
      root.position.set(cameraPos.x, 0, cameraPos.z);

      if (topColor !== lastTopHex) {
        lastTopHex = topColor;
        targetTop.set(topColor);
      }
      if (midColor !== lastMidHex) {
        lastMidHex = midColor;
        targetMid.set(midColor);
      }
      if (bottomColor !== lastBottomHex) {
        lastBottomHex = bottomColor;
        targetBottom.set(bottomColor);
      }
      if (activeWorldId !== lastWorldKey) {
        lastWorldKey = activeWorldId;
        cloudTargetColor.set(BIOME_CLOUD_COLORS[activeWorldId]);
        targetGlow.set(BIOME_GLOW_COLORS[activeWorldId]);
      }

      const colorLerp = Math.min(1, dt * 4.5);
      currentTop.lerp(targetTop, colorLerp);
      currentMid.lerp(targetMid, colorLerp);
      currentBottom.lerp(targetBottom, colorLerp);
      currentGlow.lerp(targetGlow, colorLerp);
      cloudMat.color.lerp(cloudTargetColor, colorLerp);

      // 更新 20 朵低模云（单次 InstancedMesh 提交）
      let idx = 0;
      for (let i = 0; i < CLOUD_COUNT; i++) {
        const meta = cloudMetas[i]!;
        meta.angle += meta.speed * dt;
        const cx = Math.cos(meta.angle) * meta.radius;
        const cz = Math.sin(meta.angle) * meta.radius;
        const cy = meta.y + Math.sin(elapsed * 0.5 + i) * 2.2;
        const cosA = Math.cos(-meta.angle);
        const sinA = Math.sin(-meta.angle);

        for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
          const off = CLOUD_PUFF_OFFSETS[p]!;
          const ox = off.x * meta.scale;
          const oz = off.z * meta.scale;
          dummy.position.set(
            cx + ox * cosA - oz * sinA,
            cy + off.y * meta.scale,
            cz + ox * sinA + oz * cosA
          );
          dummy.rotation.set(0, -meta.angle, 0);
          dummy.scale.set(off.sx * meta.scale, off.sy * meta.scale, off.sz * meta.scale);
          dummy.updateMatrix();
          cloudInstances.setMatrixAt(idx++, dummy.matrix);
        }
      }
      cloudInstances.instanceMatrix.needsUpdate = true;

      // 生态天象平滑权重插值
      const wLerp = Math.min(1, dt * 3.0);
      w1Weight = THREE.MathUtils.lerp(
        w1Weight,
        activeWorldId === 'w1' || activeWorldId === 'plaza' ? 1 : 0,
        wLerp
      );
      w2Weight = THREE.MathUtils.lerp(w2Weight, activeWorldId === 'w2' ? 1 : 0, wLerp);
      w3Weight = THREE.MathUtils.lerp(w3Weight, activeWorldId === 'w3' ? 1 : 0, wLerp);
      w4Weight = THREE.MathUtils.lerp(w4Weight, activeWorldId === 'w4' ? 1 : 0, wLerp);

      w1Group.visible = w1Weight > 0.02;
      if (w1Group.visible) {
        w1Group.scale.setScalar(0.5 + 0.5 * w1Weight);
        auroraMatA.uniforms.uTime!.value = elapsed;
        auroraMatB.uniforms.uTime!.value = elapsed;
        auroraMatA.uniforms.uOpacity!.value = 0.52 * w1Weight;
        auroraMatB.uniforms.uOpacity!.value = 0.44 * w1Weight;
        winterHaloMat.opacity = 0.35 * w1Weight;
        winterHalo.rotation.z = elapsed * 0.12;
      }

      w2Group.visible = w2Weight > 0.02;
      if (w2Group.visible) {
        w2Group.scale.setScalar(0.5 + 0.5 * w2Weight);
        w2CoronaInner.rotation.z = elapsed * 0.25;
        const pulse = 1 + Math.sin(elapsed * 2.0) * 0.06;
        w2CoronaOuter.scale.setScalar(pulse);
      }

      w3Group.visible = w3Weight > 0.02;
      if (w3Group.visible) {
        w3Group.scale.setScalar(0.5 + 0.5 * w3Weight);
        planetCore.rotation.y += dt * 0.18;
        ringA.rotation.z += dt * 0.28;
        ringB.rotation.z -= dt * 0.22;
        stars.rotation.y += dt * 0.015;
        starMat.opacity = (0.72 + Math.sin(elapsed * 2.6) * 0.2) * w3Weight;
      }

      w4Group.visible = w4Weight > 0.02;
      if (w4Group.visible) {
        w4Group.scale.setScalar(0.5 + 0.5 * w4Weight);
        moonHalo.scale.setScalar(1 + Math.sin(elapsed * 1.6) * 0.05);
        for (let i = 0; i < LANTERN_COUNT; i++) {
          const lm = lanternMetas[i]!;
          const curY = 55 + ((lm.yOffset + elapsed * lm.speedY) % 180);
          const sway = Math.sin(elapsed * 1.3 + lm.swayPhase) * 8;
          dummy.position.set(
            Math.cos(lm.angle) * lm.radius + sway,
            curY,
            Math.sin(lm.angle) * lm.radius
          );
          dummy.rotation.set(0, elapsed * 0.4 + i, Math.sin(elapsed + i) * 0.08);
          dummy.scale.setScalar(lm.scale);
          dummy.updateMatrix();
          skyLanterns.setMatrixAt(i, dummy.matrix);
        }
        skyLanterns.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
