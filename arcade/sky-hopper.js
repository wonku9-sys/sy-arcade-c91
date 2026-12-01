import * as THREE from "./vendor/three/three.module.js";

/* ---------------- helpers ---------------- */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const KEY = "sybiz-arcade-v1-sky-hopper";
const read = (n, f = 0) => { try { const v = localStorage.getItem(KEY + "-" + n); return v === null ? f : (Number(v) || 0); } catch { return f; } };
const readStr = (n, f = "") => { try { return localStorage.getItem(KEY + "-" + n) ?? f; } catch { return f; } };
const save = (n, v) => { try { localStorage.setItem(KEY + "-" + n, String(v)); } catch {} };
const fmt = n => Math.round(n).toLocaleString("ko-KR");
const dayNumber = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
const todayKey = () => String(dayNumber());
const DAILY = [200, 300, 400, 500, 600, 800, 1000];
const dailyTarget = () => DAILY[dayNumber() % DAILY.length];

/* ---------------- tuning ---------------- */
const GRAVITY = 30, JUMP_V = 12.6, SPRING_V = 19.9, JET_V = 24, FALL_CAP = 28, MOVE = 7.2;
const WRAP = 3.2, PLAT_H = 0.34, BODY_R = 0.26, SEASON_LEN = 500, CHAR_UNLOCK = 300;
const SEASON_KEYS = ["spring", "summer", "autumn", "winter"];
const SEASON_NAME = { spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };
const SEASONS = {
  spring: { top: 0x9ad66a, accent: 0xd7f7a8, dirt: 0x7b5a3c, dirtDark: 0x4d3620, sky: [0x6fc2f0, 0xfde9f0], fog: 0xe7f5ff, sun: 0xfff0d2, sunI: 2.2, hemi: 0xdff2ff, ground: 0x9c8a6d, mount: 0x8fb79a, cloud: 0xffffff, near: 26, far: 80 },
  summer: { top: 0x76c44a, accent: 0xc8f08a, dirt: 0x6b4a2b, dirtDark: 0x3f2a18, sky: [0x2f7fe0, 0xcbeeff], fog: 0xbfe6fb, sun: 0xfff2c4, sunI: 2.8, hemi: 0xd6ecff, ground: 0x8b7a5a, mount: 0x5d8f78, cloud: 0xffffff, near: 40, far: 110 },
  autumn: { top: 0xb8702a, accent: 0xf2b65a, dirt: 0x5a3a22, dirtDark: 0x33200f, sky: [0xb9602c, 0xffd9a0], fog: 0xe0a870, sun: 0xffd08a, sunI: 2.0, hemi: 0xffe2b8, ground: 0x7a5530, mount: 0x94532f, cloud: 0xffd8b0, near: 18, far: 60 },
  winter: { top: 0xf4fbff, accent: 0xffffff, dirt: 0x6c7c88, dirtDark: 0x3a4650, sky: [0x3f6b96, 0xe0ecf7], fog: 0xcadbea, sun: 0xdde9ff, sunI: 1.7, hemi: 0xe4f1ff, ground: 0x7d8f9f, mount: 0xc3d4e2, cloud: 0xf6fbff, near: 16, far: 55 },
};
const BADGES = [
  { id: "h300", text: "구름 위 300m", test: s => s.best >= 300 },
  { id: "h1000", text: "성층권 1,000m", test: s => s.best >= 1000 },
  { id: "h2000", text: "은하 2,000m", test: s => s.best >= 2000 },
  { id: "s50", text: "별 조각 50개", test: s => s.starsTotal >= 50 },
  { id: "c10", text: "완벽 착지 10연속", test: s => s.maxCombo >= 10 },
];

/* ---------------- renderer / scene ---------------- */
const canvas = $("board");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(SEASONS.spring.fog, 26, 80);
const camera = new THREE.PerspectiveCamera(46, 9 / 16, 0.1, 300);

