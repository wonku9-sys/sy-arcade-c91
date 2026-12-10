"use strict";
const BrickStages = (() => {
  const columns = 15, rows = 16, patterns = [
    (x,y) => (x + 2*y)%7 !== 0,
    (x,y) => (Math.abs(x-7)+Math.abs(y-7))%5 !== 1,
    (x,y) => y >= 2 && (y%4 !== 0 || x%5 >= 2),
    (x,y) => (Math.floor(x/3)+Math.floor(y/3))%3 !== 1,
    (x,y) => y > 1 && (x < 6 || x > 8 || y%5 > 2),
    (x,y) => x%6 !== 2 || y%6 >= 3,
    (x,y) => (x-y+18)%7 < 5,
    (x,y) => Math.abs(x-7) <= y+2 && (x+y)%6 !== 3,
    (x,y) => y%5 !== 3 || (x>4 && x<10),
    (x,y) => (x+y)%9 !== 4 && Math.abs(x-7)+Math.abs(y-7) > 2,
  ];
  const blastRadius = 53;
  function make(level) {
    const chapter = Math.floor((level-1)/10), variant = (level-1)%10;
    const result = [];
    let lane = (variant*7 + chapter*3) % 13;
    for (let row=rows-1; row>=0; row--) {
      const before = lane;
      if (row%3 === 1) lane = Math.min(13,Math.max(0,lane + ((row+variant)%2 ? 2 : -2)));
      for (let col=0; col<columns; col++) {
        if (col>=Math.min(before,lane) && col<=Math.max(before,lane)+1) continue;
        if (!patterns[chapter]((col+variant)%columns,(row+Math.floor(variant/2))%rows)) continue;
        const strength = chapter >= 4 && (col*17+row*29+variant*7)%23 < chapter-3 ? 3 :
          chapter >= 1 && (col*11+row*5+variant)%17 < chapter ? 2 : 1;
        result.push({x:18+col*27,y:49+row*17,w:25,h:14,hp:strength,max:strength,tint:(row+chapter)%5,prism:row%3===1&&(col===lane-1||col===lane+2)});
      }
    }
    if(!result.some(brick=>brick.prism))result[0].prism=true;
    for(const y of [result[0].y,202,117]){
      const candidates=result.filter(brick=>brick.y===y && !brick.prism);
      if(candidates.length){
        const bomb=candidates[(level*5+y)%candidates.length];
        Object.assign(bomb,{bomb:true,hp:1,max:1});
      }
    }
    if(chapter>=1){
      for(const brick of result){
        const col=(brick.x-18)/27,row=(brick.y-49)/17;
        if(!brick.prism&&!brick.bomb&&row<11&&(col*13+row*7+level)%31<Math.min(4,chapter))
          brick.solid=true;
      }
    }
    if(level%5===0){
      const occupied=new Set(result.map(brick=>brick.x+","+brick.y));
      for(const brick of result){
        if(brick.bomb||brick.prism||brick.solid||(brick.x+brick.y+level)%11!==0)continue;
        const direction=[1,-1].find(side=>{
          const adjacent=brick.x+side*27;
          return adjacent>=18&&adjacent<=396&&!occupied.has(adjacent+","+brick.y);
        });
        if(direction){brick.homeX=brick.x;brick.slide=direction*8;}
      }
    }
    return result;
  }
  function refract(vx,vy,side) {
    const angle=.34*side, sin=Math.sin(angle), cos=Math.cos(angle);
    const x=vx*cos-vy*sin, y=vx*sin+vy*cos;
    return {vx:x,vy:Math.sign(vy)*Math.abs(y)};
  }
  function blast(bricks,origin,grid=false) {
    const bombs=[origin], destroyed=new Set(bombs);
    for(const bomb of bombs){
      for(const brick of bricks){
        if(brick.solid || destroyed.has(brick)) continue;
        const dx=Math.abs((brick.homeX??brick.x)-(bomb.homeX??bomb.x)),dy=Math.abs(brick.y-bomb.y);
        if(grid ? dx>27||dy>17 : dx*dx+dy*dy>blastRadius**2) continue;
        destroyed.add(brick);
        if(brick.bomb) bombs.push(brick);
      }
    }
    return {bombs,destroyed};
  }
  const ballLimit=12;
  function split(source,count) {
    return [-.29,.29].slice(0,Math.max(0,ballLimit-count)).map(angle=>{
      const cos=Math.cos(angle),sin=Math.sin(angle);
      return {x:source.x,y:source.y,vx:source.vx*cos-source.vy*sin,vy:source.vx*sin+source.vy*cos,
        held:false,offset:0,combo:0,trail:[]};
    });
  }
  return { make,refract,blast,blastRadius,split,ballLimit };
})();
if (typeof module !== "undefined") module.exports = BrickStages;

