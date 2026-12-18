import { useEffect, useRef, useState } from 'react';
import { Camera, ScanBarcode, TriangleAlert, SwitchCamera, Keyboard } from 'lucide-react';
import { Modal, Field } from './ui.jsx';

const FORMATS = ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code'];

/**
 * Scanner Barcode / QR via Kamera HP/Laptop (offline-first, memakai BarcodeDetector API native browser).
 * Dilengkapi fallback input manual & kompatibel dengan USB/Bluetooth barcode scanner.
 */
export default function BarcodeScanner({ open, onClose, onDeteksi, judul = 'Scan Barcode / QR Produk', contohProduk = [] }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const deteksiRef = useRef(onDeteksi);
  deteksiRef.current = onDeteksi;

  const [facing, setFacing] = useState('environment');
  const [status, setStatus] = useState('memuat'); // 'memuat' | 'aktif' | 'tidak-didukung' | 'error'
  const [pesanErr, setPesanErr] = useState('');
  const [manual, setManual] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    let aktif = true;
    let timer = null;

    const hentikan = () => {
      clearInterval(timer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => { try { t.stop(); } catch { /* */ } });
        streamRef.current = null;
      }
    };

    async function mulai() {
      setStatus('memuat');
      setPesanErr('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setPesanErr('Kamera tidak tersedia di perangkat/browser ini. Gunakan input kode manual atau barcode scanner USB.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (!aktif) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if (typeof window.BarcodeDetector !== 'function') {
          setStatus('tidak-didukung');
          setPesanErr('Kamera aktif, namun deteksi otomatis BarcodeDetector belum tersedia di browser ini (gunakan Chrome/Edge Android/Desktop). Anda tetap bisa ketik kode barcode di bawah.');
          return;
        }
        let detector;
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          const pakai = FORMATS.filter((f) => supported.includes(f));
          detector = new window.BarcodeDetector({ formats: pakai.length ? pakai : undefined });
        } catch {
          detector = new window.BarcodeDetector();
        }
        setStatus('aktif');
        let sedangCek = false;
        timer = setInterval(async () => {
          if (!aktif || sedangCek || !videoRef.current || videoRef.current.readyState < 2) return;
          sedangCek = true;
          try {
            const hasil = await detector.detect(videoRef.current);
            if (hasil?.length && hasil[0].rawValue) {
              const kode = String(hasil[0].rawValue).trim();
              if (kode) {
                hentikan();
                deteksiRef.current?.(kode);
              }
            }
          } catch { /* abaikan frame error */ }
          finally { sedangCek = false; }
        }, 220);
      } catch (e) {
        if (!aktif) return;
        setStatus('error');
        setPesanErr(e?.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Izinkan akses kamera di browser untuk memindai barcode, atau ketik kode di bawah.'
          : 'Kamera tidak dapat diakses. Pastikan tidak sedang dipakai aplikasi lain, atau ketik kode barcode di bawah.');
      }
    }

    mulai();
    return () => { aktif = false; hentikan(); };
  }, [open, facing]);

  const kirimManual = (e) => {
    e?.preventDefault();
    const kode = manual.trim();
    if (!kode) return;
    setManual('');
    onDeteksi?.(kode);
  };

  return (
    <Modal open={open} onClose={onClose} title={judul} subtitle="Arahkan kamera ke barcode kemasan (EAN-13 / QR) atau ketik/scan manual." size="sm">
      <div className="space-y-4">
        <div className="relative rounded-2xl overflow-hidden bg-ink aspect-[4/3] grid place-items-center">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          {(status === 'aktif' || status === 'memuat') && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-4/5 h-1/2 rounded-2xl border-2 border-[#7DD3FC] shadow-[0_0_0_999px_rgba(12,35,64,0.45)] relative">
                <span className="absolute inset-x-3 top-1/2 h-0.5 bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]" />
              </div>
            </div>
          )}
          {status === 'memuat' && (
            <div className="absolute inset-0 bg-ink/70 text-white flex flex-col items-center justify-center gap-2 text-sm font-semibold">
              <Camera size={28} className="text-[#7DD3FC]" />Menyalakan kamera…
            </div>
          )}
          {status === 'error' && (
            <div className="absolute inset-0 bg-ink/90 text-white p-5 flex flex-col items-center justify-center text-center gap-2">
              <TriangleAlert size={30} className="text-[#FCD34D]" />
              <p className="text-sm font-semibold leading-relaxed">{pesanErr}</p>
            </div>
          )}
          {status === 'aktif' && (
            <button type="button" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
              className="press absolute top-2.5 right-2.5 size-10 rounded-full bg-ink/70 text-white grid place-items-center" aria-label="Ganti kamera depan/belakang" title="Ganti kamera">
              <SwitchCamera size={18} />
            </button>
          )}
        </div>

        {status === 'tidak-didukung' && (
          <p className="text-xs rounded-xl bg-warn-50 text-warn-700 p-3 font-semibold">{pesanErr}</p>
        )}

        <form onSubmit={kirimManual} className="space-y-2.5">
          <Field label="Atau ketik / pindai barcode manual" htmlFor="bc-manual">
            <div className="flex gap-2">
              <input id="bc-manual" className="input num flex-1" placeholder="mis. 8991002100011" value={manual} onChange={(e) => setManual(e.target.value.slice(0, 40))} />
              <button type="submit" className="btn-primary px-4" disabled={!manual.trim()}><ScanBarcode size={18} />Pakai</button>
            </div>
          </Field>
          {contohProduk.length > 0 && (
            <div>
              <p className="text-xs text-muted mb-1.5 flex items-center gap-1"><Keyboard size={13} />Uji cepat barcode katalog:</p>
              <div className="flex flex-wrap gap-1.5">
                {contohProduk.slice(0, 4).map((p) => (
                  <button key={p.id} type="button" className="chip text-xs" onClick={() => onDeteksi?.(p.barcode)}>{p.nama.split(' ')[0]} · <span className="num">{p.barcode.slice(-4)}</span></button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </Modal>
  );
}