const skyU = {
  uTop: { value: new THREE.Color(0x6fc2f0) }, uBottom: { value: new THREE.Color(0xfde9f0) },
  uNight: { value: 0 }, uFlash: { value: 0 }, uSun: { value: new THREE.Vector3(.35, .7, -.5) },
};
const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `uniform vec3 uTop; uniform vec3 uBottom; uniform float uNight; uniform float uFlash; uniform vec3 uSun; varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir);
      vec3 col = mix(uBottom, uTop, smoothstep(-0.12, 0.6, d.y));
      float s = max(dot(d, normalize(uSun)), 0.0);
      col += vec3(1.0, 0.92, 0.75) * (pow(s, 40.0) * 0.8 + pow(s, 6.0) * 0.12);
      col = mix(col, vec3(0.015, 0.02, 0.07), uNight);
      col += uFlash * vec3(0.45, 0.5, 0.62);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
}));
scene.add(sky);

const starPos = new Float32Array(900 * 3);
for (let i = 0; i < 900; i++) {
  const u = rand(-1, 1), th = rand(0, Math.PI * 2), r = Math.sqrt(1 - u * u) * 160;
  starPos.set([Math.cos(th) * r, u * 160, Math.sin(th) * r], i * 3);
}
const starField = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(starPos, 3)),
  new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
scene.add(starField);

const auroraMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uAmp: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `uniform float uTime; uniform float uAmp; varying vec2 vUv;
    void main(){
      float band = 0.5 + 0.5 * sin(vUv.x * 14.0 + uTime * 0.7) * sin(vUv.x * 5.0 - uTime * 0.31);
      float center = 0.55 + 0.12 * sin(vUv.x * 6.0 + uTime * 0.5);
      float a = smoothstep(0.22, 0.0, abs(vUv.y - center)) * band * uAmp;
      vec3 c = mix(vec3(0.2, 1.0, 0.6), vec3(0.5, 0.4, 1.0), vUv.x);
      gl_FragColor = vec4(c * a, a);
    }`,
});
const aurora = new THREE.Mesh(new THREE.PlaneGeometry(170, 60, 1, 1), auroraMat);
aurora.position.set(0, 40, -70);
scene.add(aurora);

const hemi = new THREE.HemisphereLight(SEASONS.spring.hemi, SEASONS.spring.ground, 1.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(SEASONS.spring.sun, SEASONS.spring.sunI);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 60 });
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);

/* mountains and clouds (background depth) */
const mountainMat = new THREE.MeshStandardMaterial({ color: SEASONS.spring.mount, roughness: 1, flatShading: true });
const mountains = new THREE.Group();
for (let i = 0; i < 16; i++) {
  const h = rand(5, 12);
  const m = new THREE.Mesh(new THREE.ConeGeometry(rand(3, 6), h, 6), mountainMat);
  m.position.set(-40 + i * 5.4 + rand(-1, 1), h / 2 - 6, -42 - rand(0, 8));
  mountains.add(m);
}
scene.add(mountains);

const cloudMat = new THREE.MeshStandardMaterial({ color: SEASONS.spring.cloud, roughness: 1 });
const clouds = [];
for (let i = 0; i < 28; i++) {
  const g = new THREE.Group();
  for (let k = 0; k < 4; k++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(rand(.8, 1.4), 12, 10), cloudMat);
    s.position.set(k * .9 - 1.3 + rand(-.2, .2), rand(-.2, .4), rand(-.2, .2));
    s.scale.y = .7;
    g.add(s);
  }
  g.position.set(rand(-14, 14), rand(-10, 420), rand(-24, -12));
  scene.add(g);
  clouds.push(g);
}

/* ---------------- materials ---------------- */
const texCache = new Map();
function noiseTex(base, accent, rep = [2, 2]) {
  const size = 128, c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.fillStyle = new THREE.Color(base).getStyle();
  g.fillRect(0, 0, size, size);
  g.fillStyle = new THREE.Color(accent).getStyle();
  for (let i = 0; i < 360; i++) {
    g.globalAlpha = rand(.08, .32);
    g.fillRect(rand(0, size), rand(0, size), rand(1, 3), rand(1, 3));
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep[0], rep[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const matCache = new Map();
function mat(season, role) {
  const key = season + ":" + role;
  if (matCache.has(key)) return matCache.get(key);
  const S = SEASONS[season] || SEASONS.spring;
  let m;
  switch (role) {
    case "grass": m = new THREE.MeshStandardMaterial({ map: noiseTex(S.top, S.accent), roughness: .9 }); break;
    case "ice": m = new THREE.MeshStandardMaterial({ map: noiseTex(0xe9f6ff, 0xffffff), roughness: .25, emissive: 0x0a1a28, emissiveIntensity: .35 }); break;
    case "dirt": m = new THREE.MeshStandardMaterial({ map: noiseTex(S.dirt, S.dirtDark), roughness: 1 }); break;
    case "cloud": m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x1a2330, emissiveIntensity: .15 }); break;
    case "crumble": m = new THREE.MeshStandardMaterial({ map: noiseTex(0xb08a5e, 0x6b4e33, [1, 1]), roughness: 1 }); break;
    case "spring": m = new THREE.MeshStandardMaterial({ color: 0xb9c3cf, metalness: .7, roughness: .35 }); break;
    case "plate": m = new THREE.MeshStandardMaterial({ color: 0xe0413a, roughness: .5 }); break;
    case "thorn": m = new THREE.MeshStandardMaterial({ color: 0x4b2d70, emissive: 0x2a1048, roughness: .6 }); break;
    case "bolt": m = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffc300, emissiveIntensity: 1.4 }); break;
    case "star": m = new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffa800, emissiveIntensity: .8, metalness: .2, roughness: .3 }); break;
    case "bubble": m = new THREE.MeshStandardMaterial({ color: 0x9fe9ff, transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide, emissive: 0x2fb8ff, emissiveIntensity: .35 }); break;
    case "jet": m = new THREE.MeshStandardMaterial({ color: 0xc9d3de, metalness: .6, roughness: .3 }); break;
    case "flame": m = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a1a, emissiveIntensity: 2, transparent: true, opacity: .9 }); break;
    case "shieldItem": m = new THREE.MeshStandardMaterial({ color: 0x8fe8ff, emissive: 0x2fb8ff, emissiveIntensity: .9, transparent: true, opacity: .85 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: 0xff00ff });
  }
  matCache.set(key, m);
  return m;
}

const starGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? .2 : .44, a = Math.PI / 2 + i * Math.PI / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2 });
  g.center();
  return g;
})();
const sphere = new THREE.SphereGeometry(.2, 14, 10);
const cloudBlob = new THREE.SphereGeometry(.42, 14, 12);
const spike = new THREE.ConeGeometry(.1, .28, 6);
const bolt = new THREE.ConeGeometry(.12, .7, 4);
const jetCyl = new THREE.CylinderGeometry(.12, .12, .34, 12);

/* ---------------- particles ---------------- */
const MAXP = 1200;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pBase = new Float32Array(MAXP * 3);
const pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP), pMax = new Float32Array(MAXP), pG = new Float32Array(MAXP);
for (let i = 0; i < MAXP; i++) pPos[i * 3 + 1] = -999;
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .16, vertexColors: true, transparent: true, depthWrite: false }));
particles.frustumCulled = false;
scene.add(particles);
let pHead = 0;
const tmpC = new THREE.Color();
function emit(x, y, z, vx, vy, vz, color, life, g = 0) {
  const i = pHead; pHead = (pHead + 1) % MAXP;
  pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
  pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
  tmpC.set(color);
  pBase[i * 3] = tmpC.r; pBase[i * 3 + 1] = tmpC.g; pBase[i * 3 + 2] = tmpC.b;
  pLife[i] = life; pMax[i] = life; pG[i] = g;
}
function burst(x, y, color, count, speed = 3, g = 9) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2), s = rand(.3, 1) * speed;
    emit(x, y, rand(-.1, .3), Math.cos(a) * s, Math.sin(a) * s + 1, rand(-.3, .3), color, rand(.4, .9), g);
  }
}
function updateParticles(dt) {
  for (let i = 0; i < MAXP; i++) {
    if (pLife[i] <= 0) continue;
    const life = pLife[i] - dt;
    pLife[i] = life;
    pVel[i * 3 + 1] -= pG[i] * dt;
    pPos[i * 3] += pVel[i * 3] * dt;
    pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
    pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    if (life <= 0) {
      pPos[i * 3 + 1] = -999;
      pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0;
      continue;
    }
    const k = Math.min(1, life / pMax[i] * 2.2);
    pCol[i * 3] = pBase[i * 3] * k; pCol[i * 3 + 1] = pBase[i * 3 + 1] * k; pCol[i * 3 + 2] = pBase[i * 3 + 2] * k;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

const RAIN = 220;
const rainX = new Float32Array(RAIN), rainY = new Float32Array(RAIN), rainZ = new Float32Array(RAIN);
for (let i = 0; i < RAIN; i++) { rainX[i] = rand(-WRAP - 2, WRAP + 2); rainY[i] = rand(-6, 8); rainZ[i] = rand(-4, 5); }
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(RAIN * 6);
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
const rainMat = new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0, depthWrite: false });
const rain = new THREE.LineSegments(rainGeo, rainMat);
rain.frustumCulled = false;
scene.add(rain);

/* ---------------- world objects ---------------- */
const platforms = [], items = [];
let nextY = 0, lastX = 0;

function buildPlatform(p) {
  const g = new THREE.Group();
  const topRole = p.kind === "ice" ? "ice" : p.kind === "cloud" ? "cloud" : p.kind === "crumble" ? "crumble" : "grass";
  const top = new THREE.Mesh(new THREE.BoxGeometry(p.w, PLAT_H * .5, .95), mat(p.season, topRole));
  top.position.y = -PLAT_H * .25;
  top.castShadow = top.receiveShadow = true;
  const dirt = new THREE.Mesh(new THREE.BoxGeometry(p.w * .9, PLAT_H * .5, .7), mat(p.season, "dirt"));
  dirt.position.y = -PLAT_H * .75;
  dirt.castShadow = true;
  g.add(top, dirt);
  if (p.kind === "cloud") {
    for (const [dx, dy, r] of [[-p.w * .28, .15, .34], [p.w * .15, .22, .42], [p.w * .36, .1, .28]]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat(p.season, "cloud"));
      b.position.set(dx, dy, 0);
      g.add(b);
    }
  }
  if (p.kind === "spring") {
    for (const y of [.22, .4, .58]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(.14, .03, 8, 16), mat("all", "spring"));
      coil.rotation.x = Math.PI / 2; coil.position.y = y;
      coil.castShadow = true;
      g.add(coil);
    }
    const plate = new THREE.Mesh(new THREE.BoxGeometry(.5, .07, .5), mat("all", "plate"));
    plate.position.y = .72; plate.castShadow = true;
    g.add(plate);
  }
  g.position.set(p.x, p.y, 0);
  scene.add(g);
  return g;
}
function removeGroup(g) {
  scene.remove(g);
  g.traverse(o => { if (o.geometry && o.geometry.type !== "SphereGeometry" && !o.geometry.userData.shared) o.geometry.dispose(); });
}
function addPlatform(data) {
  const pl = { ...data, group: null, fuse: -1, broken: false, touched: false, drop: 0, prevX: data.x };
  pl.group = buildPlatform(pl);
  platforms.push(pl);
}
function addItem(type, x, y, extra = {}) {
  const g = new THREE.Group();
  if (type === "star") {
    const m = new THREE.Mesh(starGeo, mat("all", "star"));
    m.castShadow = true;
    g.add(m);
  } else if (type === "shield") {
    g.add(new THREE.Mesh(sphere, mat("all", "shieldItem")));
  } else if (type === "jet") {
    const body = new THREE.Mesh(jetCyl, mat("all", "jet"));
    body.castShadow = true;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.1, .3, 8), mat("all", "flame"));
    flame.position.y = -.3; flame.rotation.x = Math.PI;
    g.add(body, flame);
  } else {
    // thorn: a dark storm cloud with spikes and a bolt
    const cloud = new THREE.Mesh(cloudBlob, mat("all", "thorn"));
    cloud.scale.set(1.3, .75, 1);
    cloud.castShadow = true;
    g.add(cloud);
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(spike, mat("all", "thorn"));
      const a = i / 6 * Math.PI * 2;
      s.position.set(Math.cos(a) * .5, Math.sin(a) * .18 - .05, 0);
      s.rotation.z = a - Math.PI / 2;
      g.add(s);
    }
    const b = new THREE.Mesh(bolt, mat("all", "bolt"));
    b.position.y = -.6; b.rotation.z = .25;
    g.add(b);
  }
  g.position.set(x, y, .2);
  scene.add(g);
  items.push({ type, x, y, baseX: x, amp: extra.amp || 0, speed: extra.speed || 1, phase: rand(0, 6.28), alive: true, mesh: g });
}

/* ---------------- seasons and weather ---------------- */
const seasonPref = readStr("season", "auto");
function seasonAt(h) { return seasonPref === "auto" ? SEASON_KEYS[Math.floor(Math.max(0, h) / SEASON_LEN) % 4] : seasonPref; }
let lastSeason = "";
const weather = { gustT: 0, gustForce: 0, gustCool: 5, storm: false, stormT: 0, stormCool: 30, flash: 0, flashCool: 3, acc: 0 };
let windForce = 0;

/* ---------------- audio and FX ---------------- */
let ac = null, sfxOn = read("sound", 1) === 1;
function unlockAudio() {
  if (!sfxOn) return;
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (A) { ac ??= new A(); if (ac.state === "suspended") ac.resume().catch(() => {}); }
  } catch {}
}
function tone(f, d = .1, type = "sine", f2 = f, delay = 0) {
  if (!sfxOn || !ac || ac.state !== "running") return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(.05, t + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(ac.destination);
  o.start(t); o.stop(t + d + .02);
}
const fxLayer = document.createElement("div");
fxLayer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden";
canvas.parentElement.append(fxLayer);
function floatText(text, color = "#fff") {
  const el = document.createElement("div");
  el.textContent = text;
  el.style.cssText = `position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);color:${color};font:900 22px system-ui,sans-serif;text-shadow:0 2px 0 #0008,0 0 12px ${color}88;white-space:nowrap;transition:transform .9s ease-out,opacity .9s;opacity:1`;
  fxLayer.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transform = "translate(-50%,calc(-50% - 50px))"; el.style.opacity = "0"; }));
  setTimeout(() => el.remove(), 1000);
}
function banner(text, color = "#fff") {
  const el = document.createElement("div");
  el.textContent = text;
  el.style.cssText = `position:absolute;left:50%;top:12%;transform:translate(-50%,-50%);padding:6px 14px;border-radius:999px;background:#0b1624cc;color:${color};font:800 15px system-ui,sans-serif;white-space:nowrap;opacity:0;transition:opacity .25s`;
  fxLayer.append(el);
  requestAnimationFrame(() => { el.style.opacity = "1"; });
  setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 300); }, 1600);
}
let shake = 0;
function kick(amount) { shake = Math.max(shake, amount); }

