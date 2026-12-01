"use strict";
window.Arcade = (() => {
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const palette = { mint: "#a1ecce", gold: "#ffd485", coral: "#ff9279", sky: "#83d7fc", ink: "#102432", lilac: "#d3a9fa" };
  const get = id => document.getElementById(id);
  const english = document.documentElement.lang === "en";
  const text = english ? {
    soundOn: "Sound On", soundOff: "Sound Off", start: "Start", pause: "Pause", resume: "Resume",
    over: "Game Over", score: "Score", again: "Play Again", win: "Mission Complete", final: "Final Score",
    paused: "Paused", pauseDetail: "Select Resume or press P to continue."
  } : {
    soundOn: "효과음 켜짐", soundOff: "효과음 꺼짐", start: "시작", pause: "일시정지", resume: "계속",
    over: "게임 종료", score: "점수", again: "다시 시작", win: "모든 스테이지 완료", final: "최종 점수",
    paused: "일시정지", pauseDetail: "계속할 때는 버튼 또는 P 키를 누르세요."
  };
  const format = new Intl.NumberFormat(english ? "en" : "ko");
  function create(title, instructions, subtitle = "") {
    const canvas = get("board"), ctx = canvas.getContext("2d");
    const W=canvas.width,H=canvas.height;
    const key = "sybiz-arcade-v1-" + document.body.dataset.game;
    const keys = new Set();
    let game, mode = "intro", points = 0, lives = 3, level = 1, frame = 0, last = NaN, accumulated = 0, audio;
    let stageTransition = null;
    let best = read("best"), enabled = read("sound", 1) === 1;
    function read(name, fallback = 0) {
      try { const item = localStorage.getItem(key + "-" + name); return item === null ? fallback : Number(item) || 0; }
      catch { return fallback; }
    }
    function save(name, value) {
      try { localStorage.setItem(key + "-" + name, value); } catch {}
    }
    const scene = { ctx, keys, W, H, clamp, palette, read, save, score, tone, metric, lose, gainLife, advance, attach, label, background };
    Object.defineProperties(scene, { mode: { get: () => mode }, level: { get: () => level } });
    function label() {
      get("score").textContent = format.format(points);
      get("lives").textContent = lives;
      get("best").textContent = format.format(best);
      get("level").textContent = game?.levelCount ? level + " / " + game.levelCount : String(level);
    }
    function metric(id,value) {
      const item=get(id), label=typeof value==="number"?format.format(value):String(value);
      if(item && item.textContent!==label)item.textContent=label;
    }
    function score(amount) {
      const previous = points;
      points += amount;
      if (points > best) { best = points; save("best", best); }
      game?.scored?.(points, previous);
      label();
    }
    function gainLife(amount = 1) {
      lives += amount;
      label();
    }
    function unlockAudio() {
      if (!enabled) return;
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (Audio) { audio ??= new Audio(); if (audio.state === "suspended") audio.resume().catch(() => {}); }
      } catch {}
    }
    function tone(frequency, duration = .09, type = "sine", finish = frequency, delay = 0) {
      if (!enabled || audio?.state !== "running") return;
      const now = audio.currentTime + delay, oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(finish, now + duration);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.045, now + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(now); oscillator.stop(now + duration + .02);
    }
    function soundButton() {
      get("sound").textContent = enabled ? text.soundOn : text.soundOff;
      get("sound").setAttribute("aria-pressed", String(enabled));
    }
    get("sound").addEventListener("click", () => {
      enabled = !enabled; save("sound", enabled ? 1 : 0); soundButton(); unlockAudio(); tone(540);
    });
    soundButton();
    function screen(state, heading, detail, action) {
      mode = state; get("overlay").hidden = state === "playing"; get("pause").disabled = !["playing","paused"].includes(state);
      get("pause").textContent = state === "paused" ? text.resume : text.pause;
      if (state === "playing") { canvas.focus({preventScroll:true}); return; }
      const message = get("message");
      if (state === "intro" && subtitle) {
        const english = document.createElement("span");
        english.className = "subtitle";
        english.textContent = subtitle;
        message.replaceChildren(document.createTextNode(heading), english);
      } else message.textContent = heading;
      get("detail").textContent = detail; get("action").textContent = action;
    }
    function begin(selected = 1) {
      level = selected; lives = 3; points = 0; keys.clear(); stageTransition = null; game.setup(level); label(); screen("playing");
    }
    function lose() {
      if (mode !== "playing") return;
      lives--; label(); tone(230,.18,"triangle",92);
      if (lives <= 0) screen("over", text.over, `${text.score} ${format.format(points)}`, text.again);
      else game.respawn();
    }
    function advance() {
      if (mode !== "playing") return;
      tone(420); tone(560,.11,"sine",620,.09); tone(690,.15,"triangle",900,.19);
      score(150);
      if (level >= game.levelCount) {
        screen("win", text.win, `${text.final} ${format.format(points)}`, text.again);
      } else {
        stageTransition = { next: level + 1, t0: performance.now(), committed: false };
      }
    }
    function act() {
      unlockAudio();
      if (mode === "paused") screen("playing");
      else if (mode === "intro" || mode === "over" || mode === "win") begin(game.selected?.() ?? 1);
    }
    function togglePause() {
      if (mode === "playing") screen("paused", text.paused, text.pauseDetail, text.resume);
      else if (mode === "paused") act();
    }
    get("action").addEventListener("click", act);
    get("pause").addEventListener("click", togglePause);
    const supported = new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space","KeyP","Escape"]);
    window.addEventListener("keydown", event => {
      if ((!supported.has(event.code) && !game?.actionKeys?.includes(event.code)) || (event.target.matches?.("select") && event.code !== "KeyP")) return;
      if (event.target.matches?.("button") && event.code === "Space") return;
      event.preventDefault();
      if (event.code === "KeyP" || event.code === "Escape") {
        if (!event.repeat && !(event.code === "Escape" && document.fullscreenElement)) togglePause();
        return;
      }
      unlockAudio();
      if (event.code === "Space" && mode !== "playing") { if (!event.repeat) act(); return; }
      if (mode === "playing" && !stageTransition) {
        keys.add(event.code);
        if (!event.repeat) game.press?.(event.code);
      }
    });
    window.addEventListener("keyup", event => keys.delete(event.code));
    window.addEventListener("blur", () => { keys.clear(); if (mode === "playing") togglePause(); });
    for (const btn of document.querySelectorAll("[data-key]")) {
      const release = () => keys.delete(btn.dataset.key);
      btn.addEventListener("pointerdown", event => {
        event.preventDefault(); unlockAudio(); btn.setPointerCapture(event.pointerId);
        if (mode === "playing") { keys.add(btn.dataset.key); game.press?.(btn.dataset.key); }
      });
      for (const event of ["pointerup","pointercancel","lostpointercapture"]) btn.addEventListener(event, release);
    }
    const handlePoint = (event, phase) => {
      // Release events always reach the game so a drag can end even after a pause or stage change.
      if (phase !== "up" && (mode !== "playing" || stageTransition)) return;
      const bounds = canvas.getBoundingClientRect();
      const x = (event.clientX - bounds.left) * W / bounds.width;
      const y = (event.clientY - bounds.top) * H / bounds.height;
      game.pointer?.(x, phase === "down", y, phase);
    };
    canvas.addEventListener("pointermove", event => handlePoint(event, "move"));
    canvas.addEventListener("pointerdown", event => {
      event.preventDefault(); unlockAudio(); canvas.setPointerCapture?.(event.pointerId); handlePoint(event, "down");
    });
    for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, event => handlePoint(event, "up"));
    function background(accent) {
      const fill = ctx.createLinearGradient(0,0,W,H);
      fill.addColorStop(0,"#10212f"); fill.addColorStop(1,accent);
      ctx.fillStyle = fill; ctx.fillRect(0,0,W,H);
      ctx.strokeStyle = "#9bcad012"; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 20; x < W; x += 20) { ctx.moveTo(x,0); ctx.lineTo(x,H); }
      for (let y = 20; y < H; y += 20) { ctx.moveTo(0,y); ctx.lineTo(W,y); }
      ctx.stroke();
    }
    function fitCanvas() {
      const bounds=canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const density=Math.min(2.5,window.devicePixelRatio||1);
      const width=Math.min(Math.round(W*2.5),Math.max(W,Math.round(bounds.width*density)));
      const height=Math.min(Math.round(H*2.5),Math.max(H,Math.round(bounds.height*density)));
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      ctx.setTransform(width/W,0,0,height/H,0,0);
    }
    function attach(implementation) {
      game = implementation; implementation.setup(1); label(); screen("intro", title, instructions, text.start);
      function render(now) {
        if (!Number.isFinite(last)) last = now;
        accumulated += Math.min((now-last)/1000,.05); last = now;
        const step = game.simulationStep ?? 1/240;
        while (accumulated >= step) { if (mode === "playing" && !stageTransition) game.update(step); accumulated -= step; }
        game.draw(now/1000);
        if (stageTransition) {
          const tr = stageTransition;
          let elapsed = (now - tr.t0) / 1000;
          if (!tr.committed && elapsed >= .45) {
            game.unlock?.(tr.next);
            game.setup(++level);
            label();
            tr.committed = true; tr.t0 = now; elapsed = 0;
          }
          if (tr.committed && elapsed >= .6) stageTransition = null;
          else {
            const alpha = tr.committed ? 1 - elapsed / .6 : elapsed / .45;
            ctx.save();
            ctx.globalAlpha = clamp(alpha, 0, 1);
            ctx.fillStyle = "#050d1c";
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = clamp(alpha * 1.5, 0, 1);
            ctx.fillStyle = "#e9fbff";
            ctx.font = "800 34px system-ui, sans-serif";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.shadowColor = "#5be4fd"; ctx.shadowBlur = 16;
            const n = level;
            const label2 = tr.committed
              ? (english ? `STAGE ${n}` : `${n}단계 시작`)
              : (english ? `STAGE ${n} CLEAR` : `${n}단계 클리어`);
            ctx.fillText(label2, W / 2, H * .46);
            ctx.restore();
          }
        }
        frame = requestAnimationFrame(render);
      }
      fitCanvas();
      const sizeWatch=new ResizeObserver(fitCanvas);
      sizeWatch.observe(canvas);
      window.addEventListener("resize",fitCanvas);
      frame = requestAnimationFrame(render);
      window.addEventListener("pagehide",event=>{
        if(event.persisted)return;
        cancelAnimationFrame(frame);
        sizeWatch.disconnect();
        window.removeEventListener("resize",fitCanvas);
      });
    }
    return scene;
  }
  return { create, clamp, palette };
})();
