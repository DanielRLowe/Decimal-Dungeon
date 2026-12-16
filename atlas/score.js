// Small, original Web Audio score. Every cue follows the replay playhead,
// so seeking, pausing or skipping cannot leave a background music loop.
let buffer;
export function effects(audio, cue) {
  if (!audio || audio.state !== 'running') return;
  const now = audio.currentTime;
  const envelope = (node, level, length, delay) => {
    const t = now + delay,
      g = audio.createGain();
    g.gain.setValueAtTime(0.00001, t);
    g.gain.exponentialRampToValueAtTime(level, t + Math.min(0.012, length * 0.18));
    g.gain.exponentialRampToValueAtTime(0.00001, t + length);
    node.connect(g);
    g.connect(audio.destination);
  };
  function tone(from, to, level, length, delay = 0, type = 'sine') {
    const o = audio.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, now + delay);
    o.frequency.exponentialRampToValueAtTime(to, now + delay + length);
    envelope(o, level, length, delay);
    o.start(now + delay);
    o.stop(now + delay + length + 0.02);
  }
  function wash(from, to, level, length, delay = 0) {
    if (!buffer) {
      buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, now + delay);
    filter.frequency.exponentialRampToValueAtTime(to, now + delay + length);
    source.connect(filter);
    envelope(filter, level, length, delay);
    source.start(now + delay);
    source.stop(now + delay + length);
  }
  switch (cue) {
    case 'pass':
      wash(270, 1370, 0.12, 1.37);
      wash(1800, 195, 0.094, 1.16, 0.32);
      tone(266, 69, 0.025, 1.24, 0, 'triangle');
      break;
    case 'launch':
      wash(2200, 590, 0.084, 0.67);
      tone(510, 155, 0.018, 0.54);
      break;
    case 'hit':
      tone(130, 32, 0.12, 0.54);
      wash(560, 120, 0.23, 0.48);
      break;
    case 'clink':
      for (const f of [943, 1394, 2286]) tone(f, f * 0.986, 0.035, 0.53);
      wash(5100, 1800, 0.12, 0.135);
      break;
    case 'pop':
      for (const delay of [0, 0.115]) {
        tone(485, 140, 0.043, 0.127, delay, 'triangle');
        wash(1700, 441, 0.081, 0.14, delay);
      }
      break;
    case 'start':
      tone(125, 60, 0.085, 0.34);
      tone(98, 62, 0.068, 0.35, 0.18);
      wash(160, 900, 0.08, 0.71);
      break;
    case 'win':
    case 'loss':
    case 'arrival': {
      const notes =
        cue === 'win' ? [392, 494, 587, 784] : cue === 'loss' ? [392, 349, 294] : [330, 494, 659, 988];
      notes.forEach((f, i) => {
        tone(f, f, 0.052, 1.22, i * 0.118, 'triangle');
        tone(f * 2, f * 2, 0.017, 0.98, 0.007 + i * 0.118);
        tone(f * 0.5, f * 0.5, 0.026, 1.38, i * 0.118);
      });
      break;
    }
  }
}