/* ---------------- player ---------------- */
const P = {};
function resetPlayer() {
  Object.assign(P, {
    x: 0, y: .05, prevY: 0, vx: 0, vy: JUMP_V, maxY: 0, combo: 0, maxCombo: 0, stars: 0, bonus: 0,
    jet: 0, inv: 1.2, shield: false, sq: 0, landT: 9, ice: 0, hitT: null, face: 1, milestone: 0,
  });
}
let hero = null;
function buildHero(kind) {
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xf0c49c, roughness: .65 });
  const hairM = new THREE.MeshStandardMaterial({ color: kind === "pilot" ? 0x1d2430 : 0x2b1c12, roughness: .8 });
  const suitM = new THREE.MeshStandardMaterial({ color: kind === "pilot" ? 0x262e3b : 0x7a5530, roughness: .7 });
  const accM = new THREE.MeshStandardMaterial({ color: kind === "pilot" ? 0x35d5ff : 0xffd54a, emissive: kind === "pilot" ? 0x1aa6d8 : 0xb88a10, emissiveIntensity: .35, roughness: .4 });
  const bootM = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: .8 });
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .3 });
  const add = (geo, m, x, y, z, parent = root) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh; };
  add(new THREE.CapsuleGeometry(.22, .26, 6, 12), suitM, 0, .7, 0);
  add(new THREE.SphereGeometry(.22, 24, 18), skin, 0, 1.19, 0);
  add(new THREE.SphereGeometry(.236, 24, 14, 0, Math.PI * 2, 0, Math.PI * .52), hairM, 0, 1.21, -.01);
  add(new THREE.SphereGeometry(.03, 10, 8), eyeM, -.085, 1.17, .19);
  add(new THREE.SphereGeometry(.03, 10, 8), eyeM, .085, 1.17, .19);
  const armL = new THREE.Group(); armL.position.set(-.3, 1.0, 0); root.add(armL);
  const armR = new THREE.Group(); armR.position.set(.3, 1.0, 0); root.add(armR);
  for (const arm of [armL, armR]) {
    add(new THREE.BoxGeometry(.12, .46, .14), suitM, 0, -.23, 0, arm);
    add(new THREE.SphereGeometry(.07, 12, 10), skin, 0, -.5, 0, arm);
  }
  const legL = new THREE.Group(); legL.position.set(-.12, .44, 0); root.add(legL);
  const legR = new THREE.Group(); legR.position.set(.12, .44, 0); root.add(legR);
  for (const leg of [legL, legR]) {
    add(new THREE.BoxGeometry(.15, .44, .16), suitM, 0, -.22, 0, leg);
    add(new THREE.BoxGeometry(.17, .1, .22), bootM, 0, -.46, .03, leg);
  }
  const parts = { root, armL, armR, legL, legR, cape: null, flame: null, kind };
  if (kind === "explorer") {
    const hatM = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: .9 });
    add(new THREE.CylinderGeometry(.37, .37, .03, 24), hatM, 0, 1.32, 0);
    add(new THREE.CylinderGeometry(.24, .26, .2, 24), hatM, 0, 1.42, 0);
    add(new THREE.CylinderGeometry(.255, .255, .05, 24), accM, 0, 1.34, 0);
    const cape = new THREE.Group(); cape.position.set(0, 1.0, -.2); root.add(cape);
    const cloakM = new THREE.MeshStandardMaterial({ color: 0x23367a, roughness: .9, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(.52, .85), cloakM);
    plane.position.set(0, -.42, 0); cape.add(plane);
    const cstar = new THREE.Mesh(starGeo, accM);
    cstar.scale.setScalar(.3); cstar.position.set(0, -.36, .02); cape.add(cstar);
    parts.cape = cape;
  } else {
    const metalM = new THREE.MeshStandardMaterial({ color: 0x9aa6b5, metalness: .6, roughness: .35 });
    add(new THREE.BoxGeometry(.36, .1, .06), accM, 0, 1.22, .2);
    add(new THREE.CylinderGeometry(.075, .075, .42, 12), metalM, -.11, .8, -.23);
    add(new THREE.CylinderGeometry(.075, .075, .42, 12), metalM, .11, .8, -.23);
    const scarf = new THREE.Group(); scarf.position.set(0, 1.0, -.2); root.add(scarf);
    const scarfM = new THREE.MeshStandardMaterial({ color: 0x35d5ff, emissive: 0x1aa6d8, emissiveIntensity: .25, side: THREE.DoubleSide, roughness: .6 });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(.22, .9), scarfM);
    sp.position.set(0, -.42, 0); scarf.add(sp);
    parts.cape = scarf;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.09, .4, 10), mat("all", "flame"));
    flame.position.set(0, .3, -.3); flame.rotation.x = Math.PI; flame.visible = false;
    root.add(flame);
    parts.flame = flame;
  }
  root.scale.setScalar(.8);
  scene.add(root);
  parts.bubble = new THREE.Mesh(new THREE.SphereGeometry(.75, 24, 16), mat("all", "bubble"));
  parts.bubble.visible = false;
  scene.add(parts.bubble);
  parts.dizzy = [0, 1, 2].map(() => { const m = new THREE.Mesh(starGeo, mat("all", "star")); m.scale.setScalar(.35); m.visible = false; scene.add(m); return m; });
  return parts;
}
function setHero(kind) {
  if (hero) {
    removeGroup(hero.root);
    scene.remove(hero.bubble);
    for (const d of hero.dizzy) scene.remove(d);
  }
  hero = buildHero(kind);
  heroKind = kind;
}
let heroKind = "";

