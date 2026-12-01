"use strict";

(() => {
  const W = 440, H = 530;
  const HORIZON = H * .32;
  const BONUS_DURATION = 8.5;
  const FORM_DURATION = 10, WING_DURATION = 15, SALVAGE_DURATION = 8, WARP_DURATION = 2.10;
  const FLIGHT_MIN_Y = H*.43, FLIGHT_MAX_Y = H-34;
  const worlds = [
    { name: "Glacier Orbit", sky: "#152a69", light: "#3bbfd2", ground: "#132b43", pattern: "Vanguard", columns: 5, entry: 2.65, sweep: 22, score: 1720 },
    { name: "Crimson Expanse", sky: "#28284c", light: "#f5a486", ground: "#703637", pattern: "Pincer", columns: 5, entry: 2.35, sweep: 31, score: 1900 },
    { name: "Twilight Belt", sky: "#43254b", light: "#ef9e68", ground: "#422740", pattern: "Spiral", columns: 6, entry: 2.70, sweep: 38, score: 2180, ring: true },
    { name: "Jade Giant", sky: "#20384a", light: "#64efb2", ground: "#354d46", pattern: "Crosswind", columns: 6, entry: 2.20, sweep: 45, score: 2340, ring: true },
    { name: "Solar Furnace", sky: "#4f191e", light: "#ffb64c", ground: "#9b3e21", pattern: "Reinforcements", columns: 6, entry: 2.10, sweep: 39, score: 2500 },
    { name: "Violet Rift", sky: "#32165b", light: "#dd9dff", ground: "#442881", pattern: "Final Armada", columns: 6, entry: 1.95, sweep: 46, score: 2730, ring: true }
  ];
  const items = {
    single: ["Standard Laser", "#a4eaff", "·"], double: ["Twin Laser", "#a2f3ff", "Ⅱ"],
    triple: ["Triple Laser", "#b0b6ff", "Ⅲ"], curve: ["Arc Laser", "#f3a9fc", "∿"],
    spread: ["Scatter Shot", "#ffca80", "✦"], energy: ["Energy +25", "#69ffad", "+"],
    missile: ["Rocket Missile", "#ffd38a", "▲"],
    beam: ["Pulse Laser", "#65fff1", "│"], plasma: ["Plasma Cannon", "#dd87ff", "●"],
    electric: ["Chain Lightning", "#85aaff", "ϟ"], homing: ["Homing Missile", "#ffd967", "▲"],
    fire: ["Fire Eagle", "#ff9b4d", "◆"], shield: ["Shield", "#87baff", "⬡"],
    wing: ["Wingmen", "#b6ffea", "◀▶"], bomb: ["Bomb", "#ffae79", "B"], clear: ["Nova Charge", "#ffc86f", "X"]
  };
  const drops = ["double", "beam", "energy", "plasma", "shield", "electric", "homing", "fire",
    "bomb", "missile", "clear", "triple", "wing", "spread", "curve", "energy"];
  const weapons = {
    single: { offsets: [0], speed: 480, cooldown: .19, damage: 1 },
    double: { offsets: [-10, 10], speed: 530, cooldown: .19, damage: 1 },
    triple: { offsets: [-13, 0, 13], speed: 500, cooldown: .24, damage: 1 },
    curve: { offsets: [-13, 0, 13], speed: 425, cooldown: .22, damage: 1 },
    spread: { offsets: [-13, 0, 13], speed: 427, cooldown: .23, damage: 1 },
    missile: { offsets: [0], speed: 345, cooldown: .38, damage: 3 },
    beam: { offsets: [0], speed: 895, cooldown: .12, damage: 1 },
    plasma: { offsets: [0], speed: 395, cooldown: .36, damage: 2 },
    electric: { offsets: [0], speed: 645, cooldown: .26, damage: 2 },
    homing: { offsets: [0], speed: 365, cooldown: .41, damage: 3 },
    fire: { offsets: [-13, 0, 13], speed: 555, cooldown: .13, damage: 2 }
  };
  const fighters = [
    { size: 55, trail: "#ff7047", weapon: "double", grading: "contrast(1.18) saturate(.70)" },
    { size: 61, trail: "#f1943e", weapon: "curve", grading: "sepia(.26) saturate(1.35)" },
    { size: 60, trail: "#a69aff", weapon: "spread", grading: "sepia(.28) hue-rotate(156deg) saturate(1.31) brightness(1.10)" },
    { size: 63, trail: "#df5368", weapon: "missile", grading: "sepia(.22) hue-rotate(319deg) saturate(1.48)" }
  ];
  const bossDesigns = [
    { name: "Crescent Interceptor", color: "#78e5ff", weapon: "double", shots: [[-.20, -19], [.20, 19]] },
    { name: "Armored Dreadnought", color: "#fb6c62", weapon: "spread", shots: [[-.09, -31], [0, 0], [.09, 31]] },
    { name: "Siege Cruiser", color: "#ffb756", weapon: "missile", shots: [[-.30, -24], [-.10, -24], [.22, 25]] },
    { name: "Manta Carrier", color: "#cb8fff", weapon: "curve", shots: [[-.35, -37], [-.12, -13], [.12, 13], [.35, 37]] },
    { name: "Helios Sentinel", color: "#ffc767", weapon: "plasma", shots: [[-.26, -31], [0, 0], [.26, 31]] },
    { name: "Rift Sovereign", color: "#e5a1ff", weapon: "electric", shots: [[-.40, -48], [-.16, -22], [0, 0], [.16, 22], [.40, 48]] }
  ];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const flightScale = y => .59+.51*((y-FLIGHT_MIN_Y)/(FLIGHT_MAX_Y-FLIGHT_MIN_Y))**.83;
  const fighterScale = enemy => {
    const depth=enemy.approach??1;
    return enemy.boss ? .12+.88*depth : .10+.54*depth;
  };
  const near = (a, b, rx, ry = rx) => Math.abs(a.x - b.x) < rx && Math.abs(a.y - b.y) < ry;
  const lifeAwards = (previous, points) => Math.max(0, Math.floor(points / 1000) - Math.floor(previous / 1000));

  function createRun({ random = Math.random, effects = () => {}, score = () => {}, lose = () => {}, advance = () => {}, notify = () => {} } = {}) {
    const s = {};
    const player = { x: W/2, y: FLIGHT_MAX_Y, energy: 100 };
    s.player = player;
    function respawn() {
      Object.assign(player,{x:W/2,y:FLIGHT_MAX_Y,energy:100,guard:1.2,bank:0,pitch:0,vx:0,vy:0});
      s.hazards = [];
      s.shield = false;
    }
    function setup(level, intro = level === 1) {
      const carry = level > 1 && s.level ? { fire: s.fire, wing: s.wing, salvage: s.salvage,
        salvageWeapon: s.salvageWeapon, shield: s.shield } : null;
      const previous = {y:player.y,energy:player.energy};
      if (level === 1) Object.assign(s, { weapon: "single", weaponRank: 1, kills: 0, clearCharges: 0, bombStock: 1 });
      Object.assign(s, { level, time: 0, travel: 0, intro: intro ? 1.02 : 0, fire: 0, wing: 0, salvage: 0,
        warp: 0, bonus: 0, bonusItems: [], bonusRocks: [], bonusStun: 0, advancing: false, bossSpawned: false, bossDelay: 0, cooldown: 0, attack: 1.85, modules: [],
        meteor: 5.5, wave: 0, stageScore: 0, enemies: [], bullets: [], bombs: [], items: [], blasts: [], arcs: [] });
      respawn();
      if (carry) {
        Object.assign(s, carry);
        player.y = clamp(previous.y,FLIGHT_MIN_Y,FLIGHT_MAX_Y);
        player.energy = previous.energy;
      }
      spawnWave();
    }
    function spawnWave() {
      const world = worlds[s.level - 1];
      s.wave++;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < world.columns; col++) {
          const lane = col - (world.columns - 1) / 2;
          const gap = world.columns === 5 ? 72 : 59;
          const homeX = W / 2 + lane * gap + (s.wave === 2 ? (row - 1) * 10 : 0);
          const shape = [Math.abs(lane) * 10, Math.abs(lane) * -6, lane * 9,
            Math.sin(col * 2) * 11, Math.abs(lane) * 5, -lane * 8][s.level - 1];
          const homeY = 137 + row * 43 + shape;
          const order = [Math.abs(lane), col % 2 + Math.abs(lane) * .4, col, Math.abs(lane) * .8 + col % 2,
            world.columns - col - 1, Math.abs(lane) * .5 + (row + col) % 2][s.level - 1];
          const startX = W / 2 + lane * 3;
          const startY = HORIZON - 47 + row * 4;
          const delay = s.time + (s.wave === 2 ? .7 : 0) + .19 * order + row * .32;
          const hp=row===0 && (s.level>1 || s.wave===2) ? 2 : 1;
          s.enemies.push({ x: startX, y: startY, homeX, homeY, startX, startY, lane, delay,
            hp, maxHp:hp,
            variant: (col + row + s.level + s.wave - 1) % fighters.length,
            approach: 0, bank: 0, dive: -1, visible: false, ready: false });
        }
      }
    }
    function award(points) {
      s.stageScore += points;
      score(points);
    }
    function finishStage() {
      if (s.warp > 0 || s.bonus > 0 || s.advancing) return;
      s.enemies = [];
      s.hazards = [];
      s.items = [];
      s.modules = [];
      s.bullets = [];
      s.bombs = [];
      effects("clear");
      if (s.level === 2) {
        s.bonus = BONUS_DURATION;
        s.bonusStun = 0;
        const goods=["star","energy","star","plasma","star","star","energy","homing","star","star","clear","star","star"];
        s.bonusItems=goods.map((kind,i)=>({kind,x:60+(i*2)%5*80,y:355-i*78,hit:false}));
        s.bonusRocks=[95,290,170,345,75,236,359].map((target,index)=>({
          kind:"meteor", target, begins:index*.73, x:W/2, y:HORIZON-44, scale:.15, spin:index%2?1:-1, turn:[0,1.6,-1,0,2,-.75,.38][index], warning:0, hit:false
        }));
        notify("Meteor Run: Dodge the rocks and collect supplies.");
      } else beginWarp();
    }
    function shift(direction) {
      if (s.intro > 0 || s.warp > 0 || s.advancing) return;
      player.y=clamp(player.y+direction*8,FLIGHT_MIN_Y,FLIGHT_MAX_Y);
    }
    function add(kind, x, y) {
      s.bullets.push({ x, y, kind, dx: 0, bend: 0, damage: 1, color: items[kind][1], speed: 480 });
      return s.bullets.at(-1);
    }
    function fire() {
      if (s.intro > 0 || s.warp > 0 || s.bonus > 0 || s.advancing || s.cooldown > 0) return;
      const { x, y } = player;
      const size=flightScale(y);
      const kind = s.fire > 0 ? "fire" : s.salvage > 0 ? s.salvageWeapon : s.weapon;
      const weapon = weapons[kind];
      const rank = s.salvage > 0 || s.fire > 0 ? 1 : s.weaponRank;
      for (const offset of weapon.offsets) {
        const shot = add(kind,x+offset*size,y-18*size);
        shot.rank = rank;
        shot.damage = weapon.damage + rank - 1;
        shot.speed = weapon.speed;
        if (kind === "curve") shot.bend = offset * 46;
        if (kind === "spread") shot.dx = offset * 15;
        if (kind === "fire") shot.dx = offset * 7;
      }
      if (s.wing > 0) {
        for (const side of [-1, 1]) {
          const shot = add("energy",x+35*size*side,y-7*size);
          shot.dx = 24 * side;
        }
      }
      s.cooldown = weapon.cooldown;
      effects(kind);
    }
    function collect(kind) {
      if (kind === "fire") {
        s.fire = FORM_DURATION;
      } else if (kind === "energy") {
        player.energy = Math.min(100, player.energy + 25);
      } else if (kind === "wing") {
        s.wing = WING_DURATION;
      } else if (kind === "shield") {
        s.shield = true;
      } else if (kind === "bomb") {
        s.bombStock = Math.min(5, s.bombStock + 1);
      } else if (kind === "clear") {
        s.clearCharges = Math.min(3, s.clearCharges + 1);
      } else {
        const previousRank = s.weaponRank;
        s.weaponRank = kind === s.weapon ? Math.min(3, previousRank + 1) : 1;
        s.weapon = kind;
        effects("pickup");
        const detail = s.weaponRank > previousRank ? "Upgraded: " : "Acquired: ";
        notify(detail + items[kind][0] + " Mk " + s.weaponRank);
        return;
      }
      effects(kind === "fire" ? "transform" : "pickup");
      notify("Acquired: " + items[kind][0]);
    }
    function blast(x,y,large=false,color="#ffc066",style="metal",delay=0) {
      const pieces = Array.from({ length: large ? 18 : 8 }, () => {
        const angle = random() * Math.PI * 2, speed = 35 + random() * (large ? 165 : 90);
        return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 1 + random() * (large ? 5 : 3), roll: angle, spin: (random()-.5)*17 };
      });
      s.blasts.push({x,y,elapsed:-delay,life:style==="boss"?1.35:large ? .92 : .55,large,color,style,pieces});
    }
    function beginWarp() {
      s.warp = WARP_DURATION;
      effects("warp");
      notify("Hyperspace Jump");
    }
    function destroy(enemy, source) {
      enemy.hp = 0;
      if (enemy.boss) {
        blast(enemy.x-27,enemy.y-12,false,"#ff9a6a","metal");
        blast(enemy.x+30,enemy.y+6,false,"#ffda83","metal",.12);
        blast(enemy.x,enemy.y,true,"#ffd9a0","boss",.23);
        blast(enemy.x-14,enemy.y+14,false,"#ffa0a2","metal",.34);
        effects("bossExplosion",enemy.x);
        award(450 + s.level * 50);
        finishStage();
        return;
      }
      blast(enemy.x,enemy.y,false,items[source]?.[1]??"#ffc066",source??"metal");
      award(enemy.dive >= 0 ? 90 : 65);
      effects("explosion",enemy.x);
      s.kills++;
      if (s.kills % 3 === 0) s.modules.push({x:enemy.x,y:enemy.y,weapon:fighters[enemy.variant].weapon,life:7});
      if (s.kills % 2 === 0) {
        const kind = drops[(s.kills / 2 - 1) % drops.length];
        s.items.push({ x: enemy.x, y: enemy.y, kind, time: 0 });
      }
    }
    function recoverModule() {
      if (s.intro>0 || s.warp>0 || s.bonus>0 || s.advancing) return false;
      const nearest=s.modules.filter(module=>near(module,player,58,53))
        .sort((a,b)=>Math.hypot(player.x-a.x,player.y-a.y)-Math.hypot(player.x-b.x,player.y-b.y))[0];
      if(!nearest){notify("Move near a drifting weapon module to recover it.");return false;}
      s.modules.splice(s.modules.indexOf(nearest),1);
      s.salvageWeapon=nearest.weapon;
      s.salvage=SALVAGE_DURATION;
      award(110);
      effects("salvage");
      notify("Recovered "+items[nearest.weapon][0]+" module");
      return true;
    }
    function clearField() {
      if (!s.clearCharges || s.intro > 0 || s.warp > 0 || s.bonus > 0 || s.advancing) return false;
      s.clearCharges--;
      for (const hazard of s.hazards) if (hazard.kind === "meteor") blast(hazard.x, hazard.y, false, "#f6b37e");
      s.hazards.length = 0;
      let defeated = 0;
      for (const enemy of s.enemies) {
        if (!enemy.ready || enemy.hp <= 0) continue;
        if (enemy.boss) destroy(enemy);
        else {
          enemy.hp = 0;
          defeated++;
          if (enemy.ready) blast(enemy.x, enemy.y);
        }
      }
      if (defeated) award(defeated * 35);
      blast(W/2,H/2,true,"#ffdb8c","nova");
      effects("nova");
      if (!(s.warp > 0 || s.bonus > 0)) notify("Nova: Threats cleared");
      return true;
    }
    function launchBomb() {
      if (!s.bombStock || s.intro > 0 || s.warp > 0 || s.bonus > 0 || s.advancing) return false;
      s.bombStock--;
      s.bombs.push({x:player.x,y:player.y-27*flightScale(player.y), endY: Math.max(95, player.y - 215) });
      effects("missile");
      return true;
    }
    function updateBombs(dt) {
      for (const bomb of s.bombs) {
        bomb.y -= 390 * dt;
        const target = s.enemies.some(enemy => enemy.ready && enemy.hp > 0 && near(enemy, bomb, 21, 18));
        if (!target && bomb.y > bomb.endY) continue;
        bomb.spent = true;
        blast(bomb.x,bomb.y,true,"#ffb16e","bomb");
        effects("bomb",bomb.x);
        for (const hazard of s.hazards)
          if (Math.hypot(hazard.x - bomb.x, hazard.y - bomb.y) <= 105) hazard.hit = true;
        for (const enemy of s.enemies) {
          if (!enemy.ready || enemy.hp <= 0 || Math.hypot(enemy.x - bomb.x, enemy.y - bomb.y) > 105) continue;
          if ((enemy.hp -= enemy.boss ? 9 : 3) <= 0) destroy(enemy,"bomb");
        }
      }
      s.bombs = s.bombs.filter(bomb => !bomb.spent);
    }
    function hit(impactX = player.x, impactY = player.y - 16, damage = 25) {
      if (s.fire > 0 || player.guard > 0 || s.warp > 0 || s.bonus > 0) return;
      if (s.shield) {
        s.shield = false;
        player.guard = .42;
        blast(impactX, impactY, false, "#83eaff");
        effects("shield");
        notify("Shield absorbed the hit.");
        return;
      }
      player.energy = Math.max(0, player.energy - damage);
      player.guard = .65;
      if (player.energy === 0) lose();
      else effects("shield");
    }
    function boss() {
      s.bossSpawned = true;
      const hp = 17 + s.level * 7;
      s.enemies.push({ x: W / 2, y: HORIZON - 47, visible: true, ready: false, approach: 0, entered: s.time, dive: -1, hp, maxHp: hp, boss: true });
      s.attack = 2.7;
      notify("Incoming: " + bossDesigns[s.level - 1].name);
    }
    function aim(enemy, weapon, color, fan = 0, offset = 0) {
      const speed = ({ missile:135, homing:145, plasma:127, beam:254, electric:175 })[weapon] ?? (137+s.level*13);
      const x = enemy.x + offset;
      const angle = Math.atan2(player.y - enemy.y, player.x - x) + fan;
      s.hazards.push({ x, y: enemy.y, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle),
        kind: "orb", color, weapon, damage: ["missile","homing","plasma"].includes(weapon) ? 36 : weapon === "double" ? 18 : 25,
        bend: weapon === "curve" ? 110 * Math.sign(fan || player.x - x || 1) : 0 });
    }
    function meteor() {
      const side = random() < .5 ? -1 : 1;
      const x = side < 0 ? 8 : W - 8, y = 170 + random() * 60;
      s.hazards.push({ x, y, vx: -side * (130 + s.level * 13), vy: 100 + random() * 42,
        kind: "meteor", warning: .8, age: 0, scale: .27, spin: side, turn: random()<.34?0:side*(.6+random()*1.35) });
    }
    function place(enemy, dt) {
      const world = worlds[s.level - 1];
      if (enemy.boss) {
        const progress = clamp((s.time - enemy.entered) / 2.4, 0, 1);
        enemy.approach = progress / (4 - 3 * progress);
        const wave = Math.sin(s.time * (.8 + s.level * .12));
        enemy.x = W / 2 + wave * (73 + 8 * s.level) * enemy.approach ** 2;
        enemy.y = HORIZON - 47 + (53 + Math.sin(s.time * 1.1) * 14) * enemy.approach;
        enemy.ready = progress >= .97;
        return;
      }
      const travel = s.time - enemy.delay;
      if (travel < 0) return;
      const progress = Math.min(1, travel / world.entry);
      const projection = progress / (5 - 4 * progress);
      const wave = Math.sin(s.time * 1.12) * world.sweep;
      const formationX = clamp(enemy.homeX + wave, 23, W - 23);
      const formationY = enemy.homeY + Math.cos(s.time * 2 + enemy.homeX) * 7;
      enemy.visible = true;
      enemy.ready = projection >= .42;
      enemy.approach = projection;
      if (progress < 1) {
        const turn = Math.sin(projection * Math.PI);
        const arc = world.sweep * turn * Math.sin(progress * Math.PI * (s.level % 2 + 1));
        enemy.bank = (enemy.homeX - enemy.startX) / W * turn * .48;
        enemy.x = enemy.startX + (formationX - enemy.startX) * projection + arc * Math.sign(enemy.lane);
        enemy.y = enemy.startY + (formationY - enemy.startY) * projection;
        return;
      }
      if (enemy.dive < 0) {
        enemy.x = formationX;
        enemy.y = formationY;
        enemy.bank = Math.cos(s.time * 1.12) * .14;
        return;
      }
      enemy.dive+=dt;
      const duration=2.12;
      if(enemy.dive>=duration){
        enemy.dive=-1;
        enemy.visible=enemy.ready=false;
        enemy.approach=0;
        enemy.delay=s.time+.22;
        return;
      }
      const pass=enemy.dive/duration;
      const reach=pass/(2.7-1.7*pass);
      enemy.approach=1+.72*reach;
      const passSide=enemy.aimX<enemy.homeX?-1:1;
      const targetX=clamp(enemy.aimX+passSide*42,24,W-24);
      enemy.x=clamp(formationX+(targetX-formationX)*reach+passSide*17*Math.sin(pass*Math.PI),18,W-18);
      enemy.y=formationY+(H+66-formationY)*reach;
      enemy.bank=passSide*(.06+.27*reach);
      if (!enemy.firedOnPass && pass >= .49) {
        const design=fighters[enemy.variant];
        const lateWeapons=s.level===5?["beam","double","plasma","missile"]:s.level===6?
          ["beam","electric","spread","homing"]:null;
        const weapon=lateWeapons?.[enemy.variant] ?? design.weapon;
        const color=lateWeapons?items[weapon][1]:design.trail;
        if (weapon==="spread") for (const angle of [-.25,0,.25]) aim(enemy,weapon,color,angle);
        else aim(enemy,weapon,color);
        enemy.firedOnPass = true;
      }
    }
    function updateBonus(dt) {
      s.bonus=Math.max(0,s.bonus-dt);
      s.bonusStun=Math.max(0,s.bonusStun-dt);
      const elapsed=BONUS_DURATION-s.bonus;
      for (const rock of s.bonusRocks) {
        if (rock.hit || elapsed<rock.begins) continue;
        const travel=clamp((elapsed-rock.begins)/2.9,0,1);
        const depth=travel/(4-3*travel);
        rock.age=elapsed-rock.begins;
        rock.x=W/2+(rock.target-W/2)*depth;
        rock.y=HORIZON-44+(H+96-HORIZON)*depth;
        rock.vx=(rock.target-W/2)*(.12+depth);
        rock.vy=140*(.25+depth);
        rock.scale=.13+1.42*depth;
        if (travel>=1) rock.hit=true;
        else if (!s.bonusStun && near(rock,player,13+rock.scale*13,11+rock.scale*13)) {
          rock.hit=true;
          s.bonusStun=.85;
          blast(rock.x,rock.y,true,"#f6b37e","bomb");
          effects("meteor");
          notify("Meteor hit · pickup sensors recovering");
        }
      }
      for (const item of s.bonusItems) {
        item.y+=146*dt;
        if (item.hit || s.bonusStun>0 || !near(item,player,26,19)) continue;
        item.hit=true;
        if (item.kind==="star") { score(120); effects("pickup"); }
        else collect(item.kind);
      }
      if (s.bonus===0) beginWarp();
    }
    function guideMissile(shot,dt) {
      let lock=null, nearest=Infinity;
      for (const enemy of s.enemies) {
        if (!enemy.ready || enemy.hp<=0 || enemy.y>=shot.y+7) continue;
        const distance=Math.hypot(enemy.x-shot.x,enemy.y-shot.y);
        if (distance<nearest) { nearest=distance; lock=enemy; }
      }
      const remaining=lock?Math.max(.065,(shot.y-lock.y)/shot.speed):1;
      const steering=lock?clamp((lock.x-shot.x)/remaining,-340,340):0;
      shot.dx+=(steering-shot.dx)*Math.min(1,dt*13);
    }
    function impact(shot,target) {
      const color=items[shot.kind]?.[1];
      if (shot.kind==="missile" || shot.kind==="homing") {
        blast(target.x,target.y,false,color,"bomb");
        effects("meteor");
      } else if (shot.kind==="plasma") {
        blast(target.x,target.y,false,color,"plasma");
        for (const enemy of s.enemies)
          if (enemy!==target && enemy.ready && enemy.hp>0 && Math.hypot(enemy.x-target.x,enemy.y-target.y)<58
              && (enemy.hp -= shot.rank > 1 ? 2 : 1)<=0) destroy(enemy,"plasma");
      } else if (shot.kind==="electric") {
        let closest=null, nearest=100+shot.rank*15;
        for (const enemy of s.enemies) {
          if (enemy===target || !enemy.ready || enemy.hp<=0) continue;
          const distance=Math.hypot(enemy.x-target.x,enemy.y-target.y);
          if (distance<nearest) { nearest=distance; closest=enemy; }
        }
        if (closest) {
          s.arcs.push({x:target.x,y:target.y,toX:closest.x,toY:closest.y,life:.19});
          if ((closest.hp-=shot.rank>2?2:1)<=0) destroy(closest,"electric");
        }
      }
      if ((target.hp-=shot.damage)<=0 && !s.advancing && !(s.warp || s.bonus)) destroy(target,shot.kind);
    }
    function update(dt,direction=0,shooting=false,vertical=0) {
      if (s.intro > 0) { s.intro = Math.max(0, s.intro - dt); return; }
      if (!s.advancing) s.travel += dt * (s.warp > 0 ? 2.8 : 1);
      for (const b of s.blasts) b.elapsed += dt;
      s.blasts = s.blasts.filter(b => b.elapsed < b.life);
      s.arcs = s.arcs.filter(arc => (arc.life -= dt)>0);
      if (s.warp > 0) {
        s.warp = Math.max(0, s.warp - dt);
        if (s.warp === 0) { s.advancing = true; advance(); }
        return;
      }
      if (s.advancing) return;
      const buffer=s.wing>0?54:23;
      const speed=325/Math.max(1,Math.hypot(direction,vertical));
      function accelerate(current,target) {
        const response=target===0 || Math.sign(current)!==Math.sign(target) ? 22 : 15;
        const next=current+(target-current)*(1-Math.exp(-dt*response));
        return Math.abs(next)<.9?0:next;
      }
      player.vx=accelerate(player.vx,direction*speed);
      player.vy=accelerate(player.vy,vertical*speed);
      player.x=clamp(player.x+player.vx*dt,buffer,W-buffer);
      player.y=clamp(player.y+player.vy*dt,FLIGHT_MIN_Y,FLIGHT_MAX_Y);
      if(player.x===buffer || player.x===W-buffer)player.vx=0;
      if(player.y===FLIGHT_MIN_Y || player.y===FLIGHT_MAX_Y)player.vy=0;
      player.bank+=(player.vx*.00082-player.bank)*Math.min(1,dt*12);
      player.pitch+=(-player.vy*.00064-player.pitch)*Math.min(1,dt*11);
      if (s.bonus>0) { updateBonus(dt); return; }
      s.time+=dt;
      s.fire=Math.max(0,s.fire-dt);
      s.wing = Math.max(0, s.wing - dt);
      s.salvage = Math.max(0, s.salvage - dt);
      player.guard = Math.max(0, player.guard - dt);
      s.cooldown -= dt;
      if (shooting) fire();
      for (const enemy of s.enemies) place(enemy, dt);
      updateBombs(dt);
      if (s.warp > 0 || s.bonus > 0) return;
      s.attack -= dt;
      if (s.attack <= 0) {
        s.attack = Math.max(.6, 1.7 - s.level * .19);
        const active = s.enemies.filter(e => e.ready && (e.boss || e.dive < 0 && e.approach >= 1));
        const attacker = active[Math.floor(random() * active.length)];
        if (attacker?.boss) {
          const design = bossDesigns[s.level - 1];
          for (const [fan, offset] of design.shots) aim(attacker, design.weapon, design.color, fan, offset);
        } else if (attacker) {
          attacker.dive=0;attacker.aimX=clamp(player.x+player.vx*.20,23,W-23);
          attacker.firedOnPass = false;
        }
      }
      s.meteor -= dt;
      if (s.meteor <= 0) { meteor(); s.meteor = Math.max(3.7, 7.2 - s.level * .55); }
      for (const b of s.bullets) {
        if (b.kind==="homing") guideMissile(b,dt);
        b.dx += b.bend * dt;
        b.x += b.dx * dt;
        b.y -= b.speed * dt;
        const target = s.enemies.find(e => {
          if (!e.ready || e.hp <= 0) return false;
          if (e.boss) return near(e,b,48*fighterScale(e),27*fighterScale(e));
          const scale = fighterScale(e);
          return near(e, b, 5 + 13 * scale, 4 + 11 * scale);
        });
        if (target) {
          b.y = -100;
          impact(b,target);
        } else {
          const rock = s.hazards.find(h => h.kind === "meteor" && h.warning === 0 && !h.hit && near(h, b, 16 * h.scale));
          if (rock) { rock.hit = true; b.y = -100; blast(rock.x, rock.y, false, "#f6b37e"); effects("meteor"); award(25); }
        }
      }
      s.bullets = s.bullets.filter(b => b.y > -24 && b.x > -28 && b.x < W + 28);
      if (s.warp > 0 || s.bonus > 0) { s.enemies = []; return; }
      for (const h of s.hazards) {
        if (h.hit) continue;
        if (h.warning > 0) { h.warning = Math.max(0, h.warning - dt); continue; }
        h.age = (h.age ?? 0) + dt;
        const rock = h.kind === "meteor";
        const depth = rock ? Math.min(1, h.age / 1.8) : 1;
        const speed = rock ? .42 + 1.00 * depth ** 2 : 1;
        if (rock) h.scale = .27 + .9 * depth;
        h.vx += (h.bend || 0) * dt;
        if (h.weapon==="homing" && h.age<1.65 && h.y<player.y-12)
          h.vx+=(clamp((player.x-h.x)*2.2,-135,135)-h.vx)*Math.min(1,dt*2.6);
        const weave=h.weapon==="electric"?Math.cos(h.age*16)*53:0;
        h.x += (h.vx+weave) * speed * dt; h.y += h.vy * speed * dt;
        const radius = rock ? 16*h.scale : h.weapon==="plasma" ? 13 : 4;
        if (near(h,player,12*flightScale(player.y)+radius,11*flightScale(player.y)+radius)) {
          h.hit = true;
          if (h.weapon==="plasma") { blast(h.x,h.y,false,h.color,"plasma"); effects("plasma"); }
          else if (rock || ["missile","homing"].includes(h.weapon)) { blast(h.x,h.y,false,"#f6b37e"); effects("meteor"); }
          hit(h.x, h.y, h.damage);
        }
      }
      s.hazards = s.hazards.filter(h => !h.hit && h.x > -45 && h.x < W + 45 && h.y > -40 && h.y < H + 35);
      for (const enemy of s.enemies) {
        const scale = fighterScale(enemy);
        if (enemy.ready && !enemy.boss && enemy.hp > 0 && near(enemy, player, 13 + 12 * scale, 10 + 10 * scale)) {
          if (s.fire > 0) destroy(enemy);
          else if (player.guard === 0) {
            enemy.ready=enemy.visible=false;enemy.dive=-1;enemy.delay=s.time+.26;hit(enemy.x,enemy.y);
          }
        }
      }
      s.enemies = s.enemies.filter(e => e.hp > 0);
        for (const drop of s.items) {
        drop.time += dt; drop.y += 91 * dt;
        if (near(drop, player, 27, 24)) { drop.y = H + 100; collect(drop.kind); }
      }
      s.items = s.items.filter(drop => drop.y < H + 22);
      for(const module of s.modules){module.life-=dt;module.y+=72*dt;}
      s.modules=s.modules.filter(module=>module.life>0 && module.y<H+20);
      if (s.stageScore >= worlds[s.level - 1].score) {
        finishStage();
      } else if (s.enemies.length === 0 && !s.bossSpawned) {
        if (s.wave === 1) spawnWave();
        else {
          s.bossDelay += dt;
          if (s.bossDelay > .9) boss();
        }
      }
    }
    return { state: s, setup, respawn, update, shift, fire, collect, recoverModule, clearField, launchBomb, hit };
  }

  if (typeof module === "object" && module.exports) { module.exports = { createRun, lifeAwards, FLIGHT_MIN_Y, FLIGHT_MAX_Y, flightScale, BONUS_DURATION, WARP_DURATION, worlds }; return; }
  const scene = Arcade.create("SY Galaxy Eagle", "Fly through six sectors. Reach each score target or defeat the sector boss. Press C near drifting modules, B for bombs, or X after collecting a Nova Charge.");
  const { ctx, keys, tone } = scene;
  const el = id => document.getElementById(id);
  const sound = el("sound");
  const music = window.GalaxyEagleMusic;
  const effects = window.GalaxyEagleEffects;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const airframe = new Image(); airframe.src = "galaxy-eagle-ships.png";
  const orbit = new Image(); orbit.src = "galaxy-eagle-orbit.jpg";
  const atlas = new Image(); atlas.src = "galaxy-eagle-worlds.png";
  const hostileArt = new Image(); hostileArt.src = "galaxy-eagle-fighters.png";
  const capitalArt = new Image(); capitalArt.src = "galaxy-eagle-bosses.png";
  function cue(name,x) {
    if (effects) effects.play(name,Number.isFinite(x)?(x-W/2)/(W/2):0);
    else if (["explosion","meteor","bomb","nova","bossExplosion"].includes(name)) tone(130, .20, "triangle", 48);
    else tone(630, .075, "triangle", 380);
  }
  const run = createRun({ effects: cue, score: scene.score, lose: scene.lose, advance: scene.advance,
    notify: message => { el("status").textContent = message; } });
  const s = run.state;
  let musicPlaying = false, effectsEnabled, awardUntil = 0;
  function syncSound() {
    const enabled = sound.getAttribute("aria-pressed") === "true" && !document.hidden;
    if (effectsEnabled !== enabled) { effectsEnabled = enabled; effects?.setEnabled(enabled); }
    const play = enabled && !document.hidden && scene.mode === "playing" && s.intro === 0 && s.warp === 0 && !s.advancing;
    if (musicPlaying !== play) { musicPlaying = play; music?.setPlaying(play); }
  }
  sound.addEventListener("click", syncSound);
  document.addEventListener("visibilitychange", syncSound);
  window.addEventListener("pagehide", () => music?.setPlaying(false));
  const fullscreen = el("fullscreen");
  fullscreen.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
      else throw Error();
    } catch { el("status").textContent = "Use your browser’s fullscreen menu or press F11."; }
  });
  document.addEventListener("fullscreenchange", () => {
    const active = Boolean(document.fullscreenElement);
    fullscreen.setAttribute("aria-pressed", String(active));
    fullscreen.textContent = active ? "Exit Fullscreen" : "Fullscreen";
  });
  function setup(level) {
    run.setup(level);
    music?.setStage(level);
    el("status").textContent = "";
    if (level === 1) { awardUntil = 0; el("life-award").textContent = ""; }
  }
  function updateHud() {
    const { player } = s;
    const weapon = s.fire > 0 ? "Fire Eagle " + Math.ceil(s.fire) + "s" :
      s.salvage > 0 ? items[s.salvageWeapon][0] + " · Recovered " + Math.ceil(s.salvage) + "s" :
        items[s.weapon][0] + (s.weaponRank > 1 ? " Mk " + s.weaponRank : "");
    const extras = [s.wing > 0 ? "Wingmen " + Math.ceil(s.wing) + "s" : "", s.shield ? "Shield" : ""].filter(Boolean);
    const labels = { "energy-value": player.energy, weapon: [weapon, ...extras].join(" · ") };
    for (const [id, value] of Object.entries(labels)) if (el(id).textContent !== String(value)) el(id).textContent = value;
    if (el("energy").value !== player.energy) el("energy").value = player.energy;
    const supplies = { "bomb-stock": "B Bomb " + s.bombStock, "clear-stock": "X Nova " + s.clearCharges,
      "stage-progress": s.stageScore + " / " + worlds[s.level-1].score };
    for (const [id, value] of Object.entries(supplies)) if (el(id).textContent !== value) el(id).textContent = value;
    if (awardUntil && performance.now() >= awardUntil) {
      awardUntil = 0;
      el("life-award").textContent = "";
    }
    el("game-brand").hidden = scene.mode !== "intro";
    syncSound();
  }
  function sprite(image, tile, x, y, width, height) {
    if (!image.naturalWidth) return false;
    const sw = image.naturalWidth / 2, sh = image.naturalHeight / 2;
    ctx.drawImage(image, (tile % 2) * sw, Math.floor(tile / 2) * sh, sw, sh, x - width / 2, y - height / 2, width, height);
    return true;
  }
  function hull(points, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(points[0],points[1]);
    for (let i=2; i<points.length; i+=2) ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=.9; ctx.stroke(); }
  }
  function drawHostile(enemy, size, color, model) {
    const scale=fighterScale(enemy), armor=enemy.boss ? 4+model*.9 : model*1.1;
    ctx.save();
    ctx.translate(enemy.x,enemy.y);
    ctx.rotate(reduced.matches ? 0 : (enemy.bank || 0));
    ctx.scale(size*scale/64,size*scale/64);
    ctx.globalAlpha=.42+.58*Math.min(1,scale);
    const plume=ctx.createLinearGradient(0,-43,0,-11);
    plume.addColorStop(0,color+"00");plume.addColorStop(.72,color+"6a");plume.addColorStop(1,"#fff5d5ad");
    ctx.fillStyle=plume;
    ctx.beginPath();ctx.moveTo(-7,-11);ctx.quadraticCurveTo(-9,-33,0,-43);
    ctx.quadraticCurveTo(9,-33,7,-11);ctx.fill();
    const art=enemy.boss?capitalArt:hostileArt;
    const tile=enemy.boss?[0,1,2,3,2,3][model]:model;
    if(art.naturalWidth>0){
      if(enemy.boss && model===4)ctx.filter="sepia(.24) saturate(1.28)";
      else if(enemy.boss && model===5)ctx.filter="hue-rotate(44deg) saturate(1.23)";
      const frontal=enemy.boss ? .82 : Math.max(.62,.75-.11*(enemy.approach??1));
      sprite(art,tile,0,0,62,64*frontal);
      ctx.restore();
      return;
    }
    const metal=ctx.createLinearGradient(0,-17,0,19);
    metal.addColorStop(0,"#70849a"); metal.addColorStop(.30,"#35465e");
    metal.addColorStop(.58,"#1b2537"); metal.addColorStop(1,"#070c17");
    hull([-31,-5,-22,-13-armor,-12,-11,0,-18-armor,12,-11,22,-13-armor,31,-5,28,10,12,12,0,17,-12,12,-28,10],metal,color);
    for (const side of [-1,1]) {
      ctx.save();
      ctx.scale(side,1);
      hull([11,-6,25,-10-armor,29,-5,25,8,13,9],"#101925","#677c92");
      ctx.fillStyle=color;
      ctx.fillRect(17,0,8,2);
      ctx.fillStyle="#b5c1d4";
      ctx.fillRect(21,-4,5,1.5);
      ctx.restore();
    }
    hull([-10,-3,-5,-12-armor,5,-12-armor,10,-3,6,3,-6,3],"#07111e","#89a0b1");
    hull([-6,-4,-4,-9-armor,4,-9-armor,6,-4,0,0],color);
    ctx.fillStyle="#f5eff5"; ctx.fillRect(-2.5,7,5,2);
    ctx.restore();
  }
  function drawWorld(travel,view,reduceMotion) {
    const world = worlds[s.level - 1];
    const fill = ctx.createLinearGradient(0, 0, 0, H);
    fill.addColorStop(0, "#060a1b"); fill.addColorStop(.49, world.sky); fill.addColorStop(1, "#0a111f");
    ctx.fillStyle = fill; ctx.fillRect(0, 0, W, H);
    const motion = reduceMotion ? .35 : 1;
    const driftX = Math.sin(travel * .64) * 35 * motion;
    const driftY = Math.sin(travel * .87) * 48 * motion;
    const zoom = (1 - Math.cos(travel * .51)) * .035 * motion;
    if(orbit.naturalWidth && (s.level===1 || s.level===5)){
      const w=W*(1.26+zoom),h=H*(1.26+zoom);
      ctx.save();
      if(s.level===5)ctx.filter="sepia(.20) saturate(1.32) hue-rotate(346deg)";
      ctx.drawImage(orbit,(W-w)*.5+view.x*.38+driftX,(H-h)*.5+view.y*.38+driftY,w,h);
      ctx.restore();
      ctx.fillStyle="#060b171c";ctx.fillRect(0,0,W,H);
    } else if (atlas.naturalWidth) {
      const extra=s.level>4;
      ctx.save();
      ctx.globalAlpha=.86;
      if(s.level===5)ctx.filter="sepia(.24) saturate(1.35)";
      if(s.level===6)ctx.filter="hue-rotate(42deg) contrast(1.06)";
      const tile=[0,1,2,3,1,3][s.level-1];
      sprite(atlas,tile,W/2+(extra?-12:0)+view.x*.23+driftX*.8,H/2+(extra?13:0)+view.y*.23+driftY*.8,
        W*(1.27+zoom),H*(1.27+zoom));
      ctx.restore();
      ctx.fillStyle="#0a122639";ctx.fillRect(0,0,W,H);
    } else {
      const x = [242,210,178,146,71,352][s.level-1]+driftX, y = [170,143,170,143,212,208][s.level-1]+driftY,
        size = [88,61,103,128,149,126][s.level-1];
      const atmosphere = ctx.createRadialGradient(x, y, size * .25, x, y, size * 1.28);
      atmosphere.addColorStop(0, world.light); atmosphere.addColorStop(.7, world.sky); atmosphere.addColorStop(1, "#05061900");
      ctx.fillStyle = atmosphere; ctx.fillRect(x - size * 1.3, y - size * 1.3, size * 2.6, size * 2.6);
      if (s.level===5) {
        for (let i=0;i<5;i++) {
          ctx.strokeStyle=["#ffc77246","#ff9e5438","#ff70433a","#ffcd742f","#ffe5a431"][i];
          ctx.lineWidth=1.5+i*.7; ctx.beginPath();
          ctx.ellipse(x+size*.13,y,size*(1.02+i*.08),size*(.80+i*.065),-.56,-1.20,1.35);
          ctx.stroke();
        }
      } else if (s.level===6) {
        ctx.save(); ctx.translate(W*.51+driftX,H*.35+driftY); ctx.rotate(-.51);
        const rift=ctx.createRadialGradient(0,0,3,0,0,145);
        rift.addColorStop(0,"#e4b5ff83"); rift.addColorStop(.28,"#904dff50"); rift.addColorStop(1,"transparent");
        ctx.scale(1.15,.24); ctx.fillStyle=rift; ctx.fillRect(-145,-145,290,290); ctx.restore();
      }
      ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2);
      const surface = ctx.createRadialGradient(x - size * .44, y - size * .62, 0, x, y, size * 1.18);
      surface.addColorStop(0, world.light); surface.addColorStop(.55, world.ground); surface.addColorStop(1, "#090f1c");
      ctx.fillStyle = surface; ctx.fill();
      if (world.ring) {
        ctx.strokeStyle = world.light + "70"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(x, y, size * 1.58, size * .23, -.26, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (window.GalaxyEaglePerspective) window.GalaxyEaglePerspective.draw(ctx, W, H, reduceMotion ? 0 : travel, s.warp > 0 && !reduceMotion,s.level,view);
    else {
      ctx.fillStyle = "#c9eefb6b";
      for (let index = 0; index < 73; index++) ctx.fillRect((index * 187 + 7) % W, (index * 139 + 9) % H, index % 7 ? 1 : 2, 2);
    }
  }
  function drawPlayer(x,y,size,color,bank,pitch,now) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(reduced.matches ? 0 : bank);
    const scale=size/70;
    ctx.scale(scale,scale*(.70-pitch*.68));
    ctx.transform(1,0,reduced.matches ? 0 : bank*.48,1,0,0);
    if(airframe.naturalWidth>0){
      const burn=1+Math.max(0,pitch)*1.7+(reduced.matches?0:.08*Math.sin(now*41));
      ctx.save();
      ctx.globalCompositeOperation="lighter";
      const wake=ctx.createLinearGradient(0,20,0,20+31*burn);
      wake.addColorStop(0,"#e4faffb0");wake.addColorStop(.29,color+"6a");wake.addColorStop(1,color+"00");
      ctx.fillStyle=wake;
      for(const side of [-1,1]){
        const nozzle=side*5.2;
        ctx.beginPath();ctx.moveTo(nozzle-2.5,20);ctx.quadraticCurveTo(nozzle-2,31,nozzle-bank*24,20+31*burn);
        ctx.quadraticCurveTo(nozzle+2,31,nozzle+2.5,20);ctx.fill();
      }
      ctx.restore();
      const width=airframe.naturalWidth/2,height=airframe.naturalHeight/2;
      if(color==="#ffb257")ctx.filter="sepia(.54) saturate(1.8) hue-rotate(351deg)";
      else if(color==="#b49dff")ctx.filter="hue-rotate(53deg)";
      else if(color==="#a8ffd7")ctx.filter="hue-rotate(325deg)";
      const strips=10;
      for(let band=0;band<strips;band++){
        const from=band/strips,to=(band+1)/strips;
        const spread=.76+(.25+pitch*.20)*((from+to)/2);
        const length=Math.min(height*(to-from)+1,height*(1-from));
        ctx.drawImage(airframe,0,height*from,width,length,-38*spread,-38+76*from,76*spread,76*length/height+.05);
      }
      ctx.restore();
      return;
    }
    const power=reduced.matches ? 0 : 3*Math.sin(now*27);
    const plume=ctx.createLinearGradient(0,17,0,56);
    plume.addColorStop(0,"#f4fdff"); plume.addColorStop(.3,color); plume.addColorStop(1,"transparent");
    for (const side of [-1,1]) {
      ctx.save();
      ctx.scale(side,1);
      hull([8,17,16,17,15,31,12,48+power,9,32],plume);
      hull([7,-9,14,-13,19,-4,19,19,15,24,8,23],"#1f344a","#778a9e");
      hull([12,14,17,14,16,22,10,22],"#132439",color);
      ctx.restore();
    }
    const metal=ctx.createLinearGradient(-14,0,14,0);
    metal.addColorStop(0,"#26384c"); metal.addColorStop(.47,"#b0c3d0");
    metal.addColorStop(.7,"#536b82"); metal.addColorStop(1,"#253649");
    hull([0,-34,7,-25,12,-6,12,16,8,25,-8,25,-12,16,-12,-6,-7,-25],metal,"#a9c0d2");
    hull([0,-24,6,-10,6,0,0,6,-6,0,-6,-10],"#142b45","#6089a6");
    hull([0,-20,3,-10,0,-5,-3,-10],color);
    hull([-7,15,7,15,5,23,-5,23],"#1b3048",color);
    ctx.restore();
  }
  function line(text, x, y, color = "#edf6ff", size = 12, align = "center") {
    ctx.font = "700 " + size + "px system-ui, sans-serif";
    ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function drawFlightBoundary() {
    const guides=ctx.createLinearGradient(0,0,W,0);
    guides.addColorStop(0,"#92e9ff66"); guides.addColorStop(.18,"transparent");
    guides.addColorStop(.82,"transparent"); guides.addColorStop(1,"#92e9ff66");
    ctx.save(); ctx.strokeStyle=guides;
    ctx.beginPath(); ctx.moveTo(12,FLIGHT_MIN_Y); ctx.lineTo(W-12,FLIGHT_MIN_Y); ctx.stroke();
    ctx.restore();
  }
  function drawProjectile(kind,color,x,y,angle,rank=1,scale=1,enemy=false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    const length = (kind === "beam" ? 38 : kind === "double" ? 23 : kind === "triple" ? 19 : 16) + 3 * (rank - 1);
    const glow = ctx.createLinearGradient(0, -7, 0, length);
    glow.addColorStop(0, "#fff9eb"); glow.addColorStop(.29, color); glow.addColorStop(1, "transparent");
    ctx.strokeStyle = glow;
    ctx.fillStyle = glow;
    ctx.lineWidth = 2.5 + rank;
    ctx.lineCap = "round";
    if (enemy && ["beam","double","triple","single"].includes(kind)) {
      const beamLength=kind==="beam"?45:29;
      const emission=ctx.createLinearGradient(0,-9,0,beamLength);
      emission.addColorStop(0,"#fff0e4");emission.addColorStop(.25,"#ff5a65");emission.addColorStop(.9,"#e8303b21");emission.addColorStop(1,"transparent");
      ctx.lineCap="round";ctx.strokeStyle=emission;
      ctx.shadowColor="#ff4354";ctx.shadowBlur=8;ctx.lineWidth=enemy&&kind==="beam"?6:4;
      ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(0,beamLength);ctx.stroke();
      ctx.shadowBlur=0;ctx.strokeStyle="#fff4efc5";ctx.lineWidth=1.35;
      ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(0,beamLength*.55);ctx.stroke();
    } else if (kind === "missile" || kind === "homing") {
      ctx.beginPath(); ctx.moveTo(-3, 4); ctx.lineTo(0, length); ctx.lineTo(3, 4); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 10, 6 + rank, 3 + rank / 2, 0, 0, Math.PI * 2); ctx.stroke();
      const metal = ctx.createLinearGradient(-4, 0, 4, 0);
      metal.addColorStop(0, "#292c35"); metal.addColorStop(.46, "#f1e9df"); metal.addColorStop(1, "#5f6571");
      ctx.fillStyle = metal; ctx.beginPath();
      ctx.moveTo(0, -10); ctx.quadraticCurveTo(4, -6, 4, 0); ctx.lineTo(5, 6);
      ctx.lineTo(-5, 6); ctx.lineTo(-4, 0); ctx.quadraticCurveTo(-4, -6, 0, -10); ctx.fill();
    } else if (kind==="plasma") {
      const aura=ctx.createRadialGradient(-2,-3,1,0,0,13);
      aura.addColorStop(0,"#fff4ff"); aura.addColorStop(.42,color); aura.addColorStop(1,"transparent");
      ctx.fillStyle=aura; ctx.beginPath(); ctx.ellipse(0,0,10,14,0,0,Math.PI*2); ctx.fill();
    } else if (kind==="electric") {
      ctx.strokeStyle=color;
      ctx.beginPath(); ctx.moveTo(0,-10); ctx.lineTo(-5,-2); ctx.lineTo(4,4);
      ctx.lineTo(-3,10); ctx.lineTo(3,15); ctx.stroke();
    } else if (kind === "curve") {
      ctx.beginPath(); ctx.moveTo(-5, -8); ctx.quadraticCurveTo(10, 0, -4, length - 4);
      ctx.quadraticCurveTo(3, 1, -5, -8); ctx.fill();
    } else if (kind === "spread" || kind === "fire") {
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(7, -1, 2, 8);
      ctx.lineTo(0, length); ctx.lineTo(-2, 8); ctx.quadraticCurveTo(-7, -1, 0, -8); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, length); ctx.stroke();
      ctx.strokeStyle = "#fff6e4"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 5 + rank * 2); ctx.stroke();
    }
    ctx.restore();
  }
  let meteorSurface;
  function rockSurface() {
    if (meteorSurface) return meteorSurface;
    meteorSurface=document.createElement("canvas");
    meteorSurface.width=meteorSurface.height=112;
    const g=meteorSurface.getContext("2d");
    let seed=84713;
    const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    g.beginPath();
    const silhouette=[[.50,.06],[.63,.09],[.72,.15],[.81,.19],[.87,.33],[.92,.41],[.88,.57],[.82,.68],[.77,.79],
      [.63,.91],[.51,.88],[.42,.94],[.24,.85],[.15,.76],[.08,.59],[.12,.48],[.08,.33],[.16,.23],[.28,.13],[.39,.14]];
    silhouette.forEach(([x,y],i)=>g[i===0?"moveTo":"lineTo"](x*112,y*112));
    g.closePath();
    const base=g.createRadialGradient(37,26,5,69,67,69);
    base.addColorStop(0,"#ad9a81"); base.addColorStop(.36,"#7c6a60"); base.addColorStop(.76,"#3c3338"); base.addColorStop(1,"#191724");
    g.fillStyle=base; g.fill();
    g.strokeStyle="#5a4543"; g.lineWidth=2; g.stroke();
    g.clip();
    for (let i=0;i<720;i++) {
      const x=rnd()*112,y=rnd()*112,size=.45+rnd()**2*8;
      g.globalAlpha=.10+rnd()*.21;
      g.fillStyle=rnd()<.52?"#252330":"#c4a991";
      g.beginPath(); g.moveTo(x,y); g.lineTo(x+size,y-size*.32);
      g.lineTo(x+size*1.4,y+size*.47); g.lineTo(x-size*.33,y+size*.72); g.fill();
    }
    g.globalAlpha=1;
    for (const [x,y,r,angle] of [[35,36,12,-.3],[63,26,8,.28],[75,58,16,.48],[39,73,13,-.4],[24,57,6,.19],[53,53,5,.25],[57,83,7,-.3]]) {
      g.save(); g.translate(x,y); g.rotate(angle); g.scale(1,.64);
      const crater=g.createRadialGradient(-r*.22,r*.12,r*.12,0,0,r);
      crater.addColorStop(0,"#262530"); crater.addColorStop(.66,"#484044");
      crater.addColorStop(.84,"#84766a"); crater.addColorStop(1,"transparent");
      g.fillStyle=crater; g.beginPath(); g.arc(0,0,r,0,Math.PI*2); g.fill();
      g.restore();
    }
    g.strokeStyle="#b7a08768"; g.lineWidth=.8;
    g.beginPath(); g.moveTo(15,54); g.lineTo(31,52); g.lineTo(39,45); g.lineTo(56,48); g.lineTo(63,38); g.stroke();
    g.beginPath(); g.moveTo(49,86); g.lineTo(55,69); g.lineTo(76,66); g.lineTo(93,51); g.stroke();
    return meteorSurface;
  }
  function drawHazard(h) {
    if (h.warning > 0) {
      const at = h.spin < 0 ? 17 : W - 17;
      line("Meteor", at + (h.spin < 0 ? 18 : -18), h.y, "#ffd19b");
      ctx.save(); ctx.strokeStyle = "#f8ae7480"; ctx.setLineDash([3, 6]); ctx.beginPath();
      ctx.moveTo(at, h.y); ctx.lineTo(at + h.vx, h.y + h.vy); ctx.stroke(); ctx.restore();
      return;
    }
    if (h.kind === "meteor") {
      ctx.save();
      ctx.translate(h.x,h.y);
      const size=Math.max(2,18*h.scale);
      const trailX=-h.vx*.34, trailY=-h.vy*.32;
      const dust=ctx.createLinearGradient(trailX,trailY,0,0);
      dust.addColorStop(0,"transparent"); dust.addColorStop(.57,"#9d6b5b5e"); dust.addColorStop(1,"#ffd1a59a");
      ctx.strokeStyle=dust; ctx.lineWidth=size*.92; ctx.lineCap="round";
      ctx.beginPath(); ctx.moveTo(trailX,trailY); ctx.quadraticCurveTo(trailX*.37,trailY*.22,0,0); ctx.stroke();
      for (let i=1;i<=7;i++) {
        const part=i/8, drift=Math.sin(h.age*5+i*11)*size*.34;
        ctx.fillStyle=i%2?"#ffb6768f":"#d58d6d60";
        ctx.fillRect(trailX*part+drift,trailY*part,Math.max(1,size*.10*(1-part)),1.5);
      }
      const turn=reduced.matches?0:(h.turn??h.spin);
      ctx.rotate(h.spin*.38+h.age*turn);
      ctx.drawImage(rockSurface(),-size,-size,size*2,size*2);
      ctx.restore();
    } else {
      drawProjectile(h.weapon, h.color ?? "#ffa578", h.x, h.y, Math.atan2(h.vx,-h.vy),1,.84,true);
    }
  }
  function drawBlast(b) {
    if (b.elapsed<0) return;
    const progress=b.elapsed/b.life;
    const spread=b.style==="nova"?235:b.style==="boss"?159:b.style==="bomb"&&b.large?105:b.style==="plasma"?58:b.large?68:30;
    const radius=spread*progress+3;
    const shieldImpact = b.color === "#83eaff";
    ctx.save(); ctx.globalAlpha = (1 - progress) * .65;
    ctx.fillStyle = shieldImpact ? "#406ea2" : "#6b555a"; ctx.beginPath(); ctx.arc(b.x, b.y - progress * 12, radius * .67, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle=b.color; ctx.lineWidth=b.style==="nova"||b.style==="boss"?3:2;
    ctx.beginPath(); ctx.arc(b.x,b.y,radius,0,Math.PI*2); ctx.stroke();
    if (["plasma","nova","boss","bomb"].includes(b.style)) {
      ctx.lineWidth=1; ctx.beginPath(); ctx.arc(b.x,b.y,radius*.69,0,Math.PI*2); ctx.stroke();
    }
    if (progress < .27) {
      const flare=radius+(b.style==="boss"?55:12);
      const flash=ctx.createRadialGradient(b.x,b.y,1,b.x,b.y,flare);
      ctx.globalAlpha=(1-progress/.27)*(b.style==="boss"&&!reduced.matches ? .93 : .63);
      flash.addColorStop(0, shieldImpact ? "#edfeff" : "#fff9d2");
      flash.addColorStop(.28,shieldImpact?"#72e8ff":b.color);
      flash.addColorStop(1, shieldImpact ? "#6aa9ff00" : "#fd814200");
      ctx.fillStyle=flash; ctx.fillRect(b.x-flare,b.y-flare,flare*2,flare*2);
    }
    for (const piece of b.pieces) {
      const vanish=.50+.45*Math.abs(Math.sin(piece.roll*3.7));
      if (progress>=vanish) continue;
      const depth=reduced.matches ? 1 : 1+progress**1.7*(b.large?1.95:1.28);
      const x=b.x+(b.x-W/2)*(depth-1)*.45+piece.vx*b.elapsed*depth;
      const y=b.y+Math.max(35,b.y-HORIZON)*(depth-1)*.53+piece.vy*b.elapsed*depth;
      const size=piece.size*depth;
      ctx.globalAlpha=Math.min(.95,(1-progress/vanish)*1.5);
      ctx.strokeStyle = b.color; ctx.lineWidth = Math.min(3,size*.7); ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - .042 * piece.vx, y - .042 * piece.vy); ctx.stroke();
      ctx.save(); ctx.translate(x,y); ctx.rotate(piece.roll+piece.spin*b.elapsed);
      hull([-size,0,size*.7,-size*.6,size*.4,size*.85],
        b.style==="plasma"?"#ebbbff":b.style==="electric"?"#acf1ff":"#b88a61");
      ctx.restore();
    }
    ctx.restore();
  }
  function drawEnemyHealth(x,y,width,hp,maxHp,boss) {
    const body=boss?8:3;
    const color=boss?["#e2518e","#ff585b","#d56bef","#ec666b","#f05a89","#b768ff"][s.level-1]:"#e5868e";
    ctx.fillStyle=boss?"#1f1026":"#21141c"; ctx.fillRect(x,y,width,body);
    ctx.fillStyle=color; ctx.fillRect(x,y,width*clamp(hp/maxHp,0,1),body);
    if (boss) {
      ctx.fillStyle="#35152b";
      for (let i=1;i<12;i++) ctx.fillRect(x+i*width/12,y,1,body);
    }
  }
  function drawArc(arc,now) {
    const dx=arc.toX-arc.x,dy=arc.toY-arc.y,length=Math.hypot(dx,dy)||1;
    ctx.save(); ctx.globalAlpha=arc.life/.19; ctx.strokeStyle="#a4ddff"; ctx.lineWidth=2.6;
    ctx.beginPath(); ctx.moveTo(arc.x,arc.y);
    for (let i=1;i<7;i++) {
      const shift=5*Math.sin(i*3.2+(reduced.matches?0:now*37));
      ctx.lineTo(arc.x+dx*i/7-dy*shift/length,arc.y+dy*i/7+dx*shift/length);
    }
    ctx.lineTo(arc.toX,arc.toY); ctx.stroke(); ctx.restore();
  }
  function drawWarpFlight(now) {
    const elapsed=1-s.warp/WARP_DURATION;
    const reach=reduced.matches?elapsed:Math.min(1,elapsed**1.6*1.17);
    const x=s.player.x+(W/2-s.player.x)*reach;
    const y=s.player.y+(HORIZON-47-s.player.y)*reach;
    const size=70*flightScale(s.player.y)*(1-.92*reach);
    ctx.save();
    ctx.globalAlpha=reduced.matches?1:Math.min(1,(1-elapsed)*4);
    if (!reduced.matches) {
      const wake=ctx.createLinearGradient(x,y,x,y+77*(1-reach)+12);
      wake.addColorStop(0,"#91eaffc9"); wake.addColorStop(1,"transparent");
      ctx.fillStyle=wake;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-10*(1-reach),y+38);
      ctx.lineTo(x,y+77*(1-reach)+12); ctx.lineTo(x+10*(1-reach),y+38); ctx.fill();
    }
    drawPlayer(x,y,size,s.fire>0?"#ffb257":"#77dfff",0,.23*reach,now);
    ctx.restore();
    ctx.fillStyle="#071025cc"; ctx.fillRect(70,H-76,W-140,48);
    line(s.level<worlds.length ? "Stage "+(s.level+1)+" · "+worlds[s.level].name : "Mission Complete",
      W/2,H-48,"#defaff",15);
  }
  function draw(now) {
    const player=s.player;
    const travel=reduced.matches ? 0 : s.travel;
    const view=reduced.matches ? {x:0,y:0} : {x:-player.bank*31,y:-player.pitch*26};
    drawWorld(s.travel,view,reduced.matches);
    if(!reduced.matches){
      for(const blast of s.blasts){
        if(!blast.large||blast.elapsed<0||blast.elapsed>.22)continue;
        const range=blast.style==="boss"?171:101;
        const flash=ctx.createRadialGradient(blast.x,blast.y,0,blast.x,blast.y,range);
        flash.addColorStop(0,"#ffda963a");flash.addColorStop(.3,blast.color+"33");flash.addColorStop(1,blast.color+"00");
        ctx.save();ctx.globalCompositeOperation="screen";ctx.globalAlpha=1-blast.elapsed/.22;
        ctx.fillStyle=flash;ctx.fillRect(blast.x-range,blast.y-range,2*range,2*range);ctx.restore();
      }
    }
    updateHud();
    const world=worlds[s.level-1];
    line(world.name,15,23,"#dcecff",14,"left");
    if (!s.bossSpawned && s.bonus===0 && s.warp===0)
      line(world.pattern+" · "+s.wave+"/2",W-15,23,world.light,11,"right");
    if (s.intro > 0 && scene.mode === "playing") {
      const progress = 1 - s.intro / 1.02;
      const travel = reduced.matches ? 0 : progress;
      ctx.save(); ctx.globalAlpha = 1 - progress ** 2;
      line("SY GAMES", W / 2, 235 - travel * 106, "#dffaff", 43 - travel * 34);
      ctx.restore();
      return;
    }
    const fire = s.fire > 0;
    if (s.warp===0) drawFlightBoundary();
    for (const enemy of [...s.enemies].sort((a, b) => fighterScale(a) - fighterScale(b))) {
      if (!enemy.visible && !enemy.ready) continue;
      if (!enemy.boss) {
        const design=fighters[enemy.variant];
        drawHostile(enemy,design.size,design.trail,enemy.variant);
        if (enemy.ready && enemy.maxHp>1) {
          const width=24*fighterScale(enemy);
          drawEnemyHealth(enemy.x-width/2,enemy.y+17*fighterScale(enemy),width,enemy.hp,enemy.maxHp,false);
        }
        continue;
      }
      drawHostile(enemy,112+10*s.level,bossDesigns[s.level-1].color,s.level-1);
      drawEnemyHealth(122,34,196,enemy.hp,enemy.maxHp,true);
      line("BOSS " + enemy.hp + " / " + enemy.maxHp, W / 2, 56, "#fff2de", 11);
    }
    for (const b of s.bullets) drawProjectile(b.kind, b.color, b.x, b.y, Math.atan2(b.dx, b.speed), b.rank);
    for (const bomb of s.bombs) drawProjectile("missile","#ffb16e",bomb.x,bomb.y,0,2,1.1);
    for (const h of s.hazards) drawHazard(h);
    for (const b of s.blasts) drawBlast(b);
    for (const arc of s.arcs) drawArc(arc,now);
    for(const module of s.modules) {
      ctx.save();ctx.translate(module.x,module.y);ctx.rotate(.42+Math.sin(s.time*3)*.28);
      ctx.globalAlpha=Math.min(1,module.life*2);
      ctx.fillStyle="#17364b";ctx.strokeStyle="#81f5cc";ctx.lineWidth=1.6;
      ctx.beginPath();ctx.roundRect(-10,-7,20,14,3);ctx.fill();ctx.stroke();
      ctx.fillStyle="#ccfff1";ctx.fillRect(-5,-2,10,4);ctx.restore();
    }
    for (const drop of s.items) {
      const [name, color, sign] = items[drop.kind];
      ctx.fillStyle = "#102239e0"; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(drop.x, drop.y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const weapon = weapons[drop.kind];
      if (weapon && drop.kind !== "fire") {
        for (const offset of weapon.offsets) drawProjectile(drop.kind, color, drop.x + offset * .5, drop.y - 3, .34, 1, .55);
      } else line(sign, drop.x, drop.y + 5, color, 14);
      line(name, drop.x, drop.y + 25, "#f8ffff", 10);
    }
    if (s.bonus > 0) {
      line("Meteor Run · "+Math.ceil(s.bonus)+"s",W/2,57,"#ffda88",17);
      for (const rock of s.bonusRocks) if (!rock.hit && rock.age!==undefined) drawHazard(rock);
      for (const bonus of s.bonusItems) {
        if (bonus.hit || bonus.y<-24 || bonus.y>H+22) continue;
        const gear=items[bonus.kind];
        if (gear) {
          ctx.fillStyle="#102239e0"; ctx.strokeStyle=gear[1]; ctx.lineWidth=1.3;
          ctx.beginPath(); ctx.arc(bonus.x,bonus.y,12,0,Math.PI*2); ctx.fill(); ctx.stroke();
          line(gear[2],bonus.x,bonus.y+5,gear[1],15);
          line(gear[0],bonus.x,bonus.y+25,"#eaf4ff",10);
        } else line("✦",bonus.x,bonus.y+6,"#ffeaa9",22);
      }
    }
    const { x,y,guard }=s.player;
    const size=flightScale(y);
    if (s.warp===0 && s.shield && !fire && window.GalaxyEaglePerspective) {
      window.GalaxyEaglePerspective.shield(ctx, x, y, 35*size, reduced.matches ? 0 : now);
    } else if (s.warp===0 && (s.shield || fire)) {
      ctx.strokeStyle = fire ? "#ff9a52bd" : "#83d0ffbd"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x,y,(fire?41:28)*size,(fire?34:26)*size, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const { bank,pitch }=s.player;
    if (s.warp===0 && s.wing > 0) for (const side of [-1,1]) drawPlayer(x+side*36*size,y+6*size,40*size,"#a8ffd7",bank,pitch,now);
    if (s.warp===0 && (guard===0 || reduced.matches || Math.floor(now*13)%2===0)) {
      const color=fire?"#ffb257":s.salvage>0?"#b49dff":"#77dfff";
      drawPlayer(x,y,(fire?83:70)*size,color,bank,pitch,now);
    }
    if(travel > 0 && !s.warp && window.GalaxyEaglePerspective)
      window.GalaxyEaglePerspective.foreground(ctx,W,H,travel,view);
    if (s.warp>0) drawWarpFlight(now);
  }
  function press(key) {
    if (key === "Space") run.fire();
    if (key === "ArrowUp") run.shift(-1);
    if (key === "ArrowDown") run.shift(1);
    if (key === "KeyC") run.recoverModule();
    if (key === "KeyX") run.clearField();
    if (key === "KeyB") run.launchBomb();
  }
  window.addEventListener("keydown", event => {
    if (!["KeyC", "KeyX", "KeyB"].includes(event.code) || event.repeat || scene.mode !== "playing") return;
    event.preventDefault(); press(event.code);
  });
  scene.attach({
    levelCount: worlds.length, setup, respawn: run.respawn, press, draw,
    update: dt => run.update(dt,Number(keys.has("ArrowRight"))-Number(keys.has("ArrowLeft")),
      keys.has("Space"),Number(keys.has("ArrowDown"))-Number(keys.has("ArrowUp"))),
    scored(points, previous) {
      const awards = lifeAwards(previous, points);
      if (awards) {
        scene.gainLife(awards);
        awardUntil = performance.now() + 2600;
        el("life-award").textContent = "Score Bonus · Ships +" + awards;
      }
    }
  });
})();
