(() => {
  "use strict";

  const Context = window.AudioContext || window.webkitAudioContext;
  const chords = [
    [50, 57, 60, 64], [46, 53, 57, 60], [43, 55, 58, 64], [45, 52, 57, 62],
    [50, 57, 60, 65], [48, 55, 62, 64], [46, 53, 57, 65], [45, 52, 58, 61]
  ];
  const melody = [
    74, null, 69, 76, 72, null, 67, 69,
    77, 72, null, 69, 67, 70, null, 64,
    76, null, 74, 69, 72, 67, null, 64,
    77, null, 74, 70, 76, 73, null, null
  ];
  const themes = [
    { beat: 0.34, chords, melody },
    {
      beat: 0.39,
      chords: [[53, 60, 64, 67], [48, 55, 60, 62], [50, 57, 60, 65], [46, 53, 57, 60]],
      melody: [76, 79, null, 81, 79, null, 76, 74, 72, null, 69, 74, 77, 74, null, 72]
    },
    {
      beat: 0.29,
      chords: [[43, 50, 53, 58], [46, 53, 57, 60], [48, 55, 59, 62], [45, 52, 55, 61]],
      melody: [67, 70, 74, null, 77, 74, 69, 70, 72, null, 71, 67, 69, 76, 73, null]
    },
    {
      beat: 0.45,
      chords: [[47, 54, 59, 62], [50, 57, 61, 64], [55, 62, 65, 69], [49, 56, 59, 64]],
      melody: [71, null, 78, 74, 76, null, 73, 69, 79, 81, null, 77, 76, 71, null, 68]
    }
  ];
  let audio, output, timer = 0, active = false, volume = 0.19, next = 0, step = 0;
  let stage = 1;

  function tone(pitch, start, duration, level, type) {
    const oscillator = audio.createOscillator();
    const gate = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = 440 * Math.pow(2, (pitch - 69) / 12);
    gate.gain.setValueAtTime(0.0001, start);
    gate.gain.linearRampToValueAtTime(level, start + 0.018);
    gate.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gate);
    gate.connect(output);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.012);
    oscillator.onended = () => { oscillator.disconnect(); gate.disconnect(); };
  }

  function schedule() {
    if (!active || audio.state !== "running") return;
    const theme = themes[(stage - 1) % themes.length];
    if (next < audio.currentTime) next = audio.currentTime + 0.025;
    while (next < audio.currentTime + 0.21) {
      const chord = theme.chords[Math.floor(step / 8) % theme.chords.length];
      const beat = theme.beat;
      const place = step % 8;
      if (place === 0 || place === 4) tone(chord[0] - 12, next, beat * 0.8, 0.24, "triangle");
      tone(chord[[1, 3, 2, 1, 3, 2, 1, 2][place]] + 12, next, beat * 0.59, 0.10, "sine");
      if (step % 2 === 0) {
        const note = theme.melody[Math.floor(step / 2) % theme.melody.length];
        if (note !== null) tone(note, next + 0.025, beat * 1.43, 0.19, "triangle");
      }
      next += beat / 2;
      step = (step + 1) % (8 * theme.chords.length);
    }
  }

  function setPlaying(enabled) {
    enabled = Boolean(enabled && Context);
    if (active === enabled) return;
    active = enabled;
    if (!active) {
      window.clearInterval(timer);
      timer = 0;
      if (output) output.gain.setTargetAtTime(0, audio.currentTime, 0.04);
      return;
    }
    try {
      if (!audio) {
        audio = new Context();
        output = audio.createGain();
        output.gain.value = 0;
        output.connect(audio.destination);
      }
      next = audio.currentTime + 0.06;
      output.gain.setTargetAtTime(volume, audio.currentTime, 0.1);
      audio.resume().catch(() => {});
      timer = window.setInterval(schedule, 100);
      schedule();
    } catch {
      active = false;
    }
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return;
    volume = Math.min(0.28, Math.max(0, value));
    if (active && output) output.gain.setTargetAtTime(volume, audio.currentTime, 0.05);
  }

  function setStage(value) {
    if (!Number.isInteger(value) || value < 1 || stage === value) return;
    stage = value;
    step = 0;
    if (audio) next = audio.currentTime + 0.06;
  }

  window.GalaxyEagleMusic = { setPlaying, setVolume, setStage };
})();
