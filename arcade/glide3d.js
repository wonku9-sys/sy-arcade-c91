/* 토리 활강 3D 장면 (three.js)
 * 산과 계곡이 솟은 지형 위를 실제로 날아가는 시점을 그립니다. 게임 규칙(점수·충돌·조종)은 sky-hopper.js 그대로이고,
 * 여기서는 하늘·지형·구름·장애물을 3D로 그려 2D 화면에 붙일 그림(canvas)만 돌려줍니다.
 * 좌표: x 오른쪽, y 위, 앞으로 갈수록 z가 작아짐(게임 거리 d → z = -d). 단위는 게임 단위 그대로. */
(() => {
  "use strict";
  const T = window.THREE;
  if (!T) { window.Glide3D = null; return; }

  const LEN = 17000, BACK = 1500;                     // 지형 길이(게임 거리 -1500 ~ 15500)
  const WIDTH = 9000, FLOOR = -1300;                  // 지형 폭, 계곡 바닥 높이
  const TEXEL = 5, TILE = 512;                        // 땅 무늬: 한 칸 512픽셀 = 2560 거리(높이 날 때 같은 무늬가 바둑판처럼 반복돼 보이지 않게 크게)

  let renderer = null, scene, camera, terrain, terrainTex, sunLight, hemi, cloudGroup, objGroup;
  // 파일로 바로 열어도(file://) WebGL에 쓸 수 있도록, 그림은 glide3d-tex.js에 글자로 넣어 둔 것만 씁니다
  const IMG = {};
  for (const [k, src] of Object.entries(window.GLIDE3D_TEX || {})) { const im = new Image(); im.src = src; IMG[k] = im; }
  const sprites = new Map();                          // 게임 물체 → 3D 스프라이트
  const texCache = new Map();
  let builtFor = "";

  /* ---- 부드러운 잡음(값 잡음)으로 산과 언덕 높이를 만듭니다 ---- */
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const smooth = t => t * t * (3 - 2 * t);
  function noise(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    const u = smooth(xf), v = smooth(zf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3) * 0.17;
  function heightAt(x, gz, flat) {
    const ax = Math.abs(x);
    const side = Math.pow(Math.min(1, Math.max(0, (ax - 650) / 2600)), 1.4);          // 가운데는 낮은 계곡, 양옆으로 갈수록 산
    const ridge = fbm(x * 0.00055 + 3.1, gz * 0.00042) * 1.0;
    const hills = (fbm(x * 0.0016, gz * 0.0016 + 7) - 0.5) * 2;
    return FLOOR + side * (900 + ridge * 900) * (flat ? 0.25 : 1) + hills * (flat ? 35 : 85);
  }

  function tex(img, repeat) {
    if (!img) return null;
    let t = texCache.get(img);
    if (!t) {
      t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
      texCache.set(img, t);
    }
    if (!t.__ok && img.complete && img.naturalWidth) { t.needsUpdate = true; t.__ok = true; }
    return t;
  }
  const ok = im => im && im.complete && im.naturalWidth > 0;

  function init(W, H) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }); }
    catch { renderer = null; return false; }
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.setClearColor(0x000000, 0);   // 하늘은 뒤에 2D로 그림
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(62, W / H, 20, 30000);
    sunLight = new T.DirectionalLight(0xfff1d6, 2.2); sunLight.position.set(2500, 3200, -6000);   // 앞쪽 오른편 낮은 해: 산의 한쪽 면이 밝고 반대쪽은 그늘
    scene.add(sunLight, sunLight.target);
    hemi = new T.HemisphereLight(0xcfe6ff, 0x4a5a3a, 1.0); scene.add(hemi);
    cloudGroup = new T.Group(); objGroup = new T.Group(); scene.add(cloudGroup, objGroup);
    return true;
  }

  /* 지형 사진을 날아가는 순서대로 이어 붙인 긴 무늬 (이음새 없는 GPT 항공 사진, 지형이 바뀌는 곳은 서서히 섞음) */
  function buildStrip(route) {
    const hs = route.map(([, len]) => Math.round(len / TEXEL)), total = hs.reduce((a, b) => a + b, 0), BL = 200;
    const c = document.createElement("canvas"); c.width = TILE * 4; c.height = total; const g = c.getContext("2d");
    const rows = (im, y0, h, gg) => { for (let y = 0; y < h; y += TILE) for (let q = 0; q < 4; q++) gg.drawImage(im, q * TILE, y0 + y, TILE, TILE); };
    let y = 0;
    route.forEach(([im], i) => {
      rows(im, y, hs[i], g);
      if (i > 0) {
        const tc = document.createElement("canvas"); tc.width = TILE * 4; tc.height = BL; const t2 = tc.getContext("2d");
        rows(route[i - 1][0], -(hs[i - 1] % TILE), BL + TILE, t2);
        t2.globalCompositeOperation = "destination-in";
        const gr = t2.createLinearGradient(0, 0, 0, BL); gr.addColorStop(0, "#000"); gr.addColorStop(1, "rgba(0,0,0,0)");
        t2.fillStyle = gr; t2.fillRect(0, 0, TILE * 4, BL); g.drawImage(tc, 0, y);
      }
      y += hs[i];
    });
    return c;
  }

  function buildTerrain(route, flatCity) {
    if (terrain) { scene.remove(terrain); terrain.geometry.dispose(); terrain.material.dispose(); if (terrainTex) terrainTex.dispose(); }
    const strip = buildStrip(route);
    terrainTex = new T.CanvasTexture(strip); terrainTex.colorSpace = T.SRGBColorSpace;
    terrainTex.wrapS = T.RepeatWrapping; terrainTex.wrapT = T.ClampToEdgeWrapping;
    terrainTex.anisotropy = renderer.capabilities.getMaxAnisotropy ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    const SX = 180, SZ = 360, geo = new T.BufferGeometry();
    const pos = new Float32Array((SX + 1) * (SZ + 1) * 3), uv = new Float32Array((SX + 1) * (SZ + 1) * 2), idx = [];
    const stripLen = strip.height * TEXEL, stripW = strip.width * TEXEL;
    for (let j = 0; j <= SZ; j++) for (let i = 0; i <= SX; i++) {
      const k = j * (SX + 1) + i, x = -WIDTH / 2 + WIDTH * i / SX, gz = -BACK + LEN * j / SZ;
      pos[k * 3] = x; pos[k * 3 + 1] = heightAt(x, gz, flatCity && Math.abs(x) < 2200); pos[k * 3 + 2] = -gz;
      uv[k * 2] = x / stripW; uv[k * 2 + 1] = 1 - Math.min(1, (gz + BACK) / stripLen);
    }
    for (let j = 0; j < SZ; j++) for (let i = 0; i < SX; i++) {
      const a = j * (SX + 1) + i, b = a + 1, c = a + SX + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);   // 위를 향하는 면
    }
    geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    terrain = new T.Mesh(geo, new T.MeshLambertMaterial({ map: terrainTex }));
    scene.add(terrain);
  }

  /* 구름: 발아래 구름층, 같은 높이의 뭉게구름(게임 물체), 높은 새털구름 */
  function buildClouds(img) {
    while (cloudGroup.children.length) { const s = cloudGroup.children.pop(); s.material.dispose(); }
    const rnd = (a, b) => a + Math.random() * (b - a);
    const add = (im, x, y, gz, w, op) => {
      if (!im) return;
      const m = new T.SpriteMaterial({ map: tex(im), transparent: true, opacity: op, depthWrite: false, fog: true });
      const s = new T.Sprite(m); const ar = (im.naturalHeight || 1) / (im.naturalWidth || 1);
      s.position.set(x, y, -gz); s.scale.set(w, w * ar, 1); s.userData.ar = ar; s.userData.w = w; cloudGroup.add(s);
    };
    const low = img.cloudLow, high = img.cloudHigh; if (!low.length) return;
    for (let i = 0; i < 28; i++) add(low[i % low.length], rnd(-3600, 3600), rnd(-1050, -820), rnd(200, LEN - BACK), rnd(650, 1300), rnd(0.55, 0.8));   // 발아래 구름: 사이로 땅이 보였다 가려짐
    if (high.length) for (let i = 0; i < 10; i++) add(high[i % high.length], rnd(-5000, 5000), rnd(900, 1500), rnd(1000, LEN), rnd(2500, 4200), 0.55);              // 높은 새털구름
  }

  function start(o) {
    const route = o.route.map(([k, len]) => [IMG[k], len]), low = o.cloudLow.map(k => IMG[k]).filter(ok), high = o.cloudHigh.map(k => IMG[k]).filter(ok);
    if (!route.every(([im]) => ok(im))) return false;                    // 그림이 아직 준비 안 됐으면 2D로
    if (!renderer && !init(o.W, o.H)) return false;
    o = Object.assign({}, o, { route, img: { cloudLow: low, cloudHigh: high } });
    const sc = Math.min(1.75, Math.max(1, o.scale || 1));                     // 큰 화면에서는 3D도 더 촘촘하게 그려 선명하게
    renderer.setSize(Math.round(o.W * sc), Math.round(o.H * sc), false);
    const key = o.routeKey;
    if (builtFor !== key) { buildTerrain(o.route, o.city); buildClouds(o.img); builtFor = key; }
    const [r, g, b] = o.fog;
    scene.fog = new T.Fog(new T.Color(r / 255, g / 255, b / 255), 2200, 13000);
    scene.background = null;
    for (const s of sprites.values()) { objGroup.remove(s); s.material.dispose(); }
    sprites.clear();
    return true;
  }

  /* 게임 물체 → 스프라이트 */
  function spriteFor(o, img) {
    let s = sprites.get(o);
    if (!s) {
      const m = new T.SpriteMaterial({ transparent: true, depthWrite: o.type !== "cloud", fog: true });
      s = new T.Sprite(m); sprites.set(o, s); objGroup.add(s);
    }
    if (img && ok(img)) { const t = tex(img); if (s.material.map !== t) { s.material.map = t; s.material.needsUpdate = true; } }
    return s;
  }

  function render(st) {
    if (!renderer) return null;
    const { d, px, py, bank, pitch, t, img, objs, dusk, mist } = st;
    // 카메라: 다람쥐 뒤 위쪽에서 따라가며, 선회하면 화면이 함께 기울어짐
    const camX = px * 0.75, camY = py + 120, camZ = -(d - 420);
    camera.position.set(camX, camY, camZ);
    camera.up.set(Math.sin(-bank * 0.28), Math.cos(bank * 0.28), 0);
    camera.lookAt(px * 0.9 + bank * 260, py - 230 - (pitch || 0) * 40, -(d + 1500));
    // 해질녘: 빛이 붉고 낮아짐
    sunLight.color.setRGB(1, 0.94 - dusk * 0.25, 0.84 - dusk * 0.4); sunLight.intensity = 2.2 - dusk * 0.6;
    if (scene.fog) scene.fog.near = 2200 - mist * 1800;
    // 구름 스프라이트는 앞뒤로 흘러가지 않게 고정, 지나간 구름은 앞쪽으로 다시 보냄(끝없는 하늘)
    for (const s of cloudGroup.children) { if (-s.position.z < d - 800) s.position.z -= LEN - BACK - 1200; }
    // 게임 물체는 2D로 겹쳐 그림(파일로 열 때 그림 보안 제한 때문)
    const seen = new Set();
    for (const o of (objs || [])) {
      if (!o.alive || o.sk) continue;
      const z = o.z - d; if (z > 9000 || z < -300) continue;
      let im = null, w = 60, y = o.y ?? -200, x = o.x;
      if (o.type === "cloud") { im = img.cloud(o); w = o.w * 3.2; }
      else if (o.type === "acorn") { im = img.acorn; w = 56; }
      else if (o.type === "fruit") { im = img.apple; w = 54; }
      else if (o.type === "ring") { im = img.ring; w = 170; }
      else if (o.type === "storm") { im = img.storm; w = 300; }
      else if (o.type === "balloon") { im = img.balloon; w = 140; }
      else if (o.type === "bird") { im = o.eagle ? img.eagle : img.crow(o); w = o.eagle ? 150 : 84; y += Math.sin(o.t * 2.1) * 14; }
      else continue;
      if (!ok(im)) continue;
      const s = spriteFor(o, im); seen.add(o);
      const ar = im.naturalHeight / im.naturalWidth;
      s.position.set(x, y, -o.z); s.scale.set(o.type === "bird" && o.vx < 0 ? -w : w, w * ar, 1);
      s.material.opacity = o.type === "cloud" ? (z > 0 ? 0.25 + 0.75 * Math.min(1, Math.max(0, (z - 150) / 900)) : 0.15) : 1;
      if (o.type === "ring") s.material.rotation = Math.sin(t * 1.3 + o.x) * 0.08;
    }
    for (const [o, s] of sprites) if (!seen.has(o)) { objGroup.remove(s); s.material.dispose(); sprites.delete(o); }
    for (const s of cloudGroup.children) if (s.material.map) tex(s.material.map.image);
    renderer.render(scene, camera);
    return renderer.domElement;
  }

  /* 3D 좌표 → 화면 좌표(다람쥐를 2D 그림으로 정확한 자리에 겹쳐 그리기 위함) */
  const v3 = T && new T.Vector3();
  function project(x, y, gz, W, H) {
    v3.set(x, y, -gz).project(camera);
    return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, s: 420 / Math.max(1, camera.position.distanceTo(new T.Vector3(x, y, -gz))) };
  }

  window.Glide3D = { start, render, project, heightAt, ready: () => !!renderer, has: k => ok(IMG[k]) };
})();
