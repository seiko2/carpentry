(function () {
  'use strict';

  const STORAGE_KEY = 'dvd.soundAlerts';
  let audioCtx = null;
  let lastChimeAt = 0;

  function isMuted() {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'off';
    } catch {
      return false;
    }
  }

  function setMuted(muted) {
    try {
      localStorage.setItem(STORAGE_KEY, muted ? 'off' : 'on');
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent('dvd:soundchange', { detail: { muted: Boolean(muted) } }));
    } catch {}
  }

  function getContext() {
    if (audioCtx) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
      return audioCtx;
    } catch {
      return null;
    }
  }

  function unlock() {
    const ctx = getContext();
    if (!ctx) return Promise.resolve(false);
    if (ctx.state === 'suspended') {
      return ctx.resume().then(() => true).catch(() => false);
    }
    return Promise.resolve(true);
  }

  function scheduleTone(ctx, freq, startOffset, duration, peakGain, waveType) {
    const start = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = waveType || 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  async function playChime(kind, force) {
    if (!force && isMuted()) return false;
    const now = Date.now();
    if (!force && now - lastChimeAt < 650) return false;

    const ctx = getContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (ctx.state !== 'running') return false;

    lastChimeAt = Date.now();
    try {
      if (kind === 'admin_reply') {
        // Warm three-note workshop bell (C5 -> E5 -> G5)
        scheduleTone(ctx, 523.25, 0.00, 0.24, 0.12, 'triangle');
        scheduleTone(ctx, 659.25, 0.11, 0.26, 0.12, 'triangle');
        scheduleTone(ctx, 783.99, 0.22, 0.42, 0.15, 'sine');
      } else {
        // Crisp two-note status alert chime (G5 -> B5)
        scheduleTone(ctx, 783.99, 0.00, 0.24, 0.12, 'sine');
        scheduleTone(ctx, 987.77, 0.13, 0.38, 0.14, 'triangle');
      }
      return true;
    } catch {
      return false;
    }
  }

  const onFirstGesture = () => { unlock(); };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true });
  window.addEventListener('storage', evt => {
    if (evt && evt.key === STORAGE_KEY) {
      try {
        window.dispatchEvent(new CustomEvent('dvd:soundchange', { detail: { muted: isMuted() } }));
      } catch {}
    }
  });

  window.dvdSound = {
    isMuted,
    setMuted,
    unlock,
    playChime
  };
})();
