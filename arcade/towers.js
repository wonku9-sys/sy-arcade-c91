"use strict";
// 토리의 모험 · 로그라이트 (Tori's Adventure)
// 이야기: 가을 끝 폭풍에 다람이의 겨울 식량 창고가 무너져 도토리가 나무 곳곳에 흩어졌다.
//         다람이는 나무 탑의 6단계를 오르며 도토리를 모아 꼭대기의 겨울 굴로 옮긴다.
// 로그라이트 규칙
//   판: 6단계를 오른다. 단계마다 길과 장애물을 조각처럼 이어 붙여 만들고, 조합은 판마다 무작위다.
//   단계: 도토리 8개를 채우면 자물쇠 문이 열린다. 나무 굴에 닿으면 단계를 깬다.
//   축복: 단계를 깰 때마다 축복 카드 3장 중 하나를 고른다. 고른 능력은 판이 끝날 때까지 간다.
//   목숨: 3개. 죽으면 그 단계의 마지막 나무 표식에서 다시 시작하고, 0이 되면 판이 끝난다.
//   겨울까지: 단계마다 시간이 있다. 0이 되면 겨울이 와서 목숨을 잃는다. 황금 도토리는 시간을 늘린다.
//   꼭대기: 6단계의 나무 굴은 부엉이 대장이 막고 있다. 쓰러뜨려야 판을 이긴다.

const SquirrelTower = (() => {
  const TILE = 48, ROWS = 12, HEIGHT = TILE * ROWS, MAX_COLS = 240;
  const GROUND_ROW = 11, MID_ROW = 9, TOP_ROW = 7;
  const GROUND = GROUND_ROW * TILE, MIDDLE = MID_ROW * TILE, TOP = TOP_ROW * TILE;
  const FLOORS = 6, LOCK_SLOTS = 8, MID_COUNT = 5, POST_COUNT = 2;
  // 뱀은 실제 그림이 준비될 때까지 꺼 둔다 (코드는 준비되어 있다)
  const SNAKE_ENABLED = false;
  // 단계 = 계절. 아래(봄)에서 위(겨울)로 갈수록 추워진다. 6단계 판은 계절 8개 중 6개를 쓴다.
  const THEME_ORDER = [0, 1, 2, 3, 5, 7];
  const stages = [
    { season: "봄", name: "아침 이슬 숲길", colors: ["#a2e0b8", "#4b9b72", "#1f5a4b"], moss: "#9ccf6a", weather: "dew" },
    { season: "초여름", name: "덩굴 다리", colors: ["#b3e2a4", "#5aa264", "#245c3d"], moss: "#b1d863", weather: "sun" },
    { season: "한여름", name: "꿀벌 나무", colors: ["#f7d487", "#d08f45", "#6b4a2a"], moss: "#d9b24f", weather: "pollen" },
    { season: "초가을", name: "바람 부는 요새", colors: ["#d3bc8a", "#837a52", "#3a3e34"], moss: "#a6a863", weather: "rain", storm: true, bg: "stage4_clean" },
    { season: "늦가을", name: "안개 낀 습지", colors: ["#9ab9b3", "#4f6e6c", "#263b41"], moss: "#86b596", weather: "fog" },
    { season: "늦가을", name: "낙엽 바람 협곡", colors: ["#eeaa70", "#b25a3c", "#4e2a2e"], moss: "#d58a45", weather: "leaves", canyon: true },
    { season: "초겨울", name: "첫눈 얼음 탑", colors: ["#c8eef8", "#72a5cc", "#2e4a70"], moss: "#dcf6ff", weather: "snow", ice: true },
    { season: "겨울", name: "세계수 꼭대기", colors: ["#eef7ff", "#97bddf", "#33507a"], moss: "#fff3c4", weather: "snow", ice: true }
  ];

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (random, list) => list[Math.floor(random() * list.length)];
  const DOOR = { door: true }; // 단계 가운데에 놓이는 자물쇠 문 표식

  // 조각(chunk): 가로 몇 칸짜리 구간인지와 어디에 무엇을 놓을지. 각 조각은 발판(땅)에서 시작해 발판에서 끝난다.
  // zone: mid = 앞부분, post = 문 뒤 장애물 구간, any = 둘 다. min = 이 단계부터 나온다.
  const CHUNKS = {
    start: { width: 8, zone: "none", min: 1, build(B, x) { B.acorn(x + 4, GROUND_ROW); B.acorn(x + 6, GROUND_ROW); } },
    walk: { width: 16, zone: "any", min: 1, build(B, x) {
      const r = B.random;
      B.acorn(x + 3, GROUND_ROW); B.acorn(x + 9, GROUND_ROW); B.acorn(x + 14, GROUND_ROW);
      B.patrol(r() < 0.5 ? "beetle" : "hedgehog", x + 6, GROUND_ROW, x + 2, x + 14);
      if (r() < 0.35) B.acorn(x + 12, MID_ROW, { hidden: true });
      const kinds = ["pinecone", "wings", "shield", "magnet", "frost"];
      if (B.floor >= 3) kinds.push("poison");
      if (r() < 0.55) B.item(pick(r, kinds), x + 8, GROUND_ROW);
    } },
    stair: { width: 16, zone: "mid", min: 1, build(B, x) {
      const r = B.random;
      const a = x + 2 + Math.floor(r() * 2);
      B.span(a, a + 6, MID_ROW);
      B.ladder(a, GROUND_ROW, MID_ROW);
      if (SNAKE_ENABLED && B.floor >= 2 && r() < 0.55) B.snake(a, GROUND_ROW, MID_ROW);
      const b = a + 5 + Math.floor(r() * 2);
      B.span(b, b + 5, TOP_ROW);
      B.ladder(b, MID_ROW, TOP_ROW);
      B.acorn(a + 3, MID_ROW); B.acorn(b + 2, TOP_ROW); B.acorn(x + 12, GROUND_ROW);
      if (r() < 0.45) B.item(pick(r, ["wings", "lantern", "pinecone"]), b + 4, TOP_ROW);
    } },
    wall: { width: 12, zone: "any", min: 2, build(B, x) {
      const r = B.random;
      const c = x + 5 + Math.floor(r() * 2);
      B.trunk(c); B.trunk(c + 1);
      B.acorn(c - 2, GROUND_ROW); B.acorn(c + 4, GROUND_ROW); B.acorn(c, TOP_ROW);
      if (r() < 0.5) B.item(pick(r, ["wings", "pinecone"]), c + 3, GROUND_ROW);
    } },
    vine: { width: 12, zone: "mid", min: 1, build(B, x) {
      const r = B.random;
      const c = x + 5 + Math.floor(r() * 2);
      B.span(c - 2, c + 3, TOP_ROW);
      B.ladder(c, GROUND_ROW, TOP_ROW);
      B.spider(c);
      B.acorn(c - 1, TOP_ROW); B.acorn(c + 2, TOP_ROW); B.acorn(x + 10, GROUND_ROW);
      if (r() < 0.5) B.gold(c, MID_ROW);
    } },
    spring: { width: 12, zone: "mid", min: 1, build(B, x) {
      const r = B.random;
      const s = x + 3 + Math.floor(r() * 2);
      B.spring(s);
      B.span(s + 1, s + 6, TOP_ROW);
      B.acorn(s + 3, TOP_ROW); B.acorn(x + 10, GROUND_ROW);
      if (r() < 0.4) B.item("pinecone", s + 5, TOP_ROW);
    } },
    pits: { width: 12, zone: "mid", min: 1, build(B, x) {
      const r = B.random;
      const h1 = x + 3 + Math.floor(r() * 2);
      B.tile(h1, GROUND_ROW, ""); B.tile(h1 + 1, GROUND_ROW, "");
      B.acorn(h1, MID_ROW); B.acorn(x + 10, GROUND_ROW);
      if (r() < 0.6) {
        const h2 = h1 + 4;
        B.tile(h2, GROUND_ROW, ""); B.tile(h2 + 1, GROUND_ROW, "");
        B.gold(h2, MID_ROW);
      }
      if (r() < 0.5) B.flyer("bee", h1, h1 - 1, h1 + 3, 94 + B.floor * 3, 1.5);
    } },
    bough: { width: 16, zone: "mid", min: 1, build(B, x) {
      const r = B.random;
      const a = x + 2;
      B.span(a, a + 11, MID_ROW);
      B.ladder(a, GROUND_ROW, MID_ROW);
      for (let c = a + 4; c <= a + 7; c++) B.tile(c, MID_ROW, "rot");
      B.acorn(a + 2, MID_ROW); B.acorn(a + 10, MID_ROW);
      if (r() < 0.6) B.gold(a + 5, MID_ROW);
      B.flyer("bee", a + 6, a + 1, a + 10, 94 + B.floor * 3, 1.2 + r() * 0.8, MID_ROW);
    } },
    ice: { width: 14, zone: "mid", min: 1, ice: true, build(B, x) {
      const r = B.random;
      const a = x + 3;
      B.span(a, a + 7, MID_ROW, "ice");
      B.ladder(a, GROUND_ROW, MID_ROW);
      B.acorn(a + 2, MID_ROW); B.acorn(a + 6, MID_ROW); B.acorn(x + 12, GROUND_ROW);
      B.patrol("hedgehog", x + 10, GROUND_ROW, x + 8, x + 13);
      if (r() < 0.5) B.item("frost", a + 4, MID_ROW);
    } },
    // 전갈: 협곡 바닥을 오간다. 다람쥐가 가까이 오면 꼬리를 들었다가 쏜다.
    scorpion: { width: 12, zone: "mid", min: 1, canyon: true, build(B, x) {
      const r = B.random;
      B.patrol("scorpion", x + 6, GROUND_ROW, x + 2, x + 10);
      B.acorn(x + 3, GROUND_ROW); B.acorn(x + 10, GROUND_ROW);
      if (r() < 0.5) B.item("pinecone", x + 8, GROUND_ROW);
    } },
    resin: { width: 12, zone: "mid", min: 3, build(B, x) {
      const r = B.random;
      B.resinPool(x + 4, x + 5); B.resinPool(x + 9, x + 9);
      B.acorn(x + 3, GROUND_ROW); B.acorn(x + 7, MID_ROW); B.acorn(x + 10, GROUND_ROW);
      if (r() < 0.6) B.patrol("beetle", x + 8, GROUND_ROW, x + 7, x + 11);
    } },
    thorn: { width: 14, zone: "any", min: 2, build(B, x) {
      const r = B.random;
      const t1 = x + 4 + Math.floor(r() * 2);
      B.thorn(t1, t1 + 1); B.thorn(t1 + 5, t1 + 6);
      B.acorn(t1 + 1, MID_ROW); B.acorn(t1 + 6, MID_ROW); B.acorn(x + 12, GROUND_ROW);
      if (r() < 0.5) B.item(pick(r, ["shield", "lantern"]), x + 13, GROUND_ROW);
    } },
    wind: { width: 18, zone: "any", min: 2, build(B, x) {
      const r = B.random;
      const dir = r() < 0.5 ? -1 : 1;
      B.wind(x + 2, x + 15, dir, 4.6, 2 + r() * 0.6);
      B.acorn(x + 5, GROUND_ROW); B.acorn(x + 9, MID_ROW); B.acorn(x + 13, GROUND_ROW);
      B.gold(x + 11, GROUND_ROW);
      if (r() < 0.4) B.item("wings", x + 7, GROUND_ROW);
    } },
    fruit: { width: 16, zone: "post", min: 2, build(B, x) {
      const r = B.random;
      B.spawner(B.floor >= FLOORS ? "icicle" : "nut", x + 3, x + 13, Math.max(1.8, 3.4 - 0.35 * B.floor));
      B.acorn(x + 5, GROUND_ROW); B.acorn(x + 10, GROUND_ROW);
      if (r() < 0.7) B.gold(x + 8, GROUND_ROW);
      if (r() < 0.5) B.item("shield", x + 14, GROUND_ROW);
    } },
    log: { width: 16, zone: "post", min: 2, build(B, x) {
      const r = B.random;
      B.spawner("log", x + 4, x + 14, Math.max(2.2, 3.6 - 0.3 * B.floor));
      B.span(x + 2, x + 5, MID_ROW); B.ladder(x + 2, GROUND_ROW, MID_ROW);
      B.acorn(x + 3, MID_ROW); B.acorn(x + 9, GROUND_ROW);
      if (r() < 0.6) B.gold(x + 13, GROUND_ROW);
    } },
    owl: { width: 16, zone: "post", min: 3, build(B, x) {
      const r = B.random;
      const c = x + 6;
      B.span(c, c + 7, TOP_ROW);
      B.ladder(c, GROUND_ROW, TOP_ROW);
      B.owl(c + 4, c + 1, c + 7);
      B.acorn(c + 2, TOP_ROW); B.acorn(x + 3, GROUND_ROW);
      if (r() < 0.5) B.acorn(c + 6, TOP_ROW, { hidden: true });
      if (r() < 0.5) B.gold(c + 4, TOP_ROW);
    } }
  };

  function makeFloor(floor, seed = 1) {
    const random = rng(seed * 31 + floor * 7919);
    const themeIndex = THEME_ORDER[floor - 1];
    const theme = stages[themeIndex];
    const plank = theme.ice ? "ice" : "wood";
    const tilemap = Array.from({ length: ROWS }, () => Array(MAX_COLS).fill(""));
    const ladders = [], acorns = [], enemies = [], items = [], springs = [], resinSpots = [], thorns = [], winds = [], spawners = [], checkpoints = [];
    const B = {
      x: 0, floor, random,
      tile(col, row, type) { if (col >= 0 && col < MAX_COLS) tilemap[row][col] = type; },
      span(c0, c1, row, type = plank) { for (let c = c0; c <= c1; c++) B.tile(c, row, type); },
      ladder(col, low, high) { ladders.push({ x: col * TILE + 24, top: high * TILE, bottom: low * TILE }); },
      acorn(col, row, extra = {}) { acorns.push({ x: col * TILE + 24, y: row * TILE - 25, ...extra }); },
      gold(col, row) { acorns.push({ x: col * TILE + 24, y: row * TILE - 25, gold: true }); },
      item(type, col, row) { items.push({ type, x: col * TILE + 24, y: row * TILE - 21 }); },
      spring(col) { springs.push({ x: col * TILE + 24, y: GROUND }); },
      resinPool(c0, c1) { resinSpots.push({ x: c0 * TILE, y: GROUND, w: (c1 - c0 + 1) * TILE }); },
      thorn(c0, c1) { thorns.push({ x0: c0 * TILE, x1: (c1 + 1) * TILE }); },
      wind(c0, c1, dir, period, on) { winds.push({ x0: c0 * TILE, x1: (c1 + 1) * TILE, dir, period, on, phase: random() * period }); },
      spawner(kind, c0, c1, every) { spawners.push({ kind, x0: c0 * TILE, x1: (c1 + 1) * TILE, every }); },
      patrol(type, col, row, c0, c1) { enemies.push({ type, x: col * TILE + 24, y: row * TILE - 12, low: c0 * TILE, high: (c1 + 1) * TILE, vx: 70 + floor * 8 }); },
      // 날아다니는 곤충은 서 있는 다람쥐의 몸 높이에 떠 있다. 걸어가면 닿고, 뛰어넘거나 지팡이로 쳐야 한다.
      flyer(type, col, c0, c1, vx, next, row = GROUND_ROW) { enemies.push({ type, x: col * TILE + 24, y: row * TILE - 40, base: row * TILE - 40, low: c0 * TILE, high: (c1 + 1) * TILE, vx, next }); },
      owl(col, c0, c1) { enemies.push({ type: "owl", x: col * TILE + 24, y: 255, low: c0 * TILE, high: (c1 + 1) * TILE, vx: 70 + floor * 4, boss: false, hp: 1, next: 1.5, attack: 0 }); },
      spider(col) { enemies.push({ type: "spider", x: col * TILE + 24, y: TOP + 16, low: TOP + 12, high: GROUND - 12, vx: 60 + floor * 4 }); },
      // 나무 벽: 세 칸 높이로 쌓는다 (위 칸이 발판이 된다)
      trunk(col) { for (let row = 9; row <= 10; row++) B.tile(col, row, "trunk"); },
      // 뱀: 넝쿨에 감겨 기다리다가 머리를 뻗어 문다
      snake(col, low, high) { enemies.push({ type: "snake", x: col * TILE + 24, y: low * TILE - 24, top: high * TILE, bottom: low * TILE, state: "hide", timer: 0.6 + Math.random() * 1.2, reach: 0, dir: 1, vx: 0 }); }
    };

    const eligible = (chunk, zone) => chunk.zone !== "none" && chunk.min <= floor && (!chunk.ice || theme.ice) && (!chunk.canyon || theme.canyon) && (chunk.zone === "any" || chunk.zone === zone);
    const pool = Object.values(CHUNKS);
    const sequence = [CHUNKS.start];
    let previous = CHUNKS.start;
    for (let i = 0; i < MID_COUNT; i++) {
      previous = pick(random, pool.filter((chunk) => eligible(chunk, "mid") && chunk !== previous));
      sequence.push(previous);
    }
    sequence.push(DOOR);
    for (let i = 0; i < POST_COUNT; i++) {
      let options = pool.filter((chunk) => eligible(chunk, "post") && chunk !== previous);
      if (!options.length) options = pool.filter((chunk) => eligible(chunk, "mid") && chunk !== previous);
      previous = pick(random, options);
      sequence.push(previous);
    }

    let doorCol = 0;
    for (const chunk of sequence) {
      if (chunk === DOOR) {
        doorCol = B.x;
        for (let row = 0; row < GROUND_ROW; row++) tilemap[row][doorCol] = "";
        continue;
      }
      const x = B.x;
      checkpoints.push({ x: (x + 1) * TILE + 24, y: GROUND });
      B.span(x, x + chunk.width - 1, GROUND_ROW);
      chunk.build(B, x);
      B.x = x + chunk.width;
    }

    // 나무 굴(출구)과 꼭대기 부엉이 대장
    const gateCol = B.x;
    B.span(gateCol, gateCol + 7, GROUND_ROW);
    const exitX = (gateCol + 4) * TILE + 24;
    if (floor === FLOORS) enemies.push({ type: "owl", x: exitX - 4 * TILE, y: 255, low: exitX - 8 * TILE, high: exitX - TILE, vx: 72, boss: true, hp: 4, next: 1.7, attack: 0 });
    B.x = gateCol + 8;

    // 황금 도토리는 층마다 최소 하나: 나무 굴 바로 앞에 놓는다
    if (!acorns.some((acorn) => acorn.gold)) acorns.push({ x: (gateCol - 2) * TILE + 24, y: GROUND - 25, gold: true });
    const cols = B.x;
    const cut = tilemap.map((row) => row.slice(0, cols));
    const platforms = [];
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < cols; col++)
        if (cut[row][col]) platforms.push({ x: col * TILE, y: row * TILE, w: TILE, type: cut[row][col] });

    return {
      level: floor, final: floor === FLOORS, themeIndex, theme, width: cols * TILE, tilemap: cut,
      platforms, ladders, acorns, items, enemies, springs, resin: resinSpots, thorns, winds, spawners,
      checkpoints, door: { x: doorCol * TILE, y: GROUND - 120, w: 26, h: 120 }, exit: { x: exitX, y: GROUND },
      golds: acorns.filter((acorn) => acorn.gold).length, doorCol, gateCol
    };
  }

  return { TILE, ROWS, HEIGHT, GROUND, MIDDLE, TOP, FLOORS, LOCK_SLOTS, THEME_ORDER, stages, makeFloor, SNAKE_ENABLED };
})();
if (typeof module !== "undefined") module.exports = SquirrelTower;

