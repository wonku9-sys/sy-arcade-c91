"use strict";

// 토리의 우주여행 (Tori's Space Trip).
// The eagle circles a planet on a ring. Invaders fall toward the planet along the rim.
// Beams fire straight at the centre; a full charge releases an orbit-wide burst that
// clears every invader inside the eagle's current orbit band.

if (typeof window !== "undefined") (() => {
  const game = Arcade.create(
    "토리의 우주여행",
    "행성 둘레를 도는 기체로 침입 함대를 막으세요. ←→ 궤도 이동, ↑↓ 반경 조절, 스페이스는 바깥에서 다가오는 적을 쏘는 빔입니다. 처치로 충전 게이지를 채운 뒤 X를 누르면 현재 궤도 띠의 적을 모두 날려 버립니다. 행성에 닿거나 기체와 부딪히면 기체를 잃습니다.",
    "Tori's Space Trip"
  );
  const { ctx, keys, W, H, clamp, tone, score, metric, lose, advance } = game;

  // Geometry is derived from the 440 x 530 canvas so the ring always fits on screen.
  const CX = W / 2, CY = H / 2, CORE = 40;
  const RIM = Math.min(W, H) / 2 - 14;
  const R_MIN = CORE + 32, R_MAX = RIM - 24, R_SPAWN = RIM, R_HOLD = R_MAX - 10;
  const TAU = Math.PI * 2;

  const KINDS = {
    drifter: { hp: 1, size: 10, points: 100, charge: 4, color: "#8ee3ff" },
    weaver: { hp: 1, size: 9, points: 140, charge: 6, color: "#f5a6ff" },
    raider: { hp: 2, size: 12, points: 240, charge: 10, color: "#ff8a7a" },
    mine: { hp: 1, size: 9, points: 80, charge: 2, color: "#b6ff7a" }
  };

  const SECTORS = [
    { name: "태양 외곽", quota: 20, every: 1.6, weights: { drifter: 7, weaver: 3 }, planet: ["#ffe6a8", "#dd8c3c", "#5a2a12"], sky: ["#1d1640", "#07061a"] },
    { name: "붉은 고리", quota: 24, every: 1.45, weights: { drifter: 4, weaver: 3, mine: 3 }, planet: ["#ffb6a6", "#c4463f", "#3c1019"], sky: ["#2a1126", "#090511"] },
    { name: "모선 경보", quota: 22, every: 1.35, boss: true, bossHp: 14, weights: { drifter: 5, weaver: 3, raider: 2 }, planet: ["#cfdcff", "#4d68c9", "#1a2550"], sky: ["#111b3d", "#06070f"] },
    { name: "얼음 위성", quota: 28, every: 1.25, weights: { drifter: 4, weaver: 3, raider: 3 }, planet: ["#e8fbff", "#7fc7e6", "#1d4a66"], sky: ["#0d2638", "#050a13"] },
    { name: "소행성 띠", quota: 30, every: 1.2, weights: { drifter: 3, raider: 3, mine: 4 }, planet: ["#e6d2a6", "#8c6e4a", "#33261a"], sky: ["#1f1b17", "#08070a"] },
    { name: "심연 핵", quota: 32, every: 1.1, boss: true, bossHp: 22, weights: { drifter: 3, weaver: 3, raider: 2, mine: 2 }, planet: ["#e8bcff", "#7340b8", "#24104a"], sky: ["#1a0b2c", "#05030d"] }
  ];

  const STARS = Array.from({ length: 84 }, (_, i) => ({ x: (i * 97.3) % W, y: (i * 151.7) % H, r: .5 + (i % 4) * .35, p: i * 1.9 }));
  const rnd = (low, high) => low + Math.random() * (high - low);
  const polar = (a, r) => [CX + Math.cos(a) * r, CY + Math.sin(a) * r];
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  let time = 0, sector = SECTORS[0], spawned = 0, kills = 0, spawnTimer = 1.2, clearing = false, bossDown = false;
  let enemies = [], bullets = [], shots = [], particles = [], bursts = [];
  let chain = 0, lastKill = -9, flash = 0;
  const player = { a: -Math.PI / 2, r: (R_MIN + R_MAX) / 2, wa: 0, cool: 0, immune: 0, charge: 0 };

  function burstParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, TAU), v = rnd(speed * .3, speed);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.3, .6), max: .6, color });
    }
  }

  function refresh() {
    metric("sector", sector.name);
    metric("left", Math.max(0, sector.quota - spawned) + enemies.length);
    metric("charge", Math.floor(player.charge) + "%");
    metric("chain", time - lastKill < 1.8 && chain > 1 ? "×" + chain : "-");
  }

  function pickKind() {
    const weights = sector.weights;
    let roll = Math.random() * Object.values(weights).reduce((sum, w) => sum + w, 0);
    for (const [kind, weight] of Object.entries(weights)) {
      roll -= weight;
      if (roll < 0) return kind;
    }
    return "drifter";
  }

  function spawn(kind, boss = false) {
    const info = boss ? { size: 30 } : KINDS[kind];
    const dir = Math.random() < .5 ? -1 : 1;
    const enemy = {
      kind, boss, a: rnd(0, TAU), r: R_SPAWN,
      va: 0, vr: 0, hp: boss ? sector.bossHp : info.hp, size: info.size, t: 0,
      phase: rnd(0, TAU), dir, hold: R_HOLD + rnd(-6, 10), shot: rnd(1, 1.8),
      escort: 1.6, life: 16, trail: []
    };
    if (kind === "drifter") enemy.vr = -(28 + game.level * 3);
    if (kind === "weaver") { enemy.vr = -(36 + game.level * 3); enemy.va = dir * .5; }
    if (kind === "raider") enemy.vr = -72;
    if (kind === "mine") { enemy.r = rnd(R_HOLD - 46, R_HOLD - 12); enemy.vr = -3; enemy.va = dir * .22; }
    if (boss) { enemy.r = R_SPAWN - 30; enemy.vr = -26; enemy.va = dir * .15; }
    enemies.push(enemy);
    return enemy;
  }

  function destroy(enemy, reward = true) {
    enemies = enemies.filter(item => item !== enemy);
    const [x, y] = polar(enemy.a, enemy.r);
    if (enemy.boss) {
      bossDown = true;
      burstParticles(x, y, "#c9b6ff", 48, 280);
      tone(170, .5, "sawtooth", 50);
      score(2000);
      refresh();
      return;
    }
    burstParticles(x, y, KINDS[enemy.kind].color, 16, 150);
    if (!reward) return;
    kills++;
    chain = time - lastKill < 1.8 ? chain + 1 : 1;
    lastKill = time;
    const multiplier = 1 + Math.min(4, Math.floor((chain - 1) / 2));
    score(KINDS[enemy.kind].points * multiplier);
    player.charge = Math.min(100, player.charge + KINDS[enemy.kind].charge);
    tone(620 + Math.min(chain, 10) * 42, .08, "triangle", 980);
    refresh();
  }

  function breach(enemy) {
    enemies = enemies.filter(item => item !== enemy);
    const [x, y] = polar(enemy.a, CORE + 6);
    burstParticles(x, y, "#ff6b6b", 22, 200);
    flash = 1;
    tone(160, .25, "sawtooth", 70);
    lose();
  }

  function hitPlayer(x, y) {
    burstParticles(x, y, "#ffd27a", 18, 180);
    flash = .7;
    lose();
  }

  function fire() {
    if (player.cool > 0 || game.mode !== "playing") return;
    player.cool = .16;
    bullets.push({ a: player.a, r: player.r, life: 1.2 });
    tone(880, .05, "square", 520);
  }

  // X: releases the charge as a shockwave across the eagle's current orbit band.
  function burst() {
    if (game.mode !== "playing") return;
    if (player.charge < 100) { tone(240, .1, "triangle", 180); return; }
    player.charge = 0;
    bursts.push({ r: player.r, t: 0 });
    for (const enemy of enemies.slice()) {
      if (Math.abs(enemy.r - player.r) > 36) continue;
      if (enemy.boss) { enemy.hp -= 3; if (enemy.hp <= 0) destroy(enemy); }
      else destroy(enemy);
    }
    shots = shots.filter(s => Math.abs(Math.hypot(s.x - CX, s.y - CY) - player.r) > 36);
    tone(520, .3, "sine", 1040);
    refresh();
  }

  function setup(level) {
    sector = SECTORS[level - 1];
    time = 0; spawned = 0; kills = 0; spawnTimer = 2; clearing = false; bossDown = false;
    enemies = []; bullets = []; shots = []; particles = []; bursts = [];
    chain = 0; lastKill = -9; flash = 0;
    Object.assign(player, { a: -Math.PI / 2, r: (R_MIN + R_MAX) / 2, wa: 0, cool: 0, immune: 1.2, charge: 0 });
    if (sector.boss) spawn("carrier", true);
    refresh();
  }

  function respawn() {
    bullets = []; shots = []; chain = 0; lastKill = -9;
    player.immune = 1.6; player.cool = 0;
    refresh();
  }

  function press(code) {
    if (code === "Space") fire();
    else if (code === "KeyX") burst();
  }

  function update(dt) {
    time += dt;
    flash = Math.max(0, flash - dt * 2.4);
    player.cool -= dt;
    player.immune -= dt;

    const turn = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    const climb = Number(keys.has("ArrowUp")) - Number(keys.has("ArrowDown"));
    player.wa += (turn * 2.6 - player.wa) * Math.min(1, dt * 6);
    player.a += player.wa * dt;
    player.r = clamp(player.r + climb * 150 * dt, R_MIN, R_MAX);
    if (keys.has("Space")) fire();

    spawnTimer -= dt;
    if (spawned < sector.quota && spawnTimer <= 0) {
      spawnTimer = sector.every * rnd(.8, 1.2);
      spawned++;
      spawn(pickKind());
    }

    for (const enemy of enemies.slice()) {
      if (!enemies.includes(enemy)) continue;
      enemy.t += dt;
      if (enemy.kind === "drifter") enemy.va = Math.sin(enemy.t * 2.1 + enemy.phase) * .4;
      if (enemy.kind === "raider" && enemy.r <= enemy.hold) { enemy.vr = 0; enemy.va = Math.sin(enemy.t * 1.1 + enemy.phase) * .22; }
      if (enemy.boss && enemy.r <= R_HOLD) { enemy.vr = 0; enemy.va = enemy.dir * .15; }
      enemy.a += enemy.va * dt;
      enemy.r += enemy.vr * dt;
      if (enemy.kind === "weaver") { enemy.trail.push(polar(enemy.a, enemy.r)); if (enemy.trail.length > 10) enemy.trail.shift(); }
      if (enemy.kind === "mine") { enemy.life -= dt; if (enemy.life <= 0) { destroy(enemy, false); continue; } }
      if (enemy.boss) { enemy.escort -= dt; if (enemy.escort <= 0) { enemy.escort = 2.6; spawn("drifter"); } }
      if (enemy.kind === "raider" && enemy.vr === 0) {
        enemy.shot -= dt;
        if (enemy.shot <= 0) {
          enemy.shot = 1.9;
          const [x, y] = polar(enemy.a, enemy.r), [px, py] = polar(player.a, player.r), d = dist(x, y, px, py) || 1;
          shots.push({ x, y, vx: (px - x) / d * 150, vy: (py - y) / d * 150, life: 4 });
          tone(440, .07, "sine", 300);
        }
      }
      if (!enemy.boss && enemy.kind !== "mine" && enemy.r <= CORE + 12) {
        breach(enemy);
        if (game.mode !== "playing") return;
        continue;
      }
      if (player.immune <= 0) {
        const [ex, ey] = polar(enemy.a, enemy.r), [px, py] = polar(player.a, player.r);
        if (dist(ex, ey, px, py) < enemy.size + 9) {
          // Drifters and weavers are rammed for points; mines, raiders and the boss hurt the eagle.
          if (enemy.kind === "drifter" || enemy.kind === "weaver") {
            destroy(enemy);
            continue;
          }
          if (!enemy.boss) destroy(enemy, false);
          hitPlayer(px, py);
          if (game.mode !== "playing") return;
        }
      }
    }

    for (const shot of shots) {
      shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.life -= dt;
      if (player.immune <= 0) {
        const [px, py] = polar(player.a, player.r);
        if (dist(shot.x, shot.y, px, py) < 9) {
          shot.life = 0;
          hitPlayer(px, py);
          if (game.mode !== "playing") return;
        }
      }
    }
    shots = shots.filter(s => s.life > 0 && s.x > -12 && s.x < W + 12 && s.y > -12 && s.y < H + 12);

    for (const bullet of bullets) {
      bullet.r += 520 * dt; bullet.life -= dt;
      const [bx, by] = polar(bullet.a, bullet.r);
      for (const enemy of enemies) {
        const [ex, ey] = polar(enemy.a, enemy.r);
        if (dist(bx, by, ex, ey) < enemy.size + 8) {
          bullet.life = 0;
          enemy.hp -= 1;
          if (enemy.hp <= 0) destroy(enemy);
          else burstParticles(ex, ey, "#ffffff", 5, 80);
          break;
        }
      }
    }
    bullets = bullets.filter(b => b.life > 0 && b.r < R_SPAWN + 12);

    for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96; }
    particles = particles.filter(p => p.life > 0);
    for (const b of bursts) b.t += dt;
    bursts = bursts.filter(b => b.t < .4);

    if (!clearing && spawned >= sector.quota && enemies.length === 0 && (!sector.boss || bossDown)) {
      clearing = true;
      advance();
      return;
    }
    refresh();
  }

  // 움직이는 우주: 층마다 속도가 다른 별, 흘러가는 성운, 유성, 멀리 지나가는 달·행성·소행성
  const FAR = Array.from({ length: 150 }, (_, i) => ({ x: (i * 97.3) % 440, y: (i * 61.7) % 640, l: i % 3, r: .5 + (i % 4) * .3, p: i * 1.9 }));
  const ROCKS = Array.from({ length: 6 }, (_, i) => ({ x: i * 83, y: i * 131, s: 5 + (i % 3) * 3, v: 8 + i * 3, rot: i }));
  let meteor = null, meteorT = 3;
  function drawSpace() {
    const W2 = W, H2 = H;
    const sky = ctx.createLinearGradient(0, 0, 0, H2);
    sky.addColorStop(0, sector.sky[0]); sky.addColorStop(1, sector.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W2, H2);
    const hues = [sector.planet[0], "#ff7bd5", "#5fa8ff", "#8dffcf"];                                                   // 일렁이는 성운
    hues.forEach((c, i) => {
      const x = W2 * (.5 + .45 * Math.sin(time * .08 + i * 1.7)), y = H2 * (.5 + .4 * Math.cos(time * .06 + i * 2.3)), r = 220 + 40 * Math.sin(time * .2 + i);
      const g = ctx.createRadialGradient(x, y, 10, x, y, r); g.addColorStop(0, c + "2e"); g.addColorStop(1, c + "00");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W2, H2);
    });
    for (const st of FAR) {                                                                                           // 별이 비스듬히 흘러감(앞쪽일수록 빠르고 길게)
      const sp = [6, 16, 34][st.l], x = ((st.x - time * sp * .6) % W2 + W2) % W2, y = (st.y + time * sp) % H2;
      ctx.globalAlpha = (.35 + .55 * Math.abs(Math.sin(time * 1.6 + st.p))) * (st.l === 2 ? .9 : .7); ctx.fillStyle = st.l === 2 ? "#ffffff" : "#cfe6ff";
      if (st.l === 2) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = st.r; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y - 7); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(x, y, st.r, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (let k = 0; k < 3; k++) {                                                                                     // 오로라 같은 색 띠
      const c = ["#5dffc8", "#b58cff", "#ff7bd5"][k], y0 = H * (.18 + k * .22);
      const g = ctx.createLinearGradient(0, y0 - 50, 0, y0 + 60); g.addColorStop(0, c + "00"); g.addColorStop(.5, c + "26"); g.addColorStop(1, c + "00");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, y0 + 70);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, y0 + Math.sin(x * .014 + time * .6 + k * 2) * 26 + Math.sin(x * .031 - time * .9) * 10);
      ctx.lineTo(W, y0 + 80); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < 9; i++) {                                                                                     // 반짝이는 십자 별
      const x = (i * 71 + 30) % W, y = (i * 113 + 50) % H, a = Math.max(0, Math.sin(time * 1.3 + i * 2.1)), r = 3 + a * 9;
      ctx.strokeStyle = `rgba(255,248,210,${a * .9})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
    }
    const mx = ((time * 5) % (W2 + 160)) - 80, my = 90 + 40 * Math.sin(time * .1);                                   // 멀리 떠가는 달
    const mg = ctx.createRadialGradient(mx - 5, my - 5, 2, mx, my, 26); mg.addColorStop(0, "#f4f1e8"); mg.addColorStop(1, "#7d7a88");
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 24, 0, TAU); ctx.fill();
    ctx.fillStyle = "#6f6c7a55"; for (const [dx, dy, r] of [[-8, -4, 5], [6, 5, 4], [3, -10, 3]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, TAU); ctx.fill(); }
    const px = W2 - ((time * 3.2) % (W2 + 200)) + 40, py = H2 * .72;                                              // 작은 고리 행성이 반대로 지나감
    ctx.fillStyle = "#6fb8ff"; ctx.beginPath(); ctx.arc(px, py, 13, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#ffe6a8"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px, py, 24, 6, -.4, 0, TAU); ctx.stroke();
    for (const r of ROCKS) {                                                                                         // 천천히 도는 소행성 조각
      const x = ((r.x + time * r.v) % (W2 + 40)) - 20, y = (r.y * 4 + time * r.v * .6) % H2, a = time * .8 + r.rot;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = "#7b7468"; ctx.beginPath(); ctx.moveTo(-r.s, -r.s * .3); ctx.lineTo(-r.s * .3, -r.s); ctx.lineTo(r.s, -r.s * .4); ctx.lineTo(r.s * .8, r.s * .6); ctx.lineTo(-r.s * .4, r.s); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    meteorT -= 1 / 60;                                                                                               // 가끔 지나가는 유성
    if (meteorT <= 0 && !meteor) { meteor = { x: Math.random() * W2, y: -20, vx: -240 - Math.random() * 120, vy: 300 + Math.random() * 120, life: 1.4 }; meteorT = 2.5 + Math.random() * 4; }
    if (meteor) {
      meteor.x += meteor.vx / 60; meteor.y += meteor.vy / 60; meteor.life -= 1 / 60;
      const gr = ctx.createLinearGradient(meteor.x, meteor.y, meteor.x - meteor.vx * .12, meteor.y - meteor.vy * .12); gr.addColorStop(0, "#ffffffee"); gr.addColorStop(1, "#ffffff00");
      ctx.strokeStyle = gr; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(meteor.x, meteor.y); ctx.lineTo(meteor.x - meteor.vx * .12, meteor.y - meteor.vy * .12); ctx.stroke();
      if (meteor.life <= 0 || meteor.y > H2 + 30) meteor = null;
    }
  }

  function drawPlanet() {
    const [light, mid, dark] = sector.planet;
    const glow = ctx.createRadialGradient(CX, CY, CORE * .9, CX, CY, CORE * 2.1);
    glow.addColorStop(0, light + "66"); glow.addColorStop(1, light + "00");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(CX, CY, CORE * 2.1, 0, TAU); ctx.fill();
    const body = ctx.createRadialGradient(CX - 12, CY - 14, 4, CX, CY, CORE);
    body.addColorStop(0, light); body.addColorStop(.55, mid); body.addColorStop(1, dark);
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(CX, CY, CORE, 0, TAU); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(CX, CY, CORE, 0, TAU); ctx.clip();
    ctx.strokeStyle = dark + "99"; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(CX, CY + i * 11, CORE, 3 + Math.abs(i), 0, 0, TAU); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = light + "88"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(CX, CY, CORE * 1.55, CORE * .42, -.35, 0, TAU); ctx.stroke();
    for (let k = 0; k < 3; k++) { const rr = CORE * (1.25 + ((time * .25 + k / 3) % 1) * 1.1); ctx.strokeStyle = light + Math.floor(70 * (1 - ((time * .25 + k / 3) % 1))).toString(16).padStart(2, "0"); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(CX, CY, rr, 0, TAU); ctx.stroke(); }
    if (player.charge > 0) {
      ctx.strokeStyle = "#ffd27a"; ctx.lineWidth = 3; ctx.beginPath();
      ctx.arc(CX, CY, CORE + 9, -Math.PI / 2, -Math.PI / 2 + TAU * player.charge / 100);
      ctx.stroke();
    }
  }

  function drawEnemy(enemy) {
    const [x, y] = polar(enemy.a, enemy.r), tangent = enemy.a + Math.PI / 2;
    if (enemy.kind === "weaver" && enemy.trail.length > 1) {
      ctx.strokeStyle = "rgba(245,166,255,.35)"; ctx.lineWidth = 3; ctx.beginPath();
      enemy.trail.forEach(([tx, ty], i) => { if (i) ctx.lineTo(tx, ty); else ctx.moveTo(tx, ty); });
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x, y);
    if (enemy.boss) {
      ctx.rotate(tangent);
      ctx.fillStyle = "#2a3a6e"; ctx.strokeStyle = "#9fb4ff"; ctx.lineWidth = 2.5; ctx.beginPath();
      ctx.moveTo(34, 0); ctx.lineTo(10, -18); ctx.lineTo(-22, -20); ctx.lineTo(-30, 0); ctx.lineTo(-22, 20); ctx.lineTo(10, 18);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      const blink = (Math.sin(time * 8) + 1) / 2;
      ctx.fillStyle = `rgba(255,120,120,${.35 + blink * .65})`;
      ctx.beginPath(); ctx.arc(-6, -8, 3, 0, TAU); ctx.arc(-6, 8, 3, 0, TAU); ctx.fill();
      ctx.rotate(-tangent);
      const frac = clamp(enemy.hp / sector.bossHp, 0, 1);
      ctx.fillStyle = "#0b1020"; ctx.fillRect(-34, -34, 68, 5);
      ctx.fillStyle = "#9fb4ff"; ctx.fillRect(-34, -34, 68 * frac, 5);
    } else if (enemy.kind === "drifter") {
      ctx.fillStyle = "#8ee3ff"; ctx.beginPath(); ctx.ellipse(0, 0, 10, 4.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(0, -2, 3.6, Math.PI, 0); ctx.fill();
    } else if (enemy.kind === "weaver") {
      ctx.rotate(tangent);
      ctx.fillStyle = "#f5a6ff"; ctx.beginPath();
      ctx.moveTo(10, 0); ctx.lineTo(-7, 6.5); ctx.lineTo(-4, 0); ctx.lineTo(-7, -6.5); ctx.closePath(); ctx.fill();
    } else if (enemy.kind === "raider") {
      ctx.fillStyle = "#c33d3d"; ctx.strokeStyle = "#ffb3a1"; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffe0d0"; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
    } else if (enemy.kind === "mine") {
      ctx.rotate(enemy.t * 2);
      ctx.strokeStyle = "#b6ff7a"; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7); ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); }
      ctx.stroke();
      ctx.fillStyle = "#3f7a2a"; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = "#b6ff7a"; ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  const toriImg = (() => { const i = new Image(); i.src = "art/towers/squirrel/jump_up.png"; return i; })();
  let lastEx = 0, faceDir = 1; const trailPts = [];
  function drawEagle() {                                                                                             // 우주복 헬멧을 쓴 토리가 제트팩으로 날아다님
    if (player.immune > 0 && Math.floor(time * 12) % 2) return;
    const [x, y] = polar(player.a, player.r);
    const mvx = x - lastEx; if (Math.abs(mvx) > .15) faceDir = mvx > 0 ? 1 : -1; lastEx = x;
    const bob = Math.sin(time * 5) * 2, tilt = clamp(mvx * .06, -.35, .35);
    trailPts.push({ x, y: y + bob, l: 1 }); if (trailPts.length > 34) trailPts.shift();                           // 무지개빛 꼬리
    trailPts.forEach((t, i) => { t.l -= .03; ctx.globalAlpha = Math.max(0, t.l) * .7; ctx.fillStyle = `hsl(${(time * 120 + i * 14) % 360},95%,68%)`; ctx.beginPath(); ctx.arc(t.x, t.y + 6, 1.5 + t.l * 3.2, 0, TAU); ctx.fill(); });
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x, y + bob); ctx.rotate(tilt); ctx.scale(faceDir, 1);
    const flame = 9 + Math.abs(player.wa) * 6 + Math.random() * 5;                                                  // 등 뒤 제트팩 불꽃
    const fg = ctx.createLinearGradient(-14, 6, -14 - flame, 12); fg.addColorStop(0, "#ffe9a0"); fg.addColorStop(.5, "#ff9a4a"); fg.addColorStop(1, "#ff5a3a00");
    ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(-12, 3); ctx.lineTo(-14 - flame, 8); ctx.lineTo(-12, 13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#aab6c8"; ctx.beginPath(); ctx.roundRect(-17, 1, 8, 16, 3); ctx.fill();                       // 제트팩
    ctx.fillStyle = "#e0524a"; ctx.fillRect(-17, 5, 8, 3);
    if (toriImg.complete && toriImg.naturalWidth > 0) { const h = 46, w = h * toriImg.naturalWidth / toriImg.naturalHeight; ctx.drawImage(toriImg, -w / 2, -h / 2, w, h); }
    const hx = 3, hy = -9, hr = 11;                                                                                  // 유리 헬멧
    const hg = ctx.createRadialGradient(hx - 3, hy - 4, 1, hx, hy, hr); hg.addColorStop(0, "rgba(255,255,255,.35)"); hg.addColorStop(1, "rgba(150,215,255,.16)");
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(220,245,255,.9)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(hx, hy, hr - 3, Math.PI * 1.1, Math.PI * 1.55); ctx.stroke();
    ctx.fillStyle = "#c9d6e8"; ctx.fillRect(hx - 6, hy + hr - 2, 12, 3);                                             // 목 고리
    ctx.restore();
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, sector.sky[0]); sky.addColorStop(1, sector.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    drawSpace();
    ctx.save(); ctx.setLineDash([3, 8]); ctx.strokeStyle = "#ffffff30"; ctx.lineWidth = 1;
    for (const r of [R_MIN, R_MAX]) { ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.stroke(); }
    ctx.restore();
    drawPlanet();
    for (const enemy of enemies) drawEnemy(enemy);
    ctx.strokeStyle = "#9ef7ff"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
    ctx.shadowColor = "#9ef7ff"; ctx.shadowBlur = 8;
    for (const bullet of bullets) {
      const [x1, y1] = polar(bullet.a, bullet.r - 14), [x2, y2] = polar(bullet.a, bullet.r);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.shadowBlur = 0; ctx.lineCap = "butt";
    for (const shot of shots) {
      ctx.fillStyle = "#ff7bd5"; ctx.shadowColor = "#ff7bd5"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(shot.x, shot.y, 3.4, 0, TAU); ctx.fill();
    }
    ctx.shadowBlur = 0;
    drawEagle();
    for (const b of bursts) {
      const k = b.t / .4;
      ctx.strokeStyle = `rgba(158,247,255,${1 - k})`; ctx.lineWidth = 12 * (1 - k) + 2;
      ctx.beginPath(); ctx.arc(CX, CY, b.r, 0, TAU); ctx.stroke();
    }
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, TAU); ctx.fill();
    }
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
