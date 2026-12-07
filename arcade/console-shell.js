/* 게임기 모양 화면: 화면 테두리(베젤), 위쪽 점수판, 아래쪽 조작 버튼, 메뉴 버튼과 메뉴 창.
 * 페이지 아래의 선택 상자 대신 게임기처럼 버튼과 메뉴로 조작합니다. 스크롤 없이 창 높이에 맞춥니다. */
"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const main = document.querySelector("main"), stage = main.querySelector(".stage"), meters = main.querySelector(".meters");
  if (!stage) return;
  const svg = (d, s = 24) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'), left: svg('<path d="M15 5l-7 7 7 7"/>', 30), right: svg('<path d="M9 5l7 7-7 7"/>', 30),
    up: svg('<path d="M5 15l7-7 7 7"/>', 28), down: svg('<path d="M5 9l7 7 7-7"/>', 24), pause: svg('<path d="M9 5v14M15 5v14"/>', 20),
  };

  // 게임기 몸체
  const con = document.createElement("div"); con.className = "console";
  const top = document.createElement("div"); top.className = "con-top";
  top.innerHTML = `<span class="con-logo">토리의 점프 러시</span>`;
  const menuBtn = document.createElement("button"); menuBtn.type = "button"; menuBtn.className = "con-icon"; menuBtn.setAttribute("aria-label", "메뉴"); menuBtn.innerHTML = I.menu;
  stage.before(con); con.append(top);
  if (meters) con.append(meters);
  const screen = document.createElement("div"); screen.className = "con-screen"; screen.append(stage); con.append(screen);

  // 조작 버튼: 누르고 있는 동안 키를 누른 것과 같음
  const pad = document.createElement("div"); pad.className = "con-pad";
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, key: code, bubbles: true }));
  const hold = (btn, code) => {
    let on = false;
    const press = e => { e.preventDefault(); if (on) return; on = true; btn.classList.add("on"); key(code, true); };
    const free = e => { if (!on) return; on = false; btn.classList.remove("on"); key(code, false); };
    btn.addEventListener("pointerdown", e => { btn.setPointerCapture?.(e.pointerId); press(e); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) btn.addEventListener(ev, free);
    btn.addEventListener("contextmenu", e => e.preventDefault());
  };
  const mk = (cls, html, label, code) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.innerHTML = html; b.setAttribute("aria-label", label); if (code) hold(b, code); return b; };
  const dir = document.createElement("div"); dir.className = "con-dir";
  dir.append(mk("con-btn", I.left, "왼쪽", "ArrowLeft"), mk("con-btn", I.right, "오른쪽", "ArrowRight"));
  const pauseBtn = mk("con-icon", I.pause, "일시정지"); pauseBtn.addEventListener("click", () => key("KeyP", true));   // 위쪽: 멈춤·메뉴
  const icons = document.createElement("div"); icons.className = "con-icons"; icons.append(pauseBtn, menuBtn); top.append(icons);
  const act = document.createElement("div"); act.className = "con-act";
  act.append(mk("con-btn con-a", I.up + "<span>점프</span>", "점프 · 급강하", "ArrowUp"), mk("con-btn con-b", "<span>펼치기</span>", "펼치기 · 상승", "Space"), mk("con-btn con-c", I.down, "감속", "ArrowDown"));
  pad.append(dir, act);
  con.append(pad);

  // 메뉴 창
  const menu = document.createElement("div"); menu.className = "con-menu"; menu.hidden = true;
  menu.innerHTML = `<div class="con-menu-box" role="dialog" aria-label="메뉴"><h2>메뉴</h2><div class="con-menu-list"></div></div>`;
  screen.append(menu);
  const list = menu.querySelector(".con-menu-list");
  const SEASONS = [["auto", "자동"], ["spring", "봄"], ["summer", "여름"], ["autumn", "가을"], ["winter", "겨울"]];
  function items() {
    const ss = $("season-select"), cs = $("character-select"), snd = $("sound");
    const season = SEASONS.find(([v]) => v === ss?.value)?.[1] || "자동";
    const pilotOk = cs && !cs.querySelector('option[value="pilot"]').disabled;
    const ch = cs?.value === "pilot" ? "다람쥐 파일럿" : "다람쥐 탐험가";
    return [
      ["계속하기", () => close(true)],
      ["처음부터", () => { close(false); const r = $("restart"); if (r) r.click(); else location.reload(); }],
      [`계절: ${season}`, () => { const i = SEASONS.findIndex(([v]) => v === ss.value); ss.value = SEASONS[(i + 1) % SEASONS.length][0]; ss.dispatchEvent(new Event("change")); }],
      [`캐릭터: ${ch}${pilotOk ? "" : " (파일럿은 높이 올라가면 열림)"}`, () => { if (!pilotOk) return; cs.value = cs.value === "pilot" ? "explorer" : "pilot"; cs.dispatchEvent(new Event("change")); render(); }],
      [snd && snd.getAttribute("aria-pressed") === "false" ? "효과음: 꺼짐" : "효과음: 켜짐", () => { snd?.click(); render(); }],
      [document.fullscreenElement ? "전체 화면 닫기" : "전체 화면", () => { (document.fullscreenElement ? document.exitFullscreen() : main.requestFullscreen()).catch(() => {}); close(false); }],
      ["아케이드로 나가기", () => { location.href = "index.html"; }],
    ];
  }
  function render() { list.replaceChildren(...items().map(([t, f]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.addEventListener("click", f); return b; })); }
  let pausedByMenu = false;
  function open() {
    const p = $("pause");
    if (p && !p.disabled && p.textContent.trim() === "일시정지") { key("KeyP", true); pausedByMenu = true; } else pausedByMenu = false;
    render(); menu.hidden = false; list.querySelector("button")?.focus();
  }
  function close(resume) { menu.hidden = true; if (resume && pausedByMenu) key("KeyP", true); pausedByMenu = false; $("board")?.focus({ preventScroll: true }); }
  menuBtn.addEventListener("click", open);
  menu.addEventListener("click", e => { if (e.target === menu) close(true); });
  window.addEventListener("keydown", e => { if (!menu.hidden && e.code === "Escape") { e.stopImmediatePropagation(); close(true); } }, true);

  // 화면 크기: 창 높이에 딱 맞게(스크롤 없음)
  const fit = () => {
    const r = screen.getBoundingClientRect(), below = pad.getBoundingClientRect().height + 58;   // 화면 테두리 여백·버튼 사이 간격·몸체 아래 여백·바깥 여백
    document.documentElement.style.setProperty("--stage-h", Math.max(240, Math.floor(window.innerHeight - r.top - below)) + "px");
  };
  window.addEventListener("resize", fit); window.addEventListener("load", fit);
  document.addEventListener("fullscreenchange", () => setTimeout(fit, 60));
  requestAnimationFrame(fit);
})();
