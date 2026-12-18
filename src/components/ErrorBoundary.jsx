import { Component } from 'react';
import { hapusSemua } from '../lib/storage.js';

/** Pembungkus kesalahan tingkat aplikasi dengan layar pemulihan ramah. */
export default class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { galat: false, konfirmasi: '' }; }
  static getDerivedStateFromError() { return { galat: true }; }
  componentDidCatch() { /* sengaja tidak mencatat detail: bisa memuat data sensitif */ }
  render() {
    if (!this.state.galat) return this.props.children;
    const ok = this.state.konfirmasi.trim().toUpperCase() === 'HAPUS';
    return (
      <main className="min-h-dvh grid place-items-center p-6 bg-bg">
        <div className="card p-6 max-w-sm w-full">
          <h1 className="text-lg font-extrabold">Maaf, ada yang tidak beres</h1>
          <p className="text-sm text-muted mt-1">Data Anda tetap tersimpan terenkripsi di perangkat. Coba muat ulang dulu.</p>
          <button type="button" className="btn-primary w-full mt-4" onClick={() => window.location.reload()}>Muat ulang</button>
          <details className="mt-4">
            <summary className="text-sm font-semibold cursor-pointer min-h-11 flex items-center">Masih bermasalah? Reset data demo</summary>
            <p className="text-sm text-muted mt-2">Semua data di perangkat ini dihapus, lalu Anda membuat toko baru (bisa memilih data contoh). Ketik HAPUS untuk melanjutkan.</p>
            <label htmlFor="eb-hapus" className="field-label mt-2">Ketik HAPUS</label>
            <input id="eb-hapus" className="input" value={this.state.konfirmasi} onChange={(e) => this.setState({ konfirmasi: e.target.value })} />
            <button type="button" className="btn-danger w-full mt-3" disabled={!ok} onClick={() => { hapusSemua(); window.location.reload(); }}>Reset data demo</button>
          </details>
        </div>
      </main>
    );
  }
}
