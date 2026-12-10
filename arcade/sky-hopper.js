/* 토리의 점프 러시 · 2D 캔버스 버전
 * 왼쪽·가운데·오른쪽 세 줄기 나무를 따라 나뭇가지를 타고 위로 올라갑니다.
 * 탑 게임과 같은 방식(일반 스크립트 + 그림 파일)이라 file://로 열어도 실행됩니다.
 * 단위는 미터입니다. 화면 가로는 -3.2 ~ 3.2m, 세로는 바닥부터 약 11.4m입니다. */
(() => {
  "use strict";

  /* ---------------- helpers ---------------- */
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // 저장 키는 예전 3D 버전과 같습니다. 최고 기록과 업적이 그대로 이어집니다.
  const KEY = "sybiz-arcade-v1-sky-hopper";
  const read = (n, f = 0) => { try { const v = localStorage.getItem(KEY + "-" + n); return v === null ? f : (Number(v) || 0); } catch { return f; } };
  const readStr = (n, f = "") => { try { return localStorage.getItem(KEY + "-" + n) ?? f; } catch { return f; } };
  const save = (n, v) => { try { localStorage.setItem(KEY + "-" + n, String(v)); } catch {} };
  const fmt = n => Math.round(n).toLocaleString("ko-KR");
  const dayNumber = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
  const todayKey = () => String(dayNumber());
  const DAILY = [200, 300, 400, 500, 600, 800, 1000];
  const dailyTarget = () => DAILY[dayNumber() % DAILY.length];

  /* ---------------- tuning (1 unit = 1 m) ---------------- */
  const W = 540, H = 960;                 // 캔버스 논리 크기 (9:16)
  const HALF_W = 3.2;                     // 화면 가로: -3.2 ~ 3.2m
  const PPU = W / (HALF_W * 2);           // 1m 당 픽셀 수
  const VIEW_H = H / PPU;                 // 화면 세로 길이 (m)
  const GRAVITY = 30, JUMP_V = 12.6, SPRING_V = 16.5, JET_V = 6, FALL_CAP = 28;
  const MOVE = 6.8, BOOST = 1.45;         // 좌우 속도, 날개 신발일 때 배율
  const EDGE = 0.2;                       // 가지 끝 바깥 이 정도까지는 밟힌 것으로 봅니다
  const WALL_X = 2.7;                     // 좌우 이동 한계
  const TRUNK_X = [-2.3, 0, 2.3], TRUNK_HALF = 0.4;
  const GAP = [[-1.9, -0.4], [0.4, 1.9]]; // 시작 구간(기둥 3개)의 두 틈
  // 구간마다 나무 기둥 수가 달라집니다: 3그루·2그루·5그루·외나무
  const ZONE_LEN = 110;
  const LAYOUTS = {
    3: { xs: [-2.3, 0, 2.3], half: 0.4, name: "나무 3그루" },
    2: { xs: [-1.5, 1.5], half: 0.45, name: "굵은 나무 2그루" },
    5: { xs: [-2.6, -1.3, 0, 1.3, 2.6], half: 0.25, name: "촘촘한 나무 5그루" },
    1: { xs: [0], half: 0.6, name: "외나무 구간" },
  };
  const zoneCache = [3];
  function zoneKey(z) {
    while (zoneCache.length <= z) {
      const i = zoneCache.length, prev = zoneCache[i - 1], r = Math.sin(i * 91.7 + 13.3) * 43758.5453, u = r - Math.floor(r);
      let k = u < 0.34 ? 3 : u < 0.6 ? 2 : u < 0.8 ? 5 : 1;
      if (k === prev) k = prev === 3 ? 2 : prev === 2 ? 5 : prev === 5 ? 1 : 3;
      zoneCache.push(k);
    }
    return zoneCache[Math.max(0, z)];
  }
  const layoutAt = y => LAYOUTS[zoneKey(Math.floor(Math.max(0, y) / ZONE_LEN))];
  function gapsOf(L) {                      // 가지가 자랄 수 있는 틈: [왼끝, 오른끝, 뿌리쪽]
    if (L.xs.length === 1) return [[-2.45, L.xs[0] - L.half, "b"], [L.xs[0] + L.half, 2.45, "a"]];
    const g = [];
    for (let i = 0; i < L.xs.length - 1; i++) g.push([L.xs[i] + L.half, L.xs[i + 1] - L.half, null]);
    return g;
  }
  const SQ_SCALE = 0.38;                  // 다람쥐 그림 배율 (원본 256x256, 발은 (128, 236))
  const SEASON_LEN = 500, CHAR_UNLOCK = 300;
  // 지역: 숲 → 하늘 구름 → 우주 → 바닷속 → 사막 → 숲... (400m마다 되풀이). 지역 그림은 GPT가 만든 world_*.jpg
  const GLIDE_TIME = 2.8, ROUTE_LENGTH = 2000;                 // 집까지 한 번에 이어지는 길(2000m). 도착 뒤에는 처음부터 다시 돌며 무한 모드
  const WORLDS = [
    { id: "forest", start: 0, name: "숲", gravity: 1, glide: 2.7, color: "#a9efae" },
    { id: "cloud", start: 300, name: "하늘 구름", gravity: 0.86, glide: 1.9, color: "#c9edff", tip: "구름 위에서는 더 가볍게 떠올라요" },
    { id: "reef", start: 500, name: "바닷속", gravity: 0.70, glide: 2.0, color: "#a6fff1", tip: "물살을 타고 움직이는 발판에 착지하세요" },
    { id: "dunes", start: 800, name: "사막", gravity: 1.08, glide: 2.8, color: "#ffe1a3", tip: "금 간 사암 발판은 밟은 뒤 무너져요" },
    { id: "forest", start: 1100, name: "숲", gravity: 1, glide: 2.7, color: "#a9efae" },
    { id: "cloud", start: 1400, name: "하늘 구름", gravity: 0.86, glide: 1.9, color: "#c9edff", tip: "구름 위에서는 더 가볍게 떠올라요" },
    { id: "space", start: 1700, name: "우주", gravity: 0.58, glide: 1.8, color: "#ddd0ff", tip: "중력이 약해 더 높이 뛰어요" },
  ];
  function worldAt(height) {
    const local = Math.max(0, height) % ROUTE_LENGTH;
    for (let i = WORLDS.length - 1; i >= 0; i--) if (local >= WORLDS[i].start) return WORLDS[i];
    return WORLDS[0];
  }
  const FLOOR_SPEED = 0.5;                // 가만히 있으면 아래 바닥이 올라옵니다 (m/s)
  const BEETLE_H = 0.5;                   // 딱정벌레 머리 높이 기본값 (가지 위에서 재는 값). 실제로는 b.h를 씁니다

  /* ---------------- art (탑 게임의 그림을 그대로 씁니다) ---------------- */
  // 그림 경로는 여기 한 곳에 모아 둡니다. GPT 그림이 생기면 이 경로만 바꾸면 됩니다.
  const ART_DIR = "art/towers/";
  const ART = {
    idle: "squirrel2/idle.png", up: "squirrel2/up.png", fall: "squirrel2/fall.png", stun: "squirrel2/stun.png",
    wingUp: "squirrel2/wing_up.png", wingRun: "squirrel2/wing_run.png",
    wingA: Array.from({ length: 6 }, (_, i) => `squirrel2/wingA${i + 1}.png`),
    jumpA: Array.from({ length: 6 }, (_, i) => `squirrel2/jump${i + 1}.png`),
    idleA: Array.from({ length: 6 }, (_, i) => `squirrel2/idleA${i + 1}.png`),
    landA: Array.from({ length: 3 }, (_, i) => `squirrel2/landA${i + 1}.png`),
    hitA: Array.from({ length: 3 }, (_, i) => `squirrel2/hitA${i + 1}.png`),
    run: Array.from({ length: 12 }, (_, i) => `squirrel2/run${String(i + 1).padStart(2, "0")}.png`),
    foe: { spider: "foe/spider.png", cone: "foe/cone.png", beetle: "foe/beetle.png", worm: "foe/worm.png", snail: "foe/snail.png", fairy: "foe/fairy.png" },
    acorn: "item/gold.png", shield: "item/shield.png", wings: "item/wings.png",
    trunk: "tree/trunk_bark.jpg",
    trunks: { spring: "tree2/trunk_spring.jpg", summer: "tree2/trunk_summer.jpg", autumn: "tree2/trunk_autumn.jpg", winter: "tree2/trunk_winter.jpg" },
    season: ["petal1","petal2","petal_pair","leaf_oak","leaf_maple_green","leaf_round","maple_red","maple_orange","ginkgo","oak_dry","snow_crystal","snowball"],
    branch: { normal: "tree/branch_normal.png", ice: "tree/branch_ice.png", crumble: "tree/branch_crumble.png", spring: "tree/branch_spring.png" },
    bg: { night: "bg/night.jpg", spring: "bg/stage1.jpg", summer: "bg/stage3.jpg", autumn: "bg/stage6.jpg", winter: "bg/stage8.jpg", cloud: "bg/world_cloud.jpg", space: "bg/world_space.jpg", reef: "reef/underwater.webp", dunes: "bg/world_dunes.jpg" },
  };
  // 날아다니는 적: 폭(m), 날갯짓 속도(초당 프레임), 속도 범위, 좌우 판정 크기, 위아래 판정 크기, 왼쪽을 보는지, 이름
  const FLY = {
    owl:   { w: 1.15, fps: 8,  vx: [1.3, 2.2], hx: 0.6,  hy: 0.8,  left: false, wob: t => Math.sin(t * 3) * 0.18, name: "올빼미" },
    wasp:  { w: 0.95, fps: 22, vx: [2.2, 3.2], hx: 0.5,  hy: 0.55, left: true,  wob: t => Math.sin(t * 7) * 0.25, name: "말벌" },
    bat:   { w: 1.1,  fps: 12, vx: [1.6, 2.4], hx: 0.6,  hy: 0.6,  left: false, wob: t => Math.sin(t * 3.5) * 0.45, name: "박쥐" },
    crow:  { w: 1.05, fps: 9,  vx: [2.6, 3.4], hx: 0.55, hy: 0.6,  left: true,  wob: t => Math.sin(t * 2) * 0.1, name: "까마귀" },
  };
  const NAT_NAMES = ["raspberry", "cherry", "apple", "grape", "blueberry", "persimmon", "pear", "peach", "chestnut", "hazelnut", "mulberry", "gold_apple", "nest_eggs", "nest_empty", "nest_chick", "hive_small", "hive_bell", "hive_honey", "drop_leaf", "drop_long", "drop_fall", "drop_splash", "leaf_wet", "leaf_shake"];
  const FRUITS = { raspberry: ["산딸기", 30], cherry: ["체리", 30], blueberry: ["블루베리", 30], apple: ["사과", 50], pear: ["배", 50], peach: ["복숭아", 50], grape: ["포도", 60], persimmon: ["감", 60], chestnut: ["밤", 40, 1], hazelnut: ["개암", 40, 1], mulberry: ["오디", 40], gold_apple: ["황금 사과", 300, 0, true] };
  const FRUIT_KEYS = Object.keys(FRUITS), HIVES = { hive_small: 0.8, hive_bell: 0.7, hive_honey: 1.1 };
  const ALL_IMGS = [];
  const loadImg = path => { const im = new Image(); im.src = ART_DIR + path; ALL_IMGS.push(im); return im; };
  const SPR = {
    idle: loadImg(ART.idle), up: loadImg(ART.up), fall: loadImg(ART.fall), stun: loadImg(ART.stun),
    wingUp: loadImg(ART.wingUp), wingRun: loadImg(ART.wingRun), wingA: ART.wingA.map(loadImg), jumpA: ART.jumpA.map(loadImg), idleA: ART.idleA.map(loadImg), landA: ART.landA.map(loadImg), hitA: ART.hitA.map(loadImg),
    run: ART.run.map(loadImg),
    foe: Object.fromEntries(Object.entries(ART.foe).map(([k, v]) => [k, loadImg(v)])),
    nat: Object.fromEntries(NAT_NAMES.map(k => [k, loadImg(`nature/${k}.png`)])),
    walk: Object.fromEntries(["spider","beetle","worm","snail"].map(k => [k, Array.from({ length: 6 }, (_, i) => loadImg(`foe_anim/${k}_${i + 1}.png`))])),
    fly: Object.fromEntries(Object.keys(FLY).map(k => [k, Array.from({ length: 6 }, (_, i) => loadImg(`foe_anim/${k}_${i + 1}.png`))])),
    acorn: loadImg(ART.acorn), shield: loadImg(ART.shield), wings: loadImg(ART.wings), fairy: loadImg("foe/fairy.png"),
    trunk: loadImg(ART.trunk),
    trunks: Object.fromEntries(Object.entries(ART.trunks).map(([k, v]) => [k, loadImg(v)])),
    bran: Object.fromEntries(["swing", "crumble", "spring", "spring2", "spring3", "spring4", "spring5", "ice"].map(k => [k, Array.from({ length: 4 }, (_, i) => loadImg(`tree2/${k}_${i + 1}.png`))])),
    season: Object.fromEntries(ART.season.map(n => [n, loadImg(`season/${n}.png`)])),
    branch: Object.fromEntries(Object.entries(ART.branch).map(([k, v]) => [k, loadImg(v)])),
    bg: Object.fromEntries(Object.entries(ART.bg).map(([k, v]) => [k, loadImg(v)])),
    reef: {                                                                  // 바닷속 실사 그림(GPT): 물고기 8종, 복어, 해파리, 발판 5종, 소품
      fish: ["clownfish","yellow_tang","blue_tang","longnose_butterflyfish","royal_gramma","green_chromis","emperor_angelfish","coral_grouper"].map(n => loadImg(`reef/${n}_swim.webp`)),
      puffer: loadImg("reef/puffer_swim.webp"), puff: loadImg("reef/puffer_inflate.webp"), jelly: loadImg("reef/jellyfish_pulse.webp"),
      plat: ["basalt","limestone","table_coral","purple_reef","dark_reef"].map(n => loadImg(`reef/${n}.webp`)),
      props: ["staghorn_coral","sea_fan","reef_rock","scallop_shell","tube_sponges"].map(n => loadImg(`reef/${n}.webp`)),
      grass: loadImg("reef/eelgrass_sway.webp"), beams: loadImg("reef/sunbeams.webp"),
    },
  };
  const ready = im => im && im.complete && im.naturalWidth > 0;
  const pilotCache = new Map();
  // 파일럿은 같은 그림에 파란 빛을 얹습니다 (파일럿용 그림 파일은 따로 두지 않습니다)
  function pilotOf(im) {
    if (!im.naturalWidth) return im;
    let c = pilotCache.get(im);
    if (!c) {
      c = document.createElement("canvas");
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext("2d");
      g.drawImage(im, 0, 0);
      g.globalCompositeOperation = "source-atop";                     // 파일럿: 털색은 그대로 두고 아주 옅게만 푸른빛(진하게 덮으면 뿌옇게 보임)
      g.fillStyle = "rgba(70, 150, 255, 0.12)";
      g.fillRect(0, 0, c.width, c.height);
      pilotCache.set(im, c);
    }
    return c;
  }

  /* ---------------- canvas and camera ---------------- */
  const canvas = $("board");
  const ctx = canvas.getContext("2d");
  let DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  // 선명도: 화면에 실제로 보이는 크기만큼 그림을 그림(전체 화면·큰 모니터에서 늘어나 뿌옇게 보이지 않게)
  function fitRenderScale() {
    const r = canvas.getBoundingClientRect(); if (!r.height) return;
    const want = Math.min(2.5, Math.max(1, (r.height * (window.devicePixelRatio || 1)) / H));
    const next = Math.round(want * 4) / 4;
    if (Math.abs(next - DPR) < 0.01) return;
    DPR = next; canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  }
  window.addEventListener("resize", () => setTimeout(fitRenderScale, 80));
  document.addEventListener("fullscreenchange", () => setTimeout(fitRenderScale, 120));
  window.addEventListener("load", () => setTimeout(fitRenderScale, 150));
  let camY = 0;                           // 화면 맨 아래의 세계 높이 (m). 올라갈수록 커집니다
  const sx = x => (x + HALF_W) * PPU;
  const sy = y => H - (y - camY) * PPU;

  /* ---------------- shared state ---------------- */
  const SEASON_KEYS = ["spring", "summer", "autumn", "winter"];
  const SEASON_NAME = { spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };
  const LEAF = {
    spring: ["#8fd16a", "#6fbf55", "#c5ef9c"], summer: ["#4fa83a", "#3d8f2e", "#7fcf62"],
    autumn: ["#e08a2a", "#f0b43c", "#c95f22"], winter: ["#9bbd8a", "#6f9a6a", "#e4f1e0"],
  };
  const TINT = {
    spring: "rgba(255,240,200,0.06)", summer: "rgba(10,40,10,0.08)",
    autumn: "rgba(255,150,60,0.14)", winter: "rgba(200,230,255,0.3)",
  };
  const seasonPref = readStr("season", "auto");
  const seasonAt = h => seasonPref === "auto" ? SEASON_KEYS[Math.floor(Math.max(0, h) / SEASON_LEN) % 4] : seasonPref;
  let lastSeason = "", bgFrom = "spring", bgTo = "spring", bgMix = 1;
  let mode = "intro";                     // intro · playing · paused · hit · over
  let lastTap = 0, lastLay = null, lastWorld = "forest", glidePointer = null;
  const AIR_DETAILS = 25;
  let keyDir = 0, touchDir = 0, shake = 0, clock = 0;
  const held = new Set();
  let skinPilot = false;
  const STARS = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * 0.7, z: Math.random() < 0.8 ? 1.5 : 2.5, p: rand(0, 6.28) }));
  const RAIN = Array.from({ length: 90 }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(900, 1300) }));
  const weather = { gustT: 0, gustForce: 0, gustCool: 5, storm: false, stormT: 0, stormCool: 30, flash: 0, flashCool: 3, acc: 0, rainA: 0 };
  let windForce = 0;

  /* ---------------- world objects ---------------- */
  const platforms = [], items = [], owls = [], beetles = [];
  const parts = [], fx = [];              // parts: 튀는 효과, fx: 꽃잎·낙엽·눈
  let nextY = 0, camTarget = 0, glideNext = 100;                          // glideNext: 이 높이를 넘으면 활강 잎이 꼭 하나 나옵니다(100m, 그 뒤 200m마다)
  const P = {};

  function resetPlayer() {
    Object.assign(P, {
      x: 0, y: 0.05, prevY: 0, vx: 0, vy: JUMP_V, maxY: 0, combo: 0, maxCombo: 0, acorns: 0, bonus: 0,
      hp: 100, hurtT: 9, air: true, wait: false, twist: 0, glideLeft: GLIDE_TIME, gliding: false, jet: 0, inv: 1.2, shield: false, sq: 0, landT: 9, ice: 0, hitT: null, face: 1, milestone: 0, runT: 0, topLand: 0,
    });
  }
  // kind: normal · swing(흔들림) · crumble(부러짐) · spring(탄력 버섯) · ice(겨울 얼음 가지)
  function addBranch(o) {
    const pl = { world: worldAt(o.y).id, kind: "normal", amp: 0, speed: 1, phase: 0, dx: 0, fuse: -1, broken: false, drop: 0, vdrop: 0, free: [], ...o };
    if (pl.kind === "crumble" && pl.hp === undefined) pl.hp = Math.random() < 0.45 ? 3 : 2;      // 부러지기까지 밟을 수 있는 횟수
    platforms.push(pl);
    return pl;
  }
  const plX = pl => [pl.bx1 + pl.dx, pl.bx2 + pl.dx];
  function addItem(type, x, y, kind) { items.push({ type, kind, x, y, t: rand(0, 6), alive: true }); }
  function addSnake(pl) {                                              // 가지를 따라 기어 다니는 뱀
    const mid = (pl.bx1 + pl.bx2) / 2;
    owls.push({ kind: "snake", pl, x: mid, y: pl.y + 0.12, vx: 0, t: rand(0, 6), t2: 0, dy: 0, hx: 0.3, hy: 0.25, alive: true, dir: Math.random() < 0.5 ? -1 : 1, st: "patrol", sT: 0, raise: 0, strike: 0, cool: 0, len: 1.15 });
  }
  function addFrog(pl) {                                               // 청개구리: 가지 위에 앉아 있다가 다가가면 혀를 쏩니다
    const mid = (pl.bx1 + pl.bx2) / 2;
    owls.push({ kind: "frog", pl, x: mid, y: pl.y + 0.12, vx: 0, t: rand(0, 6), t2: 0, dy: 0, hx: 0.3, hy: 0.4, alive: true, dir: Math.random() < 0.5 ? -1 : 1, st: "idle", sT: 0, cool: 0, hop: 0 });
  }
  function addHive(cx, y) {
    const skin = ["hive_small", "hive_bell", "hive_honey"][Math.floor(Math.random() * 3)];
    owls.push({ kind: "hive", skin, x: cx, y: y + 1.25, vx: 0, t: rand(0, 6), t2: 0, dy: 0, hx: 0.42, hy: 0.5, angry: false, alive: true });
  }
  function addIcicle() {
    owls.push({ kind: "icicle", x: clamp(P.x + rand(-1.4, 1.4), -2.8, 2.8), y: camY + VIEW_H - 0.5, vx: 0, vy: 0, warn: 1.1, t: rand(0, 6), t2: 0, dy: 0, hx: -1, hy: 0.4, alive: true });
  }
  function addDrop() {
    owls.push({ kind: "drop", x: clamp(P.x + rand(-1.7, 1.7), -2.8, 2.8), y: camY + VIEW_H - 0.5, vx: 0, vy: 0, warn: 0.9, t: rand(0, 6), t2: 0, dy: 0, hx: -1, hy: 0.32, alive: true });
  }
  function addOwl(y, diff, kind = "owl") {
    const dir = Math.random() < 0.5 ? -1 : 1, f = FLY[kind];
    owls.push({ kind, x: -dir * (HALF_W + 0.6), y, vx: dir * rand(f.vx[0], f.vx[1]) * (1 + diff * 0.5), t: rand(0, 6), t2: 0, dy: 0, hx: f.hx, hy: f.hy, alive: true });
  }
  function addSpider(y) {
    owls.push({ kind: "spider", x: Math.random() < 0.5 ? -1.15 : 1.15, y, base: y, vx: 0, t: rand(0, 6), t2: 0, dy: 0, hx: 0.42, hy: 0.55, alive: true });
  }
  function addTrunkBug() {                                             // 나무 기둥에 붙어 오르내리는 딱정벌레/사슴벌레
    const stag = Math.random() < 0.4, tx = TRUNK_X[(Math.random() * 3) | 0], up = Math.random() < 0.5;
    owls.push({ kind: "trunkbug", stag, x: tx + rand(-0.18, 0.18), bx: tx, y: camY + VIEW_H * 0.85, vx: 0, vy: up ? rand(0.5, 0.9) : -rand(0.5, 0.9), t: rand(0, 6), t2: 0, dy: 0, hx: stag ? 0.42 : 0.34, hy: stag ? 0.42 : 0.34, alive: true });
  }
  function addPoop(b) {                                                // 새가 위에서 똥을 떨어뜨립니다
    owls.push({ kind: "poop", x: b.x, y: b.y - 0.2, vx: 0, vy: -1, t: rand(0, 6), t2: 0, dy: 0, hx: 0.22, hy: 0.28, alive: true });
  }
  function addBurr() {                                                 // 가을: 가끔 위에서 가시 밤송이가 떨어집니다
    owls.push({ kind: "burr", x: rand(-2.0, 2.0), y: camY + VIEW_H + 0.6, vx: rand(-0.3, 0.3), vy: -2.0, t: rand(0, 6), t2: 0, dy: 0, hx: 0.3, hy: 0.35, alive: true });
  }
  function addCone() {
    owls.push({ kind: "cone", x: rand(-2.0, 2.0), y: camY + VIEW_H + 0.6, vx: 0, vy: -2.5, t: rand(0, 6), t2: 0, dy: 0, hx: 0.3, hy: 0.4, alive: true });
  }
  const WALKERS = { beetle: { w: 1.0, h: 0.5, speed: [0.7, 1.3], name: "딱정벌레" }, worm: { w: 0.95, h: 0.32, speed: [0.35, 0.7], name: "애벌레" }, snail: { w: 0.8, h: 0.42, speed: [0.2, 0.45], name: "달팽이" } };
  function addBeetle(pl) {
    const r = Math.random(), skin = r < 0.5 ? "beetle" : r < 0.78 ? "worm" : "snail", w = WALKERS[skin];
    beetles.push({ pl, skin, h: w.h, x: (pl.bx1 + pl.bx2) / 2 + rand(-0.25, 0.25), dir: Math.random() < 0.5 ? -1 : 1, speed: rand(w.speed[0], w.speed[1]), alive: true });
  }

  function spawnRows() {
    while (nextY < camY + VIEW_H + 2.5) {
      const y0 = nextY;
      const season = seasonAt(y0);
      const diff = clamp(y0 / 1400, 0, 1);
      const world = worldAt(y0), inForest = world.id === "forest";
      const distances = { cloud: [1.45, 1.8], space: [1.8, 2.3], reef: [1.45, 1.75], dunes: [1.55, 1.85] };
      nextY += inForest ? lerp(1.6, 2.2, diff) * rand(0.9, 1.05) : rand(...distances[world.id]);
      const y = nextY;
      const r = Math.random();
      let kind = season === "winter" ? "ice" : "normal";
      if (y0 > 50 && r < 0.14) kind = "swing";
      else if (y0 > 30 && r < 0.26) kind = "crumble";
      else if (r < 0.33) kind = "spring";
      const wide = Math.random();                       // 가지 길이도 다양하게: 짧은 가지, 보통, 긴 가지
      const swingAmp = kind === "swing" ? (y0 > 250 && Math.random() < 0.4 ? 0.8 : 0.28) : 0;   // 높이 올라가면 크게 좌우로 미끄러지는 가지
      const gaps = gapsOf(layoutAt(y0)), [a, b, root] = gaps[Math.floor(Math.random() * gaps.length)];
      let L = kind === "spring" ? rand(0.9, 1.1) : wide < 0.22 ? rand(0.75, 0.9) : wide > 0.8 ? rand(1.5, 1.85) : rand(1.0, 1.4);
      if (b - a >= 1.8 && kind !== "spring" && Math.random() < 0.45) L = b - a;      // 긴 다리 가지: 이 나무에서 저 나무로 달려 건너갑니다
      L = Math.min(L, b - a - 0.02);
      const fromLeft = root === "a" ? true : root === "b" ? false : Math.random() < 0.5;   // 기둥 쪽에서 뻗을지, 반대쪽에서 뻗을지
      let bx1 = fromLeft ? a : b - L, bx2 = fromLeft ? a + L : b;
      if (!inForest) {                                   // 다른 지역: 기둥 없이 떠 있는 발판
        const previous = platforms[platforms.length - 1];
        const center = previous ? (previous.bx1 + previous.bx2) / 2 : 0;
        const nextX = clamp(center + rand(-1.25, 1.25), -1.9, 1.9);
        L = rand(world.id === "cloud" ? 1.55 : 1.15, world.id === "cloud" ? 1.85 : 1.6);
        const step = Math.floor((y0 % ROUTE_LENGTH - world.start) / 2) % 4;
        kind = "normal";
        if (step !== 0 && (step === 1 || r < 0.4)) kind = world.id === "cloud" ? "spring" : world.id === "dunes" ? "crumble" : "swing";
        bx1 = nextX - L / 2; bx2 = nextX + L / 2;
      }
      const pl = addBranch({
        kind, bx1, bx2, y, amp: !inForest && kind === "swing" ? (world.id === "reef" ? 0.38 : 0.28) : swingAmp, speed: rand(0.9, 1.4), phase: rand(0, 6.28),
        free: inForest ? [fromLeft ? bx2 : bx1] : [bx2],
      });
      const cx = (bx1 + bx2) / 2;
      if (kind !== "spring" && Math.random() < (inForest && season === "autumn" ? 0.7 : 0.45)) addItem("acorn", cx + rand(-0.35, 0.35), y + 1.0);
      if (Math.random() < (inForest && season === "autumn" ? 0.36 : 0.2)) addItem("fruit", cx + rand(-0.5, 0.5), y + rand(0.7, 1.2), Math.random() < 0.04 ? "gold_apple" : FRUIT_KEYS[Math.floor(Math.random() * (FRUIT_KEYS.length - 1))]);
      if (inForest && y0 > 40 && kind !== "spring" && Math.random() < 0.035) addItem("nest", cx, y + 0.3, y0 > 200 && Math.random() < 0.35 ? "eagle" : ["sparrow", "empty", "chick"][Math.floor(Math.random() * 3)]);
      if (inForest && y0 > 100 && kind !== "spring" && Math.random() < 0.05) addHive(cx, y);
      if (inForest && y0 > 40 && kind !== "spring" && Math.random() < 0.04) addItem("helper", cx, y + 0.75, ["toucan", "sloth", "koala", "sloth"][Math.floor(Math.random() * 4)]);   // 원숭이는 실사 그림이 없어 빼고, 긴 팔로 돌려 던지기는 나무늘보가 함
      if (inForest && y0 > 20 && season === "autumn" && kind !== "spring" && Math.random() < 0.18) addItem("burr", cx + rand(-0.4, 0.4), y + 0.55);
      if (inForest && y0 > 30 && kind === "normal" && L > 1.2 && Math.random() < 0.05) addFrog(pl);
      else if (inForest && y0 > 50 && (kind === "normal" || kind === "swing") && L > 1.2 && Math.random() < 0.07) addSnake(pl);
      const roll = Math.random();
      if (y0 >= glideNext && kind !== "spring") { addItem("glide", cx, y + 1.0); glideNext = y0 + 200; }
      else if (roll < 0.02) addItem("wings", cx, y + 1.0);
      else if (roll < 0.06) addItem("shield", cx, y + 1.0);
      else if (roll < 0.085) addItem("fairy", cx, y + 1.0);
      else if (y0 > 80 && roll < 0.1) addItem("tornado", cx, y + 1.0);
      else if (y0 > 140 && roll < 0.118) addItem("glide", cx, y + 1.0);
      const stormBoost = weather.storm ? 0.06 : 0;
      if (inForest && y0 > 90 && Math.random() < 0.1 + stormBoost) {
        const pool = ["owl"]; if (y0 > 150) pool.push("wasp"); if (y0 > 220) pool.push("bat"); if (y0 > 300) pool.push("crow");
        addOwl(y + rand(0.2, 1.0), diff, pool[Math.floor(Math.random() * pool.length)]);
      }
      if (inForest && y0 > 60 && Math.random() < 0.06) addSpider(y + rand(0.8, 1.4));
      if (inForest && y0 > 140 && Math.random() < 0.05) addCone();
      if (inForest && y0 > 35 && (kind === "normal" || kind === "ice") && L > 1.1 && Math.random() < 0.12) addBeetle(pl);
    }
  }

  function resetWorld() {
    platforms.length = items.length = owls.length = beetles.length = 0;
    parts.length = fx.length = 0;
    resetPlayer();
    camY = camTarget = P.y - VIEW_H * 0.38;
    nextY = 0; lastLay = null; glideNext = 100;
    // 시작 가지: 왼쪽 기둥에서 오른쪽 기둥까지 가로지릅니다
    addBranch({ kind: "normal", bx1: GAP[0][0], bx2: GAP[1][1], y: 0, free: [] });
    spawnRows();
  }

  /* ---------------- effects ---------------- */
  function spark(x, y, vx, vy, g, color, life, size, kind, list = parts) {
    if (list.length > 320) list.shift();
    list.push({ x, y, vx, vy, g, color, life, max: life, size, kind, r: rand(0, 6), vr: rand(-4, 4) });
  }
  function burst(x, y, color, n, speed = 3, g = 9) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.3, 1) * speed;
      spark(x, y, Math.cos(a) * s, Math.sin(a) * s + 1, g, color, rand(0.4, 0.9), rand(2, 4.5), "dot");
    }
  }
  function updateParts(dt) {
    for (const list of [parts, fx]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0 || p.y < camY - 1) { list.splice(i, 1); continue; }
        p.vy -= p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += p.vr * dt;
      }
    }
  }

  /* ---------------- audio and text ---------------- */
  let ac = null, sfxOn = read("sound", 1) === 1;
  function unlockAudio() {
    if (!sfxOn) return;
    try {
      const A = window.AudioContext || window.webkitAudioContext;
      if (A) { ac ??= new A(); if (ac.state === "suspended") ac.resume().catch(() => {}); loadSfx(); }
    } catch {}
  }
  /* ---- 샘플 효과음 (Kenney CC0, arcade/audio/CREDITS.txt) : 없거나 못 읽으면 합성음으로 대체됩니다 ---- */
  const SFX_GROUPS = {
    land: ["land1", "land2", "land3"], step_g: ["step_g1", "step_g2", "step_g3"], step_s: ["step_s1", "step_s2"], perfect: ["perfect"], edge: ["edge"],
    spring: ["spring"], crack: ["crack"], break: ["break"], ice: ["ice"], acorn: ["acorn"], fruit: ["fruit"], nest: ["nest"], hurt: ["hurt"], die: ["die"],
    stomp: ["stomp"], bell: ["bell"], check: ["check"], click: ["click"], select: ["select"], back: ["back"], puff: ["puff"], splat: ["splat"], burr: ["burr"], thud: ["thud"],
  };
  let mst = null;
  function master() {                                                       // 전체 소리를 키우되 깨지지 않게 눌러 주는 마스터
    if (mst) return mst;
    const c = ac.createDynamicsCompressor(), g = ac.createGain(); g.gain.value = 1.5;
    c.threshold.value = -14; c.ratio.value = 6; c.connect(g); g.connect(ac.destination);
    return (mst = c);
  }
  const sfxBuf = {}; let sfxLoading = false;
  function loadSfx() {
    if (sfxLoading || !ac) return; sfxLoading = true;
    for (const n of new Set(Object.values(SFX_GROUPS).flat())) {
      try { fetch(`audio/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ac.decodeAudioData(b)).then(buf => { sfxBuf[n] = buf; }).catch(() => {}); } catch {}
    }
  }
  function sfx(group, vol = 1, rate = 1) {                                   // 재생했으면 true, 소리 파일이 아직 없으면 false(합성음 사용)
    if (!sfxOn || !ac || ac.state !== "running") return false;
    const list = SFX_GROUPS[group]; if (!list) return false;
    const b = sfxBuf[list[(Math.random() * list.length) | 0]]; if (!b) return false;
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = b; src.playbackRate.value = rate * (0.94 + Math.random() * 0.12); g.gain.value = vol * 1.8;
    src.connect(g); g.connect(master()); src.start(); return true;
  }
  function landSfx(pl) {                                                      // 착지: 가지 종류와 계절에 맞는 소리
    if (pl && pl.kind === "ice") return sfx("ice", 0.7);
    const ok = sfx("land", 0.75); sfx(seasonAt(P.y) === "winter" ? "step_s" : "step_g", 0.35); return ok;
  }
  function tone(f, d = 0.1, type = "sine", f2 = f, delay = 0, vol = 0.22) {
    if (!sfxOn || !ac || ac.state !== "running") return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(master());
    o.start(t); o.stop(t + d + 0.02);
  }
  /* ---- 합성 소리(파일 없이 코드로 만든 소리: 저작권 문제 없음) : 바람·비·회오리·활강·천둥·추락 ---- */
  let noiseBuf = null; const amb = {};
  function noise() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); let b0 = 0;
    for (let i = 0; i < d.length; i++) { b0 = b0 * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b0 * 9 + (Math.random() * 2 - 1) * 0.08; }   // 부드러운 갈색 잡음
    return noiseBuf;
  }
  function layer(name, type, f, q) {
    if (amb[name]) return amb[name];
    const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise(); src.loop = true; flt.type = type; flt.frequency.value = f; flt.Q.value = q; g.gain.value = 0;
    src.connect(flt); flt.connect(g); g.connect(master()); src.start();
    return (amb[name] = { flt, g });
  }
  function setLayer(name, vol, freq) {
    const L = amb[name]; if (!L) return;
    L.g.gain.setTargetAtTime(vol * 2, ac.currentTime, 0.25);
    if (freq) L.flt.frequency.setTargetAtTime(freq, ac.currentTime, 0.25);
  }
  function burstNoise(vol, d, type, f, f2, delay = 0) {                      // 짧은 잡음 소리(똑, 철퍼덕, 우르릉)
    if (!sfxOn || !ac || ac.state !== "running") return;
    const t = ac.currentTime + delay, src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise(); flt.type = type; flt.frequency.setValueAtTime(f, t); flt.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 1.6, t + Math.min(0.03, d / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(flt); flt.connect(g); g.connect(master()); src.start(t, Math.random()); src.stop(t + d + 0.05);
  }
  function thunderSfx() { burstNoise(0.9, 2.2, "lowpass", 500, 60); burstNoise(0.5, 1.4, "lowpass", 900, 90, 0.25); }
  function splatSfx() { burstNoise(0.7, 0.22, "lowpass", 1800, 300); tone(160, 0.14, "sine", 70, 0.02); }
  function breakSfx() { burstNoise(0.8, 0.35, "bandpass", 1400, 260); burstNoise(0.5, 0.25, "lowpass", 700, 150, 0.12); tone(120, 0.2, "square", 55, 0.05); }
  let hopN = 0;
  function hopSfx(h = 1, v = 1) {                                             // 오락실 점프음: 네모파로 "뿅!" (연속 점프할수록 음이 올라감)
    const f = 330 * (1 + Math.min(hopN, 8) * 0.045) * h; hopN = clock - (hopSfx.t || -9) < 1.4 ? hopN + 1 : 0; hopSfx.t = clock;
    tone(f, 0.07, "square", f * 1.5, 0, 0.12); tone(f * 1.5, 0.1, "square", f * 2.4, 0.06, 0.12);
    if (v > 1) { tone(f * 2.4, 0.08, "square", f * 3.2, 0.15, 0.1); tone(f * 3.2, 0.12, "square", f * 4, 0.22, 0.1); }
  }
  function coinSfx() { tone(988, 0.07, "square", 988, 0, 0.12); tone(1319, 0.25, "square", 1319, 0.07, 0.12); }   // 띠링! 도토리 코인음
  /* ---- 오락실 배경음악(8비트, 직접 작곡한 곡이라 저작권 없음) ---- */
  const BGM_MEL = [0,4,7,12,9,7,4,7, 5,9,12,9,7,4,2,4, 0,4,7,12,14,12,9,7, 5,7,9,7,4,2,0,-1];
  const BGM_BASS = [0,0,5,5,0,0,7,7];                                         // 마디마다 2박씩
  let bgmT = 0, bgmI = 0, bgmOn = true;
  function bgmNote(t, f, d, type, vol) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(master()); o.start(t); o.stop(t + d + 0.02);
  }
  function updateBgm() {
    if (!bgmOn || !(mode === "playing" || mode === "glide")) { bgmT = 0; return; }
    const now = ac.currentTime, step = mode === "glide" ? 0.24 : 0.19;      // 활강 중엔 느긋하게
    if (bgmT < now) bgmT = now + 0.05;
    while (bgmT < now + 0.35) {
      const i = bgmI % 32, m = BGM_MEL[i];
      if (m >= 0) bgmNote(bgmT, 523.25 * Math.pow(2, m / 12), step * (mode === "glide" ? 2.6 : 1.7), mode === "glide" ? "triangle" : "square", mode === "glide" ? 0.07 : 0.032);
      if (i % 4 === 0) { const r = BGM_BASS[(i >> 2) % 8]; bgmNote(bgmT, 130.81 * Math.pow(2, r / 12), step * 3.2, "triangle", 0.07); }
      if (mode !== "glide" && i % 2 === 1) burstNoise(0.04, 0.04, "highpass", 6000, 6000, bgmT - now);             // 하이햇
      bgmT += step; bgmI++;
    }
  }
  function bugSfx(k) {                                                        // 곤충은 건드렸을 때만 소리가 납니다 (k: beetle·stag·worm·snail·wasp)
    if (k === "wasp") { for (let i = 0; i < 6; i++) tone(210 + (i % 2) * 40, 0.06, "sawtooth", 250, i * 0.05, 0.1); return; }
    if (k === "worm" || k === "snail") { tone(900, 0.1, "sine", 300, 0, 0.14); burstNoise(0.35, 0.18, "lowpass", 1500, 300, 0.03); return; }
    const lo = k === "stag" ? 0.75 : 1;                                       // 딱정벌레·사슴벌레: 딱! 하는 껍질 소리 + 부르르 날개 떨림
    burstNoise(0.7, 0.05, "bandpass", 3200 * lo, 1800, 0); tone(150 * lo, 0.05, "square", 90, 0, 0.2);
    for (let i = 0; i < 5; i++) tone((300 + (i % 2) * 70) * lo, 0.05, "sawtooth", 330 * lo, 0.06 + i * 0.045, 0.09);
  }
  function thudSfx() { tone(95, 0.18, "sine", 45); burstNoise(0.4, 0.12, "lowpass", 400, 120); }
  function uiSfx(k) { if (k === "back") tone(420, 0.08, "triangle", 300); else tone(k === "select" ? 720 : 560, 0.07, "triangle", k === "select" ? 900 : 640); }
  function fallSfx() { tone(620, 0.9, "sine", 140); tone(310, 1.0, "triangle", 70, 0.08); burstNoise(0.35, 0.9, "lowpass", 900, 120); }   // 힘없이 떨어지는 아쉬운 소리
  function updateAmbience() {                                                // 매 프레임: 상황에 맞는 바람·비·질주 소리
    if (!sfxOn || !ac || ac.state !== "running") { for (const k in amb) setLayer(k, 0); return; }
    const playing = mode === "playing" || mode === "glide";
    updateBgm();
    layer("wind", "bandpass", 500, 0.8); layer("rain", "highpass", 3200, 0.4); layer("whirl", "bandpass", 700, 2.2); layer("rush", "highpass", 1400, 0.6);
    const hi = clamp((P.y - 20) / 160, 0, 1);
    const upT = mode === "playing" ? clamp((P.vy - 9) / 18, 0, 1) : 0;                       // 빠르게 솟구칠수록 1에 가까움
    updateAmbience.up = (updateAmbience.up || 0) + (upT - (updateAmbience.up || 0)) * (upT > (updateAmbience.up || 0) ? 0.08 : 0.025);   // 커질 땐 빠르게, 도착하면 천천히 잔잔해짐
    const upW = updateAmbience.up;
    setLayer("wind", playing ? (mode === "glide" ? 0.07 : 0.042 + Math.sin(clock * 0.45) * 0.012 + Math.sin(clock * 1.1) * 0.006) + hi * 0.04 + Math.abs(windForce) * 0.025 + upW * 0.2 : 0, 380 + hi * 500 + Math.abs(windForce) * 160 + upW * 900);
    setLayer("rain", playing && mode === "playing" ? weather.rainA * 0.22 : 0);
    const swg = mode === "playing" && P.swing ? P.swing : null, tor = mode === "playing" && P.twist > 0, bird = mode === "playing" && P.helper > 0 && P.helperKind === "toucan";
    setLayer("whirl", swg ? 0.05 + Math.min(0.17, swg.t * 0.2) : tor ? 0.16 : mode === "playing" && P.jet > 0 && !bird ? 0.1 : 0,
      swg ? 350 + swg.t * 650 : 500 + Math.sin(clock * 6) * 260 + 400);                  // 돌리는 동안 휘~ 점점 높아짐 / 회오리는 윙윙
    setLayer("rush", mode === "playing" ? upW * 0.1 : 0, 1100 + upW * 1100);   // 위로 솟구칠 때 바람 가르는 소리
    if (bird && clock - (updateAmbience.wT || 0) > 0.3) { updateAmbience.wT = clock; burstNoise(0.16, 0.2, "bandpass", 700, 260); burstNoise(0.08, 0.12, "highpass", 1800, 900, 0.1); }   // 푸드덕 날갯짓
    const gl = mode === "glide" && G ? 0.055 + (G.sp || 0) * 0.1 + (G.boost > 0 ? 0.03 : 0) : 0;
    if (mode === "glide") setLayer("rush", gl, 1100 + (G && G.sp ? G.sp * 1800 : 0));
    if (mode === "playing" && P.vy < -11 && clock - (updateAmbience.fT || 0) > 1.6) { updateAmbience.fT = clock; burstNoise(0.18, 1.0, "bandpass", 500, 1600); }   // 빠르게 떨어질 때 바람 가르는 소리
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
  function kick(amount) { shake = Math.max(shake, amount); }

  /* ---------------- physics ---------------- */
  function beetleOn(pl, x) {
    return beetles.find(b => b.alive && b.pl === pl && Math.abs(x - b.x) < 0.55);
  }

  let wetMsgT = -99;
  function land(pl) {
    const [x1, x2] = plX(pl);
    const center = (x1 + x2) / 2, half = Math.max(0.2, (x2 - x1) / 2);
    const impact = -P.vy;
    if (pl.jv === undefined) pl.jv = rand(0.95, 1.12);                           // 가지마다 튀어오르는 힘이 조금씩 다릅니다
    if (pl.kind === "spring" && pl.power === undefined) pl.power = MUSH_POWER[mushType(pl)];                 // 버섯 종류마다 튀는 높이가 다름: 광대 보통 · 젤리 슈퍼 · 영지 낮게
    const cen = 1 + 0.07 * (1 - Math.min(1, Math.abs(P.x - center) / half));      // 가운데에 닿을수록 조금 더 높이
    P.vy = pl.kind === "spring" ? SPRING_V * pl.power : JUMP_V * pl.jv * cen;
    hopSfx(pl.kind === "spring" ? 1.6 : 1, pl.kind === "spring" ? 1.5 : 1);
    if (pl.kind === "spring" && pl.power > 1.3) floatText("젤리 버섯! 슈퍼 점프!", "#ffb07a");
    pl.pressT = 0; pl.pressAmp = pl.kind === "spring" ? 0.3 : clamp(0.08 + impact / 120, 0.08, 0.2);
    P.y = pl.y;
    P.air = true;
    P.landT = 0; P.gliding = false; P.glideLeft = GLIDE_TIME;
    P.sq = clamp(impact / 18, 0.3, 1);
    if (pl.kind === "ice") P.ice = 0.9;
    else if (pl.world === "forest" && weather.storm && pl.kind !== "spring") {                  // 여름 소나기: 젖은 가지는 미끄럽습니다
      P.ice = 0.6;
      if (clock - wetMsgT > 6) { wetMsgT = clock; floatText("젖은 가지! 미끄러워요", "#9fd0ff"); }
    }
    if (pl.kind === "spring") pl.boing = 0.4;
    if (pl.kind === "crumble" && pl.fuse < 0) {
      pl.hp = (pl.hp || 1) - 1; pl.crack = 0.3;
      if (pl.hp <= 0) pl.fuse = 0.35;
      else { sfx("crack", 0.8) || tone(200, 0.1, "square", 120); burst((pl.bx1 + pl.bx2) / 2, pl.y, "#8a6a4a", 5, 2, 6); floatText(`삐걱! ${pl.hp}번 더 버텨요`, "#ffd9a0"); }
    }
    // 이미 올라온 높이보다 낮은 가지에서는 점수·콤보가 오르지 않습니다 (제자리 점프로 점수 쌓기 방지)
    if (pl.y <= P.topLand + 0.01) {
      if (pl.kind === "spring") { sfx("spring", 0.8) || tone(260, 0.2, "triangle", 780); kick(0.08); }
      else landSfx(pl) || tone(330, 0.08, "sine", 420);
      return;
    }
    P.topLand = pl.y;
    const edge = Math.abs(P.x - center) / half;
    burst(P.x, pl.y + 0.05, pl.kind === "ice" ? "#dff4ff" : "#c8a06a", 6, 2, 6);
    if (pl.kind === "spring") {
      sfx("spring", 0.8) || tone(260, 0.2, "triangle", 780);
      burst(P.x, pl.y + 0.3, "#ff8a5a", 10, 4, 4);
      kick(0.12);
    } else if (edge < 0.28) {
      P.combo++;
      P.maxCombo = Math.max(P.maxCombo, P.combo);
      const bonus = 10 * Math.min(P.combo, 10);
      P.bonus += bonus;
      floatText(`완벽 x${P.combo} +${bonus}`, "#ffd54a");
      burst(P.x, pl.y + 0.4, "#ffd54a", 14, 3.5, 6);
      landSfx(pl); sfx("perfect", 0.45) || (tone(660), tone(880, 0.12, "triangle", 1100, 0.08));
      kick(0.08);
    } else if (edge > 0.85) {
      P.bonus += 15;
      floatText("아슬아슬! +15", "#9fe8ff");
      landSfx(pl); sfx("edge", 0.6) || tone(540, 0.08, "sine", 480);
    } else {
      if (P.combo >= 3) floatText("콤보 끊김", "#ff9279");
      P.combo = 0;
      landSfx(pl) || tone(330, 0.12, "sine", 520);
    }
  }

  // 딱정벌레를 위에서 밟으면 처치하고 한 번 더 튀어 오릅니다
  function stomp(b, top) {
    b.alive = false;
    P.vy = JUMP_V * 0.9;
    P.y = top;
    P.landT = 0; P.air = true; P.gliding = false; P.glideLeft = GLIDE_TIME;
    P.bonus += 30;
    burst(b.x, top + 0.1, "#c9b6ff", 16, 4, 6);
    sfx("stomp", 0.9) || tone(700, 0.1, "square", 1000); bugSfx(b.skin === "worm" || b.skin === "snail" ? b.skin : "beetle");
    floatText(`${WALKERS[b.skin].name} 처치 +30`, "#d9ccff");
    kick(0.08);
  }

  const MUSH_POWER = [1.12, 1.45, 0.88, 1.28, 1.0];                                                // 0 붉은 광대버섯 · 1 젤리버섯 · 2 영지버섯
  const mushType = (pl) => Math.floor(Math.abs(pl.phase) * 977) % 5;
  const HP_MAX = 100, AIR_COST = 12;
  // 공중 도약: 한 번 뛴 뒤 공중에서 한 번 더 박차고 오릅니다. 에너지를 씁니다 (위기 탈출용)
  function airJump() {
    if (mode !== "playing" || !P.air || P.jet > 0 || P.hp <= AIR_COST + 1) return;
    P.air = false;
    P.hp -= AIR_COST; P.hurtT = 0.2;
    P.vy = Math.max(P.vy, 0) + 10.5;
    P.sq = 0.4;
    for (let i = 0; i < 10; i++) spark(P.x + rand(-0.3, 0.3), P.y + 0.1, rand(-1, 1), -rand(1, 3), 0, "#fff3b0", 0.5, 3, "dot");
    sfx("puff", 0.7) || tone(620, 0.12, "triangle", 1100);
    floatText(`공중 도약! 에너지 -${AIR_COST}`, "#fff0a0");
  }
  function heal(n) {
    if (P.hp >= HP_MAX) return;
    P.hp = Math.min(HP_MAX, P.hp + n);
    P.healT = 0;
  }
  function hit(reason, dmg = 25) {
    if (mode !== "playing") return;
    if (reason.includes("새똥")) { P.splat = 2.6; sfx("splat", 0.8) || splatSfx(); }                              // 똥이 화면에 튀어 시야를 잠깐 가립니다
    if (reason.includes("사슴벌레")) bugSfx("stag"); else if (reason.includes("딱정벌레")) bugSfx("beetle"); else if (reason.includes("애벌레")) bugSfx("worm"); else if (reason.includes("달팽이")) bugSfx("snail"); else if (reason.includes("말벌")) bugSfx("wasp");
    P.hp -= dmg;
    P.hurtT = 0;
    if (P.hp > 0) {                       // 에너지가 남았으면 튕겨 나가고 잠깐 무적으로 계속 갑니다
      P.inv = 1.4;
      P.vy = Math.max(P.vy, 5.5);
      P.vx = -Math.sign(P.vx || P.face || 1) * 3.5;
      P.combo = 0;
      burst(P.x, P.y + 0.6, "#ff7a7a", 14, 4, 6);
      sfx("hurt", 0.9) || tone(240, 0.18, "sawtooth", 100);
      kick(0.25);
      floatText(`${reason} 에너지 -${dmg}`, "#ff9279");
      return;
    }
    P.hp = 0;
    mode = "hit";
    P.hitT = 0;
    P.vy = 6;
    P.vx = -Math.sign(P.vx || 1) * 3;
    P.combo = 0;
    burst(P.x, P.y + 0.6, "#9b6bff", 16, 4, 6);
    sfx("die", 1) || tone(220, 0.25, "sawtooth", 70);
    if (reason.includes("추락") || reason.includes("떨어")) fallSfx();
    kick(0.35);
    floatText(reason, "#ff9279");
  }

  function collide() {
    for (const it of items) {
      if (!it.alive || it.given || Math.abs(P.x - it.x) > (it.kind === "sloth" || it.kind === "koala" ? 0.9 : 0.5) || Math.abs(P.y + 0.45 - it.y) > (it.kind === "sloth" || it.kind === "koala" ? 0.9 : 0.6)) continue;
      const busy = P.swing || P.jet > 0 || P.twist > 0 || P.helper > 0 || P.rocket > 0;            // 도움·회오리는 한 번에 하나씩: 진행 중이면 겹치지 않고 그냥 지나감
      if (busy && (it.type === "tornado" || (it.type === "helper" && it.kind !== "koala"))) continue;
      if (it.type === "helper" && (it.kind === "sloth" || it.kind === "koala")) it.given = clock; else it.alive = false;
      if (it.type === "acorn") {
        P.acorns++;
        burst(it.x, it.y, "#ffd45a", 14, 3, 4);
        coinSfx();
        floatText("+50 도토리", "#ffe36a");
      } else if (it.type === "fruit") {
        const [nm, pts, ac, sh] = FRUITS[it.kind];
        P.bonus += pts; if (ac) P.acorns += ac; if (sh) P.shield = true;
        heal(sh ? HP_MAX : pts >= 50 ? 25 : 18);
        burst(it.x, it.y, it.kind === "gold_apple" ? "#ffd45a" : "#ff8a7a", 12, 3, 4);
        sfx("fruit", 0.8) || tone(820, 0.1, "sine", 1240);
        floatText(`${nm} +${pts} · 에너지 회복`, "#ffd6a0");
        if (sh) banner("황금 사과! 보호막", "#ffe36a");
      } else if (it.type === "nest") {
        burst(it.x, it.y, "#f2e6c8", 12, 3, 4);
        sfx("nest", 0.7) || tone(600, 0.15, "triangle", 900);
        if (it.kind === "empty") {                      // 빈 둥지: 안전하게 쉬어 가는 곳
          P.bonus += 40; P.acorns += 1; heal(10);
          floatText("빈 둥지에서 한숨 돌렸어요 +40", "#fff0c8");
        } else if (it.kind === "chick") {               // 새끼 새: 어미가 달려듭니다
          P.bonus += 120; P.acorns += 2; heal(12);
          floatText("아기 새를 만났어요 +120", "#fff0c8");
          if (Math.random() < 0.7) { addOwl(P.y + 1, 0.5, "crow"); banner("어미 새가 쫓아옵니다!", "#ffb0a0"); }
        } else if (it.kind === "eagle") {               // 독수리 둥지: 보상이 크지만 독수리가 급습합니다
          P.bonus += 300; P.acorns += 5; heal(30);
          floatText("독수리 알! +300", "#ffe9a0");
          addOwl(P.y + 0.8, 0.8, "crow");
          const e = owls[owls.length - 1]; e.eagle = true; e.vx *= 1.5; e.hx *= 1.6; e.hy *= 1.6;
          banner("독수리가 덮쳐옵니다!", "#ff9a8a");
          kick(0.2);
        } else {                                        // 참새 둥지
          P.bonus += 100; P.acorns += 3; heal(15);
          floatText("알을 주웠어요 +100", "#fff0c8");
          if (Math.random() < 0.35) { addOwl(P.y + 1, 0.5, "crow"); banner("어미 새가 쫓아옵니다!", "#ffb0a0"); }
        }
      } else if (it.type === "burr") {                // 밤송이: 먹으면 가시에 찔려 아래로 뚝!
        if (P.shield) { P.shield = false; burst(it.x, it.y, "#9fe8ff", 12, 4, 5); banner("보호막이 가시를 막았어요"); }
        else {
          hit("밤송이 가시!", 8); P.vy = -17; P.vx = 0; P.inv = Math.max(P.inv, 1.2);
          burst(it.x, it.y, "#7a9a3a", 14, 5, 6); sfx("burr", 0.9) || tone(200, 0.2, "sawtooth", 90); floatText("앗 따가워! 밑으로 뚝~", "#ffb28a");
        }
      } else if (it.type === "helper") {              // 착한 동물: 만나면 도와줍니다
        burst(it.x, it.y, "#fff2a8", 16, 4, 3); tone(660, 0.3, "triangle", 1200);
        const hk = it.kind;
        if (hk === "toucan") {
          P.jet = P.helper = 2.6; P.helperKind = hk; P.vy = Math.max(P.vy, 6);
          banner("큰부리새가 태워 줘요! 위로~", "#fff0a0");
        } else if (hk === "koala") { heal(35); P.bonus += 80; floatText("코알라가 힘을 나눠 줬어요", "#d8ffd0"); banner("코알라: 기운 내요!", "#d8ffd0"); }
        else {                                                          // 나무늘보: 긴 팔로 다람쥐를 위로 쭉 던져 올려 줍니다
          P.swing = { t: 0, x: it.x, y: it.y - 0.2, kind: hk }; P.vy = 0; P.vx = 0; P.inv = Math.max(P.inv, 3);   // 먼저 붙잡아 빙글빙글 돌린 뒤 던집니다
          tone(260, 0.3, "triangle", 420); tone(180, 1.2, "sawtooth", 760, 0.25, 0.1); banner(hk === "monkey" ? "원숭이가 긴 팔로 붙잡았어요! 빙글빙글~" : "나무늘보가 붙잡았어요! 빙글빙글~", "#fff0c8");
        }
      } else if (it.type === "fairy") {
        P.shield = true; P.acorns += 3; heal(40);
        burst(it.x, it.y, "#ffd0f0", 26, 4, 2);
        tone(880, 0.2, "triangle", 1320); tone(1320, 0.25, "sine", 1760, 0.12);
        P.fairyT = 3.2; P.fairyFlash = 0.6; P.fairyRing = 0;                        // 요정이 다람쥐 곁을 돌며 반짝이고, 화면이 환해집니다
        const wish = Math.floor(Math.random() * 3);                                  // 요정의 소원: 날개 신발 / 완전 회복 / 도토리 비
        if (wish === 0) { P.jet = Math.max(P.jet, 4); banner("요정의 소원: 날개 신발! 쭉쭉 올라가요", "#ffd0f0"); }
        else if (wish === 1) { heal(100); P.inv = Math.max(P.inv, 3); banner("요정의 소원: 에너지 가득 + 3초 무적!", "#ffd0f0"); }
        else { for (let i = 0; i < 9; i++) addItem("acorn", P.x + rand(-1.8, 1.8), P.y + 1.2 + i * 0.7); banner("요정의 소원: 도토리 비!", "#ffd0f0"); }
      } else if (it.type === "glide") {
        burst(it.x, it.y, "#aef0c0", 18, 4, 2);
        startGlide(Math.random() < 0.5 ? "seoul" : "sky");
        return;
      } else if (it.type === "tornado") {
        P.jet = 3.4; P.twist = 3.4;
        burst(it.x, it.y, "#bfe8ff", 22, 5, 1);
        tone(300, 0.5, "sawtooth", 900); burstNoise(0.5, 0.9, "bandpass", 300, 1800);
        banner("회오리! 하늘 높이 날아오릅니다", "#bfe8ff");
        kick(0.2);
      } else if (it.type === "shield") {
        P.shield = true;
        burst(it.x, it.y, "#8fe8ff", 12, 3, 2);
        tone(740, 0.15, "triangle", 1100);
        banner("보호막 획득", "#9fe8ff");
      } else {
        P.jet = 4;
        burst(it.x, it.y, "#ffb07a", 14, 4, 2);
        tone(400, 0.3, "sawtooth", 800);
        banner("날개 신발 4초! 더 빨라집니다", "#ffb07a");
        kick(0.1);
      }
    }
    for (const f of owls.concat(beetles)) {
      if (!f.alive) continue;
      const isBeetle = !!f.pl;
      const fy = isBeetle ? f.pl.y + f.h * 0.6 : f.y + (f.dy || 0);
      if (isBeetle) {
        // 딱정벌레는 머리 위에서 내려오는 것이 밟기이므로, 몸통 높이에 겹칠 때만 부딪힙니다
        if (Math.abs(P.x - f.x) > 0.6 || P.y >= f.pl.y + f.h - 0.17 || P.y + 0.9 <= f.pl.y) continue;
      } else if (Math.abs(P.x - f.x) > f.hx || Math.abs(P.y + 0.45 - fy) > f.hy) {
        continue;
      }
      if (P.jet > 0) {
        f.alive = false;
        burst(f.x, fy, "#ffe066", 16, 4, 6);
        tone(900, 0.08, "square", 300);
      } else if (P.shield) {
        f.alive = false;
        P.shield = false;
        burst(f.x, fy, "#9fe8ff", 18, 4, 5);
        tone(520, 0.2, "triangle", 260);
        kick(0.2);
        banner("보호막이 막았습니다");
      } else if (P.inv <= 0) {
        const dmg = isBeetle ? 20 : { drop: 12, spider: 25, cone: 30, icicle: 35, hive: 30, snake: 22, frog: 14, burr: 22, poop: 5, trunkbug: 16, jelly: 20, puffer: 18, crow: f.eagle ? 38 : 25, wasp: 15 }[f.kind] || 22;
        hit(isBeetle ? `${WALKERS[f.skin].name}에 부딪혔어요!` : `${f.kind === "spider" ? "거미" : f.kind === "cone" ? "솔방울" : f.kind === "burr" ? "밤송이" : f.kind === "poop" ? "새똥" : f.kind === "trunkbug" ? (f.stag ? "사슴벌레" : "딱정벌레") : f.kind === "jelly" ? "해파리" : f.kind === "puffer" ? "복어" : f.kind === "drop" ? "물방울" : f.kind === "icicle" ? "고드름" : f.kind === "hive" ? "벌집" : f.kind === "snake" ? "뱀" : f.kind === "frog" ? "청개구리" : (f.eagle ? "독수리" : FLY[f.kind].name)}에 맞았어요!`, dmg);
        return;
      }
    }
  }

  function startJump() {                                                  // 시작·다시 시작 때는 버튼(스페이스·방향키·화면 터치)을 눌러야 첫 점프를 합니다
    if (mode !== "playing" || !P.wait || clock - P.waitT < 0.25) return;
    P.wait = false; P.vy = JUMP_V; P.air = true; P.landT = 0; P.sq = 0.6; hopSfx(1, 1);
    for (let i = 0; i < 8; i++) spark(P.x + rand(-0.3, 0.3), P.y + 0.1, rand(-1, 1), -rand(0.5, 2), 0, "#fff3b0", 0.4, 3, "dot");
  }

  function update(dt) {
    if (P.wait) {                                                          // 가지 위에서 기다리는 중: 누르면 뜁니다
      P.vy = 0; P.vx = 0; P.prevY = P.y; P.air = false; P.landT = 9; P.inv = Math.max(P.inv, 0.5);
      if (clock - (P.waitHint || 0) > 2.2) { P.waitHint = clock; banner("스페이스 · 방향키 · 화면을 누르면 점프!", "#fff0a0"); }
      return;
    }
    if (P.swing) {                                                          // 나무늘보가 다람쥐를 잡고 두 바퀴 돌린 뒤 슝~ 하고 던집니다
      const sw = P.swing; sw.t += dt;
      const tt = Math.max(0, sw.t - 0.25), ang = tt * tt * 10 + tt * 5 - 1.2, r = 0.55 + Math.min(0.75, sw.t * 0.9);   // 0.25초 붙잡아 끌어당기고, 점점 빨라지며 반지름이 커짐
      const gx = sw.x + Math.cos(ang) * r, gy = sw.y + Math.sin(ang) * r * 0.8, pull = Math.min(1, sw.t / 0.25);
      P.x = P.x + (gx - P.x) * (sw.t < 0.25 ? pull * 0.5 : 1); P.y = P.y + (gy - P.y) * (sw.t < 0.25 ? pull * 0.5 : 1); P.prevY = P.y; P.vx = P.vy = 0; P.spin = ang + Math.PI / 2;
      if (sw.t > 0.3) kick(0.02 + tt * 0.03);
      if (Math.random() < dt * 40) spark(P.x, P.y, rand(-1, 1), rand(-1, 1), 0, "#fff0c8", 0.35, 2.4, "dot");
      if (sw.t >= 1.35) {
        P.swing = null; P.spin = 0; P.vy = 28; P.air = true; P.inv = Math.max(P.inv, 1.8); P.bonus += 80; P.acorns += 2; kick(0.3);
        P.x = clamp(sw.x, -2.8, 2.8); P.y = sw.y + 0.6;
        burst(P.x, P.y, "#d9c08a", 20, 5, 4); P.rocket = 1.4; tone(300, 0.35, "sawtooth", 1000); tone(700, 0.2, "triangle", 1300, 0.1);
        floatText(sw.kind === "monkey" ? "슝~! 원숭이가 던져 올려 줬어요 +80" : "슝~! 나무늘보가 던져 올려 줬어요 +80", "#fff0c8");
      }
      return;
    }
    if (P.splat > 0) P.splat -= dt;
    if (P.fairyT > 0) { P.fairyT -= dt; if (P.fairyFlash > 0) P.fairyFlash -= dt; P.fairyRing = (P.fairyRing || 0) + dt; }
    P.jet = Math.max(0, P.jet - dt); P.helper = Math.max(0, (P.helper || 0) - dt);
    if (P.rocket > 0) { P.rocket -= dt; if (Math.random() < dt * 90) spark(P.x + rand(-0.15, 0.15), P.y - 0.2, rand(-0.4, 0.4), -rand(1, 3), 0, "#fff3c0", 0.5, 3, "dot"); }
    P.inv = Math.max(0, P.inv - dt);
    P.hurtT += dt; P.healT = (P.healT ?? 9) + dt;
    P.ice = Math.max(0, P.ice - dt);
    P.landT += dt;
    P.sq = lerp(P.sq, 0, Math.min(1, dt * 9));
    if (P.hitT !== null) P.hitT += dt;
    if (mode === "playing") {
      const dir = keyDir || touchDir;
      const speed = MOVE * (P.jet > 0 ? BOOST : P.gliding ? 1.22 : 1);
      const k = P.ice > 0 ? 2.2 : P.landT < 0.12 ? 14 : 7;
      P.vx += (dir * speed - P.vx) * Math.min(1, dt * k);
      if (dir) P.face = Math.sign(dir);
      if (Math.abs(P.vy) < 4 && Math.abs(P.vx) > 0.5) P.runT += dt * (4 + Math.abs(P.vx));
    } else {
      P.vx *= Math.max(0, 1 - dt * 2.5);
    }
    const worldNow = worldAt(P.maxY);
    P.gliding = mode === "playing" && P.jet <= 0 && P.vy < 0 && P.glideLeft > 0 && (held.has("Space") || glidePointer !== null);
    const current = worldNow.id === "reef" ? Math.sin(P.y * 0.35 + clock * 0.9) * 2 : worldNow.id === "cloud" ? Math.sin(clock * 1.3) * 1.4 : worldNow.id === "dunes" ? Math.sin(clock * 0.7) * 1.8 : 0;
    P.vx += (windForce + current) * dt;
    if (P.jet > 0) {
      P.vy += ((P.twist > 0 ? 17 : JET_V) - P.vy) * Math.min(1, dt * 10);
      if (P.twist > 0) { P.twist -= dt; P.vx *= 0.9; P.x += (Math.sin(clock * 5) * 1.8 - P.x * 0.5) * dt; P.inv = Math.max(P.inv, 0.5); }
      if (Math.random() < dt * 40) spark(P.x, P.y + 0.3, rand(-0.6, 0.6), -rand(0.5, 1.5), 0, "#ffe9a8", 0.5, 2.5, "dot");
    } else if (P.gliding) {                               // 낙하 늦추기: 날개를 펼쳐 천천히 떨어집니다
      P.glideLeft = Math.max(0, P.glideLeft - dt);
      P.vy = Math.max(P.vy - 2.4 * dt, -worldNow.glide);
    } else {
      P.vy -= GRAVITY * worldNow.gravity * dt;
    }
    P.vy = Math.max(P.vy, -FALL_CAP);
    P.prevY = P.y;
    P.y += P.vy * dt;
    const nx = P.x + P.vx * dt;
    if (nx < -WALL_X || nx > WALL_X) P.vx = 0;
    P.x = clamp(nx, -WALL_X, WALL_X);
    P.maxY = Math.max(P.maxY, P.y);

    // 내려오는 중에 가지 위에 닿으면 착지 (살아 있는 딱정벌레 위면 밟기)
    if (mode === "playing" && P.vy <= 0 && P.jet <= 0) {
      for (const pl of platforms) {
        if (pl.broken) continue;
        const [x1, x2] = plX(pl);
        if (P.x <= x1 - EDGE || P.x >= x2 + EDGE) continue;
        const b = beetleOn(pl, P.x);
        const top = b ? pl.y + b.h : pl.y;   // 딱정벌레가 있으면 머리 위가 발판입니다
        if (P.prevY >= top - 0.001 && P.y <= top) {
          if (b) stomp(b, top); else land(pl);
          break;
        }
      }
    }
    if (mode === "playing") collide();
    if (mode === "playing") {
      if (P.y < camY - 0.9) { gameOver("추락!"); return; }
      altitudeMilestones();
      const lay = layoutAt(P.y);
      if (lay !== lastLay) { if (lastLay) banner(lay.name + "이 나타납니다", "#d8f0b8"); lastLay = lay; }
      spawnRows();
    }
    if (mode === "hit" && P.hitT > 1.1) { gameOver("기절!"); return; }
    updatePlatforms(dt);
    updateItems();
    updateOwls(dt);
    updateBeetles(dt);
  }

  function updatePlatforms(dt) {
    for (let i = platforms.length - 1; i >= 0; i--) {
      const pl = platforms[i];
      if (pl.kind === "swing") pl.dx = Math.sin(clock * pl.speed + pl.phase) * pl.amp;
      if (pl.boing > 0) pl.boing -= dt;
      if (pl.crack > 0) pl.crack -= dt;
      if (pl.pressT !== undefined) { pl.pressT += dt; if (pl.pressT > 0.7) pl.pressT = undefined; }
      if (pl.fuse > 0) {
        pl.fuse -= dt;
        if (pl.fuse <= 0) { pl.broken = true; burst((pl.bx1 + pl.bx2) / 2, pl.y, "#8a6a4a", 12, 3, 8); sfx("break", 0.9) || breakSfx(); }
      }
      if (pl.broken) { pl.vdrop += GRAVITY * 0.6 * dt; pl.drop -= pl.vdrop * dt; }
      if (pl.y + pl.drop < camY - 8) {
        platforms.splice(i, 1);
        for (const b of beetles) if (b.pl === pl) b.alive = false;
      }
    }
  }

  function updateItems() {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (!it.alive || it.y < camY - 1.5) items.splice(i, 1);
    }
  }

  let dropT = 2, iceT = 3, burrT = 6, bugT = 4, fishT = 3;
  function updateOwls(dt) {
    if (worldAt(P.maxY).id === "reef" && mode === "playing") {                                          // 바닷속: 복어와 해파리
      fishT -= dt;
      if (fishT <= 0) {
        fishT = rand(3.5, 6.5);
        if (Math.random() < 0.5) { const d = Math.random() < 0.5 ? -1 : 1; owls.push({ kind: "puffer", x: -d * (HALF_W + 1.2), y: camY + VIEW_H * rand(0.35, 0.95), vx: d * rand(0.9, 1.5), vy: 0, puff: 0, t: rand(0, 6), t2: 0, dy: 0, hx: 0.36, hy: 0.34, alive: true }); }
        else owls.push({ kind: "jelly", x: rand(-2.2, 2.2), y: camY + VIEW_H + 0.8, vx: 0, vy: -rand(0.35, 0.7), t: rand(0, 6), t2: 0, dy: 0, hx: 0.4, hy: 0.42, alive: true });
      }
    }
    if (worldAt(P.maxY).id === "forest" && mode === "playing") { bugT -= dt; if (bugT <= 0) { addTrunkBug(); bugT = rand(6, 11); } }     // 기둥 곤충
    if (worldAt(P.maxY).id === "forest" && seasonAt(P.y) === "autumn" && mode === "playing") { burrT -= dt; if (burrT <= 0) { addBurr(); burrT = rand(5, 9); } }     // 가을: 밤송이가 떨어집니다
    if (worldAt(P.maxY).id === "forest" && seasonAt(P.y) === "winter" && mode === "playing") { iceT -= dt; if (iceT <= 0) { addIcicle(); iceT = rand(4, 7); } }     // 겨울: 고드름이 떨어집니다
    if (weather.storm && mode === "playing") { dropT -= dt; if (dropT <= 0) { addDrop(); dropT = rand(0.9, 1.7); } }
    for (let i = owls.length - 1; i >= 0; i--) {
      const o = owls[i];
      o.t2 += dt;
      if (o.kind === "cone") { o.vy -= 7 * dt; o.y += o.vy * dt; }
      else if (o.kind === "trunkbug") { o.y += o.vy * dt; o.t2 += dt; o.x = o.bx + Math.sin(o.t2 * 2.2 + o.t) * 0.1; if (o.t2 > 2.5 && Math.random() < dt * 0.5) { o.vy = -o.vy; o.t2 = 0; } }
      else if (o.kind === "jelly") { o.t2 += dt; o.y += o.vy * dt; o.x += Math.sin(o.t2 * 0.9 + o.t) * 0.25 * dt; }
      else if (o.kind === "puffer") { o.t2 += dt; o.x += o.vx * dt; o.y += Math.sin(o.t2 * 1.6 + o.t) * 0.4 * dt; const near = Math.hypot(P.x - o.x, P.y - o.y) < 2.2; o.puff += ((near ? 1 : 0) - o.puff) * Math.min(1, dt * 5); o.hx = 0.36 + o.puff * 0.22; o.hy = 0.34 + o.puff * 0.2; }
      else if (o.kind === "poop") { o.vy -= 9 * dt; o.y += o.vy * dt; o.t2 += dt; }
      else if (o.kind === "burr") { o.vy -= 7.5 * dt; o.y += o.vy * dt; o.x += o.vx * dt; o.t2 += dt; }
      else if (o.kind === "spider") { o.dy = Math.sin(o.t2 * 1.3 + o.t) * 0.75; }
      else if (o.kind === "drop" || o.kind === "icicle") {
        if (o.warn > 0) { o.warn -= dt; o.y = camY + VIEW_H - 0.5; o.hx = -1; if (o.warn <= 0) { o.hx = o.kind === "icicle" ? 0.16 : 0.2; o.y = camY + VIEW_H - 0.7; } }
        else { o.vy -= (o.kind === "icicle" ? 22 : 16) * dt; o.y += o.vy * dt; }
      }
      else if (o.kind === "frog") {
        if (!platforms.includes(o.pl)) o.alive = false;
        else {
          const [bx1, bx2] = plX(o.pl), lo = Math.min(bx1, bx2) + 0.35, hi = Math.max(bx1, bx2) - 0.35, dx = P.x - o.x;
          const near = mode === "playing" && Math.abs(dx) < 2.2 && Math.abs(P.y - o.y) < 1.8;
          o.y = o.pl.y + o.pl.drop + 0.12; o.t2 += dt;
          if (o.cool > 0) o.cool -= dt;
          if (o.st === "tongue") {
            o.sT += dt; o.hx = 1.3; o.hy = 0.45;
            if (o.sT >= 0.5) { o.st = "idle"; o.sT = 0; o.cool = 1.6; o.hx = 0.3; o.hy = 0.4; if (Math.random() < 0.45) { o.st = "hop"; o.sT = 0; o.dir = o.x > (lo + hi) / 2 ? -1 : 1; } }
          } else if (o.st === "hop") {
            o.sT += dt; o.x = clamp(o.x + o.dir * 1.6 * dt, lo, hi);
            if (o.sT >= 0.6) { o.st = "idle"; o.sT = 0; }
          } else if (near && o.cool <= 0) {
            o.dir = dx < 0 ? -1 : 1;
            if (o.st !== "alert") { o.st = "alert"; o.sT = 0; tone(260, 0.2, "sine", 200); }
            o.sT += dt;
            if (o.sT > 0.65) { o.st = "tongue"; o.sT = 0; tone(900, 0.1, "square", 300); }
          } else if (o.st === "alert") { o.st = "idle"; o.sT = 0; }
        }
      }
      else if (o.kind === "snake") {
        if (!platforms.includes(o.pl)) { o.alive = false; }
        else {
          const [bx1, bx2] = plX(o.pl), lo = Math.min(bx1, bx2) + 0.35, hi = Math.max(bx1, bx2) - 0.35, dx = P.x - o.x;
          const near = mode === "playing" && Math.abs(dx) < 2.0 && Math.abs(P.y - o.y) < 1.8;
          o.y = o.pl.y + o.pl.drop + 0.12;
          if (o.cool > 0) o.cool -= dt;
          if (o.st === "strike") {
            o.sT += dt; o.strike = Math.sin(clamp(o.sT / 0.38, 0, 1) * Math.PI); o.hx = 0.95; o.hy = 0.55;
            if (o.sT >= 0.38) { o.st = "patrol"; o.strike = 0; o.cool = 1.4; o.sT = 0; o.hx = 0.3; o.hy = 0.25; }
          } else if (near && o.cool <= 0) {
            o.dir = dx < 0 ? -1 : 1; o.raise = Math.min(1, o.raise + dt * 3);
            if (o.st !== "alert") { o.st = "alert"; o.sT = 0; tone(2400, 0.25, "sawtooth", 1800); }
            o.sT += dt;
            if (o.sT > 0.75) { o.st = "strike"; o.sT = 0; tone(700, 0.12, "sawtooth", 200); }
          } else {
            if (o.st === "alert") { o.st = "patrol"; o.sT = 0; }
            o.raise = Math.max(0, o.raise - dt * 2);
            o.x += o.dir * 0.32 * dt; o.t2 += dt;
            if (o.x > hi) { o.x = hi; o.dir = -1; } else if (o.x < lo) { o.x = lo; o.dir = 1; }
          }
        }
      }
      else if (o.kind === "hive") {
        const near = mode === "playing" && Math.abs(P.x - o.x) < 1.1 && Math.abs(P.y - o.y) < 1.1;
        o.sway = (o.sway || 0) + dt;
        if (!o.angry && near) { o.angry = true; o.shake = 0.9; o.out = 4; o.outT = 0; banner("벌집이 흔들려요! 벌이 나옵니다", "#ffd070"); tone(160, 0.5, "sawtooth", 260); }
        if (o.shake > 0) {                                           // 건드리면 세게 흔들리고 꿀 방울이 튑니다
          o.shake -= dt;
          if (Math.random() < 0.5) spark(o.x + rand(-0.3, 0.3), o.y + rand(-0.2, 0.3), rand(-0.8, 0.8), rand(-0.5, 0.5), 6, "#ffc533", 0.6, 3, "dot");
          if (Math.floor(clock * 30) % 3 === 0) tone(rand(150, 220), 0.03, "sawtooth", 150);
        } else if (o.out > 0) {                                      // 흔들림이 끝나면 벌이 한 마리씩 튀어나옵니다
          o.outT -= dt;
          if (o.outT <= 0) {
            o.out--; o.outT = 0.28;
            const dir = P.x < o.x ? -1 : 1, f = FLY.wasp;
            owls.push({ kind: "wasp", x: o.x, y: o.y, vx: dir * rand(f.vx[0], f.vx[1]) * 0.9, t: rand(0, 6), t2: 0, dy: 0, hx: f.hx, hy: f.hy, alive: true, homing: 3.2 + rand(0, 0.8) });
            tone(900 + rand(0, 300), 0.08, "square", 500);
          }
        }
      }
      else {
        o.x += o.vx * dt; o.dy = FLY[o.kind].wob(o.t2 + o.t);
        if (o.kind === "wasp" && o.homing !== undefined && mode === "playing") {            // 벌집에서 나온 벌: 잠깐 다람쥐를 쫓아오다가 포기하고 날아갑니다
          if (o.homing > 0) {
            o.homing -= dt;
            const dx = P.x - o.x, dy = P.y + 0.4 - (o.y + o.dy), d = Math.hypot(dx, dy) || 1, sp = 2.9;
            o.vx += (dx / d * sp - o.vx) * Math.min(1, 3 * dt); o.y += dy / d * sp * dt * 0.9;
          } else { o.y += 2.4 * dt; o.vx *= 1 + 0.5 * dt; }
        }
        if (mode === "playing" && o.kind === "crow" && !o.dropped && Math.abs(P.x - o.x) < 1.0 && o.y > P.y + 1.3 && o.y < P.y + 6 && Math.random() < dt * 2.5) { o.dropped = true; addPoop(o); }   // 머리 위를 지나며 똥 투하
        if (mode === "playing" && (o.kind === "crow" || o.kind === "owl")) {      // 새는 다람쥐를 따라 높이를 맞추며 쫓아오다가, 잠시 뒤 포기하고 날아갑니다
          const toward = (P.x - o.x) * o.vx > 0, d = Math.abs(P.x - o.x);
          if (o.chase === undefined && toward && d < 3.6 && Math.abs(P.y - o.y) < 5) { o.chase = o.eagle ? 2.6 : 2.0; tone(o.kind === "crow" ? 1300 : 420, 0.25, "sawtooth", o.kind === "crow" ? 700 : 300); banner(o.eagle ? "독수리가 노려봅니다!" : o.kind === "crow" ? "까마귀가 쫓아와요!" : "올빼미가 쫓아와요!", "#ffd070"); }
          if (o.chase > 0) { o.chase -= dt; const tgt = P.y + 0.3 - (o.y + o.dy); o.y += Math.max(-1, Math.min(1, tgt)) * (o.eagle ? 2.6 : 2.0) * dt; o.vx *= 1 - 0.25 * dt; }
          else if (o.chase !== undefined) { o.y += 2.2 * dt; o.vx *= 1 + 0.6 * dt; }
        }
      }
      if (!o.alive || Math.abs(o.x) > HALF_W + 1.5 || o.y < camY - 1.5) owls.splice(i, 1);
    }
  }

  function updateBeetles(dt) {
    for (let i = beetles.length - 1; i >= 0; i--) {
      const b = beetles[i];
      if (!b.alive) { beetles.splice(i, 1); continue; }
      const lo = b.pl.bx1 + 0.3, hi = b.pl.bx2 - 0.3;
      b.x += b.dir * b.speed * dt;
      if (b.x < lo) { b.x = lo; b.dir = 1; }
      if (b.x > hi) { b.x = hi; b.dir = -1; }
    }
  }

  /* ---------------- weather ---------------- */
  function updateWeather(dt) {
    const s = seasonAt(P.y), world = worldAt(P.maxY);
    const background = world.id === "forest" ? s : world.id;
    if (background !== bgTo) { bgFrom = bgTo; bgTo = background; bgMix = 0; }
    if (world.id !== lastWorld && mode === "playing") { banner(world.tip ? `${world.name} · ${world.tip}` : "숲으로 돌아왔어요", world.color); landFade = Math.max(landFade, 0.55); tone(523, 0.35, "sine", 784); tone(784, 0.5, "sine", 1046, 0.12); }   // 새 지역: 부드럽게 밝아졌다 사라지는 전환
    else if (world.id === "forest" && s !== lastSeason && mode === "playing") banner(`${SEASON_NAME[s]}이(가) 찾아옵니다`, "#ffe9a8");
    lastWorld = world.id;
    lastSeason = s;
    if (world.id !== "forest") {
      windForce = 0; weather.gustT = weather.flash = 0; weather.storm = false;
      weather.rainA = Math.max(0, weather.rainA - dt * 2);
      bgMix = Math.min(1, bgMix + dt / 1.2);
      return;
    }
    weather.gustCool -= dt;
    if (weather.gustCool <= 0) {
      weather.gustCool = rand(5, 9);
      weather.gustForce = (s === "autumn" ? 2.4 : s === "spring" ? 1.2 : 1.8) * (Math.random() < 0.5 ? -1 : 1);
      weather.gustT = rand(1.2, 2);
      if (mode === "playing") banner("돌풍!", "#ffffff");
    }
    weather.gustT = Math.max(0, weather.gustT - dt);
    windForce = weather.gustT > 0 ? weather.gustForce * Math.min(1, weather.gustT * 2) : 0;
    if (s === "spring" && mode === "playing") windForce += Math.sin(clock * 0.35) * 0.55;      // 봄: 꽃바람이 천천히 방향을 바꾸며 붑니다
    if (s === "summer") {
      if (!weather.storm) {
        weather.stormCool -= dt;
        if (weather.stormCool <= 0) {
          weather.storm = true;
          weather.stormT = rand(12, 16);
          if (mode === "playing") banner("폭풍우가 몰려옵니다", "#c9d8ff");
        }
      } else {
        weather.stormT -= dt;
        weather.flashCool -= dt;
        if (weather.flashCool <= 0) { weather.flash = 1; weather.flashCool = rand(1.8, 4.5); thunderSfx(); kick(0.12); }
        if (weather.stormT <= 0) { weather.storm = false; weather.stormCool = rand(30, 45); }
      }
    } else {
      weather.storm = false;
    }
    weather.flash = Math.max(0, weather.flash - dt * 2.2);
    weather.rainA = lerp(weather.rainA, weather.storm ? 0.45 : 0, Math.min(1, dt * 4));
    bgMix = Math.min(1, bgMix + dt / 1.5);
  }

  function weatherParticles(dt) {
    const s = seasonAt(P.y);
    const rate = { spring: 5, autumn: 3, winter: 24, summer: 1 }[s] || 0;
    const pick = list => list[Math.floor(Math.random() * list.length)];
    weather.acc += rate * dt;
    while (weather.acc >= 1) {
      weather.acc -= 1;
      const x = rand(-HALF_W - 0.4, HALF_W + 0.4), y = camY + VIEW_H + rand(0.1, 0.5);
      const vx = windForce * 0.7 + rand(-0.3, 0.3);
      let img = null, size = 0;
      if (s === "spring") { img = pick(["petal1", "petal2", "petal_pair"]); size = rand(0.16, 0.26); }
      else if (s === "summer") { img = pick(["leaf_oak", "leaf_maple_green", "leaf_round"]); size = rand(0.22, 0.32); }
      else if (s === "autumn") { img = pick(["maple_red", "maple_orange", "ginkgo", "oak_dry"]); size = rand(0.26, 0.38); }
      else if (Math.random() < 0.35) { img = pick(["snow_crystal", "snowball"]); size = rand(0.1, 0.2); }
      if (img && SPR.season[img].naturalWidth) {
        spark(x, y, vx, -rand(0.9, 1.9), 0, "#fff", 9, size, "sprite", fx);
        fx[fx.length - 1].img = SPR.season[img];
      } else if (s === "winter") {
        spark(x, y, vx, -rand(1.2, 2.2), 0, "#ffffff", 9, rand(1.5, 3), "snow", fx);
      }
    }
  }

  /* ---------------- drawing ---------------- */
  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawCover(im, alpha) {
    if (!im || !im.naturalWidth) return;
    const k = Math.max(W / im.naturalWidth, H / im.naturalHeight);
    const w = im.naturalWidth * k, h = im.naturalHeight * k;
    ctx.globalAlpha = alpha;
    ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
    ctx.globalAlpha = 1;
  }
  function drawBackground() {
    ctx.fillStyle = "#10261a";
    ctx.fillRect(-10, -10, W + 20, H + 20);
    if (bgMix < 1) drawCover(SPR.bg[bgFrom], 1);
    drawCover(SPR.bg[bgTo], bgMix);
    if (TINT[bgTo]) {
      ctx.fillStyle = TINT[bgTo];
      ctx.fillRect(-10, -10, W + 20, H + 20);
    }
  }
  function drawNight(night) {
    if (night <= 0.01) return;
    if (SPR.bg.night && SPR.bg.night.naturalWidth) drawCover(SPR.bg.night, night);
    ctx.fillStyle = `rgba(6, 10, 34, ${night * (SPR.bg.night && SPR.bg.night.naturalWidth ? 0.12 : 0.6)})`;
    ctx.fillRect(-10, -10, W + 20, H + 20);
    ctx.fillStyle = "#ffffff";
    for (const s of STARS) {
      ctx.globalAlpha = night * (0.5 + 0.5 * Math.sin(clock * 2 + s.p));
      ctx.fillRect(s.x * W, s.y * H, s.z, s.z);
    }
    ctx.globalAlpha = 1;
  }
  // 나무 기둥의 딱따구리 구멍: 곳곳에 뚫려 있고, 어떤 구멍에서는 눈이 반짝이거나 톡톡 쪼는 소리와 나무 부스러기가 튑니다
  const hsh = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const holeTap = {};
  function drawHoles() {
    const k0 = Math.floor((camY - 1) / 5), k1 = Math.ceil((camY + VIEW_H + 1) / 5);
    for (let k = k0; k <= k1; k++) for (let ti = 0; ti < 5; ti++) {
      const id = k * 5 + ti;
      if (hsh(id) > 0.42 || k < 2) continue;
      const hy = k * 5 + hsh(id + 7) * 4, LY = layoutAt(hy);
      if (ti >= LY.xs.length) continue;
      const hx = LY.xs[ti] + (hsh(id + 3) - 0.5) * 0.3 * LY.half / 0.4;
      const cx = sx(hx), cy = sy(hy), w = (0.17 + hsh(id + 5) * 0.06) * PPU * Math.min(1, LY.half / 0.35), h = w * 1.35;
      ctx.save();
      ctx.fillStyle = "#4a2f1a";
      ctx.beginPath(); ctx.ellipse(cx, cy, w + 3, h + 3, 0, 0, 7); ctx.fill();          // 테두리
      const g = ctx.createRadialGradient(cx, cy + h * 0.2, 1, cx, cy, h);
      g.addColorStop(0, "#050302"); g.addColorStop(1, "#1d0f07");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(cx, cy, w, h, 0, 0, 7); ctx.fill();
      const kind = Math.floor(hsh(id + 11) * 3);                                        // 0 빈 구멍, 1 눈 반짝, 2 딱따구리가 쪼는 중
      const ph = clock * 0.7 + hsh(id) * 20;
      if (kind === 1 && (ph % 4) > 0.4) {
        ctx.fillStyle = "#ffe36a";
        for (const dx of [-0.35, 0.35]) { ctx.beginPath(); ctx.arc(cx + dx * w, cy + h * 0.1, 2.6, 0, 7); ctx.fill(); }
      } else if (kind === 2 && (ph % 6) < 1.1) {
        if (Math.floor(clock * 14) % 2 === 0 && Math.random() < 0.5) spark(hx + rand(-0.15, 0.15), hy + rand(-0.1, 0.2), rand(-1.5, 1.5), rand(0.5, 1.8), 6, "#c8935a", 0.5, 2.5, "dot");
        if (Math.abs(hy - P.y) < 6 && clock - (holeTap[id] || 0) > 0.07 && Math.floor(clock * 14) % 2 === 0) { holeTap[id] = clock; tone(1500, 0.02, "square", 900); }
      }
      // 깜짝쇼: 눈이 반짝이거나 쪼는 구멍에서 가끔 딱따구리가 쑥 튀어나옵니다(경고 → 튀어나옴 → 들어감)
      if (kind !== 0 && hy > 6) {
        const per = 11 + hsh(id + 13) * 6, t = (clock + hsh(id + 17) * 40) % per, side = hsh(id + 19) < 0.5 ? -1 : 1;
        const warn = t < 0.9, out = t >= 0.9 && t < 1.9;
        if (warn) {                                                                    // 경고: 구멍이 흔들리고 눈이 번쩍, 톡톡 소리
          ctx.fillStyle = "#ff5a3a";
          for (const dx of [-0.35, 0.35]) { ctx.beginPath(); ctx.arc(cx + dx * w, cy + h * 0.1, 3.2, 0, 7); ctx.fill(); }
          if (Math.abs(hy - P.y) < 5 && clock - (holeTap[id] || 0) > 0.12) { holeTap[id] = clock; tone(1100, 0.04, "square", 1600); }
        }
        if (out || (t >= 1.9 && t < 2.3)) {
          const e = out ? Math.min(1, (t - 0.9) / 0.18) : 1 - (t - 1.9) / 0.4;
          const hr = w * 1.25, bx = cx + side * hr * 0.6 * e, by = cy - h * 0.1;
          ctx.save();
          ctx.fillStyle = "#26211f"; ctx.beginPath(); ctx.ellipse(bx, by, hr * (0.4 + 0.7 * e), hr * 0.95, 0, 0, 7); ctx.fill();     // 머리
          ctx.fillStyle = "#d9392b"; ctx.beginPath(); ctx.ellipse(bx - side * hr * 0.1, by - hr * 0.75, hr * 0.55, hr * 0.3, 0, 0, 7); ctx.fill(); // 빨간 볏
          ctx.fillStyle = "#f2efe6"; ctx.beginPath(); ctx.ellipse(bx + side * hr * 0.2, by + hr * 0.1, hr * 0.28, hr * 0.4, 0, 0, 7); ctx.fill(); // 뺨
          ctx.fillStyle = "#e8c46a"; ctx.beginPath();                                                                                              // 부리
          const bl = hr * 1.9 * e; ctx.moveTo(bx + side * hr * 0.5, by - hr * 0.22); ctx.lineTo(bx + side * (hr * 0.5 + bl), by + hr * 0.02); ctx.lineTo(bx + side * hr * 0.5, by + hr * 0.24); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(bx + side * hr * 0.3, by - hr * 0.2, hr * 0.17, 0, 7); ctx.fill();
          ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(bx + side * hr * 0.34, by - hr * 0.2, hr * 0.08, 0, 7); ctx.fill();
          ctx.restore();
          if (out && e > 0.6 && !holeTap["h" + id + "_" + Math.floor((clock + hsh(id + 17) * 40) / per)] ) {
            const tipX = hx + side * (0.2 + 0.7 * e), dx = P.x - tipX, dy = P.y + 0.6 - hy;
            if (mode === "playing" && P.inv <= 0 && Math.abs(dx) < 0.55 && Math.abs(dy) < 0.7) { holeTap["h" + id + "_" + Math.floor((clock + hsh(id + 17) * 40) / per)] = 1; hit("딱따구리 깜짝쇼", 12); tone(180, 0.15, "square", 90); }
          }
          if (out && t < 1.1) { tone(700, 0.05, "square", 300); spark(hx, hy, side * 2, rand(0.5, 1.5), 6, "#c8935a", 0.5, 2.5, "dot"); }
        }
      }
      ctx.restore();
    }
  }
  // 기둥에서 뻗은 장식 가지(올라설 수는 없음)와 나뭇잎 뭉치: 계절에 따라 잎 색이 바뀝니다
  function drawFoliage() {
    const k0 = Math.floor((camY - 2) / 1.6), k1 = Math.ceil((camY + VIEW_H + 2) / 1.6);
    for (let k = k0; k <= k1; k++) for (let ti = 0; ti < 5; ti++) for (const side of [-1, 1]) {
      const id = k * 5 + ti + 900 + (side > 0 ? 7000 : 0);
      if (hsh(id) > 0.5 || k < 1) continue;                                   // 시야를 가리지 않도록 덩어리 수를 줄임
      const hy = k * 1.6 + hsh(id + 1) * 1.2, LY = layoutAt(hy);
      if (ti >= LY.xs.length) continue;
      if (Math.abs(LY.xs[ti] + side * LY.half) > 3.6) continue;               // 완전히 화면 밖인 가지만 건너뜀(바깥쪽 가지는 화면 가장자리로 뻗어 나감)
      const season = seasonAt(hy), set = season === "autumn" ? ["maple_red", "maple_orange", "ginkgo", "oak_dry"] : season === "winter" ? ["snowball", "snow_crystal"] : ["leaf_oak", "leaf_maple_green", "leaf_oak"];
      const bx = LY.xs[ti] + side * LY.half * 0.8, len = 0.5 + hsh(id + 3) * 0.45, sw = Math.sin(clock * 1.3 + id) * 0.04 * (1 + gustNow() * 5);
      const x0 = sx(bx), y0 = sy(hy), x1 = x0 + side * len * PPU, y1 = y0 - (0.18 + hsh(id + 4) * 0.2) * PPU;
      {
        const kindT = len > 0.72 ? "long" : "short", g = gustNow(), sheet = LEAFM[`twig_${season}_${kindT}_${g > 0.3 ? "gust" : "breeze"}`];
        if (sheet && sheet.naturalWidth) {                                                  // 사실적인 잎 가지: 미풍엔 살랑, 돌풍엔 크게 휘날림
          const nF = g > 0.3 ? 6 : 8, f = Math.floor((clock * (g > 0.3 ? 7 : 3.2 + hsh(id + 5) * 1.2) + hsh(id + 6) * 8) % nF), fw = sheet.naturalWidth / nF, dw = (kindT === "long" ? 2.3 : 1.7) * PPU;
          ctx.save(); ctx.globalAlpha = 0.96; ctx.shadowColor = "rgba(20,30,10,0.4)"; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
          ctx.translate(x0, y0 - (hsh(id + 7) * 0.15) * PPU); if (side < 0) ctx.scale(-1, 1);
          ctx.drawImage(sheet, f * fw, 0, fw, sheet.naturalHeight, -dw * 0.078, -dw / 2, dw, dw); ctx.restore();
        } else {
          ctx.strokeStyle = season === "winter" ? "#5a4636" : "#5e4228"; ctx.lineWidth = 0.09 * PPU; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + 2, x1, y1); ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
  function drawTrunks() {
    const z0 = Math.floor(Math.max(0, camY) / ZONE_LEN), z1 = Math.floor((camY + VIEW_H) / ZONE_LEN);
    for (let z = z0; z <= z1; z++) {
      const L = LAYOUTS[zoneKey(z)];
      const yTop = Math.max(0, sy(Math.min((z + 1) * ZONE_LEN, camY + VIEW_H + 1))), yBot = z === 0 ? H : Math.min(H, sy(Math.max(z * ZONE_LEN, camY - 1)));
      for (let ti = 0; ti < L.xs.length; ti++) drawTrunkSeg(L.xs[ti], L.half, ti, yTop, yBot);
    }
    for (let z = Math.max(1, z0); z <= z1 + 1; z++) drawZoneJoin(z * ZONE_LEN);
  }
  // 구간이 바뀌는 높이: 이어지지 않는 기둥의 끝을 잎 뭉치로 덮습니다
  function drawZoneJoin(by) {
    const A = layoutAt(by - 1), B = layoutAt(by + 1);
    if (A === B) return;
    const season = seasonAt(by), set = season === "autumn" ? ["maple_red", "maple_orange", "ginkgo"] : season === "winter" ? ["snowball", "snow_crystal"] : ["leaf_oak", "leaf_maple_green", "leaf_oak"];
    const ends = [];
    for (const [L, O] of [[A, B], [B, A]]) for (const x of L.xs) if (!O.xs.some(o => Math.abs(o - x) < 0.01 && O.half === L.half)) ends.push([x, L.half]);
    ends.forEach(([x, half], e) => {
      for (let i = 0; i < 9; i++) {
        const img = SPR.season[set[(e + i) % set.length]];
        if (!img || !img.naturalWidth) continue;
        const h = (0.5 + hsh(by + e * 9 + i) * 0.25) * PPU, w = h * img.naturalWidth / img.naturalHeight;
        ctx.save();
        ctx.translate(sx(x + (hsh(by + i * 5 + e) - 0.5) * (half * 2 + 0.5)), sy(by) + (hsh(by + i * 7) - 0.5) * 0.3 * PPU);
        ctx.rotate(hsh(by + i * 3 + e) * 6.28 + Math.sin(clock * 1.5 + i) * 0.1);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    });
  }
  function drawTrunkSeg(tx, half, ti, yTop, yBot) {
    if (yBot <= yTop) return;
    const wpx = half * 2 * PPU, segH = yBot - yTop;
    const im = SPR.trunks[bgTo] && SPR.trunks[bgTo].naturalWidth ? SPR.trunks[bgTo] : SPR.trunk;
    const left = sx(tx - half);
    ctx.fillStyle = "#5d4a36";
    ctx.fillRect(left, yTop, wpx, segH);
    if (im.naturalWidth) {
      // 그림 한 장은 위아래가 이어지는 타일입니다. 줄기마다 시작 위치와 좌우를 달리해 같은 무늬가 나란히 보이지 않게 합니다.
      const tileH = wpx * im.naturalHeight / im.naturalWidth;         // 화면에서 타일 한 장의 높이(px)
      const per = tileH * 2, off = ((((camY * PPU) + ti * tileH * 0.37) % per) + per) % per;
      ctx.save();
      ctx.beginPath(); ctx.rect(left, yTop, wpx, segH); ctx.clip();
      if (ti % 2 === 1) { ctx.translate(left + wpx, 0); ctx.scale(-1, 1); ctx.translate(-left, 0); }
      // 위아래로 한 장씩 뒤집어 이으면 이음새가 보이지 않습니다
      let k = 0;
      for (let y = H + off - tileH; y > -tileH; y -= tileH, k++) {
        if (k % 2) { ctx.save(); ctx.translate(0, y + tileH); ctx.scale(1, -1); ctx.drawImage(im, left, 0, wpx, tileH + 1); ctx.restore(); }
        else ctx.drawImage(im, left, y, wpx, tileH + 1);
      }
      ctx.restore();
    }
    if (TINT[bgTo]) { ctx.fillStyle = TINT[bgTo]; ctx.fillRect(left, yTop, wpx, segH); }
    const g = ctx.createLinearGradient(left, 0, left + wpx, 0);
    g.addColorStop(0, "rgba(0,0,0,0.42)");
    g.addColorStop(0.28, "rgba(0,0,0,0)");
    g.addColorStop(0.72, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = g;
    ctx.fillRect(left, yTop, wpx, segH);
  }
  function drawLeaves(cx, cy) {
    const [c1, c2, c3] = LEAF[seasonAt(P.y)];
    const blobs = [[-0.12, -0.2, 0.2, c1], [0.1, -0.24, 0.24, c2], [0.2, -0.08, 0.18, c3], [-0.02, -0.06, 0.16, c2]];
    for (const [dx, dy, r, col] of blobs) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(cx + dx * PPU, cy + dy * PPU, r * PPU, r * PPU * 0.75, dx * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 가지 그림 정보 (원본 그림 기준 픽셀): top=윗면 선의 높이, body=몸통 두께
  const BRANCH_META = {
    normal: { w: 480, h: 68, top: 7.0, body: 47.6 }, ice: { w: 480, h: 82, top: 10.6, body: 55.1 },
    crumble: { w: 480, h: 83, top: 6.7, body: 63.3 }, spring: { w: 480, h: 79, top: 7.5, body: 61.6 },
    swingA: { h: 138, top: 72, body: 33 }, crumbleA: { h: 82, top: 9, body: 42 }, springA: { h: 120, top: 70, body: 42 }, springB: { h: 330, top: 240, body: 84 }, springC: { h: 533, top: 446, body: 80 }, iceA: { h: 54, top: 10, body: 37 },
  };
  // 움직임 그림: 흔들림·부서짐·탄력·반짝임을 가지 상태에 맞춰 고릅니다
  function branchAnim(pl, sk) {
    const set = SPR.bran;
    if (pl.kind === "swing") return [set.swing[Math.min(3, Math.floor((Math.sin(clock * pl.speed + pl.phase) + 1) * 2))], "swingA"];
    if (pl.kind === "crumble") return [set.crumble[pl.broken ? 3 : pl.fuse > 0 ? (pl.fuse > 0.18 ? 1 : 2) : pl.hp === 1 || pl.crack > 0 ? 1 : 0], "crumbleA"];
    if (pl.kind === "spring") {                                                          // 점프 버섯: 붉은 광대버섯과 영지버섯(통나무에 붙어 자라는 버섯)을 섞어 씀
      const mix = mushType(pl);                                                           // 0 광대 · 1 젤리 · 2 영지 · 3 발광 · 4 갈색
      const fr = pl.boing > 0.2 ? 2 : pl.boing > 0 ? 1 : 0;
      if (mix === 4) return [set.spring5[fr], "springA"];                                  // 갈색 통나무 버섯 (GPT 제작)
      if (mix === 3) return [set.spring4[fr], "springC"];                                  // 푸른 발광버섯
      if (mix < 2) return [(mix === 0 ? set.spring2 : set.spring3)[fr], "springB"];
      return [set.spring[pl.boing > 0 ? (pl.boing > 0.2 ? 2 : 1) : 0], "springA"];
    }
    if (sk === "ice") return [set.ice[Math.floor(clock * 2.5 + pl.phase) % 4], "iceA"];
    return null;
  }
  function drawBranchSprite(kind, x0, x1, rootLeft, top, jig, anim) {
    const im = anim ? anim[0] : SPR.branch[kind], m = BRANCH_META[anim ? anim[1] : kind];
    if (!im || !im.naturalWidth) return false;
    const len = Math.abs(x1 - x0), left = Math.min(x0, x1) + jig;
    const sy1 = (0.30 * PPU) / m.body;                 // 몸통 두께를 0.30m로 맞춤
    const dh = m.h * sy1;
    ctx.save();
    ctx.translate(left, top - m.top * sy1);
    if (!rootLeft) { ctx.translate(len, 0); ctx.scale(-1, 1); }
    ctx.drawImage(im, 0, 0, len, dh);
    ctx.restore();
    return true;
  }
  const LEDGE_COLORS = { cloud: ["#fcfdff", "#719dd5"], space: ["#b8b8dc", "#4d4869"], reef: ["#9beacb", "#276b72"], dunes: ["#ffc67a", "#ab5b30"] };
  const PLAT_TOP = [72, 69, 74, 70, 70];                                    // 발판 그림의 윗면 높이(그림 안 y), 가로 44~468이 밟는 곳
  function drawWorldPlatform(pl, left, top, width) {
    if (pl.world === "reef") {
      const k = Math.floor(hsh(Math.round(pl.y * 7) + 0.5) * 5), im = SPR.reef.plat[k];
      if (ready(im)) {
        const sc = width / 424;
        ctx.drawImage(im, left - 44 * sc, top - PLAT_TOP[k] * sc + 2, 512 * sc, 160 * sc);
        if (pl.kind === "crumble") {
          ctx.strokeStyle = "rgba(40,20,10,0.85)"; ctx.lineWidth = 2;
          for (const part of [0.35, 0.67]) { const x = left + width * part; ctx.beginPath(); ctx.moveTo(x, top + 3); ctx.lineTo(x - 6, top + 12); ctx.lineTo(x + 2, top + 22); ctx.stroke(); }
        } else if (pl.kind === "spring") {
          ctx.strokeStyle = "#f9dc74"; ctx.lineWidth = 3; const x = left + width / 2;
          ctx.beginPath(); ctx.moveTo(x - 10, top - 2); ctx.lineTo(x, top - 10); ctx.lineTo(x + 10, top - 2); ctx.stroke();
        }
        return;
      }
    }
    const h = pl.world === "cloud" ? 29 : 25;
    const [lit, dark] = LEDGE_COLORS[pl.world];
    const shade = ctx.createLinearGradient(0, top, 0, top + h);
    shade.addColorStop(0, lit); shade.addColorStop(1, dark);
    ctx.fillStyle = shade;
    if (pl.world === "cloud") {
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(left, top, width, h, 12) : ctx.rect(left, top, width, h); ctx.fill();
      for (const portion of [0.20, 0.5, 0.8]) { ctx.beginPath(); ctx.ellipse(left + width * portion, top + 10, width * 0.17, 10, 0, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.beginPath(); ctx.moveTo(left, top + 2); ctx.lineTo(left + width, top + 2); ctx.lineTo(left + width * 0.86, top + h * 0.85);
      ctx.lineTo(left + width * 0.43, top + h); ctx.lineTo(left + width * 0.10, top + h * 0.67); ctx.closePath(); ctx.fill();
    }
    if (pl.world === "reef") {
      ctx.fillStyle = "#50bca6";
      for (const x of [0.18, 0.42, 0.76]) { ctx.beginPath(); ctx.ellipse(left + width * x, top + h * 0.62, 4, 8 + x * 4, x - 0.5, 0, 2 * Math.PI); ctx.fill(); }
    } else if (pl.world === "dunes") {
      ctx.lineWidth = 2; ctx.strokeStyle = "#e59c62"; ctx.beginPath();
      ctx.moveTo(left + width * 0.15, top + 10); ctx.lineTo(left + width * 0.51, top + 15); ctx.lineTo(left + width * 0.90, top + 8); ctx.stroke();
    }
    ctx.lineWidth = 2; ctx.strokeStyle = lit; ctx.beginPath(); ctx.moveTo(left + 3, top + 1); ctx.lineTo(left + width - 3, top + 1); ctx.stroke();
    if (pl.kind === "crumble") {
      ctx.strokeStyle = "#603820";
      for (const part of [0.35, 0.67]) { const x = left + width * part; ctx.beginPath(); ctx.moveTo(x, top + 2); ctx.lineTo(x - 6, top + h * 0.5); ctx.lineTo(x + 2, top + h - 4); ctx.stroke(); }
    } else if (pl.kind === "spring") {
      ctx.strokeStyle = "#f9dc74"; ctx.lineWidth = 3; const x = left + width / 2;
      ctx.beginPath(); ctx.moveTo(x - 10, top + 15); ctx.lineTo(x, top + 7); ctx.lineTo(x + 10, top + 15); ctx.stroke();
    }
  }
  /* ---- 바닷속 물고기 (그라데이션 몸통, 꼬리와 지느러미가 헤엄치듯 흔들림) ---- */
  const FISH_KINDS = [
    { a: "#ffb347", b: "#e8590c", fin: "#ff8a2b", stripe: "#fff6e6" },     // 흰줄 주황 물고기
    { a: "#4aa8ff", b: "#1f4fbf", fin: "#ffd447", stripe: "#0b2a6f" },     // 파란 블루탱
    { a: "#ffe45c", b: "#e6b800", fin: "#f4a300", stripe: "#ffffff" },     // 노란 나비고기
    { a: "#d9f0ff", b: "#7fb6d9", fin: "#a9d4ee", stripe: "#ffffff" },     // 은빛 작은 물고기
    { a: "#ff7aa8", b: "#c2245f", fin: "#ff9ec0", stripe: "#ffe0ec" },     // 분홍 물고기
  ];
  function drawFish(x, y, len, dir, fk, t, alpha) {                         // len: 몸 길이(px), dir: 1이면 오른쪽을 봄
    const c = FISH_KINDS[fk % FISH_KINDS.length], h = len * 0.34, wag = Math.sin(t * 9) * 0.28, wag2 = Math.sin(t * 9 - 1.2) * 0.35;
    ctx.save(); ctx.translate(x, y); if (dir < 0) ctx.scale(-1, 1); ctx.globalAlpha = alpha;
    ctx.fillStyle = c.fin;                                                   // 꼬리지느러미
    ctx.beginPath(); ctx.moveTo(-len * 0.38, 0); ctx.quadraticCurveTo(-len * 0.62, -h * (0.9 + wag), -len * 0.7, -h * (1.05 + wag2));
    ctx.quadraticCurveTo(-len * 0.58, wag2 * h * 0.3, -len * 0.7, h * (1.05 - wag2)); ctx.quadraticCurveTo(-len * 0.62, h * (0.9 - wag), -len * 0.38, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-len * 0.05, -h * 0.5); ctx.quadraticCurveTo(-len * 0.12, -h * 1.15, -len * 0.3, -h * (0.95 + wag * 0.3)); ctx.lineTo(-len * 0.3, -h * 0.35); ctx.fill();   // 등지느러미
    const g = ctx.createLinearGradient(0, -h, 0, h); g.addColorStop(0, c.a); g.addColorStop(1, c.b);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(len * 0.5, 0);                                            // 몸통
    ctx.bezierCurveTo(len * 0.38, -h * 0.95, -len * 0.12, -h * 1.05, -len * 0.4, -h * 0.12);
    ctx.lineTo(-len * 0.4, h * 0.12); ctx.bezierCurveTo(-len * 0.12, h * 1.0, len * 0.38, h * 0.9, len * 0.5, 0); ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = c.stripe; ctx.globalAlpha = alpha * 0.8;                        // 줄무늬(몸통 안쪽만)
    ctx.fillRect(len * 0.14, -h, len * 0.07, h * 2); ctx.fillRect(-len * 0.12, -h, len * 0.05, h * 2); ctx.restore();
    ctx.globalAlpha = alpha * 0.35; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(len * 0.06, -h * 0.42, len * 0.26, h * 0.2, -0.08, 0, 7); ctx.fill();   // 윗면 반짝임
    ctx.globalAlpha = alpha; ctx.fillStyle = c.fin; ctx.beginPath(); ctx.moveTo(len * 0.05, h * 0.1); ctx.quadraticCurveTo(-len * 0.08, h * (0.6 + wag * 0.6), -len * 0.2, h * 0.5); ctx.lineTo(-len * 0.05, h * 0.05); ctx.fill();   // 가슴지느러미
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(len * 0.33, -h * 0.16, h * 0.2, 0, 7); ctx.fill();    // 눈
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(len * 0.35, -h * 0.16, h * 0.11, 0, 7); ctx.fill();
    ctx.restore();
  }
  const SCHOOLS = Array.from({ length: 9 }, (_, i) => ({ y: 0.08 + hsh(i * 3.7) * 0.84, dep: 0.15 + hsh(i * 5.1) * 0.5, sp: 18 + hsh(i * 2.3) * 40, dir: hsh(i * 9.9) < 0.5 ? -1 : 1, fk: i < 5 ? [5, 0, 4, 1, 2][i] : [6, 7, 3, 1][i - 5], n: i < 5 ? 4 + (i % 3) * 2 : 1, size: i < 5 ? 26 + hsh(i) * 10 : 62 + hsh(i * 1.7) * 34, ph: hsh(i * 7.7) * 600 }));
  function drawFishImg(x, y, len, dir, fk, t, alpha) {                      // 실사 물고기: 8장 연속 헤엄 그림, 오른쪽을 봄
    const im = SPR.reef.fish[fk % 8];
    if (!ready(im)) { drawFish(x, y, len, dir, fk, t, alpha); return; }
    const f = Math.floor(t * 10) % 8, w = len * 1.35, h = w / 2;
    ctx.save(); ctx.translate(x, y); if (dir < 0) ctx.scale(-1, 1); ctx.globalAlpha = alpha;
    ctx.drawImage(im, f * 256, 0, 256, 128, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  function drawReefProps() {                                                // 양옆 바닥의 산호·해면·조개와 흔들리는 해초, 위에서 비치는 물빛
    const R = SPR.reef;
    if (ready(R.beams)) { ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.35 + 0.1 * Math.sin(clock * 0.5); ctx.drawImage(R.beams, W * 0.08, -H * 0.05, W * 0.85, W * 0.85); ctx.restore(); }
    const step = 3.2, dep = 0.55, base = camY * dep;
    const k0 = Math.floor((base - 2) / step), k1 = Math.ceil((base + VIEW_H + 2) / step);
    for (let k = k0; k <= k1; k++) {
      const side = k % 2 === 0 ? -1 : 1, yy = H - ((k * step - base) * PPU) - hsh(k) * 30;
      if (yy < -200 || yy > H + 200) continue;
      const x = side < 0 ? 10 + hsh(k + 3) * 40 : W - 10 - hsh(k + 3) * 40;
      ctx.save(); ctx.globalAlpha = 0.82;
      if (hsh(k * 1.3) < 0.4 && ready(R.grass)) {
        const f = Math.floor(clock * 7 + k) % 6, gh = 150 + hsh(k + 9) * 60, gw = gh * 256 / 384;
        ctx.drawImage(R.grass, f * 256, 0, 256, 384, x - gw / 2, yy - gh * 368 / 384, gw, gh);
      } else {
        const im = R.props[Math.floor(hsh(k * 2.7) * 5)];
        if (ready(im)) { const s = 95 + hsh(k + 5) * 55; if (side > 0) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); } ctx.drawImage(im, x - s / 2, yy - s * 0.92, s, s); }
      }
      ctx.restore();
    }
  }
  function drawReefFish() {                                                 // 물고기 떼(작게)와 혼자 다니는 큰 물고기
    drawReefProps();
    for (const sc of SCHOOLS) {
      const span = W + 260, base = ((sc.ph + clock * sc.sp * sc.dir) % span + span) % span - 130;
      const yy = ((sc.y * H + camY * PPU * sc.dep) % H + H) % H, big = sc.n === 1;
      for (let k = 0; k < sc.n; k++) {
        const ox = (hsh(k * 4.1 + sc.fk) - 0.5) * 90 - k * 8 * sc.dir, oy = (hsh(k * 8.3 + sc.fk) - 0.5) * 60 + Math.sin(clock * 1.6 + k) * 6;
        drawFishImg(base + ox, yy + oy + Math.sin(clock * 0.8 + sc.ph) * (big ? 14 : 4), sc.size * (0.85 + hsh(k * 2.2) * 0.3), sc.dir, sc.fk, clock + k * 0.7 + sc.ph, big ? 0.92 : 0.8);
      }
    }
  }
  function drawJelly(o, yy) {
    const jim = SPR.reef.jelly;
    if (ready(jim)) {                                                       // 실사 해파리: 8장 오므렸다 펴기, 반투명
      const f = Math.floor(o.t2 * 8 + o.t * 3) % 8, w = 1.25 * PPU, h = w * 1.5;
      ctx.save(); ctx.globalAlpha = 0.85;
      ctx.drawImage(jim, f * 256, 0, 256, 384, sx(o.x) - w / 2, sy(yy) - h * 0.3, w, h);
      ctx.restore(); return;
    }
    const cx = sx(o.x), cy = sy(yy), r = 0.42 * PPU, pul = Math.sin(o.t2 * 3.2), bw = r * (1 + pul * 0.1), bh = r * (0.85 - pul * 0.12);
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(255,170,230,0.75)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * bw * 0.28, bh * 0.2); for (let j = 1; j <= 6; j++) ctx.lineTo(i * bw * 0.28 + Math.sin(o.t2 * 3 + j * 0.8 + i) * 6, bh * 0.2 + j * r * 0.28); ctx.stroke(); }
    const g = ctx.createRadialGradient(0, -bh * 0.4, 2, 0, 0, bw * 1.1); g.addColorStop(0, "rgba(255,230,250,0.95)"); g.addColorStop(1, "rgba(220,110,220,0.55)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-bw, bh * 0.2); ctx.bezierCurveTo(-bw, -bh * 1.5, bw, -bh * 1.5, bw, bh * 0.2); ctx.quadraticCurveTo(bw * 0.5, bh * 0.45, 0, bh * 0.2); ctx.quadraticCurveTo(-bw * 0.5, bh * 0.45, -bw, bh * 0.2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }
  function drawPuffer(o, yy) {                                              // 가까이 가면 빵빵하게 부푸는 복어
    const R = SPR.reef;
    if (ready(R.puffer) && ready(R.puff)) {                                 // 실사 복어: 평소 헤엄 4장, 부풀면 팽창 4장
      const inflating = o.puff > 0.12, im = inflating ? R.puff : R.puffer;
      const f = inflating ? Math.min(3, Math.floor(o.puff * 4.2)) : Math.floor(o.t2 * 8) % 4;
      const s = 0.4 * PPU * (1 + o.puff * 0.55) * 2.9;
      ctx.save(); ctx.translate(sx(o.x), sy(yy)); if (o.vx < 0) ctx.scale(-1, 1);
      ctx.drawImage(im, f * 256, 0, 256, 256, -s / 2, -s / 2, s, s);
      ctx.restore(); return;
    }
    const cx = sx(o.x), cy = sy(yy), r = 0.4 * PPU * (1 + o.puff * 0.55);
    ctx.save(); ctx.translate(cx, cy); if (o.vx > 0) ctx.scale(-1, 1);
    const wag = Math.sin(o.t2 * 8) * 0.25;
    ctx.fillStyle = "#e3a842"; ctx.beginPath(); ctx.moveTo(r * 0.85, 0); ctx.lineTo(r * 1.35, -r * (0.45 + wag)); ctx.lineTo(r * 1.35, r * (0.45 - wag)); ctx.closePath(); ctx.fill();
    const g = ctx.createRadialGradient(-r * 0.2, -r * 0.35, 2, 0, 0, r * 1.05); g.addColorStop(0, "#fff2b8"); g.addColorStop(0.6, "#e8b84a"); g.addColorStop(1, "#b97a22");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.88, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff4cf"; ctx.beginPath(); ctx.ellipse(0, r * 0.4, r * 0.75, r * 0.4, 0, 0, 3.14); ctx.fill();
    if (o.puff > 0.2) { ctx.strokeStyle = "#7a4a12"; ctx.lineWidth = 2; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, rr = r * 0.95; ctx.beginPath(); ctx.moveTo(Math.cos(a) * rr * 0.9, Math.sin(a) * rr * 0.8); ctx.lineTo(Math.cos(a) * (rr + 9 * o.puff), Math.sin(a) * (rr * 0.88 + 9 * o.puff)); ctx.stroke(); } }
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-r * 0.45, -r * 0.2, r * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(-r * 0.5, -r * 0.2, r * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = "#5a3410"; ctx.beginPath(); ctx.ellipse(-r * 0.9, r * 0.12, r * 0.1, r * 0.07, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  function drawWorldAir(id) {
    if (id === "reef") drawReefFish();
    ctx.save();
    const bubble = id === "reef", sand = id === "dunes";
    ctx.strokeStyle = bubble ? "#bcfff3" : sand ? "#ffe6bc" : "#e4efff"; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.5;
    for (let i = 0; i < AIR_DETAILS; i++) {
      const st = STARS[i % STARS.length];
      const y = ((st.y * 1.4 * H - clock * (bubble ? 34 : 9)) % H + H) % H, x = ((st.x * W + clock * (sand ? 48 : 6)) % W + W) % W;
      ctx.globalAlpha = 0.15 + 0.16 * Math.sin(clock + st.p);
      if (bubble) { ctx.beginPath(); ctx.arc(x, y, st.z * 2, 0, 2 * Math.PI); ctx.stroke(); } else ctx.fillRect(x, y, sand ? st.z * 4 : st.z, 1.5);
    }
    ctx.restore();
  }
  // 가지가 눌렸다가 다람쥐를 튕겨 올리는 움직임(눌림 → 되튐 → 잔잔하게 멈춤)
  const gustNow = () => { const g = Math.max(0, Math.sin(clock * 0.31)); return g * g * g; };          // 주기적으로 부는 돌풍(0~1)
  const pressOff = pl => pl.pressT === undefined ? 0 : -pl.pressAmp * Math.exp(-6 * pl.pressT) * Math.cos(17 * pl.pressT);
  function drawBranchFlower(pl) {                                         // 봄: 가지 위 꽃이 다람쥐가 가까이 오면 피어납니다
    if (pl.world !== "forest" || !ANIM.flower.naturalWidth || seasonAt(pl.y) !== "spring" || hsh(pl.y * 7.3) > 0.45 || pl.kind === "crumble") return;
    const [x1, x2] = plX(pl), fx = (x1 + x2) / 2 + (hsh(pl.y * 3.1) - 0.5) * (x2 - x1) * 0.5, d = Math.hypot(P.x - fx, P.y - pl.y);
    const f = clamp(4.2 - d * 0.75, 0, 4) + Math.sin(clock * 2 + pl.y) * 0.1;
    animFrame(ANIM.flower, 5, clamp(f, 0, 4), sx(fx), sy(pl.y + pl.drop) - 0.5 * PPU, 1.0 * PPU, false);
  }
  function drawBranch(pl) { drawBranchMain(pl); drawBranchFlower(pl); }
  function drawBranchMain(pl) {                                               // 눌릴 때 가지가 기둥 쪽은 고정된 채 끝이 휘어 내려갔다가 되튑니다
    let off = pressOff(pl);
    if (pl.world === "forest" && pl.free.length && pl.kind !== "swing") off += Math.sin(clock * 1.2 + pl.phase) * 0.035 * (1 + gustNow() * 2.5);   // 평소에도 바람에 살랑살랑 흔들림
    if (!off || pl.world !== "forest" || !pl.free.length) { drawBranchBody(pl); return; }
    const [x1, x2] = plX(pl), root = pl.free[0] === pl.bx2 ? sx(x1) : sx(x2), tipDir = pl.free[0] === pl.bx2 ? 1 : -1, len = Math.abs(sx(x2) - sx(x1)) || 1;
    ctx.save(); ctx.translate(root, sy(pl.y + pl.drop)); ctx.transform(1, -off * 0.5 * PPU / len * tipDir, 0, 1, 0, 0); ctx.translate(-root, -sy(pl.y + pl.drop));
    drawBranchBody(pl); ctx.restore();
  }
  function drawBranchBody(pl) {
    if (pl.world !== "forest") { const [wx1, wx2] = plX(pl); drawWorldPlatform(pl, Math.min(sx(wx1), sx(wx2)), sy(pl.y + pl.drop), Math.abs(sx(wx2) - sx(wx1))); return; }
    const [x1, x2] = plX(pl);
    const jig = pl.fuse > 0 ? Math.sin(clock * 60) * 2 : 0;   // 부러지기 전 떨림
    const a1 = sx(x1) + jig, a2 = sx(x2) + jig;
    const left = Math.min(a1, a2), len = Math.abs(a2 - a1);
    const top = sy(pl.y + pl.drop), th = 0.26 * PPU;
    const kind = pl.kind;
    if (kind === "crumble" && !pl.broken && pl.hp > 0) {                    // 남은 횟수 표시(작은 점)와 금 간 가지 떨림
      const cx0 = (a1 + a2) / 2 - (pl.hp - 1) * 7;
      ctx.save(); ctx.fillStyle = pl.hp === 1 ? "#ff6a4a" : "#ffe08a"; ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1.5;
      for (let i = 0; i < pl.hp; i++) { ctx.beginPath(); ctx.arc(cx0 + i * 14, top - 8, 4, 0, 7); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    {
      const sk = kind === "swing" ? "normal" : kind === "normal" && bgTo === "winter" ? "ice" : kind;
      const an = pl.free.length ? branchAnim(pl, sk) : null;
      if (an && an[0] && an[0].naturalWidth) {
        drawBranchSprite(sk, a1, a2, pl.free[0] === pl.bx2, sy(pl.y + pl.drop), 0, an);
        return;
      }
      if (SPR.branch[sk] && SPR.branch[sk].naturalWidth) {
        const sTop = sy(pl.y + pl.drop);
        if (!pl.free.length) {   // 시작 가지: 양쪽 기둥에서 가운데로 뻗은 두 가지
          const mid = (a1 + a2) / 2;
          drawBranchSprite(sk, a1, mid, true, sTop, 0);
          drawBranchSprite(sk, a2, mid, false, sTop, 0);
        } else {
          drawBranchSprite(sk, a1, a2, pl.free[0] === pl.bx2, sTop, 0);
        }
        return;
      }
    }
    const pal = kind === "spring" ? ["#f6a06a", "#b8472a"]
      : kind === "crumble" ? ["#b08a62", "#5e3f25"]
      : kind === "ice" ? ["#eaf7ff", "#7eb3d6"]
      : ["#c59158", "#6d4727"];
    const grad = ctx.createLinearGradient(0, top, 0, top + th);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(1, pal[1]);
    ctx.fillStyle = grad;
    roundRect(left, top, len, th, th * 0.45);
    ctx.fill();
    // 나무 결
    ctx.strokeStyle = "rgba(50,28,12,0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(left + len * 0.12, top + th * 0.42); ctx.lineTo(left + len * 0.4, top + th * 0.46);
    ctx.moveTo(left + len * 0.55, top + th * 0.72); ctx.lineTo(left + len * 0.88, top + th * 0.66);
    ctx.stroke();
    if (kind === "crumble") {
      ctx.strokeStyle = "rgba(25,12,4,0.75)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(left + len * 0.5, top + 1);
      ctx.lineTo(left + len * 0.44, top + th * 0.5);
      ctx.lineTo(left + len * 0.52, top + th - 1);
      ctx.stroke();
    }
    if (kind === "spring") {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (const f of [0.22, 0.5, 0.78]) { ctx.beginPath(); ctx.arc(left + len * f, top + th * 0.5, 2.2, 0, Math.PI * 2); ctx.fill(); }
    }
    if (kind === "ice" || (bgTo === "winter" && kind === "normal")) {
      ctx.fillStyle = "#ffffff";
      roundRect(left + 2, top - 4, len - 4, 5, 2.5);
      ctx.fill();
    }
    if (kind !== "spring" && kind !== "crumble") {
      for (const tip of pl.free) drawLeaves(sx(tip + pl.dx) + jig, top);
    }
  }
  // 프레임이 적을 때 다음 프레임을 서서히 겹쳐 그려 움직임을 부드럽게 합니다
  function blendPair(frames, pos) {
    const n = frames.length, i = Math.floor(pos), f = pos - i;
    return [frames[((i % n) + n) % n], frames[(((i + 1) % n) + n) % n], f];
  }
  function drawBlend(frames, pos, fn) {
    const [a, b, f] = blendPair(frames, pos);
    fn(a);
    if (f > 0.02 && b && b.naturalWidth) { const g = ctx.globalAlpha; ctx.globalAlpha = g * f; fn(b); ctx.globalAlpha = g; }
  }
  const WALK_FPS = { beetle: 9, worm: 6, snail: 5, spider: 6 };
  function drawBeetle(b) {
    const wf = SPR.walk[b.skin], W0 = WALKERS[b.skin].w;
    if (!wf[0].naturalWidth) return;
    const w = W0 * PPU;
    ctx.save();
    ctx.translate(sx(b.x), sy(b.pl.y + b.pl.drop));
    if (b.dir > 0) ctx.scale(-1, 1);          // 그림은 왼쪽을 보고 있습니다
    drawBlend(wf, clock * WALK_FPS[b.skin] + Math.abs(b.x) * 2, im => { const h = w * im.naturalHeight / im.naturalWidth; ctx.drawImage(im, -w / 2, -h, w, h); });
    ctx.restore();
  }
  function drawTornado(it, big) {
    const k = big ? 0.95 : 0.7, cx = sx(it.x), cy = sy(it.y + Math.sin(clock * 3 + it.t) * 0.08);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(clock * 2.3 + it.t) * 0.06);                      // 깔때기가 살짝 휘청
    const N = 14, H0 = 1.9 * k * PPU;                                     // 아래가 좁고 위가 넓은 깔때기
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1), w = (0.1 + f * 0.62) * k * PPU, y = (0.5 - f) * H0 * 0.9, ph = clock * 9 + i * 0.9;
      ctx.strokeStyle = `rgba(${215 - i * 4},238,255,${0.78 - f * 0.25})`; ctx.lineWidth = 3.2 - f * 1.2;
      ctx.beginPath(); ctx.ellipse(Math.sin(ph) * 4 * (1 - f * 0.4), y, w, w * 0.26, 0, 0.35 * Math.sin(ph) + 0.1, Math.PI * 1.85 + 0.35 * Math.sin(ph)); ctx.stroke();
    }
    for (let i = 0; i < 14; i++) {                                        // 휩쓸려 도는 잎과 먼지
      const f = (i * 0.137 + clock * 0.5) % 1, a = clock * 8 + i * 2.4, w = (0.12 + f * 0.7) * k * PPU, y = (0.5 - f) * H0 * 0.9;
      const px = Math.cos(a) * w, py = y + Math.sin(a) * w * 0.26, back = Math.sin(a) < 0;
      ctx.globalAlpha = back ? 0.45 : 0.95;
      if (i % 3 === 0) { ctx.fillStyle = "rgba(235,225,200,0.8)"; ctx.beginPath(); ctx.arc(px, py, 2.5, 0, 7); ctx.fill(); }
      else { ctx.save(); ctx.translate(px, py); ctx.rotate(a * 1.7); ctx.fillStyle = i % 2 ? "#8fbf3a" : "#d89a2c"; ctx.beginPath(); ctx.ellipse(0, 0, 8, 3.6, 0, 0, 7); ctx.fill(); ctx.restore(); }
    }
    ctx.restore();
  }
  const LEAFM = {};                                                        // GPT 사실적 잎 모션 시트 (프레임 256px 가로 나열)
  for (const se of ["spring", "summer", "autumn", "winter"]) {
    for (const sz of ["short", "long"]) for (const m of ["breeze", "gust"]) LEAFM[`twig_${se}_${sz}_${m}`] = loadImg(`leaf/twig_${se}_${sz}_${m}.png`);
    for (const v of [1, 2, 3]) LEAFM[`fall_${se}_0${v}`] = loadImg(`leaf/fall_${se}_0${v}.png`);
  }
  const ANIM = { sloth: loadImg("anim/sloth_sheet.png"), flower: loadImg("anim/flower_bloom_sheet.png"), koala: loadImg("anim/koala_sheet.png"), frog: loadImg("anim/frog_sheet.png") };     // GPT 모션 시트(프레임 256px 가로 나열)
  function animFrame(im, n, f, cx, cy, w, flip) {                         // 시트에서 f번째 프레임을 가운데 기준으로 그립니다
    if (!im || !im.complete || !im.naturalWidth) return false;
    const fw = im.naturalWidth / n, h = w * im.naturalHeight / fw;
    ctx.save(); ctx.translate(cx, cy); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, Math.floor(f) * fw, 0, fw, im.naturalHeight, -w / 2, -h / 2, w, h); ctx.restore(); return true;
  }
  const HELPER_ICON = { toucan: "🦜", monkey: "🐒", koala: "🐨", sloth: "🦥" };                // 임시 그림: GPT 그림이 오면 교체
  function drawToucanCarry() {                                               // 큰부리새가 두 발로 다람쥐 어깨를 움켜쥐고 날갯짓하며 함께 올라감 (GPT 그림이 오면 교체)
    const KS = 0.4, bx = sx(P.x), by = sy(P.y) - 1.15 * PPU, fl = Math.sin(clock * 16), fl2 = Math.sin(clock * 16 - 0.6);
    const fade = Math.min(1, P.helper * 2), bob = Math.sin(clock * 8) * 0.05 * PPU;
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(bx, by + bob); ctx.rotate(Math.sin(clock * 5) * 0.05); ctx.lineCap = "round"; ctx.lineJoin = "round";
    const U = PPU * KS;
    for (const d of [-1, 1]) {                                               // 뒤쪽 날개 → 몸통 → 앞쪽 날개 순으로 그림
      ctx.save(); ctx.scale(d, 1); ctx.rotate(-0.25 - (d === -1 ? fl : fl2) * 0.85);
      ctx.fillStyle = "#1c1c24"; ctx.beginPath(); ctx.moveTo(0.2 * U, -0.1 * U);
      ctx.bezierCurveTo(1.0 * U, -0.9 * U, 2.0 * U, -0.7 * U, 2.5 * U, -0.1 * U);
      ctx.bezierCurveTo(2.0 * U, 0.0 * U, 1.7 * U, 0.35 * U, 1.3 * U, 0.2 * U);
      ctx.bezierCurveTo(1.0 * U, 0.5 * U, 0.6 * U, 0.4 * U, 0.2 * U, 0.35 * U); ctx.fill();
      ctx.strokeStyle = "#3a3a48"; ctx.lineWidth = 0.05 * U;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo((0.5 + i * 0.38) * U, -0.1 * U); ctx.lineTo((0.8 + i * 0.4) * U, (0.05 + i * 0.03) * U); ctx.stroke(); }
      ctx.restore();
    }
    ctx.fillStyle = "#1c1c24"; ctx.beginPath(); ctx.ellipse(0, 0.2 * U, 0.55 * U, 0.8 * U, 0, 0, 7); ctx.fill();            // 몸통
    ctx.fillStyle = "#fff6d8"; ctx.beginPath(); ctx.ellipse(0, -0.35 * U, 0.4 * U, 0.38 * U, 0, 0, 7); ctx.fill();          // 흰 가슴/목
    ctx.fillStyle = "#c8281c"; ctx.beginPath(); ctx.ellipse(0, 0.95 * U, 0.2 * U, 0.12 * U, 0, 0, 7); ctx.fill();         // 꼬리 밑 붉은 깃
    ctx.fillStyle = "#1c1c24"; ctx.beginPath(); ctx.ellipse(0, 1.2 * U, 0.26 * U, 0.55 * U, 0, 0, 7); ctx.fill();         // 꼬리
    ctx.fillStyle = "#1c1c24"; ctx.beginPath(); ctx.arc(0, -0.75 * U, 0.34 * U, 0, 7); ctx.fill();                          // 머리
    ctx.fillStyle = "#f08a1c";                                              // 큰 부리
    ctx.beginPath(); ctx.moveTo(-0.14 * U, -0.85 * U); ctx.bezierCurveTo(0.2 * U, -1.1 * U, 0.85 * U, -1.2 * U, 1.0 * U, -0.95 * U);
    ctx.bezierCurveTo(0.8 * U, -0.7 * U, 0.3 * U, -0.62 * U, -0.14 * U, -0.62 * U); ctx.fill();
    ctx.fillStyle = "#e0451a"; ctx.beginPath(); ctx.moveTo(0.35 * U, -0.9 * U); ctx.bezierCurveTo(0.7 * U, -1.1 * U, 0.95 * U, -1.0 * U, 1.0 * U, -0.95 * U); ctx.bezierCurveTo(0.8 * U, -0.8 * U, 0.55 * U, -0.78 * U, 0.35 * U, -0.78 * U); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-0.02 * U, -0.82 * U, 0.09 * U, 0, 7); ctx.fill(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(0.0, -0.82 * U, 0.05 * U, 0, 7); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.globalAlpha = fade; ctx.lineCap = "round";                                                                // 두 다리와 발톱: 다람쥐 어깨를 움켜쥠
    const sy1 = sy(P.y) - 0.55 * PPU;
    for (const d of [-1, 1]) {
      const lx = bx + d * 0.22 * PPU * KS, ly = by + bob + 0.85 * PPU * KS, hx = bx + d * 0.28 * PPU, hy2 = sy1;
      ctx.strokeStyle = "#7a7468"; ctx.lineWidth = 0.15 * PPU; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(hx, hy2); ctx.stroke();
      ctx.strokeStyle = "#5e594f"; ctx.lineWidth = 0.075 * PPU;
      for (let t = -1; t <= 1; t++) { ctx.beginPath(); ctx.moveTo(hx, hy2); ctx.quadraticCurveTo(hx + t * 0.17 * PPU, hy2 + 0.12 * PPU, hx + t * 0.12 * PPU, hy2 + 0.28 * PPU); ctx.stroke(); }
    }
    ctx.restore();
    if (Math.random() < 0.3) spark(P.x + rand(-1.3, 1.3), P.y + rand(0.4, 1.2), rand(-0.5, 0.5), -rand(1, 2), 0, "#fff", 0.6, 3, "dot");   // 날갯짓에 떨어지는 깃털/바람 먼지
  }
  function drawItem(it) {
    if (it.type === "tornado") return drawTornado(it);
    if (it.type === "burr") {                                  // 밤송이: 가시 돋은 초록 밤송이
      const cx = sx(it.x), cy = sy(it.y + Math.sin(clock * 2.2 + it.t) * 0.05), r = 0.34 * PPU;
      ctx.save(); ctx.translate(cx, cy);
      ctx.fillStyle = "#6f8f2e"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.strokeStyle = "#4e6a1c"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283 + it.t, l = r * (1.45 + 0.15 * Math.sin(i * 7)); ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75); ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); ctx.stroke(); }
      ctx.strokeStyle = "#c9d86a"; ctx.lineWidth = 1.2;
      for (let i = 0; i < 22; i += 2) { const a = i / 22 * 6.283 + it.t; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3); ctx.stroke(); }
      ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.3, 0, 7); ctx.fill();
      ctx.restore(); return;
    }
    if (it.type === "helper" && it.kind === "koala" && ANIM.koala.naturalWidth) {                   // 코알라: 가지에 앉아 잎을 먹다가, 만나면 손을 흔들어 줌
      const w = 1.7 * PPU, cx = sx(it.x), cy = sy(it.y - 0.7) - 0.36 * w;
      let f; if (it.given) { const q = (clock - it.given) * 6; f = 6 + Math.min(3, q % 4); } else f = (clock * 1.3 + it.t) % 6;
      animFrame(ANIM.koala, 10, f, cx, cy, w, false); return;
    }
    if (it.type === "helper" && it.kind === "sloth" && ANIM.sloth.naturalWidth) {                  // 나무늘보: 느리게 매달려 있다가, 만나면 열매를 잡았다 놓음
      const cx = sx(it.x), cy = sy(it.y + 0.35);
      let f; if (it.given) { const q = (clock - it.given) * 5; f = q < 3 ? 10 + q : 12; } else f = (clock * 1.4 + it.t) % 6;
      animFrame(ANIM.sloth, 13, f, cx, cy, 2.0 * PPU, false); return;
    }
    if (it.type === "helper") {
      const cx = sx(it.x), cy = sy(it.y + Math.sin(clock * 2 + it.t) * 0.05), r = 0.55 * PPU;
      ctx.save();
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 1.3); g.addColorStop(0, "rgba(255,245,170,0.55)"); g.addColorStop(1, "rgba(255,245,170,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 1.3, 0, 7); ctx.fill();
      ctx.font = `${Math.round(r * 1.5)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(HELPER_ICON[it.kind] || "🐾", cx, cy);
      ctx.restore(); return;
    }
    if (it.type === "glide" && glOK(GL.wingleaf)) { glImg(GL.wingleaf, sx(it.x), sy(it.y + Math.sin(clock * 3 + it.t) * 0.08), 0.8 * PPU); return; }
    if (it.type === "glide") {                                  // 날개 달린 잎사귀
      const cx = sx(it.x), cy = sy(it.y + Math.sin(clock * 3 + it.t) * 0.08), a = Math.sin(clock * 8) * 0.25;
      ctx.save(); ctx.translate(cx, cy);
      ctx.fillStyle = "#7ed26a"; ctx.strokeStyle = "#2f7a3a"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 14, 24, 0.3, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (const d of [-1, 1]) { ctx.save(); ctx.rotate(d * (0.7 + a)); ctx.beginPath(); ctx.ellipse(d * 26, -6, 22, 9, 0, 0, 7); ctx.fill(); ctx.restore(); }
      ctx.restore();
      return;
    }
    const im = it.type === "fruit" ? SPR.nat[it.kind] : it.type === "nest" ? SPR.nat[{ empty: "nest_empty", chick: "nest_chick" }[it.kind] || "nest_eggs"] : SPR[it.type];
    if (!im || !im.naturalWidth) return;
    const yy = it.y + Math.sin(clock * 3 + it.t) * 0.08;
    const cx = sx(it.x), cy = sy(yy);
    if (it.type === "acorn") {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 0.55 * PPU);
      glow.addColorStop(0, "rgba(255,226,120,0.45)");
      glow.addColorStop(1, "rgba(255,226,120,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 0.55 * PPU, cy - 0.55 * PPU, 1.1 * PPU, 1.1 * PPU);
    }
    const h = (it.type === "acorn" ? 0.62 : it.type === "fruit" ? 0.5 : it.type === "nest" ? (it.kind === "eagle" ? 1.0 : 0.62) : 0.72) * PPU, k = h / im.naturalHeight;
    if (it.type === "fairy") {                                                      // 요정: 은은한 빛, 흩날리는 반짝임, 날갯짓처럼 팔랑이는 몸짓
      const gl = ctx.createRadialGradient(cx, cy, 2, cx, cy, 0.8 * PPU); gl.addColorStop(0, `rgba(255,210,245,${0.5 + 0.2 * Math.sin(clock * 6)})`); gl.addColorStop(1, "rgba(255,210,245,0)");
      ctx.fillStyle = gl; ctx.fillRect(cx - 0.8 * PPU, cy - 0.8 * PPU, 1.6 * PPU, 1.6 * PPU);
      if (Math.random() < 0.35) spark(it.x + rand(-0.15, 0.15), yy - 0.1, rand(-0.3, 0.3), -rand(0.2, 0.7), 0.6, "#ffd8f4", 0.8, 2.4, "dot");
    }
    ctx.save();
    ctx.translate(cx + (it.type === "fairy" ? Math.sin(clock * 2.3 + it.t) * 0.12 * PPU : 0), cy);
    if (it.type === "fairy") { ctx.rotate(Math.sin(clock * 3.1 + it.t) * 0.12); ctx.scale(1 + Math.sin(clock * 22) * 0.05, 1 + Math.sin(clock * 22 + 1.6) * 0.04); }
    if (it.type === "acorn") ctx.rotate(Math.sin(clock * 2 + it.t) * 0.12);
    ctx.drawImage(im, -im.naturalWidth * k / 2, -h / 2, im.naturalWidth * k, h);
    ctx.restore();
  }
  // 뱀(임시 그림): 몸이 물결치며 기어가고, 다가가면 머리를 들어 혀를 날름거리다 확 덮칩니다. 나중에 GPT 그림으로 교체
  function drawSnake(o, yy) {
    const bx = sx(o.x), by = sy(yy), d = o.dir, N = 28, L = o.len * PPU, moving = o.st === "patrol" ? 1 : 0.25;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, wave = Math.sin(u * 10 - clock * 5 * moving - o.t) * 0.07 * PPU * (1 - o.raise * u);
      const lift = o.raise * Math.pow(u, 2.3) * 0.72 * PPU, ext = o.strike * Math.pow(u, 2) * 0.95 * PPU * (1 - 0.3 * o.raise);
      pts.push([bx - d * L * (0.5 - u) * (1 - 0.35 * o.raise) + d * ext, by - 0.05 * PPU - lift + wave - Math.sin(o.strike * Math.PI) * u * 0.1 * PPU]);
    }
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.beginPath(); ctx.ellipse(bx, by + 2, L * 0.5, 4, 0, 0, 7); ctx.fill();
    for (let i = 0; i < N; i++) {
      const u = i / N, w = (0.03 + 0.085 * Math.min(1, u * 2.2) - 0.02 * u * u) * PPU;
      ctx.strokeStyle = i % 4 < 2 ? "#3c6a2a" : "#4f8236"; ctx.lineWidth = w * 2;
      ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.stroke();
      ctx.strokeStyle = "#c9d68a"; ctx.lineWidth = w * 0.7; ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1] + w * 0.55); ctx.lineTo(pts[i + 1][0], pts[i + 1][1] + w * 0.55); ctx.stroke();
      if (i % 3 === 1) { ctx.fillStyle = "#24401a"; ctx.beginPath(); ctx.ellipse(pts[i][0], pts[i][1] - w * 0.35, w * 0.55, w * 0.4, 0, 0, 7); ctx.fill(); }
    }
    const h = pts[N], g = pts[N - 2], ang = Math.atan2(h[1] - g[1], h[0] - g[0]), hw = 0.1 * PPU;
    ctx.save(); ctx.translate(h[0], h[1]); ctx.rotate(ang);
    ctx.fillStyle = "#3f7230"; ctx.beginPath(); ctx.ellipse(hw * 0.3, 0, hw * 1.35, hw * 0.85, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#e8e07a"; ctx.beginPath(); ctx.ellipse(hw * 0.55, -hw * 0.25, hw * 0.3, hw * 0.24, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#111"; ctx.fillRect(hw * 0.5, -hw * 0.45, 2, hw * 0.4);
    const flick = o.st === "alert" ? (clock * 14) % 1 < 0.6 : (clock * 3.5 + o.t) % 1 < 0.3;
    if (flick) {                                                            // 날름거리는 갈라진 혀
      const tl = hw * (o.st === "alert" ? 2.6 : 1.8) * (0.6 + 0.4 * Math.sin(clock * 40));
      ctx.strokeStyle = "#e23a3a"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(hw * 1.6, 0); ctx.lineTo(hw * 1.6 + tl * 0.7, 0); ctx.lineTo(hw * 1.6 + tl, -hw * 0.45); ctx.moveTo(hw * 1.6 + tl * 0.7, 0); ctx.lineTo(hw * 1.6 + tl, hw * 0.45); ctx.stroke();
    }
    ctx.restore(); ctx.restore();
  }
  function drawOwl(o) {
    const yy = o.y + (o.dy || 0);
    if (o.kind === "spider" || o.kind === "cone") {
      const im = o.kind === "spider" ? SPR.walk.spider[0] : SPR.foe[o.kind];
      if (!im || !im.naturalWidth) return;
      const w = (o.kind === "spider" ? 0.75 : 0.5) * PPU, h = w * im.naturalHeight / im.naturalWidth;
      ctx.save();
      if (o.kind === "spider") {
        ctx.strokeStyle = "rgba(235,240,245,0.75)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(sx(o.x), -10); ctx.lineTo(sx(o.x), sy(yy) - h * 0.35); ctx.stroke();
        ctx.translate(sx(o.x), sy(yy));
      } else {
        ctx.translate(sx(o.x), sy(yy)); ctx.rotate(o.t2 * 2.2 + o.t);
      }
      if (o.kind === "spider") drawBlend(SPR.walk.spider, clock * WALK_FPS.spider + o.t * 3, fr => { const hh = w * fr.naturalHeight / fr.naturalWidth; ctx.drawImage(fr, -w / 2, -hh / 2, w, hh); });
      else ctx.drawImage(im, -w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
    if (o.kind === "icicle") {
      const px = sx(o.x), top = o.warn > 0 ? 6 : sy(yy) - 0.5 * PPU, len = 0.95 * PPU, wd = 0.2 * PPU;
      ctx.save();
      ctx.translate(px + (o.warn > 0 ? Math.sin(clock * 40) * 1.5 : 0), top);
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, "rgba(235,250,255,0.95)"); g.addColorStop(1, "rgba(130,190,235,0.9)");
      ctx.fillStyle = g; ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-wd / 2, 0); ctx.lineTo(wd / 2, 0); ctx.lineTo(wd * 0.12, len); ctx.lineTo(-wd * 0.1, len * 0.96); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (o.warn > 0) { ctx.fillStyle = "#ffe36a"; ctx.font = "bold 22px sans-serif"; ctx.textAlign = "center"; ctx.fillText("!", 0, len + 24); }
      ctx.restore();
      return;
    }
    if (o.kind === "drop" || o.kind === "hive") {
      const im = o.kind === "hive" ? SPR.nat[o.skin] : o.warn > 0 ? SPR.nat.leaf_shake : SPR.nat.drop_fall;
      if (!im || !im.naturalWidth) return;
      const w = (o.kind === "hive" ? HIVES[o.skin] : o.warn > 0 ? 0.9 : 0.3) * PPU, h = w * im.naturalHeight / im.naturalWidth;
      ctx.save();
      ctx.translate(sx(o.x), o.kind === "drop" && o.warn > 0 ? 8 + h / 2 : sy(yy));
      if (o.kind === "drop" && o.warn > 0) ctx.rotate(Math.sin(clock * 30) * 0.12);
      if (o.kind === "hive") {                                            // 가지에 줄로 매달려 시계추처럼 흔들립니다
        const ang = o.shake > 0 ? Math.sin(clock * 38) * 0.28 : Math.sin(clock * 1.4 + o.t) * 0.04 + Math.sin(clock * 5 + o.t) * (o.angry ? 0.03 : 0);
        const rope = 0.42 * PPU, piv = -h / 2 - rope;
        ctx.save(); ctx.translate(0, piv); ctx.rotate(ang);
        ctx.strokeStyle = "#6a4a2a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, rope + 4); ctx.stroke();
        ctx.fillStyle = "#6a4a2a"; ctx.beginPath(); ctx.ellipse(0, rope + 2, 6, 4, 0, 0, 7); ctx.fill();
        ctx.translate(0, -piv); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
        ctx.save(); ctx.translate(0, piv);                                                  // 매달린 작은 가지(고정대)
        ctx.strokeStyle = "#5e4228"; ctx.lineWidth = 0.1 * PPU; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-0.55 * PPU, 4); ctx.quadraticCurveTo(0, -3, 0.55 * PPU, 5); ctx.stroke();
        const lf = SPR.season.leaf_oak; if (lf && lf.naturalWidth) { for (const dx of [-0.45, 0.35]) { ctx.save(); ctx.translate(dx * PPU, -2); ctx.rotate(dx * 2); ctx.drawImage(lf, -0.18 * PPU, -0.18 * PPU, 0.36 * PPU, 0.36 * PPU * lf.naturalHeight / lf.naturalWidth); ctx.restore(); } }
        ctx.restore();
        ctx.restore(); return;
      }
      ctx.drawImage(im, -w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
    if ((o.kind === "crow" || o.kind === "owl") && Math.abs(o.x) > HALF_W - 0.15 && o.vx * o.x < 0) {   // 화면 옆에서 들어오기 직전: 가장자리에 경고
      const ex = o.x < 0 ? 22 : W - 22, ey = sy(yy), pul = 0.6 + 0.4 * Math.sin(clock * 14);
      ctx.save(); ctx.globalAlpha = pul; ctx.fillStyle = "#ff4a3a"; ctx.beginPath(); ctx.moveTo(ex, ey - 18); ctx.lineTo(ex + 17, ey + 12); ctx.lineTo(ex - 17, ey + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 20px sans-serif"; ctx.textAlign = "center"; ctx.fillText("!", ex, ey + 10); ctx.restore();
    }
    if (o.kind === "jelly") { drawJelly(o, yy); return; }
    if (o.kind === "puffer") { drawPuffer(o, yy); return; }
    if (o.kind === "trunkbug") {                                          // 기둥에 붙어 다리를 움직이며 기어감(머리가 가는 쪽)
      const wf = SPR.walk.beetle; if (!wf || !wf[0].naturalWidth) return;
      const w = (o.stag ? 1.25 : 0.95) * PPU;
      ctx.save(); ctx.translate(sx(o.x), sy(yy)); ctx.rotate(o.vy > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (o.stag) ctx.filter = "brightness(0.5) saturate(1.4)";
      drawBlend(wf, clock * WALK_FPS.beetle + o.t, im => { const h = w * im.naturalHeight / im.naturalWidth; ctx.drawImage(im, -w / 2, -h / 2, w, h); });
      ctx.filter = "none";
      if (o.stag) {                                                       // 사슴벌레의 큰 집게턱
        ctx.strokeStyle = "#2a1608"; ctx.lineWidth = 5; ctx.lineCap = "round";
        const open = Math.sin(clock * 5 + o.t) * 0.12;
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-w / 2 + 4, sd * 0.07 * PPU); ctx.quadraticCurveTo(-w / 2 - 0.3 * PPU, sd * (0.28 + open) * PPU, -w / 2 - 0.1 * PPU, sd * (0.04) * PPU); ctx.stroke(); }
      }
      ctx.restore(); return;
    }
    if (o.kind === "poop") {
      const cx = sx(o.x), cy = sy(yy), r = 0.14 * PPU;
      ctx.save(); ctx.translate(cx, cy);
      ctx.fillStyle = "#f4f0e4"; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.85, r * 1.3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#6b5b3a"; ctx.beginPath(); ctx.ellipse(0, r * 0.3, r * 0.5, r * 0.6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.15)"; ctx.beginPath(); ctx.ellipse(0, -r * 1.5, r * 0.25, r * 0.8, 0, 0, 7); ctx.fill();
      ctx.restore(); return;
    }
    if (o.kind === "burr") {                                              // 떨어지는 밤송이(빙글빙글 돌며 낙하)
      const cx = sx(o.x), cy = sy(yy), r = 0.3 * PPU;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.t2 * 3);
      ctx.fillStyle = "#6f8f2e"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.strokeStyle = "#4e6a1c"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, l = r * (1.45 + 0.15 * Math.sin(i * 7)); ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75); ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); ctx.stroke(); }
      ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.3, 0, 7); ctx.fill();
      ctx.restore(); return;
    }
    if (o.kind === "snake") { drawSnake(o, yy); return; }
    if (o.kind === "frog" && ANIM.frog.naturalWidth) {
      const w = 1.6 * PPU, cx = sx(o.x) + (o.st === "tongue" ? o.dir * 0.2 * PPU : 0), top = sy(o.pl.y + o.pl.drop);
      let f = (o.t2 * 2.2 + o.t) % 4;
      if (o.st === "alert") f = 2; else if (o.st === "tongue") f = o.sT < 0.12 ? 4 : o.sT < 0.34 ? 5 : 6; else if (o.st === "hop") f = 7 + Math.min(4, Math.floor(o.sT / 0.6 * 5));
      animFrame(ANIM.frog, 12, f, cx + o.dir * 0.28 * w * (o.st === "tongue" ? 0.6 : 0), top - 0.3 * w, w, o.dir < 0); return;
    }
    const f = FLY[o.kind], frames = SPR.fly[o.kind];
    if (!frames[0].naturalWidth) return;
    const w = f.w * PPU * (o.eagle ? 1.6 : 1);
    ctx.save();
    ctx.translate(sx(o.x), sy(yy));
    if (f.left ? o.vx > 0 : false) ctx.scale(-1, 1);         // 왼쪽을 보는 그림은 오른쪽으로 날 때 뒤집음
    ctx.rotate(Math.sin(clock * 2 + o.t) * 0.05);           // 날며 몸이 살짝 기울어집니다
    drawBlend(frames, clock * f.fps + o.t * 3, im => { const h = w * im.naturalHeight / im.naturalWidth; ctx.drawImage(im, -w / 2, -h / 2, w, h); });
    ctx.restore();
  }
  let sqCycle = null;
  function squirrelFrame() {
    sqCycle = null;
    const pick = im => skinPilot ? pilotOf(im) : im;
    if (P.hitT !== null) return pick(SPR.hitA[Math.min(2, Math.floor(P.hitT * 7))]);
    if (P.jet > 0 || P.gliding) {
      const pos = clock * (P.gliding ? 8 : 12);
      sqCycle = [SPR.wingA, pos];
      return pick(SPR.wingA[Math.floor(pos) % SPR.wingA.length]);
    }
    if (P.vy > 3 && P.jet <= 0) return pick(SPR.jumpA[P.vy > 7 ? 1 : 2]);        // 솟구침 → 꼭대기
    if (P.vy < -4 && P.jet <= 0) return pick(SPR.jumpA[P.vy > -9 ? 3 : 4]);      // 떨어지기 시작 → 가속
    if (Math.abs(P.vy) < 4 && Math.abs(P.vx) > 0.5) { sqCycle = [SPR.run, P.runT]; return pick(SPR.run[Math.floor(P.runT) % SPR.run.length]); }
    if (P.landT < 0.26 && P.landT > 0 && mode === "playing") return pick(SPR.landA[Math.min(2, Math.floor(P.landT * 12))]);   // 착지: 발 닿음 → 눌림 → 일어섬
    sqCycle = [SPR.idleA, clock * 5];                                                                                       // 서 있기: 숨쉬기와 깜빡임
    return pick(SPR.idleA[Math.floor(clock * 5) % SPR.idleA.length]);
  }
  // 빠르게 솟아오를 때: 다람쥐 몸을 따라 바람이 아래로 훑고 지나가는 선과 흩날리는 잎
  function drawRiseWind() {
    if (mode !== "playing" && mode !== "hit") return;
    const k = clamp((P.vy - 8.5) / 9, 0, 1);
    if (k <= 0.02) return;
    const cx = sx(P.x), cy = sy(P.y + 0.55);
    ctx.save(); ctx.lineCap = "round";
    for (let i = 0; i < 22; i++) {
      const seed = hsh(i * 3.1 + 5), ph = (clock * (2.2 + seed * 1.6) * (0.6 + k) + i * 0.173) % 1;
      const side = (hsh(i * 7.7 + 1) - 0.5) * 2, ox = side * (0.25 + hsh(i + 9) * 0.65) * PPU;
      const len = (0.55 + hsh(i + 2) * 0.9) * PPU * (0.6 + k * 0.8);
      const y0 = cy - 1.3 * PPU + ph * (2.8 * PPU), x0 = cx + ox + Math.sin(ph * 6 + i) * 3;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * (0.25 + 0.5 * k);
      ctx.strokeStyle = i % 5 === 0 ? "#dff6ff" : "#ffffff"; ctx.lineWidth = 1.2 + hsh(i + 4) * 1.6;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + side * 4, y0 + len * 0.5, x0 - side * 2, y0 + len); ctx.stroke();    // 몸 바깥쪽으로 살짝 휘는 바람줄기
    }
    const lf = SPR.season.leaf_round;
    if (lf && lf.naturalWidth) for (let i = 0; i < 5; i++) {                           // 바람에 휩쓸려 내려가는 잎
      const ph = (clock * 1.6 + i * 0.2) % 1, lx = cx + (hsh(i + 30) - 0.5) * 1.6 * PPU + Math.sin(ph * 9 + i) * 8, ly = cy - 1.2 * PPU + ph * 3 * PPU, lw = 0.22 * PPU;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.8 * k; ctx.save(); ctx.translate(lx, ly); ctx.rotate(ph * 8 + i); ctx.drawImage(lf, -lw / 2, -lw / 2, lw, lw * lf.naturalHeight / lf.naturalWidth); ctx.restore();
    }
    ctx.restore();
  }
  const SHOUTS = ["Woohoo!", "Wheee!", "Yahoo!", "Boing!", "Jump!", "Go!", "So fun!", "Awesome!"];
  let shout = { t: 0, txt: "", next: 0 };
  function updateShout(dt) {                                           // 쾌속 상승 중 말풍선
    const fast = mode === "playing" && (P.jet > 0 || P.rocket > 0 || P.swing || P.vy > 12);
    if (!fast) { shout.next = 0; shout.t = Math.max(0, shout.t - dt * 2); return; }
    shout.next -= dt;
    if (shout.next <= 0) { shout.txt = SHOUTS[(Math.random() * SHOUTS.length) | 0]; shout.t = 1.5; shout.next = 2.2; }
    shout.t = Math.max(0, shout.t - dt);
  }
  function drawShout() {
    if (shout.t <= 0) return;
    const a = Math.min(1, shout.t * 3), pop = 1 + Math.max(0, shout.t - 1.3) * 1.5;
    const x = sx(P.x) + 60, y = sy(P.y) - 120 - (1.5 - shout.t) * 14;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(pop, pop);
    ctx.font = "bold 24px system-ui, sans-serif";
    const w = ctx.measureText(shout.txt).width + 30, h = 42;
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#3a2a14"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 16); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-w / 2 + 14, h / 2 - 1); ctx.lineTo(-w / 2 - 8, h / 2 + 18); ctx.lineTo(-w / 2 + 34, h / 2 - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-w / 2 + 16, h / 2 - 3); ctx.lineTo(-w / 2 + 32, h / 2 - 3); ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = "#e0561a"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(shout.txt, 0, 2);
    ctx.restore();
  }
  function drawSquirrel() {
    const im = squirrelFrame();
    if (!im.width) return;
    const s = SQ_SCALE, cx = sx(P.x);
    const running = sqCycle && sqCycle[0] === SPR.run;
    const fy = sy(P.y) - (running ? Math.abs(Math.sin(P.runT * 1.2)) * 0.035 * PPU : 0);   // 달릴 때 몸이 통통 튐
    ctx.save();
    if (P.hurtT < 1.4 && P.hitT === null && Math.floor(clock * 14) % 2) ctx.globalAlpha = 0.45;   // 맞은 뒤 깜빡임(무적)
    ctx.translate(cx, fy);
    if (P.swing) ctx.rotate(P.spin || 0);
    else if (P.twist > 0) ctx.rotate(Math.sin(clock * 6) * 0.25 + clock * 3);     // 회오리 속에서 빙글
    else if (P.hitT === null) ctx.rotate(clamp(P.vx * 0.018, -0.14, 0.14) - clamp(P.vy * 0.011, -0.14, 0.14) * P.face);   // 가는 쪽으로 기울고, 오를 땐 코를 듦
    if (P.hitT !== null) ctx.rotate(Math.sin(clock * 10) * 0.35);
    if (P.twist > 0 && !P.swing) ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(clock * 11)), 1);    // 몸을 축으로 팽이처럼 돎(앞뒤가 번갈아 보임)
    ctx.scale(1 + P.sq * 0.12, 1 - P.sq * 0.18);
    if (P.face < 0) ctx.scale(-1, 1);          // 그림은 오른쪽을 보고 있습니다
    // 그림 안에서 몸통 가운데(x 128)와 발 끝(y 236)을 발 위치에 맞춥니다
    if (sqCycle) {
      const cyc = sqCycle[0], pos = sqCycle[1];
      drawBlend(cyc, pos, fr => ctx.drawImage(skinPilot ? pilotOf(fr) : fr, -128 * s, -236 * s, 256 * s, 256 * s));
    } else ctx.drawImage(im, -128 * s, -236 * s, 256 * s, 256 * s);
    ctx.restore();
    if (P.twist > 0) drawTornado({ x: P.x, y: P.y + 0.45, t: 0 }, true);
    if (P.shield) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, fy - 0.5 * PPU, 0.8 * PPU, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(150,230,255,0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(150,230,255,0.85)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    if (P.hitT !== null) {
      ctx.fillStyle = "#ffd54a";
      for (let i = 0; i < 3; i++) {
        const a = clock * 5 + i * 2.09;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 0.42 * PPU, fy - 1.0 * PPU + Math.sin(a) * 0.12 * PPU, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  function drawParticles() {
    for (const p of parts) {
      ctx.globalAlpha = clamp(p.life / p.max * 1.6, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of fx) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.max * 1.5, 0, 0.9);
      ctx.translate(sx(p.x), sy(p.y));
      ctx.rotate(p.r);
      if (p.kind === "sprite") {
        const w = p.size * PPU, h = w * p.img.naturalHeight / p.img.naturalWidth;
        ctx.drawImage(p.img, -w / 2, -h / 2, w, h);
        ctx.restore();
        continue;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      if (p.kind === "snow") ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      else ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function drawRain(dt) {
    if (weather.rainA < 0.01) return;
    ctx.strokeStyle = `rgba(200,225,255,${weather.rainA})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const d of RAIN) {
      d.y += d.v * dt;
      d.x += windForce * 40 * dt;
      if (d.y > H) { d.y -= H + 40; d.x = rand(0, W); }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 6, d.y + 16);
    }
    ctx.stroke();
  }
  // 높이에 따라 화면 분위기가 바뀝니다: 맑음 → 안개 → 햇살 → 노을+반딧불
  function drawAmbient() {
    const band = P.y / 140, idx = Math.floor(band) % 4, t = band - Math.floor(band), env = Math.sin(Math.PI * clamp(t * 1.15, 0, 1));
    if (idx === 0 || env < 0.02) return;
    ctx.save();
    if (idx === 1) {
      for (let i = 0; i < 4; i++) {
        const y = ((i * 0.26 + clock * 0.012) % 1) * H, x = Math.sin(clock * 0.2 + i * 2) * 80;
        const g = ctx.createLinearGradient(0, y - 90, 0, y + 90);
        g.addColorStop(0, "rgba(235,240,250,0)"); g.addColorStop(0.5, `rgba(235,240,250,${0.28 * env})`); g.addColorStop(1, "rgba(235,240,250,0)");
        ctx.fillStyle = g; ctx.fillRect(x - 40, y - 90, W + 80, 180);
      }
    } else if (idx === 2) {
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        const x0 = W * (0.15 + i * 0.32) + Math.sin(clock * 0.3 + i) * 20;
        const g = ctx.createLinearGradient(x0, 0, x0 + 160, H);
        g.addColorStop(0, `rgba(255,240,180,${0.26 * env})`); g.addColorStop(1, "rgba(255,240,180,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + 70, 0); ctx.lineTo(x0 + 250, H); ctx.lineTo(x0 + 90, H); ctx.fill();
      }
    } else {
      ctx.fillStyle = `rgba(255,140,70,${0.16 * env})`; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 16; i++) {
        const x = ((i * 97 + Math.sin(clock * 0.7 + i) * 30) % W + W) % W, y = (((i * 173) % H) + Math.sin(clock * 0.5 + i * 3) * 40 + H) % H;
        ctx.fillStyle = `rgba(255,240,150,${(0.4 + 0.4 * Math.sin(clock * 3 + i)) * env})`;
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  }
  // 숲의 살아 있는 분위기: 계절 잎이 흩날리고, 멀리 새 떼가 가끔 날아가며, 돌풍이 불면 잎이 한꺼번에 쓸려 갑니다
  let lifeT = 0, lifeLast = 0, gustX = 0;
  function drawLife() {
    const ldt = Math.min(0.1, Math.max(0, clock - lifeLast)); lifeLast = clock;
    if (mode !== "playing" && mode !== "hit") return;
    const w0 = worldAt(P.y);
    if (w0.id !== "forest") return;
    const g0 = gustNow(); lifeT += ldt * (1 + g0 * 3); gustX += ldt * g0 * 260;
    const season = seasonAt(P.y), set = season === "autumn" ? ["maple_red", "maple_orange", "ginkgo"] : season === "winter" ? ["snow_crystal", "snowball"] : season === "spring" ? ["petal1", "petal2", "petal_pair"] : ["leaf_oak", "leaf_maple_green", "leaf_round"], g = gustNow();
    ctx.save();
    const nLeaf = { spring: 7, summer: 5, autumn: 20, winter: 5 }[season] || 6;            // 가을엔 낙엽이 가득 흩날립니다
    for (let i = 0; i < nLeaf; i++) {
      const sp = 0.05 + hsh(i * 2.3) * 0.05, ph = (lifeT * sp + hsh(i) * 7) % 1;
      const x = ((hsh(i + 40) * W + ph * 90 + Math.sin(clock * 1.4 + i * 3) * 30 + gustX * (0.4 + hsh(i + 3))) % (W + 80) + W + 80) % (W + 80) - 40, y = ph * (H + 60) - 30;
      const fs = LEAFM[`fall_${season}_0${1 + i % 3}`];
      if (fs && fs.naturalWidth) {                                                         // 팔랑이며 뒤집히는 사실적인 낙엽 모션
        const fw = fs.naturalWidth / 8, f = Math.floor((lifeT * (4 + hsh(i) * 2) + i * 3) % 8), lw = (0.42 + hsh(i + 8) * 0.2) * PPU;
        ctx.globalAlpha = 0.95; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(lifeT * 1.2 + i) * 0.5); ctx.drawImage(fs, f * fw, 0, fw, fs.naturalHeight, -lw / 2, -lw / 2, lw, lw); ctx.restore();
        continue;
      }
      const im = SPR.season[set[i % set.length]]; if (!im || !im.naturalWidth) continue;
      const lw = (0.2 + hsh(i + 8) * 0.14) * PPU;
      ctx.globalAlpha = 0.85; ctx.save(); ctx.translate(x, y); ctx.rotate(clock * (0.8 + hsh(i) * 1.5) + i); ctx.scale(Math.cos(clock * 2 + i), 1); ctx.drawImage(im, -lw / 2, -lw / 2, lw, lw * im.naturalHeight / im.naturalWidth); ctx.restore();
    }
    const bt = (clock % 17) / 17;                                                           // 17초마다 멀리 새 떼
    if (bt < 0.3 && season !== "winter") {
      ctx.globalAlpha = 0.55; ctx.strokeStyle = "#2c3a2a"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const x = (bt / 0.3) * (W + 120) - 60 - i * 26, y = H * 0.18 + i * 14 + Math.sin(clock * 1.2 + i) * 6, fl = Math.sin(clock * 9 + i) * 5;
        ctx.beginPath(); ctx.moveTo(x - 9, y + fl); ctx.quadraticCurveTo(x - 4, y - 5, x, y); ctx.quadraticCurveTo(x + 4, y - 5, x + 9, y + fl); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawHpBar() {
    if (mode === "intro") return;
    const x = 14, y = 14, w = 170, h = 16, r = clamp(P.hp / HP_MAX, 0, 1);
    const low = r <= 0.3, flash = P.hurtT < 0.5 || (low && Math.floor(clock * 4) % 2);
    ctx.save();
    ctx.fillStyle = "rgba(10,18,30,0.55)";
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.fillStyle = "#3a1f24";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = low ? "#ff5a5a" : r < 0.6 ? "#ffc44a" : "#7be06a";
    ctx.fillRect(x, y, w * r, h);
    if (P.healT < 0.6) { ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillRect(x, y, w * r, h); }
    ctx.strokeStyle = flash ? "#fff" : "rgba(255,255,255,0.55)";
    ctx.lineWidth = flash ? 3 : 1.5;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(`에너지 ${Math.ceil(P.hp)}`, x + 6, y + h / 2 + 1);
    ctx.restore();
  }
  function draw(dt) {
    if (mode === "glide" && G) { drawGlide(dt); return; }
    const shk = shake * 7;
    const ox = (Math.random() - 0.5) * shk, oy = (Math.random() - 0.5) * shk;
    ctx.setTransform(DPR, 0, 0, DPR, ox * DPR, oy * DPR);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    drawBackground();
    const worldDraw = worldAt(P.maxY);
    if (worldDraw.id === "forest") {
      drawNight(sstep(1500, 2100, P.maxY));
      drawTrunks();
      drawHoles();
      drawFoliage();
    } else drawWorldAir(worldDraw.id);
    for (const pl of platforms) drawBranch(pl);
    for (const b of beetles) if (b.alive) drawBeetle(b);
    for (const it of items) if (it.alive) { if (it.given && clock - it.given > 2.4) { it.alive = false; continue; } drawItem(it); }
    for (const o of owls) if (o.alive) drawOwl(o);
    if (P.fairyT > 0) {                                                      // 요정이 다람쥐 둘레를 돌며 날개를 팔랑이고 빛 가루를 뿌립니다
      const a = clock * 4.2, fx = sx(P.x) + Math.cos(a) * 0.75 * PPU, fy = sy(P.y + 0.55) + Math.sin(a * 1.3) * 0.5 * PPU, wing = Math.abs(Math.sin(clock * 30)) * 0.26 * PPU;
      const k = Math.min(1, P.fairyT);
      ctx.save(); ctx.globalAlpha = k;
      const gl = ctx.createRadialGradient(fx, fy, 1, fx, fy, 0.5 * PPU); gl.addColorStop(0, "rgba(255,235,250,0.9)"); gl.addColorStop(1, "rgba(255,200,240,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(fx, fy, 0.5 * PPU, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(220,240,255,0.85)"; ctx.beginPath(); ctx.ellipse(fx - 0.1 * PPU, fy - 0.05 * PPU, 0.18 * PPU, wing, -0.6, 0, 7); ctx.ellipse(fx + 0.1 * PPU, fy - 0.05 * PPU, 0.18 * PPU, wing, 0.6, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(fx, fy, 0.07 * PPU, 0, 7); ctx.fill();
      ctx.restore();
      if (Math.random() < 0.6) spark(P.x + Math.cos(a) * 0.75, P.y + 0.55 + Math.sin(a * 1.3) * 0.5, rand(-0.4, 0.4), -rand(0.1, 0.5), 0.6, "#ffd8f4", 0.7, 2.6, "dot");
      if (P.fairyRing < 0.8) {                                                                 // 퍼져 나가는 빛의 고리
        const rr = P.fairyRing / 0.8; ctx.save(); ctx.globalAlpha = (1 - rr) * 0.8; ctx.strokeStyle = "#ffe6f8"; ctx.lineWidth = 5 * (1 - rr) + 1;
        ctx.beginPath(); ctx.arc(sx(P.x), sy(P.y + 0.5), rr * 3.2 * PPU, 0, 7); ctx.stroke(); ctx.restore();
      }
      if (P.fairyFlash > 0) { ctx.save(); ctx.globalAlpha = P.fairyFlash / 0.6 * 0.45; ctx.fillStyle = "#fff0fa"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    }
    drawShout();
    if (P.splat > 0) {                                                       // 새똥이 화면에 튀어 흘러내림
      const k = Math.min(1, P.splat / 1.2), dr = (2.6 - P.splat) * 40;
      ctx.save(); ctx.globalAlpha = 0.9 * k;
      const px = sx(P.x), py = sy(P.y) - 90;
      ctx.fillStyle = "#f6f2e6"; ctx.strokeStyle = "rgba(90,80,60,0.5)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(px, py + dr * 0.3, 52, 34, 0.2, 0, 7); ctx.fill(); ctx.stroke();
      for (const [dx, dy, r2] of [[-48, 14, 14], [40, -10, 12], [8, 40, 16], [-18, -38, 10], [58, 22, 9]]) { ctx.beginPath(); ctx.ellipse(px + dx, py + dy + dr * 0.4, r2, r2 * 0.8, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = "#e8e2d0"; ctx.fillRect(px - 6, py + 20, 12, dr + 10);
      ctx.fillStyle = "#6b5b3a"; ctx.beginPath(); ctx.ellipse(px + 4, py + 4 + dr * 0.3, 14, 10, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    if (P.swing) {                                                           // 빙글빙글: 동물이 몸을 기울이고, 팔이 채찍처럼 늘어나 휘고, 잔상이 남음
      const sw = P.swing, ax = sx(sw.x), ay = sy(sw.y + 0.25), px = sx(P.x), py = sy(P.y);
      const tt = Math.max(0, sw.t - 0.25), base = tt * tt * 10 + tt * 5 - 1.2, mk = sw.kind === "monkey";
      const lean = Math.sin(base) * 0.16 * Math.min(1, tt * 3), bob = Math.sin(sw.t * 22) * 0.04 * PPU;
      ctx.save(); ctx.translate(ax, ay + 0.1 * PPU + bob); ctx.rotate(lean); ctx.scale(1 + Math.cos(base) * 0.05, 1 - Math.abs(Math.sin(base)) * 0.05);
      ctx.font = `${Math.round((mk ? 1.1 : 1.18) * PPU)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";   // 임시 몸통: GPT 그림이 오면 교체
      if (!mk && ANIM.sloth.naturalWidth) { ctx.restore(); ctx.save(); animFrame(ANIM.sloth, 13, 7 + Math.floor(sw.t * 6) % 3, ax, ay + 0.35 * PPU, 1.9 * PPU, false); ctx.restore(); }   // GPT 나무늘보 그림
      else { ctx.fillText(mk ? "🐒" : "🦥", 0, 0.1 * PPU); ctx.restore(); }
      const sx0 = ax + 0.12 * PPU, sy0 = ay + 0.5 * PPU;                                            // 어깨: 매달린 나무늘보의 가슴 옆
      const reach = Math.min(1, tt * 2.5), ex = (sx0 + px) / 2 + Math.cos(base - 1.9) * 0.5 * PPU * reach, ey = (sy0 + py) / 2 + Math.sin(base - 1.9) * 0.42 * PPU * reach + 0.18 * PPU;   // 팔꿈치: 돌리는 방향 반대로 살짝 굽음
      ctx.save(); ctx.lineCap = "round";
      drawFurArm(sx0, sy0, ex, ey, px, py, mk);
      ctx.strokeStyle = "#2e261c"; ctx.lineWidth = 0.035 * PPU;                                   // 긴 갈고리 발톱 세 개로 다람쥐를 감아 쥠
      for (let f = -1; f <= 1; f++) { const a0 = Math.atan2(py - ey, px - ex) + f * 0.38; ctx.beginPath(); ctx.moveTo(px - Math.cos(a0) * 0.04 * PPU, py - Math.sin(a0) * 0.04 * PPU); ctx.quadraticCurveTo(px + Math.cos(a0) * 0.2 * PPU, py + Math.sin(a0) * 0.2 * PPU, px + Math.cos(a0 + 1.3) * 0.17 * PPU, py + Math.sin(a0 + 1.3) * 0.17 * PPU); ctx.stroke(); }
      const r = (0.55 + Math.min(0.75, sw.t * 0.9)) * PPU;
      for (let i = 1; i <= 9; i++) {                                                           // 도는 길을 따라 퍼지는 잔상과 바람 줄
        const a2 = base - i * (0.1 + tt * 0.12);
        ctx.globalAlpha = Math.max(0, (0.55 - i * 0.055) * Math.min(1, tt * 3)); ctx.strokeStyle = i % 2 ? "#fff" : "#ffe9b0"; ctx.lineWidth = 4 - i * 0.35;
        ctx.beginPath(); ctx.ellipse(ax, ay + 0.05 * PPU, r, r * 0.8, 0, a2 - 0.16, a2, false); ctx.stroke();
      }
      ctx.restore();
    }
    if (P.helper > 0 && P.helperKind === "toucan") drawToucanCarry();
    else if (P.helper > 0) {                                                 // 그 밖의 도우미(임시 그림)
      const hx = sx(P.x), hy = sy(P.y - 0.15), pul = 1 + Math.sin(clock * 14) * 0.06;
      ctx.save(); ctx.font = `${Math.round(1.5 * PPU * pul)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.globalAlpha = Math.min(1, P.helper * 2);
      ctx.fillText(HELPER_ICON[P.helperKind] || "🐾", hx, hy + 0.35 * PPU); ctx.restore();
    }
    drawSquirrel();
    drawRiseWind();
    drawParticles();
    drawRain(dt);
    drawAmbient();
    drawLife();
    drawHpBar();
    if (weather.flash > 0.01) {
      ctx.fillStyle = `rgba(210,225,255,${weather.flash * 0.35})`;
      ctx.fillRect(-10, -10, W + 20, H + 20);
    }
  }

  /* ---------------- HUD, badges and flow ---------------- */
  function weatherLabel() {
    if (weather.gustT > 0) return "돌풍";
    const s = seasonAt(P.y);
    if (s === "summer") return weather.storm ? "폭풍우" : "맑음";
    if (s === "spring") return "꽃바람";
    if (s === "autumn") return "낙엽 바람";
    return "눈 내림";
  }
  function altNow() { return Math.floor(P.maxY); }
  function scoreNow() { return Math.floor(P.maxY) * 10 + P.bonus + P.acorns * 50; }
  function updateHud() {
    const set = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
    set("altitude", altNow() + "m");
    set("score", fmt(scoreNow()));
    set("stars", String(P.acorns));
    set("combo", "x" + P.combo);
    set("best", read("bestAlt") + "m");
    const pick = [P.shield ? "보호막" : "", P.jet > 0 ? "날개 신발 " + P.jet.toFixed(1) + "s" : ""].filter(Boolean).join(" · ");
    const wd = worldAt(P.maxY);
    set("equipment", [wd.name, wd.id === "forest" ? `${SEASON_NAME[seasonAt(P.y)]} · ${weatherLabel()}` : "", pick].filter(Boolean).join(" · "));
    const gb = $("glide");
    if (gb) { const act = String(P.gliding); if (gb.getAttribute("aria-pressed") !== act) gb.setAttribute("aria-pressed", act); gb.style.setProperty("--glide-level", `${Math.round(P.glideLeft * 100 / GLIDE_TIME)}%`); }
  }

  const BADGES = [
    { id: "h300", text: "나무 중턱 300m", test: s => s.best >= 300 },
    { id: "h1000", text: "나무 꼭대기 1,000m", test: s => s.best >= 1000 },
    { id: "h2000", text: "은하수 2,000m", test: s => s.best >= 2000 },
    { id: "s50", text: "도토리 50개", test: s => s.starsTotal >= 50 },
    { id: "c10", text: "완벽 착지 10연속", test: s => s.maxCombo >= 10 },
  ];
  function renderBadges() {
    const mask = read("badges");
    $("badges").replaceChildren(...BADGES.map((b, i) => {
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
        tone(660, 0.12, "triangle", 990); tone(990, 0.2, "sine", 1320, 0.1);
      }
    });
    save("badges", mask);
    renderBadges();
  }

  function screen(state, heading, detail, action) {
    if ($("restart")) $("restart").hidden = true;
    $("overlay").hidden = state === "playing";
    if ($("glide")) { $("glide").hidden = state !== "playing"; if (state !== "playing") glidePointer = null; }
    $("pause").disabled = !["playing", "paused"].includes(state);
    $("pause").textContent = state === "paused" ? "계속" : "일시정지";
    if (state === "playing") { canvas.focus({ preventScroll: true }); return; }
    const message = $("message");
    if (state === "intro") {
      const sub = document.createElement("span");
      sub.className = "subtitle";
      sub.textContent = "Tori's Jump Rush";
      message.replaceChildren(document.createTextNode(heading), sub);
    } else {
      message.textContent = heading;
    }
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

  /* ---- 이야기: 폭풍에 날려 온 아기 다람쥐가 가족이 있는 큰 나무 집으로 돌아가는 여행 ---- */
  const HOME_ALT = 2000;
  const STORY = [
    [150, "토리야, 힘내! 바람 속에서 엄마의 자장가가 들려오는 것 같아요."],
    [500, "아빠가 만들어 주던 도토리 모자가 생각나요. 힘내요!"],
    [900, "동생들이 창가에서 토리를 기다리고 있을 거예요."],
    [1300, "저 멀리 별빛 아래 큰 나무가 보이는 것 같아요."],
    [1700, "집이 가까워요! 따뜻한 불빛이 보여요."],
  ];
  let storyN = 0, homeDone = false;
  function storyTick() {
    if (mode !== "playing") return;
    const alt = altNow();
    while (storyN < STORY.length && alt >= STORY[storyN][0]) {
      const [at, text] = STORY[storyN++];
      if (alt - at < 60) { banner(`${text} (집까지 ${Math.max(0, HOME_ALT - at)}m)`, "#ffe9a8"); tone(520, 0.2, "triangle", 780); }
    }
    if (!homeDone && alt >= HOME_ALT) {
      homeDone = true; mode = "home"; save("homeReached", 1);
      sfx("bell", 1) || tone(880, 0.4, "triangle", 1320);
      screen("home", "집에 도착했어요!", "큰 나무 위 포근한 집. 엄마, 아빠, 동생들이 달려 나와 꼭 안아 주었어요. \"어서 와, 우리 별빛 다람쥐!\" 별빛 도토리가 온 숲을 다시 환하게 밝혔어요. — 계속 올라가면 더 높은 하늘이 기다려요.", "계속 올라가기");
    }
  }
  function introText() {
    const target = dailyTarget();
    const done = readStr("dailyDay", "") === todayKey() && read("dailyHit") === 1;
    return `폭풍이 몰아친 밤, 아기 다람쥐 토리는 가족이 기다리는 큰 나무 집에서 아주 멀리 날려 왔어요. 별빛 도토리를 따라 높이 올라 집으로 돌아가요! (집까지 ${HOME_ALT}m) 오늘의 목표 ${target}m${done ? " (달성 완료)" : ""} · 연속 ${read("streak", 0)}일 도전`;
  }

  function setSkin(kind) { skinPilot = kind === "pilot"; }

  function resetRun() {
    resetWorld();
    Object.assign(weather, { acc: 0, gustT: 0, gustCool: 5, storm: false, stormCool: 30, flash: 0, rainA: 0 });
    held.clear(); keyDir = touchDir = 0; glidePointer = null; lastWorld = "forest"; storyN = 0; homeDone = false;
  }

  let cpY = read("cp", 0);                                                            // 체크포인트 높이(100m마다 저장)
  function startGame(resume) {
    unlockAudio();
    let kind = $("character-select").value;
    if (kind === "pilot" && read("bestAlt") < CHAR_UNLOCK) { kind = "explorer"; $("character-select").value = kind; }
    save("char", kind);
    setSkin(kind);
    resetRun();
    if (resume !== true) cpY = 0;
    updateStreak();
    lastSeason = seasonAt(0);
    bgFrom = bgTo = lastSeason;
    bgMix = 1;
    mode = "playing";
    screen("playing");
    if (resume === true && cpY >= 100) {                                    // 체크포인트에서 이어하기: 그 높이의 가지 위에서 다시 시작
      platforms.length = items.length = owls.length = beetles.length = 0; parts.length = 0;
      const L = layoutAt(cpY), gp = gapsOf(L)[0], x1 = gp[0] + 0.05, x2 = gp[1] - 0.05;
      addBranch({ kind: "normal", bx1: x1, bx2: x2, y: cpY, free: [] });
      P.y = cpY + 0.05; P.prevY = P.y; P.x = (x1 + x2) / 2; P.vx = 0; P.vy = 0; P.maxY = cpY; P.topLand = cpY; P.milestone = Math.floor(cpY / 100);
      P.hp = 70; P.inv = 2; P.air = true; P.landT = 0;
      camY = camTarget = P.y - VIEW_H * 0.38; nextY = cpY + 1.8; glideNext = cpY + 100;
      lastSeason = seasonAt(cpY); bgFrom = bgTo = lastSeason; bgMix = 1;
      spawnRows();
      banner(`체크포인트 ${cpY}m에서 다시 시작! 에너지 70`, "#ffe08a");
    } else banner(SEASON_NAME[lastSeason] + " 시작");
    P.wait = true; P.waitT = clock; P.waitHint = 0; P.vy = 0; P.air = false; P.landT = 9;
    updateHud();
    if (landFade > 0) { ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = `rgba(232,250,222,${Math.min(1, landFade)})`; ctx.fillRect(0, 0, W, H); landFade -= dt * 1.1; }   // 화면 전환: 환하게 밝아졌다 나무 위에서 다시 시작
  }

  function togglePause() {
    if (mode === "playing") { mode = "paused"; screen("paused", "일시정지", "계속하려면 P 또는 계속 버튼을 누르세요.", "계속"); }
    else if (mode === "paused") { mode = "playing"; screen("playing"); }
  }

  function act() {
    unlockAudio();
    if (mode === "paused") togglePause();
    else if (mode === "home") { mode = "playing"; screen("playing"); }
    else if (mode === "over") startGame(cpY >= 100);
    else if (mode === "intro") startGame(cpY >= 100);
  }

  function gameOver(reason) {
    if (mode === "over") return;
    mode = "over";
    if (reason === "추락!") { sfx("die", 0.7); fallSfx(); setTimeout(() => sfx("thud", 0.8) || thudSfx(), 750); }   // 떨어지는 아쉬운 소리 → 쿵
    const alt = altNow(), score = scoreNow();
    const newBest = alt > read("bestAlt");
    if (newBest) save("bestAlt", alt);
    if (score > read("bestScore")) save("bestScore", score);
    save("starsTotal", read("starsTotal") + P.acorns);
    save("games", read("games") + 1);
    if (P.maxCombo > read("maxCombo")) save("maxCombo", P.maxCombo);
    const target = dailyTarget();
    if (alt >= target) { save("dailyDay", todayKey()); save("dailyHit", 1); }
    checkBadges();
    renderBadges();
    tone(180, 0.4, "sawtooth", 60);
    const info = [reason, `고도 ${alt}m`, `도토리 ${P.acorns}개`, `점수 ${fmt(score)}`];
    if (newBest) info.push("새 최고 고도!");
    if (alt >= target && readStr("dailyDay", "") === todayKey()) info.push("오늘의 목표 달성!");
    screen("over", "게임 종료", info.join(" · "), cpY >= 100 ? `체크포인트 ${cpY}m에서 이어하기 (스페이스)` : "한 판 더 (스페이스)");
    let rb = $("restart");
    if (!rb) { rb = document.createElement("button"); rb.id = "restart"; rb.type = "button"; rb.textContent = "처음부터"; rb.style.cssText = "margin-top:8px;opacity:.85"; rb.addEventListener("click", () => { cpY = 0; save("cp", 0); startGame(false); }); $("action").after(rb); }
    rb.hidden = cpY < 100;
    $("pause").disabled = true;
    updateHud();
  }

  function altitudeMilestones() {
    const m = Math.floor(P.maxY / 100);
    if (m > P.milestone) {
      P.milestone = m;
      if (m >= 1) { cpY = Math.max(cpY, m * 100); save("cp", cpY); banner(`체크포인트 ${m * 100}m 통과!`, "#ffe08a"); sfx("bell", 0.8); sfx("check", 0.5) || tone(880, 0.12, "triangle", 1320); } 
    }
  }

  /* ---------------- 활강 장면: 앞으로 날아가는 시점. 숲 위를 날며 장애물을 피하고, 끝에서 낙하산으로 큰 나무 가지에 내려앉습니다 ---------------- */
  let G = null, glideHold = false, glideDash = false, glideBrake = false;
  const GL_LEN = 8600, GL_FOCAL = 520, GL_GROUND = -560, GL_VPY = H * 0.4;
  const glProj = (x, y, z) => { const s = GL_FOCAL / (GL_FOCAL + z); return { s, x: W / 2 + x * s, y: GL_VPY - y * s }; };
  function startGlide(stage) {
    mode = "glide"; screen("playing");
    const use3d = !!(window.Glide3D && glReady3D());
    G = { use3d, stage: stage || "sky", vehicle: use3d && hangReady() ? "hang" : ["hang", "balloon", "leaf", "kite"][Math.floor(Math.random() * 4)], d: 0, px: 0, py: -260, vx: 0, t: 0, fade: 1, out: 0, inv: 0.8, got: 0, obj: [], season: seasonAt(P.y), landing: false, bank: 0, gauge: 0, boost: 0, chain: 0 };
    let z = 900, n = 0;
    if (G.stage === "seoul" && !G.use3d) seoulGen();
    else while (z < GL_LEN - 700) {
      const r = Math.random(); n++;
      if (r < 0.34) {                                            // 열매 길: 물결 모양으로 이어진 도토리와 열매
        const cx = rand(-170, 170), cy = rand(-330, -150), ph = rand(0, 6);
        for (let i = 0; i < 7; i++) G.obj.push({ type: i === 3 && Math.random() < 0.5 ? "fruit" : "acorn", fk: FRUIT_KEYS[Math.floor(Math.random() * (FRUIT_KEYS.length - 1))], x: clamp(cx + Math.sin(ph + i * 0.7) * 120, -230, 230), y: clamp(cy + Math.cos(ph + i * 0.7) * 50, -350, -110), z: z + i * 95, alive: true });
        z += 760;
      } else if (r < 0.5) {                                          // 황금 고리 줄: 연달아 통과하면 부스트가 찹니다
        const cx = rand(-120, 120), cy = rand(-300, -170), dx = rand(-30, 30), dy = rand(-14, 14);
        for (let i = 0; i < 5; i++) G.obj.push({ type: "ring", x: clamp(cx + dx * i, -200, 200), y: clamp(cy + dy * i, -340, -110), z: z + i * 230, alive: true, idx: i });
        z += 1250;
      }
      else if (r < 0.76) { G.obj.push({ type: "bird", eagle: Math.random() < 0.3, x: rand(-220, 220), y: rand(-340, -120), vx: rand(-70, 70), z, t: rand(0, 6), alive: true }); z += 480; }
      else if (r < 0.88) { G.obj.push({ type: "storm", x: rand(-190, 190), y: rand(-300, -140), z, alive: true }); z += 600; }   // 하늘에 있을 법한 것만: 새·먹구름·열기구 (룬 바위·뾰족 탑은 뺌)
      else { G.obj.push({ type: "balloon", x: rand(-200, 200), y: rand(-330, -150), z, alive: true }); z += 560; }
      if (Math.random() < 0.6) G.obj.push({ type: "cloud", x: rand(-380, 380), y: rand(-300, 40), z: z + rand(-300, 300), w: rand(80, 170), alive: true });
    }
    if (G.use3d) glStart3D();
    for (let i = 0; i < (G.stage === "seoul" && !G.use3d ? 6 : 26); i++) G.obj.push({ type: "cloud", x: rand(-420, 420), y: rand(-320, 140), z: rand(300, GL_LEN), w: rand(90, 200), alive: true });
    G.shadows = Array.from({ length: 14 }, () => ({ x: rand(-1100, 1100), z: rand(0, GL_LEN + 5000), w: rand(500, 1100) }));   // 땅 위를 흘러가는 구름 그림자
    tone(500, 0.5, "sine", 900);
    if (G.stage === "seoul") setTimeout(() => G && banner(G.use3d ? "서울 상공! 도심과 한강을 지나 관악산 숲으로" : "서울 상공! 빌딩과 차, 신호등을 피해 한강 건너 관악산으로", "#ffe27a"), 900);
    banner(`${{ hang: "행글라이더", balloon: "열기구", leaf: "낙엽 글라이더", kite: "연" }[G.vehicle]} 활강! 좌우 조종 · 스페이스 상승 · ↑ 질주 · ↓ 감속`, "#bfe8ff");
  }
  /* ================= 서울 활강: 도심 빌딩 사이 → 한강(다리·배·기차) → 관악산 (임시 코드 그림. GPT 사진 소재가 오면 교체) ================= */
  const SEOUL_CAR_COL = ["#d94a3a", "#2f6fd6", "#f2f2f2", "#222831", "#f2c230", "#2fa36b", "#8a8f98"];
  function seoulGen() {
    const L = GL_LEN, O = G.obj, push = o => { o.sk = 1; o.alive = true; O.push(o); };
    let z = 700;
    const acornRow = zz => { const cx = rand(-170, 170), cy = rand(-440, -200); for (let i = 0; i < 6; i++) O.push({ type: i === 3 ? "fruit" : "acorn", fk: FRUIT_KEYS[0], x: clamp(cx + Math.sin(i * 0.8) * 90, -230, 230), y: clamp(cy + Math.cos(i * 0.8) * 40, -470, -110), z: zz + i * 95, alive: true }); };
    push({ sk: 1, type: "tower", name: "서울 전망 타워", x: -175, h: 640, w: 36, z: L * 0.3, len: 60, kind: "namsan" });
    push({ sk: 1, type: "tower", name: "서울 초고층 타워", x: 160, h: 880, w: 56, z: L * 0.42, len: 90, kind: "lotte" });
    while (z < L - 900) {
      const u = z / L, r = Math.random();
      if (u < 0.5) {                                                 // 도심
        if (r < 0.45) { for (const k of [-1, 1]) push({ type: "bldg", x: k * rand(150, 255), h: rand(300, 640), w: rand(90, 140), len: rand(260, 420), z, tone: Math.floor(Math.random() * 4), seed: Math.random() * 99 }); z += 520; }
        else if (r < 0.8) {                                         // 사거리: 신호등과 가로지르는 차들
          const x = { type: "xing", z, ph: rand(0, 7) }; push(x);
          for (let i = 0; i < 5; i++) { const kind = ["car", "car", "bus", "truck", "taxi"][i]; push({ type: "car", kind, light: x, x: -340 + i * 135 * (i % 2 ? 1 : 1), vx: (i % 2 ? -1 : 1) * rand(190, 260), z: z + rand(-26, 26), col: SEOUL_CAR_COL[(Math.random() * SEOUL_CAR_COL.length) | 0], ch: kind === "bus" ? 80 : kind === "truck" ? 100 : 44, cw: kind === "bus" ? 150 : kind === "truck" ? 130 : 78, wait: false }); }
          z += 1000;
        } else { acornRow(z); z += 560; }
      } else if (u < 0.72) {                                         // 한강
        if (r < 0.4) { push({ type: "bridge", z, train: Math.random() < 0.55, ph: rand(0, 6) }); z += 1400; }
        else if (r < 0.75) { push({ type: "ship", x: rand(-200, 200), vx: rand(-45, 45) || 30, z, kind: Math.random() < 0.5 ? "cruise" : "cargo", ch: 90, cw: 150 }); z += 640; }
        else { acornRow(z); z += 560; }
      } else {                                                       // 관악산 기슭
        if (r < 0.55) { push({ type: "pine", x: rand(-230, 230), h: rand(200, 420), w: 60, z, len: 40 }); z += 420; }
        else { acornRow(z); z += 560; }
      }
    }
    for (let i = 0; i < 3; i++) O.push({ type: "ring", x: rand(-120, 120), y: rand(-380, -220), z: L * (0.18 + i * 0.22), alive: true, idx: 0 });
  }
  function glHurt(dmg, name) {
    if (G.inv > 0 || G.landing) return;
    G.inv = 1.3; kick(0.35); P.hp = Math.max(1, P.hp - dmg); P.hurtT = 0; tone(220, 0.2, "sawtooth", 90);
    floatText(`${name}에 부딪혔어요 에너지 -${dmg}`, "#ff9279");
  }
  function xingState(o) { const t = (G.t + o.ph) % 7; return t < 3.2 ? 0 : t < 4.2 ? 1 : 2; }      // 0 초록 · 1 노랑 · 2 빨강(옆길 차가 지나감)
  function seoulStep(o, z, dt) {
    const dx = Math.abs(o.x - G.px), gy = GL_GROUND;
    if (o.type === "car" || o.type === "ship") {
      if (o.type === "car") {
        const red = o.light ? xingState(o.light) === 2 : true;
        if (red) { o.x += o.vx * dt; if (Math.abs(o.x) > 360) { o.x = -Math.sign(o.vx) * 360; o.wait = true; } } else if (!o.wait && Math.abs(o.x) > 200) o.x = -Math.sign(o.vx) * 360;
        if (z > 0 && z < 420 && Math.abs(o.x - G.px) < 140 && !o.hn && Math.random() < dt * 2) { o.hn = true; tone(330, 0.12, "square", 300, 0, 0.07); }
      } else { o.x += o.vx * dt; if (Math.abs(o.x) > 300) o.vx = -o.vx; }
      if (Math.abs(z) < 55 && Math.abs(o.x - G.px) < o.cw * 0.5 + 25 && G.py < gy + o.ch + 28) glHurt(o.type === "ship" ? 18 : 20, o.type === "ship" ? "배" : { bus: "버스", truck: "트럭", taxi: "택시", car: "자동차" }[o.kind]);
    } else if (o.type === "bldg") {
      if (z > -25 && z < o.len && dx < o.w / 2 + 28 && G.py < gy + o.h + 30) glHurt(22, "빌딩");
    } else if (o.type === "pine") {
      if (Math.abs(z) < 45 && dx < o.w / 2 + 25 && G.py < gy + o.h + 20) glHurt(15, "소나무");
    } else if (o.type === "tower") {
      if (!o.said && z < 900) { o.said = true; banner(`${o.name}!`, "#ffe27a"); tone(660, 0.2, "triangle", 990); P.bonus += 50; }
      if (z > -25 && z < o.len && dx < o.w / 2 + 30 && G.py < gy + o.h + 20) glHurt(22, o.name);
    } else if (o.type === "xing") {
      for (const k of [-1, 1]) if (Math.abs(z) < 40 && Math.abs(k * 205 - G.px) < 38 && G.py < gy + 380) glHurt(15, "신호등");
    } else if (o.type === "bridge") {
      const dk = gy + 250;
      if (!o.tx) o.tx = -500;
      if (o.train) { o.tx += 340 * dt; if (o.tx > 520) o.tx = -520 - Math.random() * 700; if (z > 0 && z < 700 && Math.abs(o.tx - G.px) < 260 && !o.hn) { o.hn = true; tone(260, 0.5, "sawtooth", 250, 0, 0.09); } }
      if (Math.abs(z) < 50) {
        if (Math.abs(G.py - dk) < 34) glHurt(18, "다리");
        else if (o.train && Math.abs(o.tx - G.px) < 130 && G.py > dk && G.py < dk + 130) glHurt(20, "기차");
      }
    }
  }
  function seoulDraw(o, z) {
    const gy = GL_GROUND, t = clock;
    if (o.type === "bldg" || o.type === "tower" || o.type === "pine") {
      const z0 = Math.max(z, -30), z1 = z + (o.len || 60), xl = o.x - o.w / 2, xr = o.x + o.w / 2;
      const tl = glProj(xl, gy + o.h, z0), br = glProj(xr, gy, z0);
      const pal = [["#8fa4b8", "#6f8296"], ["#b9a28a", "#8c7761"], ["#7f8f9c", "#5d6c78"], ["#a8b4bf", "#7e8b96"]][o.tone || 0];
      if (o.type === "pine") {
        const bx = glProj(o.x, gy, z0), top = glProj(o.x, gy + o.h, z0);
        ctx.fillStyle = "#4a3a2a"; ctx.fillRect(bx.x - 5 * bx.s, top.y, 10 * bx.s, bx.y - top.y);
        for (let i = 0; i < 4; i++) { const yy = top.y + (bx.y - top.y) * (0.05 + i * 0.2), ww = (42 + i * 14) * bx.s * (o.w / 60); ctx.fillStyle = i % 2 ? "#2f6b3b" : "#3b7d46"; ctx.beginPath(); ctx.moveTo(bx.x, yy - 32 * bx.s); ctx.lineTo(bx.x + ww, yy + 22 * bx.s); ctx.lineTo(bx.x - ww, yy + 22 * bx.s); ctx.closePath(); ctx.fill(); }
        return;
      }
      if (o.type === "tower") {                                      // 남산(N서울타워) / 롯데월드타워: 가느다란 탑
        const bx = glProj(o.x, gy, z0), tp = glProj(o.x, gy + o.h, z0), w1 = o.w * bx.s;
        const gr = ctx.createLinearGradient(0, tp.y, 0, bx.y); gr.addColorStop(0, o.kind === "lotte" ? "#d9e6f2" : "#e9edf2"); gr.addColorStop(1, o.kind === "lotte" ? "#8fa6bb" : "#b7bec6");
        ctx.fillStyle = gr; ctx.beginPath();
        if (o.kind === "lotte") { ctx.moveTo(bx.x - w1 * 0.55, bx.y); ctx.lineTo(bx.x - w1 * 0.1, tp.y); ctx.lineTo(bx.x + w1 * 0.1, tp.y); ctx.lineTo(bx.x + w1 * 0.55, bx.y); }
        else { ctx.moveTo(bx.x - w1 * 0.35, bx.y); ctx.lineTo(bx.x - w1 * 0.15, tp.y + 90 * bx.s); ctx.lineTo(bx.x + w1 * 0.15, tp.y + 90 * bx.s); ctx.lineTo(bx.x + w1 * 0.35, bx.y); }
        ctx.closePath(); ctx.fill();
        if (o.kind === "namsan") {                                    // 전망대와 안테나, 아래 산 언덕
          ctx.fillStyle = "#cfd6dd"; ctx.beginPath(); ctx.ellipse(bx.x, tp.y + 100 * bx.s, 30 * bx.s, 14 * bx.s, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#e9edf2"; ctx.fillRect(bx.x - 2 * bx.s, tp.y - 40 * bx.s, 4 * bx.s, 140 * bx.s);
          ctx.fillStyle = "#2f6b3b"; ctx.beginPath(); ctx.ellipse(bx.x, bx.y, 150 * bx.s, 110 * bx.s, 0, Math.PI, 0); ctx.fill();
        }
        ctx.strokeStyle = "rgba(60,80,100,0.35)"; ctx.lineWidth = Math.max(1, bx.s * 1.5);
        for (let i = 1; i < 14; i++) { const yy = tp.y + (bx.y - tp.y) * i / 14; ctx.beginPath(); ctx.moveTo(bx.x - w1 * 0.4, yy); ctx.lineTo(bx.x + w1 * 0.4, yy); ctx.stroke(); }
        return;
      }
      const sd = o.x < 0 ? xr : xl, a = glProj(sd, gy + o.h, z0), b = glProj(sd, gy + o.h, z1), c = glProj(sd, gy, z1), d = glProj(sd, gy, z0);
      ctx.fillStyle = pal[1]; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal[0]; ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      const rows = Math.max(2, Math.floor(o.h / 40)), cols = Math.max(2, Math.floor(o.w / 26)), cw = (br.x - tl.x) / cols, rh = (br.y - tl.y) / rows;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const lit = hsh(o.seed + i * 7.3 + j * 3.1) > 0.55;
        ctx.fillStyle = lit ? "rgba(255,226,150,0.85)" : "rgba(40,60,85,0.55)";
        ctx.fillRect(tl.x + j * cw + cw * 0.18, tl.y + i * rh + rh * 0.2, cw * 0.62, rh * 0.55);
      }
      ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.fillRect(tl.x, tl.y, br.x - tl.x, 4 * tl.x * 0 + Math.max(2, 4 * (br.x - tl.x) / 90));
    } else if (o.type === "car") {
      const p = glProj(o.x, gy + o.ch * 0.5, Math.max(z, -30)), w = o.cw * p.s, h = o.ch * p.s, face = Math.sign(o.vx) || 1;
      ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.beginPath(); ctx.ellipse(p.x, p.y + h * 0.55, w * 0.52, h * 0.16, 0, 0, 7); ctx.fill();
      ctx.fillStyle = o.kind === "taxi" ? "#f2c230" : o.col; ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h * 0.8, h * 0.18); ctx.fill();
      ctx.fillStyle = "rgba(170,210,235,0.85)"; const wn = o.kind === "bus" ? 5 : 2;
      for (let i = 0; i < wn; i++) ctx.fillRect(p.x - w / 2 + w * (0.08 + i * (0.84 / wn)), p.y - h * 0.38, w * (0.7 / wn), h * 0.3);
      if (o.kind === "taxi") { ctx.fillStyle = "#fff"; ctx.fillRect(p.x - w * 0.12, p.y - h * 0.62, w * 0.24, h * 0.14); }
      ctx.fillStyle = "#ffeaa0"; ctx.fillRect(p.x + face * w * 0.44 - w * 0.04, p.y + h * 0.05, w * 0.08, h * 0.16);
      ctx.fillStyle = "#e23"; ctx.fillRect(p.x - face * w * 0.44 - w * 0.04, p.y + h * 0.05, w * 0.08, h * 0.16);
    } else if (o.type === "xing") {
      const st = xingState(o), zz = Math.max(z, -30);
      for (let i = 0; i < 12; i++) { const a = glProj(-260 + i * 44, gy, zz), b = glProj(-260 + i * 44 + 26, gy, zz + 36); ctx.fillStyle = "rgba(245,245,245,0.85)"; ctx.fillRect(a.x, b.y, b.x - a.x, a.y - b.y); }
      for (const k of [-1, 1]) {
        const bt = glProj(k * 205, gy, zz), tp = glProj(k * 205, gy + 380, zz), s = bt.s;
        ctx.fillStyle = "#4b5159"; ctx.fillRect(bt.x - 4 * s, tp.y, 8 * s, bt.y - tp.y);
        ctx.fillStyle = "#23272d"; ctx.beginPath(); ctx.roundRect(tp.x - 14 * s, tp.y - 8 * s, 28 * s, 60 * s, 5 * s); ctx.fill();
        for (let q = 0; q < 3; q++) { ctx.fillStyle = q === st ? ["#35e36b", "#ffd23a", "#ff3b30"][q] : "rgba(70,70,70,0.9)"; ctx.beginPath(); ctx.arc(tp.x, tp.y + (8 + q * 19) * s, 7 * s, 0, 7); ctx.fill(); }
      }
    } else if (o.type === "bridge") {
      const zz = Math.max(z, -30), dk = gy + 250, a = glProj(-330, dk + 18, zz), b = glProj(330, dk - 18, zz);
      ctx.fillStyle = "#9aa3ad"; ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.fillStyle = "#6f7882"; ctx.fillRect(a.x, b.y - 4 * a.s, b.x - a.x, 4 * a.s);
      for (let i = -3; i <= 3; i++) { const p0 = glProj(i * 100, dk + 90, zz), p1 = glProj(i * 100, dk + 18, zz); ctx.strokeStyle = "#cfd6dd"; ctx.lineWidth = 2 * a.s; ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); }
      for (const k of [-1, 1]) { const q0 = glProj(k * 230, gy, zz), q1 = glProj(k * 230, dk - 18, zz); ctx.fillStyle = "#7f8892"; ctx.fillRect(q0.x - 14 * q0.s, q1.y, 28 * q0.s, q0.y - q1.y); }
      if (o.train) {                                                  // 다리 위로 달리는 기차
        const tr = glProj(o.tx, dk + 40, zz), w = 330 * tr.s, h = 44 * tr.s;
        ctx.fillStyle = "#e9edf1"; ctx.beginPath(); ctx.roundRect(tr.x - w / 2, tr.y - h / 2, w, h, h * 0.3); ctx.fill();
        ctx.fillStyle = "#2a63c8"; ctx.fillRect(tr.x - w / 2, tr.y + h * 0.05, w, h * 0.16);
        ctx.fillStyle = "rgba(60,90,120,0.8)"; for (let i = 0; i < 9; i++) ctx.fillRect(tr.x - w / 2 + w * (0.05 + i * 0.105), tr.y - h * 0.3, w * 0.07, h * 0.25);
      }
    } else if (o.type === "ship") {
      const p = glProj(o.x, gy + 40, Math.max(z, -30)), w = o.cw * p.s, h = 60 * p.s, bob = Math.sin(t * 2 + o.x) * 2 * p.s;
      ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.beginPath(); ctx.ellipse(p.x, p.y + h * 0.5, w * 0.65, h * 0.16, 0, 0, 7); ctx.fill();
      ctx.fillStyle = o.kind === "cruise" ? "#f2f4f7" : "#b3402e"; ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.y + bob); ctx.lineTo(p.x + w / 2, p.y + bob); ctx.lineTo(p.x + w * 0.4, p.y + h * 0.55 + bob); ctx.lineTo(p.x - w * 0.4, p.y + h * 0.55 + bob); ctx.closePath(); ctx.fill();
      ctx.fillStyle = o.kind === "cruise" ? "#6fa8dc" : "#2c4a73"; ctx.fillRect(p.x - w * 0.28, p.y - h * 0.5 + bob, w * 0.5, h * 0.5);
      if (o.kind === "cargo") { const cc = ["#d44", "#38a", "#e9a22b", "#3a8"]; for (let i = 0; i < 4; i++) { ctx.fillStyle = cc[i]; ctx.fillRect(p.x - w * 0.46 + i * w * 0.13, p.y - h * 0.18 + bob, w * 0.12, h * 0.18); } }
    }
  }
  function seoulGround(hz) {                                          // 지면 위에 도로/한강/관악산 기슭 색을 덧칠
    const TH = 3;
    for (let sy = Math.ceil(hz + 4); sy < H; sy += TH) {
      const sc = (sy - hz) / -GL_GROUND, z = GL_FOCAL / sc - GL_FOCAL, d = G.d + Math.min(z, 6000), u = d / GL_LEN;
      const city = 1 - sstep(0.46, 0.52, u), river = sstep(0.46, 0.52, u) * (1 - sstep(0.7, 0.76, u)), park = sstep(0.7, 0.76, u);
      const A = clamp(0.94 - park * 0.55, 0, 1);
      let col;
      if (city > 0.5) col = "#4a4d55"; else if (river > 0.5) col = ((Math.floor(d / 40) + (sy >> 2)) & 3) === 0 ? "#3a82b3" : "#2f6f9f"; else col = "#4f7f45";
      ctx.globalAlpha = A; ctx.fillStyle = col; ctx.fillRect(0, sy, W, TH);
      if (city > 0.5) {                                               // 인도와 차선
        ctx.fillStyle = "#8c8f96"; for (const k of [-1, 1]) ctx.fillRect(W / 2 + k * 310 * sc - (k < 0 ? 60 * sc : 0), sy, 60 * sc, TH);
        if ((d / 110) % 2 < 1) { ctx.fillStyle = "#f2e394"; for (const lx of [-120, 0, 120]) ctx.fillRect(W / 2 + lx * sc - 3 * sc, sy, 6 * sc, TH); }
      } else if (river > 0.5) {
        ctx.fillStyle = "#6a727c"; for (const k of [-1, 1]) ctx.fillRect(W / 2 + k * 380 * sc - (k < 0 ? 220 * sc : 0), sy, 220 * sc, TH);
        if (((Math.floor(d / 25) * 7 + (sy >> 1)) % 9) === 0) { ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(W * (hsh(Math.floor(d / 25) + sy) ), sy, 20 * sc, TH); }
      }
    }
    ctx.globalAlpha = 1;
  }
  function seoulHorizon(prog) {                                       // 멀리 서울 스카이라인 실루엣
    const a = 1 - sstep(0.4, 0.62, prog); if (a < 0.02) return;
    ctx.save(); ctx.globalAlpha = a * 0.85;
    for (let i = 0; i < 26; i++) {
      const w = 22 + hsh(i * 3.1) * 26, h = 40 + hsh(i * 5.7) * 110, x = i * 22 - 20 + hsh(i) * 10;
      ctx.fillStyle = `rgb(${120 + hsh(i * 2) * 25},${138 + hsh(i * 4) * 22},${160 + hsh(i * 6) * 20})`; ctx.fillRect(x, GL_VPY - h + 18, w, h);
      ctx.fillStyle = "rgba(255,232,170,0.6)"; for (let q = 0; q < h / 14; q++) if (hsh(i * 9 + q) > 0.6) ctx.fillRect(x + 4 + hsh(q) * (w - 10), GL_VPY - h + 22 + q * 14, 3, 4);
    }
    ctx.restore();
  }
  function endGlide() {
    const rise = 35 + G.got * 2;
    const ny = Math.floor(P.y + rise);
    platforms.length = items.length = owls.length = beetles.length = 0;
    parts.length = 0;
    const L = layoutAt(ny), gp = gapsOf(L)[0];
    const x1 = gp[0] + 0.05, x2 = gp[1] - 0.05;
    addBranch({ kind: "normal", bx1: x1, bx2: x2, y: ny, free: [] });
    P.y = ny + 0.05; P.prevY = P.y; P.x = (x1 + x2) / 2; P.vx = 0; P.vy = 0; P.maxY = Math.max(P.maxY, P.y); P.topLand = ny;
    P.inv = 1.5; P.air = true; P.jet = 0; P.twist = 0; P.landT = 0;
    P.bonus += 200 + G.got * 20;
    camY = camTarget = P.y - VIEW_H * 0.38;
    nextY = ny + 1.8; glideNext = ny + 200;
    mode = "playing";
    G = null; landFade = 1.15;
    spawnRows();
    banner(`활강 성공! +${rise}m 올라왔어요`, "#bfe8ff");
    tone(700, 0.15, "triangle", 1000); tone(990, 0.2, "sine", 1320, 0.1);
  }
  function updateGlide(dt) {
    G.t += dt; G.inv = Math.max(0, G.inv - dt);
    if (G.fade > 0) G.fade = Math.max(0, G.fade - dt * 2.2);
    if (G.out > 0) {                                                 // 숲 속으로 내려앉는 장면(약 2.4초)
      G.out += dt * 0.62; G.t += 0; G.chT = (G.chT || 0) + dt;
      G.px += (0 - G.px) * Math.min(1, dt * 2.5); G.py += (-140 - G.py) * Math.min(1, dt * 1.3); G.bank *= 0.92; G.vx *= 0.9;
      if (!G.touched && G.out > (GL_REAL_LAND() ? 1.25 : 1.0)) { G.touched = true; tone(260, 0.18, "triangle", 150); tone(520, 0.12, "sine", 380, 0.05); }   // 가지에 사뿐히 닿음
      if (G.out >= (GL_REAL_LAND() ? 2.6 : 1.5)) endGlide();
      return;
    }
    G.landing = G.d >= GL_LEN - 900;
    const dir = keyDir || touchDir;
    if (G.landing) {                                               // 착지 구간: 낙하산을 펴고 나무 가지 쪽으로 알아서 내려갑니다
      G.px += (0 - G.px) * Math.min(1, dt * 2); G.py += (-300 - G.py) * Math.min(1, dt * 1.6); G.vx *= 0.9;
    } else {
      G.vx += (dir * 400 - G.vx) * Math.min(1, dt * 6);
      G.px = clamp(G.px + G.vx * dt, -200, 200);
      G.vy = (G.vy ?? -190) + ((glideDash ? -120 : glideHold ? 270 : -190) - (G.vy ?? -190)) * Math.min(1, dt * 3);   // 위아래도 관성: 바로 꺾이지 않고 부드럽게 오르내림
      G.py = clamp(G.py + G.vy * dt, G.stage === "seoul" ? -480 : -350, -90);
    }
    G.bank += ((G.vx / 400) - G.bank) * Math.min(1, dt * 7);
    {                                                                  // 매달린 몸의 관성(진자): 움직임 반대쪽으로 늦게 따라오고 출렁임
      const tg = -clamp(G.vx / 400, -1, 1) * 0.9 + Math.sin(clock * 1.7) * 0.06 + gustNow() * Math.sin(clock * 9) * 0.1;
      G.gT = (G.gT || 1.2) - dt; if (G.gT <= 0) { G.gT = 1.2 + Math.random() * 2.4; const im2 = (Math.random() < 0.5 ? -1 : 1) * (2.4 + Math.random() * 3.2), ph2 = Math.random() * 6.28; G.swv = (G.swv || 0) + im2 * Math.cos(ph2); G.sfv = (G.sfv || 0) + im2 * Math.sin(ph2); }     // 불쑥 부는 바람에 몸이 크게 흔들림
      G.swv = (G.swv || 0) + (-30 * ((G.sw || 0) - tg) - 1.8 * (G.swv || 0) - 6 * (G.sf || 0)) * dt; G.sw = clamp((G.sw || 0) + G.swv * dt, -1.4, 1.4);     // 좌우 흔들림
      G.sfv = (G.sfv || 0) + (-30 * (G.sf || 0) - 1.8 * (G.sfv || 0) + 6 * (G.sw || 0)) * dt; G.sf = clamp((G.sf || 0) + G.sfv * dt, -1.2, 1.2);                 // 앞뒤 흔들림(좌우와 위상이 엇갈려 원을 그리며 돎)
      const tv = (glideHold ? 1 : glideDash ? -0.6 : -0.3);              // 위아래 관성: 상승하면 다리가 아래로 처지고 급강하하면 뒤로 젖혀짐
      G.sv = (G.sv || 0) + (-30 * ((G.sv0 || 0) - tv) - 5 * (G.sv || 0)) * dt; G.sv0 = (G.sv0 || 0) + (G.sv || 0) * dt;
    }
    if (G.boost > 0) G.boost -= dt;
    G.sp = (G.sp || 0) + (((glideDash && !G.landing) ? 1 : 0) - (G.sp || 0)) * Math.min(1, dt * 4.5);   // 질주 정도(0~1)
    G.br = (G.br || 0) + (((glideBrake && !G.landing) ? 1 : 0) - (G.br || 0)) * Math.min(1, dt * 4);        // 감속 정도(0~1)
    G.d += (G.landing ? 380 : ((G.boost > 0 ? 1050 : 650) + G.sp * 520) * (1 - G.br * 0.5)) * dt;
    if (G.d >= GL_LEN && !G.out) { G.out = 0.001; tone(400, 0.2, "triangle", 600); }
    let inMist = 0;
    for (const o of G.obj) {
      if (!o.alive) continue;
      const z = o.z - G.d;
      if (o.sk) { seoulStep(o, z, dt); continue; }
      if (o.type === "cloud" && z > -260 && z < 520 && Math.abs(o.x - G.px) < o.w * 0.95 && Math.abs((o.y ?? 0) - G.py) < o.w * 0.45) inMist = Math.max(inMist, clamp(z > 0 ? 1 - z / 520 : 1 + z / 260, 0, 1) * (1 - Math.abs(o.x - G.px) / (o.w * 1.0)) * 1.4);   // 구름 속을 지나는 중
      if (o.type === "bird") { o.t += dt; o.x += o.vx * dt; if (Math.abs(o.x) > 300) o.vx = -o.vx; }
      if (o.type === "ring" && z < -45 && o.alive) { o.alive = false; G.chain = 0; }
      if (z > 45 || z < -45) continue;
      const dx = Math.abs(o.x - G.px), dy = Math.abs((o.y ?? -9999) - G.py);
      if (o.type === "acorn" || o.type === "fruit") {
        if (dx < 60 && dy < 60) {
          o.alive = false; G.got++;
          if (o.type === "acorn") { P.acorns++; floatText("+50 도토리", "#ffe36a"); sfx("acorn", 0.8) || tone(990, 0.08, "sine", 1480); }
          else { P.bonus += 50; heal(18); floatText("열매 · 에너지 회복", "#ffd6a0"); sfx("fruit", 0.8) || tone(820, 0.1, "sine", 1240); }
        }
      } else if (o.type === "ring") {
        if (dx < 85 && dy < 85) {
          o.alive = false; G.got += 2; P.bonus += 30; G.chain++; G.gauge = Math.min(100, G.gauge + 22); heal(4);
          floatText(G.chain > 1 ? `황금 고리 x${G.chain}` : "황금 고리!", "#ffe27a"); tone(660 + G.chain * 60, 0.14, "triangle", 1100);
          if (G.gauge >= 100 && G.boost <= 0) { G.boost = 3; G.gauge = 0; banner("부스트!", "#ffe27a"); kick(0.2); tone(300, 0.5, "sawtooth", 1200); }
        } else if (z < -30 && o.idx !== undefined) G.chain = 0;
      } else if (o.type === "bird" || o.type === "storm" || o.type === "balloon" || o.type === "peak" || o.type === "rune") {
        const hit = o.type === "peak" ? dx < 70 && G.py < GL_GROUND + o.h + 40 : dx < (o.type === "storm" ? 105 : 70) && dy < (o.type === "storm" ? 90 : 65);
        if (hit && G.inv <= 0 && !G.landing) {
          G.inv = 1.3; kick(0.35);
          const dmg = o.type === "storm" ? 20 : o.type === "peak" ? 15 : o.eagle ? 24 : 18;
          P.hp = Math.max(1, P.hp - dmg); P.hurtT = 0;
          tone(220, 0.2, "sawtooth", 90);
          floatText(`${{ bird: o.eagle ? "독수리" : "까마귀", storm: "먹구름 번개", balloon: "열기구", peak: "나무 꼭대기", rune: "룬 바위" }[o.type]}에 부딪혔어요 에너지 -${dmg}`, "#ff9279");
        }
      }
    }
    G.mist = (G.mist || 0) + (inMist - (G.mist || 0)) * Math.min(1, dt * (inMist > (G.mist || 0) ? 5 : 2.2));
    if (G.mist > 0.35 && !G.mistSnd) { G.mistSnd = true; tone(180, 0.5, "sine", 120); } else if (G.mist < 0.1) G.mistSnd = false;
  }
  // 활강 그림: Gemini가 만든 소재 (art/towers/glide)
  const GL = {};
  for (const k of ["sq_straight", "sq_bank", "hang", "balloon", "leaf", "kite", "chute", "crow", "eagle", "storm", "balloon2", "spire", "rune", "ring", "acorn", "apple", "wingleaf", "hang_rear"]) GL[k] = loadImg(`glide/${k}.png`);
  const CLOUD_POOLS = { day: ["cumulus_1", "cumulus_2", "cumulus_3", "cumulus_4", "cumulus_5", "cumulus_6", "altocumulus_1", "altocumulus_2", "stratus_1", "stratus_2", "stratus_3"], dusk: ["sunset_1", "sunset_2", "sunset_3", "stratus_1", "cumulus_5"], storm: ["storm_1", "storm_2", "storm_3"] };
  for (const k of new Set(Object.values(CLOUD_POOLS).flat())) GL["cloud_" + k] = loadImg(`glide/cloud_${k}.png`);
  for (const k of ["start_branch", "sky_spring", "sky_noon", "sky_dusk", "sky_storm", "t_forest", "t_lake", "t_mount", "t_coast", "t_farm", "t_cliff"]) GL[k] = loadImg(`glide/${k}.jpg`);
  for (const k of ["g_forest_spring", "g_farmland", "g_road_river", "g_village", "g_orchard", "land_catch", "entry_hang", "land_approach"]) GL[k] = loadImg(`glide/${k}.jpg`);   // GPT 실사 소재(v5.1): 이어지는 지형·착지 장면·출발 장면
  for (const k of ["cloud_sea", "haze_horizon", "sun_glare", "cloud_shadow", "cloud_layer_1", "cloud_layer_2", "cloud_layer_3", "cloud_layer_4", "cloud_mist_valley", "cloud_cirrus_1", "cloud_cirrus_2", "cloud_cirrus_3",
    "hang_hold", "hang_hold_bank_left", "hang_hold_bank_right", "hang_hold_brake", "hang_hold_dive"]) GL[k] = loadImg(`glide/${k}.webp`);   // v5.2: 3D 활강용 구름층·행글라이더 연속 그림(GPT)
  GL.chute_sway = loadImg("glide/chute_sway.webp");
  for (const k of ["sky_noon_forest", "sky_noon_mountain", "sky_dusk_forest", "sky_noon_city"]) GL[k] = loadImg(`glide/${k}.jpg`);   // GPT 실사 한 장 풍경(하늘·먼 지평선)
  GL.g_city = loadImg("glide/g_city.jpg"); GL.g_wetland = loadImg("glide/g_wetland.jpg"); GL.g_riceterrace = loadImg("glide/g_riceterrace.jpg");
  const HANG_SHEETS = { hold: 12, bank_left: 8, bank_right: 8, brake: 8, dive: 6 };
  const hangReady = () => Object.keys(HANG_SHEETS).every(k => glOK(GL["hang_" + (k === "hold" ? "hold" : "hold_" + k)]));
  const GL_REAL_LAND = () => glOK(GL.land_approach) && glOK(GL.land_catch);
  const GL_TW = 256, GL_TEXEL = 3.2;                       // 땅 무늬 한 칸의 폭(픽셀)과 한 픽셀이 나타내는 거리
  let glGround = null;
  const glOK = im => im && im.complete && im.naturalWidth > 0;
  function glBuildGround() {                               // 지형 사진을 세로로 이어 붙여 긴 땅 무늬를 만듭니다
    const ROUTE = [["g_forest_spring", 2400], ["g_road_river", 2300], ["g_farmland", 2100], ["g_village", 1700], ["g_orchard", 1300], ["g_forest_spring", 5200]];   // 날아가는 순서와 구간 길이: 숲 → 강과 길 → 논밭 → 마을 → 과수원 → 숲(착지)
    if (ROUTE.every(([k]) => glOK(GL[k]))) {                // 이음새 없는 실사 지형: 같은 지형은 이어 붙이고, 지형이 바뀌는 곳은 서서히 섞음
      const T = GL_TW, BL = 180, hs = ROUTE.map(([, len]) => Math.round(len / GL_TEXEL)), total = hs.reduce((a, b) => a + b, 0);
      const c = document.createElement("canvas"); c.width = T * 4; c.height = total; const g = c.getContext("2d");
      const tileRows = (k, y0, h, ctx2) => { for (let y = 0; y < h; y += T) for (let q = 0; q < 4; q++) ctx2.drawImage(GL[k], q * T, y0 + y, T, T); };
      let y = 0;
      ROUTE.forEach(([k], i) => {
        tileRows(k, y, hs[i], g);
        if (i > 0) {                                          // 앞 지형이 다음 지형 속으로 녹아듦
          const tc = document.createElement("canvas"); tc.width = T * 4; tc.height = BL; const t2 = tc.getContext("2d");
          tileRows(ROUTE[i - 1][0], -((hs[i - 1]) % T), BL + T, t2);
          t2.globalCompositeOperation = "destination-in";
          const gr = t2.createLinearGradient(0, 0, 0, BL); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
          t2.fillStyle = gr; t2.fillRect(0, 0, T * 4, BL);
          g.drawImage(tc, 0, y);
        }
        y += hs[i];
      });
      glGround = c; return;
    }
    const order = ["t_forest", "t_lake", "t_forest", "t_farm", "t_coast", "t_mount", "t_cliff", "t_lake"];
    if (!order.every(k => glOK(GL[k]))) return;
    const hs = order.map(k => Math.round(GL_TW * GL[k].naturalHeight / GL[k].naturalWidth));
    const total = hs.reduce((a, b) => a + b, 0), c = document.createElement("canvas");
    c.width = GL_TW * 4; c.height = total;
    const g = c.getContext("2d");
    let y = 0;
    order.forEach((k, i) => {
      for (let q = 0; q < 4; q++) {
        g.save();
        if (q % 2) { g.translate((q + 1) * GL_TW, 0); g.scale(-1, 1); } else g.translate(q * GL_TW, 0);
        if (i % 2) { g.translate(0, y + hs[i]); g.scale(1, -1); g.drawImage(GL[k], 0, 0, GL_TW, hs[i]); }
        else g.drawImage(GL[k], 0, y, GL_TW, hs[i]);
        g.restore();
      }
      y += hs[i];
    });
    glGround = c;
  }
  const glHzCache = new Map();
  function glHorizonRGB(im) {                                             // 하늘 그림 아래쪽 띠의 평균 색(안개 색으로 씀)
    if (!glOK(im)) return [190, 220, 240];
    if (glHzCache.has(im)) return glHzCache.get(im);
    const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d");
    x.drawImage(im, 0, im.naturalHeight * 0.86, im.naturalWidth, im.naturalHeight * 0.1, 0, 0, 1, 1);
    let rgb;
    try { const d = x.getImageData(0, 0, 1, 1).data; rgb = [d[0], d[1], d[2]]; }
    catch { rgb = im === GL.sky_dusk ? [236, 178, 150] : im === GL.sky_storm ? [120, 132, 150] : [196, 220, 238]; }      // 파일로 직접 열어 색을 못 읽을 때의 기본색
    glHzCache.set(im, rgb); return rgb;
  }
  function glDrawGround(skyRGB) {
    if (!glGround) glBuildGround();
    const hz = GL_VPY, TH = glGround.height, TWD = glGround.width;
    if (!glGround) { ctx.fillStyle = "#4f8a4f"; ctx.fillRect(0, hz, W, H - hz); return; }
    for (let sy = Math.ceil(hz + 4); sy < H; sy += 2) {
      const sc = (sy - hz) / -GL_GROUND;
      const z = GL_FOCAL / sc - GL_FOCAL, v = ((G.d + Math.min(z, 6000)) / GL_TEXEL) % TH, srcW = Math.min((W / sc) / GL_TEXEL, TWD - 2);
      let left = (TWD / 2 + G.px * 0.35 / GL_TEXEL) - srcW / 2;
      left = ((left % TWD) + TWD) % TWD;
      const sv = Math.floor(v);
      if (left + srcW <= TWD) ctx.drawImage(glGround, left, sv, srcW, 1, 0, sy, W, 2);
      else {
        const w1 = TWD - left, d1 = W * w1 / srcW;
        ctx.drawImage(glGround, left, sv, w1, 1, 0, sy, d1, 2);
        ctx.drawImage(glGround, 0, sv, srcW - w1, 1, d1, sy, W - d1, 2);
      }
    }
    if (G.stage === "seoul") seoulGround(hz);
    if (G.shadows && glOK(GL.cloud_shadow)) {                              // 구름 그림자가 땅 위를 지나감
      ctx.save();
      for (const sh of G.shadows) {
        const z = sh.z - G.d - (G.t * 30); if (z < 20 || z > 6000) continue;
        const p = glProj(sh.x - G.px * 0.35, GL_GROUND, z), w = sh.w * p.s * 1.6, h = w * 0.32;
        ctx.globalAlpha = 0.32 * clamp((6000 - z) / 2000, 0, 1); ctx.drawImage(GL.cloud_shadow, p.x - w / 2, p.y - h / 2, w, h);
      }
      ctx.restore();
    }
    // 멀리는 대기에 흐려집니다
    const [fr, fg2, fb2] = skyRGB, c = a => `rgba(${fr},${fg2},${fb2},${a})`;
    const fog = ctx.createLinearGradient(0, hz - 6, 0, hz + 330);          // 대기 원근: 멀수록 하늘색에 녹아듦(경계선 없이 한 장의 풍경)
    fog.addColorStop(0, c(1)); fog.addColorStop(0.12, c(0.92)); fog.addColorStop(0.3, c(0.62)); fog.addColorStop(0.55, c(0.28)); fog.addColorStop(0.8, c(0.1)); fog.addColorStop(1, c(0));
    ctx.fillStyle = fog; ctx.fillRect(0, hz - 6, W, 336);
    const up = ctx.createLinearGradient(0, hz - 150, 0, hz + 4);            // 지평선 위쪽도 옅은 안개가 깔려 하늘과 이어짐
    up.addColorStop(0, c(0)); up.addColorStop(0.7, c(0.55)); up.addColorStop(1, c(1));
    ctx.fillStyle = up; ctx.fillRect(0, hz - 150, W, 154);
    if (glOK(GL.cloud_sea)) {                                             // 아주 먼 곳의 구름바다: 지평선에 깔려 천천히 흘러감
      const im = GL.cloud_sea, bw = W * 2.6, bh = bw * im.naturalHeight / im.naturalWidth, off = ((G.d * 0.004 + G.px * 0.12) % bw + bw) % bw;
      ctx.save(); ctx.globalAlpha = 0.5; ctx.drawImage(im, -off, hz - bh * 0.62, bw, bh); ctx.drawImage(im, bw - off, hz - bh * 0.62, bw, bh); ctx.restore();
    }
    if (glOK(GL.haze_horizon)) { ctx.save(); ctx.globalAlpha = 0.75; ctx.drawImage(GL.haze_horizon, -W * 0.3, hz - 70, W * 1.6, 150); ctx.restore(); }   // 지평선 아지랑이
    if (glOK(GL.sun_glare)) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.55; ctx.drawImage(GL.sun_glare, W * 0.68 - 210, hz - 150, 420, 284); ctx.restore(); }   // 해 쪽 눈부심
    else {
      const sun = ctx.createRadialGradient(W * 0.68, hz - 8, 4, W * 0.68, hz - 8, 260);   // 지평선 근처 햇빛 번짐
      sun.addColorStop(0, "rgba(255,244,205,0.45)"); sun.addColorStop(1, "rgba(255,244,205,0)");
      ctx.fillStyle = sun; ctx.fillRect(0, hz - 200, W, 400);
    }
  }
  function glWreath(cx, cy, R, seed) {                      // 넝쿨 고리: 꼬인 덩굴에 잎과 도토리가 달린 고리
    const leaves = [SPR.season.leaf_oak, SPR.season.leaf_maple_green, SPR.season.leaf_round].filter(im => im && im.naturalWidth);
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 1.3);
    g.addColorStop(0, "rgba(190,255,200,0)"); g.addColorStop(0.7, "rgba(190,255,200,0.3)"); g.addColorStop(1, "rgba(190,255,200,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.3, 0, 7); ctx.fill();
    const lw0 = Math.max(2, R * 0.13), N = 60;
    for (let strand = 0; strand < 2; strand++) {            // 서로 꼬인 두 줄기
      ctx.strokeStyle = strand ? "#7a5a34" : "#4f3a20"; ctx.lineWidth = lw0 * (strand ? 0.8 : 1);
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = i / N * 6.283, r = R * (0.84 + 0.09 * Math.sin(a * 7 + strand * 3.14 + seed));
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); ctx.stroke();
    }
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + seed, lx = cx + Math.cos(a) * R * 0.88, ly = cy + Math.sin(a) * R * 0.88, lw = R * 0.42;
      const im = leaves[i % leaves.length];
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(a + (i % 2 ? 0.9 : -0.9) + Math.sin(clock * 2 + i) * 0.08);
      if (im) ctx.drawImage(im, -lw / 2, -lw / 2, lw, lw * im.naturalHeight / im.naturalWidth); else { ctx.fillStyle = "#5fbf6a"; ctx.beginPath(); ctx.ellipse(0, 0, lw * 0.4, lw * 0.2, 0, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    for (let i = 0; i < 3; i++) { const a = seed + 0.6 + i * 2.09; glImg(GL.acorn, cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88 + R * 0.12, R * 0.36); }
    ctx.restore();
  }
  function glImg(im, cx, cy, w, flip) {                     // 가운데 기준, 폭 w로 그립니다
    if (!glOK(im)) return false;
    const h = w * im.naturalHeight / im.naturalWidth;
    ctx.save(); ctx.translate(cx, cy); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
    return true;
  }
  /* ---- v5.2: 3D 활강 (glide3d.js). 산과 계곡이 솟은 지형, 발아래 구름층, 먼 곳은 공기에 흐려짐 ---- */
  const glReady3D = () => ["g_forest_spring", "g_farmland", "g_road_river", "g_village", "g_orchard"].every(k => Glide3D.has(k));
  function glStart3D() {
    const city = G.stage === "seoul" && Glide3D.has("g_city");
    const route = city
      ? [["g_forest_spring", 1500], ["g_city", 3400], ["g_road_river", 1900], ["g_city", 2600], ["g_forest_spring", 7600]]          // 서울: 도심 → 한강 → 도심 → 관악산 숲
      : [["g_forest_spring", 3900], ["g_road_river", 2300], [Glide3D.has("g_riceterrace") ? "g_riceterrace" : "g_farmland", 2000], ["g_village", 1700], [Glide3D.has("g_wetland") ? "g_wetland" : "g_orchard", 1300], ["g_forest_spring", 5800]];
    const sky = glOK(GL.sky_spring) ? GL.sky_spring : null;
    const ok3 = Glide3D.start({ W, H, scale: DPR, route, routeKey: city ? "city" : "nature", city, fog: glHorizonRGB(sky || GL.sky_spring),
      cloudLow: ["cloud_layer_1", "cloud_layer_2", "cloud_layer_3", "cloud_layer_4", "cloud_mist_valley"], cloudHigh: ["cloud_cirrus_1", "cloud_cirrus_2", "cloud_cirrus_3"] });
    if (!ok3) G.use3d = false;
  }
  // 활강이 시작될 때 3D 지형을 처음 만들면 잠깐 멈출 수 있어, 페이지가 한가할 때 미리 만들어 둠(숲 경로)
  (function prewarm3D(tries) {
    if (!window.Glide3D) return;
    if (!glReady3D()) { if (tries < 40) setTimeout(() => prewarm3D(tries + 1), 500); return; }
    const run = () => { try { const saveG = G; G = { stage: "sky", use3d: true }; glStart3D(); Glide3D.render({ d: 0, px: 0, py: -240, bank: 0, pitch: 0, t: 0, dusk: 0, mist: 0 }); G = saveG; } catch { } };
    (window.requestIdleCallback || (f => setTimeout(f, 1200)))(run, { timeout: 4000 });
  })(0);
  function drawGlide3D(dusk) {
    const pool = CLOUD_POOLS[dusk > 0.5 ? "dusk" : "day"];
    const prog = clamp(G.d / GL_LEN, 0, 1);
    ctx.fillStyle = "#8fc6ee"; ctx.fillRect(0, 0, W, H);
    // 하늘(뒤): GPT 실사 풍경 사진. 사진의 지평선을 3D 지형의 지평선에 맞춰 붙이고, 진행에 따라 낮 숲 → 산 → 해질녘으로 서서히 바뀜
    const skies = G.stage === "seoul" ? [[GL.sky_noon_city, 0.607, 1]] : [[GL.sky_noon_forest, 0.5, 1 - sstep(0.3, 0.5, prog)], [GL.sky_noon_mountain, 0.565, sstep(0.3, 0.5, prog) * (1 - dusk)], [GL.sky_dusk_forest, 0.457, dusk]];
    const hzY = Glide3D.project(G.px, -1300, G.d + 14000, W, H).y;
    let drewSky = false;
    for (const [im, hf, a] of skies) {
      if (!glOK(im) || a <= 0.01) continue;
      const iw = W * 1.25, ih = iw * im.naturalHeight / im.naturalWidth, x = (W - iw) / 2 - G.bank * 50;
      ctx.globalAlpha = a; ctx.drawImage(im, x, hzY - ih * hf, iw, ih); drewSky = true;
    }
    ctx.globalAlpha = 1;
    if (!drewSky && glOK(GL.sky_spring)) { const sk = GL.sky_spring, sw = H * 0.75 * sk.naturalWidth / sk.naturalHeight; ctx.drawImage(sk, (W - sw) / 2, -40, sw, H * 0.75); }
    const cv = Glide3D.render({ d: G.d, px: G.px, py: G.py, bank: G.bank, pitch: G.pitch || 0, t: G.t, dusk, mist: Math.min(1, G.mist || 0) });
    if (cv) ctx.drawImage(cv, 0, 0, W, H);
    const list = G.obj.filter(o => o.alive && !o.sk && o.z - G.d < 6000 && o.z - G.d > -80).sort((a, b) => b.z - a.z);   // 하늘의 물체: 3D 위치를 화면에 맞춰 2D로 겹쳐 그림(먼 것부터)
    for (const o of list) {
      const z = o.z - G.d, pr = Glide3D.project(o.x, o.type === "bird" ? o.y + Math.sin(o.t * 2.1) * 14 : (o.y ?? -200), o.z, W, H), sc = pr.s;
      if (pr.y < -200 || pr.y > H + 200) continue;
      ctx.save(); ctx.globalAlpha = clamp(1.25 - z / 4200, 0.12, 1) * (z < 0 ? clamp(1 + z / 80, 0, 1) : 1);
      if (o.type === "cloud") {
        const img = GL["cloud_" + pool[Math.floor(Math.abs((o.x * 7.13 + o.w) % 1) * 997) % pool.length]];
        ctx.globalAlpha *= z > 0 ? 0.1 + 0.9 * Math.pow(clamp((z - 120) / 900, 0, 1), 0.8) : 0.1;
        glImg(img, pr.x, pr.y, o.w * 3.2 * sc, (o.x * 7.13 + o.w) % 1 > 0.5);
      }
      else if (o.type === "acorn") glImg(GL.acorn, pr.x, pr.y, 56 * sc);
      else if (o.type === "fruit") glImg(GL.apple, pr.x, pr.y, 54 * sc);
      else if (o.type === "ring") glWreath(pr.x, pr.y, 78 * sc, o.idx || 0);
      else if (o.type === "storm") glImg(GL.storm, pr.x, pr.y, 300 * sc);
      else if (o.type === "balloon") glImg(GL.balloon2, pr.x, pr.y, 140 * sc);
      else if (o.type === "bird") {
        const bw = (o.eagle ? 150 : 84) * sc, fl = Math.sin(o.t * (o.eagle ? 5 : 11));
        const im = !o.eagle && SPR.fly.crow[0].naturalWidth ? SPR.fly.crow[Math.floor(o.t * 11) % 6] : GL.eagle;
        if (im && im.naturalWidth) { ctx.translate(pr.x, pr.y); ctx.rotate(clamp(o.vx * 0.002, -0.2, 0.2) + fl * 0.03); if (o.vx < 0) ctx.scale(-1, 1); const hh = bw * im.naturalHeight / im.naturalWidth; ctx.drawImage(im, -bw / 2, -hh / 2, bw, hh); }
      }
      ctx.restore();
    }
    if (glOK(GL.sun_glare)) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35; ctx.drawImage(GL.sun_glare, W * 0.62 - 230, H * 0.12, 460, 310); ctx.restore(); }   // 해 쪽 눈부심
    if (dusk > 0.02) { ctx.fillStyle = `rgba(255,150,70,${dusk * 0.14})`; ctx.fillRect(0, 0, W, H); }
    drawGlidePlayer3D();
  }
  // 행글라이더를 잡고 나는 다람쥐: GPT 연속 그림을 한 장씩 넘김(종이처럼 휘지 않음)
  function drawGlidePlayer3D() {
    const pr = Glide3D.project(G.px, G.py, G.d, W, H), chute = G.landing;
    const st = glideBrake ? "brake" : glideDash ? "dive" : G.bank < -0.3 ? "bank_left" : G.bank > 0.3 ? "bank_right" : "hold";
    const key = st === "hold" ? "hang_hold" : "hang_hold_" + st, im = GL[key], n = HANG_SHEETS[st];
    if (G.st3 !== st) { G.st3 = st; G.st3t = 0; } G.st3t = (G.st3t || 0) + 1 / 60;
    ctx.save();
    if (G.inv > 0 && Math.floor(clock * 14) % 2) ctx.globalAlpha = 0.5;
    const size = 330 * clamp(pr.s, 0.6, 1.4) * (chute ? 0.9 : 1);
    ctx.translate(pr.x, pr.y); ctx.rotate(G.bank * 0.12 + Math.sin(clock * 1.7) * 0.015);
    if (chute) {                                                   // 착지 구간: 낙하산을 펴고 숲으로 내려감 (GPT 낙하산 연속 그림)
      if (glOK(GL.chute_sway)) { const cs = GL.chute_sway, fw = cs.naturalWidth / 8, fr = Math.floor(clock * 8) % 8, open = clamp((G.chT = (G.chT || 0) + 1 / 60) / 0.35, 0.25, 1);
        ctx.scale(open, 1 / Math.max(0.6, open)); ctx.drawImage(cs, fr * fw, 0, fw, cs.naturalHeight, -size / 2, -size * 0.55, size, size); ctx.restore(); return; }
      ctx.restore(); drawGlidePlayer(); return;
    }
    if (glOK(im)) {
      const fw = im.naturalWidth / n, fr = Math.floor(G.st3t * (st === "hold" ? 10 : 12)) % n;
      ctx.drawImage(im, fr * fw, 0, fw, im.naturalHeight, -size / 2, -size * 0.45, size, size);
    }
    ctx.restore();
  }
  // 털 달린 팔: 어깨→팔꿈치→손으로 굽고, 굵기가 점점 가늘어지며, 털 결이 팔을 따라 남(선 하나로 그리지 않음)
  function drawFurArm(x0, y0, x1, y1, x2, y2, monkey) {
    const dark = monkey ? "#3f2a1a" : "#4f4234", base = monkey ? "#6e4a2c" : "#7d6a52", lite = monkey ? "rgba(170,125,80,0.45)" : "rgba(196,178,142,0.42)";
    const pt = t => { const u = 1 - t; return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2]; };
    const N = 26, pts = Array.from({ length: N + 1 }, (_, i) => pt(i / N));
    const rad = t => (0.1 - 0.045 * t + 0.018 * Math.sin(t * Math.PI)) * PPU;                  // 위팔은 굵고 아래팔은 가늘게(팔꿈치에서 살짝 불룩)
    for (const [col, k, off] of [[dark, 1.05, 0.02], [base, 0.9, 0], [lite, 0.32, -0.03]]) {     // 그늘·몸통색·윗면 빛(좁고 옅게)
      ctx.fillStyle = col;
      for (let i = 0; i <= N; i++) { const t = i / N, [x, y] = pts[i]; ctx.beginPath(); ctx.ellipse(x, y + off * PPU, rad(t) * k, rad(t) * k * 0.9, 0, 0, 7); ctx.fill(); }
    }
    ctx.lineWidth = 1.1;                                                                        // 덥수룩한 털: 팔 양옆으로 늘어진 털 가닥(무게 때문에 아래로 처짐)
    for (let i = 1; i < N; i++) {
      const [x, y] = pts[i], [xn, yn] = pts[i + 1], a = Math.atan2(yn - y, xn - x), r = rad(i / N);
      for (let q = 0; q < 4; q++) for (const sd of [-1, 1]) {
        const h = hsh(i * 13 + q * 7 + (sd > 0 ? 3 : 0)), bx = x + Math.cos(a + sd * 1.57) * r * (0.55 + h * 0.4), by = y + Math.sin(a + sd * 1.57) * r * (0.55 + h * 0.4);
        const da = a + sd * (0.9 + h * 0.5), L = r * (0.5 + h * 0.8), ex = bx + Math.cos(da) * L, ey = by + Math.sin(da) * L + L * 0.45;
        ctx.globalAlpha = 0.35 + h * 0.4; ctx.strokeStyle = q % 2 ? dark : (monkey ? "#8a6238" : "#a08a68");
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo((bx + ex) / 2 + Math.cos(a) * L * 0.3, (by + ey) / 2, ex, ey); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = base; ctx.beginPath(); ctx.ellipse(x2, y2, 0.075 * PPU, 0.06 * PPU, Math.atan2(y2 - y1, x2 - x1), 0, 7); ctx.fill();   // 손
  }
  function drawGlide(dt) {
    const s = G.season, prog = clamp(G.d / GL_LEN, 0, 1);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const uo = clamp(G.out / 1.5, 0, 1), Z = 1 + uo * uo * 1.25; G.zoom = Z;       // 내려앉을 때 숲 속으로 빨려 들어가는 확대
    ctx.save(); ctx.translate(W / 2, H * 0.6); ctx.scale(Z, Z); ctx.translate(-W / 2, -H * 0.6);
    // 하늘: 낮 → 노을로 바뀜
    const skyA = glOK(GL.sky_spring) ? (prog < 0.4 ? GL.sky_spring : GL.sky_noon) : null, skyB = GL.sky_dusk;
    const dusk = G.stage === "seoul" ? 0 : sstep(0.5, 0.88, prog);
    if (G.use3d) drawGlide3D(dusk);
    else {
    ctx.fillStyle = "#8fc6ee"; ctx.fillRect(0, 0, W, H);
    const skyH = 620, skyY = GL_VPY + 24 - skyH;
    if (skyA) {
      ctx.drawImage(skyA, 0, skyY, W, skyH);
      if (dusk > 0.01 && glOK(skyB)) { ctx.globalAlpha = dusk; ctx.drawImage(skyB, 0, skyY, W, skyH); ctx.globalAlpha = 1; }
    }
    { const a1 = glHorizonRGB(skyA || GL.sky_spring), a2 = glHorizonRGB(skyB); glDrawGround(a1.map((v, i) => Math.round(v + (a2[i] - v) * dusk))); }
    if (G.stage === "seoul") seoulHorizon(prog);
    if (!glOK(GL.g_forest_spring) && prog > (G.stage === "seoul" ? 0.7 : 0.5)) {                            // (실사 지형이 없을 때만) 도착이 가까워지면 지평선에 숲이 나타나 점점 커집니다
      const fb = SPR.bg[s === "autumn" ? "autumn" : s === "winter" ? "winter" : s === "summer" ? "summer" : "spring"];
      if (fb && fb.naturalWidth) {
        const k = sstep(G.stage === "seoul" ? 0.7 : 0.5, 0.98, prog), sc2 = 0.85 + k * 1.5, bw = W * sc2, bh = bw * fb.naturalHeight / fb.naturalWidth, by = GL_VPY + 40 + k * 150;
        if (!glOK.fb) { glOK.fb = document.createElement("canvas"); glOK.fb.width = 540; glOK.fb.height = 420; }
        const oc = glOK.fb, o2 = oc.getContext("2d"), top = by - bh * 0.62, hgt = 420;
        o2.globalCompositeOperation = "source-over"; o2.clearRect(0, 0, 540, hgt);
        o2.drawImage(fb, W / 2 - bw / 2, -(bh * 0.1), bw, bh);                       // 숲 그림의 중간 부분만 사용
        o2.globalCompositeOperation = "destination-in";
        const mk = o2.createLinearGradient(0, 0, 0, hgt); mk.addColorStop(0, "rgba(0,0,0,0)"); mk.addColorStop(0.28, "rgba(0,0,0,0.9)"); mk.addColorStop(1, "rgba(0,0,0,1)");   // 위쪽은 하늘로 번져 사라짐
        o2.fillStyle = mk; o2.fillRect(0, 0, 540, hgt);
        ctx.save(); ctx.globalAlpha = G.stage === "seoul" ? sstep(0.7, 0.8, prog) : sstep(0.5, 0.72, prog); ctx.drawImage(oc, 0, GL_VPY - 210 + k * 60, 540, hgt * (0.9 + k * 0.3)); ctx.restore();
      }
    }
    const list = [];
    for (const o of G.obj) if (o.alive) list.push(o);
    if (!GL_REAL_LAND()) list.push({ type: "landtree", x: 0, z: GL_LEN + 250 });   // 실사 착지 장면이 있으면 코드로 그린 통나무는 쓰지 않음
    list.push({ type: "player", z: G.d });
    list.sort((a, b) => b.z - a.z);
    const pal = s === "autumn" ? ["#d6702c", "#c24a22", "#e6a23a"] : s === "winter" ? ["#d7e4ee", "#bccdd9"] : ["#3f8f4a", "#2f7a3c", "#58a85a"];
    for (const o of list) {
      const z = o.z - G.d;
      if (z > 4200 || z < -60) continue;
      const fogA = clamp(1.2 - z / 3600, 0.15, 1);
      if (o.type === "player") { drawGlidePlayer(); continue; }
      ctx.save(); ctx.globalAlpha = fogA * (z < 0 ? clamp(1 + z / 60, 0, 1) : 1);
      if (o.sk) { seoulDraw(o, z); ctx.restore(); continue; }
      if (o.type === "landtree") {
        const p0 = glProj(0, GL_GROUND, Math.max(z, 0)), sc = p0.s, bark = SPR.trunks.spring && SPR.trunks.spring.naturalWidth ? SPR.trunks.spring : SPR.trunk;
        const tw = 180 * sc, th = 900 * sc;
        ctx.fillStyle = "#5d4a36"; ctx.fillRect(p0.x - tw / 2, p0.y - th, tw, th);
        if (bark && bark.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.rect(p0.x - tw / 2, p0.y - th, tw, th); ctx.clip(); const bh = tw * bark.naturalHeight / bark.naturalWidth; for (let yy = p0.y - th; yy < p0.y; yy += bh) ctx.drawImage(bark, p0.x - tw / 2, yy, tw, bh + 1); ctx.restore(); }
        ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(p0.x + tw * 0.2, p0.y - th, tw * 0.3, th);
        ctx.save(); ctx.translate(p0.x - 420 * sc, p0.y - 262 * sc);
        ctx.fillStyle = "#6b4a2a"; ctx.fillRect(0, 0, 420 * sc, 26 * sc); ctx.fillStyle = "#8a6238"; ctx.fillRect(0, 0, 420 * sc, 7 * sc); ctx.restore();
        const leaves = s === "autumn" ? ["maple_red", "maple_orange", "ginkgo"] : ["leaf_oak", "leaf_maple_green", "leaf_round"];
        for (let q = 0; q < 34; q++) {
          const im = SPR.season[leaves[q % leaves.length]]; if (!im || !im.naturalWidth) continue;
          const a = hsh(q * 3 + 1) * 6.28, rr = hsh(q * 7 + 2), lx = p0.x + Math.cos(a) * rr * 330 * sc, ly = p0.y - (1010 + Math.sin(a) * rr * 190) * sc, lw = (110 + hsh(q + 5) * 60) * sc;
          ctx.save(); ctx.translate(lx, ly); ctx.rotate(hsh(q * 5) * 6.28); ctx.drawImage(im, -lw / 2, -lw / 2, lw, lw * im.naturalHeight / im.naturalWidth); ctx.restore();
        }
      } else if (o.type === "cloud") {                                          // 부드럽게 뭉게뭉게: 여러 겹 둥근 덩이 + 아래쪽 그늘 + 윗면 햇빛
        const p0 = glProj(o.x, o.y, z), w = o.w * p0.s, sd = (o.x * 7.13 + o.w) % 1;
        {                                                                          // GPT가 그린 실사 구름 (상황에 맞게: 낮·노을)
          const pool = CLOUD_POOLS[dusk > 0.5 ? "dusk" : "day"], img = GL["cloud_" + pool[Math.floor(Math.abs(sd) * 997) % pool.length]];
          if (glOK(img)) {
            ctx.save(); ctx.globalAlpha *= (z > 0 ? 0.1 + 0.9 * Math.pow(clamp((z - 120) / 900, 0, 1), 0.8) : 0.1 * clamp(1 + z / 60, 0, 1));
            glImg(img, p0.x, p0.y, w * 2.3, sd > 0.5); ctx.restore(); ctx.restore(); continue;
          }
        }
        const puffs = [[0, 0, 0.5], [-0.42, 0.07, 0.38], [0.44, 0.06, 0.4], [-0.15, -0.2, 0.36], [0.2, -0.18, 0.34], [0.7, 0.1, 0.26], [-0.72, 0.1, 0.24], [0.05, 0.1, 0.46]];
        ctx.save(); ctx.translate(p0.x, p0.y); ctx.globalAlpha *= (z > 0 ? 0.1 + 0.9 * Math.pow(clamp((z - 120) / 900, 0, 1), 0.8) : 0.1 * clamp(1 + z / 60, 0, 1));   // 멀리서는 진한 구름, 다가올수록 옅은 안개가 됨
        for (let pass = 0; pass < 2; pass++) for (let q = 0; q < puffs.length; q++) {
          const [px, py, pr] = puffs[q], r = pr * w * (0.9 + 0.2 * Math.sin(q * 3.1 + sd * 6)), cx2 = px * w, cy2 = py * w * 0.6 + (pass ? -r * 0.08 : r * 0.12);
          const g = ctx.createRadialGradient(cx2 - r * 0.2, cy2 - r * 0.35, r * 0.1, cx2, cy2, r);
          if (pass === 0) { g.addColorStop(0, "rgba(206,216,232,0.55)"); g.addColorStop(1, "rgba(190,204,224,0)"); }      // 그늘진 아랫면
          else { g.addColorStop(0, "rgba(255,255,255,0.85)"); g.addColorStop(0.6, "rgba(250,252,255,0.45)"); g.addColorStop(1, "rgba(245,250,255,0)"); }   // 햇빛 받은 윗면
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx2, cy2, r, r * 0.78, 0, 0, 7); ctx.fill();
        }
        ctx.restore();
      } else {
        const p0 = o.type === "peak" ? glProj(o.x, GL_GROUND + o.h * 0.5, z) : glProj(o.x, o.y, z), sc = p0.s;
        if (o.type === "acorn") glImg(GL.acorn, p0.x, p0.y, 56 * sc);
        else if (o.type === "fruit") glImg(GL.apple, p0.x, p0.y, 54 * sc);
        else if (o.type === "ring") glWreath(p0.x, p0.y, 78 * sc, o.idx || 0);
        else if (o.type === "bird") {
          const bob = Math.sin(o.t * 2.1) * 14 * sc, fl = Math.sin(o.t * (o.eagle ? 5 : 11)), bw = (o.eagle ? 150 : 84) * sc;
          if (!o.eagle && SPR.fly.crow[0].naturalWidth) {            // 까마귀: 날갯짓 프레임, 몸이 날개짓 따라 오르내림
            const fr = SPR.fly.crow[Math.floor(o.t * 11) % 6], hh = bw * fr.naturalHeight / fr.naturalWidth;
            ctx.save(); ctx.translate(p0.x, p0.y + bob + fl * 3 * sc); ctx.rotate(clamp(o.vx * 0.002, -0.15, 0.15) + fl * 0.03); if (o.vx < 0) ctx.scale(-1, 1);
            ctx.drawImage(fr, -bw / 2, -hh / 2, bw, hh); ctx.restore();
          } else {                                                    // 독수리: 큰 날개를 천천히 펄럭이며 활공
            const im = GL.eagle; if (glOK(im)) { ctx.save(); ctx.translate(p0.x, p0.y + bob); ctx.rotate(clamp(o.vx * 0.002, -0.2, 0.2)); if (o.vx < 0) ctx.scale(-1, 1); const hh = bw * im.naturalHeight / im.naturalWidth; ctx.transform(1, 0, fl * 0.06, 1 + fl * 0.05, 0, 0); ctx.drawImage(im, -bw / 2, -hh / 2, bw, hh); ctx.restore(); }
          }
        }
        else if (o.type === "storm") glImg(GL.storm, p0.x, p0.y, 260 * sc);
        else if (o.type === "balloon") glImg(GL.balloon2, p0.x, p0.y, 130 * sc);
        else if (o.type === "rune") glImg(GL.rune, p0.x, p0.y + Math.sin(clock * 2 + o.x) * 6 * sc, 130 * sc);
        else if (o.type === "peak") glImg(GL.spire, p0.x, glProj(o.x, GL_GROUND, z).y - o.h * 0.5 * sc, (80 + o.h * 0.5) * sc);
      }
      ctx.restore();
    }
    }
    ctx.restore();
    if (uo > 0 && !GL_REAL_LAND()) {                                         // 숲 속: 큰 잎이 화면 가장자리를 스치고 가장자리가 어두워짐
      const lv = ["leaf_oak", "leaf_maple_green", "leaf_round"], ln = s === "autumn" ? ["maple_red", "maple_orange", "ginkgo"] : lv;
      ctx.save();
      const vg = ctx.createRadialGradient(W / 2, H * 0.6, H * 0.25, W / 2, H * 0.6, H * 0.8); vg.addColorStop(0, "rgba(10,40,10,0)"); vg.addColorStop(1, `rgba(10,40,12,${uo * 0.55})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      for (let q = 0; q < 26; q++) {
        const im = SPR.season[ln[q % ln.length]]; if (!im || !im.naturalWidth) continue;
        const side = q % 2 ? 1 : -1, k2 = clamp(uo * 1.25 - hsh(q) * 0.5, 0, 1), a = hsh(q * 3 + 1) * 1.6 - 0.8;
        const lx = W / 2 + side * (120 + k2 * (W * 0.62) * (0.5 + hsh(q + 9))), ly = H * 0.55 + a * H * 0.5 * (0.4 + k2) - k2 * 40, lw = (90 + hsh(q + 5) * 110) * (0.4 + k2 * 1.6);
        ctx.globalAlpha = k2 * 0.95; ctx.translate(lx, ly); ctx.rotate(hsh(q * 5) * 6.28 + clock * 0.4 * side); ctx.drawImage(im, -lw / 2, -lw / 2, lw, lw * im.naturalHeight / im.naturalWidth); ctx.rotate(-(hsh(q * 5) * 6.28 + clock * 0.4 * side)); ctx.translate(-lx, -ly);
      }
      ctx.restore();
    }
    if (G.sp > 0.02) {                                                       // 속도감: 사방에서 쏟아지는 속도 줄, 가장자리 어두워짐
      const sp = G.sp, cx0 = W / 2, cy0 = H * 0.5;
      ctx.save(); ctx.lineCap = "round";
      for (let i = 0; i < 46; i++) {
        const a = hsh(i * 2.3) * 6.283, ph = (clock * (2.4 + hsh(i) * 1.4) + hsh(i + 50)) % 1, r0 = 120 + ph * ph * 620, r1 = r0 + 40 + sp * 160 * ph;
        ctx.globalAlpha = sp * (0.12 + 0.5 * ph) * (1 - ph * 0.3); ctx.strokeStyle = i % 3 ? "#fff" : "#cfeaff"; ctx.lineWidth = 1 + ph * 3;
        ctx.beginPath(); ctx.moveTo(cx0 + Math.cos(a) * r0, cy0 + Math.sin(a) * r0 * 1.15); ctx.lineTo(cx0 + Math.cos(a) * r1, cy0 + Math.sin(a) * r1 * 1.15); ctx.stroke();
      }
      const vg2 = ctx.createRadialGradient(cx0, cy0, H * 0.3, cx0, cy0, H * 0.75); vg2.addColorStop(0, "rgba(0,0,0,0)"); vg2.addColorStop(1, `rgba(10,20,40,${sp * 0.4})`);
      ctx.globalAlpha = 1; ctx.fillStyle = vg2; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (G.br > 0.02) {                                                       // 감속: 아래에서 위로 부드럽게 흐르는 공기 줄과 가장자리 밝아짐
      ctx.save(); ctx.lineCap = "round";
      for (let i = 0; i < 18; i++) { const x = hsh(i * 1.7) * W, ph = (clock * 0.9 + hsh(i + 9)) % 1, y = H * 0.95 - ph * H * 0.7; ctx.globalAlpha = G.br * 0.4 * Math.sin(ph * 3.14); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(clock + i) * 6, y - 40); ctx.stroke(); }
      ctx.restore();
    }
    if (G.mist > 0.02) {                                                     // 구름 속 통과: 하얀 안개가 화면을 덮고 물방울이 맺힘, 지나가면 걷힘
      const m = Math.min(1, G.mist);
      ctx.save();
      const mg = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.1, W / 2, H * 0.5, H * 0.75); mg.addColorStop(0, `rgba(240,246,252,${m * 0.55})`); mg.addColorStop(1, `rgba(228,238,248,${m * 0.9})`);
      ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) {                                           // 흐르는 안개 띠
        const y = ((hsh(i * 3.3) * H + clock * (30 + i * 9)) % (H + 200)) - 100, x = ((hsh(i + 20) * W + clock * (18 + i * 5) * (i % 2 ? 1 : -1)) % (W + 300) + W + 300) % (W + 300) - 150;
        const wg = ctx.createRadialGradient(x, y, 4, x, y, 150); wg.addColorStop(0, `rgba(255,255,255,${m * 0.35})`); wg.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = wg; ctx.fillRect(x - 150, y - 150, 300, 300);
      }
      ctx.globalAlpha = Math.min(1, m * 1.3);
      for (let i = 0; i < 16; i++) { const x = hsh(i * 5.1) * W, y = (hsh(i * 2.7) * H + clock * (14 + hsh(i) * 30)) % H, r = 2 + hsh(i + 7) * 4; ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.strokeStyle = "rgba(150,175,200,0.45)"; ctx.lineWidth = 1; ctx.stroke(); }   // 화면에 맺힌 물방울
      ctx.restore();
    }
    // 바람 줄기 (3D에서는 구름·지형이 실제로 지나가므로 생략)
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2;
    if (!G.use3d) for (let i = 0; i < 12; i++) { const a = i * 0.7 + 0.3, zz = ((i * 313 - G.d * 1.2) % 900 + 900) % 900, rr = 120 + zz * 0.5; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * rr, GL_VPY + 260 + Math.sin(a) * rr * 0.9); ctx.lineTo(W / 2 + Math.cos(a) * (rr + 50), GL_VPY + 260 + Math.sin(a) * (rr + 50) * 0.9); ctx.stroke(); }
    if (dusk > 0.02 && !G.use3d) { ctx.fillStyle = `rgba(255,150,70,${dusk * 0.12})`; ctx.fillRect(0, 0, W, H); }
    if (G.boost > 0) { ctx.strokeStyle = "rgba(255,240,170,0.5)"; ctx.lineWidth = 3; for (let i = 0; i < 18; i++) { const a = i * 0.35 + clock, r0 = 160 + ((clock * 900 + i * 97) % 380), r1 = r0 + 90; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r0, H * 0.55 + Math.sin(a) * r0 * 1.1); ctx.lineTo(W / 2 + Math.cos(a) * r1, H * 0.55 + Math.sin(a) * r1 * 1.1); ctx.stroke(); } }
    if (!(G.out > 0)) {
    ctx.fillStyle = "rgba(10,18,30,0.55)"; ctx.fillRect(W - 40, H * 0.3, 22, 230);
    ctx.fillStyle = G.boost > 0 ? "#fff3a0" : "#ffcf3a"; const gh = (G.boost > 0 ? G.boost / 3 : G.gauge / 100) * 226; ctx.fillRect(W - 38, H * 0.3 + 228 - gh, 18, gh);
    ctx.fillStyle = "#fff"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.fillText("BOOST", W - 29, H * 0.3 + 248); ctx.textAlign = "left";
    }
    drawHpBar();
    ctx.fillStyle = "rgba(10,18,30,0.55)"; ctx.fillRect(W - 170, 14, 156, 10);
    ctx.fillStyle = "#9fe8ff"; ctx.fillRect(W - 170, 14, 156 * prog, 10);
    if (G.out > 0 && GL_REAL_LAND()) {                                      // 실사 착지: 숲 속으로 내려가며 가지가 다가오고 → 낙하산을 편 채 가지를 붙잡음
      const o = G.out, cover = (im, sx, sy, sw, sh, zoom, ax) => { const sc = Math.max(W / sw, H / sh) * zoom, dw = sw * sc, dh = sh * sc; ctx.drawImage(im, sx, sy, sw, sh, (W - dw) * (ax ?? 0.5), (H - dh) / 2, dw, dh); };
      ctx.save();
      if (o < 1.45) {
        const k = clamp(o / 1.2, 0, 0.9999) * 5, f = Math.floor(k), fr = k - f, im = GL.land_approach, fw = im.naturalWidth / 6, fh = im.naturalHeight;
        ctx.globalAlpha = clamp(o / 0.3, 0, 1); cover(im, f * fw, 0, fw, fh, 1 + o * 0.08);
        if (f < 5) { ctx.globalAlpha *= sstep(0, 1, fr); cover(im, (f + 1) * fw, 0, fw, fh, 1 + o * 0.08); }
      }
      if (o > 1.15) {
        const im = GL.land_catch; ctx.globalAlpha = clamp((o - 1.15) / 0.3, 0, 1); cover(im, 0, 0, im.naturalWidth, im.naturalHeight, 1.02 + (o - 1.15) * 0.05);
      }
      ctx.restore();
      const bar = 70 * clamp((o - 1.5) / 0.3, 0, 1);
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
      const ta = clamp((o - 1.6) * 3, 0, 1) * (1 - clamp((o - 2.4) * 6, 0, 1));
      if (ta > 0) {
        ctx.save(); ctx.globalAlpha = ta; ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,0.9)"; ctx.shadowBlur = 8;
        ctx.font = "600 26px 'Noto Serif KR', serif"; ctx.fillText("활강 성공", W / 2, H - bar + 8 - 34);
        ctx.font = "15px sans-serif"; ctx.fillStyle = "#ffe9a8"; ctx.fillText(`모은 것 ${G.got}개 · 올라온 높이 +${35 + G.got * 2}m`, W / 2, H - bar + 8 - 8);
        ctx.restore();
      }
    } else if (G.out > 0) {                                                  // 영화 같은 착지 연출
      const e = clamp(G.out / 0.35, 0, 1), bar = 78 * e * (1 - clamp((G.out - 1.3) * 5, 0, 1));
      ctx.save();
      ctx.globalCompositeOperation = "lighter";                              // 나뭇잎 사이로 들어오는 햇살 빛줄기
      for (let r = 0; r < 5; r++) {
        const bx = W * (0.1 + r * 0.22) + Math.sin(clock * 0.5 + r) * 18, wd = 60 + r % 2 * 40;
        const gr = ctx.createLinearGradient(bx, 0, bx - 160, H); gr.addColorStop(0, `rgba(255,244,190,${0.26 * uo})`); gr.addColorStop(1, "rgba(255,244,190,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx + wd, 0); ctx.lineTo(bx + wd - 200, H); ctx.lineTo(bx - 160, H); ctx.fill();
      }
      ctx.fillStyle = "rgba(255,248,210,0.8)";                               // 햇빛 속에 떠다니는 먼지와 꽃가루
      for (let m = 0; m < 34; m++) { const mx = (hsh(m) * W + Math.sin(clock * 0.7 + m) * 14) % W, my = ((hsh(m + 40) * H - clock * (10 + hsh(m + 7) * 20) + G.out * 60) % H + H) % H; ctx.globalAlpha = uo * (0.25 + 0.5 * hsh(m + 3)) * (0.6 + 0.4 * Math.sin(clock * 2 + m)); ctx.beginPath(); ctx.arc(mx, my, 1 + hsh(m + 9) * 2.2, 0, 7); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);   // 위아래 검은 띠
      const ta = clamp((G.out - 0.75) * 3, 0, 1) * (1 - clamp((G.out - 1.3) * 6, 0, 1));
      if (ta > 0) {
        ctx.save(); ctx.globalAlpha = ta; ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,0.9)"; ctx.shadowBlur = 8;
        ctx.font = "600 26px 'Noto Serif KR', serif"; ctx.fillText("활강 성공", W / 2, H - bar + 8 - 34);
        ctx.font = "15px sans-serif"; ctx.fillStyle = "#ffe9a8"; ctx.fillText(`모은 것 ${G.got}개 · 올라온 높이 +${35 + G.got * 2}m`, W / 2, H - bar + 8 - 8);
        ctx.restore();
      }
    }
    const startIm = G.vehicle === "hang" && glOK(GL.entry_hang) ? GL.entry_hang : GL.start_branch, startLen = startIm === GL.entry_hang ? 2.6 : 2;
    if (G.t < startLen && glOK(startIm)) {                    // 출발: 행글라이더는 숲 계곡 위로 날아드는 장면, 나머지는 높은 가지에서 내려다보는 그림이 서서히 걷힙니다
      const im = startIm, sc = H / im.naturalHeight, w = im.naturalWidth * sc, hold = startLen - 1.3, k = G.t < hold ? 1 : 1 - (G.t - hold) / 1.3;
      ctx.save(); ctx.globalAlpha = clamp(k, 0, 1); ctx.drawImage(im, (W - w) / 2 - (1 - k) * 30, -(1 - k) * 40, w + (1 - k) * 60, H + (1 - k) * 80); ctx.restore();
    }
    const fadeA = Math.max(G.fade, GL_REAL_LAND() ? clamp((G.out - 2.4) * 5, 0, 1) : clamp((G.out - 1.2) * 3.3, 0, 1));
    if (fadeA > 0) { ctx.fillStyle = `rgba(255,255,255,${fadeA})`; ctx.fillRect(0, 0, W, H); }
  }
  // 다람쥐와 탈것: 뒤에서 본 모습
  function drawGlidePlayer() {
    const p = glProj(G.px, G.py, 0), V = G.vehicle, chute = G.landing, bank = G.bank, wob = Math.sin(clock * 3) * 3;
    const fast = G.boost > 0 ? 1.6 : 1, dive = glideHold ? 1 : 0;
    G.pitch = (G.pitch || 0) + ((glideDash ? -1.6 : glideBrake ? 1.8 : glideHold ? 1 : -0.5) - (G.pitch || 0)) * Math.min(1, 0.1);   // 누르면 고개를 들고 오르고, 떼면 코를 숙이며 내려감
    const pit = G.pitch;
    ctx.save();
    if (G.inv > 0 && Math.floor(clock * 14) % 2) ctx.globalAlpha = 0.5;
    ctx.translate(p.x, p.y + (G.sp || 0) * 10); if (G.sp > 0.02) { const k = 1 - G.sp * 0.3; ctx.scale(1 - G.sp * 0.2, k); ctx.translate(0, -G.sp * 16); ctx.translate((Math.random() - 0.5) * 3 * G.sp, (Math.random() - 0.5) * 3 * G.sp); }      // 질주: 앞으로 숙여 납작해 보이고 미세하게 떨림
    if (G.zoom > 1) { ctx.translate(0, -(p.y - H * 0.6) * (1 - 1 / G.zoom) * 0); ctx.scale(1 / G.zoom * 1.05, 1 / G.zoom * 1.05); }
    ctx.rotate(bank * 0.5 + Math.sin(clock * 2.2) * 0.02);
    ctx.fillStyle = "rgba(0,0,0,0.16)"; ctx.beginPath(); ctx.ellipse(bank * 40, 150 + (GL_GROUND - G.py) * 0.1, 60, 14, 0, 0, 7); ctx.fill();
    const sqH = 190, sqY = 40;
    const veh = chute ? GL.chute : V === "hang" ? GL.hang : V === "balloon" ? GL.balloon : V === "leaf" ? GL.leaf : GL.kite;
    const handY = sqY - sqH / 2 + 8;
    if (chute) { G.chT = (G.chT || 0) + 1 / 60; if (G.chT < 0.05) { burst(G.px / 100, P.y, "#ffffff", 14, 3, 3); tone(520, 0.3, "triangle", 160); } }
    const wv = chute ? 230 : V === "hang" ? 330 : V === "balloon" ? 150 : V === "leaf" ? 230 : 190;
    if (glOK(veh)) {
      const hv = wv * veh.naturalHeight / veh.naturalWidth, br = G.br || 0, flut = Math.sin(clock * (9 + br * 5) * fast) * (0.35 + Math.abs(bank) * 0.7 + (fast - 1) * 0.5 + br * 0.9);
      if (V !== "balloon" && !chute) {                                    // 날개 끝에서 흩날리는 바람 줄
        ctx.save(); ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 2; ctx.lineCap = "round";
        for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const ph = (clock * 2.2 * fast + k * 0.33 + (sd > 0 ? 0.17 : 0)) % 1, x0 = sd * wv * 0.46, y0 = handY - hv * 0.5 + 8; ctx.globalAlpha = (1 - ph) * 0.6; ctx.beginPath(); ctx.moveTo(x0, y0 + ph * 30); ctx.lineTo(x0 + sd * 6, y0 + ph * 30 + 38 + 20 * fast); ctx.stroke(); }
        ctx.restore();
      }
      ctx.save(); ctx.translate(0, handY + 6);                            // 손으로 잡은 지점을 축으로 날개가 기울고 펄럭임
      if (chute) {                                                        // 낙하산이 퍽 하고 펴짐: 길쭉하게 접힌 채로 솟았다가 부풀며 출렁
        const t = G.chT || 0, op = t < 0.18 ? t / 0.18 * 0.35 : 0.35 + 0.65 * (1 - Math.exp(-(t - 0.18) * 5.5)) * (1 + 0.16 * Math.sin((t - 0.18) * 13) * Math.exp(-(t - 0.18) * 2.2));
        const sw = Math.sin(clock * 1.8) * 0.05;
        if (G.out > 1.0) { const f = clamp((G.out - 1.0) / 0.45, 0, 1); ctx.rotate(f * 0.35); ctx.translate(f * 26, f * 40); }      // 가지에 닿으면 천이 풀썩 접힘
        ctx.rotate(sw); ctx.scale((0.18 + 0.82 * op) * (1 - (G.out > 1.0 ? clamp((G.out - 1.0) / 0.45, 0, 1) * 0.45 : 0)), 1.35 - 0.35 * Math.min(1, op) + 0.03 * Math.sin(clock * 5.5)); ctx.translate(0, 0);
      }
      ctx.rotate(-bank * 0.12 - (G.sw || 0) * 0.07); ctx.translate((G.sw || 0) * 6, (G.sf || 0) * 4); if (br > 0.02) { ctx.scale(1 + br * 0.1, 1 + br * 0.14); ctx.translate(0, -br * 8); }       // 감속: 날개를 활짝 펴 바람을 받음
      ctx.transform(1 - Math.abs(bank) * 0.12, 0, bank * 0.22 + flut * 0.045, 1 - pit * 0.06 + flut * 0.025, 0, 0);
      if (V === "leaf") ctx.rotate(Math.sin(clock * 3.2) * 0.06);
      if (V === "leaf" && !chute) {                                        // 낙엽: 양손이 잎의 양쪽을 잡고, 가운데가 머리 위로 아치형으로 솟음. 바깥 끝은 바람에 출렁이며 처짐
        const NS = 30, lw = 150, iw = veh.naturalWidth / NS, dw = lw / NS, g = 0.2, A = 54 + br * 12 - (G.sp || 0) * 14, D = 30;
        const lh = lw * veh.naturalHeight / veh.naturalWidth;
        for (let i = 0; i < NS; i++) {
          const u = (i + 0.5) / NS, c = 2 * u - 1, ac = Math.abs(c);
          let dy = ac <= g ? -A * (1 - (c / g) * (c / g)) : D * Math.pow((ac - g) / (1 - g), 1.5);
          dy += bank * c * 16 + Math.sin(clock * (9 + br * 5) * fast - u * 7) * (flut * 3 + 0.8) * Math.max(0, ac - g) * 2.4 + Math.sin(clock * 2.1 + u * 3) * 1.1;
          const dx = -c * (A * 0.35) * (1 - ac);                              // 휘어진 가운데는 폭이 좁아져 보임(원근)
          ctx.drawImage(veh, i * iw, 0, iw + 0.6, veh.naturalHeight, -lw / 2 + i * dw + dx, -lh * 0.75 + wob + dy, dw + 1.2, lh);
        }
      } else if (V === "hang" && !chute && glOK(GL.hang_rear)) {          // GPT가 그린 실사 행글라이더: 날개 끝은 열 단위로 펄럭이고, 몸은 손 아래부터 출렁임
        const im = GL.hang_rear, iw0 = im.naturalWidth, ih0 = im.naturalHeight, sc = wv * 0.92 / iw0, DW = iw0 * sc, DH = ih0 * sc;
        const barY = (475 / 1006) * iw0;                                  // 조종봉(손) 높이(잘라낸 원본에서 y=475)
        const cut = Math.round(barY), px0 = -DW / 2, py0 = -barY * sc + wob - 70;
        const NC = 28, cw = iw0 / NC, tipA = flut * 4 + 0.5;
        for (let i = 0; i < NC; i++) {                                         // 위쪽(날개): 가운데는 그대로, 끝으로 갈수록 크게 출렁
          const c = ((i + 0.5) / NC) * 2 - 1, ac = Math.abs(c), dy = Math.pow(ac, 1.6) * (tipA + (c > 0 ? -bank : bank) * 18) + Math.sin(clock * 6 + c * 4) * 1.2 * ac;
          ctx.drawImage(im, i * cw, 0, cw + 0.5, cut + 2, px0 + i * cw * sc, py0 + dy, cw * sc + 0.8, (cut + 2) * sc);
        }
        const NR = 14, rh = (ih0 - cut) / NR, sw = G.sw || 0, sp = G.sp || 0, sf = G.sf || 0, sv = G.sv0 || 0;
        for (let i = 0; i < NR; i++) {                                         // 아래쪽(몸·꼬리): 손은 고정, 아래로 갈수록 흔들리고 꼬리가 휘날림
          const t = i / (NR - 1), tt = t * t;
          const dx = sw * tt * 110 + Math.sin(clock * (7 + sp * 5 + br * 3) - i * 0.7) * (1.5 + sp * 8 + br * 2.4 + Math.abs(bank) * 2.5) * t * 1.3 + Math.sin(clock * 2.3 + i * 0.4) * 0.9 * t;
          const dy = sp * -tt * 34 + br * t * 6 + sv * tt * 9 + sf * tt * 18;
          ctx.drawImage(im, 0, cut + i * rh, iw0, rh + 0.6, px0 + dx, py0 + cut * sc + i * rh * sc + dy, DW, rh * sc + 1.2);
        }
      } else if (V === "hang" && !chute) {                                 // (그림이 없을 때) 행글라이더: 뒤쪽 위에서 본 날개 윗면(천 패널, 앞날개 파이프, 용골)
        const hw = wv / 2, ny = -hv * 0.98 + wob, ty = -hv * 0.2 + wob, tc = -hv * 0.36 + wob, bk = bank * 22, fl2 = flut * 3 + 0.5;
        const tipY = sd => ty + (sd > 0 ? -bk : bk) + Math.sin(clock * (9 + br * 5) * fast + (sd > 0 ? 0 : 1.7)) * fl2;            // 선회하면 안쪽 끝이 처지고 바깥 끝이 들림
        const KS = [0, 0.26, 0.52, 0.78, 1], COL = ["#e98a3c", "#2f74da", "#58b04f", "#2f74da"];
        const edge = (sd, k) => { const tyk = tipY(sd); return [sd * hw * k, tc + (tyk - tc) * Math.pow(k, 1.15) + Math.sin(clock * 6 + k * 5 + sd) * 1.2 * k]; };
        for (const sd of [-1, 1]) for (let j = 0; j < 4; j++) {
          const [x1, y1] = edge(sd, KS[j]), [x2, y2] = edge(sd, KS[j + 1]);
          const gr = ctx.createLinearGradient(0, ny, 0, ty); gr.addColorStop(0, "rgba(255,255,255,0.30)"); gr.addColorStop(0.55, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,0.16)");
          ctx.fillStyle = COL[j]; ctx.beginPath(); ctx.moveTo(0, ny); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = gr; ctx.fill();
          ctx.strokeStyle = "rgba(20,25,40,0.35)"; ctx.lineWidth = 1.4; ctx.stroke();          // 천 패널 이음선(살대 자리)
        }
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (const sd of [-1, 1]) { const [tx2, ty2] = edge(sd, 1); ctx.strokeStyle = "#2c3038"; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.moveTo(0, ny); ctx.lineTo(tx2, ty2); ctx.stroke(); ctx.strokeStyle = "#dfe4ea"; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, ny + 1); ctx.lineTo(tx2, ty2); ctx.stroke(); }   // 앞날개 파이프
        ctx.strokeStyle = "rgba(35,38,48,0.85)"; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(0, ny); ctx.lineTo(0, tc + 4); ctx.stroke();    // 가운데 용골
        ctx.fillStyle = "#2c3038"; ctx.beginPath(); ctx.arc(0, ny + 2, 4.5, 0, 7); ctx.fill();    // 코 부분 장식
      } else ctx.drawImage(veh, -wv / 2, -hv + (V === "balloon" ? 56 : 0) + wob, wv, hv);
      ctx.restore();
    }
    if (glOK(GL.sq_straight) && !(V === "hang" && !chute && glOK(GL.hang_rear))) {                                            // 다람쥐: 몸무게를 옮기며 조종(선회 반대쪽으로 살짝), 다리와 꼬리 흔들림
      const im = GL.sq_straight, w = sqH * im.naturalWidth / im.naturalHeight;
      ctx.save(); ctx.translate(0, handY + 4); ctx.rotate((G.sw || 0) * 0.16); if (G.br > 0.02) { ctx.scale(1 + G.br * 0.05, 1 + G.br * 0.06); ctx.translate(0, G.br * 4); } ctx.rotate(bank * 0.2 + Math.sin(clock * 3.4) * 0.03);
      ctx.transform(1 - Math.abs(bank) * 0.06, 0, -bank * 0.12 + Math.sin(clock * 6.5) * 0.02, 1 + pit * 0.03 + Math.sin(clock * 5) * 0.012, 0, 0);
      const NS = 12, ih = im.naturalHeight / NS, dh = sqH / NS, y0 = sqY - sqH / 2 - handY - 4, sw = G.sw || 0, sv = G.sv0 || 0, sp = G.sp || 0, br = G.br || 0;
      const sf = G.sf || 0;
      for (let i = 0; i < NS; i++) {                                    // 손은 고정, 아래로 갈수록 크게 휘고 출렁이는 살아있는 몸
        const t = i / (NS - 1), tt = t * t;
        const dx = sw * tt * 115 + Math.sin(clock * (7 + sp * 5 + br * 3) - i * 0.75) * (1.3 + sp * 7.5 + br * 2.4 + Math.abs(bank) * 2) * t + Math.sin(clock * 2.3 + i * 0.4) * 0.8 * t;
        const dy = sp * -tt * 38 + br * t * 6 + sv * tt * 9 + sf * tt * 20 + sf * Math.sin(clock * 8 - i * 0.6) * 1.5 * t;             // 질주: 몸이 뒤로 길게 늘어남 / 감속: 다리가 앞으로 처짐
        const sc = 1 + (br * 0.05 - sp * 0.04) * t + sf * 0.16 * tt;        // 다리가 카메라 쪽으로 오면 커 보이고 반대로 가면 작아 보임
        ctx.drawImage(im, 0, i * ih, im.naturalWidth, ih + 0.5, -w * sc / 2 + dx, y0 + i * dh + dy, w * sc, dh + 1.2);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------------- camera ---------------- */
  function updateCamera(dt) {
    // 바닥은 올라가기만 합니다. 가만히 있으면 점점 빨리 밀려 올라옵니다.
    const running = mode === "playing" || mode === "hit";
    const floor = running ? (FLOOR_SPEED + Math.min(0.6, P.maxY / 1200)) * dt : 0;
    const advance = P.gliding ? -dt * 4 : floor;
    camTarget = Math.max(camTarget + advance, P.y - VIEW_H * 0.38);
    camY = lerp(camY, camTarget, 1 - Math.exp(-dt * 5));
  }

  /* ---------------- input ---------------- */
  function updateDir() {
    keyDir = (held.has("ArrowLeft") || held.has("KeyA") ? -1 : 0) + (held.has("ArrowRight") || held.has("KeyD") ? 1 : 0);
  }
  window.addEventListener("keydown", e => {
    const tag = e.target?.tagName;
    const gameKey = ["ArrowLeft", "ArrowRight", "KeyA", "KeyD", "Space", "ArrowUp", "KeyW"].includes(e.code);
    if (gameKey && !(tag === "BUTTON" || tag === "SELECT" || tag === "INPUT")) e.preventDefault();
    if (e.code === "KeyP" || e.code === "Escape") { if (!e.repeat) togglePause(); return; }
    if (e.code === "Space" && !e.repeat && (mode === "intro" || mode === "over" || mode === "paused" || mode === "home")) {
      if (tag !== "BUTTON") act();
      return;
    }
    if ((e.code === "ArrowUp" || e.code === "KeyW") && mode === "glide") { glideDash = true; return; }          // 위 방향키: 앞으로 숙여 급강하 질주
    if ((e.code === "ArrowDown" || e.code === "KeyS") && mode === "glide") { glideBrake = true; return; }      // 아래 방향키: 날개를 펴고 속도를 늦춤
    if (e.code === "Space" && mode === "glide") { glideHold = true; return; }
    if (mode === "playing" && P.wait && !e.repeat && ["Space", "ArrowUp", "KeyW", "ArrowLeft", "ArrowRight", "KeyA", "KeyD"].includes(e.code)) startJump();
    if (e.code === "Space" && mode === "playing") { held.add("Space"); return; }
    if (!e.repeat && (e.code === "ArrowUp" || e.code === "KeyW") && mode === "playing") { airJump(); return; }
    if (["ArrowLeft", "ArrowRight", "KeyA", "KeyD"].includes(e.code)) { held.add(e.code); updateDir(); }
  });
  window.addEventListener("keyup", e => { held.delete(e.code); updateDir(); if (e.code === "Space") glideHold = false; if (e.code === "ArrowUp" || e.code === "KeyW") glideDash = false; if (e.code === "ArrowDown" || e.code === "KeyS") glideBrake = false; });
  window.SYHop = { dir(v) { touchDir = Math.max(-1, Math.min(1, +v || 0)); } };   // 휴대폰 터치 구역: 민 만큼만 천천히~빠르게(아날로그)
  window.addEventListener("blur", () => { held.clear(); updateDir(); touchDir = 0; glidePointer = null; if (mode === "playing") togglePause(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "playing") togglePause(); });
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    unlockAudio();
    const r = canvas.getBoundingClientRect();
    touchDir = (e.clientX - r.left) < r.width / 2 ? -1 : 1;
    const now = performance.now();
    if (mode === "glide") glideHold = true;
    if (mode === "playing") startJump();
    if (mode === "playing" && (now - lastTap < 280 || e.isPrimary === false)) airJump();   // 두 번 빠르게 누르거나 손가락 두 개
    lastTap = now;
    canvas.setPointerCapture(e.pointerId);
    if (mode === "intro" || mode === "over") act();
  });
  const stopTouch = () => { touchDir = 0; glideHold = false; glideDash = false; glideBrake = false; };
  canvas.addEventListener("pointerup", stopTouch);
  canvas.addEventListener("pointercancel", stopTouch);
  const glideButton = $("glide");
  if (glideButton) {
    glideButton.addEventListener("pointerdown", e => { if (mode !== "playing" || glidePointer !== null || e.button !== 0) return; e.preventDefault(); glidePointer = e.pointerId; glideButton.setPointerCapture(e.pointerId); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) glideButton.addEventListener(ev, e => { if (glidePointer === e.pointerId) glidePointer = null; });
  }
  $("action").addEventListener("click", act);
  $("pause").addEventListener("click", togglePause);
  $("sound").addEventListener("click", () => {
    sfxOn = !sfxOn;
    save("sound", sfxOn ? 1 : 0);
    $("sound").textContent = sfxOn ? "효과음 켜짐" : "효과음 꺼짐";
    $("sound").setAttribute("aria-pressed", String(sfxOn));
    unlockAudio();
    uiSfx("click");
  });
  $("sound").textContent = sfxOn ? "효과음 켜짐" : "효과음 꺼짐";
  $("sound").setAttribute("aria-pressed", String(sfxOn));

  // 계절: 저장해 두고 새로고침해서 적용합니다
  const seasonSelect = $("season-select");
  seasonSelect.value = seasonPref;
  seasonSelect.addEventListener("change", () => {
    save("season", seasonSelect.value);
    location.reload();
  });

  const charSelect = $("character-select");
  if (!read("charReset54", 0)) { save("char", "explorer"); save("charReset54", 1); }   // v5.4: 한 번은 원래 다람쥐(탐험가)로 시작
  charSelect.value = readStr("char", "explorer");
  function refreshCharacterOptions() {
    const pilot = charSelect.querySelector('option[value="pilot"]');
    const unlocked = read("bestAlt") >= CHAR_UNLOCK;
    pilot.disabled = !unlocked;
    pilot.textContent = unlocked ? "다람쥐 파일럿" : `다람쥐 파일럿 (${CHAR_UNLOCK}m 달성 시 해제)`;
    if (!unlocked && charSelect.value === "pilot") charSelect.value = "explorer";
  }
  charSelect.addEventListener("change", () => {
    if (charSelect.value === "pilot" && read("bestAlt") < CHAR_UNLOCK) { charSelect.value = "explorer"; return; }
    save("char", charSelect.value);
    setSkin(charSelect.value);
  });
  refreshCharacterOptions();

  /* ---------------- loop ---------------- */
  let last = performance.now(), acc = 0;
  const STEP = 1 / 120;
  let loopErr = 0, landFade = 0;
  function frame(now) {
    requestAnimationFrame(frame);                                      // 먼저 다음 프레임을 예약: 오류가 나도 게임이 멈추지 않습니다
    try { frameBody(now); loopErr = 0; }
    catch (e) {
      console.error(e);
      if (++loopErr > 30) { loopErr = 0; try { mode = "playing"; } catch {} }
    }
  }
  function frameBody(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    shake = Math.max(0, shake - dt * 2.5);
    if (mode === "glide") { acc = 0; updateGlide(dt); }
    else if (mode === "playing" || mode === "hit") {
      acc += dt;
      while (acc >= STEP) { update(STEP); acc -= STEP; }
    } else {
      acc = 0;
      if (mode === "over" || mode === "paused") update(0);
    }
    updateShout(dt);
    updateWeather(dt);
    updateAmbience();
    storyTick();
    if (mode === "playing" && worldAt(P.maxY).id === "forest") weatherParticles(dt);
    updateParts(dt);
    updateCamera(dt);
    draw(dt);
    updateHud();
  }

  /* 자동 점검용 읽기 전용 창구 (화면 동작 확인에 씁니다) */
  window.SkyHopper = {
    P, platforms, items, owls, beetles, startGlide, glide: () => G, addOwl, addSpider, addCone, addBeetle, addItem, addHive, addSnake, addFrog, addDrop, addIcicle,
    mode: () => mode,
    world: () => worldAt(P.maxY).id,
    cam: () => camY,
    loaded: () => ALL_IMGS.every(im => im.complete && im.naturalWidth > 0),
  };

  /* ---------------- boot ---------------- */
  setSkin(charSelect.value === "pilot" && read("bestAlt") >= CHAR_UNLOCK ? "pilot" : "explorer");
  resetWorld();
  renderBadges();
  screen("intro", "토리의 점프 러시", introText(), cpY >= 100 ? `이어하기 (체크포인트 ${cpY}m)` : "시작");
  if (cpY >= 100) {                                                        // 저장된 진행이 있으면 이어하기와 처음부터를 고르게 함
    let rb0 = $("restart");
    if (!rb0) { rb0 = document.createElement("button"); rb0.id = "restart"; rb0.type = "button"; rb0.textContent = "처음부터"; rb0.style.cssText = "margin-top:8px;opacity:.85"; rb0.addEventListener("click", () => { cpY = 0; save("cp", 0); startGame(false); }); $("action").after(rb0); }
    rb0.hidden = false;
  }
  requestAnimationFrame(frame);
})();