function animateHero(dt, t) {
  if (!hero) return;
  const r = hero.root, s = .8;
  r.position.set(P.x, P.y, 0);
  P.sq = lerp(P.sq, 0, Math.min(1, dt * 9));
  if (P.hitT !== null) {
    r.rotation.y += dt * 12;
    r.rotation.z = Math.sin(t * 10) * .25;
  } else {
    r.rotation.z = lerp(r.rotation.z, 0, Math.min(1, dt * 8));
    const target = P.vx > .4 ? .32 : P.vx < -.4 ? -.32 : 0;
    r.rotation.y = lerp(r.rotation.y, target, Math.min(1, dt * 8));
  }
  const rising = P.vy > 3 && P.jet <= 0, falling = P.vy < -4 && P.jet <= 0;
  const breath = Math.abs(P.vy) < 1 ? Math.sin(t * 3.2) * .02 : 0;
  const sx = s * (1 + P.sq * .2);
  const sy = s * (1 - P.sq * .3 + (rising ? .1 : 0) - (falling ? .03 : 0) + breath);
  r.scale.set(sx, sy, sx);
  const runK = Math.abs(P.vy) < 4 ? clamp(Math.abs(P.vx) / MOVE, 0, 1) : 0;
  const a = Math.min(1, dt * 12);
  if (rising) {
    hero.armL.rotation.x = lerp(hero.armL.rotation.x, -2.6, a); hero.armR.rotation.x = lerp(hero.armR.rotation.x, -2.6, a);
    hero.armL.rotation.z = lerp(hero.armL.rotation.z, 0, a); hero.armR.rotation.z = lerp(hero.armR.rotation.z, 0, a);
    hero.legL.rotation.x = lerp(hero.legL.rotation.x, -.55, a); hero.legR.rotation.x = lerp(hero.legR.rotation.x, -.25, a);
  } else if (falling) {
    hero.armL.rotation.x = lerp(hero.armL.rotation.x, 0, a); hero.armR.rotation.x = lerp(hero.armR.rotation.x, 0, a);
    hero.armL.rotation.z = lerp(hero.armL.rotation.z, -1.05, a); hero.armR.rotation.z = lerp(hero.armR.rotation.z, 1.05, a);
    hero.legL.rotation.x = lerp(hero.legL.rotation.x, 0, a); hero.legR.rotation.x = lerp(hero.legR.rotation.x, 0, a);
  } else {
    const swing = Math.sin(t * 14) * .75 * runK;
    hero.armL.rotation.x = lerp(hero.armL.rotation.x, Math.sin(t * 2.2) * .12 - swing, a);
    hero.armR.rotation.x = lerp(hero.armR.rotation.x, Math.sin(t * 2.2 + 1) * .12 + swing, a);
    hero.armL.rotation.z = lerp(hero.armL.rotation.z, 0, a); hero.armR.rotation.z = lerp(hero.armR.rotation.z, 0, a);
    hero.legL.rotation.x = lerp(hero.legL.rotation.x, swing * .9, a);
    hero.legR.rotation.x = lerp(hero.legR.rotation.x, -swing * .9, a);
  }
  if (hero.cape) hero.cape.rotation.x = .18 + Math.sin(t * 6) * .12 + clamp(-P.vy * .012, 0, .35);
  if (hero.flame) {
    hero.flame.visible = P.jet > 0;
    hero.flame.scale.set(1, .8 + Math.random() * .5, 1);
  }
  hero.bubble.visible = P.shield;
  hero.bubble.position.set(P.x, P.y + .6, 0);
  hero.bubble.scale.setScalar(1 + Math.sin(t * 6) * .03);
  const dizzy = P.hitT !== null;
  hero.dizzy.forEach((m, i) => {
    m.visible = dizzy;
    const an = t * 5 + i * 2.09;
    m.position.set(P.x + Math.cos(an) * .42, P.y + 1.7 + Math.sin(t * 2) * .05, Math.sin(an) * .18);
    m.rotation.y += dt * 6;
  });
}

