function createTableAudio() {
  let context;
  let master;
  let felt;
  let paper;
  let muted = false;

  // Synthesize the bar as a seamless stereo loop: low room murmur and distant cabinet hum.
  function barBuffer(audio) {
    const seconds = 8;
    const buffer = audio.createBuffer(2, audio.sampleRate * seconds, audio.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let low = 0;
      let high = 0;
      const phase = channel * 1.6;
      for (let i = 0; i < samples.length; i++) {
        const time = i / audio.sampleRate;
        const cycle = 2 * Math.PI * time / seconds;
        const noise = Math.random() * 2 - 1;
        low += (noise - low) * 0.024;
        high += (noise - high) * 0.065;
        const murmur = 0.52 + 0.2 * Math.sin(cycle * 3 + phase) +
          0.15 * Math.sin(cycle * 7 - phase);
        const seam = Math.min(1, time * 25, (seconds - time) * 25);
        const hum = 0.026 * Math.sin(cycle * 400) + 0.012 * Math.sin(cycle * 800 + phase);
        samples[i] = (high - low) * murmur * seam * 1.8 + hum;
      }
    }
    return buffer;
  }

  function contactBuffer(audio, onPaper) {
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.095), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < samples.length; i++) {
      const time = i / audio.sampleRate;
      const noise = Math.random() * 2 - 1;
      low += (noise - low) * (onPaper ? 0.36 : 0.15);
      const body = Math.sin(2 * Math.PI * (onPaper ? 185 : 132) * time);
      samples[i] = Math.min(time * 1800, 1) * (0.72 * low * Math.exp(-time * 90) +
        0.33 * body * Math.exp(-time * 135));
    }
    return buffer;
  }

  function start() {
    if (muted || !window.AudioContext) return;
    if (!context) {
      context = new AudioContext({ latencyHint: 'interactive' });
      master = context.createGain();
      master.connect(context.destination);
      felt = contactBuffer(context, false);
      paper = contactBuffer(context, true);

      const bar = context.createBufferSource();
      bar.buffer = barBuffer(context);
      bar.loop = true;
      const distance = context.createGain();
      distance.gain.value = 0.075;
      bar.connect(distance).connect(master);
      bar.start();
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  }

  function toggle() {
    muted = !muted;
    if (!muted) start();
    if (context) master.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.018);
    return muted;
  }

  function contact({ count, onPaper }) {
    if (muted || context?.state !== 'running') return;
    const sound = context.createBufferSource();
    sound.buffer = onPaper ? paper : felt;
    sound.playbackRate.value = 1 / (1 + Math.min(count - 1, 8) * 0.035);
    const weight = context.createGain();
    weight.gain.value = 0.30 + Math.min(count - 1, 8) * 0.023;
    sound.connect(weight).connect(master);
    sound.onended = () => {
      sound.disconnect();
      weight.disconnect();
    };
    sound.start(context.currentTime);
  }

  function dispose() {
    context?.close().catch(() => {});
    context = master = felt = paper = null;
  }

  return { start, toggle, contact, dispose };
}
