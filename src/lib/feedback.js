// Umpan balik getar halus (navigator.vibrate bila tersedia). Selalu aman dan bisa dimatikan.
const POLA = { tambah: 10, sukses: [20, 40, 20], error: [30, 40, 30], pesanan: [40, 60, 40] };

/**
 * @param {boolean} aktif pengaturan getar
 * @param {'tambah'|'sukses'|'error'|'pesanan'} jenis
 */
export function getar(aktif, jenis = 'tambah') {
  if (!aktif) return;
  try { navigator.vibrate?.(POLA[jenis] ?? 10); } catch { /* tidak didukung */ }
}