if (typeof window !== "undefined") (() => {
  const game = Arcade.create(
    "토리의 모험",
    "토리의 겨울 식량 도토리가 폭풍에 흩어졌습니다. 나무 탑의 6단계를 오르세요. 판마다 길이 새로 짜이고, 단계를 깰 때마다 축복 카드 3장 중 하나를 고릅니다. 목숨은 3개입니다. 도토리 8개로 자물쇠 문을 열고 나무 굴에 닿으면 다음 단계입니다. 조작 키는 화면 아래 '조작 설정'에서 바꿀 수 있습니다.",
    "Tori's Adventure"
  );
  const { ctx, keys, W, H, clamp, tone, score, lose, advance, metric } = game;
  const { TILE, GROUND, MIDDLE, TOP, HEIGHT, FLOORS, LOCK_SLOTS, stages, makeFloor, SNAKE_ENABLED } = SquirrelTower;
  const gravity = 1200, walk = 240, jumpSpeed = 520, climbSpeed = 180, halfHit = 14;
  const total = LOCK_SLOTS;
  const BASE_TIMER = 150;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const powerDuration = { wings: 10, frost: 5, magnet: 8, lantern: 24, poison: 4, gold: 6, fever: 7 };
  const springNotes = [262, 294, 330, 349, 392, 440, 494, 523];
  const maxAmmoFor = () => (perks.pouch ? 5 : 3);
  const results = document.getElementById("tower-result");
  const powerMeter = document.getElementById("tower-powers");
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
  const fever = () => powers.fever > 0;
  // timed 능력(powers)이나 영구 축복(perks) 중 하나라도 있으면 참
  const has = (key) => (powers[key] ?? 0) > 0 || Boolean(perks[key]);
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  // ---------- 그림 파일 (arcade/art/towers/). 그림을 아직 못 읽었으면 코드 그림을 그대로 쓴다 ----------
  const artImage = (path) => { const img = new Image(); img.src = "art/towers/" + path; return img; };
  const ready = (img) => Boolean(img && img.complete && img.naturalWidth > 0);
  const stageArt = Array.from({ length: stages.length }, (_, i) => artImage(`bg/${stages[i].bg ?? `stage${i + 1}`}.jpg`));
  const runArt = Array.from({ length: 12 }, (_, i) => artImage(`squirrel/run${String(i + 1).padStart(2, "0")}.png`));
  const poseArt = { idle: artImage("squirrel/idle.png"), jump_up: artImage("squirrel/jump_up.png"), jump_fall: artImage("squirrel/jump_fall.png"), attack: artImage("squirrel/attack.png") };
  // 다람쥐 그림 프레임(ChatGPT 생성). 파일 이름은 coop/chatgpt-art-brief.md 8장의 칸 번호를 그대로 쓴다.
  // 근접 공격(지팡이, 시트 B)과 원거리 공격(솔방울 던지기, 시트 D)은 따로 그린 동작이다. 파일을 모두 넣고 ACTION_FRAMES_ENABLED를 켰을 때만 쓴다. 꺼져 있으면 그림을 요청하지 않는다.
  const ACTION_FRAMES_ENABLED = false;
  const sheetFrames = (name, from, to, dir = "squirrel") => Array.from({ length: to - from + 1 }, (_, i) => artImage(`${dir}/${name}_${String(from + i).padStart(2, "0")}.png`));
  const actionArt = ACTION_FRAMES_ENABLED ? {
    thrust: sheetFrames("act_thrust", 1, 6),
    sweep: sheetFrames("act_sweep", 7, 12),
    chop: sheetFrames("act_chop", 13, 18),
    spin: sheetFrames("act_spin", 19, 24),
    throw_h: sheetFrames("throw_h", 1, 12),
    throw_up: sheetFrames("throw_up", 13, 18),
    climb_up: sheetFrames("climb_up", 1, 6),
    climb_down: sheetFrames("climb_down", 7, 12),
    climb_hang: sheetFrames("climb_hang", 13, 18),
  } : null;
  const SQ_W = 206, SQ_H = 157, SQ_SCALE = 0.6; // 다람쥐 그림 칸 크기와 게임 화면에서의 배율 (화면에서 잘 보이도록 0.38에서 키움)
  // 크기의 기준: 다람쥐 몸 높이(화면에서 약 94px). 곤충, 뱀, 지팡이 효과의 크기는 모두 이 값의 비율로 잡는다.
  const BODY = SQ_H * SQ_SCALE;
  const moodArt = { calm: artImage("face/calm.png"), happy: artImage("face/happy.png"), excited: artImage("face/excited.png"), determined: artImage("face/determined.png"), scared: artImage("face/scared.png"), worried: artImage("face/worried.png"), surprised: artImage("face/surprised.png") };
  const enemyArt = { beetle: artImage("enemy/beetle.png"), hedgehog: artImage("enemy/boar.png"), bee: artImage("enemy/wisp.png"), spider: artImage("enemy/vine.png"), owl: artImage("enemy/owl.png") };
  // 멧돼지 화면 높이: 다람쥐 몸 높이의 1.05배. 예전에는 36px라 다람쥐보다 작았다.
  const BOAR_H = Math.round(BODY * 1.05);
  // 부엉이·멧돼지 프레임(ChatGPT 생성 시트). 이름은 coop/chatgpt-art-brief.md 8장의 칸 번호를 그대로 쓴다.
  // 부엉이: 날갯짓 1~12, 급강하 13~18 / 멧돼지: 달리기 1~6, 돌진 준비 7~12, 돌진 13~18.
  // 파일을 모두 넣고 ENEMY_FRAMES_ENABLED를 켰을 때만 쓴다. 꺼져 있으면 한 장짜리 그림을 쓴다.
  const ENEMY_FRAMES_ENABLED = false;
  const enemyFrames = ENEMY_FRAMES_ENABLED ? {
    owlFly: sheetFrames("owl_fly", 1, 12, "enemy"),
    owlDive: sheetFrames("owl_fly", 13, 18, "enemy"),
    boarRun: sheetFrames("boar_run", 1, 6, "enemy"),
    boarWindup: sheetFrames("boar_windup", 7, 12, "enemy"),
    boarCharge: sheetFrames("boar_charge", 13, 18, "enemy"),
  } : null;
  // 뱀 그림 파일은 아직 없다. 그림이 준비되면 SNAKE_ENABLED를 켜고 그림 경로를 쓴다. 꺼져 있으면 요청하지 않는다.
  const snakeArt = SNAKE_ENABLED ? { idle: artImage("enemy/snake_idle.png"), strike: artImage("enemy/snake_strike.png") } : { idle: new Image(), strike: new Image() };
  const trunkArt = artImage("hazard/trunk_wall.png");
  const itemArt = { wings: artImage("item/wings.png"), frost: artImage("item/frost.png"), magnet: artImage("item/magnet.png"), lantern: artImage("item/lantern.png"), shield: artImage("item/shield.png"), poison: artImage("item/poison.png"), gold: artImage("item/gold.png"), fever: artImage("item/fever.png") };
  const logArt = artImage("hazard/log.png");
  // ---------- 별빛 점프와 함께 쓰는 공용 그림: 계절 소품과 과일 (art/towers/nature, art/towers/season) ----------
  const seasonKey = (name) => name === "봄" ? "spring" : name.includes("여름") ? "summer" : name.includes("가을") ? "autumn" : "winter";
  const DECOR_FILES = {
    spring: ["season/blossom.png", "season/wildflower.png", "season/petal_pair.png", "season/sprout.png", "season/blossom_bud.png", "season/leaf_dew.png"],
    summer: ["season/wildflower.png", "season/leaf_oak.png", "season/leaf_maple_green.png", "season/sprout.png", "season/leaf_round.png", "nature/nest_empty.png"],
    autumn: ["season/maple_red.png", "season/maple_orange.png", "season/ginkgo.png", "season/leaf_pile.png", "season/oak_dry.png", "nature/nest_eggs.png"],
    winter: ["season/pine_snow.png", "season/snow_crystal.png", "season/ice_chunk.png", "season/icicle.png", "season/snowball.png", "season/frost_leaf.png"]
  };
  const FRUIT_FILES = {
    spring: ["cherry", "mulberry", "raspberry", "peach"],
    summer: ["peach", "blueberry", "grape", "apple"],
    autumn: ["apple", "pear", "persimmon", "chestnut", "hazelnut", "grape"],
    winter: ["hazelnut", "chestnut", "blueberry", "pear"]
  };
  const FRUIT_NAME = { cherry: "버찌", mulberry: "오디", raspberry: "산딸기", peach: "복숭아", blueberry: "블루베리", grape: "포도", apple: "사과", pear: "배", persimmon: "감", chestnut: "밤", hazelnut: "개암", gold_apple: "황금 사과" };
  const extraArt = {};
  const extraImg = (path) => extraArt[path] || (extraArt[path] = artImage(path));
  let decor = [], fruits = [];
  // 판이 시작될 때 한 번: 바닥 위에 계절 소품을 흩어 놓고, 가지 위에 과일을 놓는다 (판 번호와 위치로 정해져서 늘 같은 자리)
  function buildExtras() {
    decor = []; fruits = [];
    const key = seasonKey(map.theme.season ?? stages[0].season), files = DECOR_FILES[key], fl = FRUIT_FILES[key];
    platforms.forEach((tile, i) => {
      if (tile.type === undefined) return;
      const h1 = hash(i * 3.17 + map.level * 11.3), h2 = hash(i * 7.91 + map.level * 5.7);
      if (tile.y >= GROUND - 1 && h1 < 0.3) decor.push({ x: tile.x + 6 + h2 * (TILE - 12), y: tile.y + 2, art: files[Math.floor(h2 * 997) % files.length], size: 20 + Math.floor(h1 * 40) % 14, flip: h2 > 0.5 });
      else if (tile.y < GROUND - 1 && h1 > 0.9) fruits.push({ x: tile.x + TILE / 2, y: tile.y - 26, kind: h2 > 0.93 ? "gold_apple" : fl[Math.floor(h2 * 991) % fl.length] });
    });
  }
  function drawDecor(visible) {
    for (const d of decor) if (visible(d.x)) { const img = extraImg(d.art); if (ready(img)) { const w = d.size * img.naturalWidth / img.naturalHeight; ctx.save(); ctx.translate(d.x, d.y); if (d.flip) ctx.scale(-1, 1); ctx.drawImage(img, -w / 2, -d.size, w, d.size); ctx.restore(); } }
  }
  function drawFruits(visible) {
    for (const f of fruits) if (visible(f.x)) {
      const y = f.y + Math.sin(time * 3 + f.x) * 2.5;
      if (f.kind === "gold_apple") { const g = ctx.createRadialGradient(f.x, y, 3, f.x, y, 26); g.addColorStop(0, "#ffdb6699"); g.addColorStop(1, "#ffd03300"); ctx.fillStyle = g; ctx.fillRect(f.x - 26, y - 26, 52, 52); }
      drawArt(extraImg(`nature/${f.kind}.png`), f.x, y, f.kind === "gold_apple" ? 30 : 24);
    }
  }
  function collectFruits(dt) {
    fruits = fruits.filter((f) => {
      pull(f, dt);
      if (!near(f.x, f.y, 22, 26)) return true;
      const gold = f.kind === "gold_apple", pts = gold ? 120 : 30;
      score(pts); tone(gold ? 880 : 740, 0.1, "sine", gold ? 1320 : 980);
      if (gold) timer += 8;
      spark(f.x, f.y, gold ? "#ffdf63" : "#ffb2a0");
      popText(f.x, f.y - 22, `${FRUIT_NAME[f.kind]} +${pts}${gold ? " · +8초" : ""}`, gold ? "#ffdf63" : "#ffd9c8");
      return false;
    });
  }
  // 그림을 (cx, cy) 가운데에 세로 height로 그린다. 그림이 없으면 false.
  function drawArt(img, cx, cy, height, flip = false) {
    if (!ready(img)) return false;
    const width = height * img.naturalWidth / img.naturalHeight;
    ctx.save(); ctx.translate(cx, cy); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    ctx.restore();
    return true;
  }

  // ---------- 판 상태 ----------
  let map, p, camera = 0, finish = false, time = 0, timer = BASE_TIMER, powers = {}, worldW = W;
  let acornSpots = [], items = [], enemies = [], platforms = [], standing = null, ladder = null, climbGrace = 0;
  let spawners = [], winds = [], thorns = [], checkpointIndex = 0, collected = 0, gold = 0, ammo = 2, shield = false;
  let sapSlow = 0, peakCombo = 0, combo = 0, lastCollected = -10, bounces = 0, lastBounce = -10, elevation = 0;
  let resumeFrom = 62, resultUntil = 0, shake = 0, runSeed = 1;
  let strike = null, strikeCool = 0, lastStrikeEnd = -10; // 지팡이 동작 (X 키)
  let storm = null; // 폭풍 단계의 번개 (경고, 떨어지는 번개, 하늘 번쩍임)
  const STUN_TIME = 1.4; // 번개를 맞으면 이만큼 멈춘다 (초)
  let texts = [], trail = [], dust = [], particles = [], seeds = [], shots = [], falling = [], rolls = [], impacts = [];
  let perks = {}, choices = [], choosing = false, focus = 1, summary = "";

  // 축복 카드: 단계를 깨면 3장 중 1장을 고른다. 고른 능력은 판이 끝날 때까지 간다.
  const CARDS = [
    { key: "wings", icon: "✣", name: "깃털 날개", lines: ["공중 점프가 한 번 더 늘어납니다.", "이 판 내내 유지됩니다."] },
    { key: "leaf", icon: "◈", name: "나뭇잎 방패", lines: ["단계를 시작할 때마다", "한 번 막아 주는 방패를 받습니다."], apply() { shield = true; } },
    { key: "pouch", icon: "✸", name: "솔방울 주머니", lines: ["솔방울을 5개까지 들고", "지금 가득 채웁니다."], apply() { ammo = 5; } },
    { key: "swift", icon: "»", name: "가벼운 발걸음", lines: ["걷는 속도가 15% 빨라집니다."] },
    { key: "heart", icon: "♥", name: "든든한 열매", lines: ["목숨을 하나 더 얻습니다."], apply() { game.gainLife(1); } },
    { key: "magnet", icon: "❧", name: "송진 손", lines: ["가까운 도토리와 솔방울이", "끌려옵니다."] },
    { key: "thorn", icon: "▲", name: "가시 장화", lines: ["가시 덤불에 찔리지 않습니다."] },
    { key: "windproof", icon: "≈", name: "바람막이 망토", lines: ["돌풍에 밀리지 않습니다."] },
    { key: "clock", icon: "◉", name: "겨울을 늦추는 종", lines: ["단계가 시작될 때 겨울까지", "시간이 20초 늘어납니다."] }
  ];
  const cardByKey = Object.fromEntries(CARDS.map((card) => [card.key, card]));

  function setup(level) {
    if (level === 1) { perks = {}; runSeed = Math.floor(Math.random() * 1000000000); }
    map = makeFloor(level, runSeed);
    worldW = map.width;
    game.save("deepest", Math.max(game.read("deepest", 0), level));
    time = 0; timer = BASE_TIMER + (perks.clock ? 20 : 0); camera = 0; finish = false;
    choosing = false; choices = []; summary = "";
    checkpointIndex = 0; peakCombo = 0; combo = 0; lastCollected = -10; bounces = 0; lastBounce = -10; elevation = 0; sapSlow = 0;
    acornSpots = map.acorns.slice(); items = map.items.slice(); enemies = map.enemies.slice(); platforms = map.platforms; seeds = [];
    spawners = map.spawners.map((spawner) => ({ ...spawner, next: 1 + Math.random() * 1.5 }));
    winds = map.winds; thorns = map.thorns;
    buildExtras();
    collected = 0; gold = 0; ammo = perks.pouch ? 5 : 2; shield = Boolean(perks.leaf); powers = {};
    texts = []; trail = []; dust = []; particles = []; shots = []; falling = []; rolls = []; impacts = [];
    shake = 0;
    storm = map.theme.storm ? { next: 2.4, warns: [], bolts: [], sky: [], skyNext: 1.2, flash: 0, refill: 0 } : null;
    respawn();
  }

  function respawn() {
    keys.clear();   // 다시 나올 때 눌려 있던 키(점프 등)를 모두 풂 → 터치하기 전까지 가만히
    window.dispatchEvent(new Event("sy-respawn"));
    const spot = checkpointIndex ? map.checkpoints[checkpointIndex - 1] : null;
    resumeFrom = spot ? spot.x : 62;
    p = { x: resumeFrom, y: GROUND, vx: 0, vy: 0, face: 1, airJumps: 0, buffer: 0, grace: 0.1, immune: 1.5, throwing: 0, throwUp: false, throwDur: 0.2, squash: 0, gait: 0, springCool: 0, climbDir: 0, climbAngle: 0, leapVx: 0, leapTime: 0 };
    standing = platformAt(resumeFrom, GROUND);
    ladder = null; climbGrace = 0; rolls = []; falling = []; shots = [];
    strike = null; strikeCool = 0;
    if (storm) {
      storm.warns = []; storm.bolts = []; storm.next = 2.4; storm.refill = 0;
      storm.cloud = { x: p.x, y: p.y - 128, hp: 2, maxHp: 2, alive: true, fade: 0, shake: 0 };
      popText(p.x, p.y - 150, "먹구름이 나타났다!", "#dfe9ff");
    }
    for (const e of enemies) if (e.type === "snake") { e.state = "hide"; e.reach = 0; e.timer = 1.2; }
    camera = clamp(p.x - W * 0.35, 0, worldW - W);
    if (timer <= 0) timer = 120;
  }

  function platformAt(x, y) {
    return platforms.find((tile) => !tile.gone && tile.y === y && x >= tile.x - halfHit * 0.55 && x <= tile.x + tile.w + halfHit * 0.55);
  }
  function near(x, y, rx, ry) { return Math.abs(x - p.x) < rx && Math.abs(y - (p.y - 18)) < ry; }
  function jump() {
    p.buffer = 0.1;
    if (ladder) {
      // 넝쿨에서 방향키를 누른 채 뛰면 그쪽으로 길게 도약한다
      const dir = Number(held("right")) - Number(held("left"));
      p.leapVx = dir * 270; p.leapTime = dir ? 0.26 : 0;
      ladder = null; climbGrace = 0.2; p.grace = 0.1;
    }
  }
  // 던지기 그림(시트 D)이 모두 준비됐을 때만 쓴다. 위로 던질 때는 위로 던지기 그림을 쓴다.
  function throwSeq(up) {
    const seq = actionArt && actionArt[up ? "throw_up" : "throw_h"];
    return seq && seq.every(ready) ? seq : null;
  }
  function toss() {
    if (ammo <= 0) return;
    ammo--;
    const up = held("up");
    // 그림이 있으면 던지기 동작을 0.5초 동안 넘기고, 없으면 예전처럼 던지는 자세를 0.2초 보인다.
    p.throwUp = up; p.throwDur = throwSeq(up) ? 0.5 : 0.2; p.throwing = p.throwDur;
    shots.push({ x: p.x + 19 * p.face, y: p.y - 31, vx: p.face * 475, vy: up ? -405 : -95, life: 1.3, spin: Math.random() * 6 });
    tone(345, 0.1, "triangle", 610);
  }
  // ---------- 새 움직임: 공중 점프, 벽 점프 ----------
  // 공중 점프는 기본 한 번이고, 깃털 날개가 있으면 두 번까지 한다.
  const airJumpLimit = () => (has("wings") ? 2 : 1);
  // 나무 벽 옆에 붙어 있으면 -1(왼쪽 벽), 1(오른쪽 벽), 0(벽 없음)
  function wallSide() {
    if (standing || ladder) return 0;
    for (const t of platforms) {
      if (t.type !== "trunk" || t.gone || !(p.y > t.y + 4 && p.y - 36 < t.y + TILE)) continue;
      if (Math.abs(p.x + halfHit - t.x) < 2.5) return 1;
      if (Math.abs(p.x - halfHit - (t.x + TILE)) < 2.5) return -1;
    }
    return 0;
  }
  // 나무 벽은 옆에서 막는다. 발이 벽 윗면보다 올라가면 위로 걸을 수 있다.
  function blockByWalls(previousX) {
    for (const t of platforms) {
      if (t.type !== "trunk" || t.gone) continue;
      if (p.y > t.y + 4 && p.y - 36 < t.y + TILE && p.x + halfHit > t.x && p.x - halfHit < t.x + TILE) {
        p.x = previousX < t.x ? t.x - halfHit : t.x + TILE + halfHit;
        p.vx = 0;
      }
    }
  }
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const bump = (k, a, b) => Math.sin(Math.PI * clamp((k - a) / (b - a), 0, 1));

  // ---------- 지팡이 무술 (X 키) ----------
  // 땅에서는 찌르기 → 휩쓸기 → 내려치기 → 회전 베기 순서로 나가고, 공중에서는 회전 내려찍기를 한다.
  const STRIKES = ["thrust", "sweep", "chop", "spin"];
  const strikeDur = { thrust: 0.36, sweep: 0.46, chop: 0.52, spin: 0.56, air: 0.6 };
  const strikeWindow = { thrust: [0.22, 0.62], sweep: [0.3, 0.7], chop: [0.46, 0.66], spin: [0.16, 0.84], air: [0.1, 0.9] };
  const strikeText = { thrust: "콕!", sweep: "휙!", chop: "탁!", spin: "빙글!", air: "쾅!" };
  let strikeIndex = 0;
  function swing() {
    if (choosing || finish || ladder || strike || strikeCool > 0) return;
    if (time - lastStrikeEnd > 0.9) strikeIndex = 0;
    const kind = standing ? STRIKES[strikeIndex++ % STRIKES.length] : "air";
    strike = { kind, t: 0, dur: strikeDur[kind], hit: new Set() };
    tone(kind === "thrust" ? 520 : 300, 0.08, "triangle", 180);
  }
  // 판정 모양: 상자 또는 원. 다람쥐 몸과 지팡이 끝을 기준으로 한다.
  function strikeShape(kind) {
    const f = p.face;
    const reach = (near, far) => (f > 0 ? [p.x + near, p.x + far] : [p.x - far, p.x - near]);
    if (kind === "thrust") { const [x0, x1] = reach(8, 72); return { box: [x0, x1, p.y - 38, p.y - 16] }; }
    if (kind === "sweep") { const [x0, x1] = reach(2, 66); return { box: [x0, x1, p.y - 16, p.y + 4] }; }
    if (kind === "chop") return { circle: [p.x + 26 * f, p.y - 26, 38] };
    if (kind === "air") return { circle: [p.x, p.y - 14, 54] };
    return { circle: [p.x, p.y - 24, 58] };
  }
  function enemyBox(e) {
    if (e.boss) return [e.x - 37, e.x + 37, e.y - 32, e.y + 32];
    if (e.type === "snake") return [e.x - 22, e.x + 22, e.y - 88, e.y + 10];
    if (e.type === "owl") return [e.x - 30, e.x + 30, e.y - 24, e.y + 20];
    return [e.x - 22, e.x + 22, e.y - 20, e.y + 20];
  }
  function strikeHits(shape, e) {
    const [x0, x1, y0, y1] = enemyBox(e);
    if (shape.box) {
      const [bx0, bx1, by0, by1] = shape.box;
      return x1 > bx0 && x0 < bx1 && y1 > by0 && y0 < by1;
    }
    const [cx, cy, r] = shape.circle;
    const nx = clamp(cx, x0, x1), ny = clamp(cy, y0, y1);
    return (nx - cx) ** 2 + (ny - cy) ** 2 < r * r;
  }
  function landStrike(e, kind) {
    const big = kind === "spin" || kind === "air";
    if (e.boss) {
      if (e.stun > 0) { strikeBoss(e); impacts.push({ x: e.x, y: e.y, t: 0, max: 0.3, big: true }); }
      else { popText(e.x, e.y - 72, "단단하다!", "#cfd8dc"); tone(150, 0.1, "square", 90); impacts.push({ x: e.x, y: e.y, t: 0, max: 0.2, big: false }); }
      return;
    }
    e.defeated = true; score(120);
    popText(e.x, e.y - 34, strikeText[kind] + " +120", "#fff3c4");
    spark(e.x, e.y, "#fff3c4"); quake(1.2); tone(260, 0.12, "triangle", 130);
    impacts.push({ x: e.x, y: e.y, t: 0, max: 0.3, big });
  }
  function updateStrike(dt) {
    strikeCool = Math.max(0, strikeCool - dt);
    impacts = impacts.filter((f) => (f.t += dt) < f.max); // 충격 불꽃은 지팡이가 끝난 뒤에도 잠깐 남는다
    if (!strike) return;
    strike.t += dt;
    const k = strike.t / strike.dur;
    if (k >= 1) { strike = null; strikeCool = 0.08; lastStrikeEnd = time; return; }
    if (strike.kind === "chop" && !strike.puffed && k >= 0.58) { strike.puffed = true; puff(p.x + 26 * p.face, p.y); } // 내려칠 때 먼지가 인다
    const [a, b] = strikeWindow[strike.kind];
    if (k < a || k > b) return;
    const shape = strikeShape(strike.kind);
    for (const e of enemies) {
      if (e.defeated || strike.hit.has(e) || !strikeHits(shape, e)) continue;
      strike.hit.add(e);
      strike.hitX = e.x; strike.hitY = e.y; strike.hitT = strike.t; // 찌른 곳에 번개가 튄다
      landStrike(e, strike.kind);
    }
  }
  // 내려치기 각도: 뒤로 젖혔다가(~0.46), 앞으로 내리친 뒤(~0.6), 제자리로 돌아온다
  function chopAngle(k) {
    if (k < 0.46) return -0.8 * easeInOut(clamp(k / 0.46, 0, 1));
    if (k < 0.6) return -0.8 + 1.7 * easeOut((k - 0.46) / 0.14);
    return 0.9 * (1 - easeInOut(clamp((k - 0.6) / 0.4, 0, 1)));
  }
  // 등반과 지팡이 동작: 몸을 돌리거나 찌그러뜨리지 않는다(허접해 보인다). 그림은 제자리에 두고 이동과 효과로 움직임을 준다. 그림이 없으면 false.
  function drawActionArt() {
    const seqOf = (kind) => (actionArt && actionArt[kind] && actionArt[kind].every(ready) ? actionArt[kind] : null);
    const s = SQ_SCALE, f = p.face, centerY = p.y - 44.7;
    let frame = poseArt.idle, dx = 0, dy = 0;
    if (ladder) {
      const moving = p.climbDir !== 0;
      const seq = seqOf(moving ? (p.climbDir > 0 ? "climb_down" : "climb_up") : "climb_hang");
      if (seq) frame = seq[cycleIndex(moving ? p.gait : time * 0.9, seq.length)];
      dy = moving ? -Math.abs(Math.sin(p.gait)) * 2.4 : Math.sin(time * 2.4) * 0.8;
    } else if (!strike) {
      // 솔방울 던지기: 던지기 그림이 있을 때만 온다(drawSquirrelArt가 확인한다). 던지는 시간에 맞춰 칸을 넘긴다.
      const seq = throwSeq(p.throwUp);
      if (seq) frame = seq[Math.min(seq.length - 1, Math.floor((1 - p.throwing / p.throwDur) * seq.length))];
    } else {
      const k = clamp(strike.t / strike.dur, 0, 1);
      const seq = seqOf(strike.kind === "air" ? "spin" : strike.kind);
      // 그림 프레임이 없으면 몸을 움직이지 않는다. 지팡이 효과(호, 번개, 충격)만 보인다.
      if (seq) frame = seq[Math.min(seq.length - 1, Math.floor(k * seq.length))];
    }
    if (!ready(frame)) return false;
    const alpha = p.immune > 0 && !reduced.matches ? 0.48 + 0.52 * Math.abs(Math.cos(p.immune * 19)) : 1;
    ctx.save();
    ctx.translate(p.x + dx, centerY + dy);
    ctx.globalAlpha = alpha;
    ctx.scale(f, 1);
    ctx.shadowColor = "#0a1d14b8"; ctx.shadowBlur = 9 * s / 0.38;
    ctx.drawImage(frame, -(SQ_W / 2) * s, -(SQ_H / 2) * s, SQ_W * s, SQ_H * s);
    ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
    ctx.restore();
    drawStrikeFX();
    return true;
  }
  // 지팡이가 지나간 자리에 남는 잔상 (월드 좌표)
  function drawStrikeFX() {
    if (!strike) return;
    const k = strike.t / strike.dur, [a, b] = strikeWindow[strike.kind];
    if (k < a) return;
    const u = clamp((k - a) / (b - a), 0, 1), f = p.face;
    ctx.save();
    ctx.globalAlpha = k > b ? clamp(1 - (k - b) / 0.2, 0, 1) : 1;
    ctx.lineCap = "round";
    if (strike.kind === "thrust") {
      const y = p.y - 26, x0 = p.x + 14 * f, x1 = p.x + (14 + 64 * u) * f;
      line(x0, y, x1, y, "#fff6d8", 6);
      line(x0 + 8 * f, y - 4, x1, y - 4, "#ffe08a", 2);
      if (strike.hitT !== undefined && strike.t - strike.hitT < 0.14) drawLightning(p.x + 76 * f, y, strike.hitX, strike.hitY);
    } else if (strike.kind === "sweep") {
      ctx.translate(p.x, p.y - 6); ctx.scale(f, 1);
      ctx.strokeStyle = "#fff1c9"; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, 66, Math.PI, Math.PI - Math.PI * u, true); ctx.stroke();
    } else if (strike.kind === "chop") {
      ctx.translate(p.x, p.y - 28); ctx.scale(f, 1);
      ctx.strokeStyle = "#fff1c9"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, 50, -Math.PI / 2, -Math.PI / 2 + (Math.PI / 2 + 0.3) * u); ctx.stroke();
    } else {
      const air = strike.kind === "air", R = BODY * (air ? 0.57 : 0.62);
      ctx.translate(p.x, p.y - (air ? 14 : 24));
      ctx.strokeStyle = "#fff1c9"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * u); ctx.stroke();
      // 안쪽에 한 바퀴 늦게 도는 가는 호: 소용돌이처럼 겹쳐 보이게 한다
      ctx.globalAlpha *= 0.5; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.72, -Math.PI / 2 - 0.5, -Math.PI / 2 - 0.5 + 2 * Math.PI * Math.max(0, u - 0.12)); ctx.stroke();
    }
    ctx.restore();
  }

  // 하늘 번개: 판정 없이 배경에서 번쩍인다 (화면 좌표)
  function drawStormSky() {
    for (const s of storm.sky) {
      const a = s.t < 0.05 ? 1 : s.t < 0.1 ? 0.35 : Math.max(0, 1 - (s.t - 0.1) / 0.32);
      const x0 = s.seed * W;
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.shadowColor = "#9fe0ff"; ctx.shadowBlur = 14;
      ctx.strokeStyle = "#e3f6ff"; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, wobble = i === 0 || i === 10 ? 0 : Math.sin(s.seed * 80 + i * 2.1) * 16;
        const x = x0 + (s.seed - 0.5) * 90 * t + wobble, y = -8 + H * 0.5 * t;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  // 먹구름: 번개를 만드는 구름. 번개 경고가 떠 있는 동안 노랗게 깜박인다. 체력은 점 두 개로 보여 준다.
  function drawStormCloud(c) {
    const a = c.alive ? 1 : c.fade;
    if (a <= 0) return;
    const x = c.x + (c.shake > 0 ? Math.sin(time * 60) * 5 * c.shake : 0), y = c.y;
    const charge = storm.warns.length > 0 ? 0.5 + 0.5 * Math.sin(time * 26) : 0;
    ctx.save();
    ctx.globalAlpha = a;
    oval(x - 28, y + 4, 26, 18, "#4a5a78"); oval(x, y, 34, 22, "#3e4d6a");
    oval(x + 30, y + 5, 24, 17, "#4a5a78"); oval(x - 6, y - 8, 22, 15, "#56678a");
    if (charge) oval(x, y + 12, 42, 12, `rgba(255,240,140,${0.3 * charge})`);
    for (let i = 0; i < c.maxHp; i++) oval(x - 6 + i * 12, y - 30, 3.5, 3.5, i < c.hp ? "#ffe36a" : "#55607a");
    ctx.restore();
  }
  // 번개 경고(노란 원, 0.8초 동안 커지고 깜박인다)와 떨어지는 번개 줄기 (월드 좌표)
  function drawStormWorld() {
    if (storm.cloud) drawStormCloud(storm.cloud);
    for (const w of storm.warns) {
      const k = 1 - w.t / 0.8, pulse = 0.5 + 0.5 * Math.sin(time * 30);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.45 * pulse * k;
      oval(w.x, w.y - 2, 20 + 10 * k, 6 + 3 * k, "#fff06a");
      ctx.restore();
    }
    for (const b of storm.bolts) {
      const a = b.t < 0.05 ? 1 : b.t < 0.1 ? 0.35 : b.t < 0.16 ? 1 : Math.max(0, 1 - (b.t - 0.16) / 0.18);
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, jitter = i === 0 || i === 14 ? 0 : Math.sin(b.seed * 90 + i * 2.3) * 14;
        pts.push([b.cx + (b.x - b.cx) * t + jitter, b.cy + (b.y - b.cy) * t]);
      }
      const trace = () => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
      ctx.save();
      ctx.globalAlpha = a; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.shadowColor = "#bfe9ff"; ctx.shadowBlur = 16;
      ctx.strokeStyle = "#e7f7ff"; ctx.lineWidth = 6; trace();
      ctx.shadowBlur = 0; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; trace();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = a * 0.7;
      const grow = Math.min(1, b.t / 0.3);
      oval(b.x, b.y, 14 + 56 * grow, 5 + 13 * grow, "#e9f8ff");
      ctx.restore();
    }
  }
  // 엑스레이 뼈대: 맞은 순간 발끝에서 머리 쪽으로 스캔선이 올라가며 뼈가 드러난다. 다람쥐 몸 크기에 맞춘 대략의 뼈 위치다.
  function drawXrayBones(k, amount) {
    const sweep = clamp((k - 0.06) / 0.42, 0, 1), lineY = 4 - 100 * sweep;
    const X = (x) => p.x + x * p.face, Y = (y) => p.y + y;
    const bone = (points) => { ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.stroke(); };
    ctx.save();
    ctx.beginPath(); ctx.rect(p.x - 90, Y(lineY), 180, Y(12) - Y(lineY)); ctx.clip(); // 스캔선 아래, 이미 지나간 자리만 보인다
    ctx.globalAlpha = amount;
    ctx.strokeStyle = "#e9fdff"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
    ctx.shadowColor = "#6fe7ff"; ctx.shadowBlur = 6;
    bone([[18, -66], [4, -62], [-10, -56], [-22, -48], [-30, -46]]); // 척추
    bone([[-30, -46], [-46, -56], [-54, -70], [-50, -84]]);          // 꼬리뼈
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(X(6), Y(-60 + i * 6), 11, 4, 0, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); } // 갈비뼈
    bone([[-22, -46], [-12, -40]]);       // 골반
    bone([[10, -44], [14, -22], [12, -4]]); // 앞다리
    bone([[-6, -44], [-10, -22], [-8, -4]]); // 뒷다리
    ctx.beginPath(); ctx.arc(X(26), Y(-74), 8, 0, Math.PI * 2); ctx.stroke(); // 머리뼈
    ctx.restore();
    if (sweep < 1) { // 스캔선: 엑스레이 기계가 훑고 지나가는 빛줄
      ctx.save();
      ctx.globalAlpha = amount;
      ctx.strokeStyle = "#c8fbff"; ctx.lineWidth = 2; ctx.shadowColor = "#7fe9ff"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(p.x - 66, Y(lineY)); ctx.lineTo(p.x + 66, Y(lineY)); ctx.stroke();
      ctx.restore();
    }
  }
  // 번개를 맞은 다람쥐: 엑스레이 사진처럼 뼈가 비치다가 뒤로 쓰러졌다 일어난다.
  // 쓰러지는 그림 시트가 아직 없어서, 지금 그림을 눕혀서 보여 준다.
  function drawSquirrelOrStunned() {
    if (!(p.stun > 0)) { if (!drawSquirrelArt()) drawSquirrel(); return; }
    const k = STUN_TIME - p.stun;
    const xray = clamp(k / 0.1, 0, 1) * (1 - clamp((k - 0.56) / 0.12, 0, 1));
    const fall = clamp((k - 0.62) / 0.2, 0, 1) * (1 - clamp((k - 1.0) / 0.3, 0, 1));
    const body = () => { if (!drawSquirrelArt()) drawSquirrel(); };
    ctx.save();
    ctx.translate(p.x, p.y - 20 * fall);
    ctx.rotate(-p.face * fall * 1.42); // 바라보는 쪽의 반대(뒤쪽)로 넘어진다
    ctx.translate(-p.x, -p.y);
    ctx.globalAlpha = 1 - xray * 0.85;
    body();
    if (xray > 0) {
      ctx.globalAlpha = xray;
      ctx.filter = "grayscale(1) invert(1) sepia(1) hue-rotate(170deg) saturate(4) brightness(1.2)";
      body();
      ctx.filter = "none";
      drawXrayBones(k, xray);
    }
    ctx.restore();
  }
  // 번개: 지팡이 끝에서 맞은 적까지 떨리는 선을 긋는다 (콘셉트의 전기 지팡이 느낌)
  function drawLightning(x0, y0, x1, y1) {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, wobble = i === 0 || i === 6 ? 0 : Math.sin(time * 70 + i * 2.7) * 7;
      pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + wobble]);
    }
    ctx.save();
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.shadowColor = "#7fffd4"; ctx.shadowBlur = 12;
    ctx.strokeStyle = "#c8fff0"; ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.restore();
  }
  // 충격 불꽃: 맞은 자리에 노란 별 모양이 잠깐 터졌다 사라진다 (크기는 다람쥐 몸 높이에 맞춘다)
  function drawImpacts() {
    for (const f of impacts) {
      const k = f.t / f.max, R = BODY * (f.big ? 0.42 : 0.3) * (0.45 + 0.55 * easeOut(k));
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.translate(f.x, f.y);
      ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        const a = i * (Math.PI / 3) + 0.3;
        line(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3, Math.cos(a) * R, Math.sin(a) * R, "#fff4b8", 4);
      }
      oval(0, 0, R * 0.28, R * 0.28, "#ffffff");
      ctx.restore();
    }
  }

  // ---------- 뱀 (SNAKE_ENABLED 를 켰을 때만 나온다) ----------
  // 넝쿨에 감겨 기다리다가, 가까이 오면 "쉬익" 예고 후 머리를 뻗어 문다.
  function updateSnake(e, dt) {
    e.timer -= dt;
    if (e.state === "hide") {
      if (e.timer <= 0 && !finish && Math.abs(p.x - e.x) < 230 && Math.abs(p.y - 18 - e.y) < 96) {
        e.state = "warn"; e.timer = 0.6; e.dir = Math.sign(p.x - e.x) || 1;
        popText(e.x, e.y - 98, "쉬익!", "#ffd27a"); tone(1240, 0.14, "sawtooth", 980);
      }
    } else if (e.state === "warn") {
      if (e.timer <= 0) { e.state = "strike"; e.timer = 0.26; e.dir = Math.sign(p.x - e.x) || e.dir; quake(1.2); }
    } else if (e.state === "strike") {
      e.reach = Math.min(1, (0.26 - e.timer) / 0.12);
      if (e.timer <= 0) { e.state = "retreat"; e.timer = 0.36; }
    } else if (e.state === "retreat") {
      e.reach = Math.max(0, e.timer / 0.36);
      if (e.timer <= 0) { e.state = "hide"; e.reach = 0; e.timer = 1.3 + Math.random() * 1.5; }
    }
  }
  function drawSnake(e) {
    const dir = e.dir || 1;
    if (e.stun > 0) oval(e.x, e.y - 52, 30, 14, "#ffde8240");
    if (e.state === "strike" || e.state === "retreat") {
      const img = snakeArt.strike, h = 58, w = h * (img.naturalWidth || 2) / (img.naturalHeight || 1);
      const headX = 14 + BODY * 1.17 * (e.reach || 0);
      ctx.save(); ctx.translate(e.x, e.y); ctx.scale(dir, 1);
      if (ready(img)) ctx.drawImage(img, headX - w * 0.96, -h * 0.5, w, h);
      else { line(0, 0, headX, 0, "#e0bd52", 10); oval(headX, 0, 12, 10, "#e0bd52"); }
      ctx.restore();
      return;
    }
    const img = snakeArt.idle, h = BODY * 1.06, w = h * (img.naturalWidth || 1) / (img.naturalHeight || 1);
    const shake = e.state === "warn" ? Math.sin(time * 40) * 2.2 : 0;
    ctx.save(); ctx.translate(e.x + shake, e.y); ctx.rotate(Math.sin(time * 2.2 + e.x * 0.02) * 0.04);
    if (ready(img)) ctx.drawImage(img, -w * 0.41, -h * 0.94, w, h);
    else { oval(0, -h * 0.5, 12, h * 0.5, "#e0bd52"); oval(0, 0, 14, 10, "#e0bd52"); }
    ctx.restore();
    if (e.state === "warn") {
      oval(e.x, e.y - 118, 9, 9, "#ae3029");
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold 14px system-ui"; ctx.fillText("!", e.x, e.y - 113); ctx.textAlign = "left";
    }
  }

  function spark(x, y, color) { particles.push({ x, y, color, life: 0.52 }); }
  function popText(x, y, text, color) { texts.push({ x, y, text, color, life: 0.9 }); }
  function quake(amount) { shake = Math.max(shake, amount); }
  function puff(x, y) {
    for (let i = 0; i < 2; i++) dust.push({ x: x + (Math.random() - 0.5) * 8, y, vx: (Math.random() - 0.5) * 36 - p.face * 16, vy: -14 - Math.random() * 16, life: 0.42, max: 0.42 });
  }
  function pickup(type) {
    if (type === "pinecone") ammo = maxAmmoFor();
    else if (type === "shield") shield = true;
    else powers[type] = powerDuration[type];
    tone(640, 0.12, "sine", 980);
  }
  // 목숨이 줄어드는 모든 피해는 여기로 모인다.
  function contact() {
    if (p.immune > 0 || powers.gold || fever()) return false;
    if (shield) {
      shield = false; p.immune = 1.5;
      spark(p.x, p.y - 22, "#eaffaa"); tone(400, 0.16, "triangle", 675);
      popText(p.x, p.y - 44, "방패가 막았다!", "#eaffaa");
      return false;
    }
    die();
    return true;
  }
  // 솔방울이 먹구름에 맞았는지 본다. 두 번 맞히면 구름이 흩어지고 번개가 멈춘다.
  function hitCloud(shot) {
    const c = storm?.cloud;
    if (!c?.alive || Math.abs(c.x - shot.x) > 48 || Math.abs(c.y - shot.y) > 26) return false;
    c.hp -= 1; c.shake = 0.3;
    spark(shot.x, shot.y, "#e9f7ff");
    if (c.hp > 0) { popText(c.x, c.y - 40, "먹구름이 흔들렸다!", "#e8f4ff"); return true; }
    c.alive = false; storm.warns = [];
    score(200);
    popText(c.x, c.y - 40, "먹구름이 흩어졌다! +200", "#fff3a0");
    for (let i = 0; i < 3; i++) spark(c.x + (i - 1) * 30, c.y, "#dbeeff");
    quake(1.2); tone(520, 0.2, "triangle", 880);
    return true;
  }
  // 번개: 맞으면 잠깐 멈췄다가 일어난다. 방패와 황금 도토리는 막고, 목숨은 줄지 않는다.
  function zap() {
    if (p.stun > 0 || p.immune > 0 || powers.gold || fever()) return;
    if (shield) {
      shield = false; p.immune = 1.5;
      spark(p.x, p.y - 22, "#eaffaa"); tone(400, 0.16, "triangle", 675);
      popText(p.x, p.y - 44, "방패가 번개를 막았다!", "#eaffaa");
      return;
    }
    p.stun = STUN_TIME; p.throwing = 0; strike = null; ladder = null; climbGrace = 0.4;
    quake(2.2); spark(p.x, p.y - 30, "#fff6a8"); tone(180, 0.35, "sawtooth", 60);
    popText(p.x, p.y - 56, "번개!", "#fff3a0");
  }
  // 폭풍 단계: 먹구름이 다람쥐 머리 위를 따라다니며 번개를 떨어뜨린다. 솔방울로 두 번 맞히면 구름이 흩어진다.
  function updateStorm(dt) {
    const c = storm.cloud;
    storm.flash = Math.max(0, storm.flash - dt * 2.4);
    if (c.alive) {
      c.x += clamp((p.x - c.x) * 2.2 * dt, -260 * dt, 260 * dt);
      c.y += (p.y - 128 - c.y) * Math.min(1, 4 * dt);
      c.shake = Math.max(0, c.shake - dt * 3);
      storm.next -= dt;
      if (storm.next <= 0) {
        storm.warns.push({ x: clamp(p.x + (Math.random() * 2 - 1) * 70, 40, worldW - 40), y: p.y, t: 0.8, cx: c.x, cy: c.y });
        storm.next = 2.8 + Math.random() * 1.6;
      }
      // 솔방울이 바닥나고 줍을 것도 없으면, 다람쥐 곁에 솔방울을 떨어뜨려 구름을 깰 수 있게 한다
      if (ammo === 0 && !items.some((item) => item.type === "pinecone")) {
        storm.refill -= dt;
        if (storm.refill <= 0) { items.push({ type: "pinecone", x: clamp(p.x + 36, 40, worldW - 40), y: p.y - 21 }); storm.refill = 10; }
      }
      // 하늘 번개: 판정 없이 배경에서 번쩍인다
      storm.skyNext -= dt;
      if (storm.skyNext <= 0) {
        storm.sky.push({ seed: Math.random(), t: 0 });
        storm.skyNext = 2.4 + Math.random() * 3.6;
        storm.flash = Math.max(storm.flash, 0.2);
      }
    } else {
      c.fade = Math.max(0, c.fade - dt * 0.9);
    }
    for (const w of storm.warns) w.t -= dt;
    const due = storm.warns.filter((w) => w.t <= 0);
    storm.warns = storm.warns.filter((w) => w.t > 0);
    for (const w of due) strikeAt(w.x, w.y, w.cx, w.cy);
    for (const b of storm.bolts) b.t += dt;
    storm.bolts = storm.bolts.filter((b) => b.t < 0.34);
    for (const sk of storm.sky) sk.t += dt;
    storm.sky = storm.sky.filter((sk) => sk.t < 0.42);
  }
  // 번개가 구름에서 그 자리까지 내려온다. 다람쥐가 그 자리에 있으면 맞는다 (몸이 많이 떠 있으면 피한다).
  function strikeAt(x, y, cx, cy) {
    storm.bolts.push({ x, y, cx, cy, t: 0, seed: Math.random() });
    storm.flash = 0.5;
    quake(1.4);
    if (Math.abs(p.x - x) < 28 && p.y <= y + 14 && p.y >= y - 60) zap();
  }
  // 목숨을 잃는다. 판이 끝나면 결과 화면의 글을 이 판의 기록으로 바꾼다.
  function die() {
    lose();
    if (game.mode !== "over") return;
    document.getElementById("detail").textContent = `${game.level}단계까지 올랐습니다 · 점수 ${document.getElementById("score").textContent} · 최고 ${game.read("deepest", 0)}단계`;
  }
  // 도토리 자물쇠 문: 도토리 8개를 채우기 전에는 통과할 수 없다.
  function doorBarrier() { return collected < total ? map.door : null; }
  function blockByDoor(previousX) {
    const rect = doorBarrier();
    if (!rect) return;
    if (p.y > rect.y + 4 && p.y - 36 < rect.y + rect.h && p.x + halfHit > rect.x && p.x - halfHit < rect.x + rect.w)
      p.x = previousX < rect.x ? rect.x - halfHit : rect.x + rect.w + halfHit;
  }
  function pull(obj, dt) {
    if (!has("magnet")) return;
    const range = perks.magnet ? 170 : 126;
    if (Math.hypot(p.x - obj.x, p.y - 18 - obj.y) < range) {
      obj.x += (p.x - obj.x) * Math.min(1, 8 * dt);
      obj.y += (p.y - 18 - obj.y) * Math.min(1, 8 * dt);
    }
  }
  // 돌풍: 켜져 있는 동안만 밀어낸다. 앞 0.8초는 바람이 불 것을 알려 준다.
  const windBlowing = (zone) => (time + zone.phase) % zone.period < zone.on;
  // 돌풍의 세기(px/s). 다람쥐의 몸 속도에 더해진다.
  const WIND_SPEED = 150;
  // 지금 다람쥐 자리에 부는 돌풍 속도(px/s). 바람막이 망토가 있으면 0이다.
  function windSpeed() {
    if (perks.windproof) return 0;
    let push = 0;
    for (const zone of winds) if (p.x > zone.x0 && p.x < zone.x1 && windBlowing(zone)) push += zone.dir * WIND_SPEED;
    return push;
  }

  function movePlayer(dt) {
    const horizontal = Number(held("right")) - Number(held("left"));
    const direction = powers.poison ? -horizontal : horizontal;
    const climb = Number(held("down")) - Number(held("up"));
    const sticky = standing && map.resin.some((sap) => sap.y === p.y && p.x >= sap.x && p.x <= sap.x + sap.w);
    p.buffer = Math.max(0, p.buffer - dt);
    p.immune = Math.max(0, p.immune - dt);
    p.throwing = Math.max(0, p.throwing - dt);
    p.springCool = Math.max(0, p.springCool - dt);
    p.squash = Math.max(0, p.squash - dt);
    p.leapTime = Math.max(0, p.leapTime - dt);
    p.climbAngle += ((ladder ? p.climbDir : 0) - p.climbAngle) * Math.min(1, dt * 9);
    climbGrace = Math.max(0, climbGrace - dt);
    if (!ladder && climb && !climbGrace) {
      ladder = map.ladders.find((l) => Math.abs(l.x - p.x) <= 16 && p.y >= l.top - 2 && p.y <= l.bottom + 2 && (climb < 0 ? p.y > l.top + 1 : p.y < l.bottom - 1)) ?? null;
    }
    if (ladder && direction) { ladder = null; climbGrace = 0.18; p.grace = 0.1; standing = platformAt(p.x, p.y); }
    if (ladder) {
      standing = null; p.x = ladder.x; p.vx = 0; p.vy = 0; p.airJumps = 0; p.climbDir = climb;
      p.y = clamp(p.y + climb * climbSpeed * dt, ladder.top, ladder.bottom);
      p.gait += Math.abs(climb) * dt * 8;
      if ((climb < 0 && p.y === ladder.top) || (climb > 0 && p.y === ladder.bottom)) { standing = platformAt(p.x, p.y); ladder = null; }
      return false;
    }
    if (direction) p.face = direction;
    p.climbDir = 0;
    // 날개 신발 효과 동안에는 30% 더 빠르다 (공중에서도 같은 속도로 나아간다)
    const speed = (sticky || sapSlow > 0 ? 110 : walk) * (powers.poison ? 0.77 : 1) * (perks.swift ? 1.15 : 1) * (powers.wings ? 1.3 : 1);
    const target = direction * speed;
    if (p.leapTime > 0 && !standing) p.vx = p.leapVx; // 도약 중에는 방향을 바꿀 수 없다
    else p.vx = standing?.type === "ice" ? p.vx + (target - p.vx) * Math.min(1, 3.7 * dt) : target;
    // 돌풍은 몸의 속도에 더해서 움직인다. 등 뒤에서 불면 빨라지고, 맞바람이면 느려지며, 가만히 서 있으면 밀린다.
    const wind = windSpeed();
    const previousX = p.x;
    p.x = clamp(p.x + (p.vx + wind) * dt, halfHit, worldW - halfHit);
    blockByDoor(previousX);
    blockByWalls(previousX);
    if (standing) standing = platformAt(p.x, p.y);
    if (standing && Math.abs(p.vx) > 20) {
      // 다리 동작은 실제 이동 속도(바람 포함)에 맞춰 진행한다. 바람에 밀리기만 할 때는 다리가 움직이지 않는다.
      const before = Math.floor(p.gait / Math.PI);
      p.gait += Math.abs(p.vx + wind) * dt * 0.078;
      if (Math.floor(p.gait / Math.PI) !== before && !sticky) puff(p.x - p.face * 7, p.y);
    }
    p.grace = standing ? 0.1 : Math.max(0, p.grace - dt);
    const wall = !standing && !ladder ? wallSide() : 0;
    if (p.buffer > 0 && wall !== 0) {
      // 벽 점프: 벽 반대쪽으로 튕겨 나가며, 공중 점프 횟수를 되돌린다
      p.buffer = 0; p.grace = 0; p.airJumps = 0; standing = null;
      p.leapVx = -wall * 290; p.leapTime = 0.24; p.face = -wall;
      p.vy = -jumpSpeed * 0.95;
      spark(p.x + wall * halfHit, p.y - 22, "#f9e2be"); tone(420, 0.1, "triangle", 700);
    } else if (p.buffer > 0 && (p.grace > 0 || p.airJumps < airJumpLimit())) {
      // 땅에서 뛰면 첫 점프, 공중에서 다시 누르면 추가 점프
      p.airJumps = p.grace > 0 ? 0 : p.airJumps + 1;
      p.buffer = 0; p.grace = 0; standing = null;
      p.vy = -(sticky ? 285 : jumpSpeed);
      spark(p.x, p.y - 1, "#f9e2be"); tone(p.airJumps ? 380 : 300, 0.1, "triangle", p.airJumps ? 640 : 560);
    }
    if (!standing) {
      const previousY = p.y;
      p.vy += gravity * dt;
      if (wallSide() !== 0 && p.vy > 150) p.vy = 150; // 벽에 붙어 천천히 미끄러진다
      if (powers.wings && held("jump") && p.vy > 95) p.vy = Math.max(95, p.vy - 1700 * dt);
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
          p.y = landing.y; p.vy = 0; standing = landing; p.airJumps = 0;
        }
      }
      if (p.y > HEIGHT + 36) { die(); return true; }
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
        gold++; score(175); pickup("gold"); timer += 12;
        popText(spot.x, spot.y - 26, "★ +175 · 겨울 +12초", "#ffdf63"); quake(1.5);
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

  // 멧돼지: 평소에는 어슬렁거리다 쉰다. 플레이어가 같은 바닥에서 가까우면 뒷걸음질하며 땅을 긁는 예고를 한 뒤 그 방향으로 돌진한다. 벽에 부딪히면 멈춘다.
  const BOAR_RUSH = 340;
  function updateBoar(e, dt) {
    if (e.cool === undefined) e.cool = 1.2;
    const cruise = e.cruise || (e.cruise = Math.abs(e.vx) || 60);
    e.cool = Math.max(0, e.cool - dt);
    const r = e.rush;
    if (r?.phase === "windup") {
      r.t -= dt;
      if (Math.random() < dt * 12) puff(e.x - r.dir * 14, GROUND - 2);
      if (r.t <= 0) { r.phase = "run"; r.t = 0.95; tone(170, 0.14, "triangle", 120); }
      return;
    }
    if (r?.phase === "run") {
      r.t -= dt;
      e.x += r.dir * BOAR_RUSH * dt;
      if (Math.random() < dt * 16) puff(e.x - r.dir * 18, GROUND - 2);
      const blocked = r.dir > 0 ? e.x >= e.high : e.x <= e.low;
      if (blocked || r.t <= 0) {
        e.x = clamp(e.x, e.low, e.high);
        if (blocked) spark(e.x + r.dir * 14, GROUND - 16, "#deb990");
        e.rush = null; e.vx = r.dir * cruise; e.rest = blocked ? 1.1 : 0.4; e.cool = 2.4 + Math.random() * 1.2;
      }
      return;
    }
    const dir = Math.sign(p.x - e.x) || 1;
    const room = dir > 0 ? e.high - e.x : e.x - e.low;
    if (e.cool <= 0 && room > 60 && Math.abs(p.y - 13 - e.y) < 40 && Math.abs(p.x - e.x) < 230) {
      e.rush = { phase: "windup", t: 0.6, dir };
      e.vx = dir * cruise;
      return;
    }
    if (e.rest > 0) { e.rest -= dt; if (e.rest <= 0 && Math.random() < 0.5) e.vx = -e.vx; return; }
    e.walk = (e.walk || 0) + Math.abs(e.vx) * dt;
    if (e.walk >= (e.stride || (e.stride = 140 + Math.random() * 170))) { e.walk = 0; e.stride = 0; e.rest = 0.5 + Math.random() * 1.1; return; }
    e.x += e.vx * dt;
    if (e.x > e.high || e.x < e.low) { e.x = clamp(e.x, e.low, e.high); e.vx = -e.vx; }
  }

  // 전갈: 협곡 바닥을 오간다. 다람쥐가 가까이 오면 꼬리를 들고(0.42초), 쏘고(0.34초), 쉰다.
  // 쏘는 판정은 hitEnemies에서 한다.
  function updateScorpion(e, dt) {
    e.cool = Math.max(0, (e.cool ?? 0.6) - dt);
    if (e.phase === "raise") {
      e.face = Math.sign(p.x - e.x) || e.face || 1;
      e.t += dt;
      if (e.t >= 0.42) { e.phase = "sting"; e.t = 0; e.stung = false; tone(330, 0.08, "triangle", 165); }
      return;
    }
    if (e.phase === "sting") {
      e.t += dt;
      if (e.t >= 0.34) { e.phase = "recover"; e.t = 0; e.cool = 1.6; }
      return;
    }
    if (e.phase === "recover") {
      e.t += dt;
      if (e.t >= 0.4) e.phase = null;
      return;
    }
    if (e.cool <= 0 && Math.abs(p.x - e.x) < 110 && Math.abs(p.y - e.y) < 40) { e.phase = "raise"; e.t = 0; return; }
    e.face = Math.sign(e.vx) || 1;
    e.x += e.vx * dt;
    if (e.x > e.high || e.x < e.low) { e.x = clamp(e.x, e.low, e.high); e.vx = -e.vx; }
  }
  function updateEnemies(dt) {
    for (const e of enemies) {
      if (e.type === "snake") { if (e.stun > 0) e.stun = Math.max(0, e.stun - dt); else updateSnake(e, dt); continue; }
      if (e.type === "scorpion") { if (e.stun > 0) { e.stun = Math.max(0, e.stun - dt); e.phase = null; } else updateScorpion(e, dt); continue; }
      if (e.stun > 0) { e.stun = Math.max(0, e.stun - dt); continue; }
      if (e.type === "spider") {
        e.y += e.vx * dt * (1 + 0.5 * Math.sin(time * 2.2 + e.low * 0.05));
        if (e.y > e.high || e.y < e.low) { e.y = clamp(e.y, e.low, e.high); e.vx = -e.vx; }
        continue;
      }
      if (e.dive) {
        const { x, y, endX, endY } = e.dive;
        if (e.dive.warning > 0) { e.dive.warning = Math.max(0, e.dive.warning - dt); continue; }
        e.dive.progress = Math.min(1, e.dive.progress + dt * (!e.boss ? 2.3 : e.hp <= 2 ? 2.15 : 1.65));
        const t = e.dive.progress;
        e.x = x + (endX - x) * t; e.y = y + (endY - y) * t;
        e.dive.trail = [...(e.dive.trail || []).slice(-5), { x: e.x, y: e.y }];
        if (t === 1) {
          e.dive = null;
          if (e.boss) {
            e.stun = 1.15; e.next = 1.2;
            const branch = platformAt(e.x, e.y + 12);
            if (branch?.type === "rot" && branch.collapse === undefined) branch.collapse = 0.22;
            spark(e.x, e.y + 13, "#deb990"); tone(148, 0.22, "triangle", 76);
          } else {
            // 일반 부엉이는 내려꽂힌 뒤 잠깐 쉰다. 높이는 아래 움직임이 다시 회복시킨다.
            e.next = Math.max(e.next, 0.8);
            spark(e.x, e.y + 14, "#e8dcc4"); tone(200, 0.1, "triangle", 120);
          }
        }
        continue;
      }
      if (e.type === "hedgehog") { updateBoar(e, dt); continue; }
      const patrol = e.type === "beetle";
      const charge = e.type === "beetle" && Math.abs(p.x - e.x) < 170 && Math.abs(p.y - e.y) < 40;
      if (patrol && !charge) {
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
      if (charge) e.vx = Math.sign(p.x - e.x || 1) * Math.abs(e.vx);
      e.x += e.vx * dt * (charge ? 1.3 : 1);
      if (e.x > e.high || e.x < e.low) { e.x = clamp(e.x, e.low, e.high); e.vx = -e.vx; }
      if (e.type === "bee") {
        e.y = e.base + Math.sin(time * 5 + e.low) * 6;
        if (Math.abs(p.x - e.x) < 190 && (e.next -= dt) <= 0) {
          e.next = 2;
          falling.push({ x: e.x, y: e.y + 9, vx: 0, vy: 40, honey: true });
        }
      }
      if (e.type === "owl" && Math.abs(p.x - e.x) < 760) {
        // 일반 부엉이는 가끔 갑자기 급강한다. 예고 그림자를 보여 준 뒤 플레이어 쪽으로 내려꽂힌다. 보스는 아래 보스 급강을 쓴다.
        if (!e.boss && (e.swoop = (e.swoop ?? 2.6) - dt) <= 0 && Math.abs(p.x - e.x) < 300) {
          e.swoop = 4.2 + Math.random() * 2.4;
          e.dive = { x: e.x, y: e.y, endX: p.x, endY: p.y - 16, warning: 0.7, progress: 0, trail: [] };
          tone(300, 0.14, "triangle", 150);
          continue;
        }
        e.next -= dt;
        e.y += (285 + Math.sin(time * (e.boss && e.hp <= 2 ? 3.5 : 2.4)) * (e.boss ? 75 : 22) - e.y) * Math.min(1, 5 * dt);
        if (e.next <= 0) {
          if (e.boss && ++e.attack % 3 === 0) {
            e.dive = { x: e.x, y: e.y, endX: clamp(p.x, e.low - 170, e.high + 64), endY: p.y - 12, warning: 0.65, progress: 0 };
            tone(240, 0.17, "triangle", 410);
            continue;
          }
          e.next = e.boss ? (e.hp <= 2 ? 1.05 : 1.6) : 2.2;
          const aim = clamp((p.x - e.x) * 0.63, -160, 160);
          for (const offset of e.boss ? [-72, 0, 72] : [0]) falling.push({ x: e.x, y: e.y + 10, vy: 92, vx: aim + offset, feather: !!e.boss });
          if (e.boss) refillBossAmmo(e);
        }
      }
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
        // 열매와 고드름은 땅에 떨어지면 사라진다.
        if ((hazard.nut || hazard.icicle) && hazard.y >= GROUND - 12) { hazard.done = true; spark(hazard.x, GROUND - 12, "#c9a06a"); }
      }
    }
    falling = falling.filter((h) => !h.done && h.y < HEIGHT + 30);
    for (const roll of rolls) roll.x += roll.vx * dt;
    rolls = rolls.filter((roll) => roll.x > Math.max(0, camera - 300));
  }

  // 조각마다 정해 둔 장애물 발생기: 굴러오는 통나무와 떨어지는 열매를 플레이어가 가까이 있을 때만 만든다.
  function updateSpawners(dt) {
    for (const spawner of spawners) {
      spawner.next -= dt;
      if (spawner.next > 0) continue;
      spawner.next = spawner.every * (0.8 + Math.random() * 0.4);
      if (p.x < spawner.x0 - 360 || p.x > spawner.x1 + 360) continue;
      if (spawner.kind === "log") rolls.push({ x: spawner.x1 + 40, y: GROUND - 18, vx: -190 - game.level * 6 });
      else falling.push({ x: spawner.x0 + Math.random() * (spawner.x1 - spawner.x0), y: 115, vx: 0, vy: 70, nut: spawner.kind === "nut", icicle: spawner.kind === "icicle", warning: 0.62 });
    }
  }

  function hitEnemies() {
    for (const e of enemies) {
      if (e.type === "snake") {
        // 뱀은 머리를 뻗을 때만 닿는다. 기절한 뱀은 물지 못한다.
        if (e.state === "strike" && !e.stun) {
          const hx = e.x + e.dir * (14 + BODY * 1.17 * e.reach), hy = e.y + 2;
          if (Math.abs(hx - p.x) < 16 + halfHit && hy + 12 > p.y - 38 && hy - 12 < p.y) {
            e.state = "retreat"; e.timer = 0.36;
            popText(p.x, p.y - 48, "물렸다!", "#ff9b8a");
            if (contact()) return true;
          }
        }
        continue;
      }
      if (e.boss && e.stun && p.vy > 110 && p.y < e.y - 3 && p.y > e.y - 45 && Math.abs(p.x - e.x) < 34) {
        strikeBoss(e); p.vy = -420; spark(e.x, e.y - 18, "#ffed76");
        continue;
      }
      if (e.type === "scorpion" && e.phase === "sting" && !e.stung && !e.stun && Math.abs(p.x - (e.x + e.face * 36)) < 26 && Math.abs(p.y - (e.y - 12)) < 30) {
        // 꼬리 침이 다람쥐에 닿았다. 방패와 황금 도토리, 무적은 막는다.
        e.stung = true; popText(p.x, p.y - 48, "쏘였다!", "#ffb08a");
        if (contact()) return true;
      }
      const box = e.boss ? [37, 30] : e.type === "bee" ? [BODY * 0.34, BODY * 0.32] : e.type === "hedgehog" ? [30, 23] : [25, 23];
      if (e.stun || !near(e.x, e.y, box[0], box[1])) continue;
      if ((powers.gold || fever()) && !e.boss) {
        e.defeated = true; score(100); spark(e.x, e.y, "#ffd96a"); popText(e.x, e.y - 26, "+100", "#ffd96a");
        continue;
      }
      if (p.vy > 80 && p.y - e.y < 10 && (e.type === "beetle" || e.type === "scorpion")) {
        e.stun = 3; p.vy = -350; score(50);
        popText(e.x, e.y - 30, "+50 밟기", "#c6f087"); tone(390, 0.12, "triangle", 635);
        continue;
      }
      if (!powers.frost && contact()) return true;
    }
    if (powers.frost) return false;
    // 가시 덤불: 땅에 서 있을 때만 닿는다. 뛰어넘으면 피해가 없다.
    if (standing?.y === GROUND && !has("thorn") && thorns.some((zone) => p.x > zone.x0 && p.x < zone.x1) && contact()) return true;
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

  // 단계를 깼다. 마지막 단계가 아니면 축복 카드 3장을 보여 준다.
  function completeFloor() {
    finish = true;
    score(Math.ceil(timer) * 3 + gold * 100);
    quake(5);
    const rank = map.golds > 0 && gold === map.golds && timer >= 100 ? "S" : (gold >= 2 || timer >= 90) ? "A" : "B";
    summary = `${game.level}단계 클리어 · 등급 ${rank} · 황금 도토리 ${gold}/${map.golds} · 최대 ${peakCombo}콤보`;
    if (game.level >= FLOORS) {
      results.textContent = summary;
      results.hidden = false;
      resultUntil = performance.now() + 3900;
      advance();
      return;
    }
    choices = pickCards(3);
    focus = 1;
    choosing = true;
    tone(523, 0.14, "sine", 784);
  }

  function pickCards(count) {
    const options = CARDS.filter((card) => !perks[card.key]);
    const picked = [];
    while (picked.length < count && options.length) picked.push(options.splice(Math.floor(Math.random() * options.length), 1)[0]);
    return picked;
  }

  function chooseCard(index) {
    if (!choosing) return;
    const card = choices[index];
    if (!card) return;
    choosing = false;
    choices = [];
    perks[card.key] = true;
    card.apply?.();
    tone(690, 0.14, "triangle", 920);
    advance();
  }

  // 카드 세 장의 위치(960×540 화면 기준)
  function cardAt(x, y) {
    for (let i = 0; i < 3; i++) {
      const left = 105 + i * 260;
      if (x >= left && x <= left + 230 && y >= 150 && y <= 420) return i;
    }
    return -1;
  }

  function drawCardChoice() {
    ctx.save();
    ctx.fillStyle = "#050d1ccc"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#e9fbff"; ctx.font = "800 30px system-ui, sans-serif";
    ctx.fillText("축복 하나를 고르세요", W / 2, 88);
    ctx.font = "600 16px system-ui, sans-serif"; ctx.fillStyle = "#bfe4f2";
    ctx.fillText(summary, W / 2, 124);
    choices.forEach((card, i) => {
      const x = 105 + i * 260, y = 150, focused = i === focus;
      ctx.fillStyle = focused ? "#1b3d55" : "#102838";
      ctx.fillRect(x, y, 230, 270);
      ctx.strokeStyle = focused ? "#ffe27a" : "#5f8ca5"; ctx.lineWidth = focused ? 3 : 1.5;
      ctx.strokeRect(x, y, 230, 270);
      ctx.fillStyle = "#ffe27a"; ctx.font = "54px system-ui, sans-serif";
      ctx.fillText(card.icon, x + 115, y + 66);
      ctx.fillStyle = "#f2fbff"; ctx.font = "800 22px system-ui, sans-serif";
      ctx.fillText(card.name, x + 115, y + 132);
      ctx.fillStyle = "#c7e6f4"; ctx.font = "500 15px system-ui, sans-serif";
      card.lines.forEach((line, k) => ctx.fillText(line, x + 115, y + 174 + k * 24));
      ctx.fillStyle = "#8fb8d0"; ctx.font = "700 13px system-ui, sans-serif";
      ctx.fillText(`${i + 1}번`, x + 115, y + 250);
    });
    ctx.fillStyle = "#9cc3d6"; ctx.font = "500 14px system-ui, sans-serif";
    ctx.fillText("1·2·3 또는 ← →로 고르고, 스페이스나 Z로 확정합니다. 클릭이나 터치로도 고를 수 있습니다.", W / 2, 470);
    ctx.restore();
  }

  function update(dt) {
    if (finish || choosing) return;
    time += dt;
    sapSlow = Math.max(0, sapSlow - dt);
    timer = Math.max(0, timer - dt);
    shake = Math.max(0, shake - dt * 2.4);
    texts = texts.filter((t) => (t.life -= dt) > 0);
    trail = trail.filter((t) => (t.life -= dt) > 0);
    dust = dust.filter((d) => (d.life -= dt) > 0);
    seeds = seeds.filter((s) => {
      s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 1 - Math.min(1, 2.2 * dt); s.vy += 70 * dt; s.rot += s.spin * dt;
      return s.life > 0;
    });
    for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 40 * dt; }
    for (const t of texts) t.y -= 34 * dt;
    if (timer === 0) { popText(p.x, p.y - 50, "겨울이 왔다!", "#bfe9ff"); die(); return; }
    for (const key of Object.keys(powers)) {
      powers[key] -= dt;
      if (powers[key] <= 0) delete powers[key];
    }
    if (p.stun > 0) p.stun = Math.max(0, p.stun - dt); // 번개에 맞고 멈춰 있는 시간
    if (storm) updateStorm(dt);
    if (movePlayer(dt)) return;
    if ((fever() || powers.wings || powers.magnet) && Math.abs(p.vx) + Math.abs(p.vy) > 70)
      trail.push({ x: p.x - p.face * 8, y: p.y - 22, color: fever() ? `hsl(${(time * 320) % 360},100%,74%)` : powers.wings ? "#fff1c9" : "#c6f087", life: 0.36, max: 0.36 });
    // 날개 신발: 빠르게 달리면 등 뒤로 단풍씨가 흩날리고, 가끔 반짝인다
    if (powers.wings && Math.abs(p.vx) > 150) {
      if (Math.random() < dt * 26) seeds.push({ x: p.x - p.face * (10 + Math.random() * 6), y: p.y - 30 + (Math.random() - 0.5) * 14, vx: -p.face * (110 + Math.random() * 90), vy: -10 - Math.random() * 40, rot: Math.random() * 6.28, spin: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 6), life: 0.9, max: 0.9, color: ["#f0c99b", "#ffe2a8", "#d9864a"][Math.floor(Math.random() * 3)] });
      if (Math.random() < dt * 8) spark(p.x - p.face * 14, p.y - 30, "#ffe9a8");
    }
    const nextCheck = map.checkpoints[checkpointIndex];
    if (nextCheck && p.x >= nextCheck.x) {
      checkpointIndex++;
      spark(nextCheck.x, GROUND - 55, "#ffdc7f"); tone(560, 0.16, "sine", 1080);
      popText(nextCheck.x, GROUND - 80, "나무 표식 저장", "#ffdc7f");
    }
    elevation += (clamp((GROUND - p.y) / 2, 0, 120) - elevation) * 0.09;
    camera += (clamp(p.x - W * 0.35, 0, worldW - W) - camera) * (1 - 0.9 ** (dt * 60));
    collectAcorns(dt);
    collectFruits(dt);
    if (!powers.frost) { updateEnemies(dt); updateSpawners(dt); }
    for (const shot of shots) {
      shot.life -= dt;
      shot.x += shot.vx * dt;
      shot.y += (shot.vy += 580 * dt) * dt;
      if (shot.life > 0 && hitCloud(shot)) { shot.life = 0; continue; }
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
    updateStrike(dt);
    if (hitEnemies()) return;
    enemies = enemies.filter((enemy) => !enemy.defeated);
    particles = particles.filter((q) => (q.life -= dt) > 0);
    if (p.x >= map.exit.x - 12 && collected >= total && !enemies.some((e) => e.boss)) completeFloor();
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
    const backdrop = stageArt[map.themeIndex];
    if (ready(backdrop)) {
      // 그림 배경: 판이 나아갈수록 화면이 천천히 옆으로 움직인다
      const pan = clamp(camera / (worldW - W), 0, 1), bw = W * 1.08, bh = H * 1.08;
      ctx.drawImage(backdrop, -pan * (bw - W), -(bh - H) / 2, bw, bh);
      if (enemies.some((e) => e.boss && e.hp <= 2)) { ctx.fillStyle = "#44174b50"; ctx.fillRect(0, 0, W, H); }
      if (storm) drawStormSky();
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
    if (t.type === "trunk") {
      // 나무 벽은 두 칸 높이다. 그림은 세 칸짜리 원본의 위쪽 2/3만 써서 찌그러지지 않게 한다. 맨 위 칸에서 한 번 그린다.
      if (t.y === 9 * TILE) {
        if (ready(trunkArt)) ctx.drawImage(trunkArt, 0, 0, trunkArt.naturalWidth, trunkArt.naturalHeight * 2 / 3, t.x, t.y, TILE, 2 * TILE);
        else { ctx.fillStyle = "#7a4b28"; ctx.fillRect(t.x, t.y, TILE, 2 * TILE); }
      }
      return;
    }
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
    // 올라가는 동안 잎이 아래로 흘러 보이게 한다 (내려갈 때는 위로)
    const flow = ladder === l && p.climbDir ? (((time * 150 * -p.climbDir) % 18) + 18) % 18 : 0;
    for (let y = l.top + 12; y < l.bottom; y += 18) {
      const side = Math.round(y / 18) % 2 ? 1 : -1;
      oval(l.x + side * 11, y + flow, 6.5, 2.8, map.theme.moss, side * 0.6);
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
  // 가시 덤불: 땅 위에 솟은 가시 뭉치. 서 있으면 닿는다.
  function drawThorns(zone) {
    for (let x = zone.x0; x < zone.x1; x += 14) {
      path([[x, GROUND], [x + 7, GROUND - 18], [x + 14, GROUND]], "#4f7a33");
      path([[x + 7, GROUND], [x + 10, GROUND - 10], [x + 14, GROUND]], "#2d4f22");
    }
    line(zone.x0, GROUND, zone.x1, GROUND, "#2d4f22", 2);
  }
  // 돌풍: 바람이 불 때는 진한 줄, 불기 직전에는 흐린 줄로 알려 준다.
  function drawWind(zone) {
    const phase = (time + zone.phase) % zone.period;
    const active = phase < zone.on, warning = !active && phase > zone.period - 0.8;
    if (!active && !warning) return;
    const span = zone.x1 - zone.x0;
    ctx.save();
    ctx.globalAlpha = active ? 0.8 : 0.35;
    ctx.strokeStyle = "#f3fff6"; ctx.lineWidth = 2; ctx.lineCap = "round";
    for (let i = 0; i < 10; i++) {
      const travel = ((time * 360 * zone.dir + i * 97) % span + span) % span;
      const x = zone.x0 + (zone.dir > 0 ? travel : span - travel);
      const y = GROUND - 40 - (i % 5) * 34;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + zone.dir * 30, y - 4); ctx.stroke();
    }
    ctx.restore();
  }
  // 도토리 자물쇠 문: 칸 8개가 도토리로 채워진다.
  function drawDoor() {
    const x = map.door.x, y = GROUND, filled = Math.min(total, collected), open = collected >= total;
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
    const x = map.exit.x, y = GROUND, final = map.final;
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
    if (h.nut && h.warning > 0) {
      // 열매가 떨어질 자리를 땅에 미리 표시한다.
      oval(h.x, GROUND - 8, 13, 4, "#a22d4070");
      ctx.fillStyle = "#ffd0d0"; ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("!", h.x, GROUND - 30);
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
      return;
    }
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
    if (h.nut) {
      // 가시 열매: 가시가 돌아가며 떨어진다.
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + h.y * 0.04;
        line(h.x + Math.cos(a) * 6, h.y + Math.sin(a) * 6, h.x + Math.cos(a) * 12, h.y + Math.sin(a) * 12, "#5a3b22", 2);
      }
      oval(h.x, h.y, 7, 7, "#9a6a3a"); oval(h.x - 2.5, h.y - 2.5, 2.2, 2.2, "#e8c08a");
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
    if (e.type === "hedgehog") return drawBoar(e);
    return drawArt(enemyArt[e.type], e.x, e.y - 1, e.type === "spider" ? 46 : 36, e.type !== "spider" && e.vx > 0);
  }
  // 멧돼지: 걸을 때는 몸이 살짝 튀고, 돌진할 때는 빠르게 튀며 바람 줄기를 남긴다. 준비할 때는 몸을 떤다. 걷기·돌진 그림이 있으면 그 그림을 쓴다.
  function drawBoar(e) {
    const r = e.rush, rushing = r?.phase === "run", winding = r?.phase === "windup";
    const walking = !rushing && !winding && !(e.rest > 0);
    const bob = rushing ? -Math.abs(Math.sin(time * 26)) * 4 : walking ? -Math.abs(Math.sin(time * 11)) * 2 : 0;
    const shake = winding ? Math.sin(time * 48) * 1.6 : 0;
    if (rushing) {
      ctx.strokeStyle = "#ffffff80"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const sx = e.x - r.dir * (26 + i * 10), sy = e.y - 30 + i * 13;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - r.dir * (20 + i * 4), sy); ctx.stroke();
      }
      ctx.lineCap = "butt";
    }
    let img = enemyArt.hedgehog;
    if (enemyFrames && rushing && enemyFrames.boarCharge.every(ready)) img = enemyFrames.boarCharge[Math.floor(time * 16) % enemyFrames.boarCharge.length];
    else if (enemyFrames && winding && enemyFrames.boarWindup.every(ready)) img = enemyFrames.boarWindup[Math.floor(time * 10) % enemyFrames.boarWindup.length];
    else if (enemyFrames && walking && enemyFrames.boarRun.every(ready)) img = enemyFrames.boarRun[Math.floor(time * 9) % enemyFrames.boarRun.length];
    // 발이 땅(e.y + 12)에 닿도록 그림 가운데를 높이의 절반만큼 위에 둔다.
    // 그림이 한 장뿐일 때도 달리는 느낌이 나도록 발 위치를 기준으로 몸을 늘였다 줄이고 기울인다 (달리기 그림이 오면 그 그림을 쓴다)
    const gait = rushing ? time * 20 : walking ? time * 9 : winding ? time * 48 : 0;
    const stretch = rushing ? 0.09 : walking ? 0.045 : winding ? 0.02 : 0;
    const dirSign = e.vx > 0 ? 1 : -1;
    ctx.save();
    ctx.translate(e.x + shake, e.y + 12);
    ctx.rotate(Math.sin(gait) * (rushing ? 0.07 : 0.03) * dirSign);
    ctx.scale(1 + Math.sin(gait + 1.2) * stretch, 1 - Math.sin(gait + 1.2) * stretch * 1.4);
    const ok = drawArt(img, 0, -BOAR_H / 2 + bob, BOAR_H, e.vx > 0);
    ctx.restore();
    if (rushing && !reduced.matches && Math.sin(gait) > 0.9) {   // 돌진 중 발밑 먼지
      for (let i = 0; i < 2; i++) oval(e.x - r.dir * (14 + i * 9), e.y + 10 - i * 2, 4 - i, 2.5, "#d9c7a280");
    }
    return ok;
  }
  // 전갈: 이미지 없이 그린다. 집게, 넓은 앞몸, 다섯 마디 꼬리와 독주머니·침, 다리 네 쌍을 겹쳐 그린다.
  // 음영은 방사형 그라데이션으로 주고, 꼬리와 집게는 상태에 따라 움직인다(평소, 들기, 쏘기, 되돌리기).
  // 발은 e.y + 12(땅)에 닿는다.
  function drawScorpion(e) {
    const f = e.face || 1;
    const walking = !e.phase && Math.abs(e.vx) > 0;
    const step = walking ? Math.sin(time * 11) * 2.4 : 0;
    const frac = (length) => clamp(e.t / length, 0, 1);
    const mix = (a, b, s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
    const OUT = "#1d0f0a";
    // 빛은 왼쪽 위에서 온다고 보고, 밝은 쪽을 옮긴 방사형 그라데이션으로 입체감을 준다
    const shade = (x, y, r, light, dark) => {
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.2);
      g.addColorStop(0, light); g.addColorStop(0.5, light); g.addColorStop(1, dark);
      return g;
    };
    const blob = (x, y, rx, ry, angle, light, dark) => {
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
      ctx.fillStyle = shade(x, y, Math.max(rx, ry), light, dark); ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = OUT; ctx.stroke();
    };
    const REST = [8, -44], UP = [4, -66], STRIKE = [40, -26];
    let tip = REST, open = 1;
    if (e.phase === "raise") { const s = frac(0.42); tip = mix(REST, UP, s); open = 1 + 3 * s; }
    else if (e.phase === "sting") { const s = frac(0.12); tip = mix(UP, STRIKE, s); open = 4; }
    else if (e.phase === "recover") { const s = frac(0.4); tip = mix(STRIKE, REST, s); open = 4 - 3 * s; }
    // 꼬리 곡선: 몸 뒤에서 시작해 등 위로 올라가, 침이 있는 끝으로 내려온다
    const P0 = [-16, -13], P1 = [-40, -36], P2 = [tip[0] - 22, tip[1] - 18], P3 = tip;
    const at = (t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * P0[i] + 3 * u * u * t * P1[i] + 3 * u * t * t * P2[i] + t * t * t * P3[i]); };
    const tangentAt = (t) => { const u = 1 - t; const d = [0, 1].map((i) => 3 * (u * u * (P1[i] - P0[i]) + 2 * u * t * (P2[i] - P1[i]) + t * t * (P3[i] - P2[i]))); return Math.atan2(d[1], d[0]); };
    const endAngle = tangentAt(1), ux = Math.cos(endAngle), uy = Math.sin(endAngle), nx = -uy, ny = ux;
    const tailPath = () => { ctx.beginPath(); ctx.moveTo(P0[0], P0[1]); ctx.bezierCurveTo(P1[0], P1[1], P2[0], P2[1], P3[0], P3[1]); };
    ctx.save();
    ctx.translate(e.x, e.y + 12);
    ctx.scale(f, 1);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    // 바닥 그림자
    oval(0, 0.5, 25, 3.2, "rgba(40,20,10,0.28)");
    // 다리 네 쌍: 세 마디씩, 걸을 때 번갈아 움직인다
    for (let i = 0; i < 4; i++) {
      const ax = -13 + i * 7, s = i % 2 ? step : -step;
      const kx = ax - 4 + s * 0.6, ky = -3.5, fx = ax - 8 + s, fy = -1;
      const leg = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, -7); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.lineTo(fx - 1.8, 0.4); ctx.stroke(); };
      leg(3.6, OUT); leg(2.2, "#4a2514");
    }
    // 꼬리: 밑줄기를 먼저 깔고, 다섯 마디를 뒤에서 앞으로 겹쳐 그린다
    tailPath(); ctx.strokeStyle = OUT; ctx.lineWidth = 10; ctx.stroke();
    tailPath(); ctx.strokeStyle = "#5a2b16"; ctx.lineWidth = 8; ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const t = 0.12 + i * 0.16, c = at(t), r = 6.4 - i * 0.6;
      blob(c[0], c[1], r * 1.2, r * 0.95, tangentAt(t), "#d28f5c", "#6a3519");
    }
    // 독주머니: 꼬리 끝의 둥근 덩어리
    blob(P3[0], P3[1], 6, 5, endAngle, "#b8703f", "#2a140b");
    oval(P3[0] - 2, P3[1] - 2, 1.6, 1.1, "rgba(255,240,215,0.55)", endAngle);
    // 침: 독주머니 앞에서 굽어 나와 가늘고 뾰족하다
    const A = [P3[0] + ux * 3, P3[1] + uy * 3];
    const Q = [P3[0] + ux * 11, P3[1] + uy * 11 - 1.5];
    const T = [P3[0] + ux * 16 + nx * 2.2, P3[1] + uy * 16 + ny * 2.2];
    const sg = ctx.createLinearGradient(A[0], A[1], T[0], T[1]);
    sg.addColorStop(0, "#3a1f14"); sg.addColorStop(0.7, "#7a4a2a"); sg.addColorStop(1, "#f3dca8");
    ctx.beginPath(); ctx.moveTo(A[0] + nx * 2.2, A[1] + ny * 2.2);
    ctx.quadraticCurveTo(Q[0] + nx * 1.4, Q[1] + ny * 1.4, T[0], T[1]);
    ctx.quadraticCurveTo(Q[0] - nx * 0.6, Q[1] - ny * 0.6, A[0] - nx * 2.2, A[1] - ny * 2.2);
    ctx.closePath(); ctx.fillStyle = sg; ctx.fill(); ctx.lineWidth = 0.9; ctx.strokeStyle = OUT; ctx.stroke();
    // 뒷몸: 마디 판이 겹친 넓은 배
    blob(-6, -10, 11.5, 7.6, 0, "#c07a4a", "#4a2514");
    for (const x of [-13, -9, -5, -1]) { ctx.beginPath(); ctx.moveTo(x, -17); ctx.quadraticCurveTo(x + 1.2, -10, x - 0.6, -3.6); ctx.strokeStyle = "#3a1c10"; ctx.lineWidth = 1.1; ctx.stroke(); }
    oval(-7, -15.5, 6, 1.5, "rgba(255,220,180,0.35)");
    // 앞몸(가슴판): 둥글고 넓은 방패 모양
    ctx.beginPath(); ctx.moveTo(-1, -4);
    ctx.bezierCurveTo(-2, -15, 8, -20.5, 15, -16.5);
    ctx.bezierCurveTo(20.5, -14, 20.5, -8, 17.5, -6);
    ctx.bezierCurveTo(12, -3, 4, -3, -1, -4);
    ctx.closePath();
    ctx.fillStyle = shade(9, -11, 12, "#d6925f", "#4f2814"); ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = OUT; ctx.stroke();
    // 눈 네 개 (가운데 둘, 옆 둘)
    for (const [x, y, r] of [[9.5, -15.2, 1.4], [13.2, -16.2, 1.2], [7.2, -14.2, 1.0], [11.6, -13.4, 0.9]]) {
      oval(x, y, r, r, "#0e0705"); oval(x - r * 0.35, y - r * 0.35, r * 0.35, r * 0.35, "rgba(255,245,220,0.9)");
    }
    // 집게 팔: 두 마디, 가운데가 굵다
    blob(20, -11.5, 4.6, 2.8, -0.25, "#c97c4c", "#4a2514");
    blob(25.5, -13.6, 4, 2.3, -0.3, "#c97c4c", "#4a2514");
    // 손바닥
    blob(31, -15.5, 6.2, 4.6, 0, "#d28f5c", "#4a2514");
    // 위 손가락(고정): 벌리면 위로 열린다
    ctx.beginPath(); ctx.moveTo(27.5, -19.5); ctx.quadraticCurveTo(36, -22.5 - open * 0.25, 44, -20.5 - open * 0.3); ctx.quadraticCurveTo(37, -18.6, 34.5, -16.2); ctx.closePath();
    ctx.fillStyle = "#b8703f"; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = OUT; ctx.stroke();
    // 아래 손가락(움직이는): 벌리면 아래로 열린다
    ctx.beginPath(); ctx.moveTo(28, -12.8); ctx.quadraticCurveTo(36, -11.8, 44, -11 + open * 0.9); ctx.quadraticCurveTo(37, -12.6 + open * 0.2, 32, -10.4); ctx.closePath();
    ctx.fillStyle = "#b8703f"; ctx.fill(); ctx.stroke();
    ctx.restore();
    if (e.stun > 0) for (let i = 0; i < 3; i++) { const a = time * 6 + i * 2.1; oval(e.x + Math.cos(a) * 11, e.y - 58 + Math.sin(a) * 3, 2.4, 2.4, "#ffe36e"); }
    if (e.phase === "raise") { ctx.save(); ctx.fillStyle = "#ff6a4a"; ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center"; ctx.fillText("!", e.x, e.y - 70); ctx.restore(); }
  }
  function drawEnemy(e) {
    if (e.type === "snake") { drawSnake(e); return; }
    if (e.type === "scorpion") { drawScorpion(e); return; }
    if (e.type === "bee") {
      if (drawArt(enemyArt.bee, e.x, e.y, BODY * 0.9)) return;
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
      const flapFrames = e.dive ? enemyFrames?.owlDive : enemyFrames?.owlFly;
      const owlImg = flapFrames && flapFrames.every(ready) ? flapFrames[Math.floor(time * (e.dive ? 18 : 9)) % flapFrames.length] : enemyArt.owl;
      if (e.dive) {
        // 급강하 잔상: 지나온 자리를 흐리게 남겨 빠르게 떨어지는 느낌을 준다.
        const trail = e.dive.trail || [];
        trail.forEach((pt, i) => { ctx.save(); ctx.globalAlpha = 0.08 + 0.22 * (i + 1) / trail.length; drawArt(owlImg, pt.x, pt.y, 70); ctx.restore(); });
        if (e.dive.warning > 0 && !e.boss) {
          // 예고: 떨어질 자리에 그림자를 깐다. 가까워질수록 커진다.
          const k = 1 - e.dive.warning / 0.7;
          ctx.fillStyle = `rgba(16, 10, 4, ${0.2 + 0.25 * k})`;
          ctx.beginPath(); ctx.ellipse(e.dive.endX, e.dive.endY + 16, 14 + 14 * k, 5 + 2 * k, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 날갯짓 그림이 없을 때도 날아다니는 느낌이 나도록 몸을 늘였다 줄이고 위아래로 출렁이게 한다 (날갯짓 그림이 오면 그 그림이 우선)
      const fl = reduced.matches || e.stun > 0 ? 0 : Math.sin(time * (e.dive ? 18 : 9));
      ctx.save();
      ctx.translate(e.x, e.y - fl * 3);
      ctx.scale(1 + fl * 0.1, 1 - fl * 0.08);
      ctx.rotate(fl * 0.05 * (e.vx > 0 ? 1 : -1));
      const owlOk = drawArt(owlImg, 0, 0, 70);
      ctx.restore();
      if (!owlOk) {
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
    if (ladder || strike || (p.throwing > 0 && throwSeq(p.throwUp))) return drawActionArt();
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
    if (powers.gold || fever() || shield || has("magnet")) oval(0, -28 * k, 26 * k, 26 * k, powers.gold || fever() ? "#ffdf4659" : shield ? "#e0f5ff48" : "#baf57432");
    if (p.immune > 0 && !reduced.matches) ctx.globalAlpha = 0.48 + 0.52 * Math.abs(Math.cos(p.immune * 19));
    ctx.rotate(lean);
    // 어두운 테두리 그림자: 숲 배경 위에서 다람쥐 윤곽이 잘 보이도록
    ctx.shadowColor = "#0a1d14b8"; ctx.shadowBlur = 9 * k;
    ctx.drawImage(frame, -(SQ_W / 2) * s, -(SQ_H - 4) * s, SQ_W * s, SQ_H * s);
    ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
    if (powers.wings) {
      ctx.save(); ctx.translate(0, -(SQ_H - 4) * s * 0.95); ctx.rotate(reduced.matches ? 0 : time * 12);
      oval(-7, 0, running ? 9 : 6, running ? 3.2 : 2.4, "#fff1c9"); oval(7, 0, running ? 9 : 6, running ? 3.2 : 2.4, "#fff1c9");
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
    if (powers.gold || fever() || shield || has("magnet")) oval(0, 0, 27, 27, powers.gold || fever() ? "#ffdf4659" : shield ? "#e0f5ff48" : "#baf57432");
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
      oval(-7, 0, running ? 9 : 6, running ? 3.2 : 2.4, "#fff1c9"); oval(7, 0, running ? 9 : 6, running ? 3.2 : 2.4, "#fff1c9");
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
    drawDecor(visible);
    for (const l of map.ladders) if (visible(l.x)) drawVine(l);
    for (const sap of map.resin) if (visible(sap.x)) drawResin(sap);
    for (const zone of thorns) if (visible(zone.x0)) drawThorns(zone);
    for (const spring of map.springs) if (visible(spring.x)) drawSpring(spring);
    map.checkpoints.forEach((flag, index) => { if (visible(flag.x)) drawFlag(flag.x, flag.y, checkpointIndex > index); });
    for (const zone of winds) if (visible(zone.x0) || visible(zone.x1)) drawWind(zone);
    if (visible(map.door.x)) drawDoor();
    if (visible(map.exit.x)) drawGate();
    for (const spot of acornSpots) if (visible(spot.x) && (!spot.hidden || powers.lantern)) drawAcorn(spot);
    drawFruits(visible);
    for (const item of items) if (visible(item.x)) drawItem(item);
    for (const e of enemies) if (visible(e.x)) drawEnemy(e);
    drawImpacts();
    for (const shot of shots) if (visible(shot.x)) drawPinecone(shot.x, shot.y, 0.9, shot.spin + time * 9);
    for (const h of [...falling, ...rolls]) if (visible(h.x)) drawHazard(h);
    if (storm) drawStormWorld();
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
    for (const s of seeds) {
      ctx.save(); ctx.globalAlpha = Math.min(1, s.life / s.max) * 0.9; ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      oval(0, 0, 4.6, 1.9, s.color); oval(2, -0.5, 1.5, 1.0, "#fff6dc");
      ctx.restore();
    }
    drawSquirrelOrStunned();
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
    if (storm && storm.flash > 0) { ctx.save(); ctx.globalAlpha = Math.min(0.5, storm.flash); ctx.fillStyle = "#dfeeff"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (choosing) drawCardChoice();
    if (resultUntil && performance.now() >= resultUntil) { results.hidden = true; resultUntil = 0; }
    // 켜진 능력: 시간이 있는 능력(powers)과 방패, 그리고 판 동안 유지되는 축복(perks)
    const timedKeys = [...Object.keys(powers), ...(shield ? ["shield"] : [])];
    const permanentKeys = Object.keys(perks).filter((key) => perks[key] && cardByKey[key] && key !== "heart").map((key) => "perk:" + key);
    const active = [...timedKeys, ...permanentKeys];
    if (powerMeter.dataset.active !== active.join(",")) {
      powerMeter.dataset.active = active.join(",");
      powerMeter.replaceChildren(...active.map((key) => {
        const el = document.createElement("span");
        el.dataset.power = key;
        el.textContent = key.startsWith("perk:") ? cardByKey[key.slice(5)].icon : icons[key];
        return el;
      }));
    }
    for (const el of powerMeter.children) {
      const key = el.dataset.power;
      if (key.startsWith("perk:")) { el.style.setProperty("--remaining", 1); el.title = cardByKey[key.slice(5)].name; continue; }
      const remaining = key === "shield" ? 1 : powers[key] / powerDuration[key];
      el.style.setProperty("--remaining", remaining);
      el.title = key === "shield" ? "나뭇잎 방패 1회" : label(key) + " " + Math.ceil(powers[key]) + "초";
    }
    metric("objective", Math.min(collected, total) + "/" + total);
    metric("tower-clock", Math.floor(timer / 60) + ":" + String(Math.floor(timer % 60)).padStart(2, "0"));
    metric("tower-acorns", ammo);
    metric("tower-stars", gold + "/" + map.golds);
    metric("tower-name", `${game.level}단계 · ${map.theme.season} · ${map.theme.name}`);
    metric("tower-effects", choosing ? "축복 카드를 고르세요" : finish ? "" : hint());
  }

  function hint() {
    const status = [];
    if (combo > 1 && time - lastCollected <= 3.5) status.push(combo + "콤보");
    if (sapSlow > 0) status.push("벌꿀에 끈적임");
    if (shield) status.push("나뭇잎 방패");
    for (const key of Object.keys(powers)) status.push(label(key) + " " + Math.ceil(powers[key]) + "초");
    if (status.length) return status.join(" · ");
    if (collected < total) return "도토리 " + (total - collected) + "개를 더 모으면 자물쇠 문이 열립니다";
    if (p.x < map.door.x) return "자물쇠가 열렸습니다. 문을 지나세요";
    const bossAlive = enemies.some((e) => e.boss);
    if (bossAlive && p.x > map.exit.x - 420) return "부엉이 대장을 솔방울로 맞히거나 밟으세요";
    if (p.x < map.exit.x - 12) return "장애물을 피해 나무 굴로 가세요";
    if (bossAlive) return "부엉이 대장을 솔방울로 맞히거나 밟으세요";
    return "나무 굴에 도착했습니다";
  }

  // ---------- 조작 키 설정 (PC) ----------
  // 키는 사용자가 정한다. 값은 event.code 그대로 이 컴퓨터의 브라우저(localStorage)에 저장한다.
  const KEY_ACTIONS = [
    { id: "left", name: "왼쪽으로 이동" },
    { id: "right", name: "오른쪽으로 이동" },
    { id: "up", name: "위로 (덩굴 오르기, 솔방울을 위로)" },
    { id: "down", name: "아래로 (덩굴 내려가기)" },
    { id: "jump", name: "점프 (공중에서 한 번 더)" },
    { id: "staff", name: "지팡이 (근접 공격)" },
    { id: "pinecone", name: "솔방울 (원거리 공격)" },
    { id: "pause", name: "일시정지" },
  ];
  const DEFAULT_KEYS = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown", jump: "Space", staff: "KeyX", pinecone: "KeyZ", pause: "KeyP" };
  const KEY_STORE = "squirrel-tower-keys-v1";
  // 고를 수 있는 키 모양. Esc, Tab, Enter, F키, Windows·Command 키는 빠져 있다.
  const BINDABLE_KEY = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Backquote|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;
  const KEY_NAMES = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Space: "스페이스", ShiftLeft: "왼쪽 Shift", ShiftRight: "오른쪽 Shift", ControlLeft: "왼쪽 Ctrl", ControlRight: "오른쪽 Ctrl", AltLeft: "왼쪽 Alt", AltRight: "오른쪽 Alt", Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/" };
  function keyLabel(code) {
    if (KEY_NAMES[code]) return KEY_NAMES[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^Numpad[0-9]$/.test(code)) return `넘패드 ${code.slice(6)}`;
    return code;
  }
  // 이 동작에 이 키를 써도 되는지. 안 되면 이유를 돌려준다.
  function keyProblem(action, code) {
    if (typeof code !== "string" || !BINDABLE_KEY.test(code)) return "이 키는 조작 키로 쓸 수 없어요. 다른 키를 눌러 주세요.";
    if (code === "KeyP" && action !== "pause") return "P는 일시정지 키라 다른 동작에는 쓸 수 없어요.";
    return null;
  }
  // 저장된 키를 읽는다. 값이 이상하거나 두 동작이 같은 키를 쓰면 기본 키를 쓴다.
  function loadKeys() {
    const next = { ...DEFAULT_KEYS };
    try {
      const saved = JSON.parse(localStorage.getItem(KEY_STORE) || "null");
      if (saved && typeof saved === "object") {
        for (const { id } of KEY_ACTIONS) if (keyProblem(id, saved[id]) === null) next[id] = saved[id];
      }
    } catch { /* 저장소를 읽을 수 없으면 기본 키 */ }
    return new Set(Object.values(next)).size === KEY_ACTIONS.length ? next : { ...DEFAULT_KEYS };
  }
  let keyMap = loadKeys();
  const actionKeys = [];
  let settingsOpen = false, waitingFor = null, pausedBySettings = false;
  const held = (action) => !(p?.stun > 0) && keys.has(keyMap[action]);
  const actionName = (id) => KEY_ACTIONS.find((a) => a.id === id).name;
  // 아케이드 입력 목록과 화면 글자(힌트, 설명, 터치 버튼)를 현재 키에 맞춘다.
  function paintKeys() {
    actionKeys.splice(0, actionKeys.length, ...Object.values(keyMap), "Digit1", "Digit2", "Digit3");
    for (const el of document.querySelectorAll("[data-action]")) el.dataset.key = keyMap[el.dataset.action];
    for (const el of document.querySelectorAll("[data-label]")) el.textContent = keyLabel(keyMap[el.dataset.label]);
  }
  function saveKeys() {
    try { localStorage.setItem(KEY_STORE, JSON.stringify(keyMap)); } catch { /* 저장이 막혀 있으면 이번 화면에서만 바뀐다 */ }
  }
  function say(text) {
    const el = document.getElementById("keys-msg");
    if (el) el.textContent = text;
  }
  function renderKeys() {
    document.getElementById("keys-list").innerHTML = KEY_ACTIONS.map(({ id, name }) =>
      `<li><span>${name}</span><button type="button" data-rebind="${id}">${waitingFor === id ? "키를 누르세요…" : keyLabel(keyMap[id])}</button></li>`
    ).join("");
  }
  function assignKey(action, code) {
    const other = KEY_ACTIONS.find((a) => a.id !== action && keyMap[a.id] === code);
    const previous = keyMap[action];
    if (other) keyMap[other.id] = previous; // 이미 쓰는 키면 두 동작의 키를 서로 바꾼다
    keyMap[action] = code;
    waitingFor = null;
    keys.clear();
    saveKeys(); paintKeys(); renderKeys();
    say(other ? `${actionName(action)}: ${keyLabel(code)} (${actionName(other.id)}과 키를 바꿨어요)` : `${actionName(action)}: ${keyLabel(code)} 로 바꿨어요`);
  }
  function resetKeys() {
    keyMap = { ...DEFAULT_KEYS };
    waitingFor = null;
    keys.clear();
    try { localStorage.removeItem(KEY_STORE); } catch { /* 무시 */ }
    paintKeys(); renderKeys(); say("기본 키로 되돌렸어요.");
  }
  function openSettings() {
    settingsOpen = true; waitingFor = null; pausedBySettings = false;
    const pauseBtn = document.getElementById("pause");
    // 달리는 중에 열면 게임을 멈추고, 닫을 때 다시 이어 간다
    if (game.mode === "playing" && pauseBtn && !pauseBtn.disabled) { pauseBtn.click(); pausedBySettings = true; }
    keys.clear();
    renderKeys(); say("");
    document.getElementById("keys-panel").hidden = false;
    document.querySelector("#keys-list button")?.focus();
  }
  function closeSettings() {
    settingsOpen = false; waitingFor = null;
    keys.clear();
    document.getElementById("keys-panel").hidden = true;
    if (pausedBySettings && game.mode === "paused") document.getElementById("pause").click();
    pausedBySettings = false;
    // 포커스를 버튼에 남겨 두면 Space가 그 버튼을 눌러 설정 창이 다시 열린다. 그래서 포커스를 비운다.
    document.activeElement?.blur();
  }
  document.getElementById("keys-open").addEventListener("click", openSettings);
  document.getElementById("keys-close").addEventListener("click", closeSettings);
  document.getElementById("keys-reset").addEventListener("click", resetKeys);
  document.getElementById("keys-panel").addEventListener("click", (event) => { if (event.target.id === "keys-panel") closeSettings(); });
  document.getElementById("keys-list").addEventListener("click", (event) => {
    const id = event.target.closest?.("[data-rebind]")?.dataset.rebind;
    if (!id) return;
    waitingFor = id;
    renderKeys();
    say(`${actionName(id)} 키를 누르세요. Esc를 누르면 취소합니다.`);
    document.querySelector(`[data-rebind="${id}"]`)?.focus();
  });
  // 설정 창이 열려 있을 때는 게임 입력을 막고, 바꾸는 중이면 다음에 누른 키를 넣는다.
  // 일시정지 키를 P가 아닌 키로 바꿨다면 그 키로도 멈춘다. P와 Esc는 아케이드 공통으로 언제나 일시정지다.
  window.addEventListener("keydown", (event) => {
    if (settingsOpen) {
      event.stopImmediatePropagation();
      if (waitingFor) {
        if (event.code === "Tab") return;
        event.preventDefault();
        if (event.repeat) return;
        if (event.code === "Escape") { waitingFor = null; renderKeys(); say("바꾸지 않았어요."); return; }
        const problem = keyProblem(waitingFor, event.code);
        if (problem) { say(problem); return; }
        assignKey(waitingFor, event.code);
        return;
      }
      if (event.code === "Escape") closeSettings();
      return;
    }
    const pauseBtn = document.getElementById("pause");
    if (keyMap.pause !== "KeyP" && event.code === keyMap.pause && pauseBtn && !pauseBtn.disabled && (game.mode === "playing" || game.mode === "paused")) {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (!event.repeat) pauseBtn.click();
    }
  }, true);
  paintKeys();

  // 키 입력: 축복을 고르는 중에는 키가 카드 선택으로 쓰인다.
  function press(key) {
    if (p?.stun > 0) return; // 번개에 맞아 쓰러져 있는 동안에는 입력을 받지 않는다
    if (choosing) {
      if (key === "Digit1" || key === "Digit2" || key === "Digit3") chooseCard(Number(key.slice(-1)) - 1);
      else if (key === keyMap.left) focus = Math.max(0, focus - 1);
      else if (key === keyMap.right) focus = Math.min(choices.length - 1, focus + 1);
      else if (key === keyMap.jump || key === keyMap.pinecone) chooseCard(focus);
      return;
    }
    if (key === keyMap.jump) jump();
    else if (key === keyMap.pinecone) toss();
    else if (key === keyMap.staff) swing();
  }
  // 마우스·터치: 카드에 올리면 강조되고, 누르면 고른다.
  function pointer(x, down, y, phase) {
    if (!choosing) return;
    const index = cardAt(x, y);
    if (index < 0) return;
    if (phase === "move") focus = index;
    else if (phase === "down") chooseCard(index);
  }

  game.attach({
    simulationStep: 1 / 60,
    actionKeys,
    levelCount: FLOORS,
    setup, respawn, update, draw,
    selected: () => 1,
    press, pointer
  });
})();
