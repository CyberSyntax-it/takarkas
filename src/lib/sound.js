// Suara notifikasi lewat Web Audio API (osilator, tanpa file mp3).
// AudioContext dibuat/di-resume pada interaksi pengguna pertama (kebijakan autoplay). Semua dibungkus try/catch.
let ctx = null;

/** Panggil sekali saat aplikasi mulai: menyiapkan AudioContext pada ketukan/tombol pertama. */
export function siapkanAudio() {
  const buka = () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = ctx || new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { /* ditolak browser */ }
  };
  try {
    window.addEventListener('pointerdown', buka, { passive: true });
    window.addEventListener('keydown', buka);
  } catch { /* lingkungan tanpa window */ }
}

/**
 * Bunyi singkat dua nada untuk pesanan baru.
 * @param {boolean} aktif dari Pengaturan (tombol bisu)
 */
export function bunyiPesanan(aktif) {
  if (!aktif || !ctx) return;
  try {
    const t0 = ctx.currentTime;
    [[880, 0], [1175, 0.16]].forEach(([f, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.18, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + d); o.stop(t0 + d + 0.25);
    });
  } catch { /* abaikan */ }
}
