"use strict";
// 다람쥐 탑 등반 (Squirrel Tower Climb)
// 이야기: 가을 끝 폭풍에 다람이의 겨울 식량 창고가 무너져 도토리가 나무 곳곳에 흩어졌다.
//         겨울이 오기 전에 도토리를 되찾아 나무 꼭대기의 겨울 굴까지 옮겨야 한다.
// 규칙의 이유
//   도토리: 다람쥐의 겨울 식량이라 모아야 하는 목표다.
//   솔방울: 먹지 않고 던지는 무기다. 적을 기절시키고, 쓰러진 가지 벽을 부수고, 부엉이를 쫓는다.
//   층 문: 도토리 자물쇠다. 칸 8개를 도토리로 채워야 열리고, 채워지는 칸이 문에 보인다.
//   문 뒤 구간: 나무에 사는 위험이다. 굴러오는 통나무, 벌, 딱정벌레, 고슴도치, 고드름(7·8층), 부엉이. 덩굴 거미는 중간 층의 덩굴에 있다.
//   계절: 나무는 위로 갈수록 추워서 아래는 봄, 꼭대기는 겨울이다.
//   제한 시간: 겨울이 오기까지 남은 시간이다. 0이 되면 겨울이 와서 나무 표식으로 돌아간다.
//   꼭대기: 겨울 굴은 부엉이 대장이 차지했다. 쓰러뜨려야 들어갈 수 있다.