/* ---------------- spawning ---------------- */
function spawnRows() {
  while (nextY < camY + 26) {
    const y0 = nextY;
    const season = seasonAt(y0);
    const diff = clamp(y0 / 1400, 0, 1);
    const gap = lerp(1.7, 2.35, diff) * rand(.9, 1.05);
    nextY += gap;
    const y = nextY;
    const r = Math.random();
    let kind = season === "winter" ? "ice" : "grass";
    if (y0 > 110 && r < .14) kind = "cloud";
    else if (y0 > 60 && r < .26) kind = "crumble";
    else if (r < .33) kind = "spring";
    const w = clamp(lerp(2.8, 1.25, diff) * rand(.9, 1.08), 1.1, 3);
    const x = clamp(lastX + rand(-2.3, 2.3), -1.9, 1.9);
    addPlatform({ x, y, w, kind, season, baseX: x, amp: kind === "cloud" ? rand(1.1, 1.9) * (.6 + diff * .6) : 0, speed: rand(.9, 1.5) * (1 + diff * .5), phase: rand(0, 6.28) });
    lastX = x;
    const stormBoost = season === "summer" ? .05 : 0;
    if (kind !== "spring" && Math.random() < .42) addItem("star", x + rand(-.8, .8), y + rand(1.05, 1.6));
    if (y0 > 90 && Math.random() < .13 + stormBoost) addItem("thorn", x + rand(-1.4, 1.4), y + rand(1.6, 2.6), { amp: rand(.8, 1.6), speed: rand(.8, 1.4) });
    const roll = Math.random();
    if (roll < .02) addItem("jet", x + rand(-1, 1), y + 1.4);
    else if (roll < .045) addItem("shield", x + rand(-1, 1), y + 1.4);
  }
}

/* ---------------- game state ---------------- */
let mode = "intro";
let camY = 0, camTarget = 0;
let keyDir = 0, touchDir = 0;
const held = new Set();
let roundStats = null;

function resetWorld() {
  for (const pl of platforms) removeGroup(pl.group);
  for (const it of items) removeGroup(it.mesh);
  platforms.length = 0; items.length = 0;
  resetPlayer();
  camY = 0; camTarget = 0;
  nextY = 0; lastX = 0;
  addPlatform({ x: 0, y: 0, w: 3.2, kind: "grass", season: seasonAt(0), baseX: 0, amp: 0, speed: 1, phase: 0 });
  spawnRows();
}

function scoreNow() { return Math.floor(P.maxY) * 10 + P.bonus + P.stars * 50; }
function altNow() { return Math.floor(P.maxY); }

function updateHud(force = false) {
  const set = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
  set("altitude", altNow() + "m");
  set("score", fmt(scoreNow()));
  set("stars", String(P.stars));
  set("combo", "x" + P.combo);
  set("best", read("bestAlt") + "m");
  const label = weatherLabel();
  const pick = [P.shield ? "보호막" : "", P.jet > 0 ? "제트팩 " + P.jet.toFixed(1) + "s" : ""].filter(Boolean).join(" · ");
  set("equipment", `계절: ${SEASON_NAME[seasonAt(P.y)]} · 날씨: ${label}${pick ? " · " + pick : ""}`);
}

function weatherLabel() {
  if (weather.gustT > 0) return "돌풍";
  const s = seasonAt(P.y);
  if (s === "summer") return weather.storm ? "폭풍우" : "맑음";
  if (s === "spring") return "꽃바람";
  if (s === "autumn") return "낙엽 바람";
  return "눈 내림";
}

function renderBadges() {
  const mask = read("badges");
  const box = $("badges");
  box.replaceChildren(...BADGES.map((b, i) => {
    const s = document.createElement("span");
    s.textContent = b.text;
    if (mask & (1 << i)) s.classList.add("on");
    return s;
  }));
}
function checkBadges() {
  const stats = { best: read("bestAlt"), starsTotal: read("starsTotal"), maxCombo: read("maxCombo") };
  let mask = read("badges");
  BADGES.forEach((b, i) => {
    if (!(mask & (1 << i)) && b.test(stats)) {
      mask |= 1 << i;
      banner("업적 달성: " + b.text, "#ffd54a");
      tone(660, .12, "triangle", 990); tone(990, .2, "sine", 1320, .1);
    }
  });
  save("badges", mask);
  renderBadges();
}

/* ---------------- flow ---------------- */
function screen(state, heading, detail, action) {
  $("overlay").hidden = state === "playing";
  $("pause").disabled = !["playing", "paused"].includes(state);
  $("pause").textContent = state === "paused" ? "계속" : "일시정지";
  if (state === "playing") { canvas.focus({ preventScroll: true }); return; }
  const message = $("message");
  if (state === "intro") {
    // 한글 제목 아래에 영어 부제목을 작게 함께 보여준다.
    const sub = document.createElement("span");
    sub.className = "subtitle";
    sub.textContent = "Lumi's Starlight Hop";
    message.replaceChildren(document.createTextNode(heading), sub);
  } else message.textContent = heading;
  $("detail").textContent = detail;
  $("action").textContent = action;
}

function updateStreak() {
  const today = todayKey(), last = readStr("lastDay", "");
  let streak = read("streak", 0);
  if (last !== today) {
    streak = last === String(dayNumber() - 1) ? streak + 1 : 1;
    save("streak", streak);
    save("lastDay", today);
  }
  return streak;
}

function introText() {
  const target = dailyTarget();
  const done = readStr("dailyDay", "") === todayKey() && read("dailyHit") === 1;
  const streak = read("streak", 0);
  return `목표: 구름 위 하늘 유적까지 가기. 오늘의 목표 ${target}m${done ? " (달성 완료)" : ""} · 연속 ${streak}일 도전`;
}

function startGame() {
  unlockAudio();
  let kind = $("character-select").value;
  if (kind === "pilot" && read("bestAlt") < CHAR_UNLOCK) { kind = "explorer"; $("character-select").value = kind; }
  save("char", kind);
  if (kind !== heroKind) setHero(kind);
  resetWorld();
  roundStats = { startedAt: performance.now() };
  updateStreak();
  lastSeason = seasonAt(0);
  mode = "playing";
  screen("playing");
  banner(SEASON_NAME[lastSeason] + " 시작");
  updateHud();
}

function togglePause() {
  if (mode === "playing") { mode = "paused"; screen("paused", "일시정지", "계속하려면 P 또는 계속 버튼을 누르세요.", "계속"); }
  else if (mode === "paused") { mode = "playing"; screen("playing"); }
}
function act() {
  unlockAudio();
  if (mode === "paused") togglePause();
  else if (mode === "intro" || mode === "over") startGame();
}

