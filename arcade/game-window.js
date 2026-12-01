"use strict";

(() => {
  if(new URL(location.href).searchParams.has("window"))document.documentElement.classList.add("window-mode");
const en=document.documentElement.lang==="en";
  const main=document.querySelector("main"), header=main.querySelector("header");
  const tools=document.createElement("div");
  tools.className="game-window-tools";
  const full=document.createElement("button");
  full.type="button";full.textContent=en?"Fullscreen":"전체 화면";
  full.hidden=!document.fullscreenEnabled;
  full.addEventListener("click",async()=>{
    try {
      if(document.fullscreenElement)await document.exitFullscreen();
      else await main.requestFullscreen();
      document.querySelector("#board")?.focus({preventScroll:true});
    } catch {
      full.textContent=en?"Use F11 for fullscreen":"F11로 전체 화면";
    }
  });
  document.addEventListener("fullscreenchange",()=>{
    full.textContent=document.fullscreenElement?(en?"Exit fullscreen":"전체 화면 닫기"):(en?"Fullscreen":"전체 화면");
  });
  const popup=document.createElement("button");
  popup.type="button";popup.textContent=en?"Window mode":"창 모드";
  const url=new URL(location.href);
  popup.hidden=url.searchParams.has("window");
  popup.addEventListener("click",()=>{
    url.searchParams.set("window","1");
    window.open(url.href,"_blank","popup,noopener,width=1060,height=755");
  });
  tools.append(popup);
  if(!document.getElementById("fullscreen"))tools.append(full);
  const sound=header.querySelector("#sound");
  if(sound)tools.prepend(sound);
  header.append(tools);
})();