const SquirrelTower = (() => {
  const TILE = 48, COLUMNS = 312, ROWS = 12, WIDTH = TILE * COLUMNS, HEIGHT = TILE * ROWS;
  const GROUND = 528, MIDDLE = 432, TOP = 336;
  const DOOR_COL = 244, GATE_COL = 300;
  const DOOR_X = DOOR_COL * TILE, GATE_X = GATE_COL * TILE + 24;
  const LOCK_SLOTS = 8;
  const SECTIONS = [4, 16, 28, 40, 52, 64, 76, 88, 100, 112, 124, 135, 147, 159, 171, 183, 195, 207, 219, 231];

  // 층 = 계절. 아래(봄)에서 위(겨울)로 갈수록 추워진다.
  const stages = [
    { season: "봄", name: "아침 이슬 숲길", colors: ["#a2e0b8", "#4b9b72", "#1f5a4b"], moss: "#9ccf6a", weather: "dew" },
    { season: "초여름", name: "덩굴 다리", colors: ["#b3e2a4", "#5aa264", "#245c3d"], moss: "#b1d863", weather: "sun" },
    { season: "한여름", name: "꿀벌 나무", colors: ["#f7d487", "#d08f45", "#6b4a2a"], moss: "#d9b24f", weather: "pollen" },
    { season: "초가을", name: "바람 부는 요새", colors: ["#d3bc8a", "#837a52", "#3a3e34"], moss: "#a6a863", weather: "rain" },
    { season: "늦가을", name: "안개 낀 습지", colors: ["#9ab9b3", "#4f6e6c", "#263b41"], moss: "#86b596", weather: "fog" },
    { season: "늦가을", name: "낙엽 바람 협곡", colors: ["#eeaa70", "#b25a3c", "#4e2a2e"], moss: "#d58a45", weather: "leaves" },
    { season: "초겨울", name: "첫눈 얼음 탑", colors: ["#c8eef8", "#72a5cc", "#2e4a70"], moss: "#dcf6ff", weather: "snow", ice: true },
    { season: "겨울", name: "세계수 꼭대기", colors: ["#eef7ff", "#97bddf", "#33507a"], moss: "#fff3c4", weather: "snow", ice: true }
  ];
  // [종류, 열, 높이(ground/middle)]
  const ITEMS = [
    [["pinecone", 7, "ground"], ["magnet", 21, "middle"], ["wings", 56, "ground"], ["pinecone", 188, "ground"], ["shield", 236, "middle"]],
    [["wings", 17, "middle"], ["magnet", 44, "middle"], ["pinecone", 55, "ground"], ["wings", 79, "ground"], ["frost", 200, "middle"], ["pinecone", 224, "ground"]],
    [["pinecone", 7, "ground"], ["magnet", 33, "middle"], ["shield", 44, "middle"], ["pinecone", 75, "ground"], ["magnet", 212, "middle"], ["pinecone", 229, "ground"]],
    [["wings", 17, "middle"], ["pinecone", 31, "ground"], ["frost", 44, "middle"], ["shield", 65, "middle"], ["poison", 79, "ground"], ["lantern", 209, "ground"], ["wings", 233, "middle"]],
    [["lantern", 8, "ground"], ["frost", 31, "ground"], ["lantern", 65, "middle"], ["pinecone", 64, "ground"], ["poison", 79, "ground"], ["frost", 217, "ground"], ["pinecone", 237, "ground"]],
    [["shield", 7, "ground"], ["pinecone", 31, "ground"], ["wings", 64, "ground"], ["shield", 79, "ground"], ["shield", 201, "ground"], ["pinecone", 225, "ground"]],
    [["frost", 7, "ground"], ["wings", 17, "middle"], ["pinecone", 40, "ground"], ["frost", 64, "ground"], ["shield", 79, "ground"], ["frost", 197, "ground"], ["wings", 221, "middle"]],
    [["pinecone", 7, "ground"], ["wings", 17, "middle"], ["magnet", 44, "middle"], ["shield", 90, "middle"], ["pinecone", 92, "ground"], ["pinecone", 205, "ground"], ["shield", 234, "middle"]]
  ];
  const PATROLS = [
    ["beetle", "beetle", "beetle", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog"],
    ["beetle", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog"],
    ["beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog", "beetle"],
    ["beetle", "hedgehog", "hedgehog", "beetle", "hedgehog", "beetle", "beetle", "hedgehog", "beetle"],
    ["beetle", "beetle", "hedgehog", "beetle", "beetle", "hedgehog", "beetle", "beetle", "hedgehog"],
    ["hedgehog", "hedgehog", "beetle", "hedgehog", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog"],
    ["beetle", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "beetle"],
    ["hedgehog", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog", "beetle", "hedgehog"]
  ];

  function makeMap(level) {
    const theme = stages[level - 1];
    const plank = theme.ice ? "ice" : "wood";
    const tilemap = Array.from({ length: ROWS }, () => Array(COLUMNS).fill(""));
    const ladders = [], acorns = [], enemies = [], resin = [], springs = [];
    const fill = (from, to, row, type) => { for (let col = from; col <= to; col++) tilemap[row][col] = type; };
    const hole = (col) => { tilemap[11][col] = ""; tilemap[11][col + 1] = ""; };

    fill(0, COLUMNS - 1, 11, plank);
    if (level >= 2) for (const col of [19, 42, 67, 86, 109, 128]) hole(col);
    hole(DOOR_COL + 10);
    hole(DOOR_COL + 23);
    hole(DOOR_COL + 44);

    SECTIONS.forEach((col, index) => {
      const span = 7 + ((index + level) % 3);
      fill(col, col + span, 9, plank);
      fill(col + 2, col + span - 1, 7, plank);
      ladders.push({ x: (col + 1) * TILE + 24, top: MIDDLE, bottom: GROUND });
      ladders.push({ x: (col + span - 1) * TILE + 24, top: TOP, bottom: MIDDLE });
      const tier = index % 3 === 0 ? GROUND : index % 3 === 1 ? MIDDLE : TOP;
      acorns.push({ x: (col + 4) * TILE + 24, y: tier - 25, hidden: level === 5 && index % 3 === 2 });
      if (index === 1 || index === 5 || index === 9) acorns.push({ x: (col + 3) * TILE + 24, y: TOP - 36, gold: true });
      if (index >= 2 && index % 2 === 0)
        enemies.push({ type: PATROLS[level - 1][index / 2 - 1], x: (col + 3) * TILE, y: MIDDLE - 12, low: (col + 1) * TILE, high: (col + span) * TILE, vx: 72 + level * 10 });
      if ((level === 5 && [2, 4, 5, 7, 9, 10, 13, 16].includes(index)) || ((level === 4 || level === 8) && [5, 9, 13, 17].includes(index)))
        enemies.push({ type: "spider", x: (col + span - 1) * TILE + 24, y: TOP + 16, low: TOP + 12, high: MIDDLE - 12, vx: 62 });
      if (level >= 4 && [3, 7, 10].includes(index)) tilemap[9][col + 3] = "rot";
      if (index === 1 || index === 4 || index === 6 || index === 9) springs.push({ x: (col + 2) * TILE + 24, y: GROUND });
      if ((level === 3 || level === 5) && index >= 3 && index % 2 === 1) resin.push({ x: (col + 1) * TILE, y: GROUND, w: 82 });
    });

    // 문 뒤 장애물 구간 (문 열부터 나무 굴까지 56칸): 징검다리, 구덩이, 튀는 버섯, 통나무, 벌, 고드름, 굴러오는 딱정벌레와 고슴도치
    const G = DOOR_COL;
    for (const [from, to, row] of [[4, 6, 9], [13, 15, 9], [16, 18, 7], [20, 22, 9], [28, 30, 9], [33, 35, 9], [38, 40, 9], [41, 43, 7], [46, 48, 9], [51, 53, 9]]) fill(G + from, G + to, row, plank);
    if (level >= 4) tilemap[9][G + 14] = "rot";
    if (level >= 6) tilemap[9][G + 40] = "rot";
    springs.push({ x: (G + 17) * TILE + 24, y: GROUND }, { x: (G + 36) * TILE + 24, y: GROUND });
    enemies.push({ type: "beetle", x: (G + 8) * TILE, y: GROUND - 12, low: (G + 6) * TILE, high: (G + 9) * TILE, vx: 84 + level * 6 });
    enemies.push({ type: "hedgehog", x: (G + 26) * TILE, y: GROUND - 12, low: (G + 25) * TILE, high: (G + 32) * TILE, vx: 70 + level * 5 });
    enemies.push({ type: "hedgehog", x: (G + 50) * TILE, y: GROUND - 12, low: (G + 49) * TILE, high: (G + 54) * TILE, vx: 74 + level * 5 });
    if (level >= 3) enemies.push({ type: "bee", x: (G + 19) * TILE, y: TOP - 43, low: (G + 13) * TILE, high: (G + 29) * TILE, vx: 94, next: 1.2 });
    if (level >= 4) enemies.push({ type: "bee", x: (G + 40) * TILE, y: TOP - 43, low: (G + 33) * TILE, high: (G + 46) * TILE, vx: 100, next: 1.6 });
    if (level === 3) for (const col of [28, 60, 80]) enemies.push({ type: "bee", x: col * TILE, y: TOP - 43, low: (col - 1) * TILE, high: (col + 3) * TILE, vx: 94, next: 1.2 });
    if ([5, 7, 8].includes(level)) {
      const boss = level === 8;
      const low = (GATE_COL - (boss ? 8 : 14)) * TILE, high = (GATE_COL - 1) * TILE;
      enemies.push({ type: "owl", x: low + 96, y: 255, low, high, vx: 72, boss, hp: boss ? 4 : 1, next: 1.7, attack: 0 });
    }

    const items = ITEMS[level - 1].map(([type, col, tier]) => ({ type, x: col * TILE + 24, y: (tier === "middle" ? MIDDLE : GROUND) - 21 }));
    const platforms = tilemap.flatMap((row, y) => row.flatMap((type, x) => (type ? [{ x: x * TILE, y: y * TILE, w: TILE, type }] : [])));
    return {
      level, theme, tilemap, platforms, ladders, acorns, items, enemies, resin, springs,
      checkpoints: [{ x: 92 * TILE + 24, y: GROUND }, { x: (DOOR_COL + 2) * TILE + 24, y: GROUND }, { x: (DOOR_COL + 12) * TILE + 24, y: GROUND }],
      door: { x: DOOR_X, y: GROUND - 120, w: 26, h: 120 },
      exit: { x: GATE_X, y: GROUND },
      // 쓰러진 가지 벽: 솔방울을 던져 부순다. 벽 뒤에 황금 도토리가 있다.
      wall: level >= 4 ? { x: (SECTIONS[5] + 5) * TILE + 6, y: TOP - 62, w: 25, h: 62 } : null
    };
  }

  return { TILE, COLUMNS, ROWS, WIDTH, HEIGHT, GROUND, MIDDLE, TOP, DOOR_X, GATE_X, LOCK_SLOTS, stages, makeMap };
})();
if (typeof module !== "undefined") module.exports = SquirrelTower;

if (typeof window !== "undefined") (() => {
  const game = Arcade.create(
    "다람쥐 탑 등반",
    "다람쥐의 겨울 식량인 도토리가 폭풍에 창고와 함께 흩어졌습니다. 층마다 창고 문은 도토리 8개를 채워야 열리는 자물쇠로 잠겨 있고, 문 뒤의 긴 장애물 구간을 지나 나무 굴에 닿으면 다음 층입니다. 솔방울은 먹지 않고 던져서 적을 기절시키고 가지 벽을 부숩니다. ← → 이동 · ↑↓ 덩굴 타기 · 스페이스 점프 · Z 솔방울 던지기",
    "Squirrel Tower Climb"
  );
  const { ctx, keys, W, H, clamp, tone, score, lose, advance, metric } = game;
  const { TILE, WIDTH, HEIGHT, GROUND, MIDDLE, TOP, DOOR_X, GATE_X, LOCK_SLOTS, stages, makeMap } = SquirrelTower;
  const gravity = 1200, walk = 240, jumpSpeed = 520, climbSpeed = 180, halfHit = 14;
  const total = LOCK_SLOTS;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const powerDuration = { wings: 10, frost: 5, magnet: 8, lantern: 24, poison: 4, gold: 6, fever: 7 };
  const springNotes = [262, 294, 330, 349, 392, 440, 494, 523];
  const maxAmmo = 3, startAmmo = 2;
  const results = document.getElementById("tower-result");
  const powerMeter = document.getElementById("tower-powers");
  const selectedStage = document.getElementById("tower-stage");
  const icons = { wings: "✣", frost: "❄", magnet: "❧", lantern: "✦", shield: "◈", poison: "!", gold: "★", fever: "★" };
  const itemStyle = {
    pinecone: ["솔방울", "#b7825a", "✸"],
    wings: ["단풍씨 날개", "#f0c99b", "✣"],
    frost: ["서리 이슬", "#9fecff", "❄"],
    magnet: ["송진 손", "#c8f08c", "❧"],
    lantern: ["반딧불 등불", "#ffd77a", "✦"],
    shield: ["나뭇잎 방패", "#9fe08a", "◈"],
    poison: ["독버섯", "#c98af0", "!"],
    gold: ["황금 도토리", "#ffe364", "★"],
    fever: ["연속 채집 피버", "#fff06a", "★"]
  };
  const label = (key) => itemStyle[key]?.[0] ?? key;
  const updraftX = 18 * TILE + 24;
  const fever = () => powers.fever > 0;
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  // ---------- 그림 파일 (arcade/art/towers/). 그림을 아직 못 읽었으면 코드 그림을 그대로 쓴다 ----------
  const artImage = (path) => { const img = new Image(); img.src = "art/towers/" + path; return img; };
  const ready = (img) => Boolean(img && img.complete && img.naturalWidth > 0);
  const stageArt = Array.from({ length: stages.length }, (_, i) => artImage(`bg/stage${i + 1}.jpg`));
  const runArt = Array.from({ length: 12 }, (_, i) => artImage(`squirrel/run${String(i + 1).padStart(2, "0")}.png`));
  const poseArt = { idle: artImage("squirrel/idle.png"), jump_up: artImage("squirrel/jump_up.png"), jump_fall: artImage("squirrel/jump_fall.png"), attack: artImage("squirrel/attack.png") };
  const SQ_W = 206, SQ_H = 157, SQ_SCALE = 0.6; // 다람쥐 그림 칸 크기와 게임 화면에서의 배율 (화면에서 잘 보이도록 0.38에서 키움)
  const moodArt = { calm: artImage("face/calm.png"), happy: artImage("face/happy.png"), excited: artImage("face/excited.png"), determined: artImage("face/determined.png"), scared: artImage("face/scared.png"), worried: artImage("face/worried.png"), surprised: artImage("face/surprised.png") };
  const enemyArt = { beetle: artImage("enemy/beetle.png"), hedgehog: artImage("enemy/boar.png"), bee: artImage("enemy/wisp.png"), spider: artImage("enemy/vine.png"), owl: artImage("enemy/owl.png") };
  const itemArt = { wings: artImage("item/wings.png"), frost: artImage("item/frost.png"), magnet: artImage("item/magnet.png"), lantern: artImage("item/lantern.png"), shield: artImage("item/shield.png"), poison: artImage("item/poison.png"), gold: artImage("item/gold.png"), fever: artImage("item/fever.png") };
  const logArt = artImage("hazard/log.png");
  // 그림을 (cx, cy) 가운데에 세로 height로 그린다. 그림이 없으면 false.
  function drawArt(img, cx, cy, height, flip = false) {
    if (!ready(img)) return false;
    const width = height * img.naturalWidth / img.naturalHeight;
    ctx.save(); ctx.translate(cx, cy); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    ctx.restore();
    return true;
  }

  let map, p, camera = 0, finish = false, time = 0, timer = 180, powers = {};
  let acornSpots = [], items = [], enemies = [], platforms = [], standing = null, ladder = null, climbGrace = 0;
  let checkpointIndex = 0, collected = 0, gold = 0, ammo = startAmmo, shield = false, wall = null;
  let sapSlow = 0, peakCombo = 0, combo = 0, lastCollected = -10, bounces = 0, lastBounce = -10, elevation = 0;
  let resumeFrom = 62, resultUntil = 0, shake = 0, nextRoll = 4, nextIcicle = 6;
  let texts = [], trail = [], dust = [], particles = [], shots = [], falling = [], rolls = [];
  let unlocked = clamp(Math.trunc(game.read("unlocked", 1)), 1, stages.length);

  function stageChoices(selected) {
    selectedStage.replaceChildren();
    for (let level = 1; level <= unlocked; level++) selectedStage.add(new Option(`${level}단계 · ${stages[level - 1].season}`, String(level)));
    selectedStage.value = String(selected);
  }
  stageChoices(1);

  function setup(level) {
    map = makeMap(level);
    time = 0; timer = 180; camera = 0; finish = false; checkpointIndex = 0;
    peakCombo = 0; combo = 0; lastCollected = -10; bounces = 0; lastBounce = -10; elevation = 0; sapSlow = 0;
    acornSpots = map.acorns.slice(); items = map.items.slice(); enemies = map.enemies.slice(); platforms = map.platforms;
    wall = map.wall; collected = 0; gold = 0; ammo = startAmmo; shield = false; powers = {};
    texts = []; trail = []; dust = []; particles = []; shots = []; falling = []; rolls = [];
    shake = 0; nextRoll = 4; nextIcicle = 6;
    respawn();
    selectedStage.value = String(level);
  }

  function respawn() {
    const spot = checkpointIndex ? map.checkpoints[checkpointIndex - 1] : null;
    resumeFrom = spot ? spot.x : 62;
    p = { x: resumeFrom, y: GROUND, vx: 0, vy: 0, face: 1, airJump: false, buffer: 0, grace: 0.1, immune: 1.5, throwing: 0, squash: 0, gait: 0, springCool: 0 };
    standing = platformAt(resumeFrom, GROUND);
    ladder = null; climbGrace = 0; rolls = []; falling = []; shots = [];
    camera = clamp(p.x - W * 0.35, 0, WIDTH - W);
    if (timer <= 0) timer = 120;
  }

  function platformAt(x, y) {
    return platforms.find((tile) => !tile.gone && tile.y === y && x >= tile.x - halfHit * 0.55 && x <= tile.x + tile.w + halfHit * 0.55);
  }
  function near(x, y, rx, ry) { return Math.abs(x - p.x) < rx && Math.abs(y - (p.y - 18)) < ry; }
  function jump() {
    p.buffer = 0.1;
    if (ladder) { ladder = null; climbGrace = 0.2; p.grace = 0.1; }
  }
  function toss() {
    if (ammo <= 0) return;
    ammo--; p.throwing = 0.2;
    shots.push({ x: p.x + 19 * p.face, y: p.y - 31, vx: p.face * 475, vy: keys.has("ArrowUp") ? -405 : -95, life: 1.3, spin: Math.random() * 6 });
    tone(345, 0.1, "triangle", 610);
  }
  function spark(x, y, color) { particles.push({ x, y, color, life: 0.52 }); }
  function popText(x, y, text, color) { texts.push({ x, y, text, color, life: 0.9 }); }
  function quake(amount) { shake = Math.max(shake, amount); }
  function puff(x, y) {
    for (let i = 0; i < 2; i++) dust.push({ x: x + (Math.random() - 0.5) * 8, y, vx: (Math.random() - 0.5) * 36 - p.face * 16, vy: -14 - Math.random() * 16, life: 0.42, max: 0.42 });
  }
  function pickup(type) {
    if (type === "pinecone") ammo = maxAmmo;
    else if (type === "shield") shield = true;
    else powers[type] = powerDuration[type];
    tone(640, 0.12, "sine", 980);
  }
  function contact() {
    if (p.immune > 0 || powers.gold || fever()) return false;
    if (shield) {
      shield = false; p.immune = 1.5;
      spark(p.x, p.y - 22, "#eaffaa"); tone(400, 0.16, "triangle", 675);
      popText(p.x, p.y - 44, "방패가 막았다!", "#eaffaa");
      return false;
    }
    lose();
    return true;
  }
  // 도토리 자물쇠 문: 도토리 8개를 채우기 전에는 통과할 수 없다.
  function doorBarrier() { return collected < total ? map.door : null; }
  function blockByWalls(previousX) {
    for (const rect of [wall, doorBarrier()]) {
      if (!rect) continue;
      if (p.y > rect.y + 4 && p.y - 36 < rect.y + rect.h && p.x + halfHit > rect.x && p.x - halfHit < rect.x + rect.w)
        p.x = previousX < rect.x ? rect.x - halfHit : rect.x + rect.w + halfHit;
    }
  }
  function pull(obj, dt) {
    if (!powers.magnet) return;
    if (Math.hypot(p.x - obj.x, p.y - 18 - obj.y) < 126) {
      obj.x += (p.x - obj.x) * Math.min(1, 8 * dt);
      obj.y += (p.y - 18 - obj.y) * Math.min(1, 8 * dt);
    }
  }

  function movePlayer(dt) {
    const horizontal = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    const direction = powers.poison ? -horizontal : horizontal;
    const climb = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
    const sticky = standing && map.resin.some((sap) => sap.y === p.y && p.x >= sap.x && p.x <= sap.x + sap.w);
    p.buffer = Math.max(0, p.buffer - dt);
    p.immune = Math.max(0, p.immune - dt);
    p.throwing = Math.max(0, p.throwing - dt);
    p.springCool = Math.max(0, p.springCool - dt);
    p.squash = Math.max(0, p.squash - dt);
    climbGrace = Math.max(0, climbGrace - dt);
    if (!ladder && climb && !climbGrace) {
      ladder = map.ladders.find((l) => Math.abs(l.x - p.x) <= 16 && p.y >= l.top - 2 && p.y <= l.bottom + 2 && (climb < 0 ? p.y > l.top + 1 : p.y < l.bottom - 1)) ?? null;
    }
    if (ladder && direction) { ladder = null; climbGrace = 0.18; p.grace = 0.1; standing = platformAt(p.x, p.y); }
    if (ladder) {
      standing = null; p.x = ladder.x; p.vx = 0; p.vy = 0; p.airJump = false;
      p.y = clamp(p.y + climb * climbSpeed * dt, ladder.top, ladder.bottom);
      p.gait += Math.abs(climb) * dt * 8;
      if ((climb < 0 && p.y === ladder.top) || (climb > 0 && p.y === ladder.bottom)) { standing = platformAt(p.x, p.y); ladder = null; }
      return false;
    }
    if (direction) p.face = direction;
    const speed = (sticky || sapSlow > 0 ? 110 : walk) * (powers.poison ? 0.77 : 1);
    const target = direction * speed;
    p.vx = standing?.type === "ice" ? p.vx + (target - p.vx) * Math.min(1, 3.7 * dt) : target;
    const previousX = p.x;
    p.x = clamp(p.x + p.vx * dt, halfHit, WIDTH - halfHit);
    blockByWalls(previousX);
    if (standing) standing = platformAt(p.x, p.y);
    if (standing && Math.abs(p.vx) > 20) {
      // 다리 동작은 실제 이동 거리에 맞춰 진행한다.
      const before = Math.floor(p.gait / Math.PI);
      p.gait += Math.abs(p.vx) * dt * 0.078;
      if (Math.floor(p.gait / Math.PI) !== before && !sticky) puff(p.x - p.face * 7, p.y);
    }
    p.grace = standing ? 0.1 : Math.max(0, p.grace - dt);
    if (p.buffer > 0 && (p.grace > 0 || (powers.wings && !p.airJump))) {
      p.airJump = p.grace === 0;
      p.buffer = 0; p.grace = 0; standing = null;
      p.vy = -(sticky ? 285 : jumpSpeed);
      spark(p.x, p.y - 1, "#f9e2be"); tone(300, 0.1, "triangle", 560);
    }
    if (!standing) {
      if (game.level === 2 && powers.wings && keys.has("ArrowUp") && Math.abs(p.x - updraftX) < 42 && p.y > TOP - 70) p.vy = Math.min(p.vy, -295);
      const previousY = p.y;
      p.vy += gravity * dt;
      if (powers.wings && keys.has("Space") && p.vy > 95) p.vy = Math.max(95, p.vy - 1700 * dt);
      p.y += p.vy * dt;
      if (p.vy >= 0) {
        const landing = platforms.find((t) => !t.gone && previousY <= t.y && p.y >= t.y && p.x + 7 >= t.x && p.x - 7 <= t.x + t.w);
        if (landing) {
          if (p.vy > 310) spark(p.x, landing.y - 1, "#d3c09b");
          if (p.vy > 520) quake(2.2);
          if (p.vy > 180) {
            p.squash = Math.min(0.16, p.vy / 3000);
            if (p.vy > 300) { puff(p.x - 5, landing.y); puff(p.x + 5, landing.y); }
          }
          p.y = landing.y; p.vy = 0; standing = landing; p.airJump = false;
        }
      }
      if (p.y > HEIGHT + 36) { lose(); return true; }
    }
    if (standing && p.springCool <= 0 && map.springs.some((spring) => spring.y === p.y && Math.abs(p.x - spring.x) < 20)) {
      bounces = time - lastBounce < 4 ? Math.min(8, bounces + 1) : 1;
      lastBounce = time; p.springCool = 0.35;
      p.vy = -(820 + 14 * (bounces - 1)); p.grace = 0; standing = null;
      spark(p.x, p.y, "#ffb288");
      tone(springNotes[bounces - 1], 0.16, "sine", springNotes[bounces - 1] * 1.4);
      if (bounces >= 2) popText(p.x, p.y - 44, "바운스 ×" + bounces, "#ffb288");
      if (bounces >= 4) quake(bounces >= 6 ? 3 : 1.5);
    }
    if (standing?.type === "rot" && standing.collapse === undefined) standing.collapse = 1.2;
    return false;
  }

  function collectAcorns(dt) {
    acornSpots = acornSpots.filter((spot) => {
      if (spot.hidden && !powers.lantern) return true;
      pull(spot, dt);
      if (!near(spot.x, spot.y, 25, 27)) return true;
      if (spot.gold) {
        gold++; score(175); pickup("gold");
        popText(spot.x, spot.y - 26, "★ +175", "#ffdf63"); quake(1.5);
      } else {
        collected++;
        combo = time - lastCollected <= 3.5 ? combo + 1 : 1; lastCollected = time;
        peakCombo = Math.max(peakCombo, combo);
        if (combo === 5) { pickup("fever"); spark(p.x, p.y - 20, "#fff06a"); popText(p.x, p.y - 50, "연속 채집 피버!", "#fff06a"); quake(3); }
        const pts = 35 * Math.min(8, 2 ** (combo - 1)) * (fever() ? 2 : 1);
        score(pts);
        popText(spot.x, spot.y - 22, (combo > 1 ? combo + "콤보 " : "") + "+" + pts, combo >= 5 ? "#fff06a" : "#fff3c4");
        tone(620 * 2 ** (Math.min(7, combo - 1) / 12), 0.09, "sine", 1080);
        if (collected === total) { popText(spot.x, spot.y - 48, "자물쇠가 열렸다!", "#ffe27a"); quake(2); tone(523, 0.2, "sine", 784); }
      }
      spark(spot.x, spot.y, spot.gold ? "#ffdf63" : "#ffe7aa");
      return false;
    });
    items = items.filter((item) => {
      pull(item, dt);
      if (!near(item.x, item.y, 23, 27)) return true;
      pickup(item.type);
      spark(item.x, item.y, itemStyle[item.type][1]);
      popText(item.x, item.y - 22, label(item.type), itemStyle[item.type][1]);
      return false;
    });
  }

  function refillBossAmmo(boss) {
    const arenaStart = boss.low - 130;
    if (ammo > 0 || Math.abs(p.x - boss.x) >= 530 || items.some((item) => item.type === "pinecone" && item.x >= arenaStart && item.x <= boss.high)) return;
    items.push({ type: "pinecone", x: clamp(p.x - 74, arenaStart, boss.high), y: GROUND - 21 });
  }

  function updateEnemies(dt) {
    for (const e of enemies) {
      if (e.stun > 0) { e.stun = Math.max(0, e.stun - dt); continue; }
      if (e.type === "spider") {
        e.y += e.vx * dt * (1 + 0.5 * Math.sin(time * 2.2 + e.low * 0.05));
        if (e.y > e.high || e.y < e.low) { e.y = clamp(e.y, e.low, e.high); e.vx = -e.vx; }
        continue;
      }
      if (e.boss && e.dive) {
        const { x, y, endX, endY } = e.dive;
        if (e.dive.warning > 0) { e.dive.warning = Math.max(0, e.dive.warning - dt); continue; }
        e.dive.progress = Math.min(1, e.dive.progress + dt * (e.hp <= 2 ? 2.15 : 1.65));
        const t = e.dive.progress;
        e.x = x + (endX - x) * t; e.y = y + (endY - y) * t;
        if (t === 1) {
          e.dive = null; e.stun = 1.15; e.next = 1.2;
          const branch = platformAt(e.x, e.y + 12);
          if (branch?.type === "rot" && branch.collapse === undefined) branch.collapse = 0.22;
          spark(e.x, e.y + 13, "#deb990"); tone(148, 0.22, "triangle", 76);
        }
        continue;
      }
      const patrol = e.type === "beetle" || e.type === "hedgehog";
      const pursuit = e.type === "hedgehog" && Math.abs(p.y - 13 - e.y) < 27 && Math.abs(p.x - e.x) < 152;
      const charge = e.type === "beetle" && Math.abs(p.x - e.x) < 170 && Math.abs(p.y - e.y) < 40;
      if (patrol && !pursuit && !charge) {
        if (e.rest > 0) {
          e.rest -= dt;
          if (e.rest <= 0 && Math.random() < 0.5) e.vx = -e.vx;
          continue;
        }
        e.walk = (e.walk || 0) + Math.abs(e.vx) * dt;
        if (e.walk >= (e.stride || (e.stride = 140 + Math.random() * 170))) {
          e.walk = 0; e.stride = 0;
          e.rest = (0.5 + Math.random() * 1.1) * (game.level >= 5 ? 0.75 : 1);
          continue;
        }
      }
      e.charging = charge;
      if (pursuit || charge) e.vx = Math.sign(p.x - e.x || 1) * Math.abs(e.vx);
      e.x += e.vx * dt * (pursuit ? 1.8 : charge ? 1.3 : 1);
      if (e.x > e.high || e.x < e.low) { e.x = clamp(e.x, e.low, e.high); e.vx = -e.vx; }
      if (e.type === "bee") {
        e.y = TOP - 43 + Math.sin(time * 5 + e.low) * 13;
        if (Math.abs(p.x - e.x) < 190 && (e.next -= dt) <= 0) {
          e.next = 2;
          falling.push({ x: e.x, y: e.y + 9, vx: 0, vy: 40, honey: true });
        }
      }
      if (e.type === "owl" && Math.abs(p.x - e.x) < 760) {
        e.next -= dt;
        e.y += (285 + Math.sin(time * (e.boss && e.hp <= 2 ? 3.5 : 2.4)) * (e.boss ? 75 : 22) - e.y) * Math.min(1, 5 * dt);
        if (e.next <= 0) {
          if (e.boss && ++e.attack % 3 === 0) {
            e.dive = { x: e.x, y: e.y, endX: clamp(p.x, e.low - 170, e.high + 64), endY: p.y - 12, warning: 0.65, progress: 0 };
            tone(240, 0.17, "triangle", 410);
            continue;
          }
          e.next = e.boss ? (e.hp <= 2 ? 1.05 : 1.6) : 2.5;
          const aim = clamp((p.x - e.x) * 0.63, -160, 160);
          for (const offset of e.boss ? [-72, 0, 72] : [0]) falling.push({ x: e.x, y: e.y + 10, vy: 92, vx: aim + offset, feather: !!e.boss });
          if (e.boss) refillBossAmmo(e);
        }
      }
    }
    // 장애물 구간: 문을 지난 뒤에만 나온다.
    const inGauntlet = p.x > DOOR_X + 40 && p.x < GATE_X - 140;
    if (inGauntlet && time >= nextRoll) {
      nextRoll = time + (game.level >= 7 ? 2 : game.level >= 4 ? 2.4 : 2.9);
      rolls.push({ x: clamp(p.x + 460, DOOR_X + 80, WIDTH - 5), y: GROUND - 18, vx: -190 });
    }
    if (inGauntlet && game.level >= 7 && time >= nextIcicle) {
      nextIcicle = time + 3.1;
      falling.push({ x: clamp(p.x + p.vx * 0.45, DOOR_X + 60, GATE_X - 40), y: 115, vx: 0, vy: 70, icicle: true, warning: 0.62 });
    }
    for (const hazard of falling) {
      if (hazard.warning > 0) { hazard.warning = Math.max(0, hazard.warning - dt); continue; }
      if (hazard.returns) {
        const boss = enemies.find((e) => e.boss && !e.defeated);
        if (!boss) { hazard.done = true; continue; }
        const dx = boss.x - hazard.x, dy = boss.y - hazard.y, distance = Math.hypot(dx, dy);
        if (distance <= 25) { hazard.done = true; strikeBoss(boss); continue; }
        hazard.x += (dx / distance) * 555 * dt; hazard.y += (dy / distance) * 555 * dt;
      } else {
        hazard.x += hazard.vx * dt;
        hazard.y += (hazard.vy += 490 * dt) * dt;
      }
    }
    falling = falling.filter((h) => !h.done && h.y < HEIGHT + 30);
    for (const roll of rolls) roll.x += roll.vx * dt;
    rolls = rolls.filter((roll) => roll.x > Math.max(0, camera - 300));
  }

  function hitEnemies() {
    for (const e of enemies) {
      if (e.boss && e.stun && p.vy > 110 && p.y < e.y - 3 && p.y > e.y - 45 && Math.abs(p.x - e.x) < 34) {
        strikeBoss(e); p.vy = -420; spark(e.x, e.y - 18, "#ffed76");
        continue;
      }
      if (e.stun || !near(e.x, e.y, e.boss ? 37 : 25, e.boss ? 30 : 23)) continue;
      if ((powers.gold || fever()) && !e.boss) {
        e.defeated = true; score(100); spark(e.x, e.y, "#ffd96a"); popText(e.x, e.y - 26, "+100", "#ffd96a");
        continue;
      }
      if (p.vy > 80 && p.y - e.y < 10 && e.type === "beetle") {
        e.stun = 3; p.vy = -350; score(50);
        popText(e.x, e.y - 30, "+50 밟기", "#c6f087"); tone(390, 0.12, "triangle", 635);
        continue;
      }
      if (!powers.frost && contact()) return true;
    }
    if (powers.frost) return false;
    const hazard = [...falling, ...rolls].find((item) => !item.returns && !item.warning && near(item.x, item.y, 24, 24));
    if (!hazard) return false;
    if (hazard.honey) {
      if (!powers.gold && !fever()) { sapSlow = 1.5; spark(p.x, p.y - 4, "#ffbf5c"); }
      falling = falling.filter((item) => item !== hazard);
      return false;
    }
    if (shield && hazard.feather && !p.immune && !powers.gold && !fever()) {
      contact();
      hazard.returns = true;
      return false;
    }
    return contact();
  }

  function strikeBoss(boss) {
    boss.dive = null; boss.stun = 0.78; boss.next = Math.max(boss.next, 0.9);
    quake(6);
    boss.hp--;
    if (boss.hp <= 0) { boss.defeated = true; score(600); popText(boss.x, boss.y - 72, "격파! +600", "#ffe17a"); }
    else popText(boss.x, boss.y - 72, boss.hp === 2 ? "2단계 분노!" : "명중!", boss.hp === 2 ? "#ff7a5c" : "#ffe17a");
    spark(boss.x, boss.y, "#ffd68e");
  }

  function completeStage() {
    finish = true;
    score(Math.ceil(timer) * 3 + gold * 100);
    const starKey = "stars-" + game.level;
    game.save(starKey, Math.max(game.read(starKey, 0), gold));
    const rank = gold === 3 && timer >= 100 ? "S" : (gold >= 2 || timer >= 100) ? "A" : "B";
    const fastKey = "fast-" + game.level;
    const best = game.read(fastKey, 0), newRecord = !best || Math.ceil(time) < best;
    if (newRecord) game.save(fastKey, Math.ceil(time));
    quake(5);
    results.textContent = "등급 " + rank + " · " + (newRecord ? "새 최단 기록! " : "") + game.level + "단계 완료 · " + Math.ceil(time) + "초 · 최대 " + peakCombo + "콤보 · 황금 도토리 " + gold + "/3";
    results.hidden = false;
    resultUntil = performance.now() + 3900;
    advance();
  }

  function update(dt) {
    if (finish) return;
    time += dt;
    sapSlow = Math.max(0, sapSlow - dt);
    timer = Math.max(0, timer - dt);
    shake = Math.max(0, shake - dt * 2.4);
    texts = texts.filter((t) => (t.life -= dt) > 0);
    trail = trail.filter((t) => (t.life -= dt) > 0);
    dust = dust.filter((d) => (d.life -= dt) > 0);
    for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 40 * dt; }
    for (const t of texts) t.y -= 34 * dt;
    if (timer === 0) { popText(p.x, p.y - 50, "겨울이 왔다!", "#bfe9ff"); lose(); return; }
    for (const key of Object.keys(powers)) {
      powers[key] -= dt;
      if (powers[key] <= 0) delete powers[key];
    }
    if (!powers.frost) for (const t of platforms) {
      if (t.collapse === undefined || t.gone) continue;
      t.collapse -= dt;
      if (t.collapse <= 0) { t.gone = true; spark(t.x + 24, t.y, "#b18d66"); }
    }
    if (movePlayer(dt)) return;
    if ((fever() || powers.wings || powers.magnet) && Math.abs(p.vx) + Math.abs(p.vy) > 70)
      trail.push({ x: p.x - p.face * 8, y: p.y - 22, color: fever() ? `hsl(${(time * 320) % 360},100%,74%)` : powers.wings ? "#fff1c9" : "#c6f087", life: 0.36, max: 0.36 });
    const nextCheck = map.checkpoints[checkpointIndex];
    if (nextCheck && p.x >= nextCheck.x) {
      checkpointIndex++;
      spark(nextCheck.x, GROUND - 55, "#ffdc7f"); tone(560, 0.16, "sine", 1080);
      popText(nextCheck.x, GROUND - 80, "나무 표식 저장", "#ffdc7f");
    }
    elevation += (clamp((GROUND - p.y) / 2, 0, 120) - elevation) * 0.09;
    camera += (clamp(p.x - W * 0.35, 0, WIDTH - W) - camera) * (1 - 0.9 ** (dt * 60));
    collectAcorns(dt);
    if (!powers.frost) updateEnemies(dt);
    for (const shot of shots) {
      shot.life -= dt;
      shot.x += shot.vx * dt;
      shot.y += (shot.vy += 580 * dt) * dt;
      if (wall && shot.x > wall.x - 6 && shot.x < wall.x + wall.w + 6 && shot.y >= wall.y && shot.y <= wall.y + wall.h) {
        spark(wall.x, wall.y + 24, "#d8c08c"); popText(wall.x, wall.y - 10, "벽이 무너졌다!", "#e8dcc0");
        wall = null; shot.life = 0;
      }
      const target = enemies.find((e) => !e.defeated && Math.abs(e.x - shot.x) < (e.boss ? 52 : 23) && Math.abs(e.y - shot.y) < (e.boss ? 45 : 23));
      if (target && shot.life > 0) {
        shot.life = 0;
        if (target.boss) strikeBoss(target);
        else if (target.type === "owl") { target.defeated = true; score(150); popText(target.x, target.y - 30, "부엉이 쫓음 +150", "#ffe17a"); }
        else { target.stun = 4; popText(target.x, target.y - 30, "기절!", "#c6f087"); }
        spark(target.x, target.y, "#ffd68e"); tone(220, 0.12, "triangle", 110);
      }
    }
    shots = shots.filter((shot) => shot.life > 0 && shot.y < HEIGHT + 20);
    if (hitEnemies()) return;
    enemies = enemies.filter((enemy) => !enemy.defeated);
    particles = particles.filter((q) => (q.life -= dt) > 0);
    if (p.x >= GATE_X - 12 && collected >= total && !enemies.some((e) => e.boss)) completeStage();
  }

  // ---------- 절차적 그림: 이미지 파일 없이 캔버스 도형으로 그린다 ----------
  function line(x, y, toX, toY, color, width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(toX, toY); ctx.stroke(); }
  function oval(x, y, rx, ry, color, angle = 0) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2); ctx.fill(); }
  function path(points, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath(); ctx.fill();
  }
  function pine(x, baseY, h, color) {
    ctx.fillStyle = color;
    for (let tier = 0; tier < 3; tier++) {
      const top = baseY - h + tier * h * 0.27, width = h * (0.5 - tier * 0.11);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + width / 2, top + h * 0.5); ctx.lineTo(x - width / 2, top + h * 0.5); ctx.closePath(); ctx.fill();
    }
    ctx.fillRect(x - h * 0.035, baseY - h * 0.14, h * 0.07, h * 0.16);
  }
  function pineLayer(parallax, baseY, height, color, seed, spacing) {
    const offset = camera * parallax, first = Math.floor(offset / spacing);
    for (let i = first; i <= first + Math.ceil(W / spacing) + 1; i++) {
      const x = i * spacing - offset + hash(i + seed) * spacing * 0.6;
      pine(x, baseY + hash(i * 1.7 + seed) * 16, height * (0.72 + hash(i * 3.1 + seed) * 0.5), color);
    }
  }
  function ridge(parallax, baseY, amplitude, color) {
    const offset = camera * parallax;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 24; x += 24) {
      const wx = x + offset;
      ctx.lineTo(x, baseY - amplitude * (0.5 + 0.5 * Math.sin(wx * 0.0049) + 0.25 * Math.sin(wx * 0.0131 + 1.7)));
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function bushes(parallax, baseY, moss) {
    const spacing = 86, offset = camera * parallax, first = Math.floor(offset / spacing);
    for (let i = first; i <= first + Math.ceil(W / spacing) + 1; i++) {
      const x = i * spacing - offset + hash(i * 5.3) * 30, r = 24 + hash(i * 2.9) * 16;
      oval(x, baseY, r * 1.6, r, "#15332c");
      oval(x - r * 0.55, baseY - r * 0.3, r * 0.9, r * 0.78, "#1d4a3b");
      oval(x + r * 0.5, baseY - r * 0.22, r * 0.8, r * 0.68, "#225640");
      oval(x - r * 0.1, baseY - r * 0.58, r * 0.5, r * 0.32, moss + "aa");
    }
  }
  function weather(motion) {
    const kind = map.theme.weather;
    const rainy = kind === "rain" || kind === "fog";
    const wrap = (n, span) => ((n % span) + span) % span;
    const count = rainy ? [48, 34] : kind === "snow" ? [45, 31] : kind === "leaves" ? [16, 10] : [26, 16];
    const fall = rainy ? 215 : kind === "snow" ? 34 : kind === "leaves" ? 58 : 11;
    const drift = rainy ? -75 : kind === "snow" ? 21 : kind === "leaves" ? -115 : kind === "pollen" ? -15 : -6;
    ctx.save();
    for (let layer = 0; layer < 2; layer++) {
      const depth = layer === 0 ? 0.27 : 0.67, speed = layer === 0 ? 1 : 1.7;
      for (let i = 0; i < count[layer]; i++) {
        const seed = i * 97 + layer * 329;
        const y = wrap(seed + motion * speed * fall + elevation * depth, H + 25) - 12;
        const x = wrap(i * 137 + layer * 421 + motion * speed * drift - camera * depth + Math.sin(motion + i) * 10, W + 32) - 16;
        if (rainy) line(x, y, x - 6 * speed, y + 16 * speed, layer ? "#b5dcf561" : "#b5dcf535", layer ? 1.1 : 0.7);
        else if (kind === "snow") oval(x, y, (i % 5 ? 1.3 : 2.7) * speed, (i % 5 ? 1.3 : 2.7) * speed, layer ? "#f5fbffc2" : "#d5f5ff68");
        else if (kind === "leaves") oval(x, y, 4.2, 2.1, layer ? "#f0a050c8" : "#d9804a8c", motion * 2.2 + i);
        else if (kind === "pollen") oval(x, y, 1.6, 1.6, layer ? "#ffb055b0" : "#ffd98a70");
        else {
          ctx.globalAlpha = 0.22 + 0.33 * Math.abs(Math.sin(motion * 1.3 + i * 2));
          oval(x, y, i % 7 ? 1.3 : 2.7, i % 7 ? 1.3 : 2.7, "#ffeb9a");
          ctx.globalAlpha = 1;
        }
      }
    }
    if (kind === "fog") {
      const fog = ctx.createLinearGradient(0, H * 0.57, 0, H);
      fog.addColorStop(0, "#a5cee100"); fog.addColorStop(0.77, "#b7d9e52e"); fog.addColorStop(1, "#b7d9e508");
      ctx.fillStyle = fog; ctx.fillRect(0, H * 0.57, W, H * 0.43);
      for (let i = 0; i < 4; i++) {
        const x = wrap(i * 313 - camera * 0.28 - motion * 22, W + 210) - 105;
        oval(x, H * 0.77 + i * 20, 116, 12, "#a9d1df1c");
      }
    }
    ctx.restore();
  }
  function forest() {
    const [bright, shadeColor, dark] = map.theme.colors;
    const motion = reduced.matches ? 0 : time;
    const backdrop = stageArt[Math.max(1, game.level) - 1];
    if (ready(backdrop)) {
      // 그림 배경: 레벨이 나아갈수록 화면이 천천히 옆으로 움직인다
      const pan = clamp(camera / (WIDTH - W), 0, 1), bw = W * 1.08, bh = H * 1.08;
      ctx.drawImage(backdrop, -pan * (bw - W), -(bh - H) / 2, bw, bh);
      if (enemies.some((e) => e.boss && e.hp <= 2)) { ctx.fillStyle = "#44174b50"; ctx.fillRect(0, 0, W, H); }
      weather(motion);
      return;
    }
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, bright); sky.addColorStop(0.65, shadeColor); sky.addColorStop(1, dark);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ridge(0.06, H * 0.58, 80, shadeColor + "aa");
    pineLayer(0.2, H * 0.72, 120, dark + "c0", 7, 46);
    pineLayer(0.42, H * 0.84, 200, dark, 31, 110);
    if (enemies.some((e) => e.boss && e.hp <= 2)) { ctx.fillStyle = "#44174b50"; ctx.fillRect(0, 0, W, H); }
    for (let i = 0; i < 5; i++) {
      const x = ((120 + i * 208 - camera * 0.26 + Math.sin(motion * 0.43 + i) * 37 + 5000) % (W + 220)) - 90;
      path([[x, 0], [x + 53, 0], [x + 177, H - 70], [x + 93, H - 70]], bright + "1e");
    }
    bushes(0.66, H * 0.94, map.theme.moss);
    weather(motion);
  }
  function drawPlatform(t) {
    const wobble = t.collapse > 0 && !reduced.matches ? Math.sin(t.collapse * 65) * 2 : 0;
    const x = t.x + wobble, y = t.y, w = t.w;
    if (t.type === "ice") {
      const g = ctx.createLinearGradient(0, y, 0, y + 25);
      g.addColorStop(0, "#f2fdff"); g.addColorStop(1, "#4f88ab");
      ctx.fillStyle = g; ctx.fillRect(x, y, w, 25);
      ctx.fillStyle = "#ffffffa0"; ctx.fillRect(x + 3, y + 2, w - 6, 2);
      ctx.strokeStyle = "#a8e8ed80"; ctx.lineWidth = 1; ctx.beginPath();
      for (let gx = x + 9; gx < x + w; gx += 13) { ctx.moveTo(gx, y + 8); ctx.lineTo(gx + 4, y + 20); }
      ctx.stroke();
      return;
    }
    const rot = t.type === "rot";
    const g = ctx.createLinearGradient(0, y, 0, y + 25);
    g.addColorStop(0, rot ? "#8c6a52" : "#bc9462"); g.addColorStop(1, rot ? "#3d2c22" : "#5b412c");
    ctx.fillStyle = g; ctx.fillRect(x, y, w, 25);
    ctx.strokeStyle = rot ? "#2a1d16aa" : "#3d2a1c80"; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let gx = x + 6; gx < x + w; gx += 11) { ctx.moveTo(gx, y + 7); ctx.quadraticCurveTo(gx + 2, y + 15, gx + 1, y + 24); }
    ctx.stroke();
    ctx.fillStyle = rot ? "#5f6b3f" : map.theme.moss; ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = "#ffffff26"; ctx.fillRect(x, y + 5, w, 1);
    if (rot) { ctx.strokeStyle = "#2b1e18"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 27, y + 2); ctx.lineTo(x + 18, y + 15); ctx.lineTo(x + 26, y + 23); ctx.stroke(); }
  }
  function drawVine(l) {
    const wave = (y, phase) => l.x + Math.sin(y * 0.085 + phase) * 6;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#3f6a32"; ctx.lineWidth = 5; ctx.beginPath();
    for (let y = l.top; y <= l.bottom; y += 4) (y === l.top ? ctx.moveTo(wave(y, 0), y) : ctx.lineTo(wave(y, 0), y));
    ctx.stroke();
    ctx.strokeStyle = "#8cc86a"; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let y = l.top; y <= l.bottom; y += 4) (y === l.top ? ctx.moveTo(wave(y, 2.1), y) : ctx.lineTo(wave(y, 2.1), y));
    ctx.stroke();
    ctx.lineCap = "butt";
    for (let y = l.top + 12; y < l.bottom; y += 18) {
      const side = Math.round(y / 18) % 2 ? 1 : -1;
      oval(l.x + side * 11, y, 6.5, 2.8, map.theme.moss, side * 0.6);
    }
  }
  function drawResin(sap) {
    const g = ctx.createLinearGradient(0, sap.y - 12, 0, sap.y);
    g.addColorStop(0, "#ffd27acc"); g.addColorStop(1, "#c9822e");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sap.x + sap.w / 2, sap.y - 4, sap.w / 2, 7, 0, 0, Math.PI * 2); ctx.fill();
  }
  function drawSpring(s) {
    ctx.fillStyle = "#f3e2c2"; ctx.fillRect(s.x - 4, s.y - 13, 8, 13);
    const cap = ctx.createLinearGradient(0, s.y - 30, 0, s.y - 14);
    cap.addColorStop(0, "#ff9a7e"); cap.addColorStop(1, "#c63a2e");
    ctx.fillStyle = cap; ctx.beginPath(); ctx.ellipse(s.x, s.y - 15, 20, 12, 0, Math.PI, 0); ctx.fill();
    oval(s.x - 7, s.y - 22, 3, 2, "#fff3da"); oval(s.x + 6, s.y - 20, 2.2, 1.6, "#fff3da");
  }
  function drawFlag(x, y, reached) {
    line(x, y, x, y - 58, "#e3c685", 3);
    path([[x, y - 58], [x + 30, y - 50], [x, y - 40]], reached ? "#ffd26c" : "#796962");
    oval(x, y, 8, 4, "#3a2a1c");
  }
  function drawWall(w) {
    const g = ctx.createLinearGradient(w.x, 0, w.x + w.w, 0);
    g.addColorStop(0, "#8a6a4e"); g.addColorStop(1, "#55402f");
    ctx.fillStyle = g; ctx.fillRect(w.x, w.y, w.w, w.h);
    line(w.x + 15, w.y, w.x + 7, w.y + w.h, "#2a1c12", 3);
    line(w.x + 4, w.y + 30, w.x + 20, w.y + 38, "#2a1c12", 1.5);
  }
  // 도토리 자물쇠 문: 칸 8개가 도토리로 채워진다.
  function drawDoor() {
    const x = DOOR_X, y = GROUND, filled = Math.min(total, collected), open = collected >= total;
    ctx.fillStyle = "#3d2a1e"; ctx.fillRect(x - 6, y - 134, 38, 134);
    if (open) {
      const glow = ctx.createRadialGradient(x + 12, y - 60, 4, x + 12, y - 60, 78);
      glow.addColorStop(0, "#fff6c4"); glow.addColorStop(1, "#fff6c400");
      ctx.fillStyle = glow; ctx.fillRect(x - 70, y - 138, 150, 150);
      ctx.fillStyle = "#24180f"; ctx.fillRect(x + 3, y - 120, 22, 120);
      const panel = ctx.createLinearGradient(x - 12, 0, x, 0);
      panel.addColorStop(0, "#c28a52"); panel.addColorStop(1, "#8a5b33");
      ctx.fillStyle = panel; ctx.fillRect(x - 12, y - 120, 12, 120);
      return;
    }
    const g = ctx.createLinearGradient(x, 0, x + 26, 0);
    g.addColorStop(0, "#a06c44"); g.addColorStop(1, "#5a3b25");
    ctx.fillStyle = g; ctx.fillRect(x, y - 120, 26, 120);
    ctx.strokeStyle = "#2b1b12"; ctx.lineWidth = 2; ctx.strokeRect(x + 3, y - 117, 20, 114);
    for (let i = 0; i < total; i++) {
      const sx = x + 8 + (i % 2) * 10, sy = y - 100 + Math.floor(i / 2) * 22;
      if (i < filled) {
        oval(sx, sy + 1, 4, 5, "#e0a86a");
        ctx.fillStyle = "#5b3a1f"; ctx.beginPath(); ctx.ellipse(sx, sy - 3, 4.4, 2.4, 0, Math.PI, 0); ctx.fill();
      } else {
        oval(sx, sy, 4, 5, "#2b1b12");
      }
    }
    ctx.fillStyle = "#fff"; ctx.font = "bold 12px system-ui"; ctx.textAlign = "center";
    ctx.fillText("도토리 " + filled + "/" + total, x + 13, y - 134);
    ctx.textAlign = "left";
  }
  function drawGate() {
    const x = GATE_X, y = GROUND, final = game.level === stages.length;
    const boss = enemies.some((e) => e.boss);
    ctx.fillStyle = "#5a3c27";
    ctx.fillRect(x - 42, y - 150, 16, 150); ctx.fillRect(x + 26, y - 150, 16, 150);
    ctx.fillStyle = "#6e4a30"; ctx.beginPath(); ctx.ellipse(x, y - 150, 42, 24, 0, Math.PI, 0); ctx.fill();
    const portal = ctx.createRadialGradient(x, y - 70, 4, x, y - 70, 44);
    portal.addColorStop(0, boss ? "#56666f" : "#fff8c8");
    portal.addColorStop(1, boss ? "#56666f00" : "#ffd45c00");
    ctx.fillStyle = portal; ctx.fillRect(x - 44, y - 120, 88, 120);
    ctx.fillStyle = "#ffffffcc"; ctx.font = "bold 14px system-ui"; ctx.textAlign = "center";
    ctx.fillText(final ? (boss ? "부엉이가 막음" : "겨울 굴") : "나무 굴", x, y - 170);
    ctx.textAlign = "left";
  }
  function drawPinecone(x, y, scale = 1, angle = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    const g = ctx.createLinearGradient(-9, -12, 9, 12);
    g.addColorStop(0, "#c8905e"); g.addColorStop(1, "#5b3522");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#3b2216"; ctx.lineWidth = 1;
    for (let row = -2; row <= 2; row++) {
      const yy = row * 4.2, half = 8 - Math.abs(row) * 1.8;
      ctx.beginPath(); ctx.moveTo(-half, yy); ctx.quadraticCurveTo(0, yy + 3.4, half, yy); ctx.stroke();
    }
    ctx.fillStyle = "#5b3a1f"; ctx.fillRect(-1.5, -14, 3, 5);
    ctx.restore();
  }
  function drawAcorn(spot) {
    const y = spot.y + Math.sin(time * 2.6 + spot.x) * 2;
    if (spot.gold) {
      const glow = ctx.createRadialGradient(spot.x, y, 3, spot.x, y, 28);
      glow.addColorStop(0, "#ffdb66aa"); glow.addColorStop(1, "#ffd03300");
      ctx.fillStyle = glow; ctx.fillRect(spot.x - 28, y - 28, 56, 56);
    }
    const body = ctx.createLinearGradient(spot.x - 8, y - 6, spot.x + 8, y + 12);
    if (spot.gold) { body.addColorStop(0, "#fff3a0"); body.addColorStop(1, "#c98a1f"); }
    else { body.addColorStop(0, "#e0a86a"); body.addColorStop(1, "#8a5428"); }
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(spot.x, y + 3, 7.5, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = spot.gold ? "#a86f16" : "#5b3a1f";
    ctx.beginPath(); ctx.ellipse(spot.x, y - 5, 8.5, 4.6, 0, Math.PI, 0); ctx.fill();
    ctx.fillRect(spot.x - 1.2, y - 12, 2.4, 4);
    oval(spot.x - 2.5, y + 1, 1.6, 2.6, "#ffffff55");
  }
  function drawItem(item) {
    if (item.type === "pinecone") { drawPinecone(item.x, item.y + Math.sin(time * 4 + item.x) * 3, 1.05, Math.sin(time * 2 + item.x) * 0.2); return; }
    const y = item.y + Math.sin(time * 4 + item.x) * 3;
    if (drawArt(itemArt[item.type], item.x, y, 34)) return;
    const [, color, symbol] = itemStyle[item.type];
    const g = ctx.createRadialGradient(item.x - 3, y - 3, 2, item.x, y, 13);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.35, color); g.addColorStop(1, "#13272a");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(item.x, y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#0d1c1f"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#1d2b2a"; ctx.font = "bold 13px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(symbol, item.x, y + 0.5);
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  }
  function drawHazard(h) {
    if (h.honey) { oval(h.x, h.y, 5, 9, "#ffae38"); oval(h.x - 1, h.y - 3, 1.4, 2, "#ffefb1"); return; }
    if (h.icicle) {
      if (h.warning > 0) {
        oval(h.x, h.y, 11, 11, "#a22d40");
        ctx.fillStyle = "#fff"; ctx.font = "bold 14px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("!", h.x, h.y + 0.5);
        ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
      } else {
        path([[h.x - 8, h.y - 14], [h.x + 7, h.y - 14], [h.x + 1, h.y + 17]], "#b2ebff");
        path([[h.x, h.y - 13], [h.x + 7, h.y - 14], [h.x + 1, h.y + 17]], "#4595c9");
      }
      return;
    }
    if (h.feather) {
      path([[h.x - 12, h.y + 10], [h.x + 1, h.y - 9], [h.x + 10, h.y - 12], [h.x + 5, h.y + 1]], h.returns ? "#ffee9a" : "#e2b08a");
      line(h.x - 10, h.y + 10, h.x + 7, h.y - 9, "#935147", 1.5);
      return;
    }
    // 굴러오는 통나무 (그림 파일이 있으면 가시 통나무 그림으로)
    if (drawArt(logArt, h.x, h.y, 28)) return;
    const g = ctx.createLinearGradient(0, h.y - 8, 0, h.y + 8);
    g.addColorStop(0, "#b07a4a"); g.addColorStop(1, "#5e3b22");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(h.x, h.y, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
    oval(h.x + 14, h.y, 3.5, 7, "#e0b07a");
    ctx.strokeStyle = "#6f4526"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(h.x + 13, h.y, 5, 4, 0, 0, Math.PI * 2); ctx.stroke();
  }
  function drawCritter(e, frozen) {
    const flip = e.vx < 0 && e.type !== "spider";
    const walking = !frozen && !(e.rest > 0) && Math.abs(e.vx) > 0;
    const stunned = e.type === "beetle" && e.stun > 0;
    const legSwing = walking ? Math.sin(time * (e.charging ? 22 : 14)) : 0;
    ctx.save(); ctx.translate(e.x, e.y); if (flip) ctx.scale(-1, 1);
    if (stunned) ctx.rotate(Math.PI);
    if (e.type === "beetle") {
      ctx.strokeStyle = "#2b2232"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) { const s = legSwing * (i % 2 ? 1 : -1) * 2.2; ctx.beginPath(); ctx.moveTo(-6 + i * 6, 1); ctx.lineTo(-7 + i * 6 + s, 9); ctx.stroke(); }
      ctx.lineCap = "butt";
      const shell = ctx.createLinearGradient(0, -14, 0, 2); shell.addColorStop(0, "#5b8fb8"); shell.addColorStop(1, "#1d3b57");
      ctx.fillStyle = shell; ctx.beginPath(); ctx.ellipse(0, -4, 14, 10, 0, Math.PI, 0); ctx.fill();
      oval(0, -2, 14, 6, "#2c2638");
      oval(-3, -9, 4, 2, "#9fd4f0");
      ctx.strokeStyle = "#16283a"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, -4); ctx.stroke();
      oval(12, -2, 4.4, 4.2, "#2a2230"); oval(13.5, -3.2, 1.2, 1.2, "#ffffff");
    } else if (e.type === "hedgehog") {
      ctx.strokeStyle = "#5f3d2a"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 2; i++) { const s = legSwing * (i ? 1 : -1) * 2; ctx.beginPath(); ctx.moveTo(-4 + i * 8, 4); ctx.lineTo(-5 + i * 8 + s, 11); ctx.stroke(); }
      ctx.lineCap = "butt";
      for (let k = -3; k <= 3; k++) { const cx = k * 3.6 - 1; path([[cx - 3, -8], [cx + 0.4, -18 + Math.abs(k) * 0.8], [cx + 3, -8]], "#5f3d2a"); }
      oval(0, -4, 13, 9, "#8b5b3f");
      oval(10, -1, 6, 6, "#c49770"); oval(15, -1.5, 2.2, 2, "#2a2230"); oval(11, -4, 1.5, 1.5, "#1a1a1a");
    } else {
      ctx.strokeStyle = "#3b2f47"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 4; i++) {
        const s = legSwing * (i % 2 ? 1 : -1) * 2;
        ctx.beginPath(); ctx.moveTo(-2 + i * 2.5, -4); ctx.lineTo(-7 + i * 4.2, 6 + s); ctx.lineTo(-10 + i * 5, 12 + s * 0.5); ctx.stroke();
      }
      ctx.lineCap = "butt";
      oval(-7, -5, 7, 6, "#4a3c58"); oval(0, -6, 8, 7, "#715c7a"); oval(-1.5, -8.5, 2.5, 1.6, "#b9a4c9");
      oval(3.3, -8, 2, 2, "#ffffff"); oval(5.6, -6.6, 2, 2, "#ffffff"); oval(4, -8, 1, 1, "#111111");
    }
    ctx.restore();
  }
  // 딱정벌레·멧돼지는 왼쪽을 보는 그림이라 오른쪽으로 갈 때 뒤집는다. 덩굴은 뒤집지 않는다.
  function drawCritterArt(e) {
    return drawArt(enemyArt[e.type], e.x, e.y - 1, e.type === "spider" ? 46 : 36, e.type !== "spider" && e.vx > 0);
  }
  function drawEnemy(e) {
    if (e.type === "bee") {
      if (drawArt(enemyArt.bee, e.x, e.y, 42)) return;
      const wing = reduced.matches || powers.frost || e.stun ? 4 : 4 + 3 * Math.abs(Math.sin(time * 37));
      oval(e.x - 5, e.y - 8, 9, wing, "#e5f8ffcf", -0.42);
      oval(e.x + 3, e.y - 9, 8, wing, "#d2edffdc", 0.37);
      oval(e.x, e.y, 13, 7, powers.frost ? "#a4eaff" : "#f7bb48");
      for (const stripe of [-6, 0, 5]) oval(e.x + stripe, e.y, 1.7, 6, "#674439");
      oval(e.x + 9, e.y - 2, 2.2, 2.1, "#171b20");
      return;
    }
    if (e.type === "owl") {
      const flap = reduced.matches ? 0 : Math.sin(time * 8) * 9;
      if (!drawArt(enemyArt.owl, e.x, e.y, 70)) {
        oval(e.x - 27, e.y - 5, 31, 11, "#8e543a", 0.39 + flap * 0.018); oval(e.x + 27, e.y - 5, 31, 11, "#8e543a", -0.39 - flap * 0.018);
        oval(e.x, e.y, 19, 24, "#ae7250"); oval(e.x, e.y - 5, 16, 14, "#e2bc86");
        for (const side of [-1, 1]) { oval(e.x + 6 * side, e.y - 8, 5, 5, "#ffd785"); oval(e.x + 6 * side, e.y - 8, 2, 2, "#2b2431"); }
      }
      if (e.boss) {
        if (e.hp <= 2 && !e.stun) { oval(e.x - 7, e.y - 8, 2.5, 2.5, "#ff563c"); oval(e.x + 7, e.y - 8, 2.5, 2.5, "#ff563c"); }
        if (e.stun) {
          for (let i = 0; i < 3; i++) { const angle = time * 7 + (Math.PI * 2 / 3) * i; oval(e.x + Math.cos(angle) * 20, e.y - 30 + Math.sin(angle) * 5, 3, 2, "#ffe17a"); }
        }
        if (e.dive?.warning > 0) {
          const x = clamp(e.dive.endX, camera + 22, camera + W - 22);
          oval(x, 88 + (HEIGHT - H), 13, 13, "#ae3029");
          ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold 17px system-ui"; ctx.fillText("!", x, 94 + (HEIGHT - H)); ctx.textAlign = "left";
        }
        ctx.fillStyle = "#372c3d"; ctx.fillRect(e.x - 31, e.y - 39, 62, 5);
        ctx.fillStyle = "#ff9b6d"; ctx.fillRect(e.x - 31, e.y - 39, (62 * e.hp) / 4, 5);
      }
      return;
    }
    const frozen = powers.frost || e.stun > 0;
    if (frozen) {
      // 얼음·기절 표시는 네모 상자 대신 둥근 빛으로 그리고, 그림보다 먼저 깔아 그림 색을 가리지 않게 한다.
      const tint = powers.frost ? "#a4eaff" : "#ffde82", center = e.y - 8;
      const aura = ctx.createRadialGradient(e.x, center, 2, e.x, center, 27);
      aura.addColorStop(0, tint + "8a"); aura.addColorStop(0.6, tint + "38"); aura.addColorStop(1, tint + "00");
      ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(e.x, center, 27, 0, Math.PI * 2); ctx.fill();
    }
    if (!drawCritterArt(e, frozen)) drawCritter(e, frozen);
  }
  function legPositions(pose, phase) {
    const hips = { nearFront: [6, 3], farFront: [4, 2], nearBack: [-6, 4], farBack: [-8, 3.5] };
    const offsets = { nearFront: 0, farFront: Math.PI, nearBack: 0.6 * Math.PI, farBack: 1.6 * Math.PI };
    const out = {};
    for (const name of Object.keys(hips)) {
      const [hx, hy] = hips[name], front = name.endsWith("Front"), theta = phase + offsets[name];
      let fx, fy;
      if (pose === "run") {
        fx = hx + Math.sin(theta) * 9.5;
        fy = 19.5 - Math.max(0, Math.cos(theta)) * 7;
      } else if (pose === "air") {
        fx = hx + (front ? 5 : -7); fy = front ? 14 : 17;
      } else if (pose === "climb") {
        fx = hx + (front ? 2 : -2);
        fy = hy + (front ? -6 : -1) + Math.sin(phase + (front ? 0 : Math.PI)) * 3.2;
      } else {
        fx = hx + (front ? 1 : -1); fy = 19;
      }
      out[name] = [hx, hy, fx, fy];
    }
    return out;
  }
  function drawLeg(leg, color) {
    const [hx, hy, fx, fy] = leg;
    ctx.strokeStyle = color; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo((hx + fx) / 2 + (fx < hx ? -1 : 1) * 0.8, (hy + fy) / 2); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.lineCap = "butt";
    oval(fx + 1.2, fy + 0.6, 2.6, 1.8, color);
  }
  function drawTail(pose, phase) {
    const sway = pose === "run" ? Math.sin(phase * 0.5) * 3.2 : pose === "air" ? -4 : Math.sin(time * 2.2) * 1.6;
    const lift = pose === "air" ? -10 : 0;
    const tip = [-30, -14 + lift + sway * 0.6], ctrl = [-22, -4 + lift + sway];
    ctx.lineCap = "round";
    ctx.strokeStyle = "#8f4a24"; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(-8, -1); ctx.quadraticCurveTo(ctrl[0], ctrl[1], tip[0], tip[1]); ctx.stroke();
    ctx.strokeStyle = "#dd8446"; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-8, -1); ctx.quadraticCurveTo(ctrl[0], ctrl[1], tip[0], tip[1]); ctx.stroke();
    ctx.strokeStyle = "#f3bb7c"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-9, -3); ctx.quadraticCurveTo(ctrl[0] + 1, ctrl[1] - 2, tip[0] + 1, tip[1] - 2); ctx.stroke();
    ctx.lineCap = "butt";
  }
  // 표정: 평온·기쁨·신남·충격·결의·걱정·공포. 게임 상태에 따라 바뀐다.
  function squirrelMood() {
    if (p.immune > 1.2) return "surprised";                  // 맞았거나 되살아난 직후
    if (fever()) return "excited";                           // 연속 채집 피버
    if (time - lastCollected < 0.5) return "happy";          // 방금 도토리를 모았다
    if (p.throwing > 0) return "determined";                 // 솔방울을 던졌다
    if (!standing && !ladder && p.vy > 380) return "scared"; // 높은 곳에서 떨어지는 중
    if (timer < 20) return "worried";                        // 겨울이 가까워졌다
    return "calm";
  }
  function drawFace(mood) {
    const ink = "#1b1f24", mouthInk = "#4a1d1a";
    oval(19.4, -7.2, 1.3, 1.1, "#3b2a25");                   // 코
    oval(13.5, -5.4, 2.4, 1.4, mood === "happy" || mood === "excited" ? "#ff9e8acc" : "#ffb89a99"); // 볼
    if (mood === "happy") {
      ctx.strokeStyle = ink; ctx.lineWidth = 1.2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(15.3, -9.4, 1.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.lineCap = "butt";
    } else if (mood === "determined") {
      oval(15.2, -9.9, 1.9, 1.05, ink);
      ctx.strokeStyle = "#4a2f1d"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(13.2, -11.6); ctx.lineTo(17.2, -10.9); ctx.stroke();
    } else if (mood === "surprised" || mood === "scared") {
      oval(15.2, -10, 2.5, 2.7, "#ffffff"); oval(15.6, -10, 1.25, 1.5, ink); oval(16.1, -10.6, 0.5, 0.5, "#ffffff");
    } else {
      oval(15.2, -10, 1.9, 2.3, ink); oval(15.8, -10.8, 0.7, 0.7, "#ffffff");
    }
    // 입
    if (mood === "happy" || mood === "excited") {
      ctx.fillStyle = mouthInk; ctx.beginPath(); ctx.arc(17.4, -4.6, 2.1, 0, Math.PI); ctx.fill();
    } else if (mood === "surprised") {
      oval(17.4, -4.2, 1.3, 1.5, mouthInk);
    } else if (mood === "scared") {
      oval(17.4, -4.2, 1.6, 2, mouthInk);
    } else if (mood === "worried") {
      ctx.strokeStyle = mouthInk; ctx.lineWidth = 1.1; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(17.6, -1.6, 2.2, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.lineCap = "butt";
    } else if (mood === "determined") {
      ctx.strokeStyle = mouthInk; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(16.2, -4.2); ctx.lineTo(18.8, -4.2); ctx.stroke();
    } else {
      ctx.strokeStyle = mouthInk; ctx.lineWidth = 1; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(17.6, -4.8, 1.9, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); ctx.lineCap = "butt";
    }
    // 땀방울: 걱정과 공포
    if (mood === "worried" || mood === "scared") path([[21.4, -16], [22.8, -12.6], [20, -12.6]], "#9fd8ff");
  }
  // 달리기 그림 프레임 고르기: 걸음 위상에 따라 12장을 돌려 쓴다
  function cycleIndex(phase, count) {
    const turn = Math.PI * 2, cycle = ((phase % turn) + turn) % turn;
    return Math.floor((cycle / turn) * count) % count;
  }
  // 그림 파일 다람쥐: 달리기·점프·대기·던지기 중 지금 상황의 그림을 그린다. 그림이 없으면 false.
  function drawSquirrelArt() {
    const running = standing && !ladder && Math.abs(p.vx) > 20;
    const airborne = !standing && !ladder;
    let frame;
    if (p.throwing > 0) frame = poseArt.attack;
    else if (ladder || running) frame = runArt[cycleIndex(p.gait, runArt.length)];
    else if (airborne) frame = p.vy > 120 ? poseArt.jump_fall : poseArt.jump_up;
    else frame = poseArt.idle;
    if (!ready(frame)) return false;
    const squash = p.squash > 0 ? p.squash : 0;
    const lean = running ? clamp(Math.abs(p.vx) / walk, 0, 1) * 0.05 : airborne ? clamp(p.vy / 2600, -0.1, 0.1) : 0;
    const bob = running ? -Math.abs(Math.sin(p.gait)) * 1.8 : airborne ? 0 : Math.sin(time * 3.1) * 0.5;
    const s = SQ_SCALE;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.scale(p.face * (1 + squash * 0.8), 1 - squash * 0.9);
    const k = s / 0.38; // 예전 배율 대비 키운 비율: 빛 고리와 그림자도 같이 키운다
    if (fever()) oval(0, -28 * k, 30 * k, 30 * k, `hsla(${(time * 240) % 360},100%,70%,.34)`);
    if (powers.gold || fever() || shield || powers.magnet) oval(0, -28 * k, 26 * k, 26 * k, powers.gold || fever() ? "#ffdf4659" : shield ? "#e0f5ff48" : "#baf57432");
    if (p.immune > 0 && !reduced.matches) ctx.globalAlpha = 0.48 + 0.52 * Math.abs(Math.cos(p.immune * 19));
    ctx.rotate(lean);
    // 어두운 테두리 그림자: 숲 배경 위에서 다람쥐 윤곽이 잘 보이도록
    ctx.shadowColor = "#0a1d14b8"; ctx.shadowBlur = 9 * k;
    ctx.drawImage(frame, -(SQ_W / 2) * s, -(SQ_H - 4) * s, SQ_W * s, SQ_H * s);
    ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
    if (powers.wings) {
      ctx.save(); ctx.translate(0, -(SQ_H - 4) * s * 0.95); ctx.rotate(reduced.matches ? 0 : time * 12);
      oval(-7, 0, 6, 2.4, "#fff1c9"); oval(7, 0, 6, 2.4, "#fff1c9");
      ctx.restore();
    }
    ctx.restore();
    // 빠르게 달릴 때 몸 뒤로 나는 바람 줄 (월드 좌표)
    if (running && Math.abs(p.vx) > 190 && !reduced.matches) {
      ctx.save(); ctx.strokeStyle = "#ffffff70"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const y = p.y - 26 + i * 9 + Math.sin(p.gait + i) * 1.2, x = p.x - p.face * (18 + i * 6);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.face * (13 + i * 5), y); ctx.stroke();
      }
      ctx.restore();
    }
    return true;
  }
  // 왼쪽 위 얼굴 그림: 다람쥐의 지금 표정(기쁨, 공포 등)을 보여 준다.
  function drawPortrait() {
    const img = moodArt[squirrelMood()];
    if (!ready(img)) return;
    const box = 66, x = 12, y = 12;
    ctx.save();
    ctx.fillStyle = "#141a22a6"; ctx.fillRect(x, y, box, box);
    ctx.strokeStyle = "#ffffff59"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, box - 2, box - 2);
    const h = box - 10, w = h * img.naturalWidth / img.naturalHeight;
    ctx.drawImage(img, x + (box - w) / 2, y + 5, w, h);
    ctx.restore();
  }
  function drawSquirrel() {
    const running = standing && !ladder && Math.abs(p.vx) > 20;
    const airborne = !standing && !ladder;
    const climbing = !!ladder;
    const squash = p.squash > 0 ? p.squash : 0;
    const phase = p.gait;
    // 몸은 이미 진행 방향으로 뒤집혀 있으므로, 달릴 때는 방향과 상관없이 항상 앞으로 숙인다.
    const lean = running ? clamp(Math.abs(p.vx) / walk, 0, 1) * 0.12 : airborne ? clamp(p.vy / 2200, -0.22, 0.22) : 0;
    const bob = running ? -Math.abs(Math.sin(phase)) * 3.4 : airborne ? 0 : Math.sin(time * 3.1) * 0.6;
    const pose = climbing ? "climb" : airborne ? "air" : running ? "run" : "idle";
    ctx.save();
    ctx.translate(p.x, p.y - 20 + bob);
    ctx.scale(p.face * (1 + squash * 0.8), 1 - squash * 0.9);
    if (fever()) oval(0, 0, 31, 31, `hsla(${(time * 240) % 360},100%,70%,.34)`);
    if (powers.gold || fever() || shield || powers.magnet) oval(0, 0, 27, 27, powers.gold || fever() ? "#ffdf4659" : shield ? "#e0f5ff48" : "#baf57432");
    if (p.immune > 0 && !reduced.matches) ctx.globalAlpha = 0.48 + 0.52 * Math.abs(Math.cos(p.immune * 19));
    ctx.rotate(lean);
    const legs = legPositions(pose, phase);
    drawLeg(legs.farBack, "#7a3c1f");
    drawLeg(legs.farFront, "#7a3c1f");
    drawTail(pose, phase);
    const body = ctx.createLinearGradient(0, -10, 0, 9);
    body.addColorStop(0, "#f2a060"); body.addColorStop(1, "#a25a2b");
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, -2, 12.5, 8.8, 0, 0, Math.PI * 2); ctx.fill();
    // 가죽 재킷: 등과 옆구리를 덮고, 앞가슴은 열어 둔다
    const jacket = ctx.createLinearGradient(0, -11, 0, 7);
    jacket.addColorStop(0, "#7a5233"); jacket.addColorStop(1, "#3a2517");
    ctx.fillStyle = jacket; ctx.beginPath();
    ctx.moveTo(-1.5, -10.5); ctx.quadraticCurveTo(-8, -9.6, -11.2, -5.6); ctx.quadraticCurveTo(-12.8, -2, -11.8, 2.4);
    ctx.quadraticCurveTo(-10.6, 6.4, -5.4, 6.9); ctx.quadraticCurveTo(-2.4, 7.4, -1.2, 5.6);
    ctx.quadraticCurveTo(-2.9, 1.5, -1.5, -10.5); ctx.closePath(); ctx.fill();
    oval(1.5, 3, 8, 4.6, "#f6d6a2");
    // 허리띠와 황동 버클
    ctx.fillStyle = "#2a1a10"; ctx.fillRect(-12.2, 1.2, 22, 2.4);
    ctx.fillStyle = "#e0b255"; ctx.fillRect(-2.4, 0.6, 3.6, 4);
    ctx.fillStyle = "#3a2518"; ctx.fillRect(-1.4, 1.6, 1.6, 2);
    drawLeg(legs.nearBack, "#a85a2c");
    drawLeg(legs.nearFront, "#b8652f");
    // 허리 주머니 두 개 (뒤쪽은 어둡게)
    ctx.fillStyle = "#2e1d13"; ctx.fillRect(-4.6, 4.4, 4.8, 6);
    ctx.fillStyle = "#4a2f1d"; ctx.fillRect(-10.6, 3.6, 6, 6.6);
    ctx.fillStyle = "#6b4529"; ctx.fillRect(-10.6, 3.6, 6, 2.2);
    oval(-7.6, 5.6, 0.9, 0.9, "#e0b255");
    // 앞 팔: 가죽 소매와 털 달린 손. 솔방울은 이 손에 쥔다.
    ctx.lineCap = "round";
    ctx.strokeStyle = "#4a2f1d"; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(9.4, 1.6); ctx.stroke();
    ctx.strokeStyle = "#d27a3e"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9.4, 1.6); ctx.lineTo(11.2, 3); ctx.stroke();
    ctx.lineCap = "butt";
    oval(11.6, 3.2, 1.9, 1.7, "#d27a3e");
    const head = ctx.createRadialGradient(10, -12, 1, 12, -9, 8.5);
    head.addColorStop(0, "#ffd09a"); head.addColorStop(1, "#c06a34");
    ctx.fillStyle = head; ctx.beginPath(); ctx.arc(12, -9, 7.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#b8643a"; ctx.beginPath(); ctx.moveTo(7.5, -14.5); ctx.lineTo(8.8, -21); ctx.lineTo(12.5, -15.2); ctx.fill();
    // 고글: 가죽 머리띠와 황동 테두리의 파란 렌즈 두 개
    ctx.strokeStyle = "#4a2f1d"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(4.8, -13.4); ctx.quadraticCurveTo(12, -19.4, 19.6, -13); ctx.stroke();
    ctx.lineCap = "butt";
    oval(8.4, -13.8, 2.6, 2.6, "#2a5f7e");
    ctx.strokeStyle = "#d8a94b"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(8.4, -13.8, 2.6, 0, Math.PI * 2); ctx.stroke();
    const lens = ctx.createRadialGradient(13.4, -14.6, 0.6, 13.4, -14.6, 3.2);
    lens.addColorStop(0, "#eefcff"); lens.addColorStop(0.45, "#7fd3ff"); lens.addColorStop(1, "#1f5f8f");
    ctx.fillStyle = lens; ctx.beginPath(); ctx.arc(13.4, -14.6, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#d8a94b"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(13.4, -14.6, 3.2, 0, Math.PI * 2); ctx.stroke();
    drawFace(squirrelMood());
    if (ammo > 0) drawPinecone(12.6, 2.6, 0.42, 0.3);
    if (p.throwing > 0) line(7, 3, 21, 1, "#d18450", 4.5);
    if (powers.wings) {
      ctx.save(); ctx.translate(0, -27); ctx.rotate(reduced.matches ? 0 : time * 12);
      oval(-7, 0, 6, 2.4, "#fff1c9"); oval(7, 0, 6, 2.4, "#fff1c9");
      ctx.restore();
    }
    ctx.restore();
    // 빠르게 달릴 때 몸 뒤로 나는 바람 줄: 몸의 변환 밖, 월드 좌표로 그린다.
    if (running && Math.abs(p.vx) > 190 && !reduced.matches) {
      ctx.save(); ctx.strokeStyle = "#ffffff70"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const y = p.y - 30 + i * 10 + Math.sin(p.gait + i) * 1.2, x = p.x - p.face * (20 + i * 6);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.face * (14 + i * 5), y); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0 && !reduced.matches) ctx.translate((Math.random() - 0.5) * shake * 2.4, (Math.random() - 0.5) * shake * 2.4);
    forest();
    ctx.save();
    ctx.translate(-camera, -(HEIGHT - H));
    const visible = (x) => x >= camera - 85 && x <= camera + W + 85;
    for (let i = 0; i < platforms.length; i++) {
      const tile = platforms[i], next = platforms[i + 1];
      if (tile.gone) continue;
      const merge = tile.type === "wood" && next?.type === "wood" && tile.y === next.y && tile.x + TILE === next.x && !next.gone;
      if (visible(tile.x) || (merge && visible(next.x))) drawPlatform(merge ? { ...tile, w: TILE * 2 } : tile);
      if (merge) i++;
    }
    for (const l of map.ladders) if (visible(l.x)) drawVine(l);
    for (const sap of map.resin) if (visible(sap.x)) drawResin(sap);
    if (game.level === 2 && visible(updraftX)) {
      for (let i = 0; i < 9; i++) {
        const y = GROUND - ((i * 37 + (reduced.matches ? 0 : time * 72)) % 270);
        const x = updraftX + Math.sin(y * 0.045) * 31;
        line(x, y, x + 9, y - 7, "#e0ffcd95", 2);
      }
    }
    for (const spring of map.springs) if (visible(spring.x)) drawSpring(spring);
    map.checkpoints.forEach((flag, index) => { if (visible(flag.x)) drawFlag(flag.x, flag.y, checkpointIndex > index); });
    if (wall && visible(wall.x)) drawWall(wall);
    if (visible(DOOR_X)) drawDoor();
    if (visible(GATE_X)) drawGate();
    for (const spot of acornSpots) if (visible(spot.x) && (!spot.hidden || powers.lantern)) drawAcorn(spot);
    for (const item of items) if (visible(item.x)) drawItem(item);
    for (const e of enemies) if (visible(e.x)) drawEnemy(e);
    for (const shot of shots) if (visible(shot.x)) drawPinecone(shot.x, shot.y, 0.9, shot.spin + time * 9);
    for (const h of [...falling, ...rolls]) if (visible(h.x)) drawHazard(h);
    for (const d of dust) {
      const k = Math.max(0, d.life / d.max);
      ctx.globalAlpha = k * 0.55; oval(d.x, d.y, 2.5 + (1 - k) * 3, 1.8 + (1 - k) * 1.6, "#e8d3ac");
    }
    ctx.globalAlpha = 1;
    for (const f of particles) {
      for (let i = 0; i < 7; i++) {
        const r = 5 + (0.52 - f.life) * 41;
        ctx.globalAlpha = Math.max(0, f.life / 0.52);
        oval(f.x + Math.cos(i * 0.9) * r, f.y + Math.sin(i * 0.9) * r, 2, 2, f.color);
      }
    }
    for (const t of trail) { ctx.globalAlpha = (t.life / t.max) * 0.8; oval(t.x, t.y, 3 + (6 * t.life) / t.max, 3 + (6 * t.life) / t.max, t.color); }
    ctx.globalAlpha = 1;
    if (!drawSquirrelArt()) drawSquirrel();
    ctx.font = "900 15px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineWidth = 4; ctx.strokeStyle = "#16222acc";
    for (const t of texts) { ctx.globalAlpha = Math.min(1, t.life / 0.25); ctx.strokeText(t.text, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y); }
    ctx.globalAlpha = 1; ctx.textAlign = "left";
    ctx.restore();
    if (map.theme.weather === "fog") {
      const vignette = ctx.createRadialGradient(p.x - camera, p.y - 22 - (HEIGHT - H), powers.lantern ? 143 : 64, p.x - camera, p.y - 22 - (HEIGHT - H), powers.lantern ? 355 : 210);
      vignette.addColorStop(0, "#10142a00"); vignette.addColorStop(1, "#10142abb");
      ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
    }
    drawPortrait();
    ctx.restore();
    if (resultUntil && performance.now() >= resultUntil) { results.hidden = true; resultUntil = 0; }
    const active = [...Object.keys(powers), ...(shield ? ["shield"] : [])];
    if (powerMeter.dataset.active !== active.join(",")) {
      powerMeter.dataset.active = active.join(",");
      powerMeter.replaceChildren(...active.map((key) => {
        const el = document.createElement("span");
        el.dataset.power = key; el.textContent = icons[key];
        return el;
      }));
    }
    for (const el of powerMeter.children) {
      const key = el.dataset.power;
      const remaining = key === "shield" ? 1 : powers[key] / powerDuration[key];
      el.style.setProperty("--remaining", remaining);
      el.title = key === "shield" ? "나뭇잎 방패 1회" : label(key) + " " + Math.ceil(powers[key]) + "초";
    }
    metric("objective", Math.min(collected, total) + "/" + total);
    metric("tower-clock", Math.floor(timer / 60) + ":" + String(Math.floor(timer % 60)).padStart(2, "0"));
    metric("tower-acorns", ammo);
    metric("tower-stars", gold + "/3");
    metric("tower-name", map.theme.season + " · " + map.theme.name);
    if (!finish) metric("tower-effects", hint());
  }

  function hint() {
    const status = [];
    if (combo > 1 && time - lastCollected <= 3.5) status.push(combo + "콤보");
    if (sapSlow > 0) status.push("벌꿀에 끈적임");
    if (shield) status.push("나뭇잎 방패");
    for (const key of Object.keys(powers)) status.push(label(key) + " " + Math.ceil(powers[key]) + "초");
    if (status.length) return status.join(" · ");
    if (collected < total) return "도토리 " + (total - collected) + "개를 더 모으면 자물쇠 문이 열립니다";
    if (p.x < DOOR_X) return "자물쇠가 열렸습니다. 문을 지나세요";
    const bossAlive = enemies.some((e) => e.boss);
    if (bossAlive && p.x > GATE_X - 420) return "부엉이 대장을 솔방울로 맞히거나 밟으세요";
    if (p.x < GATE_X - 12) return "장애물을 피해 나무 굴로 가세요";
    if (bossAlive) return "부엉이 대장을 솔방울로 맞히거나 밟으세요";
    return "나무 굴에 도착했습니다";
  }

  game.attach({
    simulationStep: 1 / 60, actionKeys: ["KeyZ"], levelCount: stages.length,
    setup, respawn, update, draw,
    selected: () => Number(selectedStage.value) || 1,
    unlock(next) { if (next > unlocked) { unlocked = next; game.save("unlocked", next); stageChoices(next); } },
    press(key) { if (key === "Space") jump(); if (key === "KeyZ") toss(); }
  });
})();
