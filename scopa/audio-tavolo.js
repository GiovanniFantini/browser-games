function creaAudioScopa() {
  let audio;
  let uscita;
  let carta;
  let silenzioso = false;

  function attiva() {
    if (silenzioso || !window.AudioContext) return;
    if (!audio) {
      try {
        audio = new AudioContext({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      uscita = audio.createGain();
      uscita.connect(audio.destination);
      carta = audio.createBuffer(1, Math.ceil(audio.sampleRate * .12), audio.sampleRate);
      const campioni = carta.getChannelData(0);
      let rumore = 23;
      let fruscio = 0;
      for (let i = 0; i < campioni.length; i++) {
        const t = i / audio.sampleRate;
        rumore = (Math.imul(rumore, 1664525) + 1013904223) >>> 0;
        fruscio += .32 * (rumore / 2147483648 - 1 - fruscio);
        const colpo = Math.sin(2 * Math.PI * 146 * t);
        campioni[i] = Math.min(t * 950, 1) *
          (.62 * fruscio * Math.exp(-t * 74) + .25 * colpo * Math.exp(-t * 88));
      }
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }

  function impostaMuto(muto) {
    silenzioso = muto;
    if (uscita) uscita.gain.setTargetAtTime(muto ? 0 : 1, audio.currentTime, .01);
    if (!muto) attiva();
  }

  function contatto(quantita = 1, ritardo = 0) {
    if (silenzioso || audio?.state !== 'running') return;
    const voce = audio.createBufferSource();
    const peso = audio.createGain();
    const spessore = Math.min(quantita - 1, 6);
    voce.buffer = carta;
    voce.playbackRate.value = 1 - spessore * .053;
    peso.gain.value = .36 + spessore * .047;
    voce.connect(peso).connect(uscita);
    voce.onended = () => {
      voce.disconnect();
      peso.disconnect();
    };
    voce.start(audio.currentTime + ritardo);
  }

  function chiudi() {
    audio?.close().catch(() => {});
    audio = uscita = carta = null;
  }

  return { attiva, impostaMuto, contatto, chiudi };
}
