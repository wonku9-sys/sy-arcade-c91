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
  function drawEagle() {
    if (player.immune > 0 && Math.floor(time * 12) % 2) return;
    const [x, y] = polar(player.a, player.r);
    const heading = player.wa >= 0 ? player.a + Math.PI : player.a;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(heading); ctx.scale(1.4, 1.4);
    const flame = 5 + Math.abs(player.wa) * 4 + Math.random() * 3;
    ctx.fillStyle = "#ffb15c"; ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(0, 8 + flame); ctx.lineTo(3, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c9d6e8"; ctx.beginPath(); ctx.ellipse(0, 2, 13, 17, 0, 0, TAU); ctx.fill();                       // 둥근 우주 캡슐
    ctx.fillStyle = "#e7c27a"; ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(-20, 18); ctx.lineTo(-8, 14); ctx.closePath(); ctx.moveTo(12, 8); ctx.lineTo(20, 18); ctx.lineTo(8, 14); ctx.closePath(); ctx.fill();   // 꼬리 날개
    ctx.fillStyle = "#9ef7ff"; ctx.beginPath(); ctx.ellipse(0, -2, 9.5, 11, 0, 0, TAU); ctx.fill();                      // 유리 창
    if (toriImg.complete && toriImg.naturalWidth > 0) {                                                                // 토리가 타고 있음
      ctx.save(); ctx.rotate(-heading + Math.PI * 1.5 * 0); const h = 22, w = h * toriImg.naturalWidth / toriImg.naturalHeight; ctx.rotate(0); ctx.drawImage(toriImg, -w / 2, -h / 2 - 3, w, h); ctx.restore();
    }
    ctx.strokeStyle = "#ffffff99"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, -2, 9.5, 11, 0, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
    ctx.restore();
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, sector.sky[0]); sky.addColorStop(1, sector.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const nebula = ctx.createRadialGradient(80, 120, 10, 80, 120, 280);
    nebula.addColorStop(0, sector.planet[0] + "30"); nebula.addColorStop(1, sector.planet[0] + "00");
    ctx.fillStyle = nebula; ctx.fillRect(0, 0, W, H);
    for (const star of STARS) {
      ctx.globalAlpha = .45 + .45 * Math.sin(time * 2 + star.p);
      ctx.fillStyle = "#e8f4ff"; ctx.beginPath(); ctx.arc(star.x, star.y, star.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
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