function land(pl) {
  const impact = -P.vy;
  const spring = pl.kind === "spring";
  P.vy = spring ? SPRING_V : JUMP_V;
  P.y = pl.y;
  P.landT = 0;
  P.sq = clamp(impact / 18, .3, 1);
  if (pl.kind === "ice") P.ice = .9;
  pl.touched = true;
  if (pl.kind === "crumble") pl.fuse = .35;
  const edge = Math.abs(P.x - pl.x) / (pl.w / 2);
  const dust = pl.kind === "ice" ? 0xdff4ff : 0xd8c39a;
  burst(P.x, pl.y + .05, dust, 6, 2, 6);
  if (spring) {
    tone(260, .2, "triangle", 780);
    burst(P.x, pl.y + .3, 0xff6a5a, 10, 4, 4);
    kick(.12);
  } else if (edge < .28) {
    P.combo++;
    P.maxCombo = Math.max(P.maxCombo, P.combo);
    const bonus = 10 * Math.min(P.combo, 10);
    P.bonus += bonus;
    floatText(`완벽 x${P.combo} +${bonus}`, "#ffd54a");
    burst(P.x, pl.y + .4, 0xffd54a, 14, 3.5, 6);
    tone(660); tone(880, .12, "triangle", 1100, .08);
    kick(.08);
  } else if (edge > .85) {
    P.bonus += 15;
    floatText("아슬아슬! +15", "#9fe8ff");
    tone(540, .08, "sine", 480);
  } else {
    if (P.combo >= 3) floatText("콤보 끊김", "#ff9279");
    P.combo = 0;
    tone(330, .12, "sine", 520);
  }
}

function hit(reason) {
  if (mode !== "playing") return;
  mode = "hit";
  P.hitT = 0;
  P.vy = 6;
  P.vx = -Math.sign(P.vx || 1) * 3;
  P.combo = 0;
  burst(P.x, P.y + .6, 0x9b6bff, 16, 4, 6);
  tone(220, .25, "sawtooth", 70);
  kick(.35);
  floatText(reason, "#ff9279");
}

function gameOver(reason) {
  if (mode === "over") return;
  mode = "over";
  const alt = altNow(), score = scoreNow();
  const prevBest = read("bestAlt");
  const newBest = alt > prevBest;
  if (newBest) save("bestAlt", alt);
  if (score > read("bestScore")) save("bestScore", score);
  save("starsTotal", read("starsTotal") + P.stars);
  save("games", read("games") + 1);
  if (P.maxCombo > read("maxCombo")) save("maxCombo", P.maxCombo);
  const target = dailyTarget();
  if (alt >= target) { save("dailyDay", todayKey()); save("dailyHit", 1); }
  checkBadges();
  renderBadges();
  tone(180, .4, "sawtooth", 60);
  const parts = [`${reason}`, `고도 ${alt}m`, `별 조각 ${P.stars}개`, `점수 ${fmt(score)}`];
  if (newBest) parts.push("새 최고 고도!");
  if (alt >= target && readStr("dailyDay", "") === todayKey()) parts.push("오늘의 목표 달성!");
  screen("over", "게임 종료", parts.join(" · "), "한 판 더 (Space)");
  $("pause").disabled = true;
  updateHud();
}

function altitudeMilestones() {
  const m = Math.floor(P.maxY / 100);
  if (m > P.milestone) {
    P.milestone = m;
    if (m % 5 === 0) banner(`${m * 100}m 돌파`, "#9fe8ff");
  }
}

/* ---------------- physics ---------------- */
function updatePlatforms(dt, t) {
  for (let i = platforms.length - 1; i >= 0; i--) {
    const pl = platforms[i];
    if (pl.kind === "cloud") {
      pl.prevX = pl.x;
      pl.x = pl.baseX + Math.sin(t * pl.speed + pl.phase) * pl.amp;
      pl.group.position.x = pl.x;
    }
    if (pl.fuse > 0) {
      pl.fuse -= dt;
      pl.group.position.x = pl.x + Math.sin(t * 60) * .02;
      if (pl.fuse <= 0) { pl.broken = true; burst(pl.x, pl.y, 0xb08a5e, 12, 3, 8); }
    }
    if (pl.broken) pl.drop -= dt * dt * 60 - dt * 2;
    pl.group.position.y = pl.y + pl.drop;
    if (pl.y < camY - 12) { removeGroup(pl.group); platforms.splice(i, 1); }
  }
}

function updateItems(dt, t) {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.type === "thorn") {
      it.x = it.baseX + Math.sin(t * it.speed + it.phase) * it.amp;
      it.mesh.position.x = it.x;
      it.mesh.position.y = it.y + Math.sin(t * 2 + it.phase) * .08;
      it.mesh.children[it.mesh.children.length - 1].material.emissiveIntensity = .6 + Math.random() * 1.2;
    } else {
      it.mesh.position.y = it.y + Math.sin(t * 3 + it.phase) * .08;
      it.mesh.rotation.y += dt * 2.5;
    }
    if (!it.alive || it.y < camY - 12) { removeGroup(it.mesh); items.splice(i, 1); }
  }
}

function collide() {
  for (const it of items) {
    if (!it.alive) continue;
    const dx = Math.abs(P.x - it.x), dy = (P.y + .6) - it.y;
    if (Math.abs(dx) > .55 || Math.abs(dy) > .95) continue;
    if (it.type === "star") {
      it.alive = false; P.stars++;
      burst(it.x, it.y, 0xffe36a, 14, 3, 4);
      tone(990, .1, "sine", 1480);
      floatText("+50 별 조각", "#ffe36a");
    } else if (it.type === "shield") {
      it.alive = false; P.shield = true;
      burst(it.x, it.y, 0x8fe8ff, 12, 3, 2);
      tone(740, .15, "triangle", 1100);
      banner("보호막 획득", "#9fe8ff");
    } else if (it.type === "jet") {
      it.alive = false; P.jet = 3;
      burst(it.x, it.y, 0xff9a3c, 14, 4, 2);
      tone(400, .3, "sawtooth", 800);
      banner("제트팩 3초", "#ffb07a");
      kick(.1);
    } else if (it.type === "thorn") {
      if (P.jet > 0) { it.alive = false; burst(it.x, it.y, 0xffe066, 16, 4, 6); tone(900, .08, "square", 300); continue; }
      if (P.shield) { it.alive = false; P.shield = false; burst(it.x, it.y, 0x9fe8ff, 18, 4, 5); tone(520, .2, "triangle", 260); kick(.2); banner("보호막이 막았습니다"); continue; }
      if (P.inv <= 0) { hit("기절!"); return; }
    }
  }
}

