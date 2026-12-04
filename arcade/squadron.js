"use strict";

// 토리의 슈팅 샷 (Tori's Shooting Shot).
// Pull back on the screen to launch one comet at a time. Gravity wells bend its path,
// asteroids bounce it, and black holes swallow it. Each comet explosion clears every ship
// in its blast radius, so one good shot can take down a whole formation.

if (typeof window !== "undefined") (() => {
  const game = Arcade.create(
    "토리의 슈팅 샷",
    "중력이 휘는 우주에서 혜성을 쏘아 적 편대를 무너뜨리세요. 화면을 누른 채 아래로 당겼다 놓으면 발사되며, 스페이스로 키보드 조준 발사도 됩니다. 행성과 블랙홀이 궤적을 휘게 합니다. 편대가 붉은 선을 넘으면 기회를 잃습니다.",
    "Tori's Shooting Shot"
  );
  const { ctx, keys, W, H, clamp, tone, score, metric, lose, advance } = game;
  const TAU = Math.PI * 2, MAXV = 780, PULL = 170;
  const L = { x: W / 2, y: H - 38 }, DANGER_Y = H - 120;

  const STARS = Array.from({ length: 90 }, (_, i) => ({ x: (i * 53.7) % W, y: (i * 89.3) % H, r: .4 + (i % 3) * .4, p: i * 2.3 }));
  const PLANETS = [
    ["#ffe4b0", "#c8703a", "#4a2414"],
    ["#b7e9ff", "#3f8fc4", "#143653"],
    ["#ffc9d8", "#b5486d", "#3e1426"]
  ];

  const ship = (ox, oy, hp = 1, size = 13) => ({ ox, oy, hp, size, x: W / 2, y: 96, boss: false, fixed: false });
  const LAYOUTS = {
    grid: () => Array.from({ length: 12 }, (_, i) => ship((i % 4 - 1.5) * 58, Math.floor(i / 4) * 38)),
    vee: () => {
      const out = [];
      for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) out.push(ship((i - row / 2) * 50, row * 36));
      return out;
    },
    ring: () => Array.from({ length: 16 }, (_, i) => {
      const a = i * TAU / 16;
      return ship(Math.cos(a) * 100, Math.sin(a) * 100);
    }),
    twin: () => {
      const out = [];
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) out.push(ship(side * 98 + (i - 1.5) * 34, j * 38));
      return out;
    },
    spiral: () => Array.from({ length: 18 }, (_, k) => {
      const t = k * .56, r = 22 + k * 5.6;
      return ship(Math.cos(t) * r, Math.sin(t) * r * .8);
    }),
    mothership: () => {
      const out = [];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) out.push(ship((i - 2) * 52, 84 + j * 38));
      return out;
    }
  };

  // Each sector: wells (gravity), holes (absorb comets), rocks (bounce comets), formation, comet budget.
  const SECTORS = [
    { name: "첫 편대", ammo: 9, layout: "grid", anchorY: 96, wells: [[220, 300, 1.9e6]], holes: [], rocks: [] },
    { name: "V 대형", ammo: 9, layout: "vee", anchorY: 92, wells: [[104, 330, 1.5e6], [336, 330, 1.5e6]], holes: [], rocks: [[220, 372, 14]] },
    { name: "블랙홀 링", ammo: 10, layout: "ring", anchorY: 170, wells: [[62, 420, 1.2e6]], holes: [[220, 170, 2.4e6]], rocks: [[104, 330, 12], [336, 330, 12]] },
    { name: "쌍둥이 전선", ammo: 10, layout: "twin", anchorY: 96, wells: [[108, 430, 1.6e6], [332, 430, 1.6e6]], holes: [], rocks: [[150, 300, 14], [290, 300, 14]] },
    { name: "나선 편대", ammo: 11, layout: "spiral", anchorY: 120, wells: [[78, 300, 1.4e6], [220, 428, 1.8e6], [362, 300, 1.4e6]], holes: [], rocks: [[220, 250, 12]] },
    { name: "모선 격돌", ammo: 12, layout: "mothership", anchorY: 84, boss: true, bossHp: 7, wells: [[90, 260, 1.3e6], [350, 260, 1.3e6], [220, 432, 1.5e6]], holes: [], rocks: [[160, 364, 13], [280, 364, 13], [220, 300, 12]] }
  ];

  let time = 0, sector = SECTORS[0], ammo = 9, ships = [], comets = [], particles = [];
  let wells = [], holes = [], rocks = [], anchorX = W / 2, anchorY = 96, descendT = 11, clearing = false;
  let drag = null, aimAngle = 0, aimPower = .72;

  const rnd = (low, high) => low + Math.random() * (high - low);

  function burstParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, TAU), v = rnd(speed * .3, speed);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.3, .6), max: .6, color });
    }
  }

  function refresh() {
    metric("sector", sector.name);
    metric("ammo", ammo);
    metric("objective", ships.length);
  }

  // The formation sways side to side and creeps downward every few seconds.
  function placeShips() {
    anchorX = W / 2 + Math.sin(time * .55) * 34;
    for (const s of ships) {
      if (s.fixed) continue;
      s.x = anchorX + s.ox;
      s.y = anchorY + s.oy;
    }
  }

  function setup(level) {
    sector = SECTORS[level - 1];
    ammo = sector.ammo;
    wells = sector.wells.map(([x, y, m], i) => ({ x, y, m, palette: PLANETS[i % PLANETS.length] }));
    holes = sector.holes.map(([x, y, m]) => ({ x, y, m, r: 14 }));
    rocks = sector.rocks.map(([x, y, r]) => ({ x, y, r }));
    ships = LAYOUTS[sector.layout]();
    if (sector.boss) ships.push({ ox: 0, oy: 0, hp: sector.bossHp, size: 34, x: W / 2, y: 108, boss: true, fixed: true });
    anchorY = sector.anchorY; descendT = 11; time = 0; clearing = false;
    comets = []; particles = []; drag = null; aimAngle = 0; aimPower = .72;
    placeShips();
    refresh();
  }

  function respawn() {
    comets = [];
    ammo = Math.max(ammo, 2) + 3;
    refresh();
  }

  // Dragging down from the press point launches the comet up; the pull length sets the power.
  function dragVelocity() {
    if (!drag) return null;
    const pullX = drag.x - drag.sx, pullY = drag.y - drag.sy, m = Math.hypot(pullX, pullY);
    if (m < 12 || pullY < 8) return null;
    const k = Math.min(m, PULL) / m * MAXV / PULL;
    return { x: -pullX * k, y: -pullY * k };
  }

  function keyboardVelocity() {
    return { x: Math.sin(aimAngle) * aimPower * MAXV, y: -Math.cos(aimAngle) * aimPower * MAXV };
  }

  function currentAim() {
    return drag ? dragVelocity() : keyboardVelocity();
  }

  function launch(vx, vy) {
    if (comets.length || ammo <= 0 || clearing || game.mode !== "playing") return false;
    ammo -= 1;
    comets.push({ x: L.x, y: L.y - 18, vx, vy, t: 0, trail: [], bounces: 0 });
    tone(360, .14, "sawtooth", 740);
    refresh();
    return true;
  }

  function clearStage() {
    clearing = true;
    comets = [];
    score(ammo * 60);
    advance();
  }

  // An explosion damages every ship within its blast; chain kills earn a bonus.
  function explode(x, y) {
    const dead = [];
    for (const s of ships) {
      if (Math.hypot(s.x - x, s.y - y) < 30 + s.size) {
        s.hp -= 1;
        if (s.hp <= 0) dead.push(s);
      }
    }
    ships = ships.filter(s => s.hp > 0);
    burstParticles(x, y, "#9fe7ff", 24, 230);
    burstParticles(x, y, "#ffe08a", 10, 140);
    if (dead.length) {
      let points = 0;
      for (const s of dead) points += s.boss ? 900 : 100;
      points += 90 * dead.length * (dead.length - 1);
      score(points);
      tone(520 + dead.length * 80, .18, "triangle", 1100);
    } else {
      tone(300, .08, "sine", 180);
    }
    refresh();
    if (!clearing && ships.length === 0) clearStage();
  }

  // One physics step for a comet. live=false is used for the aim preview (no side effects).
  function stepComet(c, dt, live) {
    let ax = 0, ay = 0;
    for (const w of wells.concat(holes)) {
      const dx = w.x - c.x, dy = w.y - c.y, d2 = dx * dx + dy * dy + 400, k = w.m / (d2 * Math.sqrt(d2));
      ax += dx * k; ay += dy * k;
    }
    c.vx += ax * dt; c.vy += ay * dt;
    c.x += c.vx * dt; c.y += c.vy * dt; c.t += dt;
    if (c.x < 6) { c.x = 6; c.vx = Math.abs(c.vx) * .72; c.bounces++; }
    if (c.x > W - 6) { c.x = W - 6; c.vx = -Math.abs(c.vx) * .72; c.bounces++; }
    for (const r of rocks) {
      const dx = c.x - r.x, dy = c.y - r.y, d = Math.hypot(dx, dy) || 1;
      if (d < r.r + 4) {
        const nx = dx / d, ny = dy / d, dot = c.vx * nx + c.vy * ny;
        if (dot < 0) { c.vx -= 1.78 * dot * nx; c.vy -= 1.78 * dot * ny; }
        c.x = r.x + nx * (r.r + 4); c.y = r.y + ny * (r.r + 4);
        c.bounces++;
        if (live) {
          tone(240 + Math.random() * 90, .06, "triangle", 150);
          burstParticles(c.x, c.y, "#d8d2c6", 5, 90);
        }
      }
    }
    for (const h of holes) {
      if (Math.hypot(c.x - h.x, c.y - h.y) < h.r) {
        if (live) burstParticles(h.x, h.y, "#ffb86b", 14, 120);
        return "dead";
      }
    }
    if (c.bounces > 4 || c.t > 9 || c.y > H + 24 || c.y < -90) return "dead";
    c.trail.push([c.x, c.y]);
    if (c.trail.length > 16) c.trail.shift();
    if (live) {
      for (const s of ships) {
        if (Math.hypot(c.x - s.x, c.y - s.y) < s.size + 4) {
          explode(c.x, c.y);
          return "hit";
        }
      }
    }
    return "flying";
  }

  function predict(v) {
    const sim = { x: L.x, y: L.y - 18, vx: v.x, vy: v.y, t: 0, trail: [], bounces: 0 }, points = [];
    for (let i = 0; i < 240; i++) {
      if (stepComet(sim, 1 / 60, false) !== "flying") break;
      if (i % 4 === 0) points.push([sim.x, sim.y]);
    }
    return points;
  }

  function breachFormation() {
    anchorY -= 70;
    descendT = 11;
    burstParticles(W / 2, L.y - 30, "#ff8a8a", 26, 180);
    tone(170, .3, "sawtooth", 60);
    lose();
  }

  function update(dt) {
    time += dt;
    if (keys.has("ArrowLeft")) aimAngle = Math.max(-1.25, aimAngle - dt * 1.3);
    if (keys.has("ArrowRight")) aimAngle = Math.min(1.25, aimAngle + dt * 1.3);
    if (keys.has("ArrowUp")) aimPower = Math.min(1, aimPower + dt * .7);
    if (keys.has("ArrowDown")) aimPower = Math.max(.35, aimPower - dt * .7);

    descendT -= dt;
    if (descendT <= 0) { descendT = 11; anchorY += 14; }
    placeShips();
    if (ships.some(s => !s.fixed && s.y + s.size > DANGER_Y)) {
      breachFormation();
      if (game.mode !== "playing") return;
    }

    for (const c of comets.slice()) {
      const result = stepComet(c, dt, true);
      if (result !== "flying") comets = comets.filter(item => item !== c);
      if (clearing || game.mode !== "playing") return;
    }

    if (!comets.length && ammo <= 0 && !clearing) {
      lose();
      if (game.mode !== "playing") return;
    }

    for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .95; p.vy *= .95; }
    particles = particles.filter(p => p.life > 0);
    refresh();
  }

  function drawStars() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#0c1b33"); sky.addColorStop(1, "#03060d");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    for (const star of STARS) {
      ctx.globalAlpha = .35 + .5 * Math.abs(Math.sin(time * 1.4 + star.p));
      ctx.fillStyle = "#dff3ff"; ctx.beginPath(); ctx.arc(star.x, star.y, star.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRock(r) {
    ctx.fillStyle = "#7c7a86"; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.fill();
    ctx.fillStyle = "#5d5b66";
    for (const [dx, dy, s] of [[-4, -3, 3], [5, 2, 2.4], [-2, 6, 2]]) {
      ctx.beginPath(); ctx.arc(r.x + dx * r.r / 14, r.y + dy * r.r / 14, s * r.r / 14, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = "#a9a7b3"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r - 1, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
  }

  function drawWell(w) {
    const r = 12 + Math.sqrt(w.m) / 180;
    const [light, mid, dark] = w.palette;
    const halo = ctx.createRadialGradient(w.x, w.y, r * .8, w.x, w.y, r * 2.2);
    halo.addColorStop(0, light + "55"); halo.addColorStop(1, light + "00");
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(w.x, w.y, r * 2.2, 0, TAU); ctx.fill();
    const body = ctx.createRadialGradient(w.x - r * .35, w.y - r * .35, r * .15, w.x, w.y, r);
    body.addColorStop(0, light); body.addColorStop(.6, mid); body.addColorStop(1, dark);
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(w.x, w.y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = light + "aa"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(w.x, w.y, r * 1.7, r * .42, -.3, 0, TAU); ctx.stroke();
  }

  function drawHole(h) {
    ctx.save();
    ctx.translate(h.x, h.y); ctx.rotate(time * .8);
    const disk = ctx.createRadialGradient(0, 0, 10, 0, 0, 52);
    disk.addColorStop(0, "rgba(255,190,110,0)");
    disk.addColorStop(.35, "rgba(255,160,80,.85)");
    disk.addColorStop(.7, "rgba(255,90,140,.35)");
    disk.addColorStop(1, "rgba(120,60,200,0)");
    ctx.fillStyle = disk; ctx.beginPath(); ctx.ellipse(0, 0, 52, 16, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(255,200,140,.7)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(h.x, h.y, h.r + 2, 0, TAU); ctx.stroke();
  }

  function drawShip(s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    if (s.boss) {
      ctx.fillStyle = "#4b2f8f"; ctx.strokeStyle = "#cbb4ff"; ctx.lineWidth = 2.5; ctx.beginPath();
      ctx.moveTo(0, 30); ctx.lineTo(-34, -6); ctx.lineTo(-20, -26); ctx.lineTo(20, -26); ctx.lineTo(34, -6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffd3ff"; ctx.beginPath(); ctx.arc(0, -4, 7, 0, TAU); ctx.fill();
      const frac = clamp(s.hp / sector.bossHp, 0, 1);
      ctx.fillStyle = "#120a22"; ctx.fillRect(-34, -40, 68, 6);
      ctx.fillStyle = "#e4b8ff"; ctx.fillRect(-34, -40, 68 * frac, 6);
    } else {
      ctx.fillStyle = "#7fe9ff"; ctx.beginPath();
      ctx.moveTo(0, 12); ctx.lineTo(-12, -7); ctx.lineTo(0, -2); ctx.lineTo(12, -7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ff7d9b"; ctx.beginPath(); ctx.arc(0, 1, 3, 0, TAU); ctx.fill();
      if (Math.sin(time * 9 + s.x) > 0) {
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(-9, -6, 1.6, 0, TAU); ctx.arc(9, -6, 1.6, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawComet(c) {
    ctx.lineCap = "round";
    for (let i = 1; i < c.trail.length; i++) {
      const [x1, y1] = c.trail[i - 1], [x2, y2] = c.trail[i], k = i / c.trail.length;
      ctx.strokeStyle = `rgba(150,220,255,${k * .7})`; ctx.lineWidth = 1 + k * 4;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.lineCap = "butt";
    const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 10);
    glow.addColorStop(0, "#ffffff"); glow.addColorStop(.35, "#bfe9ff"); glow.addColorStop(1, "rgba(45,127,208,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(c.x, c.y, 10, 0, TAU); ctx.fill();
  }

  // The predicted path is shown only while a launch is possible.
  function drawAim() {
    if (comets.length || ammo <= 0 || clearing) return;
    if (drag) {
      ctx.save();
      ctx.setLineDash([3, 5]); ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(drag.sx, drag.sy); ctx.lineTo(drag.x, drag.y); ctx.stroke();
      ctx.restore();
    }
    const aim = currentAim();
    if (!aim) return;
    const path = predict(aim);
    for (let i = 0; i < path.length; i++) {
      ctx.globalAlpha = 1 - i / path.length * .8;
      ctx.fillStyle = "#e8f8ff";
      ctx.beginPath(); ctx.arc(path[i][0], path[i][1], 2, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLauncher() {
    const aim = currentAim() ?? keyboardVelocity();
    const angle = Math.atan2(aim.y, aim.x);
    const power = clamp(Math.hypot(aim.x, aim.y) / MAXV, 0, 1);
    ctx.save();
    ctx.translate(L.x, L.y);
    ctx.fillStyle = "#1c3350"; ctx.beginPath(); ctx.arc(0, 8, 22, Math.PI, 0); ctx.fill();
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = "#8fd9ff"; ctx.fillRect(-5, -28, 10, 32);
    ctx.restore();
    ctx.strokeStyle = "#ffd27a"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(L.x, L.y + 8, 32, -Math.PI, -Math.PI + Math.PI * power); ctx.stroke();
    ctx.lineCap = "butt";
  }

  function draw() {
    drawStars();
    ctx.save();
    ctx.setLineDash([4, 8]); ctx.strokeStyle = "rgba(255,120,120,.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, DANGER_Y); ctx.lineTo(W, DANGER_Y); ctx.stroke();
    ctx.restore();
    for (const r of rocks) drawRock(r);
    for (const w of wells) drawWell(w);
    for (const h of holes) drawHole(h);
    for (const s of ships) drawShip(s);
    drawAim();
    for (const c of comets) drawComet(c);
    drawLauncher();
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function press(code) {
    if (code === "Space" && !drag) {
      const v = keyboardVelocity();
      launch(v.x, v.y);
    }
  }

  function pointer(x, pressed, y, phase) {
    if (phase === "down") drag = { sx: x, sy: y, x, y };
    else if (phase === "move" && drag) { drag.x = x; drag.y = y; }
    else if (phase === "up" && drag) {
      drag.x = x; drag.y = y;
      const v = dragVelocity();
      drag = null;
      if (v) launch(v.x, v.y);
    }
  }

  game.attach({
    simulationStep: 1 / 60,
    levelCount: SECTORS.length,
    setup, respawn, update, draw, press, pointer
  });
})();
