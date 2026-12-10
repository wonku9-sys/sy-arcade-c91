/* SY 아케이드 휴대폰 화면 (터치 기기에서만 켜짐, PC 화면은 그대로)
 * 위: 뒤로·제목·효과음·일시정지·메뉴 / 가운데: 게임 화면 / 아래(가로면 양옆): 둥근 조작 버튼
 * 메뉴: 계속하기·처음부터·효과음·진동·버튼 크기·게임 설정·사용설명·아케이드로 */
"use strict";
(() => {
  const q = new URL(location.href).searchParams;
  const touch = matchMedia("(pointer:coarse)").matches || q.has("m");
  if (!touch || q.has("pc")) return;
  const html = document.documentElement, body = document.body;
  html.classList.add("m");
  const vp = document.querySelector('meta[name="viewport"]');
  if (vp) vp.content = "width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover";

  const KEY = "sy-arcade-mobile";
  const pref = Object.assign({ vib: true, size: "m", autoJump: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch {} };
  const applySize = () => html.dataset.msize = pref.size;
  applySize();
  const buzz = ms => { if (!pref.vib) return; try { if (window.SYApp?.vibrate) SYApp.vibrate(ms); else navigator.vibrate?.(ms); } catch {} };

  const svg = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    back: svg('<path d="M15 5l-7 7 7 7"/>'), menu: svg('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'),
    pause: svg('<path d="M9 5v14M15 5v14"/>'), on: svg('<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>'),
    off: svg('<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>'),
    up: svg('<path d="M6 15l6-6 6 6"/>', 26), down: svg('<path d="M6 9l6 6 6-6"/>', 26), left: svg('<path d="M15 6l-6 6 6 6"/>', 26), right: svg('<path d="M9 6l6 6-6 6"/>', 26),
  };

  /* ---------- 첫 화면(게임 고르기) ---------- */
  const hub = document.querySelector("main.hub");
  if (hub) {
    body.classList.add("m-hub");
    const bar = document.createElement("div"); bar.className = "m-hubbar";
    bar.innerHTML = `<div class="m-logo"><b>SY</b> 아케이드</div><span class="m-count">${hub.querySelectorAll(".game-card").length}개 게임</span>`;
    hub.prepend(bar);
    return;
  }

  const main = document.querySelector("main");
  if (!main || document.querySelector(".console")) {   // 점프 러시: 세로 전용 게임 → 가로로 들면 "세로로 돌려 주세요"
    html.classList.remove("m"); html.classList.add("m-console");
    /* 점프 러시: 아래 게임기 버튼 전부 대신 터치 구역 하나 — 좌우 밀기=이동, 앞(위)=펼치기·상승, 뒤(아래)=감속, 톡=점프 */
    const padEl = document.querySelector(".con-pad");
    if (padEl) {
      const send = (code, down) => code && window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, key: code, bubbles: true }));
      const mv = document.createElement("div"); mv.className = "m-cmove";
      mv.innerHTML = `<b class="m-stick"><i></i></b><span>좌우 = 이동 · 위로 밀기 = 펼치기 · 아래로 = 감속 · 톡 = 점프</span>`;
      for (const el of [...padEl.children]) el.classList.add("m-chide");
      padEl.append(mv);
      const knob = mv.querySelector(".m-stick i"), stick = mv.querySelector(".m-stick"); let st = null, h = null, v = null;
      const hold = (cur, code) => { if (cur === code) return cur; if (cur) send(cur, false); if (code) send(code, true); return code; };
      mv.addEventListener("pointerdown", e => { e.preventDefault(); try { mv.setPointerCapture(e.pointerId); } catch {} const r = mv.getBoundingClientRect();
        st = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; stick.style.left = (e.clientX - r.left) + "px"; stick.style.top = (e.clientY - r.top) + "px"; mv.classList.add("on"); });
      mv.addEventListener("pointermove", e => { if (!st || e.pointerId !== st.id) return; const dx = e.clientX - st.x, dy = e.clientY - st.y, d = Math.hypot(dx, dy) || 1, lim = 30;
        if (d > 10) st.moved = true;
        knob.style.transform = `translate(${dx / d * Math.min(d, lim)}px,${dy / d * Math.min(d, lim)}px)`;
        if (window.SYHop) { const a = Math.abs(dx), t = a < 14 ? 0 : Math.min(1, (a - 14) / 66); SYHop.dir(Math.sign(dx) * t * t); } else h = hold(h, dx < -10 ? "ArrowLeft" : dx > 10 ? "ArrowRight" : null);
        v = hold(v, dy < -20 ? "Space" : dy > 20 ? "ArrowDown" : null); });
      const end = e => { if (!st || e.pointerId !== st.id) return;
        if (!st.moved && performance.now() - st.t < 260) { send("ArrowUp", true); setTimeout(() => send("ArrowUp", false), 80); }
        st = null; window.SYHop?.dir(0); h = hold(h, null); v = hold(v, null); knob.style.transform = ""; mv.classList.remove("on"); };
      mv.addEventListener("pointerup", end); mv.addEventListener("pointercancel", end); mv.addEventListener("lostpointercapture", end);
    }
    const r = document.createElement("div"); r.className = "m-rotate"; r.innerHTML = `<div><i></i><b>휴대폰을 세로로 돌려 주세요</b><span>이 게임은 세로 화면 전용입니다</span></div>`; body.append(r);
    const chk = () => { const land = innerWidth > innerHeight; r.classList.toggle("on", land); if (land) { const pb = document.querySelector('.con-icon[aria-label="일시정지"]'); const ov = document.getElementById("overlay"); if (pb && ov && ov.hidden) pb.click(); } };
    addEventListener("resize", chk); chk(); return;
  }   // 점프 러시는 자체 게임기 화면 사용
  const game = body.dataset.game || "";
  const header = main.querySelector("header"), stage = main.querySelector(".stage"), meters = main.querySelector(".meters");
  const footer = main.querySelector("footer"), help = main.querySelector(".arcade-help"), touchBox = document.getElementById("touch");
  const titleText = header?.querySelector("h1 .ko")?.textContent || document.title.split("·")[0].trim();

  /* 위쪽 막대 */
  const top = document.createElement("div"); top.className = "m-top";
  const mkBtn = (cls, icon, label, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "m-ic " + cls; b.innerHTML = icon; b.setAttribute("aria-label", label); if (fn) b.addEventListener("click", e => { buzz(8); fn(e); }); return b; };
  const back = mkBtn("m-back", IC.back, "아케이드로", () => location.href = "index.html");
  const title = document.createElement("div"); title.className = "m-title"; title.textContent = titleText;
  const sound = document.getElementById("sound");
  const soundBtn = sound ? mkBtn("m-snd", IC.on, "효과음", () => { sound.click(); paintSound(); }) : null;
  const paintSound = () => { if (soundBtn) { const off = sound.getAttribute("aria-pressed") === "false"; soundBtn.innerHTML = off ? IC.off : IC.on; soundBtn.classList.toggle("dim", off); } };
  const pauseOrig = document.getElementById("pause");
  const pauseBtn = pauseOrig ? mkBtn("m-pause", IC.pause, "일시정지", () => { if (!pauseOrig.disabled) pauseOrig.click(); else window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyP", key: "p", bubbles: true })); }) : null;
  const menuBtn = mkBtn("m-more", IC.menu, "메뉴", () => openMenu());
  const right = document.createElement("div"); right.className = "m-right";
  [soundBtn, pauseBtn, menuBtn].forEach(b => b && right.append(b));
  top.append(back, title, right);
  main.prepend(top);
  paintSound();

  /* 점수판: 작은 알약 모양 */
  if (meters) meters.classList.add("m-hud");

  /* 조작 버튼: 방향 버튼은 둥근 십자 패드로, 나머지는 둥근 입체 버튼으로 */
  let deck = null;
  if (touchBox && touchBox.children.length && game !== "towers" && game !== "squadron" && game !== "galaxy-eagle") {
    deck = document.createElement("div"); deck.className = "m-deck";
    const pad = document.createElement("div"); pad.className = "m-pad";
    const acts = document.createElement("div"); acts.className = "m-acts";
    const dirs = { ArrowUp: ["up", IC.up], ArrowDown: ["down", IC.down], ArrowLeft: ["left", IC.left], ArrowRight: ["right", IC.right] };
    const tones = ["a", "b", "c", "d"]; let t = 0;
    for (const b of [...touchBox.querySelectorAll("button")]) {
      const k = b.dataset.key;
      if (dirs[k]) {
        const word = b.textContent.replace(/[◀▶▲▼]/g, "").trim();
        b.className = "m-dp " + dirs[k][0]; b.innerHTML = dirs[k][1] + (word ? `<small>${word}</small>` : ""); b.setAttribute("aria-label", word || dirs[k][0]); pad.append(b);
      } else {
        const word = b.textContent.trim();
        b.className = "m-act t-" + tones[t++ % tones.length]; b.innerHTML = `<span>${word}</span>`; acts.append(b);
      }
    }
    if (pad.children.length) { const hub = document.createElement("i"); hub.className = "m-pad-hub"; pad.append(hub); deck.append(pad); }
    deck.append(acts);
    touchBox.replaceWith(deck);
  } else if (touchBox && (game === "towers" || game === "squadron" || game === "galaxy-eagle")) {
    /* 모바일 게임에서 흔한 두 손 방식: 왼쪽 = 엄지 댄 곳에 생기는 조이스틱(이동·덩굴/조준), 오른쪽 = 큰 점프(발사) 버튼 */
    touchBox.classList.add("m-towers");
    const towers = game === "towers", galaxy = game === "galaxy-eagle", vertical = towers || galaxy;
    const keyOf = a => towers ? touchBox.querySelector(`[data-action="${a}"]`)?.dataset.key : ({ left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown", jump: "Space" })[a];
    const send = (code, down) => code && window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, key: code, bubbles: true }));
    const tapJump = () => { const k = keyOf("jump"); send(k, true); setTimeout(() => send(k, false), 70); buzz(10); };
    const pad = document.createElement("div"); pad.className = "m-two";
    pad.innerHTML = `<div class="m-move"><span>${towers ? "엄지를 대고 밀기 = 이동 · 위아래 = 덩굴" : galaxy ? "엄지를 대고 밀기 = 상하좌우 비행" : "엄지를 대고 좌우로 밀기 = 조준"}</span><b class="m-stick"><i></i></b></div><button type="button" class="m-jumpbtn">${towers ? "점프" : "발사"}</button>`;
    const acts = touchBox.querySelector(".actions");
    if (towers) { touchBox.querySelector(".dpad")?.classList.add("m-hidden"); touchBox.querySelector('[data-action="jump"]')?.classList.add("m-hidden"); }   // 지우지 않고 숨김(조작 키 설정을 여기서 읽음)
    else for (const b of touchBox.querySelectorAll("button")) b.classList.add("m-hidden");   // 슈팅 샷: 위아래(힘) 버튼 없음 — 힘은 화면을 당겨서 / 우주여행: 방향 버튼 대신 조이스틱
    touchBox.append(pad);
    const move = pad.querySelector(".m-move"), stick = pad.querySelector(".m-stick"), knob = stick.querySelector("i"), jumpBtn = pad.querySelector(".m-jumpbtn");
    let held = { h: null, v: null }, mv = null;
    const hold = (axis, code) => { if (held[axis] === code) return; if (held[axis]) send(held[axis], false); held[axis] = code; if (code) send(code, true); };
    const releaseAll = () => { hold("h", null); hold("v", null); };
    let auto = null;   // 자동 점프 (토리의 모험)
    const startAuto = () => { if (!towers || !pref.autoJump || auto) return; tapJump(); auto = setInterval(tapJump, 420); };
    const stopAuto = () => { clearInterval(auto); auto = null; };
    move.addEventListener("pointerdown", e => { e.preventDefault(); try { move.setPointerCapture(e.pointerId); } catch {}
      const r = move.getBoundingClientRect(); mv = { id: e.pointerId, x: e.clientX, y: e.clientY };
      stick.style.left = (e.clientX - r.left) + "px"; stick.style.top = (e.clientY - r.top) + "px"; move.classList.add("on"); startAuto(); });
    move.addEventListener("pointermove", e => { if (!mv || e.pointerId !== mv.id) return;
      const dx = e.clientX - mv.x, dy = e.clientY - mv.y, d = Math.hypot(dx, dy) || 1, lim = 38;
      knob.style.transform = `translate(${dx / d * Math.min(d, lim)}px,${dy / d * Math.min(d, lim)}px)`;
      hold("h", dx < -12 ? keyOf("left") : dx > 12 ? keyOf("right") : null);
      if (towers) hold("v", dy < -24 && Math.abs(dy) > Math.abs(dx) * 0.8 ? keyOf("up") : dy > 24 && Math.abs(dy) > Math.abs(dx) * 0.8 ? keyOf("down") : null);
      else if (galaxy) hold("v", dy < -14 ? keyOf("up") : dy > 14 ? keyOf("down") : null); });
    const moveEnd = e => { if (!mv || e.pointerId !== mv.id) return; mv = null; releaseAll(); knob.style.transform = ""; move.classList.remove("on"); };
    move.addEventListener("pointerup", moveEnd); move.addEventListener("pointercancel", moveEnd); move.addEventListener("lostpointercapture", moveEnd);
    jumpBtn.addEventListener("pointerdown", e => { e.preventDefault(); jumpBtn.classList.add("on"); if (auto) return; if (towers && pref.autoJump) { startAuto(); return; } const k = keyOf("jump"); send(k, true); buzz(10); });
    const jumpEnd = () => { jumpBtn.classList.remove("on"); if (!auto) send(keyOf("jump"), false); };
    jumpBtn.addEventListener("pointerup", jumpEnd); jumpBtn.addEventListener("pointercancel", jumpEnd); jumpBtn.addEventListener("pointerleave", jumpEnd);
    addEventListener("sy-respawn", () => { stopAuto(); releaseAll(); send(keyOf("jump"), false); mv = null; knob.style.transform = ""; move.classList.remove("on"); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) { stopAuto(); releaseAll(); } });
    window._mStopAuto = stopAuto;
    if (acts) { acts.classList.add("m-tacts"); pad.append(acts); }
    if (galaxy) {   // 폭발(충전 100%) 버튼
      const box = document.createElement("div"); box.className = "m-tacts";
      const bomb = document.createElement("button"); bomb.type = "button"; bomb.className = "act m-bomb"; bomb.textContent = "폭발";
      bomb.addEventListener("pointerdown", e => { e.preventDefault(); send("KeyX", true); buzz(14); setTimeout(() => send("KeyX", false), 80); });
      box.append(bomb); pad.append(box);
    }
  }
  /* 벽돌깨기: 게임 아래 '밀어서 움직이기' 줄 — 손가락은 여기, 막대는 위에서 보임 */
  if (game === "brick") {
    deck = document.createElement("div"); deck.className = "m-slide";
    deck.innerHTML = `<i class="m-slide-l">‹</i><span>여기를 좌우로 밀어 막대 이동 · 톡 = 공 발사 · 레이저는 누르고 있으면 자동 발사</span><i class="m-slide-r">›</i><b class="m-slide-knob"></b>`;
    stage.after(deck);
    let st = null;
    deck.addEventListener("pointerdown", e => { if (!window.SYBrick) return; e.preventDefault(); try { deck.setPointerCapture(e.pointerId); } catch {}
      const cw = stage.querySelector("canvas").getBoundingClientRect().width || 1;
      st = { from: e.clientX, start: SYBrick.begin(), k: SYBrick.width / cw, moved: false }; deck.classList.add("on"); SYBrick.fire?.(true); });
    deck.addEventListener("pointermove", e => { if (!st) return; const dx = e.clientX - st.from; if (Math.abs(dx) > 5) st.moved = true; SYBrick.move(st.start, dx * st.k);
      deck.querySelector(".m-slide-knob").style.left = `calc(50% + ${Math.max(-45, Math.min(45, dx / 4))}%)`; });
    const end = () => { if (!st) return; SYBrick.fire?.(false); if (!st.moved) { SYBrick.tap(); buzz(10); } st = null; deck.classList.remove("on"); deck.querySelector(".m-slide-knob").style.left = "50%"; };
    deck.addEventListener("pointerup", end); deck.addEventListener("pointercancel", end);
  }
  document.addEventListener("pointerdown", e => { if (e.target.closest?.(".m-dp,.m-act,#touch button")) buzz(12); }, { passive: true });

  /* 메뉴 시트 */
  const sheet = document.createElement("div"); sheet.className = "m-sheet"; sheet.hidden = true;
  sheet.innerHTML = `<div class="m-sheet-bg"></div><div class="m-sheet-box" role="dialog" aria-label="메뉴"><i class="m-grip"></i><h2>${titleText}</h2><div class="m-list"></div><div class="m-extra"></div><div class="m-helpbox"></div></div>`;
  body.append(sheet);
  const list = sheet.querySelector(".m-list"), extra = sheet.querySelector(".m-extra"), helpBox = sheet.querySelector(".m-helpbox");
  if (footer) { const util = footer.querySelector(".utility"); if (util) { pauseOrig && pauseOrig.classList.add("m-hidden"); if ([...util.children].some(c => !c.classList.contains("m-hidden"))) extra.append(util); } }
  if (help) { const s = help.querySelector("summary"); if (s) s.textContent = "사용설명 · 조작법"; helpBox.append(help); }
  let wasPlaying = false;
  const isPaused = () => !document.getElementById("overlay")?.hidden;
  function openMenu() {
    wasPlaying = pauseOrig && !pauseOrig.disabled && !isPaused();
    if (wasPlaying) pauseOrig.click();
    render(); sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add("open"));
  }
  function closeMenu(resume) {
    sheet.classList.remove("open"); setTimeout(() => sheet.hidden = true, 220);
    if (resume && wasPlaying && isPaused()) document.getElementById("action")?.click();
  }
  function row(label, value, fn, cls = "") {
    const b = document.createElement("button"); b.type = "button"; b.className = "m-row " + cls;
    b.innerHTML = `<span>${label}</span>${value ? `<em>${value}</em>` : ""}`;
    b.addEventListener("click", () => { buzz(8); fn(); }); return b;
  }
  const SIZES = { s: "작게", m: "보통", l: "크게" };
  function render() {
    list.replaceChildren(
      row("계속하기", "", () => closeMenu(true), "primary"),
      row("처음부터", "", () => { closeMenu(false); location.reload(); }),
      ...(sound ? [row("효과음", sound.getAttribute("aria-pressed") === "false" ? "꺼짐" : "켜짐", () => { sound.click(); paintSound(); render(); })] : []),
      row("진동", pref.vib ? "켜짐" : "꺼짐", () => { pref.vib = !pref.vib; save(); render(); }),
      ...(deck || game === "towers" ? [row("버튼 크기", SIZES[pref.size], () => { pref.size = { s: "m", m: "l", l: "s" }[pref.size]; save(); applySize(); render(); })] : []),
      ...(game === "towers" ? [row("자동 점프", pref.autoJump ? "켜짐 · 한 번 터치하면 계속 점프" : "꺼짐 · 톡 할 때만 점프", () => { pref.autoJump = !pref.autoJump; save(); if (!pref.autoJump) window._mStopAuto?.(); render(); })] : []),
      row("아케이드로 나가기", "", () => location.href = "index.html", "quiet"),
    );
  }
  sheet.querySelector(".m-sheet-bg").addEventListener("click", () => closeMenu(true));

  /* 토리의 모험: 세로로 들고 있으면 "가로로 돌리면 더 크게" 잠깐 안내 */
  if (game === "towers") {
    const tip = document.createElement("div"); tip.className = "m-tip"; tip.textContent = "가로로 돌리면 화면이 더 커져요";
    stage.append(tip); setTimeout(() => tip.classList.add("off"), 6000);
  }
  /* 화면 크기 맞추기: 남는 높이 계산해서 CSS 변수로 */
  const fit = () => {
    const land = innerWidth > innerHeight;
    html.classList.toggle("m-land", land);
    const used = (top.offsetHeight || 0) + (land ? 0 : ((meters?.offsetHeight || 0) + (deck?.offsetHeight || ((game === "towers" || game === "squadron") ? touchBox?.offsetHeight || 0 : 0)) + (main.querySelector(".equipment")?.offsetHeight || 0) + 26));
    html.style.setProperty("--m-avail", Math.max(200, innerHeight - used - (land ? (meters?.offsetHeight || 0) + 12 : 0)) + "px");
    dispatchEvent(new Event("resize-m"));
  };
  addEventListener("resize", () => requestAnimationFrame(fit));
  addEventListener("orientationchange", () => setTimeout(fit, 250));
  requestAnimationFrame(() => { fit(); setTimeout(fit, 400); });
  /* 다른 앱으로 나가면 자동 일시정지 */
  document.addEventListener("visibilitychange", () => { if (document.hidden && pauseOrig && !pauseOrig.disabled && !isPaused()) pauseOrig.click(); });
})();
