"use strict";
const PineconeTower=(()=>{
  const TILE=48,COLUMNS=100,ROWS=12,WIDTH=TILE*COLUMNS,HEIGHT=TILE*ROWS;
  const GROUND=528,MIDDLE=432,TOP=336;
  const stages=[
    {name:"아침 이슬 숲길",colors:["#5a9e86","#1c5551","#143a42"],moss:"#8db65a"},
    {name:"덩굴 나무 다리",colors:["#60915a","#2c634d","#153f41"],moss:"#92b54f"},
    {name:"꿀벌의 단풍 협곡",colors:["#e69c59","#a75442","#572f3d"],moss:"#d89b48"},
    {name:"낡은 나무 요새",colors:["#87a78b","#456868","#223b43"],moss:"#92a66c"},
    {name:"안개 낀 반딧불 습지",colors:["#354d71","#183c55","#101f35"],moss:"#77b5a3"},
    {name:"모래바람 사막 협곡",colors:["#e8b479","#b47146","#65452c"],moss:"#c09b5a"},
    {name:"얼어붙은 설산 탑",colors:["#84c4df","#4b77ae","#263b64"],moss:"#b9e9ff"},
    {name:"세계수 정상",colors:["#ffba69","#a76a53","#48314a"],moss:"#e2b651"}
  ];
  const itemSets=[
    [["acorn",7,"ground"],["magnet",21,"middle"],["wings",56,"ground"]],
    [["wings",17,"middle"],["magnet",44,"middle"],["acorn",55,"ground"],["wings",79,"ground"]],
    [["acorn",7,"ground"],["magnet",33,"middle"],["shield",44,"middle"],["acorn",75,"ground"]],
    [["wings",17,"middle"],["acorn",31,"ground"],["frost",44,"middle"],["shield",65,"middle"],["poison",79,"ground"]],
    [["lantern",8,"ground"],["frost",31,"ground"],["lantern",65,"middle"],["acorn",64,"ground"],["poison",79,"ground"]],
    [["shield",7,"ground"],["acorn",31,"ground"],["wings",64,"ground"],["shield",79,"ground"]],
    [["frost",7,"ground"],["wings",17,"middle"],["acorn",40,"ground"],["frost",64,"ground"],["shield",79,"ground"]],
    [["acorn",7,"ground"],["wings",17,"middle"],["magnet",44,"middle"],["shield",90,"middle"],["acorn",92,"ground"]]
  ];
  const patrols=[
    ["beetle","beetle","beetle"],["beetle","beetle","hedgehog"],["beetle","hedgehog","beetle"],
    ["beetle","hedgehog","hedgehog"],["beetle","beetle","hedgehog"],["hedgehog","hedgehog","hedgehog"],
    ["beetle","beetle","hedgehog"],["hedgehog","beetle","hedgehog"]
  ];
  function makeMap(level){
    const theme=stages[level-1];
    const tilemap=Array.from({length:ROWS},()=>Array(COLUMNS).fill(""));
    const ladders=[],cones=[],items=[],enemies=[],resin=[],springs=[];
    const add=(from,to,row,type)=>{
      for(let col=from;col<=to;col++)tilemap[row][col]=type;
    };
    const ladder=(column,top,bottom)=>ladders.push({x:column*TILE+24,top,bottom});
    add(0,COLUMNS-1,11,level===7?"ice":"wood");
    for(const col of [19,42,67,86]){
      if(level>=2){
        tilemap[11][col]="";tilemap[11][col+1]="";
      }
    }
    const sections=[4,16,29,40,52,63,75,87];
    sections.forEach((col,index)=>{
      const span=7+(index+level)%3;
      add(col,col+span,9,"wood");
      add(col+2,col+span-1,7,level===7?"ice":"wood");
      ladder(col+1,MIDDLE,GROUND);
      ladder(col+span-1,TOP,MIDDLE);
      cones.push({x:(col+4)*TILE+24,y:(index%3===0?GROUND:index%3===1?MIDDLE:TOP)-25});
      if(index>=1&&index%2===0)
        enemies.push({type:patrols[level-1][index/2-1],x:(col+3)*TILE,y:MIDDLE-12,
          low:(col+1)*TILE,high:(col+span)*TILE,vx:72+level*10});
      if((level===5&&[2,4,5,7].includes(index))||([4,8].includes(level)&&index===5))
        enemies.push({type:"spider",x:(col+span-1)*TILE+24,y:TOP+16,low:TOP+12,high:MIDDLE-12,vx:62});
      if(index===1||index===5||index===7)
        cones.push({x:(col+3)*TILE+24,y:TOP-36,gold:true,hidden:index===5&&level===5,locked:index===5&&level>=4});
      if((level>=4&&index>=3)||(level===1&&index===5))
        tilemap[9][col+3]="rot";
      if(index===1||index===4||index===6)
        springs.push({x:(col+2)*TILE+24,y:GROUND});
      if([3,5].includes(level)&&index>=2&&index%2===1)
        resin.push({x:(col+1)*TILE,y:GROUND,w:82});
    });
    for(const [type,col,tier] of itemSets[level-1]){
      const y=tier==="middle"?MIDDLE:GROUND;
      items.push({type,x:col*TILE+24,y:y-21});
    }
    if(level===3){
      for(const col of [28,60,80])enemies.push({type:"bee",x:col*TILE,y:TOP-43,low:(col-1)*TILE,
        high:(col+3)*TILE,vx:94,next:1.2});
    }
    if([5,7,8].includes(level)){
      const boss=level===8;
      const low=WIDTH-(boss?9:12)*TILE,high=WIDTH-3*TILE;
      enemies.push({type:"owl",x:low+96,y:255,low,high,vx:72,boss,hp:boss?4:1,next:1.7,attack:0});
    }
    const platforms=tilemap.flatMap((row,y)=>row.flatMap((type,x)=>type?[{x:x*TILE,y:y*TILE,w:TILE,type}]:[]));
    return {theme,tilemap,platforms,ladders,cones,items,enemies,resin,springs,
      checkpoint:{x:WIDTH/2,y:GROUND},exit:{x:WIDTH-68,y:GROUND},
      wall:level>=4?{x:sections[5]*TILE+109,y:TOP-62,w:25,h:62}:null};
  }
  return {TILE,COLUMNS,ROWS,WIDTH,HEIGHT,GROUND,MIDDLE,TOP,stages,makeMap};
})();
if(typeof module!=="undefined")module.exports=PineconeTower;

