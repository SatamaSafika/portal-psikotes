// Tipe data dari API backend (lihat backend/README.md). Tidak ada kunci soal di sini kecuali hasil periksa latihan.

export type JenisTes = 'TIU5' | 'TIU6' | 'KORAN' | 'PAPI' | 'SJT';

/**
 * Urutan baku tes di dashboard HC: Kraepelin (Koran), TIU 5, TIU 6, Papikostik (Panduan Bridging v1.5; B-12, D-19).
 * Dipakai untuk filter, urutan tes per peserta di Review, Detail jawaban, Cetak, dan lembar Excel.
 * SJT menyusul di B-10 (hasil dan skoring); sampai itu tidak masuk filter hasil.
 */
export const DAFTAR_TES: JenisTes[] = ['KORAN', 'TIU5', 'TIU6', 'PAPI'];

/** Nama tes untuk dashboard HC (monitoring dan penilaian). Jangan dipakai di halaman peserta. */
export const LABEL_TES: Record<JenisTes, string> = {
  TIU5: 'TIU 5',
  TIU6: 'TIU 6',
  KORAN: 'Tes Koran / Kraepelin',
  PAPI: 'Papikostik',
  SJT: 'SJT',
};

/** Urutan baku tes di dashboard HC (Koran, TIU 5, TIU 6). */
export const DAFTAR_TES_PESERTA: JenisTes[] = ['KORAN', 'TIU5', 'TIU6'];

/**
 * Slug netral tes di portal peserta (B-04, D-12): "tes-1" sampai "tes-9". Peserta tidak pernah melihat kode tes;
 * jenis tes ditentukan server dari level token.
 */
export const POLA_SLUG_TES = /^tes-[1-9]$/;
/** Slug landing level, contoh "operator", "senior-manager" (sama dengan tes.json di server). */
export const POLA_SLUG_LEVEL = /^[a-z]+(-[a-z]+)*$/;

/** "tes-2" menjadi "Tes 2" (revisi HC 10 November 2026: nama tes disamarkan di portal peserta). */
export function labelTesPeserta(slug: string | null | undefined): string {
  return slug && POLA_SLUG_TES.test(slug) ? `Tes ${slug.slice(4)}` : '';
}

/** Satu kartu di landing level. ikon = nama ikon generik dari server. */
export interface KartuLanding {
  tes: string;
  label: string;
  ikon: string;
}

/** GET /api/peserta/level/:slug. aktif false = level belum tersedia atau tidak dikenal. */
export interface LandingLevel {
  aktif: boolean;
  kartu: KartuLanding[];
}

/** Balasan masuk: slug tes dan slug landing level, tanpa kode tes. */
export interface IdentitasTes {
  tes: string;
  level: string;
}

export const BUTIR_PER_SOAL_TIU6 = 5;

/** Catatan tebal di bawah instruksi TIU 6 (permintaan HC, 19 November 2026). Instruksi utamanya dari bank soal. */
export const CATATAN_ALAS_TIU6 =
  'Guntingan bangun datar yang diarsir/berwarna gelap merupakan alas dari bangun ruang tersebut.';

/**
 * Bentuk tampilan pengerjaan dari server (B-07, K-28): menjelaskan bentuk soal, bukan nama alat tes.
 * lajur-angka = Koran, pilihan-gambar = TIU 5, benar-salah-gambar = TIU 6, dua-pernyataan = Papikostik, situasi = SJT.
 */
export type BentukTes = 'lajur-angka' | 'pilihan-gambar' | 'benar-salah-gambar' | 'dua-pernyataan' | 'situasi';

/**
 * GET /api/peserta/saya. Tanpa kode jenis tes (K-28): tampilan dipilih dari bentuk; label dan tautan peserta
 * memakai tes dan level.
 */
