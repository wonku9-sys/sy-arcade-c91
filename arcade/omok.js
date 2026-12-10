"use strict";

(() => {
  const canvas=document.getElementById("board"),ctx=canvas.getContext("2d");
  const status=document.getElementById("turn"),select=document.getElementById("theme");
  const computer=document.getElementById("computer"),undo=document.getElementById("undo");
  // 캔버스 픽셀 수를 화면에 실제로 그려지는 크기 × 기기 배율에 맞춘다.
  // 판 좌표는 항상 480 기준으로 그리고, 픽셀 수만 화면 크기에 따라 바뀐다.
  function fit(){
    const shown=canvas.getBoundingClientRect().width||480;
    const pixels=Math.round(Math.min(2400,Math.max(480,shown*(window.devicePixelRatio||1))));
    if(canvas.width!==pixels){canvas.width=pixels;canvas.height=pixels;}
    const k=pixels/480;ctx.setTransform(k,0,0,k,0,0);
  }
  fit();
  window.addEventListener("resize",()=>{fit();draw();});
  const skins=[
    ["카야 원목","#c69359","#663c25"],["검정 무광과 금","#263039","#c9aa68"],
    ["사이버펑크 네온","#10182e","#42dff1"],["파스텔 크림","#f4e9d5","#9b806e"],
    ["한지와 먹","#f1efe5","#534f43"],["대리석과 황동","#efeee9","#b3a277"],
    ["카페 원목","#b98151","#67422d"],["홀로그램 유리","#294b58","#99dcda"],
    ["선 정원","#d8d4c3","#6b7458"],["16비트 픽셀","#c99165","#432d1f"],
    ["심해","#074653","#62c9cf"],["설계 도면","#214d82","#c3e5ff"],
    ["황동 기어","#96654c","#4a2d28"],["숲속 이끼","#858d6c","#485b38"],
    ["별자리","#151e43","#88b9df"],["바우하우스","#eae2cf","#24242b"],
    ["마카롱","#fad9e9","#ae5d83"],["점토","#d38e82","#714840"],
    ["용암과 흑요석","#392b32","#ef854d"],["봄 벚꽃","#f1cbb5","#aa6c67"]
  ];
  skins.forEach(([name],index)=>select.add(new Option(name,index)));
  const pad=20,step=440/14,size=15,axes=[[1,0],[0,1],[1,1],[1,-1]],R=step*0.46;   // 판을 가장자리까지 넓게
  const touchUI=matchMedia("(pointer:coarse)").matches;
  let thinking=false,preview=null;
  // 효과음: 돌 놓는 "탁", 이기면 짧은 축하음 (파일 없이 소리 합성)
  let audio=null;const soundBtn=document.getElementById("sound");
  const soundOn=()=>!soundBtn||soundBtn.getAttribute("aria-pressed")!=="false";
  function ac(){if(!audio)try{audio=new (window.AudioContext||window.webkitAudioContext)();}catch{}if(audio&&audio.state==="suspended")audio.resume();return audio;}
  function clack(soft){const a=ac();if(!a||!soundOn())return;const t=a.currentTime;
    const n=a.createBuffer(1,a.sampleRate*0.06,a.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,4);
    const src=a.createBufferSource();src.buffer=n;const bp=a.createBiquadFilter();bp.type="bandpass";bp.frequency.value=soft?1800:2400;bp.Q.value=1.4;
    const g=a.createGain();g.gain.setValueAtTime(soft?0.5:0.8,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.07);src.connect(bp).connect(g).connect(a.destination);src.start(t);
    const o=a.createOscillator(),og=a.createGain();o.frequency.setValueAtTime(210,t);o.frequency.exponentialRampToValueAtTime(90,t+0.08);og.gain.setValueAtTime(0.35,t);og.gain.exponentialRampToValueAtTime(0.001,t+0.1);o.connect(og).connect(a.destination);o.start(t);o.stop(t+0.12);}
  function fanfare(win){const a=ac();if(!a||!soundOn())return;const t=a.currentTime;(win?[523,659,784,1047]:[392,330,262]).forEach((f,i)=>{const o=a.createOscillator(),g=a.createGain();o.type="triangle";o.frequency.value=f;g.gain.setValueAtTime(0.0001,t+i*0.12);g.gain.exponentialRampToValueAtTime(0.25,t+i*0.12+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+i*0.12+0.35);o.connect(g).connect(a.destination);o.start(t+i*0.12);o.stop(t+i*0.12+0.4);});}
  if(soundBtn)soundBtn.addEventListener("click",()=>{const on=!soundOn();soundBtn.setAttribute("aria-pressed",String(on));soundBtn.textContent=on?"효과음 켜짐":"효과음 꺼짐";if(on)clack(true);});
  const board=new Uint8Array(size*size),moves=[];
  let winner=[],cursor=[7,7],drawingCursor=false;
  function get(x,y) {return x>=0&&x<size&&y>=0&&y<size?board[y*size+x]:-1;}
  function line(x,y,dx,dy,player) {
    let first=[x,y],last=[x,y],total=1;
    while(get(first[0]-dx,first[1]-dy)===player){first=[first[0]-dx,first[1]-dy];total++;}
    while(get(last[0]+dx,last[1]+dy)===player){last=[last[0]+dx,last[1]+dy];total++;}
    const open=Number(get(first[0]-dx,first[1]-dy)===0)+Number(get(last[0]+dx,last[1]+dy)===0);
    return {first,last,total,open};
  }
  function rate(x,y,player) {
    let value=0;
    for(const [dx,dy] of axes){
      const {total,open}=line(x,y,dx,dy,player);
      if(total>=5)return 10000;
      value+=open*total*total;
    }
    return value;
  }
  function place(x,y) {
    if(get(x,y)!==0||winner.length)return false;
    const player=moves.length%2+1;
    board[y*size+x]=player;moves.push([x,y]);
    for(const [dx,dy] of axes){
      const result=line(x,y,dx,dy,player);
      if(result.total>=5){winner=[result.first,result.last];break;}
    }
    return true;
  }
  function play(x,y) {
    if(thinking||!place(x,y))return;
    preview=null;clack(false);
    if(winner.length){draw();fanfare(true);return;}
    if(computer.checked&&moves.length<board.length){
      // 컴퓨터는 바로 두지 않고 잠깐 생각하는 척 (0.7~1.4초)
      thinking=true;draw();
      setTimeout(()=>{
        let best=-Infinity,move;
        for(let j=0;j<size;j++)for(let i=0;i<size;i++){
          if(get(i,j)!==0)continue;
          const value=12*rate(i,j,2)+11*rate(i,j,1)-Math.abs(i-7)-Math.abs(j-7)+Math.random()*0.8;
          if(value>best){best=value;move=[i,j];}
        }
        thinking=false;if(move&&moves.length){place(...move);clack(true);}
        draw();if(winner.length)fanfare(false);
      },700+Math.random()*700);
      return;
    }
    draw();
  }
  function ink(points,color,width=1) {
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  function dot(x,y,r,fill) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  }
  // 판 질감: 이미지 없이 결 무늬와 가장자리 그늘을 선으로 그린다.
  function paintBoard(base,grid) {
    ctx.fillStyle=base;ctx.fillRect(0,0,480,480);
    const shade=ctx.createRadialGradient(240,240,60,240,240,340);
    shade.addColorStop(0,"#ffffff10");shade.addColorStop(1,"#00000030");
    ctx.fillStyle=shade;ctx.fillRect(0,0,480,480);
    ctx.lineWidth=1;
    for(let i=0;i<46;i++){
      const y=6+i*10.4;
      ctx.strokeStyle=grid+"1c";ctx.beginPath();
      for(let x=0;x<=480;x+=16){
        const wave=Math.sin(x*0.021+i*0.7)*1.8+Math.sin(x*0.007+i)*2.4;
        if(x===0)ctx.moveTo(x,y+wave);else ctx.lineTo(x,y+wave);
      }
      ctx.stroke();
    }
  }
  // 바둑알: 그림자, 둥근 그라데이션, 가장자리 선, 반사광으로 그린다.
  // 광택 바둑알: 바닥 그림자 + 깊은 그라데이션 + 위쪽 강한 반사광 + 아래 테두리 빛
  function stone(px,py,black,alpha=1) {
    const r=R;ctx.save();ctx.globalAlpha=alpha;
    const sh=ctx.createRadialGradient(px+2,py+3.5,r*0.3,px+2,py+3.5,r*1.15);sh.addColorStop(0,"#0000005c");sh.addColorStop(1,"#00000000");
    ctx.fillStyle=sh;ctx.beginPath();ctx.arc(px+2,py+3.5,r*1.15,0,Math.PI*2);ctx.fill();
    const body=ctx.createRadialGradient(px-r*0.35,py-r*0.4,r*0.08,px,py,r);
    if(black){body.addColorStop(0,"#5d6a78");body.addColorStop(0.28,"#1d242c");body.addColorStop(0.85,"#05070a");body.addColorStop(1,"#000");}
    else{body.addColorStop(0,"#ffffff");body.addColorStop(0.5,"#f4f1ea");body.addColorStop(0.88,"#d6cfc2");body.addColorStop(1,"#b9b0a1");}
    ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fillStyle=body;ctx.fill();
    const rim=ctx.createLinearGradient(px,py-r,px,py+r);rim.addColorStop(0,"#00000000");rim.addColorStop(0.75,"#00000000");rim.addColorStop(1,black?"#7fa0c455":"#ffffff99");
    ctx.strokeStyle=rim;ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(px,py,r-0.7,0,Math.PI*2);ctx.stroke();
    const hi=ctx.createRadialGradient(px-r*0.38,py-r*0.45,0,px-r*0.38,py-r*0.45,r*0.55);hi.addColorStop(0,black?"#ffffffc0":"#ffffff");hi.addColorStop(0.35,black?"#ffffff40":"#ffffffaa");hi.addColorStop(1,"#ffffff00");
    ctx.fillStyle=hi;ctx.beginPath();ctx.ellipse(px-r*0.3,py-r*0.38,r*0.5,r*0.34,-0.55,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=black?"#ffffffd0":"#ffffff";ctx.beginPath();ctx.ellipse(px-r*0.42,py-r*0.5,r*0.13,r*0.08,-0.55,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function draw() {
    fit();
    const index=Number(select.value);
    const [,base,grid]=skins[index];
    paintBoard(base,grid);
    ctx.strokeStyle=grid;ctx.lineWidth=3;ctx.strokeRect(9,9,462,462);
    for(let i=0;i<size;i++){
      const edge=pad+i*step;
      ink([[edge,pad],[edge,480-pad]],grid);
      ink([[pad,edge],[480-pad,edge]],grid);
    }
    for(const x of [3,7,11])for(const y of [3,7,11])dot(pad+x*step,pad+y*step,2.7,grid);
    for(const [x,y] of moves){
      stone(pad+x*step,pad+y*step,get(x,y)===1);
    }
    if(moves.length){const [lx,ly]=moves[moves.length-1];dot(pad+lx*step,pad+ly*step,R*0.2,"#ff5a4a");}   // 마지막 수 표시
    if(preview&&!winner.length){stone(pad+preview[0]*step,pad+preview[1]*step,moves.length%2===0,0.5);
      ctx.strokeStyle="#ff9a5a";ctx.lineWidth=2;ctx.strokeRect(pad+preview[0]*step-R-2,pad+preview[1]*step-R-2,R*2+4,R*2+4);}
    if(winner.length)ink(winner.map(([x,y])=>[pad+x*step,pad+y*step]),"#ffb944",4);
    if(drawingCursor&&!winner.length){
      ctx.strokeStyle="#fb8965";ctx.lineWidth=2;ctx.strokeRect(pad+cursor[0]*step-R-1,pad+cursor[1]*step-R-1,R*2+2,R*2+2);
    }
    status.textContent=(winner.length?(moves.length%2?"흑돌 승리":"백돌 승리"):moves.length===board.length?
      "무승부":thinking?"컴퓨터가 생각 중…":preview?"한 번 더 누르면 여기에 둡니다":moves.length%2?"백돌 차례":"흑돌 차례")+" · "+moves.length+"수";
  }
  function reset(){moves.length=0;board.fill(0);winner=[];preview=null;thinking=false;draw();}
  document.getElementById("reset").addEventListener("click",reset);
  computer.addEventListener("change",reset);
  undo.addEventListener("click",()=>{
    if(thinking)return;
    const number=computer.checked&&moves.length%2===0?2:1;
    for(let i=0;i<number&&moves.length;i++){const [x,y]=moves.pop();board[y*size+x]=0;}
    winner=[];preview=null;draw();
  });
  select.addEventListener("change",draw);
  canvas.addEventListener("pointerdown",event=>{
    const rect=canvas.getBoundingClientRect();
    const coordinates=[(event.clientX-rect.left)*480/rect.width,(event.clientY-rect.top)*480/rect.height];
    const points=coordinates.map(value=>Math.round((value-pad)/step));
    drawingCursor=false;
    if(!points.every((point,i)=>point>=0&&point<size&&Math.abs(pad+point*step-coordinates[i])<=step*.5))return;
    ac();
    // 휴대폰: 처음 누르면 미리보기, 같은 자리를 한 번 더 누르면 둠 (잘못 누름 방지)
    if(touchUI&&!(preview&&preview[0]===points[0]&&preview[1]===points[1])){if(get(...points)===0&&!thinking&&!winner.length){preview=points;draw();}return;}
    play(...points);
  });
  canvas.addEventListener("keydown",event=>{
    const movement={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.code];
    if(movement){
      event.preventDefault();cursor=cursor.map((value,i)=>Math.min(14,Math.max(0,value+movement[i])));
      drawingCursor=true;draw();
    }else if(event.code==="Enter"||event.code==="Space"){event.preventDefault();play(...cursor);}
  });
  reset();
})();