if(typeof window!=="undefined")(()=>{
  const game=Arcade.create("SY Squirrel Tower Climb","일반 솔방울 8개를 모으면 자동으로 다음 스테이지로 이동합니다. 황금 솔방울 3개는 선택입니다. ↑↓로 덩굴을 타고 Space로 뛰며 Z로 도토리를 던집니다.");
  const {ctx,keys,W,H,clamp,tone,score,lose,advance,metric}=game;
  const {TILE,WIDTH,HEIGHT,GROUND,MIDDLE,TOP,makeMap}=PineconeTower;
  const gravity=1200,walk=240,jumpSpeed=520,climbSpeed=180,halfHit=14,hitHeight=36;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const total=8, maxAcorns=3, springNotes=[262,294,330,349,392,440,494,523];
  const powerDuration={wings:10,frost:5,magnet:8,lantern:24,poison:4,gold:6,fever:7};
  const results=document.getElementById("tower-result");
  const powerMeter=document.getElementById("tower-powers");
  const icons={wings:"✣",frost:"❄",magnet:"❧",lantern:"✦",shield:"◈",poison:"!",gold:"★",fever:"★"};
  let peakCombo,bounces,lastBounce,elevation,sapSlow,resultUntil=0;
  const fever=()=>powers.fever>0;
  const updraftX=18*TILE+24;
  let nextIcicle;
  const itemStyle={
    acorn:["도토리","#c88847","✸"],wings:["바람개비","#edc69a","✣"],frost:["얼음 이슬","#91e9ff","❄"],
    magnet:["자석 잎","#c6f087","↻"],lantern:["반딧불 랜턴","#ffd477","✦"],shield:["도토리 방패","#ffd98b","◆"],
    poison:["독버섯","#ca8af3","!"],gold:["황금 솔방울","#ffe364","★"]
  };
  let map,p,camera,finish,time,timer,powers,cones,items,enemies,platforms,standing,ladder,checkpoint,collected,gold;
  let texts=[],trail=[],shake=0;
  let combo,lastCollected,particles,shots,falling,rolls,acorns,resumeFrom,wall,shield,climbGrace,activeRock;
  const selectedStage=document.getElementById("tower-stage");
  let unlocked=clamp(Math.trunc(game.read("unlocked",1)),1,total);
  function stageChoices(selected){
    selectedStage.replaceChildren();
    for(let level=1;level<=unlocked;level++)selectedStage.add(new Option(level+"단계",String(level)));
    selectedStage.value=String(selected);
  }
  stageChoices(1);
  function setup(level){
    map=makeMap(level);time=0;timer=105;camera=0;checkpoint=false;finish=false;
    peakCombo=bounces=elevation=sapSlow=0;lastBounce=-10;
    cones=map.cones.slice();items=map.items.slice();enemies=map.enemies.slice();platforms=map.platforms;
    wall=map.wall;collected=gold=combo=0;lastCollected=-10;acorns=0;shield=false;
    particles=[];trail=[];texts=[];shake=0;rolls=[];activeRock=level===6?9:16;nextIcicle=6;falling=[];shots=[];powers={};
    respawn();selectedStage.value=String(level);
  }
  function respawn(){
    resumeFrom=checkpoint?map.checkpoint.x:62;
    p={x:resumeFrom,y:GROUND,vx:0,vy:0,face:1,airJump:false,buffer:0,grace:.10,immune:1.5,throwing:0,squash:0};
    standing=platformAt(resumeFrom,GROUND);
    ladder=null;climbGrace=0;
    camera=clamp(p.x-W*.35,0,WIDTH-W);
    if(timer<=0)timer=checkpoint?48:105;
  }
  function platformAt(x,y){
    return platforms.find(tile=>!tile.gone&&tile.y===y&&x>=tile.x-halfHit*.55&&x<=tile.x+tile.w+halfHit*.55);
  }
  function near(x,y,rx,ry){return Math.abs(x-p.x)<rx&&Math.abs(y-(p.y-18))<ry;}
  function jump(){
    p.buffer=.10;
    if(ladder){ladder=null;climbGrace=.20;p.grace=.10;}
  }
  function toss(){
    if(acorns<=0)return;
    acorns--;p.throwing=.20;
    shots.push({x:p.x+19*p.face,y:p.y-31,vx:p.face*475,vy:keys.has("ArrowUp")?-405:-95,life:1.3});
    tone(345,.1,"triangle",610);
  }
  function spark(x,y,color){particles.push({x,y,color,life:.52});}
  function popText(x,y,text,color){texts.push({x,y,text,color,life:.9});}
  function quake(amount){shake=Math.max(shake,amount);}
  function pickup(type){
    if(type==="acorn")acorns=maxAcorns;
    else if(type==="shield")shield=true;
    else powers[type]=powerDuration[type];
    tone(640,.12,"sine",980);
  }
  function contact(){
    if(p.immune>0||powers.gold||fever())return false;
    if(shield){shield=false;p.immune=1.5;spark(p.x,p.y-22,"#eaffaa");tone(400,.16,"triangle",675);return false;}
    lose();return true;
  }
  function movePlayer(dt){
    const horizontal=Number(keys.has("ArrowRight"))-Number(keys.has("ArrowLeft"));
    const direction=powers.poison?-horizontal:horizontal;
    const climb=Number(keys.has("ArrowDown"))-Number(keys.has("ArrowUp"));
    const sticky=standing&&map.resin.some(sap=>sap.y===p.y&&p.x>=sap.x&&p.x<=sap.x+sap.w);
    p.buffer=Math.max(0,p.buffer-dt);p.immune=Math.max(0,p.immune-dt);
    p.throwing=Math.max(0,p.throwing-dt);climbGrace=Math.max(0,climbGrace-dt);
    p.squash=Math.max(0,p.squash-dt);
    if(!ladder&&climb&&!climbGrace)
      ladder=map.ladders.find(l=>Math.abs(l.x-p.x)<=16&&p.y>=l.top-2&&p.y<=l.bottom+2&&
        (climb<0?p.y>l.top+1:p.y<l.bottom-1))??null;
    if(ladder&&direction){
      ladder=null;climbGrace=.18;standing=platformAt(p.x,p.y);p.grace=.10;
    }
    if(ladder){
      standing=null;p.x=ladder.x;p.vx=0;p.vy=0;p.airJump=false;
      p.y=clamp(p.y+climb*climbSpeed*dt,ladder.top,ladder.bottom);
      if((climb<0&&p.y===ladder.top)||(climb>0&&p.y===ladder.bottom)){
        standing=platformAt(p.x,p.y);ladder=null;
      }
      return false;
    }
    if(direction)p.face=direction;
    const speed=(sticky||sapSlow>0?110:walk)*(powers.poison?.77:1);
    const target=direction*speed;
    p.vx=standing?.type==="ice"?p.vx+(target-p.vx)*Math.min(1,3.7*dt):target;
    const previousX=p.x;
    p.x=clamp(p.x+p.vx*dt,halfHit,WIDTH-halfHit);
    if(wall&&p.y>wall.y+12&&p.y-hitHeight<wall.y+wall.h&&p.x+halfHit>wall.x&&p.x-halfHit<wall.x+wall.w)
      p.x=previousX<wall.x?wall.x-halfHit:wall.x+wall.w+halfHit;
    if(standing)standing=platformAt(p.x,p.y);
    p.grace=standing?.10:Math.max(0,p.grace-dt);
    if(p.buffer>0&&(p.grace>0||powers.wings&&!p.airJump)){
      p.airJump=p.grace===0;p.buffer=0;p.grace=0;standing=null;
      p.vy=-(sticky?285:jumpSpeed);
      spark(p.x,p.y-1,"#f9e2be");tone(300,.10,"triangle",560);
    }
    if(!standing){
      if(game.level===2&&powers.wings&&keys.has("ArrowUp")&&Math.abs(p.x-updraftX)<42&&p.y>TOP-70)
        p.vy=Math.min(p.vy,-295);
      const previousY=p.y;
      p.vy+=gravity*dt;
      if(keys.has("Space")&&p.vy>95)p.vy=Math.max(95,p.vy-1700*dt);
      p.y+=p.vy*dt;
      if(p.vy>=0){
        const landing=platforms.find(t=>!t.gone&&previousY<=t.y&&p.y>=t.y&&p.x+7>=t.x&&p.x-7<=t.x+t.w);
        if(landing){
          if(p.vy>310)spark(p.x,landing.y-1,"#d3c09b");
          if(p.vy>520)quake(2.2);
          if(p.vy>180){p.squash=Math.min(.16,p.vy/3000);}
          p.y=landing.y;p.vy=0;standing=landing;p.airJump=false;
        }
      }
      if(p.y>HEIGHT+36){lose();return true;}
    }
    if(standing&&map.springs.some(spring=>spring.y===p.y&&Math.abs(p.x-spring.x)<20)){
      bounces=time-lastBounce<4?Math.min(8,bounces+1):1;
      lastBounce=time;
      p.vy=-(820+14*(bounces-1));p.grace=0;standing=null;
      spark(p.x,p.y,"#ffb288");tone(springNotes[bounces-1],.16,"sine",springNotes[bounces-1]*1.4);
      if(bounces>=2)popText(p.x,p.y-44,"바운스 ×"+bounces,"#ffb288");
      if(bounces>=4)quake(bounces>=6?3:1.5);
    }
    if(standing?.type==="rot"&&standing.collapse===undefined)standing.collapse=1.2;
    return false;
  }
  function collectCones(dt){
    cones=cones.filter(item=>{
      if(item.hidden&&!powers.lantern||item.locked&&wall)return true;
      if(powers.magnet&&Math.hypot(p.x-item.x,p.y-18-item.y)<126){
        item.x+=(p.x-item.x)*Math.min(1,8*dt);
        item.y+=(p.y-18-item.y)*Math.min(1,8*dt);
      }
      if(!near(item.x,item.y,25,27))return true;
      if(item.gold){gold++;score(175);pickup("gold");popText(item.x,item.y-26,"★ +175","#ffdf63");quake(1.5);}
      else{
        collected++;combo=time-lastCollected<=3.5?combo+1:1;lastCollected=time;
        peakCombo=Math.max(peakCombo,combo);
        if(combo===5){pickup("fever");spark(p.x,p.y-20,"#fff06a");popText(p.x,p.y-50,"FEVER!","#fff06a");quake(3);}
        const pts=35*Math.min(8,2**(combo-1))*(fever()?2:1);score(pts);
        popText(item.x,item.y-22,(combo>1?combo+"콤보 ":"")+"+"+pts,combo>=5?"#fff06a":"#fff3c4");
        tone(620*2**(Math.min(7,combo-1)/12),.09,"sine",1080);
      }
      spark(item.x,item.y,item.gold?"#ffdf63":"#ffe7aa");
      return false;
    });
    items=items.filter(item=>{
      if(powers.magnet&&item.type==="acorn"&&Math.hypot(p.x-item.x,p.y-18-item.y)<126){
        item.x+=(p.x-item.x)*Math.min(1,8*dt);
        item.y+=(p.y-18-item.y)*Math.min(1,8*dt);
      }
      if(!near(item.x,item.y,23,27))return true;
      pickup(item.type);spark(item.x,item.y,itemStyle[item.type][1]);popText(item.x,item.y-22,itemStyle[item.type][0],itemStyle[item.type][1]);return false;
    });
  }
  function refillBossAcorns(boss){
    const arenaStart=boss.low-130;
    if(acorns>0||Math.abs(p.x-boss.x)>=530||
        items.some(item=>item.type==="acorn"&&item.x>=arenaStart&&item.x<=boss.high))return;
    items.push({type:"acorn",x:clamp(p.x-74,arenaStart,boss.high),y:GROUND-21});
  }
  function updateEnemies(dt){
    for(const e of enemies){
      if(e.stun>0){e.stun=Math.max(0,e.stun-dt);continue;}
      if(e.type==="spider"){
        e.y+=e.vx*dt*(1+.5*Math.sin(time*2.2+e.low*.05));
        if(e.y>e.high||e.y<e.low){e.y=clamp(e.y,e.low,e.high);e.vx=-e.vx;}
      }else{
        if(e.boss&&e.dive){
          const {x,y,endX,endY}=e.dive;
          if(e.dive.warning>0){e.dive.warning=Math.max(0,e.dive.warning-dt);continue;}
          e.dive.progress=Math.min(1,e.dive.progress+dt*(e.hp<=2?2.15:1.65));
          const t=e.dive.progress;
          e.x=x+(endX-x)*t;e.y=y+(endY-y)*t;
          if(t===1){
            e.dive=null;e.stun=1.15;e.next=1.2;
            const branch=platformAt(e.x,e.y+12);
            if(branch?.type==="rot"&&branch.collapse===undefined)branch.collapse=.22;
            spark(e.x,e.y+13,"#deb990");tone(148,.22,"triangle",76);
          }
          continue;
        }
        const patrol=e.type==="beetle"||e.type==="hedgehog";
        const pursuit=e.type==="hedgehog"&&Math.abs(p.y-13-e.y)<27&&Math.abs(p.x-e.x)<152;
        const charge=e.type==="beetle"&&Math.abs(p.x-e.x)<170&&Math.abs(p.y-e.y)<40;
        if(patrol&&!pursuit&&!charge){
          if(e.rest>0){
            e.rest-=dt;
            if(e.rest<=0&&Math.random()<.5)e.vx=-e.vx;
            continue;
          }
          e.walk=(e.walk||0)+Math.abs(e.vx)*dt;
          if(e.walk>=(e.stride||(e.stride=140+Math.random()*170))){
            e.walk=0;e.stride=0;
            e.rest=(.5+Math.random()*1.1)*(game.level>=5?.75:1);
            continue;
          }
        }
        e.charging=charge;
        if(pursuit||charge)e.vx=Math.sign(p.x-e.x||1)*Math.abs(e.vx);
        e.x+=e.vx*dt*(pursuit?1.8:charge?1.3:1);
        if(e.x>e.high||e.x<e.low){e.x=clamp(e.x,e.low,e.high);e.vx=-e.vx;}
        if(e.type==="bee"){
          e.y=TOP-43+Math.sin(time*5+e.low)*13;
          if(Math.abs(p.x-e.x)<190&&(e.next-=dt)<=0){
            e.next=2;
            falling.push({x:e.x,y:e.y+9,vx:0,vy:40,honey:true});
          }
        }
        if(e.type==="owl"&&Math.abs(p.x-e.x)<760){
          e.next-=dt;
          e.y+=(285+Math.sin(time*(e.boss&&e.hp<=2?3.5:2.4))*(e.boss?75:22)-e.y)*Math.min(1,5*dt);
          if(e.next<=0){
            if(e.boss&&++e.attack%3===0){
              const endY=p.y-12;
              e.dive={x:e.x,y:e.y,endX:clamp(p.x,e.low-170,e.high+64),endY,warning:.65,progress:0};
              tone(240,.17,"triangle",410);
              continue;
            }
            e.next=e.boss?(e.hp<=2?1.05:1.6):2.5;
            const aim=clamp((p.x-e.x)*.63,-160,160);
            for(const offset of (e.boss?[-72,0,72]:[0])){
              falling.push({x:e.x,y:e.y+10,vy:92,vx:aim+offset,feather:!!e.boss});
            }
            if(e.boss)refillBossAcorns(e);
          }
        }
      }
    }
    if(game.level===6&&time>activeRock){
      activeRock=time+8.2;
      rolls.push({x:clamp(p.x+440,280,WIDTH-5),y:GROUND-18,vx:-170});
    }
    if(game.level===7&&time>=nextIcicle){
      nextIcicle=time+3.1;
      falling.push({x:clamp(p.x+p.vx*.45,30,WIDTH-30),y:115,vx:0,vy:70,
        icicle:true,warning:.62});
    }
    for(const hazard of falling){
      if(hazard.warning>0){hazard.warning=Math.max(0,hazard.warning-dt);continue;}
      if(hazard.returns){
        const boss=enemies.find(e=>e.boss&&!e.defeated);
        if(!boss){hazard.done=true;continue;}
        const dx=boss.x-hazard.x,dy=boss.y-hazard.y,distance=Math.hypot(dx,dy);
        if(distance<=25){hazard.done=true;strikeBoss(boss);continue;}
        hazard.x+=dx/distance*555*dt;hazard.y+=dy/distance*555*dt;
      }else{
        hazard.x+=hazard.vx*dt;hazard.y+=(hazard.vy+=490*dt)*dt;
      }
    }
    falling=falling.filter(hazard=>!hazard.done&&hazard.y<HEIGHT+30);
    for(const roll of rolls)roll.x+=roll.vx*dt;
    rolls=rolls.filter(roll=>roll.x>0);
  }
  function hitEnemies(){
    for(const e of enemies){
      if(e.boss&&e.stun&&p.vy>110&&p.y<e.y-3&&p.y>e.y-45&&Math.abs(p.x-e.x)<34){
        strikeBoss(e);p.vy=-420;spark(e.x,e.y-18,"#ffed76");continue;
      }
      if(e.stun||!near(e.x,e.y,e.boss?37:25,e.boss?30:23))continue;
      if((powers.gold||fever())&&!e.boss){e.defeated=true;score(100);spark(e.x,e.y,"#ffd96a");popText(e.x,e.y-26,"+100","#ffd96a");continue;}
      if(p.vy>80&&p.y-e.y<10&&e.type==="beetle"){e.stun=3;p.vy=-350;score(50);popText(e.x,e.y-30,"+50 밟기","#c6f087");tone(390,.12,"triangle",635);continue;}
      if(!powers.frost&&contact())return true;
    }
    if(powers.frost)return false;
    const hazard=[...falling,...rolls].find(item=>!item.returns&&!item.warning&&near(item.x,item.y,24,24));
    if(!hazard)return false;
    if(hazard.honey){
      if(!powers.gold&&!fever()){
        sapSlow=1.5;spark(p.x,p.y-4,"#ffbf5c");
      }
      falling=falling.filter(item=>item!==hazard);
      return false;
    }
    if(shield&&hazard.feather&&!p.immune&&!powers.gold&&!fever()){
      contact();
      hazard.returns=true;
      return false;
    }
    return contact();
  }
  function strikeBoss(boss){
    boss.dive=null;boss.stun=.78;boss.next=Math.max(boss.next,.9);
    quake(6);
    if(--boss.hp<=0){boss.defeated=true;score(600);popText(boss.x,boss.y-72,"격파! +600","#ffe17a");}
    else popText(boss.x,boss.y-72,boss.hp===2?"2페이즈!":"명중!",boss.hp===2?"#ff7a5c":"#ffe17a");
    spark(boss.x,boss.y,"#ffd68e");
  }
  function update(dt){
    if(finish)return;
    time+=dt;sapSlow=Math.max(0,sapSlow-dt);timer=Math.max(0,timer-dt);
    shake=Math.max(0,shake-dt*2.4);texts=texts.filter(t=>(t.life-=dt)>0);trail=trail.filter(t=>(t.life-=dt)>0);
    for(const t of texts)t.y-=34*dt;
    if(timer===0){lose();return;}
    for(const key of Object.keys(powers)){
      powers[key]-=dt;
      if(powers[key]<=0)delete powers[key];
    }
    if(!powers.frost)for(const t of platforms){
      if(t.collapse===undefined||t.gone)continue;
      t.collapse-=dt;if(t.collapse<=0){t.gone=true;spark(t.x+24,t.y,"#b18d66");}
    }
    if(movePlayer(dt))return;
    if((fever()||powers.wings||powers.magnet)&&Math.abs(p.vx)+Math.abs(p.vy)>70)
      trail.push({x:p.x-p.face*8,y:p.y-22,color:fever()?`hsl(${(time*320)%360},100%,74%)`:powers.wings?"#fff1c9":"#c6f087",life:.36,max:.36});
    if(!checkpoint&&p.x>=map.checkpoint.x){checkpoint=true;spark(map.checkpoint.x,GROUND-55,"#ffdc7f");tone(560,.16,"sine",1080);}
    elevation+=(clamp((GROUND-p.y)/2,0,120)-elevation)*.09;
    camera+=(clamp(p.x-W*.35,0,WIDTH-W)-camera)*(1-.9**(dt*60));
    collectCones(dt);
    if(!powers.frost)updateEnemies(dt);
    for(const shot of shots){
      shot.life-=dt;shot.x+=shot.vx*dt;shot.y+=(shot.vy+=580*dt)*dt;
      if(wall&&shot.x>wall.x-6&&shot.x<wall.x+wall.w+6&&shot.y>=wall.y&&shot.y<=wall.y+wall.h){
        spark(wall.x,wall.y+24,"#d8c08c");wall=null;shot.life=0;
      }
      const target=enemies.find(e=>!e.defeated&&Math.abs(e.x-shot.x)<(e.boss?52:23)&&Math.abs(e.y-shot.y)<(e.boss?45:23));
      if(target&&shot.life>0){
        shot.life=0;target.stun=target.boss?.65:4;
        if(target.boss)strikeBoss(target);
        spark(target.x,target.y,"#ffd68e");tone(220,.12,"triangle",110);
      }
    }
    shots=shots.filter(shot=>shot.life>0&&shot.y<HEIGHT+20);
    if(hitEnemies())return;
    enemies=enemies.filter(enemy=>!enemy.defeated);
    particles=particles.filter(particle=>(particle.life-=dt)>0);
    if(doorOpen()){
      finish=true;score(Math.ceil(timer)*3+gold*100);
      const key="stars-"+game.level;
      game.save(key,Math.max(game.read(key,0),gold));
      const rank=gold===3&&timer>=45?"S":(gold>=2||timer>=45)?"A":"B";
      const fastKey="fast-"+game.level,best=game.read(fastKey,0),newRecord=!best||Math.ceil(time)<best;
      if(newRecord)game.save(fastKey,Math.ceil(time));
      quake(5);
      results.textContent="등급 "+rank+" · "+(newRecord?"새 최단 기록! ":"")+game.level+"스테이지 완료 · "+Math.ceil(time)+"초 · 최대 "+peakCombo+"콤보 · 별 "+gold+"/3";
      results.hidden=false;resultUntil=performance.now()+3900;
      advance();
    }
  }
  function doorOpen(){return collected===8&&!enemies.some(e=>e.boss);}
  function line(x,y,toX,toY,color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(toX,toY);ctx.stroke();
  }
  function oval(x,y,rx,ry,color,angle=0){
    ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);ctx.fill();
  }
  function path(points,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(...points[0]);
    for(const point of points.slice(1))ctx.lineTo(...point);
    ctx.closePath();ctx.fill();
  }
  function forest(){
    const [bright,shade,dark]=map.theme.colors;
    const sky=ctx.createLinearGradient(0,0,0,H);
    sky.addColorStop(0,bright);sky.addColorStop(.65,shade);sky.addColorStop(1,dark);
    ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    TowerArt.forest(ctx,camera,H,game.level,elevation);
    if(enemies.some(e=>e.boss&&e.hp<=2)){
      ctx.fillStyle="#44174b50";ctx.fillRect(0,0,W,H);
    }
    const motion=reduced.matches?0:time;
    for(let i=0;i<5;i++){
      const x=(120+i*208-camera*.26+Math.sin(motion*.43+i)*37+5000)%(W+220)-90;
      path([[x,0],[x+53,0],[x+177,H-70],[x+93,H-70]],bright+"1e");
    }
    weather(motion);
  }
  function weather(motion){
    const level=game.level, rain=level===4||level===5, snow=level===7, sand=level===6;
    const wrap=(n,span)=>((n%span)+span)%span;
    const layers=rain?[48,34]:snow?[45,31]:[26,16];
    ctx.save();
    for(let layer=0;layer<layers.length;layer++){
      const depth=layer===0?.27:.67, speed=layer===0?1:1.7;
      for(let i=0;i<layers[layer];i++){
        const seed=i*97+layer*329;
        const y=wrap(seed+motion*speed*(rain?215:snow?34:11)+elevation*depth,H+25)-12;
        const drift=rain?-75:snow?21:sand?-124:-15;
        const x=wrap(i*137+layer*421+motion*speed*drift-camera*depth+Math.sin(motion+i)*10,W+32)-16;
        if(rain){
          line(x,y,x-6*speed,y+16*speed,layer?"#b5dcf561":"#b5dcf535",layer?1.1:.7);
        }else if(sand){
          line(x,y,x-11*speed,y+2,layer?"#ffdb9b85":"#ffdb9b40",layer?1.2:.7);
        }else if(snow){
          oval(x,y,(i%5?1.3:2.7)*speed,(i%5?1.3:2.7)*speed,layer?"#f5fbffc2":"#d5f5ff68");
        }else if(i%5===0&&layer){
          oval(x,y,5,2.4,level===3?"#ffb055a0":"#c5d87982",motion*1.3+i);
        }else{
          const opacity=.22+.33*Math.abs(Math.sin(motion*1.3+i*2));
          ctx.globalAlpha=opacity;
          oval(x,y,i%7?1.3:2.7,i%7?1.3:2.7,"#ffeb9a");
          ctx.globalAlpha=1;
        }
      }
    }
    if(level===5){
      const fog=ctx.createLinearGradient(0,H*.57,0,H);
      fog.addColorStop(0,"#a5cee100");fog.addColorStop(.77,"#b7d9e52e");fog.addColorStop(1,"#b7d9e508");
      ctx.fillStyle=fog;ctx.fillRect(0,H*.57,W,H*.43);
      for(let i=0;i<4;i++){
        const x=wrap(i*313-camera*.28-motion*22,W+210)-105;
        oval(x,H*.77+i*20,116,12,"#a9d1df1c");
      }
    }
    ctx.restore();
  }
  function drawPlatform(t){
    const offset=t.collapse>0&&!reduced.matches?Math.sin(t.collapse*65)*2:0;
    const x=t.x+offset,y=t.y;
    if(t.type!=="ice"&&TowerArt[t.type](ctx,x-1,y-1,t.w+2,26))return;
    ctx.fillStyle=t.type==="ice"?"#537f9e":"#624a3d";ctx.fillRect(x,y,t.w,25);
    ctx.fillStyle=t.type==="ice"?"#a8e8ed":t.type==="rot"?"#987560":"#aa8762";ctx.fillRect(x,y+5,t.w,11);
    ctx.fillStyle=map.theme.moss;ctx.fillRect(x,y,t.w,5);
    line(x+8,y+17,x+38,y+14,"#302c3375",1);
    if(t.type==="rot"){line(x+27,y+2,x+18,y+15,"#322327",2);line(x+18,y+15,x+26,y+23,"#322327",2);}
  }
  function drawCone(item){
    const y=item.y+Math.sin(time*2.6+item.x)*2;
    if(item.gold){
      const glow=ctx.createRadialGradient(item.x,y,3,item.x,y,27);
      glow.addColorStop(0,"#ffdb6690");glow.addColorStop(1,"#ffd03300");
      ctx.fillStyle=glow;ctx.fillRect(item.x-27,y-27,54,54);
    }
    if(TowerArt[item.gold?"gold":"cone"](ctx,item.x-(item.gold?18:12),y-14,item.gold?36:24,28))return;
    for(let i=0;i<5;i++){
      const r=[5,7,9,8,6][i];
      oval(item.x+(i%2?1:-1),y-9+i*4,r,3.6,item.gold?(i%2?"#ffc54e":"#e18b29"):(i%2?"#d89858":"#995a39"),-.15);
      oval(item.x+(i%2?2:0),y-10+i*4,r*.52,1.1,item.gold?"#fff4a4":"#efd29d",-.15);
    }
  }
  function drawItem(item){
    const [,color,symbol]=itemStyle[item.type],y=item.y+Math.sin(time*4+item.x)*3;
    if(TowerArt[item.type](ctx,item.x-14,y-14,28,28))return;
    oval(item.x,y,12,12,"#13272ae9");oval(item.x,y,9,9,color);
    ctx.fillStyle="#203433";ctx.font="bold 12px system-ui";ctx.textAlign="center";ctx.fillText(symbol,item.x,y+4);
  }
  function drawSquirrel(){
    ctx.save();ctx.translate(p.x,p.y-20);
    const movingNow=Math.abs(p.vx)>20&&standing&&!ladder;
    const airborne=!standing&&!ladder;
    const squashAmt=p.squash>0?p.squash:0;
    const stretchY=airborne?clamp(-p.vy/2600,0,.1):0;
    const breath=!movingNow&&!airborne&&!ladder?Math.sin(time*3.1)*.018:0;
    const bounce=movingNow?-Math.abs(Math.sin(time*18))*1.6:0;
    ctx.translate(0,bounce);
    ctx.rotate(movingNow?clamp(p.vx/walk,-1,1)*.07:airborne?clamp(p.vy/2400,-.08,.08)*p.face:0);
    ctx.scale(p.face*(1+squashAmt*.9),1-squashAmt*1.1+stretchY+breath);
    if(fever())oval(0,0,31,31,`hsla(${(time*240)%360},100%,70%,.34)`);
    if(powers.gold||fever()||shield||powers.magnet){oval(0,0,27,27,powers.gold||fever()?"#ffdf4659":shield?"#e0f5ff48":"#baf57432");}
    if(p.immune>0&&!reduced.matches)ctx.globalAlpha=.48+.52*Math.abs(Math.cos(p.immune*19));
    const moving=Math.abs(p.vx)>20;
    const pose=p.immune>1.24&&p.x>resumeFrom+12?"hurt":p.throwing>0?"throw":ladder?"climb":
      !standing?"jump":moving?(Math.floor(time*11)%2?"run1":"run2"):"idle";
    const sizes={idle:41,run1:53,run2:59,jump:47,climb:40,throw:53,hurt:49};
    const w=sizes[pose];
    if(TowerArt[pose](ctx,-w*.54,-24,w,44)){
      if(acorns>0){oval(8,-2,3+acorns,3+acorns*.42,"#f6ba7e");}
      if(powers.wings){
        ctx.save();ctx.translate(0,-27);ctx.rotate(reduced.matches?0:time*12);
        TowerArt.wings(ctx,-9,-9,18,18);ctx.restore();
      }
      ctx.restore();return;
    }
    const stride=Math.abs(p.vx)>20&&!ladder?Math.sin(time*18)*4:0;
    if(p.throwing>0)line(7,4,22,0,"#d18450",5);
    oval(-13,-3,7,16,"#9b492e",-.44);oval(-20,-9,7,11,"#d37a43",-.54);oval(-19,-11,4,8,"#f29f59",-.57);
    oval(1,4,10,15,"#cf7947",-.23);oval(4,6,6,10,"#ffdbad",-.20);
    oval(7,-10,11,9,"#de8b54",-.28);oval(4,-18,3,6,"#aa5941",-.34);
    oval(13,-8,6,4,"#ffdaab");oval(11,-12,2,2,"#1a2529");oval(18,-9,2,1.8,"#4b3533");
    oval(-2+stride,16,6,3,"#9f5839");oval(9-stride,16,6,3,"#9f5839");
    ctx.restore();
  }
  function drawEnemy(e){
    if(e.type==="bee"){
      const wing=reduced.matches||powers.frost||e.stun?4:4+3*Math.abs(Math.sin(time*37));
      oval(e.x-5,e.y-8,9,wing,"#e5f8ffcf",-.42);
      oval(e.x+3,e.y-9,8,wing,"#d2edffdc",.37);
      oval(e.x,e.y,13,7,powers.frost?"#a4eaff":"#f7bb48");
      for(const stripe of [-6,0,5])oval(e.x+stripe,e.y,1.7,6,"#674439");
      oval(e.x+9,e.y-2,2.2,2.1,"#171b20");
      return;
    }
    const frozen=powers.frost||e.stun>0;
    const type=e.type==="beetle"&&e.stun>0?"stunned":e.type;
    const w=e.boss?120:type==="owl"?64:type==="hedgehog"?47:type==="spider"?39:42;
    const h=e.boss?61:type==="owl"?34:type==="spider"?39:29;
    ctx.save();
    ctx.translate(e.x,e.y);
    if(type!=="owl"&&type!=="spider"&&e.vx<0)ctx.scale(-1,1);
    const rendered=TowerArt[type](ctx,-w/2,-h+13,w,h);
    ctx.restore();
    if(rendered){
      if(type==="spider")line(e.x,TOP,e.x,e.y-22,"#d4ddd17f",1);
      if(powers.frost){ctx.save();ctx.globalAlpha=.53;TowerArt.ice(ctx,e.x-23,e.y-24,46,42);ctx.restore();}
      if(e.boss){
        if(e.hp<=2&&!e.stun){oval(e.x-7,e.y-8,2.5,2.5,"#ff563c");oval(e.x+7,e.y-8,2.5,2.5,"#ff563c");}
        if(e.stun){
          for(let i=0;i<3;i++){
            const angle=time*7+Math.PI*2/3*i;
            oval(e.x+Math.cos(angle)*20,e.y-30+Math.sin(angle)*5,3,2,"#ffe17a");
          }
        }
        if(e.dive?.warning>0){
          const x=clamp(e.dive.endX,camera+22,camera+W-22);
          oval(x,88,13,13,"#ae3029");
          ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="bold 17px system-ui";ctx.fillText("!",x,94);
        }
        ctx.fillStyle="#372c3d";ctx.fillRect(e.x-31,e.y-53,62,5);
        ctx.fillStyle="#ff9b6d";ctx.fillRect(e.x-31,e.y-53,62*e.hp/4,5);
      }
      return;
    }
    if(e.type==="owl"){
      const flap=reduced.matches?0:Math.sin(time*8)*9;
      oval(e.x-27,e.y-5,31,11,"#8e543a",.39+flap*.018);oval(e.x+27,e.y-5,31,11,"#8e543a",-.39-flap*.018);
      oval(e.x,e.y,19,24,"#ae7250");oval(e.x,e.y-5,16,14,"#e2bc86");
      for(const side of [-1,1]){oval(e.x+6*side,e.y-8,5,5,"#ffd785");oval(e.x+6*side,e.y-8,2,2,"#2b2431");}
      if(e.boss){ctx.fillStyle="#372c3d";ctx.fillRect(e.x-31,e.y-39,62,5);ctx.fillStyle="#ff9b6d";ctx.fillRect(e.x-31,e.y-39,62*e.hp/4,5);}
    }else{
      if(e.type==="spider")line(e.x,TOP,e.x,e.y,"#d4ddd17f",1);
      const walking=!frozen&&!(e.rest>0)&&Math.abs(e.vx)>0;
      for(const side of [-1,1])for(let i=0;i<3;i++){
        const step=walking?Math.sin(time*(e.charging?22:14)+i*2.1+(side>0?Math.PI:0))*2.6:0;
        line(e.x-3,e.y+side*5,e.x+i*7-8,e.y+side*13+step,"#332c3c",2.6);
      }
      if(e.type==="hedgehog")path([[e.x-18,e.y+5],[e.x-14,e.y-10],[e.x-8,e.y-8],[e.x-4,e.y-17],
        [e.x+2,e.y-8],[e.x+8,e.y-12],[e.x+14,e.y+4]],"#755041");
      oval(e.x-4,e.y,13,8,e.type==="spider"?"#715c7a":e.type==="hedgehog"?"#a77a59":"#b4794c");
      oval(e.x+9,e.y+1,7,6,"#3f3446");
      oval(e.x+12,e.y,2,2,"#feecb2");
    }
    if(frozen){ctx.fillStyle=powers.frost?"#a4eaff5e":"#ffde827c";ctx.fillRect(e.x-20,e.y-16,40,34);}
  }
  function draw(){
    ctx.save();
    if(shake>0&&!reduced.matches)ctx.translate((Math.random()-.5)*shake*2.4,(Math.random()-.5)*shake*2.4);
    forest();
    if(game.level<=2||game.level===4)TowerArt.shrubs(ctx,camera,H,elevation);
    ctx.save();ctx.translate(-camera,-(HEIGHT-H));
    const visible=x=>x>=camera-85&&x<=camera+W+85;
    for(let i=0;i<platforms.length;i++){
      const tile=platforms[i],next=platforms[i+1];
      if(tile.gone)continue;
      const merge=tile.type==="wood"&&next?.type==="wood"&&tile.y===next.y&&tile.x+TILE===next.x;
      if(visible(tile.x)||merge&&visible(next.x))drawPlatform(merge?{...tile,w:TILE*2}:tile);
      if(merge)i++;
    }
    for(const l of map.ladders)if(visible(l.x)){
      if(TowerArt.vine(ctx,l.x-20,l.top,40,l.bottom-l.top))continue;
      line(l.x-9,l.top,l.x-9,l.bottom,"#654b3b",5);line(l.x+9,l.top,l.x+9,l.bottom,"#654b3b",5);
      for(let y=l.top+8;y<l.bottom;y+=13){line(l.x-9,y,l.x+9,y,"#ab925d",3);oval(l.x-8,y,6,2,map.theme.moss,-.4);}
    }
    for(const sap of map.resin)if(visible(sap.x)&&!TowerArt.resin(ctx,sap.x,sap.y-13,sap.w,18))oval(sap.x+sap.w/2,sap.y-2,sap.w/2,6,"#f4b048");
    if(game.level===2&&visible(updraftX)){
      for(let i=0;i<9;i++){
        const y=GROUND-(i*37+(reduced.matches?0:time*72))%270;
        const x=updraftX+Math.sin(y*.045)*31;
        line(x,y,x+9,y-7,"#e0ffcd95",2);
      }
    }
    for(const spring of map.springs)if(visible(spring.x)){
      if(TowerArt.spring(ctx,spring.x-20,spring.y-35,40,35))continue;
      oval(spring.x,spring.y-5,7,8,"#edcc9b");oval(spring.x,spring.y-13,19,8,"#f66d59");oval(spring.x-6,spring.y-16,3,2,"#fff1cf");
    }
    const flag=map.checkpoint;
    if(visible(flag.x)&&!(checkpoint&&TowerArt.flag(ctx,flag.x,flag.y-58,45,58))){
      line(flag.x,flag.y,flag.x,flag.y-56,"#e3c685",3);
      path([[flag.x,flag.y-56],[flag.x+30,flag.y-49],[flag.x,flag.y-34]],checkpoint?"#ffd26c":"#796962");
    }
    if(wall&&visible(wall.x)){
      ctx.fillStyle="#6b777d";ctx.fillRect(wall.x,wall.y,wall.w,wall.h);
      line(wall.x+15,wall.y,wall.x+7,wall.y+wall.h,"#372f39",3);
    }
    const exit=map.exit;
        if(visible(exit.x)){
      ctx.save();ctx.filter="brightness(.68)";
      const doorPainted=TowerArt.door(ctx,exit.x-34,exit.y-72,69,72);
      ctx.restore();
      if(!doorPainted){
      ctx.fillStyle=doorOpen()?"#ffcf64":"#685041";ctx.beginPath();ctx.roundRect(exit.x-26,exit.y-68,52,68,[24,24,2,2]);ctx.fill();
      ctx.fillStyle="#53392d";ctx.beginPath();ctx.roundRect(exit.x-19,exit.y-60,38,60,[17,17,1,1]);ctx.fill();
      line(exit.x,exit.y-56,exit.x,exit.y,doorOpen()?"#e5b659":"#3a2929",2);
      oval(exit.x-6,exit.y-20,2.5,2.5,"#d0a465");oval(exit.x+6,exit.y-20,2.5,2.5,"#d0a465");
      }
    }
    for(const item of cones)if(visible(item.x)&&(!item.hidden||powers.lantern)&&(!item.locked||!wall))drawCone(item);
    for(const item of items)if(visible(item.x))drawItem(item);
    for(const e of enemies)if(visible(e.x))drawEnemy(e);
    for(const shot of shots)if(visible(shot.x)&&!TowerArt.acorn(ctx,shot.x-8,shot.y-8,16,16))oval(shot.x,shot.y,7,6,"#e0a461");
    for(const h of [...falling,...rolls])if(visible(h.x)){
      if(h.honey){
        oval(h.x,h.y,5,9,"#ffae38");
        oval(h.x-1,h.y-3,1.4,2,"#ffefb1");
      }else if(h.icicle){
        if(h.warning>0){
          oval(h.x,h.y,11,11,"#a22d40");
          ctx.fillStyle="#fff";ctx.font="bold 14px system-ui";ctx.textAlign="center";ctx.fillText("!",h.x,h.y+5);
        }else{
          path([[h.x-8,h.y-14],[h.x+7,h.y-14],[h.x+1,h.y+17]],"#b2ebff");
          path([[h.x,h.y-13],[h.x+7,h.y-14],[h.x+1,h.y+17]],"#4595c9");
        }
      }else if(h.feather){
        path([[h.x-12,h.y+10],[h.x+1,h.y-9],[h.x+10,h.y-12],[h.x+5,h.y+1]],h.returns?"#ffee9a":"#e2b08a");
        line(h.x-10,h.y+10,h.x+7,h.y-9,"#935147",1.5);
      }else oval(h.x,h.y,13,7,"#a35d3a");
    }
    for(const f of particles){
      for(let i=0;i<7;i++){
        const r=5+(.52-f.life)*41;
        ctx.globalAlpha=f.life/.52;oval(f.x+Math.cos(i*.9)*r,f.y+Math.sin(i*.9)*r,2,2,f.color);
      }
    }
    for(const t of trail){ctx.globalAlpha=t.life/t.max*.8;oval(t.x,t.y,3+6*t.life/t.max,3+6*t.life/t.max,t.color);}
    ctx.globalAlpha=1;drawSquirrel();
    ctx.font="900 15px system-ui";ctx.textAlign="center";ctx.lineWidth=4;ctx.strokeStyle="#16222acc";
    for(const t of texts){ctx.globalAlpha=Math.min(1,t.life/.25);ctx.strokeText(t.text,t.x,t.y);ctx.fillStyle=t.color;ctx.fillText(t.text,t.x,t.y);}
    ctx.globalAlpha=1;ctx.restore();
    if(game.level===5){
      const vignette=ctx.createRadialGradient(p.x-camera,p.y-22-(HEIGHT-H),powers.lantern?143:64,
        p.x-camera,p.y-22-(HEIGHT-H),powers.lantern?355:210);
      vignette.addColorStop(0,"#10142a00");vignette.addColorStop(1,"#10142abb");
      ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
    }
    ctx.restore();
    if(resultUntil&&performance.now()>=resultUntil){results.hidden=true;resultUntil=0;}
    const active=[...Object.keys(powers),...(shield?["shield"]:[])];
    if(powerMeter.dataset.active!==active.join(",")){
      powerMeter.dataset.active=active.join(",");
      powerMeter.replaceChildren(...active.map(key=>{
        const elem=document.createElement("span");
        elem.dataset.power=key;elem.textContent=icons[key];
        return elem;
      }));
    }
    for(const elem of powerMeter.children){
      const key=elem.dataset.power, remaining=key==="shield"?1:powers[key]/powerDuration[key];
      elem.style.setProperty("--remaining",remaining);
      elem.title=key==="shield"?"도토리 방패 1회":(itemStyle[key]?.[0]??"황금 피버")+" "+Math.ceil(powers[key])+"초";
    }
    metric("objective",collected+"/8");
    metric("tower-clock",Math.floor(timer/60)+":"+String(Math.floor(timer%60)).padStart(2,"0"));
    metric("tower-acorns",acorns);
    metric("tower-stars",gold+"/3");
    metric("tower-name",map.theme.name);
    if(!finish){
      const status=Object.keys(powers).map(key=>(itemStyle[key]?.[0]??"황금 피버")+" "+Math.ceil(powers[key])+"초");
      if(shield)status.unshift("방패 1회");
      if(sapSlow>0)status.unshift("벌꿀 감속");
      if(combo>1&&time-lastCollected<=3.5)status.unshift(combo+" 콤보");
      metric("tower-effects",status.join(" · ")||(doorOpen()?"황금 출구가 열렸습니다":checkpoint?"체크포인트 저장":"솔방울 8개를 모으세요"));
    }
  }
  game.attach({brandIntro:true,simulationStep:1/60,actionKeys:["KeyZ"],levelCount:total,setup,respawn,update,draw,
    selected:()=>Number(selectedStage.value)||1,
    unlock(next){if(next>unlocked){unlocked=next;game.save("unlocked",next);stageChoices(next);}},
    press(key){if(key==="Space")jump();if(key==="KeyZ")toss();}});
})();