export interface InfoUjian {
  bentuk: BentukTes;
  /** Slug tes, contoh "tes-2". */
  tes: string;
  /** Slug landing level, contoh "operator". */
  level: string;
  nama: string;
  nama_sesi: string;
  status: string;
  waktu_tutup: string;
  mulai_pada: string | null;
  batas_selesai: string | null;
  sisa_detik: number | null;
  /** Detik setelah batas menurut server (0 bila belum lewat, null bila belum mulai). B-07 lanjutan. */
  lewat_detik?: number | null;
  berjalan_ms: number | null;
  durasi_detik: number;
  /**
   * true: durasi hanya anjuran (dua-pernyataan, 5.4.2). Tanpa kirim otomatis di 00:00; timer berganti hitung naik.
   * Opsional supaya respons lama tetap terbaca sebagai batas keras.
   */
  waktu_anjuran?: boolean;
  /** TIU 5: 30, TIU 6: 8 Soal, Koran: 988, Papikostik: 90. */
  jumlah_soal: number;
  /** TIU 5: 30, TIU 6: 40 butir, Koran: 988, Papikostik: 90. */
  jumlah_nomor: number;
  /** Hanya Koran: jumlah halaman (13). */
  jumlah_halaman: number | null;
}

export interface ItemLatihan {
  nomor: number;
  gambar: string;
  jumlah_butir?: number;
}

/** GET /api/peserta/latihan (tanpa kunci) */
export interface DataLatihan {
  instruksi: string | null;
  latihan: ItemLatihan[];
}

/** POST /api/peserta/latihan/periksa */
export type HasilPeriksa =
  | { benar: boolean; kunci: string; penjelasan?: string }
  | { butir: { butir: number; benar: boolean; kunci: string }[] };

/** GET /api/peserta/soal (TIU, tanpa kunci) */
export interface SoalPublik {
  nomor: number;
  gambar: string;
  jumlah_butir?: number;
}

/** GET /api/peserta/soal untuk bentuk dua-pernyataan: urutan tetap, tanpa kode dimensi (B-07). */
export interface SoalPapi {
  nomor: number;
  a: string;
  b: string;
}

export interface DataSoalPapi {
  instruksi: string;
  soal: SoalPapi[];
}

/** GET /api/peserta/soal untuk bentuk situasi: urutan tetap, tanpa bobot dan tanpa kompetensi (B-09). */
export interface SoalSjt {
  nomor: number;
  situasi: string;
  pilihan: { huruf: string; teks: string }[];
}

export interface DataSoalSjt {
  soal: SoalSjt[];
}

/** Kotak instruksi singkat di atas pernyataan (prototipe v54 layar 18). Teks lengkap dari bank di layar Instruksi. */
export const INSTRUKSI_SINGKAT_PAPI =
  'setiap nomor memiliki dua pernyataan. Pilihlah salah satu pernyataan yang paling sesuai dengan diri Anda. Anda harus memilih salah satu yang dominan serta mengisi semua nomor.';

/**
 * Teks peserta waktu anjuran dua-pernyataan (5.4.2), disetujui pemilik proyek 9 Desember 2026 (D-28 no. 3).
 * Netral: tanpa nama alat tes dan tanpa nama perusahaan.
 */
export const TEKS_WAKTU_ANJURAN = {
  /** (a) Pemberitahuan singkat saat sisa 5 menit. */
  sisaLimaMenit: 'Waktu yang disarankan tinggal 5 menit. Semua nomor wajib dijawab.',
  /** (b) Pita menetap saat 00:00. */
  pitaHabis: 'Waktu yang disarankan sudah habis. Selesaikan semua nomor secepatnya.',
  /** (c) Kalimat tambahan di instruksi. */
  instruksi: 'Semua nomor wajib dijawab. Kerjakan secepat mungkin; waktu yang disarankan 15 menit.',
  /** (d) Di samping penghitung saat Kirim belum aktif. */
  kirimBelumAktif: 'Jawaban dapat dikirim setelah semua nomor terjawab.',
  /** (e) Halaman akhir batas pengaman 30 menit. */
  dihentikan:
    'Tes ini dihentikan karena tidak ada jawaban baru selama 30 menit. Jawaban yang sudah tersimpan tidak hilang. Silakan hubungi pengawas.',
} as const;

/** Pemberitahuan (a) muncul saat sisa waktu anjuran mencapai sekian detik. */
export const SISA_PEMBERITAHUAN_DETIK = 300;
/** Pemberitahuan (a) hilang sendiri setelah sekian milidetik (atau ditutup peserta). */
export const LAMA_PEMBERITAHUAN_MS = 8000;

export interface JawabanTersimpan {
  nomor: number;
  jawaban: string | null;
}