if (typeof window !== "undefined") (() => {
  const game = Arcade.create("프리즘 벽돌깨기","빛을 잃은 프리즘 성채. 공을 튕겨 벽돌을 깨고 빛을 되찾으세요. 100개 스테이지. 마름모가 있는 프리즘을 맞혀 공의 방향을 틀고 통로를 공략하세요. 주황색 폭탄을 맞히면 주변 벽돌도 터집니다. 화면을 누르거나 스페이스로 공을 발사하세요.","Prism Brick Breaker");
  const {ctx,keys,W,H,clamp,score,tone,lose,advance,gainLife,metric} = game;
  const select = document.getElementById("stage-select");
  const normalRadius=6,touchUI=document.documentElement.classList.contains("m")||matchMedia("(pointer:coarse)").matches,paddleY=touchUI?440:490;   // 휴대폰: 손가락에 안 가리게 막대를 위로
  const themes=[
    {name:"네온 프리즘",sky:"#152751",floor:"#091020",edge:"#6ff0ff",paddle:"#e347b8",orb:"#66ebff",colors:["#38d7ff","#3be2ab","#8d8dff","#f067c4","#ffc86a"]},
    {name:"픽셀 아케이드",sky:"#211a3d",floor:"#0b0917",edge:"#a8b8ec",paddle:"#bb5870",orb:"#ffb954",colors:["#f06954","#ffc652","#81c648","#56cbe6","#a380e2"]},
    {name:"휴대용 LCD",sky:"#b7c98b",floor:"#879b68",edge:"#284534",paddle:"#607849",orb:"#163b2a",colors:["#688151","#6f8750","#47775b","#56714c","#7d8e50"],light:true},
    {name:"파스텔 크림",sky:"#fff6e8",floor:"#ead4dc",edge:"#665476",paddle:"#aa84bb",orb:"#2a5788",colors:["#77bcad","#a482c4","#e4af67","#d386a3","#79aacf"],light:true},
    {name:"황동 기계실",sky:"#65433a",floor:"#1f181d",edge:"#e1b06e",paddle:"#a96947",orb:"#ffe7a6",colors:["#d79e65","#c77a55","#8bb2b4","#d3ba78","#ac9bb7"]},
    {name:"빙하 결정",sky:"#235583",floor:"#0d2444",edge:"#bcf7ff",paddle:"#42a5ce",orb:"#d4fbff",colors:["#69d7f8","#8bb7ee","#a5a9f4","#68e0d6","#c2eff6"]},
    {name:"용암 동굴",sky:"#4e2934",floor:"#1e111b",edge:"#ffc578",paddle:"#a4423d",orb:"#ffae4d",colors:["#f2794a","#e4ad5a","#c76261","#b291b4","#db8550"]},
    {name:"은하 항로",sky:"#27234f",floor:"#080e24",edge:"#a5cff7",paddle:"#5b79ac",orb:"#9ff2ff",colors:["#66bcf1","#817ef1","#df8776","#8cd8bf","#e5b772"]}
  ];
  const themeSelect=document.getElementById("brick-theme");
  themeSelect.add(new Option("테마 자동","0"));
  themes.forEach((option,index)=>themeSelect.add(new Option(option.name,String(index+1))));
  let themeChoice=clamp(Math.trunc(game.read("theme",0)),0,themes.length),activeLevel=1;
  let theme=themes[0];
  themeSelect.value=String(themeChoice);
  themeSelect.addEventListener("change",()=>{
    themeChoice=Number(themeSelect.value);
    game.save("theme",themeChoice);
    useTheme(activeLevel);
  });
  themeSelect.addEventListener("keydown",event=>{
    if(event.code!=="Escape"||game.mode!=="playing")return;
    event.stopPropagation();
    document.getElementById("board").focus({preventScroll:true});
  });
  function useTheme(level){
    activeLevel=level;
    theme=themes[themeChoice?themeChoice-1:Math.floor((level-1)/10)%themes.length];
    backdrop=buildBackdrop();
  }
  const gear = [
    {kind:"wide",label:"패들 확장",symbol:"↔",color:"#32dfff",duration:16,weight:12},
    {kind:"catch",label:"자석 패들",symbol:"U",color:"#ffc980",duration:12,weight:7},
    {kind:"gun",label:"레이저",symbol:"↑",color:"#ff8d89",duration:10,weight:7},
    {kind:"shield",label:"바닥 방어막",symbol:"━",color:"#8ffbff",duration:10,weight:7},
    {kind:"multi",label:"멀티볼",symbol:"×3",color:"#dab1ff",duration:0,weight:10},
    {kind:"pierce",label:"관통볼",symbol:"◆",color:"#f9a2ff",duration:8,weight:8},
    {kind:"large",label:"메가볼",symbol:"●",color:"#ffc17c",duration:10,weight:8},
    {kind:"slow",label:"공 감속",symbol:"◴",color:"#60ecc2",duration:10,weight:9},
    {kind:"bomb",label:"폭탄볼",symbol:"✹",color:"#ffb472",duration:8,weight:7},
    {kind:"life",label:"기회 추가",symbol:"+1",color:"#fff1a7",duration:0,weight:2},
    {kind:"points",label:"500점 보너스",symbol:"★",color:"#fff180",duration:0,weight:8},
    {kind:"shrink",label:"패들 축소",symbol:"⇥",color:"#ff9c9c",duration:10,weight:5},
    {kind:"fast",label:"공 가속",symbol:"»",color:"#ff949b",duration:8,weight:5},
    {kind:"reverse",label:"조작 반전",symbol:"⇄",color:"#dfa6fb",duration:7,weight:4},
    {kind:"fog",label:"안개",symbol:"≈",color:"#afb9d7",duration:8,weight:4}
  ];
  const opposites={wide:"shrink",shrink:"wide",fast:"slow",slow:"fast"};
  let drops=[], powers={}, baseWidth=91, lifeDrops=0, radius=normalRadius, blasts=[], shots=[];
  let bricks=[], balls=[], remaining=0, x=W/2, paddleWidth=91, speed, sparks=[], backdrop, rebound=0, reboundX=x, refraction=0;
  let shotDelay=0,recent="",recentTime=0,stageTime=0,skill=0,pulse=0,shake=0,portals=[];
  const prefersStill=window.matchMedia("(prefers-reduced-motion: reduce)");
  const skillButton=document.getElementById("burst");
  let unlocked = clamp(Math.trunc(game.read("unlocked",1)),1,100);
  function options(value) {
    select.replaceChildren();
    for(let n=1;n<=unlocked;n++)select.add(new Option(String(n)+"단계",String(n)));
    select.value=String(value);
  }
  options(unlocked);
  function respawn() {
    powers={};drops=[];shots=[];radius=normalRadius;paddleWidth=baseWidth;
    rebound=0;refraction=0;shotDelay=0;recentTime=0;
    balls=[{x,y:paddleY-radius-1,vx:0,vy:0,held:true,offset:0,combo:0,trail:[]}];
  }
  function setup(level) {
    bricks=BrickStages.make(level);remaining=bricks.filter(b=>!b.solid).length;
    sparks=[];blasts=[];lifeDrops=0;stageTime=0;skill=0;pulse=0;shake=0;x=W/2;
    portals=level%7===0?[{x:91,y:367},{x:W-91,y:420}]:[];
    useTheme(level);
    baseWidth=98-Math.floor((level-1)/20)*7;
    speed=235+(level-1)*1.5;respawn();
    select.value=String(level);
  }
  function setVelocity(ball,ratio) {
    ball.vx=speed*ratio;
    ball.vy=-Math.sqrt(speed*speed-ball.vx*ball.vx);
  }
  let touchFire=false;
  function shoot() {
    if(!powers.gun||shotDelay>0)return;
    shotDelay=.24;
    for(const direction of [-1,1])
      shots.push({x:x+direction*(paddleWidth/2-6),y:paddleY-4});
    tone(540,.065,"triangle",340,.04);
  }
  function launch() {
    const held=balls.filter(ball=>ball.held);
    for(const ball of held){
      ball.held=false;
      const ratio=ball.offset?clamp(ball.offset/(paddleWidth/2),-.84,.84):(game.level%2?1:-1)*.38;
      setVelocity(ball,ratio);
    }
    if(held.length)tone(460,.10,"triangle",690);
    shoot();
  }
  function givePickup(pickup) {
    const {kind,duration,label}=pickup;
    if(kind==="life")gainLife();
    else if(kind==="points")score(500);
    else if(kind==="multi"){
      const source=balls.find(ball=>!ball.held)??balls[0];
      if(source){
        if(source.held){source.held=false;setVelocity(source,.38);}
        balls.push(...BrickStages.split(source,balls.length));
      }
    }else if(powers[opposites[kind]]>0)delete powers[opposites[kind]];
    else powers[kind]=duration;
    recent=kind==="multi"?label+" · "+balls.length+"개":label;
    recentTime=1.4;
    tone(715,.11,"sine",920);tone(940,.13,"triangle",1170,.065);
  }
  function useSkill() {
    if(skill<100||remaining===0||game.mode!=="playing")return;
    const targets=bricks.filter(b=>!b.solid).sort((a,b)=>
      Math.abs(a.x+a.w/2-x)-Math.abs(b.x+b.w/2-x)||b.y-a.y).slice(0,8);
    skill=0;pulse=.38;
    for(const b of targets)if(!b.destroyed)damageBrick(b,undefined,true);
    tone(180,.26,"triangle",895,.10);
  }
  function dropPickup(b) {
    if(drops.length>=4||Math.random()>=(balls.length>1?.08:.20))return;
    const available=gear.filter(item=>(item.kind!=="life"||lifeDrops===0)&&
      (item.kind!=="multi"||balls.length<BrickStages.ballLimit));
    let roll=Math.random()*available.reduce((total,item)=>total+item.weight,0);
    const pickup=available.find(item=>(roll-=item.weight)<0);
    if(!pickup)return;
    if(pickup.kind==="life")lifeDrops++;
    drops.push({x:b.x+b.w/2,y:b.y+b.h/2,pickup});
  }
  function shatter(b,ball,spawn=true,charge=true) {
    let bonus=0;
    if(ball){
      ball.combo++;
      bonus=Math.min(40,(ball.combo-1)*5);
      if(ball.combo>=2){
        recent=ball.combo+" 콤보";recentTime=1.1;
        tone(392*2**([0,2,4,5,7,9,11,12][Math.min(7,ball.combo-1)]/12),.08,"sine");
      }
    }
    if(charge)skill=Math.min(100,skill+5);
    score(10*b.max+bonus);
    b.destroyed=true;
    remaining--;
    if(spawn)dropPickup(b);
    for(let p=0;p<8;p++){
      const angle=p*Math.PI/4+b.x*.03;
      sparks.push({x:b.x+b.w/2,y:b.y+b.h/2,vx:Math.cos(angle)*87,vy:Math.sin(angle)*89,
        life:.34,color:b.bomb?"#ffd17a":theme.colors[b.tint]});
    }
  }
  function damageBrick(b,ball,fromSkill=false) {
    b.hit=.12;
    if(b.solid){tone(190,.065,"triangle",290,.04);return;}
    if(fromSkill||ball&&powers.pierce)b.hp=1;
    b.hp--;
    const bombBall=Boolean(ball&&powers.bomb);
    if(b.bomb&&b.hp===0||bombBall){
      const {bombs,destroyed}=BrickStages.blast(bricks,b,bombBall);
      bricks=bricks.filter(brick=>!destroyed.has(brick));
      for(const brick of destroyed)shatter(brick,ball,brick===b&&!fromSkill,!fromSkill);
      shake=.19;
      for(const bomb of bombs)blasts.push({x:bomb.x+bomb.w/2,y:bomb.y+bomb.h/2,life:.48});
      tone(145,.27,"sawtooth",48);tone(420,.16,"triangle",93,.045);
    }else if(b.hp>0)tone(270,.055,"triangle",340);
    else {
      bricks.splice(bricks.indexOf(b),1);shatter(b,ball,!fromSkill,!fromSkill);tone(490+b.tint*68,.07,"triangle",420+b.tint*66);
    }
  }
  function hitBrick(ball,oldX,oldY) {
    // Piercing shots may hit adjacent bricks in a single step, so iterate a snapshot.
    const piercing=Boolean(powers.pierce);
    for(const b of piercing?[...bricks]:bricks){
      if(b.destroyed)continue;
      const qx=clamp(ball.x,b.x,b.x+b.w),qy=clamp(ball.y,b.y,b.y+b.h);
      if((ball.x-qx)**2+(ball.y-qy)**2>=radius*radius)continue;
      const bounce=!piercing||b.solid;
      if(bounce){
        let horizontal=oldX<=b.x-radius||oldX>=b.x+b.w+radius;
        if(oldY<=b.y-radius||oldY>=b.y+b.h+radius)horizontal=false;
        if(horizontal){
          const left=oldX<b.x+b.w/2;
          ball.vx=Math.abs(ball.vx)*(left?-1:1);ball.x=left?b.x-radius:b.x+b.w+radius;
        }else{
          const above=oldY<b.y+b.h/2;
          ball.vy=Math.abs(ball.vy)*(above?-1:1);ball.y=above?b.y-radius:b.y+b.h+radius;
        }
        if(b.prism){
          Object.assign(ball,BrickStages.refract(ball.vx,ball.vy,qx<b.x+b.w/2?-1:1));
          const vertical=Math.sign(ball.vy)*Math.max(speed*.20,Math.abs(ball.vy));
          ball.vy=vertical;
          ball.vx=Math.sign(ball.vx||1)*Math.sqrt(Math.max(0,speed*speed-vertical*vertical));
          refraction=.45;tone(390,.12,"sine",810);
        }
      }
      damageBrick(b,ball);
      if(bounce)return;
    }
  }
  function moveBall(ball,dt) {
    if(ball.held){
      ball.offset=clamp(ball.offset,-paddleWidth/2+radius,paddleWidth/2-radius);
      ball.x=x+ball.offset;ball.y=paddleY-radius-1;return true;
    }
    const oldX=ball.x,oldY=ball.y;
    const motion=dt*(powers.slow?.72:powers.fast?1.36:1);
    ball.x+=ball.vx*motion;ball.y+=ball.vy*motion;
    if(ball.x<radius||ball.x>W-radius){ball.x=clamp(ball.x,radius,W-radius);ball.vx=-ball.vx;}
    if(ball.y<radius){ball.y=radius;ball.vy=Math.abs(ball.vy);}
    if(ball.vy>0&&oldY<=paddleY&&ball.y+radius>=paddleY&&
      Math.abs(ball.x-x)<=paddleWidth/2+radius&&(oldY+radius<=paddleY||!ball.paddlePassed)){
      const ratio=clamp((ball.x-x)/(paddleWidth/2),-.94,.94);
      ball.combo=0;ball.y=paddleY-radius-1;
      if(powers.catch){
        ball.held=true;ball.offset=clamp(ball.x-x,-paddleWidth/2+radius,paddleWidth/2-radius);
        ball.trail=[];
      }else setVelocity(ball,Math.abs(ratio)<.10?(ball.vx<0?-1:1)*.10:ratio);
      rebound=.12;reboundX=ball.x;
      tone(235+Math.abs(ratio)*100,.08,"triangle",130);
    }
    if(ball.y+radius>=paddleY&&ball.vy>0)ball.paddlePassed=true;
    if(ball.y+radius<paddleY)ball.paddlePassed=false;
    if(powers.shield&&ball.vy>0&&oldY<=H-8&&ball.y+radius>=H-8){
      ball.y=H-8-radius;ball.vy=-Math.abs(ball.vy);ball.combo=0;
      tone(345,.10,"sine",730);
    }
    if(ball.y>H+radius)return false;
    ball.warpDelay=Math.max(0,(ball.warpDelay??0)-dt);
    if(!ball.held&&ball.warpDelay===0){
      const entry=portals.findIndex(portal=>(ball.x-portal.x)**2+(ball.y-portal.y)**2<15**2);
      if(entry>=0){
        const exit=portals[1-entry];
        const velocity=Math.hypot(ball.vx,ball.vy)||1;
        ball.x=exit.x+ball.vx*21/velocity;ball.y=exit.y+ball.vy*21/velocity;
        ball.warpDelay=.52;ball.trail=[];
        tone(510,.12,"sine",920,.05);
        return true;
      }
    }
    if(!ball.held)hitBrick(ball,oldX,oldY);
    if(!ball.held){ball.trail.unshift({x:oldX,y:oldY});if(ball.trail.length>12)ball.trail.pop();}
    return true;
  }
  function update(dt) {
    for(const kind of Object.keys(powers)){
      powers[kind]-=dt;
      if(powers[kind]<=0)delete powers[kind];
    }
    stageTime+=dt;pulse=Math.max(0,pulse-dt);shake=Math.max(0,shake-dt);
    shotDelay=Math.max(0,shotDelay-dt);recentTime=Math.max(0,recentTime-dt);
    rebound=Math.max(0,rebound-dt);refraction=Math.max(0,refraction-dt);
    for(const b of bricks){
      if(b.hit>0)b.hit=Math.max(0,b.hit-dt);
      if(b.slide)b.x=b.homeX+(1-Math.cos(stageTime*2.35+b.homeX*.1))*b.slide/2;
    }
    for(const p of sparks){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=160*dt;p.life-=dt;}
    sparks=sparks.filter(p=>p.life>0);
    blasts=blasts.filter(blast=>(blast.life-=dt)>0);
    if(remaining===0){if(!blasts.length)advance();return;}
    paddleWidth=baseWidth*(powers.wide?1.58:powers.shrink?.56:1);
    const direction=Number(keys.has("ArrowRight"))-Number(keys.has("ArrowLeft"));
    x=clamp(x+direction*365*dt*(powers.reverse?-1:1),paddleWidth/2,W-paddleWidth/2);
    for(const drop of drops){
      drop.y+=125*dt;
      if(Math.abs(drop.y-paddleY)<12&&Math.abs(drop.x-x)<paddleWidth/2+6){
        givePickup(drop.pickup);drop.y=H+30;
      }
    }
    drops=drops.filter(drop=>drop.y<H+14);
    if(keys.has("Space")||touchFire)shoot();
    shots=shots.filter(shot=>{
      const before=shot.y;
      shot.y-=580*dt;
      const brick=bricks.find(b=>shot.x>=b.x&&shot.x<=b.x+b.w&&before>=b.y&&shot.y<=b.y+b.h);
      if(brick){damageBrick(brick);return false;}
      return shot.y>-10;
    });
    radius=powers.large?12:normalRadius;
    balls=balls.filter(ball=>moveBall(ball,dt));
    if(balls.length===0&&remaining>0)lose();
  }
  // 네온 도시: 이미지 없이 건물 실루엣, 창문 불빛, 네온 도로선을 그린다.
  function drawNeonCity(g){
    for(let i=0;i<24;i++){
      const w=20+(i*37)%22,h=70+(i*71)%170,x=i*(W/23)-12,y=H-150-h;
      const shade=g.createLinearGradient(0,y,0,y+h);
      shade.addColorStop(0,"#0c1d3d");shade.addColorStop(1,"#050b1c");
      g.fillStyle=shade;g.fillRect(x,y,w,h);
      g.strokeStyle=theme.colors[i%5]+"4d";g.lineWidth=1;g.strokeRect(x+.5,y+.5,w-1,h-1);
      for(let wy=y+9;wy<y+h-10;wy+=12)for(let wx=x+4;wx<x+w-5;wx+=6){
        if((Math.round(wx)*5+Math.round(wy)*7)%4===0){g.fillStyle=theme.colors[(i+Math.round(wx))%5]+"b0";g.fillRect(wx,wy,2,3);}
      }
    }
    g.lineWidth=2;
    for(let i=0;i<4;i++){
      g.strokeStyle=theme.colors[i%5]+"70";
      g.beginPath();g.moveTo(0,H-130+i*16);g.lineTo(W,H-130+i*16);g.stroke();
    }
  }
  // 네온 벽돌 장식: 테두리 빛과 글리프 한 줄
  function neonGlint(g,x,y,w,h,tint){
    const color=theme.colors[tint]||theme.colors[0];
    g.strokeStyle="#ffffff5c";g.lineWidth=1;
    g.strokeRect(x+3.5,y+3.5,w-7,h-7);
    g.fillStyle=color+"d0";g.fillRect(x+w*.16,y+h*.5-1,w*.3,2);
    g.fillRect(x+w*.58,y+h*.5-1,w*.14,2);
  }
  // 네온 패들 장식: 아래 가장자리 선과 가운데 반짝임
  function neonPaddleTrim(g,x,y,w,h){
    g.strokeStyle=theme.edge+"cc";g.lineWidth=1.5;
    g.beginPath();g.moveTo(x+6,y+h-1);g.lineTo(x+w-6,y+h-1);g.stroke();
    g.fillStyle="#ffffffb0";g.fillRect(x+w*.5-6,y+2,12,2);
  }
  function buildBackdrop(){
    const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
    const g=canvas.getContext("2d"),type=themes.indexOf(theme);
    const glow=g.createRadialGradient(W*.45,H*.41,5,W*.55,H*.47,400);
    glow.addColorStop(0,theme.sky);glow.addColorStop(1,theme.floor);
    g.fillStyle=glow;g.fillRect(0,0,W,H);
    g.strokeStyle=theme.edge+"32";g.fillStyle=theme.edge+"1d";g.lineWidth=1;
    if(type===0){
      for(let i=-7;i<=7;i++){
        g.beginPath();g.moveTo(W/2+i*13,345);g.lineTo(W/2+i*65,H);g.stroke();
        g.fillRect(i*42+10,322+(i*i*23)%61,24,72);
      }
      for(let i=0;i<10;i++)g.strokeRect(0,345+i*i*2,W,0);
    }else if(type===1||type===2||type===3){
      g.fillStyle=theme.edge+(type===1?"35":"24");
      const jump=type===1?9:type===2?6:19;
      for(let y=12;y<H;y+=jump)for(let x=10;x<W;x+=jump){
        if(type===1&&(x*13+y*7)%17!==0)continue;
        g.fillRect(x,y,type===3?2:1,type===3?2:1);
      }
    }else if(type===4){
      for(let row=0;row<6;row++)for(let col=0;col<5;col++){
        const x=col*91+5,y=row*99+14;
        g.strokeRect(x,y,80,79);g.fillRect(x+3,y+3,5,5);g.fillRect(x+72,y+71,5,5);
      }
    }else if(type===5||type===6){
      for(let i=0;i<15;i++){
        const x=(i*83+17)%W,y=(i*101+153)%H;
        g.strokeStyle=theme.edge+(type===6?"3a":"31");g.beginPath();
        g.moveTo(x-17,y+38);g.lineTo(x,y-29);g.lineTo(x+11,y+3);g.lineTo(x+29,y+13);g.stroke();
        if(type===5){g.closePath();g.fill();}
      }
    }else{
      for(let i=0;i<100;i++)g.fillRect((i*1297)%W,(i*i*307+17)%H,i%9===0?2:1,i%9===0?2:1);
      g.beginPath();g.ellipse(W*.77,H*.72,109,78,-.48,0,Math.PI*2);g.fill();g.stroke();
      g.beginPath();g.ellipse(W*.77,H*.72,146,26,-.43,0,Math.PI*2);g.stroke();
    }
    if(type===0)drawNeonCity(g);
    g.strokeStyle=theme.edge+"66";g.strokeRect(5,5,W-10,H-10);
    return canvas;
  }
  function draw(){
    ctx.drawImage(backdrop,0,0);
    metric("objective",remaining);
    metric("skill-value",skill+"%");
    skillButton.disabled=skill<100||game.mode!=="playing";
    ctx.save();
    if(shake>0&&!prefersStill.matches)ctx.translate(Math.sin(shake*225)*shake*15,0);
    const statuses=gear.filter(({kind})=>powers[kind])
      .map(({kind,label})=>label+" "+Math.ceil(powers[kind])+"초");
    if(balls.length>1)statuses.unshift("공 "+balls.length+"개");
    if(recentTime>0)statuses.unshift(recent);
    metric("power-status",statuses.join("  ·  ")||"◇ 굴절 · 주황색 폭탄 · 회색 금속은 파괴 불가");
    ctx.save();ctx.textAlign="left";ctx.font="700 13px system-ui";
    ctx.fillStyle=theme.light?theme.edge:"#e0f1f1";ctx.fillText(theme.name,17,25);ctx.restore();
    ctx.lineWidth=1;
    for(const b of bricks){
      ctx.save();
      if(b.hit>0)ctx.translate(Math.sin(b.hit*175)*Math.min(2,b.hit*17),0);
      const color=b.solid?"#8c9cad":b.bomb?"#ff754a":theme.colors[b.tint];
      ctx.fillStyle="#030713";ctx.beginPath();ctx.roundRect(b.x+1,b.y+2,b.w,b.h,3);ctx.fill();
      const glass=ctx.createLinearGradient(0,b.y,0,b.y+b.h);
      glass.addColorStop(0,color);glass.addColorStop(.19,b.solid?"#b6c1cb":"#e9fbff");
      glass.addColorStop(.27,b.hp<b.max?color+"a8":color);
      glass.addColorStop(.78,b.solid?"#3b4653":color+"75");glass.addColorStop(1,"#14243d");
      ctx.fillStyle=glass;ctx.strokeStyle=color+"99";
      const type=themes.indexOf(theme),corner=type===1||type===2||type===4?0:type===3?5:3;
      if(type===0&&!b.solid){ctx.shadowColor=color;ctx.shadowBlur=4;}
      ctx.beginPath();ctx.roundRect(b.x,b.y,b.w,b.h,corner);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
      if(!b.solid){
        ctx.strokeStyle=theme.edge+"72";ctx.beginPath();
        if(type===1||type===2){ctx.moveTo(b.x+2,b.y+b.h-3);ctx.lineTo(b.x+2,b.y+2);ctx.lineTo(b.x+b.w-2,b.y+2);}
        if(type===4){ctx.moveTo(b.x+3,b.y+3);ctx.lineTo(b.x+b.w-3,b.y+3);ctx.rect(b.x+3,b.y+b.h-5,2,2);ctx.rect(b.x+b.w-5,b.y+b.h-5,2,2);}
        if(type===5||type===6){ctx.moveTo(b.x+4,b.y+b.h-2);ctx.lineTo(b.x+10,b.y+2);ctx.lineTo(b.x+b.w-4,b.y+2);}
        if(type===7){ctx.moveTo(b.x+8,b.y+b.h-3);ctx.quadraticCurveTo(b.x+12,b.y-1,b.x+b.w-3,b.y+4);}
        ctx.stroke();
      }
      ctx.fillStyle="#f5fcff36";ctx.beginPath();ctx.moveTo(b.x+5,b.y+4);ctx.lineTo(b.x+16,b.y+4);
      ctx.lineTo(b.x+11,b.y+b.h-3);ctx.lineTo(b.x+3,b.y+b.h-3);ctx.fill();
      if(type===0&&!b.solid)neonGlint(ctx,b.x,b.y,b.w,b.h,b.bomb?4:b.tint);
      if(b.solid){
        ctx.fillStyle="#ccd4df";
        for(const dx of [4,b.w-4])for(const dy of [4,b.h-4]){
          ctx.beginPath();ctx.arc(b.x+dx,b.y+dy,1.15,0,Math.PI*2);ctx.fill();
        }
      }
      if(b.bomb){
        ctx.strokeStyle="#ffe487cc";ctx.beginPath();
        for(const dx of [3,7,b.w-7,b.w-3]){
          ctx.moveTo(b.x+dx,b.y+b.h-2);ctx.lineTo(b.x+dx+2,b.y+b.h-5);
        }
        ctx.stroke();
        const x=b.x+b.w/2,y=b.y+b.h/2+1;
        ctx.fillStyle="#29151c";ctx.strokeStyle="#ffe8a4";
        ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(x+2,y-3);ctx.lineTo(x+4,y-6);ctx.lineTo(x+7,y-6);ctx.stroke();
      }
      if(b.prism){
        const x=b.x+b.w/2,y=b.y+b.h/2;
        ctx.fillStyle="#132745";ctx.strokeStyle="#fbf7b5";
        ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x+5,y);ctx.lineTo(x,y+5);ctx.lineTo(x-5,y);
        ctx.closePath();ctx.fill();ctx.stroke();
      }
      if(b.max>b.hp){
        ctx.strokeStyle="#f3ffffb0";ctx.beginPath();ctx.moveTo(b.x+b.w*.55,b.y+2);
        ctx.lineTo(b.x+b.w*.48,b.y+7);ctx.lineTo(b.x+b.w*.69,b.y+10);
        if(b.max-b.hp>=2){
          ctx.moveTo(b.x+b.w*.48,b.y+7);ctx.lineTo(b.x+3,b.y+10);
          ctx.moveTo(b.x+b.w*.69,b.y+10);ctx.lineTo(b.x+b.w-2,b.y+5);
        }
        ctx.stroke();
      }
      if(!b.solid&&b.max>1){ctx.fillStyle="#09182d";ctx.fillRect(b.x+4,b.y+10,b.hp*4,2);}
      if(b.hit>.067){
        ctx.globalAlpha=(b.hit-.067)/.053*.62;ctx.fillStyle="#fff";
        ctx.beginPath();ctx.roundRect(b.x,b.y,b.w,b.h,3);ctx.fill();
      }
      ctx.restore();
    }
    for(let index=0;index<portals.length;index++){
      const portal=portals[index],color=index===0?"#71f9e5":"#e799ff";
      ctx.save();ctx.shadowColor=color;ctx.shadowBlur=9;ctx.strokeStyle=color;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(portal.x,portal.y,14,0,Math.PI*2);ctx.stroke();
      ctx.globalAlpha=.48;ctx.beginPath();ctx.arc(portal.x,portal.y,9,stageTime*2,stageTime*2+4.7);ctx.stroke();ctx.restore();
    }
    if(pulse>0){
      const beam=ctx.createLinearGradient(x-66,0,x+66,0);
      beam.addColorStop(0,"#019fff00");beam.addColorStop(.5,"#b7fff2");beam.addColorStop(1,"#019fff00");
      ctx.globalAlpha=pulse/.38*.55;ctx.fillStyle=beam;ctx.fillRect(x-66,0,132,paddleY);ctx.globalAlpha=1;
    }
    for(const drop of drops){
      const {color,symbol}=drop.pickup;
      const glass=ctx.createRadialGradient(drop.x-3,drop.y-5,0,drop.x,drop.y,13);
      glass.addColorStop(0,"#f7ffff");glass.addColorStop(.35,color);glass.addColorStop(1,"#081320");
      ctx.save();ctx.shadowColor=color;ctx.shadowBlur=8;ctx.fillStyle=glass;ctx.strokeStyle=color;
      ctx.beginPath();ctx.roundRect(drop.x-10,drop.y-9,20,18,5);ctx.fill();ctx.stroke();
      ctx.shadowBlur=0;ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="800 13px system-ui";
      ctx.fillStyle="#0b1a29";ctx.fillText(symbol,drop.x,drop.y+.5);ctx.restore();
    }
    for(const blast of blasts){
      const fade=blast.life/.48, r=10+(1-fade)*BrickStages.blastRadius*1.15;
      const glow=ctx.createRadialGradient(blast.x,blast.y,0,blast.x,blast.y,r);
      glow.addColorStop(0,"#fff0c4");glow.addColorStop(.38,"#ffb04f");glow.addColorStop(1,"#ff692300");
      ctx.globalAlpha=fade*.66;ctx.fillStyle=glow;ctx.fillRect(blast.x-r,blast.y-r,r*2,r*2);
      ctx.strokeStyle="#ffe7a5";ctx.lineWidth=1+fade*3;
      ctx.beginPath();ctx.arc(blast.x,blast.y,r*.78,0,Math.PI*2);ctx.stroke();
    }
    for(const p of sparks){
      ctx.globalAlpha=p.life/.34;ctx.fillStyle=p.color;ctx.beginPath();ctx.moveTo(p.x,p.y);
      ctx.lineTo(p.x-p.vx*.047,p.y-p.vy*.035);ctx.lineTo(p.x+3,p.y+2);ctx.fill();
    }
    ctx.globalAlpha=1;
    const paddle=ctx.createLinearGradient(0,paddleY,0,paddleY+13);
    paddle.addColorStop(0,theme.edge);paddle.addColorStop(.29,theme.paddle);paddle.addColorStop(1,theme.floor);
    ctx.fillStyle=paddle;ctx.strokeStyle=theme.edge;
    ctx.beginPath();ctx.roundRect(x-paddleWidth/2,paddleY+Math.sin(rebound/.12*Math.PI)*2,paddleWidth,12,5);ctx.fill();ctx.stroke();
    ctx.fillStyle=theme.edge;
    ctx.fillRect(x-paddleWidth/2+5,paddleY+3,4,6);
    ctx.fillRect(x+paddleWidth/2-9,paddleY+3,4,6);
    ctx.fillStyle="#ffead5";ctx.fillRect(x-1.5,paddleY+4,3,4);
    if(theme===themes[0])neonPaddleTrim(ctx,x-paddleWidth/2,paddleY,paddleWidth,12);
    if(powers.gun||powers.catch){
      ctx.fillStyle=powers.gun?"#ff8d89":"#ffd380";
      for(const direction of [-1,1])ctx.fillRect(x+direction*(paddleWidth/2-6)-2,paddleY-5,4,7);
    }
    if(powers.shield){
      ctx.strokeStyle="#87f4ffc7";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(9,H-8);ctx.lineTo(W-9,H-8);ctx.stroke();
    }
    ctx.fillStyle="#ff9fb7";
    for(const shot of shots)ctx.fillRect(shot.x-1,shot.y,2,10);
    if(rebound>0){
      ctx.globalAlpha=rebound/.12;
      ctx.strokeStyle="#f8e2a099";ctx.beginPath();ctx.ellipse(reboundX,paddleY,11+(1-rebound/.12)*21,3,0,0,Math.PI*2);ctx.stroke();
      ctx.globalAlpha=1;
    }
    if(powers.fog){
      const fog=ctx.createLinearGradient(0,257,0,440);
      fog.addColorStop(0,"#c3d5ec00");fog.addColorStop(.48,"#c3d5ec55");fog.addColorStop(1,"#c3d5ec00");
      ctx.fillStyle=fog;ctx.fillRect(0,257,W,183);
    }
    const orbColor=powers.bomb?"#ff9748":powers.pierce?"#ff86ce":powers.large?"#ffb260":powers.slow?"#62edbb":refraction>0?"#ffe292":theme.orb;
    for(const ball of balls)drawBall(ball,orbColor);
    if(balls.some(ball=>ball.held)&&game.mode==="playing"){
      ctx.textAlign="center";ctx.font="14px system-ui";ctx.fillStyle="#a8cacc";ctx.fillText("스페이스 / 터치로 발사",W/2,518);
    }
    ctx.restore();
  }
  function drawBall(ball,orbColor){
    const {trail}=ball;
    const dim=powers.fog&&ball.y>282&&ball.y<425?.48:1;
    for(let i=trail.length-1;i>=0;i--){
      const point=trail[i];ctx.fillStyle=orbColor;ctx.globalAlpha=(1-i/12)*.25*dim;
      ctx.beginPath();ctx.arc(point.x,point.y,radius*(1-i/16),0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=dim;
    const rim=radius*1.9;
    const light=ctx.createRadialGradient(ball.x-radius*.36,ball.y-radius*.42,.5,ball.x,ball.y,rim);
    light.addColorStop(0,theme.light?orbColor:"#fffdf4");light.addColorStop(.22,theme.light?orbColor:"#f1fcff");light.addColorStop(.43,orbColor);
    light.addColorStop(.52,orbColor+"a0");light.addColorStop(1,orbColor+"00");
    ctx.fillStyle=light;ctx.beginPath();ctx.arc(ball.x,ball.y,rim,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#eeffffb4";ctx.lineWidth=1;ctx.beginPath();
    ctx.arc(ball.x,ball.y,radius*.84,-.2,1.48);ctx.stroke();
    ctx.globalAlpha=1;
  }
  let drag=null;
  function moveBy(start,dx){
    x=clamp(start+(powers.reverse?-dx:dx)*1.25,paddleWidth/2,W-paddleWidth/2);
    for(const ball of balls)if(ball.held)ball.x=x+ball.offset;
  }
  // 휴대폰 아래 '밀어서 움직이기' 줄에서 부름 (mobile.js)
  window.SYBrick={fire(on){touchFire=!!on;},gun(){return !!powers.gun;},begin(){return x;},move(start,dx){if(game.mode==="playing")moveBy(start,dx);},tap(){if(game.mode==="playing")launch();},width:W};
  skillButton.addEventListener("click",useSkill);
  game.attach({actionKeys:["KeyX"],levelCount:100,setup,respawn,update,draw,selected:()=>Number(select.value)||1,
    unlock(next){if(next>unlocked){unlocked=next;game.save("unlocked",next);options(next);}},
    press(key){if(key==="Space")launch();if(key==="KeyX")useSkill();},
    pointer(where,pressed,_y,phase){
      if(touchUI){   // 휴대폰: 손가락을 민 만큼만 막대가 움직임(손가락 밑으로 튀지 않음)
        if(phase==="down"){drag={from:where,start:x,moved:false};touchFire=true;return;}
        if(phase==="up"){touchFire=false;if(drag&&!drag.moved)launch();drag=null;return;}
        if(!drag)return;
        if(Math.abs(where-drag.from)>4)drag.moved=true;
        moveBy(drag.start,where-drag.from);return;
      }
      x=clamp(powers.reverse?W-where:where,paddleWidth/2,W-paddleWidth/2);
      for(const ball of balls)if(ball.held)ball.x=x+ball.offset;
      if(pressed)launch();
      if(phase==="down")touchFire=true;else if(phase==="up")touchFire=false;
    }
  });
  select.addEventListener("change", () => {
    if(game.mode!=="intro" && game.mode!=="over" && game.mode!=="win") select.value=String(game.level);
  });
})();
