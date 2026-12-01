(() => {
  "use strict";

  const Context = window.AudioContext || window.webkitAudioContext;
  let audio, master, texture, bus, enabled = true, lastBlast = -1;

  function prepare() {
    if (!audio) {
      audio = new Context();
      master = audio.createGain();
      master.gain.value = 0.32;
      const limiter = audio.createDynamicsCompressor();
      limiter.threshold.value = -18;
      master.connect(limiter);
      limiter.connect(audio.destination);
      texture = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const data = texture.getChannelData(0);
      let warm = 0;
      for (let i = 0; i < data.length; i++) {
        const sample = Math.random() * 2 - 1;
        warm = 0.81 * warm + 0.19 * sample;
        data[i] = 0.55 * sample + 0.45 * warm;
      }
    }
    if (audio.state !== "running") audio.resume().catch(() => {});
  }

  function envelope(start, length, level, attack = .018) {
    const gate = audio.createGain();
    gate.gain.setValueAtTime(0.0001, start);
    gate.gain.linearRampToValueAtTime(level, start + Math.min(attack, length / 4));
    gate.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gate.connect(bus??master);
    return gate;
  }

  function tone(start, length, from, to, level, type = "sine") {
    const source = audio.createOscillator();
    const gate = envelope(start, length, level);
    source.type = type;
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + length);
    source.connect(gate);
    source.start(start);
    source.stop(start + length + 0.01);
    source.onended = () => { source.disconnect(); gate.disconnect(); };
  }

  function noise(start, length, from, to, level, filterType = "lowpass", attack = .018) {
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gate = envelope(start, length, level, attack);
    source.buffer = texture;
    filter.type = filterType;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    source.connect(filter);
    filter.connect(gate);
    source.start(start, Math.random() * (1 - length), length);
    source.onended = () => { source.disconnect(); filter.disconnect(); gate.disconnect(); };
  }

  function fanfare(start, notes, pace) {
    for (const [index, pitch] of notes.entries()) {
      tone(start + index * pace, 0.43, pitch, pitch, 0.17, "triangle");
      tone(start + index * pace, 0.29, pitch * 1.5, pitch * 1.5, 0.045);
    }
  }

  function detonation(t, scale) {
    noise(t,.14,5800,940,.49*scale,"lowpass",.003);
    tone(t+.009,.48,105,38,.43*scale);
    noise(t+.015,.66,1080,135,.63*scale,"lowpass",.009);
    noise(t+.067,.35,3400,660,.20*scale,"bandpass",.01);
    noise(t+.18,.44,830,230,.13*scale,"bandpass",.024);
  }

  const cues = {
    single: t => { tone(t, 0.13, 1140, 310, 0.19, "triangle"); noise(t, 0.08, 2000, 760, 0.12); },
    double: t => { tone(t, 0.13, 1580, 540, 0.20); tone(t + 0.038, 0.14, 1395, 425, 0.16); },
    triple: t => {
      for (let i = 0; i < 3; i++) tone(t + i * 0.024, 0.16, 1800 + 175 * i, 455 + 105 * i, 0.13, "triangle");
    },
    curve: t => { tone(t, 0.27, 430, 1020, 0.20); tone(t + 0.039, 0.20, 770, 230, 0.10, "triangle"); },
    spread: t => { noise(t, 0.16, 2600, 350, 0.38, "bandpass"); tone(t, 0.15, 300, 90, 0.18); },
    missile: t => { noise(t, 0.38, 1100, 180, 0.39, "bandpass"); tone(t, 0.31, 140, 420, 0.23, "triangle"); },
    beam: t => tone(t,.14,2010,880,.18,"triangle"),
    plasma: t => { tone(t,.30,228,84,.24,"triangle"); noise(t,.25,730,195,.31,"bandpass"); },
    electric: t => { noise(t,.15,5200,800,.33,"bandpass",.003); tone(t,.13,890,212,.18,"square"); },
    homing: t => { noise(t,.28,1200,250,.23,"bandpass"); tone(t,.24,230,495,.14,"triangle"); },
    fire: t => { noise(t, 0.17, 1600, 460, 0.26); tone(t, 0.17, 241, 103, 0.21, "triangle"); },
    explosion: t => detonation(t,.76),
    bomb: t => detonation(t,1.08),
    bossExplosion: t => {
      detonation(t,.78);
      detonation(t+.22,1.05);
      noise(t+.33,.87,740,105,.43,"lowpass",.025);
      tone(t+.24,.89,69,28,.40);
    },
    nova: t => {
      detonation(t,.97);
      tone(t+.06,.83,57,28,.46);
      noise(t+.12,.82,1200,132,.32,"lowpass",.04);
      fanfare(t+.31,[220,330,440],.093);
    },
    meteor: t => { noise(t, 0.7, 1550, 120, 0.79); tone(t, 0.56, 66, 33, 0.52); noise(t, 0.15, 6600, 1600, 0.21, "bandpass"); },
    transform: t => { tone(t, 0.88, 105, 49, 0.32); fanfare(t, [196, 294, 392, 523, 659], 0.1); },
    clear: t => fanfare(t, [330, 392, 495, 660], 0.085),
    warp: t => { noise(t, 0.64, 280, 3700, 0.38, "bandpass"); tone(t, 0.60, 124, 1100, 0.20); },
    pickup: t => fanfare(t, [660, 990], 0.062),
    salvage: t => { tone(t, 0.30, 925, 232, 0.17, "triangle"); fanfare(t + 0.13, [392, 523, 784], 0.065); },
    shield: t => { tone(t, 0.26, 290, 660, 0.20); tone(t, 0.22, 580, 1320, 0.13); }
  };

  function play(name,pan=0) {
    if (!enabled || !Context || !Object.prototype.hasOwnProperty.call(cues, name)) return;
    try {
      prepare();
      const time = audio.currentTime + 0.005;
      if (name === "meteor" || name === "explosion") {
        if (time - lastBlast < 0.055) return;
        lastBlast = time;
      }
      if(pan!==0&&typeof audio.createStereoPanner==="function"){
        bus=audio.createStereoPanner();
        bus.pan.value=Math.max(-.84,Math.min(.84,pan*.92));
        bus.connect(master);
        const branch=bus;
        window.setTimeout(()=>branch.disconnect(),1650);
      }
      cues[name](time);
    } catch {
      // A disabled audio device leaves the game playable.
    } finally { bus=null; }
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    if (master) master.gain.setTargetAtTime(enabled ? 0.32 : 0, audio.currentTime, 0.025);
  }

  window.GalaxyEagleEffects = { play, setEnabled };
})();
