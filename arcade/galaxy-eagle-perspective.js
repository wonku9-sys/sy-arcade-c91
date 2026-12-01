(() => {
  "use strict";

  let seed = 0xd8f3a117;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }

  const scenery = Array.from({ length: 82 }, (_, index) => ({
    offset: random(),
    x: (index % 2 === 0 ? -1 : 1) * (0.22 + random() * 0.61),
    y: -0.28 + random() * 0.94,
    size: 0.45 + random() * 1.6,
    speed: 0.12 + random() * 0.15,
    cool: index % 3 !== 0
  }));

  function distantVisitor(ctx, width, horizon, seconds, stage) {
    const elapsed=seconds-(6+stage*.65);
    if (elapsed<0) return;
    const pass=Math.floor(elapsed/19);
    const progress=(elapsed%19)/3.4;
    if (progress >= 1) return;
    const side=(pass+stage)%2 ? -1 : 1;
    const depth=progress/(4-3*progress);
    const x=width*(.5+side*(.042+.60*depth)-side*.17*(1-progress)**2);
    const y=horizon*(.73+1.95*depth);
    const size=width*(.012+.123*depth);
    ctx.globalAlpha=.79*Math.min(1,progress*5.4,(1-progress)*5.8);
    ctx.fillStyle = "#89a3bd";
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * 0.26, -0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#75eee5";
    ctx.beginPath();
    ctx.ellipse(x, y - size * 0.22, size * 0.42, size * 0.27, -0.13, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd994";
    for (let index = -1; index <= 1; index++) {
      ctx.beginPath();
      ctx.arc(x + index * size * 0.48, y + size * 0.08, Math.max(0.75, size * 0.083), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function passingTransport(ctx,width,height,seconds,stage) {
    const elapsed=seconds-(10+stage*.77);
    if (elapsed<0) return;
    const pass=Math.floor(elapsed/23);
    const travel=(elapsed%23)/4.2;
    if (travel>=1) return;
    const side=(pass+stage)%2 ? 1 : -1;
    const depth=travel/(4-3*travel);
    const x=width*(.5+side*(.045+.52*depth));
    const y=height*(.31+.38*depth);
    const size=Math.min(width,height)*(.017+.17*depth);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(side*.30);
    ctx.globalAlpha=.58*Math.min(1,travel*6,(1-travel)*5);
    const tail=ctx.createLinearGradient(0,-size*1.3,0,-size*.14);
    tail.addColorStop(0,"transparent"); tail.addColorStop(1,"#8bccdc");
    ctx.fillStyle=tail; ctx.beginPath();
    ctx.moveTo(-size*.22,-size*.11); ctx.lineTo(0,-size*1.3); ctx.lineTo(size*.22,-size*.11); ctx.fill();
    ctx.fillStyle="#415776"; ctx.strokeStyle="#91a9b9"; ctx.lineWidth=Math.max(.65,size*.019);
    ctx.beginPath(); ctx.moveTo(-size*.38,-size*.26); ctx.lineTo(size*.32,-size*.35);
    ctx.lineTo(size*.54,-size*.04); ctx.lineTo(size*.27,size*.24);
    ctx.lineTo(-size*.28,size*.19); ctx.lineTo(-size*.51,-size*.02);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle="#b7eee8"; ctx.fillRect(-size*.19,-size*.02,size*.35,size*.055);
    ctx.restore();
  }

  const sectors = [
    { speed:.86, rocks:6, cold:"#bcecff", warm:"#d9ecff" },
    { speed:1, rocks:11, cold:"#c5d8ee", warm:"#ffc09d" },
    { speed:.93, rocks:17, cold:"#bcadff", warm:"#ffd1ae" },
    { speed:1.08, rocks:9, cold:"#a0ffe3", warm:"#e9ffd5" },
    { speed:1.22, rocks:13, cold:"#fff1b3", warm:"#ff8d56" },
    { speed:1.35, rocks:8, cold:"#baabff", warm:"#ffb2fa" }
  ];
  function draw(ctx, width, height, seconds, warp = false, stage = 1, view = {x:0,y:0}) {
    const sector=sectors[stage-1] ?? sectors[0];
    const center = width * (0.5 + 0.012 * Math.sin(seconds * 0.7))+view.x;
    const horizon = height * 0.32+view.y;
    const reach = Math.min(width, height);
    ctx.save();
    ctx.lineCap = "round";
    for (const [index,point] of scenery.entries()) {
      const progress = (point.offset + seconds * point.speed * sector.speed) % 1;
      const distance = 2.7 - 2.5 * progress;
      const behind = distance + (warp ? 0.47 : 0.095);
      const offsetX = point.x * reach * 0.45;
      const offsetY = point.y * reach * 0.55;
      const x = center + (offsetX+view.x*.5) / distance;
      const y = horizon + (offsetY+view.y*.5) / distance;
      if (x < 4 || x > width - 4 || y < 4 || y > height - 4) continue;
      const fade = Math.min(1, progress * 4, (1 - progress) * 6);
      if (index<sector.rocks && !warp) {
        const radius = Math.max(1.5, point.size * 2.9 / distance);
        ctx.globalAlpha = fade * 0.58;
        ctx.fillStyle = point.cool ? "#536a85" : "#765c5b";
        ctx.beginPath();
        ctx.moveTo(x - radius, y + radius * 0.15);
        ctx.lineTo(x - radius * 0.35, y - radius * 0.76);
        ctx.lineTo(x + radius * 0.71, y - radius * 0.55);
        ctx.lineTo(x + radius, y + radius * 0.28);
        ctx.lineTo(x + radius * 0.1, y + radius * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#a9bec8";
        ctx.lineWidth = 0.6;
        ctx.stroke();
      } else {
        ctx.globalAlpha = fade * (warp ? 0.77 : 0.49);
        ctx.strokeStyle=point.cool?sector.cold:sector.warm;
        ctx.lineWidth = Math.min(warp ? 3 : 1.7, point.size / Math.sqrt(distance));
        ctx.beginPath();
        ctx.moveTo(center + offsetX / behind, horizon + offsetY / behind);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }
    if (!warp) {
      passingTransport(ctx,width,height,seconds,stage);
      distantVisitor(ctx,width,horizon,seconds,stage);
    }
    ctx.restore();
  }

  const nearby = Array.from({length:15},(_,i)=>({
    x:(i%2?-1:1)*(.24+random()*.29),y:.09+random()*.17,
    speed:.084+random()*.097,offset:random(),roll:random()*7,size:5+random()*10
  }));
  function foreground(ctx,w,h,t,view) {
    ctx.save();
    for(const fragment of nearby){
      const phase=(fragment.offset+t*fragment.speed)%1;
      const distance=3.6-3.31*phase;
      const x=w*.5+(fragment.x*w+view.x*2)/distance;
      const y=h*.31+(fragment.y*h+view.y*2)/distance;
      const r=fragment.size/distance;
      if(x+r<0||x-r>w||y-r>h)continue;
      ctx.save();ctx.translate(x,y);
      ctx.rotate(fragment.roll+t*fragment.speed*6);
      const alpha=Math.min(.83,phase*3.7,(1-phase)*9)*Math.min(1,phase*2+.18);
      ctx.globalAlpha=alpha;
      const metal=ctx.createLinearGradient(-r,-r,r,r);
      metal.addColorStop(0,"#a6b6c5");metal.addColorStop(.19,"#405568");metal.addColorStop(.53,"#1d2a38");metal.addColorStop(1,"#070c15");
      ctx.fillStyle=metal;ctx.strokeStyle="#bbd0dc6e";ctx.lineWidth=Math.max(.45,r*.057);
      ctx.beginPath();ctx.moveTo(-r*.93,-r*.32);ctx.lineTo(-r*.42,-r*.72);ctx.lineTo(r*.17,-r*.46);
      ctx.lineTo(r*.47,-r*.75);ctx.lineTo(r*.95,-r*.11);ctx.lineTo(r*.51,r*.50);
      ctx.lineTo(-r*.48,r*.40);ctx.lineTo(-r*.58,r*.12);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle="#0d1522";ctx.fillRect(-r*.36,-r*.17,r*.72,r*.13);
      ctx.restore();
    }
    ctx.restore();
  }

  function shield(ctx, x, y, radius, seconds) {
    ctx.save();
    const edge = ctx.createRadialGradient(x + radius * 0.22, y - radius * 0.10, radius * 0.46, x, y, radius);
    edge.addColorStop(0, "rgba(26,77,216,0)");
    edge.addColorStop(0.67, "rgba(47,117,240,0.09)");
    edge.addColorStop(0.91, "rgba(65,171,250,0.37)");
    edge.addColorStop(1, "rgba(151,238,255,0.88)");
    ctx.fillStyle = edge;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d3fcff";
    ctx.lineWidth = 1.2;
    ctx.shadowColor = "#3f9bff";
    ctx.shadowBlur = 11;
    for (const start of [seconds * 1.7, seconds * 1.7 + Math.PI]) {
      ctx.beginPath();
      ctx.arc(x, y, radius - 1, start, start + 0.84);
      ctx.stroke();
    }
    ctx.restore();
  }

  window.GalaxyEaglePerspective = { draw, foreground, shield };
})();