function update(dt) {
  const t = P.t = (P.t || 0) + dt;
  P.jet = Math.max(0, P.jet - dt);
  P.inv = Math.max(0, P.inv - dt);
  P.ice = Math.max(0, P.ice - dt);
  P.landT += dt;
  if (P.hitT !== null) P.hitT += dt;

  if (mode === "playing") {
    const dir = keyDir || touchDir;
    const k = P.ice > 0 ? 3 : (P.landT < .12 ? 14 : 7);
    P.vx += (dir * MOVE - P.vx) * Math.min(1, dt * k);
    if (dir) P.face = Math.sign(dir);
  } else {
    P.vx *= Math.max(0, 1 - dt * 2.5);
  }
  P.vx += windForce * dt;
  if (P.jet > 0) P.vy += (JET_V - P.vy) * Math.min(1, dt * 10);
  else P.vy -= GRAVITY * dt;
  P.vy = Math.max(P.vy, -FALL_CAP);
  P.prevY = P.y;
  P.y += P.vy * dt;
  P.x += P.vx * dt;
  if (P.x < -WRAP) P.x += 2 * WRAP;
  if (P.x > WRAP) P.x -= 2 * WRAP;
  P.maxY = Math.max(P.maxY, P.y);

  if (mode === "playing" && P.vy <= 0 && P.jet <= 0) {
    for (const pl of platforms) {
      if (pl.broken) continue;
      if (P.prevY >= pl.y - .001 && P.y <= pl.y && Math.abs(P.x - pl.x) < pl.w / 2 + BODY_R) { land(pl); break; }
    }
  }
  if (mode === "playing") collide();

  if (mode === "playing") {
    if (P.y < camY - 6.5) { gameOver("추락!"); return; }
    altitudeMilestones();
    spawnRows();
  }
  if (mode === "hit" && P.hitT > 1.1) gameOver("기절!");
  updatePlatforms(dt, t);
  updateItems(dt, t);
}

/* ---------------- weather ---------------- */
function updateWeather(dt) {
  const s = seasonAt(P.y);
  if (s !== lastSeason && mode === "playing") {
    banner(`${SEASON_NAME[s]}이(가) 찾아옵니다`, "#ffe9a8");
    lastSeason = s;
  }
  weather.gustCool -= dt;
  if (weather.gustCool <= 0) {
    weather.gustCool = rand(5, 9);
    const force = (s === "autumn" ? 3.4 : s === "spring" ? 1.4 : 2.2) * (Math.random() < .5 ? -1 : 1);
    weather.gustT = rand(1.2, 2);
    weather.gustForce = force;
    if (mode === "playing") banner("돌풍!", "#ffffff");
  }
  weather.gustT = Math.max(0, weather.gustT - dt);
  windForce = weather.gustT > 0 ? weather.gustForce * Math.min(1, weather.gustT * 2) : 0;

  if (s === "summer") {
    if (!weather.storm) {
      weather.stormCool -= dt;
      if (weather.stormCool <= 0) { weather.storm = true; weather.stormT = rand(12, 16); if (mode === "playing") banner("폭풍우가 몰려옵니다", "#c9d8ff"); }
    } else {
      weather.stormT -= dt;
      weather.flashCool -= dt;
      if (weather.flashCool <= 0) { weather.flash = 1; weather.flashCool = rand(1.8, 4.5); tone(120, .3, "sawtooth", 40); kick(.12); }
      if (weather.stormT <= 0) { weather.storm = false; weather.stormCool = rand(30, 45); }
    }
  } else {
    weather.storm = false;
  }
  weather.flash = Math.max(0, weather.flash - dt * 2.2);
}

function weatherParticles(dt) {
  const s = seasonAt(P.y);
  const rates = { spring: 9, autumn: 8, winter: 45, summer: 0 };
  const rate = rates[s] || 0;
  weather.acc += rate * dt;
  while (weather.acc >= 1) {
    weather.acc -= 1;
    const x = rand(-WRAP - 1, WRAP + 1), y = camY + rand(4, 9);
    if (s === "spring") emit(x, y, rand(-1, 1), windForce * .6 + rand(-.3, .3), -rand(.8, 1.5), rand(-.2, .2), Math.random() < .5 ? 0xffc2d6 : 0xffffff, 6, .2);
    else if (s === "autumn") emit(x, y, rand(-1, 1), windForce * .8 + rand(-.5, .5), -rand(1, 1.8), 0, Math.random() < .5 ? 0xd9782d : 0xf0b43c, 6, .3);
    else if (s === "winter") emit(x, y, rand(-1, 1), windForce * .5 + rand(-.2, .2), -rand(1.2, 2.2), 0, 0xffffff, 6, .15);
  }
  if (weather.storm && P.hitT === null) {
    for (let i = 0; i < 2; i++) {
      const x = rand(-WRAP - 1, WRAP + 1), y = camY + rand(2, 8);
      emit(x, y, rand(-1, 1), 0, 0, 0, 0xcfe8ff, .01, 0);
    }
  }
}

function updateRain(dt) {
  const storm = weather.storm;
  rainMat.opacity = lerp(rainMat.opacity, storm ? .42 : 0, Math.min(1, dt * 4));
  rain.visible = rainMat.opacity > .01;
  if (!rain.visible) return;
  const arr = rainGeo.attributes.position.array;
  for (let i = 0; i < RAIN; i++) {
    rainY[i] -= 26 * dt;
    if (rainY[i] < -7) { rainY[i] += 15; rainX[i] = rand(-WRAP - 2, WRAP + 2); }
    const x = rainX[i] + windForce * .25, y = camY + rainY[i], z = rainZ[i];
    arr[i * 6] = x; arr[i * 6 + 1] = y + .5; arr[i * 6 + 2] = z;
    arr[i * 6 + 3] = x - .06; arr[i * 6 + 4] = y; arr[i * 6 + 5] = z;
  }
  rainGeo.attributes.position.needsUpdate = true;
}

