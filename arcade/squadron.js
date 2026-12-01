"use strict";
(() => {
  const game=Arcade.create("SY 혜성 편대","12개 편대. 정찰기, 요격기, 중장갑기, 포격기가 다른 대형과 공격으로 다가옵니다. 화면 아래 버튼이나 Space를 누르고 있으면 연속 발사합니다.");
  const { ctx, keys, W, H, clamp, tone, score, lose, advance, metric }=game;
  const nebula=ReferenceArt.sheet("arcade",1672,941);
  const combatArt=ReferenceArt.sheet("10",384,688);
  const playerArt=combatArt.cut([185,527,91,74],[[46,0],[54,8],[58,24],[80,41],[88,59],[88,70],[77,69],[76,64],[62,60],[57,70],[39,70],[33,60],[15,64],[13,69],[2,69],[3,58],[13,44],[33,26],[38,8]]);
  const enemyArt=[
    combatArt.cut([128,106,48,37],[[24,1],[29,10],[46,24],[48,29],[29,24],[24,36],[18,24],[1,29],[0,24],[19,10]]),
    combatArt.cut([100,110,26,49],[[11,2],[17,6],[25,24],[24,35],[15,46],[9,48],[1,37],[1,23],[7,6]]),
    combatArt.cut([137,142,36,39],[[9,0],[27,0],[36,17],[33,34],[24,38],[16,33],[5,38],[1,23],[3,9]]),
    combatArt.cut([244,129,52,40],[[10,1],[37,0],[46,10],[51,26],[43,38],[32,37],[25,28],[19,37],[7,37],[1,26],[5,9]])
  ];
  const starfields=new Image(); starfields.src="galaxy-eagle-worlds.png";
  const fighters=new Image(); fighters.src="galaxy-eagle-fighters.png";
  const capitals=new Image(); capitals.src="galaxy-eagle-bosses.png";
  const still=window.matchMedia("(prefers-reduced-motion: reduce)");
  const special=document.getElementById("squadron-burst");
  const arms=["확산포","관통 레이저","유도 미사일","쌍둥이 드론"];
  const wings=[
    {name:"정찰 대형", line:(col,row)=>row*34},
    {name:"쐐기 대형", line:(col,row,center)=>row*34+Math.abs(col-center)*10},
    {name:"교차 대형", line:(col,row)=>row*34+(col%2)*14},
    {name:"포위 대형", line:(col,row,center)=>row*34+(center-Math.abs(col-center))*11}
  ];
  const craft=[
    {color:"#9de3ff",w:32,h:36,diveDuration:2.35,shots:[0]},
    {color:"#c3a2ff",w:26,h:43,diveDuration:1.75,shots:[0]},
    {color:"#ffd48b",w:43,h:35,diveDuration:3.1,shots:[0]},
    {color:"#ff9c8c",w:38,h:41,diveDuration:2.85,shots:[-78,0,78]}
  ];
  let wave, pattern, enemies=[], shots=[], hazards=[], x, time, fireTimer, attackTimer, shield, backdrop, bursts=[];
  let bank=0,shake=0,combo=0,comboUntil=0,charge=0,drops=[],arm=-1,armUntil=0,kills=0;
  function respawn(){x=W/2;shield=1.45;hazards=[];bank=0;combo=0;comboUntil=0;}
  function setup(level){
    pattern=wings[(level-1)%wings.length]; wave=0;
    shots=[];time=0;fireTimer=0;attackTimer=1.8;enemies=[];bursts=[];drops=[];charge=0;kills=0;
    shake=0;arm=-1;armUntil=0;backdrop=sky(level);
    const rows=level<5?3:4,columns=level<9?7:8;
    const center=(columns-1)/2;
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      if((row*3+col+level)%11===0) continue;
      const model=(row+Math.floor(col/2)+level-1)%craft.length;
      const slot=enemies.length,wave=slot<6?0:slot<14?1:2;
      const local=slot-(wave===0?0:wave===1?6:14);
      enemies.push({col,model,x:0,y:0,homeX:W/2+(col-center)*42,homeY:76+pattern.line(col,row,center),
        entry:wave*3.05+local*.14,wave,side:local%2?1:-1,dive:-1,hp:model===2&&level>=3?2:1});
    }
    if(level%3===0){
      const hp=12+level;
      enemies.push({col:0,model:2,boss:true,hp,maxHp:hp,x:0,y:0,homeX:W/2,homeY:67,entry:6.1,wave:2,side:1,dive:-1});
    }
    respawn();arrange(0);
  }
  function arrange(dt){
    const formationPhase=time*(.41+game.level*.017), spread=(1-Math.cos(formationPhase))*13;
    const sway=Math.sin(time*.82)*23;
    for(const e of enemies){
      const arrival=(time-e.entry)/(e.boss?1.5:e.wave===1?.75:1.18);
      e.visible=arrival>=0;
      e.ready=arrival>=1;
      if(!e.visible)continue;
      if(!e.ready){
        const t=1-(1-arrival)**2;
        const startX=e.wave===0?(e.side<0?-30:W+30):e.wave===1?W/2+e.side*130:e.homeX;
        const startY=e.wave===0?70:e.wave===1?125:e.boss?-68:-28;
        e.x=startX+(e.homeX-startX)*t+Math.sin(t*Math.PI*2)*e.side*(e.wave===0?62:16);
        e.y=startY+(e.homeY-startY)*t-Math.sin(t*Math.PI)*(e.wave===0?45:18);
        continue;
      }
      if(e.boss){
        e.x=W/2+Math.sin(time*.85)*105;
        e.y=e.homeY+Math.sin(time*1.3)*7;
        continue;
      }
      if(e.dive<0){
        const side=e.homeX<W/2?-1:1;
        e.x=clamp(e.homeX+sway+side*spread,18,W-18);
        e.y=e.homeY+side*Math.sin(formationPhase)*11+Math.sin(time*1.7+e.col)*5;
        continue;
      }
      e.dive+=dt;
      const phase=e.dive/craft[e.model].diveDuration;
      if(phase>=1){e.dive=-1;e.x=e.homeX+sway;e.y=e.homeY;continue;}
      const reach=Math.sin(Math.PI*phase);
      e.x=clamp(e.homeX+sway*(1-reach)+(e.model%2? -56:42)*Math.sin(2*Math.PI*phase)+e.aim*reach,16,W-16);
      e.y=e.homeY+(392-e.homeY)*reach;
    }
  }
  function fire(){
    if(fireTimer>0)return;
    const powered=armUntil>0;
    const spread=powered&&arm===0?[-112,0,112]:[0];
    for(const vx of spread)shots.push({x,y:477,vx,mode:powered?arm:-1,hit:new Set()});
    if(powered&&arm===3)for(const offset of [-32,32])shots.push({x:x+offset,y:472,vx:0,mode:-1,hit:new Set()});
    fireTimer=powered&&arm===2?.29:.18;tone(690,.065,"triangle",360);
  }
  function defeated(enemy){
    enemies.splice(enemies.indexOf(enemy),1);
    combo=comboUntil>0?combo+1:1;comboUntil=2.1;
    const scale=enemy.boss?1.95:enemy.model===2?1.30:1;
    bursts.push({x:enemy.x,y:enemy.y,life:.58,scale});
    shake=Math.max(shake,enemy.boss?.36:enemy.model===2?.18:0);
    score((enemy.boss?420:enemy.dive<0?30:65)*Math.min(8,2**Math.floor((combo-1)/3)));
    tone(enemy.boss?90:155,.24,"triangle",44);
    if(++kills%6===0||enemy.boss)drops.push({x:enemy.x,y:enemy.y,arm:(Math.floor(kills/6)+game.level-2)%arms.length});
  }
  function useBurst(){
    if(charge<100||game.mode!=="playing")return;
    charge=0;shake=.31;
    for(const enemy of enemies.filter(e=>e.visible)){
      enemy.hp-=enemy.boss?5:2;enemy.flash=.08;
      if(enemy.hp<=0)defeated(enemy);
    }
    for(const y of [180,290,400])bursts.push({x:W/2,y,life:.50,scale:1.55});
    hazards=[];tone(180,.29,"triangle",1120);
  }
  function update(dt){
    time+=dt;
    bursts=bursts.filter(b=>(b.life-=dt)>0);shield=Math.max(0,shield-dt);fireTimer-=dt;attackTimer-=dt;
    shake=Math.max(0,shake-dt);comboUntil=Math.max(0,comboUntil-dt);armUntil=Math.max(0,armUntil-dt);
    const direction=Number(keys.has("ArrowRight"))-Number(keys.has("ArrowLeft"));
    bank+=(direction-bank)*Math.min(1,dt*11);
    x=clamp(x+direction*320*dt,19,W-19);
    if(keys.has("Space"))fire();
    if(attackTimer<=0&&enemies.some(e=>e.ready)){
      attackTimer=Math.max(.52,1.65-game.level*.085);
      const available=enemies.filter(e=>e.ready&&e.dive<0);
      const mover=available.length?available[wave++%available.length]:null;
      if(mover){
        if(!mover.boss){mover.dive=0;mover.aim=(x-mover.homeX)*.78;}
        const model=craft[mover.model],drift=clamp((x-mover.x)/1.5,-135,135);
        const aim=mover.model===1?drift*.25:drift;
        const vy=150+game.level*11+(mover.model===1?78:0);
        const spread=mover.boss?[-128,-65,0,65,128]:game.level>=3?model.shots:[0];
        for(const offset of spread)hazards.push({x:mover.x,y:mover.y+9,vx:aim+offset,vy,color:mover.boss?"#ff7a9b":model.color});
      }
    }
    arrange(dt);
    for(const e of enemies)e.flash=Math.max(0,(e.flash??0)-dt);
    for(const shot of shots){
      if(shot.mode===2){
        const target=enemies.filter(e=>e.visible&&e.y<=shot.y).reduce((best,e)=>
          !best||Math.hypot(e.x-shot.x,e.y-shot.y)<Math.hypot(best.x-shot.x,best.y-shot.y)?e:best,null);
        if(target)shot.vx=clamp((target.x-shot.x)*5,-240,240);
      }
      shot.x+=shot.vx*dt;shot.y-=(shot.mode===1?560:435)*dt;
      const e=enemies.find(e=>e.visible&&!shot.hit.has(e)&&Math.abs(e.x-shot.x)<(e.boss?42:15)&&Math.abs(e.y-shot.y)<(e.boss?29:12));
      if(!e)continue;
      if(shot.mode===1)shot.hit.add(e);
      else shot.y=-30;
      e.flash=.065;e.hp-=shot.mode===2?2:1;
      if(e.hp<=0)defeated(e);
      else tone(400,.04,"square",285);
    }
    shots=shots.filter(s=>s.y>-10&&s.x>-20&&s.x<W+20);
    for(const drop of drops){
      drop.y+=87*dt;
      if(Math.abs(drop.x-x)<24&&Math.abs(drop.y-488)<23){
        arm=drop.arm;armUntil=12;drop.y=H+30;tone(630,.12,"sine",1180);
      }
    }
    drops=drops.filter(drop=>drop.y<H+10);
    for(const h of hazards){
      h.x+=h.vx*dt;h.y+=h.vy*dt;
      const dx=Math.abs(x-h.x),dy=Math.abs(488-h.y);
      if(shield===0&&dx<12&&dy<12){lose();return;}
      if(shield===0&&!h.grazed&&dx<32&&dy<25){h.grazed=true;charge=Math.min(100,charge+10);}
    }
    hazards=hazards.filter(h=>h.y<H+12&&h.x>-10&&h.x<W+10);
    if(!enemies.length)advance();
  }
  function sky(level){
    const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
    const g=canvas.getContext("2d"), tint=["#3f96e0","#a863c4","#45b49e","#cf8252"][Math.floor((level-1)/3)];
    g.fillStyle="#070b1a";g.fillRect(0,0,W,H);
    for(let i=0;i<25;i++){
      const x=(i*197+20)%W,y=85+(i*43)%373,r=28+(i*31)%123;
      const cloud=g.createRadialGradient(x,y,0,x,y,r);
      cloud.addColorStop(0,tint+"20");cloud.addColorStop(.6,tint+"0d");cloud.addColorStop(1,tint+"00");
      g.fillStyle=cloud;g.fillRect(x-r,y-r,r*2,r*2);
    }
    const planet=g.createRadialGradient(393,449,30,367,623,215);
    planet.addColorStop(0,tint);planet.addColorStop(.8,"#243a6b");planet.addColorStop(1,"#0a1324");
    g.fillStyle=planet;g.beginPath();g.ellipse(352,606,204,145,-.32,0,Math.PI*2);g.fill();
    g.strokeStyle=tint+"d1";g.lineWidth=2;g.stroke();
    return canvas;
  }
  function ship(px,py,size,color,enemy){
    ctx.save();ctx.translate(px,py);
    if(!enemy&&!still.matches)ctx.rotate(bank*.24);
    ctx.scale(size/18,size/18);if(enemy)ctx.rotate(Math.PI);
    const pulse=2*Math.sin(time*34+px)+(enemy?0:9*Math.abs(bank));
    const flame=ctx.createLinearGradient(0,8,0,25+pulse);
    flame.addColorStop(0,"#e9ffff");flame.addColorStop(.38,color);flame.addColorStop(1,color+"00");
    ctx.fillStyle=flame;
    for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(side*6-2,7);ctx.lineTo(side*6+2,7);ctx.lineTo(side*6,23+pulse);ctx.fill();}
    if(enemy)ctx.rotate(Math.PI);
    if(!enemy&&playerArt(ctx,-25,-21,50,44)){ctx.restore();return;}
    if(Arcade.artwork.object(ctx,enemy?1:0,0,0,enemy?41:48,enemy?43:49)){
      ctx.restore();
      return;
    }
    if(enemy)ctx.rotate(Math.PI);
    const metal=ctx.createLinearGradient(-20,-11,16,13);
    metal.addColorStop(0,"#18233a");metal.addColorStop(.35,"#bdcdd9");metal.addColorStop(.55,"#4f627d");metal.addColorStop(1,"#15243a");
    ctx.fillStyle=metal;ctx.strokeStyle=color;ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(7,-7);ctx.lineTo(18,7);ctx.lineTo(15,11);
    ctx.lineTo(6,7);ctx.lineTo(3,13);ctx.lineTo(-3,13);ctx.lineTo(-6,7);ctx.lineTo(-15,11);ctx.lineTo(-18,7);ctx.lineTo(-7,-7);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle="#12304a";ctx.beginPath();ctx.ellipse(0,-3,4,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=color;ctx.fillRect(-1,-6,2,8);ctx.restore();
  }
  function hostile(e){
    const model=craft[e.model],scale=e.dive<0?1:1.13,art=e.boss?capitals:fighters;
    const w=e.boss?92:model.w*scale,h=e.boss?66:model.h*scale;
    ctx.save();ctx.translate(e.x,e.y);
    if(e.dive>=0&&!still.matches)ctx.rotate(Math.sin(e.dive*2.5)*.23);
    if(!e.boss&&enemyArt[e.model]){
      ctx.shadowColor="#ff743e";ctx.shadowBlur=8;
      if(e.flash>0)ctx.filter="brightness(2.5) saturate(.2)";
      if(!enemyArt[e.model](ctx,-w/2,-h/2,w,h))ship(0,0,13,"#ff9b69",true);
      ctx.shadowBlur=0;ctx.filter="none";
    }else if(art.naturalWidth){
      const sw=art.naturalWidth/2,sh=art.naturalHeight/2,tile=e.boss?(game.level/3-1)%4:e.model;
      ctx.shadowColor=e.boss?"#ff83a5":"#ff9446";ctx.shadowBlur=e.boss?16:8;
      if(e.flash>0)ctx.filter="brightness(2.5) saturate(.2)";
      ctx.drawImage(art,tile%2*sw,Math.floor(tile/2)*sh,sw,sh,-w/2,-h/2,w,h);
      ctx.shadowBlur=0;ctx.filter="none";
    }else ship(0,0,e.boss?32:e.dive>=0?16:13,e.flash>0?"#fafafa":"#ff9b69",true);
    ctx.fillStyle=e.flash>0?"#ffffff":"#ffc9a4";
    ctx.fillRect(-1.4,0,2.8,4);
    if(e.boss||e.hp>1){
      const bar=e.boss?68:16;
      ctx.fillStyle="#2b1b2d";ctx.fillRect(-bar/2,-h/2-5,bar,3);
      ctx.fillStyle="#ff90a3";ctx.fillRect(-bar/2,-h/2-5,bar*e.hp/(e.maxHp??2),3);
    }
    ctx.restore();
  }
  function bolt(x,y,color,direction){
    const trail=ctx.createLinearGradient(x,y,x,y+direction*20);
    trail.addColorStop(0,color);trail.addColorStop(1,color+"00");ctx.strokeStyle=trail;ctx.lineWidth=4;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+direction*20);ctx.stroke();
    ctx.fillStyle="#fff8e2";ctx.fillRect(x-1,y-2,2,4);
  }
  function draw(){
    ctx.drawImage(backdrop,0,0);
    const travel=still.matches?time*.25:time;
    if(starfields.naturalWidth){
      const tile=Math.floor((game.level-1)/3), w=starfields.naturalWidth/2, h=starfields.naturalHeight/2;
      ctx.save();
      ctx.globalAlpha=.70;
      ctx.drawImage(starfields,tile%2*w,Math.floor(tile/2)*h,w,h,
        -50+Math.sin(travel*.37)*38,-75+Math.sin(travel*.47)*64,W+100,H+150);
      ctx.restore();
      ctx.fillStyle="#09132540";ctx.fillRect(0,0,W,H);
    }else Arcade.artwork.environment(ctx,3,0,0,W,H,.91);
    if(game.level<=3){
      ReferenceArt.repeat(ctx,nebula.paint,[1017,475,477,461],travel*16,W*1.2,-15,H+30,.94);
      ReferenceArt.repeat(ctx,combatArt.paint,[3,324,134,227],travel*29,W*.85,0,H,.22);
      const haze=ctx.createLinearGradient(0,0,0,H);
      haze.addColorStop(0,"#06152988");haze.addColorStop(.6,"#04112115");haze.addColorStop(1,"#050b2370");
      ctx.fillStyle=haze;ctx.fillRect(0,0,W,H);
    }
    ctx.save();ctx.textAlign="left";ctx.font="700 13px system-ui";
    ctx.fillStyle="#e0f1f1";ctx.fillText(pattern.name+" · "+Math.min(3,Math.floor(time/3.05)+1)+"/3",16,69);
    if(comboUntil>0&&combo>1){ctx.fillStyle="#ffe0a6";ctx.textAlign="right";ctx.fillText("콤보 ×"+combo,W-17,69);}
    ctx.restore();
    metric("objective",enemies.length);
    metric("combat-status",(armUntil>0?arms[arm]+" "+Math.ceil(armUntil)+"초 · ":"")+"필살기 "+charge+"%");
    special.disabled=charge<100||game.mode!=="playing";
    ctx.save();
    if(shake>0&&!still.matches)ctx.translate(Math.sin(shake*159)*12*shake,Math.cos(shake*178)*7*shake);
    for(let i=0;i<99;i++){
      const x=(i*157+17)%W,y=(i*89+travel*(14+i%4*18))%H;
      ctx.fillStyle=i%3?"#d6e8ff88":"#9dcaff77";ctx.fillRect(x,y,i%7===0?2:1,i%7===0?3:1);
    }
    for(let i=0;i<28;i++){
      const phase=(i*.381+travel*(.14+(i%3)*.10))%1,dx=(i*113)%520-260,dy=(i*139)%550-275;
      const start=phase**1.7,end=Math.max(0,phase-.09)**1.7;
      ctx.strokeStyle=i%4?"#82b7efa0":"#a3ebffa9";ctx.globalAlpha=phase*.62;
      ctx.beginPath();ctx.moveTo(W/2+dx*start,250+dy*start);ctx.lineTo(W/2+dx*end,250+dy*end);ctx.stroke();
    }
    ctx.globalAlpha=1;
    if(time>=2.75&&time<4.95)for(const x of [W/2-130,W/2+130]){
      const pulse=Math.min(1,(time-2.75)*4,(4.95-time)*2);
      ctx.save();ctx.globalAlpha=pulse;ctx.strokeStyle="#bb9fff";ctx.shadowColor="#82c7ff";ctx.shadowBlur=12;
      ctx.beginPath();ctx.ellipse(x,125,16+pulse*7,11+pulse*6,.23,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    for(const e of enemies)if(e.visible)hostile(e);
    for(const b of shots)bolt(b.x,b.y,b.mode===1?"#a98dff":b.mode===2?"#b7ef94":"#88ffff",1);
    for(const h of hazards)bolt(h.x,h.y,"#ff8d88",-1);
    for(const d of drops){
      ctx.fillStyle=["#91e5ff","#bb9bff","#c4ef90","#fff3ae"][d.arm];ctx.strokeStyle="#fff1df";
      ctx.beginPath();ctx.roundRect(d.x-10,d.y-8,20,16,5);ctx.fill();ctx.stroke();
      ctx.fillStyle="#172442";ctx.textAlign="center";ctx.font="bold 10px system-ui";ctx.fillText(["3","L","M","2"][d.arm],d.x,d.y+3);
    }
    for(const b of bursts){
      const t=1-b.life/.58,radius=4+t*33*b.scale;
      const flare=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,radius);
      flare.addColorStop(0,"#fff5cb");flare.addColorStop(.34,"#ff973f");flare.addColorStop(1,"#ff552200");
      ctx.globalAlpha=Math.min(1,b.life*3);ctx.fillStyle=flare;
      ctx.fillRect(b.x-radius,b.y-radius,radius*2,radius*2);
      ctx.strokeStyle="#ffc27d";ctx.lineWidth=1;
      for(let i=0;i<12;i++){
        const a=i*.524,px=b.x+Math.cos(a)*radius*(.78+i%3*.19),py=b.y+Math.sin(a)*radius;
        ctx.fillStyle=i%3?"#ffd88e":"#887288";ctx.fillRect(px,py,2+i%2,2+i%3);
        ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+Math.cos(a)*radius*.22,py+Math.sin(a)*radius*.22);ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
    if(shield>0){ctx.strokeStyle="#77e3ff80";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(x,488,23,22,0,0,Math.PI*2);ctx.stroke();}
    if(armUntil>0&&arm===3)for(const offset of [-33,33])ship(x+offset,490,8,"#ddffc1",false);
    ship(x,488,17,"#a1ecff",false);
    ctx.restore();
  }
  special.addEventListener("click",useBurst);
  game.attach({brandIntro:true,actionKeys:["KeyX"],levelCount:12,setup,respawn,update,draw,
    press(key){if(key==="Space")fire();if(key==="KeyX")useBurst();},
    pointer(where){const next=clamp(where,19,W-19);bank=clamp((next-x)/20,-1,1);x=next;}});

})();
