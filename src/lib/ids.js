// Pembuat ID. Modul murni.

export function uid(prefix = '') {
  let r = '';
  try {
    const a = new Uint8Array(8);
    crypto.getRandomValues(a);
    r = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    r = Math.random().toString(16).slice(2) + Date.now().toString(16);
  }
  return prefix + r;
}

/** ID transaksi berurutan per hari: TK-YYYYMMDD-001. */
export function nextTrxId(transaksi, tanggal) {
  const base = `TK-${tanggal.replace(/-/g, '')}-`;
  let max = 0;
  for (const t of transaksi) {
    if (typeof t.id === 'string' && t.id.startsWith(base)) {
      const n = parseInt(t.id.slice(base.length), 10);
      if (n > max) max = n;
    }
  }
  return base + String(max + 1).padStart(3, '0');
}

const PREFIX_ORDER = { gofood: 'GF', grabfood: 'GB', shopeefood: 'SF' };
export function kodeOrderAcak(channel) {
  let n = 0;
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    n = 10000 + (a[0] % 90000);
  } catch {
    n = 10000 + (Date.now() % 90000);
  }
  return `${PREFIX_ORDER[channel] || 'ON'}-${n}`;
}
