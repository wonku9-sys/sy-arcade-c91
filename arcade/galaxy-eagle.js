"use strict";

// 토리의 우주여행 (Tori's Space Trip).
// 우주복을 입은 토리가 제트팩으로 우주를 앞으로 날아갑니다. 화면은 계속 앞으로 흘러가고,
// 별빛 탄으로 외계 함대와 소행성을 헤치며 거리를 채우면 다음 우주 구역으로 넘어갑니다.

if (typeof window !== "undefined") (() => {
  const game = Arcade.create(
    "토리의 우주여행",
    "우주복을 입은 토리가 제트팩으로 우주를 날아갑니다. ←→↑↓로 날고, 스페이스로 별빛 탄을 쏘세요. 앞으로 날아 구역 끝까지 가면 다음 우주로 넘어갑니다. 별을 모으고 적을 처치해 충전을 채운 뒤 X로 별빛 폭발을 터뜨리면 화면의 적이 모두 사라집니다. 기체는 3개입니다.",
    "Tori's Space Trip"
  );
  const { ctx, keys, W, H, clamp, tone, score, metric, lose, advance } = game;
  const TAU = Math.PI * 2;
  const rnd = (low, high) => low + Math.random() * (high - low);
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  const KINDS = {
    drifter: { hp: 1, size: 12, points: 100, charge: 4, color: "#8ee3ff" },
    weaver: { hp: 1, size: 11, points: 140, charge: 6, color: "#f5a6ff" },
    raider: { hp: 2, size: 14, points: 240, charge: 10, color: "#ff8a7a" },
    mine: { hp: 1, size: 10, points: 80, charge: 2, color: "#b6ff7a" },
    rock: { hp: 3, size: 20, points: 160, charge: 6, color: "#b8ab94" },
    star: { hp: 1, size: 11, points: 60, charge: 8, color: "#ffe36a" }
  };

  // 구역마다: 목표 거리, 적 등장 간격, 적 종류 비율, 행성 색, 하늘색
  const SECTORS = [
    { name: "태양 외곽", goal: 1500, every: .95, weights: { drifter: 6, weaver: 3, star: 2 }, planet: ["#ffe6a8", "#dd8c3c", "#5a2a12"], sky: ["#1d1640", "#07061a"] },
    { name: "붉은 고리", goal: 1800, every: .85, weights: { drifter: 4, weaver: 3, mine: 3, star: 2 }, planet: ["#ffb6a6", "#c4463f", "#3c1019"], sky: ["#2a1126", "#090511"] },
    { name: "모선 경보", goal: 1900, every: .8, boss: true, bossHp: 18, weights: { drifter: 5, weaver: 3, raider: 2, star: 2 }, planet: ["#cfdcff", "#4d68c9", "#1a2550"], sky: ["#111b3d", "#06070f"] },
    { name: "얼음 위성", goal: 2100, every: .75, weights: { drifter: 4, weaver: 3, raider: 3, rock: 2, star: 2 }, planet: ["#e8fbff", "#7fc7e6", "#1d4a66"], sky: ["#0d2638", "#050a13"] },
    { name: "소행성 띠", goal: 2300, every: .6, weights: { drifter: 2, raider: 2, mine: 3, rock: 6, star: 2 }, planet: ["#e6d2a6", "#8c6e4a", "#33261a"], sky: ["#1f1b17", "#08070a"] },
    { name: "심연 핵", goal: 2500, every: .7, boss: true, bossHp: 28, weights: { drifter: 3, weaver: 3, raider: 3, mine: 2, rock: 2, star: 2 }, planet: ["#e8bcff", "#7340b8", "#24104a"], sky: ["#1a0b2c", "#05030d"] }
  ];

  let time = 0, sector = SECTORS[0], travelled = 0, spawnTimer = 1.2, clearing = false, bossDown = false, bossOut = false;
  let enemies = [], bullets = [], shots = [], particles = [], bursts = [];
  let chain = 0, lastKill = -9, flash = 0, speed = 150;
  const player = { x: W / 2, y: H - 110, vx: 0, vy: 0, cool: 0, immune: 0, charge: 0, face: 0 };

  function burstParticles(x, y, color, count, spd) {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, TAU), v = rnd(spd * .3, spd);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.3, .6), max: .6, color });
    }
  }

  function refresh() {
    metric("sector", sector.name);
    metric("left", Math.max(0, Math.ceil((sector.goal - travelled) / 10)) + "m");
    metric("charge", Math.floor(player.charge) + "%");
    metric("chain", time - lastKill < 1.8 && chain > 1 ? "×" + chain : "-");
  }

  function pickKind() {
    const weights = sector.weights;
    let roll = Math.random() * Object.values(weights).reduce((sum, w) => sum + w, 0);
    for (const [kind, weight] of Object.entries(weights)) { roll -= weight; if (roll < 0) return kind; }
    return "drifter";
  }

  function spawn(kind, boss = false) {
    const info = boss ? { size: 38 } : KINDS[kind];
    const enemy = { kind, boss, x: boss ? W / 2 : rnd(30, W - 30), y: boss ? -50 : -24, vx: 0, vy: 0, hp: boss ? sector.bossHp : info.hp, size: info.size, t: 0, phase: rnd(0, TAU), shot: rnd(1, 1.8), escort: 2, rot: rnd(0, TAU), dir: Math.random() < .5 ? -1 : 1 };
    if (kind === "drifter") enemy.vy = 40 + game.level * 4;
    if (kind === "weaver") enemy.vy = 55 + game.level * 4;
    if (kind === "raider") enemy.vy = 70;
    if (kind === "mine") enemy.vy = 12;
    if (kind === "rock") { enemy.vy = 30 + rnd(0, 30); enemy.vx = rnd(-25, 25); }
    if (kind === "star") enemy.vy = 24;
    if (boss) enemy.vy = 38;
    enemies.push(enemy);
    return enemy;
  }

  function destroy(enemy, reward = true) {
    enemies = enemies.filter(item => item !== enemy);
    if (enemy.boss) {
      bossDown = true;
      burstParticles(enemy.x, enemy.y, "#c9b6ff", 60, 300);
      tone(170, .5, "sawtooth", 50); score(2000); refresh(); return;
    }
    burstParticles(enemy.x, enemy.y, KINDS[enemy.kind].color, 16, 150);
    if (!reward) return;
    chain = time - lastKill < 1.8 ? chain + 1 : 1; lastKill = time;
    const multiplier = 1 + Math.min(4, Math.floor((chain - 1) / 2));
    score(KINDS[enemy.kind].points * multiplier);
    player.charge = Math.min(100, player.charge + KINDS[enemy.kind].charge);
    tone(620 + Math.min(chain, 10) * 42, .08, "triangle", 980);
    refresh();
  }

  function hitPlayer() {
    burstParticles(player.x, player.y, "#ffd27a", 20, 190);
    flash = .7;
    lose();
  }

  function fire() {
    if (player.cool > 0 || game.mode !== "playing") return;
    player.cool = .15;
    bullets.push({ x: player.x - 7, y: player.y - 24, life: 1.4 }, { x: player.x + 7, y: player.y - 24, life: 1.4 });
    tone(880, .05, "square", 520);
  }

  // X: 충전이 가득 차면 별빛 폭발. 화면의 적과 적 탄을 모두 지웁니다 (보스는 큰 피해).
  function burst() {
    if (game.mode !== "playing") return;
    if (player.charge < 100) { tone(240, .1, "triangle", 180); return; }
    player.charge = 0;
    bursts.push({ x: player.x, y: player.y, t: 0 });
    for (const enemy of enemies.slice()) {
      if (enemy.boss) { enemy.hp -= 6; if (enemy.hp <= 0) destroy(enemy); }
      else if (enemy.kind !== "star") destroy(enemy);
    }
    shots = [];
    tone(520, .3, "sine", 1040);
    refresh();
  }

  function setup(level) {
    sector = SECTORS[level - 1];
    time = 0; travelled = 0; spawnTimer = 2; clearing = false; bossDown = false; bossOut = false; speed = 150;
    enemies = []; bullets = []; shots = []; particles = []; bursts = [];
    chain = 0; lastKill = -9; flash = 0;
    Object.assign(player, { x: W / 2, y: H - 110, vx: 0, vy: 0, cool: 0, immune: 1.2, charge: 0, face: 0 });
    refresh();
  }

  function respawn() {
    bullets = []; shots = []; chain = 0; lastKill = -9;
    enemies = enemies.filter(e => e.kind === "star" || e.boss || e.y < H * .45);
    player.x = W / 2; player.y = H - 110; player.immune = 1.8; player.cool = 0;
    refresh();
  }

  function press(code) {
    if (code === "Space") fire();
    else if (code === "KeyX") burst();
  }

  function update(dt) {
    time += dt;
    flash = Math.max(0, flash - dt * 2.4);
    player.cool -= dt; player.immune -= dt;

    const dx = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    const dy = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
    // 무중력 유영: 밀면 관성으로 미끄러지고, 놓으면 천천히 멈추며 둥실둥실 흔들림
    const ax = dx * 520, ay = dy * 420;
    player.vx += (ax + Math.sin(time * 1.3) * 22) * dt; player.vy += (ay + Math.cos(time * 1.7) * 18) * dt;
    const damp = Math.pow(.38, dt); player.vx *= damp; player.vy *= damp;
    player.vx = clamp(player.vx, -300, 300); player.vy = clamp(player.vy, -240, 240);
    player.x += player.vx * dt; player.y += player.vy * dt;
    if (player.x < 22) { player.x = 22; player.vx = Math.abs(player.vx) * .5; } else if (player.x > W - 22) { player.x = W - 22; player.vx = -Math.abs(player.vx) * .5; }
    if (player.y < 90) { player.y = 90; player.vy = Math.abs(player.vy) * .5; } else if (player.y > H - 34) { player.y = H - 34; player.vy = -Math.abs(player.vy) * .5; }
    player.face += ((player.vx / 300) * .6 + Math.sin(time * 1.6) * .12 - player.face) * Math.min(1, dt * 4);
    if ((dx || dy) && Math.random() < dt * 40) particles.push({ x: player.x - dx * 12, y: player.y + 10 - dy * 10, vx: -dx * 60 + rnd(-20, 20), vy: -dy * 60 + 40 + rnd(-20, 20), life: .4, max: .4, color: "#cfeeff" });   // 방향 조절 분사
    const base = 150 + game.level * 10;                                                                    // ↑로 날면 가속, ↓는 감속
    speed += ((base + (dy < 0 ? 70 : dy > 0 ? -45 : 0)) - speed) * Math.min(1, dt * 3);
    if (!(sector.boss && !bossDown && bossOut)) travelled += speed * dt;
    if (keys.has("Space")) fire();

    const nearEnd = travelled >= sector.goal;
    if (sector.boss && nearEnd && !bossOut) { bossOut = true; spawn("carrier", true); }
    spawnTimer -= dt;
    if (!nearEnd && spawnTimer <= 0) {
      spawnTimer = sector.every * rnd(.75, 1.25);
      const kind = pickKind(); spawn(kind);
      if (kind === "drifter" && Math.random() < .35) { const e2 = spawn("drifter"); e2.x = clamp(enemies[enemies.length - 2].x + 40, 20, W - 20); }
    }

    for (const e of enemies.slice()) {
      if (!enemies.includes(e)) continue;
      e.t += dt; e.rot += dt * (e.kind === "rock" ? 1.2 : 2);
      const scroll = e.boss ? 0 : (e.kind === "star" ? speed * .35 : speed * .28);
      if (e.kind === "drifter") e.x += Math.sin(e.t * 2 + e.phase) * 50 * dt;
      if (e.kind === "weaver") e.x += Math.sin(e.t * 3.2 + e.phase) * 130 * dt;
      if (e.kind === "raider" && e.y > 90) { e.vy = 0; e.x += Math.sin(e.t * 1.2 + e.phase) * 40 * dt; }
      if (e.kind === "raider" && e.vy === 0) {
        e.y += 6 * dt; e.shot -= dt;
        if (e.shot <= 0) { e.shot = 1.7; const d = dist(e.x, e.y, player.x, player.y) || 1; shots.push({ x: e.x, y: e.y, vx: (player.x - e.x) / d * 170, vy: (player.y - e.y) / d * 170, life: 4 }); tone(440, .07, "sine", 300); }
        if (e.t > 7) e.vy = 90;
      }
      if (e.boss) {
        if (e.y < 90) e.y += e.vy * dt; else { e.vy = 0; e.x += e.dir * 70 * dt; if (e.x < 60 || e.x > W - 60) e.dir *= -1; }
        e.escort -= dt; if (e.escort <= 0) { e.escort = 2.4; spawn("drifter"); }
        e.shot -= dt;
        if (e.shot <= 0 && e.y >= 90) { e.shot = 1.3; for (const a of [-.35, 0, .35]) shots.push({ x: e.x, y: e.y + 24, vx: Math.sin(a) * 150, vy: Math.cos(a) * 150, life: 4 }); tone(300, .08, "sawtooth", 200); }
      }
      e.x += e.vx * dt; e.y += (e.vy + scroll) * dt;
      if (e.y > H + 40 || e.x < -60 || e.x > W + 60) { enemies = enemies.filter(i => i !== e); continue; }
      if (player.immune <= 0 && dist(e.x, e.y, player.x, player.y) < e.size + 10) {
        if (e.kind === "star") { destroy(e); continue; }
        if (e.kind === "drifter" || e.kind === "weaver") { destroy(e); continue; }
        if (!e.boss) destroy(e, false);
        hitPlayer();
        if (game.mode !== "playing") return;
      }
    }

    for (const s of shots) {
      s.x += s.vx * dt; s.y += s.vy * dt + speed * .1 * dt; s.life -= dt;
      if (player.immune <= 0 && dist(s.x, s.y, player.x, player.y) < 11) { s.life = 0; hitPlayer(); if (game.mode !== "playing") return; }
    }
    shots = shots.filter(s => s.life > 0 && s.x > -14 && s.x < W + 14 && s.y > -14 && s.y < H + 14);

    for (const b of bullets) {
      b.y -= 560 * dt; b.life -= dt;
      for (const e of enemies) {
        if (e.kind === "star") continue;
        if (dist(b.x, b.y, e.x, e.y) < e.size + 6) {
          b.life = 0; e.hp -= 1;
          if (e.hp <= 0) destroy(e); else burstParticles(e.x, e.y, "#ffffff", 5, 80);
          break;
        }
      }
    }
    bullets = bullets.filter(b => b.life > 0 && b.y > -20);

    for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96; }
    particles = particles.filter(p => p.life > 0);
    for (const b of bursts) b.t += dt;
    bursts = bursts.filter(b => b.t < .5);

    if (!clearing && travelled >= sector.goal && (!sector.boss || bossDown) && !enemies.some(e => e.boss)) { clearing = true; advance(); return; }
    refresh();
  }

  // ---------- 그리기: 앞으로 날아가는 우주 ----------
  const STARS = Array.from({ length: 150 }, (_, i) => ({ x: (i * 97.3) % 440, y: (i * 61.7) % 640, l: i % 3, r: .5 + (i % 4) * .3, p: i * 1.9 }));
  const BODIES = Array.from({ length: 3 }, (_, i) => ({ x: 70 + i * 150, y: -200 - i * 380, r: 40 + i * 22, hue: i, rot: i }));
  let meteor = null, meteorT = 3, flowY = 0;

  function drawBody(b) {
    const [light, mid, dark] = b.hue === 0 ? sector.planet : b.hue === 1 ? ["#cfeaff", "#5f9be0", "#1a2f66"] : ["#ffd9ef", "#d65ba0", "#44133a"];
    const glow = ctx.createRadialGradient(b.x, b.y, b.r * .8, b.x, b.y, b.r * 1.8); glow.addColorStop(0, light + "40"); glow.addColorStop(1, light + "00");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.8, 0, TAU); ctx.fill();
    const g = ctx.createRadialGradient(b.x - b.r * .35, b.y - b.r * .35, b.r * .1, b.x, b.y, b.r);
    g.addColorStop(0, light); g.addColorStop(.55, mid); g.addColorStop(1, dark);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.clip(); ctx.strokeStyle = dark + "88"; ctx.lineWidth = Math.max(2, b.r * .07);
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(b.x, b.y + i * b.r * .28, b.r, b.r * (.08 + Math.abs(i) * .03), 0, 0, TAU); ctx.stroke(); }
    ctx.restore();
    if (b.hue !== 1) { ctx.strokeStyle = light + "99"; ctx.lineWidth = Math.max(2, b.r * .06); ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r * 1.6, b.r * .38, -.35, 0, TAU); ctx.stroke(); }
  }

  function drawSpace(dt) {
    flowY += speed * dt;
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, sector.sky[0]); sky.addColorStop(1, sector.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    [sector.planet[0], "#ff7bd5", "#5fa8ff", "#8dffcf"].forEach((c, i) => {
      const x = W * (.5 + .45 * Math.sin(time * .08 + i * 1.7)), y = (H * (.5 + .4 * Math.cos(time * .06 + i * 2.3)) + flowY * .05) % (H + 200) - 100, r = 230;
      const g = ctx.createRadialGradient(x, y, 10, x, y, r); g.addColorStop(0, c + "2e"); g.addColorStop(1, c + "00"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    });
    for (let k = 0; k < 3; k++) {                                                                                      // 오로라 띠가 아래로 흘러감
      const c = ["#5dffc8", "#b58cff", "#ff7bd5"][k], y0 = (H * (.15 + k * .3) + flowY * (.06 + k * .02)) % (H + 160) - 60;
      const g = ctx.createLinearGradient(0, y0 - 50, 0, y0 + 60); g.addColorStop(0, c + "00"); g.addColorStop(.5, c + "26"); g.addColorStop(1, c + "00");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, y0 + 70);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, y0 + Math.sin(x * .014 + time * .6 + k * 2) * 24);
      ctx.lineTo(W, y0 + 80); ctx.closePath(); ctx.fill();
    }
    for (const st of STARS) {                                                                                           // 별이 앞쪽(아래)으로 길게 흘러내림
      const sp = [.12, .3, .7][st.l] * speed, y = (st.y + time * 0 + flowY * [.12, .3, .7][st.l]) % H, len = [2, 5, 14][st.l] * (speed / 150);
      ctx.globalAlpha = (.4 + .5 * Math.abs(Math.sin(time * 1.6 + st.p))) * (st.l === 2 ? .95 : .75); ctx.strokeStyle = st.l === 2 ? "#ffffff" : "#cfe6ff"; ctx.lineWidth = st.r + (st.l === 2 ? .4 : 0);
      ctx.beginPath(); ctx.moveTo(st.x, y - len); ctx.lineTo(st.x, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const b of BODIES) {                                                                                           // 큰 행성들이 점점 다가와 스쳐 지나감
      b.y += speed * .22 * dt * (b.r / 50);
      if (b.y - b.r * 2 > H) { b.y = -b.r * 2 - rnd(100, 500); b.x = rnd(50, W - 50); b.r = rnd(36, 90); b.hue = Math.floor(rnd(0, 3)); }
      drawBody(b);
    }
    for (let i = 0; i < 9; i++) {
      const x = (i * 71 + 30) % W, y = (i * 113 + 50) % H, a = Math.max(0, Math.sin(time * 1.3 + i * 2.1)), r = 3 + a * 9;
      ctx.strokeStyle = `rgba(255,248,210,${a * .9})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
    }
    meteorT -= dt;
    if (meteorT <= 0 && !meteor) { meteor = { x: rnd(0, W), y: -20, vx: -240 - rnd(0, 120), vy: 300 + rnd(0, 120), life: 1.4 }; meteorT = 2.5 + rnd(0, 4); }
    if (meteor) {
      meteor.x += meteor.vx * dt; meteor.y += meteor.vy * dt; meteor.life -= dt;
      const gr = ctx.createLinearGradient(meteor.x, meteor.y, meteor.x - meteor.vx * .12, meteor.y - meteor.vy * .12); gr.addColorStop(0, "#ffffffee"); gr.addColorStop(1, "#ffffff00");
      ctx.strokeStyle = gr; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(meteor.x, meteor.y); ctx.lineTo(meteor.x - meteor.vx * .12, meteor.y - meteor.vy * .12); ctx.stroke();
      if (meteor.life <= 0 || meteor.y > H + 30) meteor = null;
    }
  }

  function drawEnemy(e) {
    ctx.save(); ctx.translate(e.x, e.y);
    const info = e.boss ? null : KINDS[e.kind];
    if (e.boss) {                                                                                                       // 모선
      const g = ctx.createLinearGradient(-44, -20, 44, 30); g.addColorStop(0, "#8a6bd8"); g.addColorStop(1, "#3a2575");
      ctx.fillStyle = g; ctx.strokeStyle = "#e0d0ff"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 0, 46, 22, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#c8f4ff"; ctx.beginPath(); ctx.ellipse(0, -10, 20, 14, 0, Math.PI, 0); ctx.fill();
      for (let i = -3; i <= 3; i++) { ctx.fillStyle = Math.sin(time * 6 + i) > 0 ? "#ffe36a" : "#ff7bd5"; ctx.beginPath(); ctx.arc(i * 12, 8, 2.6, 0, TAU); ctx.fill(); }
      const frac = clamp(e.hp / sector.bossHp, 0, 1); ctx.fillStyle = "#120a22"; ctx.fillRect(-40, -44, 80, 7); ctx.fillStyle = "#ffa8e0"; ctx.fillRect(-40, -44, 80 * frac, 7);
    } else if (e.kind === "star") {                                                                                     // 별 (먹는 것)
      ctx.rotate(e.rot); ctx.shadowColor = "#ffe36a"; ctx.shadowBlur = 14; ctx.fillStyle = "#ffe36a"; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 12, a = i * Math.PI / 5; ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
    } else if (e.kind === "rock") {                                                                                     // 소행성
      ctx.rotate(e.rot); const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, 22); g.addColorStop(0, "#d6c9b0"); g.addColorStop(1, "#5e5448");
      ctx.fillStyle = g; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = 17 + (i * 7 % 5); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#4a4136"; ctx.beginPath(); ctx.arc(-5, 2, 4, 0, TAU); ctx.arc(7, -5, 3, 0, TAU); ctx.fill();
    } else if (e.kind === "mine") {                                                                                     // 가시 기뢰
      ctx.rotate(e.rot); ctx.fillStyle = "#b6ff7a"; ctx.strokeStyle = "#8fd950"; ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4); ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(15, 0); ctx.stroke(); ctx.restore(); }
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill(); ctx.fillStyle = "#2a5a14"; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
    } else {                                                                                                            // 날아다니는 비행접시류
      const c = info.color, g = ctx.createLinearGradient(0, -10, 0, 12); g.addColorStop(0, "#ffffff"); g.addColorStop(.4, c); g.addColorStop(1, "#1a2a4a");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 2, info.size + 3, info.size * .5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#d8f6ff"; ctx.beginPath(); ctx.ellipse(0, -2, info.size * .55, info.size * .5, 0, Math.PI, 0); ctx.fill();
      for (let i = -1; i <= 1; i++) { ctx.fillStyle = Math.sin(time * 8 + i + e.phase) > 0 ? "#ffffff" : c; ctx.beginPath(); ctx.arc(i * info.size * .55, 4, 1.8, 0, TAU); ctx.fill(); }
      if (e.kind === "raider") { ctx.fillStyle = "#ff4a3a"; ctx.beginPath(); ctx.arc(0, 8, 2.6, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  const toriImg = (() => { const i = new Image(); i.src = "art/towers/squirrel/jump_up.png"; return i; })();
  const trailPts = [];
  function drawTori() {                                                                                                // 우주복 토리가 앞으로(위로) 날아감
    if (player.immune > 0 && Math.floor(time * 12) % 2) return;
    const bob = Math.sin(time * 2.2) * 4, x = player.x + Math.sin(time * 1.4) * 2.5, y = player.y + bob;
    trailPts.push({ x, y: y + 14, l: 1 }); if (trailPts.length > 30) trailPts.shift();
    trailPts.forEach((t, i) => { t.l -= .035; t.y += speed * .02; ctx.globalAlpha = Math.max(0, t.l) * .7; ctx.fillStyle = `hsl(${(time * 120 + i * 14) % 360},95%,68%)`; ctx.beginPath(); ctx.arc(t.x, t.y, 1.5 + t.l * 3.4, 0, TAU); ctx.fill(); });
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2 + player.face);
    const flame = 12 + speed / 14 + Math.random() * 6;
    const fg = ctx.createLinearGradient(-14, 0, -14 - flame, 0); fg.addColorStop(0, "#ffe9a0"); fg.addColorStop(.5, "#ff9a4a"); fg.addColorStop(1, "#ff5a3a00");
    ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(-14 - flame, 0); ctx.lineTo(-12, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#aab6c8"; ctx.beginPath(); ctx.roundRect(-18, -6, 9, 12, 3); ctx.fill(); ctx.fillStyle = "#e0524a"; ctx.fillRect(-18, -1.5, 9, 3);
    if (toriImg.complete && toriImg.naturalWidth > 0) { const h = 48, w = h * toriImg.naturalWidth / toriImg.naturalHeight; ctx.drawImage(toriImg, -w / 2, -h / 2, w, h); }
    const hx = 5, hy = -10, hr = 11, hg = ctx.createRadialGradient(hx - 3, hy - 4, 1, hx, hy, hr);                           // 유리 헬멧
    hg.addColorStop(0, "rgba(255,255,255,.35)"); hg.addColorStop(1, "rgba(150,215,255,.16)");
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(220,245,255,.9)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(hx, hy, hr - 3, Math.PI * 1.1, Math.PI * 1.55); ctx.stroke();
    ctx.restore();
  }

  let lastDraw = 0;
  function draw() {
    const now = performance.now(), dt = Math.min(.05, lastDraw ? (now - lastDraw) / 1000 : .016); lastDraw = now;
    drawSpace(dt);
    for (const e of enemies) drawEnemy(e);
    ctx.lineCap = "round"; ctx.shadowColor = "#9ef7ff"; ctx.shadowBlur = 8; ctx.strokeStyle = "#9ef7ff"; ctx.lineWidth = 3;
    for (const b of bullets) { ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x, b.y + 14); ctx.stroke(); }
    ctx.shadowBlur = 0; ctx.lineCap = "butt";
    for (const s of shots) { ctx.fillStyle = "#ff7bd5"; ctx.shadowColor = "#ff7bd5"; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(s.x, s.y, 3.6, 0, TAU); ctx.fill(); }
    ctx.shadowBlur = 0;
    drawTori();
    for (const b of bursts) { const k = b.t / .5; ctx.strokeStyle = `rgba(255,240,170,${1 - k})`; ctx.lineWidth = 14 * (1 - k) + 2; ctx.beginPath(); ctx.arc(b.x, b.y, k * Math.max(W, H), 0, TAU); ctx.stroke(); }
    for (const p of particles) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (flash > 0) { ctx.fillStyle = `rgba(255,70,70,${flash * .22})`; ctx.fillRect(0, 0, W, H); }
  }

  game.attach({
    simulationStep: 1 / 60,
    levelCount: SECTORS.length,
    actionKeys: ["KeyX"],
    setup, respawn, update, draw, press
  });
})();
