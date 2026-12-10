// Hitung mundur berdasarkan sisa waktu dari server, bukan jam peserta.
// Jam browser hanya dipakai untuk mengukur selang sejak sisa waktu terakhir diterima.

/** "mm:ss", tidak pernah negatif. */
export function formatSisa(detik: number): string {
  const d = Math.max(0, Math.floor(detik));
  return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`;
}

/** "10 menit", "9 menit 32 detik". */
export function formatDurasi(detik: number): string {
  const m = Math.floor(detik / 60);
  const s = detik % 60;
  if (m === 0) return `${s} detik`;
  return s === 0 ? `${m} menit` : `${m} menit ${s} detik`;
}

export class HitungMundur {
  private akhirMs: number;

  /**
   * sisaDetik dari server, diterimaMs = performance.now() saat respons diterima. lewatDetik (B-07 lanjutan) = detik
   * setelah batas menurut server; dipakai bila sisa sudah 0, supaya hitung naik tetap mengikuti jam server.
   */
  constructor(sisaDetik: number, diterimaMs: number, lewatDetik = 0) {
    this.akhirMs = HitungMundur.akhir(sisaDetik, diterimaMs, lewatDetik);
  }

  private static akhir(sisaDetik: number, diterimaMs: number, lewatDetik: number): number {
    return diterimaMs + (sisaDetik > 0 ? sisaDetik : -Math.max(0, lewatDetik)) * 1000;
  }

  /** Menyamakan ulang dengan sisa waktu terbaru dari server. */
  sinkron(sisaDetik: number, diterimaMs: number, lewatDetik = 0): void {
    this.akhirMs = HitungMundur.akhir(sisaDetik, diterimaMs, lewatDetik);
  }

  /** Sisa detik (dibulatkan ke atas) pada saat sekarangMs. */
  sisa(sekarangMs: number): number {
    return Math.max(0, Math.ceil((this.akhirMs - sekarangMs) / 1000));
  }

  /** Detik setelah batas (dibulatkan ke bawah), 0 sebelum batas. Untuk hitung naik waktu tambahan (5.4.2). */
  lewat(sekarangMs: number): number {
    return Math.max(0, Math.floor((sekarangMs - this.akhirMs) / 1000));
  }
}