/* ---------------- sky and lighting ---------------- */
const tgt = {
  top: new THREE.Color(), bottom: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(),
  hemi: new THREE.Color(), mount: new THREE.Color(), cloud: new THREE.Color(),
};
const cur = {
  top: new THREE.Color(SEASONS.spring.sky[0]), bottom: new THREE.Color(SEASONS.spring.sky[1]),
  fog: new THREE.Color(SEASONS.spring.fog), sun: new THREE.Color(SEASONS.spring.sun), hemi: new THREE.Color(SEASONS.spring.hemi),
  mount: new THREE.Color(SEASONS.spring.mount), cloud: new THREE.Color(SEASONS.spring.cloud),
};
let fogNear = 26, fogFar = 80, sunI = 2.2;
function applySeasonTargets(s) {
  const S = SEASONS[s];
  tgt.top.set(S.sky[0]); tgt.bottom.set(S.sky[1]); tgt.fog.set(S.fog); tgt.sun.set(S.sun);
  tgt.hemi.set(S.hemi); tgt.mount.set(S.mount); tgt.cloud.set(S.cloud);
  return S;
}
function updateSky(dt, t) {
  const S = applySeasonTargets(seasonAt(P.y));
  const k = Math.min(1, dt * 1.6);
  cur.top.lerp(tgt.top, k); cur.bottom.lerp(tgt.bottom, k); cur.fog.lerp(tgt.fog, k);
  cur.sun.lerp(tgt.sun, k); cur.hemi.lerp(tgt.hemi, k); cur.mount.lerp(tgt.mount, k); cur.cloud.lerp(tgt.cloud, k);
  skyU.uTop.value.copy(cur.top);
  skyU.uBottom.value.copy(cur.bottom);
  scene.fog.color.copy(cur.fog);
  fogNear = lerp(fogNear, S.near, k); fogFar = lerp(fogFar, S.far, k);
  scene.fog.near = fogNear; scene.fog.far = fogFar;
  sun.color.copy(cur.sun);
  sunI = lerp(sunI, S.sunI, k);
  sun.intensity = sunI + weather.flash * 2.5;
  hemi.color.copy(cur.hemi);
  hemi.groundColor.set(S.ground);
  hemi.intensity = 1.2 + weather.flash * 1.4;
  mountainMat.color.copy(cur.mount);
  cloudMat.color.copy(cur.cloud);
  const night = sstep(1500, 2100, P.maxY);
  skyU.uNight.value = night;
  skyU.uFlash.value = weather.flash * .8;
  starField.material.opacity = night * .9;
  auroraMat.uniforms.uAmp.value = night * .85;
  auroraMat.uniforms.uTime.value = t;
  aurora.position.y = camY + 18;
  rainMat.color.set(s2c(seasonAt(P.y)));
}
function s2c(s) { return s === "winter" ? 0xe6f3ff : 0xbfe0ff; }

/* ---------------- camera ---------------- */
let shakeX = 0, shakeY = 0;
function updateCamera(dt) {
  camTarget = Math.max(camTarget, P.y - 1.4);
  camY = lerp(camY, camTarget, 1 - Math.exp(-dt * 5));
  shake = Math.max(0, shake - dt * 2.5);
  shakeX = (Math.random() - .5) * shake * .25;
  shakeY = (Math.random() - .5) * shake * .25;
  camera.position.set(shakeX, camY + 2.3 + shakeY, 13);
  camera.lookAt(0, camY + 1.5, 0);
  sky.position.copy(camera.position);
  starField.position.copy(camera.position);
  mountains.position.set(0, camY - 3.2, 0);
  sun.position.set(-5, camY + 10, 8);
  sun.target.position.set(0, camY, 0);
  sun.target.updateMatrixWorld();
  for (const c of clouds) {
    if (c.position.y < camY - 14) c.position.y += 440;
    c.position.x += dt * .15;
    if (c.position.x > 14) c.position.x = -14;
  }
}

/* ---------------- input ---------------- */
function updateDir() {
  keyDir = (held.has("ArrowLeft") || held.has("KeyA") ? -1 : 0) + (held.has("ArrowRight") || held.has("KeyD") ? 1 : 0);
}
window.addEventListener("keydown", e => {
  const tag = e.target?.tagName;
  const gameKey = ["ArrowLeft", "ArrowRight", "KeyA", "KeyD", "Space"].includes(e.code);
  if (gameKey && !(tag === "BUTTON" || tag === "SELECT" || tag === "INPUT")) e.preventDefault();
  if (e.code === "KeyP" || e.code === "Escape") { if (!e.repeat) togglePause(); return; }
  if (e.code === "Space" && !e.repeat && (mode === "intro" || mode === "over" || mode === "paused")) { if (!(tag === "BUTTON")) act(); return; }
  if (["ArrowLeft", "ArrowRight", "KeyA", "KeyD"].includes(e.code)) { held.add(e.code); updateDir(); }
});
window.addEventListener("keyup", e => { held.delete(e.code); updateDir(); });
window.addEventListener("blur", () => { held.clear(); updateDir(); if (mode === "playing") togglePause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "playing") togglePause(); });
canvas.addEventListener("pointerdown", e => {
  e.preventDefault();
  unlockAudio();
  const r = canvas.getBoundingClientRect();
  touchDir = (e.clientX - r.left) < r.width / 2 ? -1 : 1;
  canvas.setPointerCapture(e.pointerId);
  if (mode === "intro" || mode === "over") act();
});
const stopTouch = () => { touchDir = 0; };
canvas.addEventListener("pointerup", stopTouch);
canvas.addEventListener("pointercancel", stopTouch);
$("action").addEventListener("click", act);
$("pause").addEventListener("click", togglePause);
$("sound").addEventListener("click", () => {
  sfxOn = !sfxOn;
  save("sound", sfxOn ? 1 : 0);
  $("sound").textContent = sfxOn ? "효과음 켜짐" : "효과음 꺼짐";
  $("sound").setAttribute("aria-pressed", String(sfxOn));
  unlockAudio();
  tone(540);
});
$("sound").textContent = sfxOn ? "효과음 켜짐" : "효과음 꺼짐";
$("sound").setAttribute("aria-pressed", String(sfxOn));

// season: persisted; takes effect on the next spawned platform
const seasonSelect = $("season-select");
seasonSelect.value = seasonPref;
seasonSelect.addEventListener("change", () => {
  save("season", seasonSelect.value);
  location.reload();
});

const charSelect = $("character-select");
charSelect.value = readStr("char", "explorer");
function refreshCharacterOptions() {
  const pilot = charSelect.querySelector('option[value="pilot"]');
  const unlocked = read("bestAlt") >= CHAR_UNLOCK;
  pilot.disabled = !unlocked;
  pilot.textContent = unlocked ? "루미 파일럿" : `루미 파일럿 (${CHAR_UNLOCK}m 달성 시 해제)`;
  if (!unlocked && charSelect.value === "pilot") charSelect.value = "explorer";
}
charSelect.addEventListener("change", () => {
  if (charSelect.value === "pilot" && read("bestAlt") < CHAR_UNLOCK) { charSelect.value = "explorer"; return; }
  save("char", charSelect.value);
  if (mode !== "intro") setHero(charSelect.value);
});
refreshCharacterOptions();

/* ---------------- resize and loop ---------------- */
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
resize();

let last = performance.now(), acc = 0;
const STEP = 1 / 120;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (mode === "playing" || mode === "hit") {
    acc += dt;
    while (acc >= STEP) { update(STEP); acc -= STEP; }
  } else {
    acc = 0;
    if (mode === "over" || mode === "paused") update(0);
  }
  updateWeather(dt);
  updateRain(dt);
  updateSky(dt, t);
  updateCamera(dt);
  animateHero(dt, t);
  if (mode === "playing") weatherParticles(dt);
  updateParticles(dt);
  renderer.render(scene, camera);
  updateHud();
  requestAnimationFrame(frame);
}

/* ---------------- test hook (read-only view for automated checks) ---------------- */
window.SkyHopper = { P, platforms, items, mode: () => mode, cam: () => camY };

/* ---------------- boot ---------------- */
setHero(charSelect.value === "pilot" && read("bestAlt") >= CHAR_UNLOCK ? "pilot" : "explorer");
resetWorld();
renderBadges();
screen("intro", "루미의 별빛 점프", introText(), "시작");
requestAnimationFrame(frame);
