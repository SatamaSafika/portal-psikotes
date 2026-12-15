// Tipe data API admin (lihat backend/README.md). Tanpa kunci soal.
import type { JenisTes } from '../core/model';

export interface Interval {
  dikerjakan: number;
  benar: number;
  salah: number;
}

/** INDIVIDU = token per peserta; KELOMPOK = sesi serentak, satu token per tes dengan kuota. */
export type ModeSesi = 'INDIVIDU' | 'KELOMPOK';

/** Semua kode tes di form Buat sesi tes (B-05), termasuk yang belum tersedia. Data tersimpan masih JenisTes. */
export type KodeTes = 'KORAN' | 'TIU5' | 'TIU6' | 'PAPI' | 'SJT';

/** Nama tes untuk HC di form Buat sesi tes, urut baku. Tidak dipakai di halaman peserta. */
export const LABEL_KODE_TES: Record<KodeTes, string> = {
  KORAN: 'Tes Koran / Kraepelin',
  TIU5: 'TIU 5',
  TIU6: 'TIU 6',
  PAPI: 'Papikostik',
  SJT: 'Situational Judgement Tes',
};

export interface LevelAdmin {
  /** OPERATOR, FOREMAN, ..., SENIOR_MANAGER */
  kode: string;
  label: string;
  /** Level belum aktif tampil "belum tersedia" dan tidak bisa dipilih. */
  aktif: boolean;
  /** Paket tes level ini, urut baku. */
  tes: KodeTes[];
}

/** GET /api/admin/level (dari tes.json di server). */
export interface PilihanLevel {
  urutan: KodeTes[];
  /** Tes yang sudah ada di aplikasi. */
  tersedia: KodeTes[];
  level: LevelAdmin[];
}

/** Jadwal satu tes saat membuat sesi. */
export interface JadwalBaru {
  tes: KodeTes;
  tanggal: string;
  waktu_buka: string;
  waktu_tutup: string;
}

export interface SesiRingkas {
  id: number;
  nama_sesi: string;
  mode: ModeSesi;
  /** Level jabatan sesi (db/14), contoh OPERATOR. */
  level: string;
  tanggal: string;
  waktu_buka: string;
  waktu_tutup: string;
  daftar_tes: string;
  bank_versi: string;
  jumlah_peserta: number;
  jumlah_token: number;
  belum_dipakai: number;
  berjalan: number;
  selesai: number;
  dicabut: number;
}

export interface JadwalTes {
  tes: JenisTes;
  tanggal: string;
  waktu_buka: string;
  waktu_tutup: string;
}

export interface UjianAdmin {
  ujian_id: number;
  /** Individu: email undangan. Serentak: email dari peserta, null untuk catatan sebelum revisi HC 19 November 2026. */
  email: string | null;
  kelompok_id: number | null;
  nama: string | null;
  jenis_tes: JenisTes;
  tanggal: string;
  waktu_buka: string;
  waktu_tutup: string;
  status: string;
  mulai_pada: string | null;
  selesai_pada: string | null;
  jumlah_benar: number | null;
  jumlah_salah: number | null;
  jumlah_dijawab: number | null;
  n_koran: number | null;
  kategori: string | null;
  skor_akhir: number | null;
  ringkasan_interval: Interval[] | null;
  aturan_versi: string | null;
  undangan_dikirim_pada: string | null;
  /** Token individu, selalu tampil untuk audit trail (revisi HC 19 November 2026). Null bila dibuat sebelum fitur ini. */
  token: string | null;
}

export interface DetailSesi extends SesiRingkas {
  template_subjek: string;
  template_isi: string;
  /** Hanya sesi serentak: penerima email token (PIC). */
  email_penerima: string | null;
  jadwal: JadwalTes[];
  ujian: UjianAdmin[];
  /** Hanya sesi serentak: satu token per tes. */
  kelompok: KelompokAdmin[];
}

export type StatusKelompok = 'BELUM_MULAI' | 'AKTIF' | 'PENUH' | 'SELESAI' | 'DICABUT';

export interface KelompokAdmin extends JadwalTes {
  kelompok_id: number;
  kuota: number;
  terpakai: number;
  status: StatusKelompok;
  email_dikirim_pada: string | null;
  /** Token kelompok, selalu tampil untuk audit trail (revisi HC 19 November 2026). Null bila dibuat sebelum fitur ini. */
  token: string | null;
}

export const LABEL_STATUS_KELOMPOK: Record<StatusKelompok, string> = {
  BELUM_MULAI: 'Belum mulai',
  AKTIF: 'Aktif',
  PENUH: 'Penuh',
  SELESAI: 'Jadwal selesai',
  DICABUT: 'Dibatalkan',
};

export interface TokenKelompokBaru extends JadwalTes {
  kelompok_id: number;
  /** Token mentah: hanya ada di respons pembuatan, tidak pernah dari GET. */
  token: string;
}

/** Email token kelompok untuk penerima (PIC). */
export interface EmailKelompok {
  email: string;
  subjek: string;
  isi: string;
  mailto: string;
  mailtoTerlaluPanjang: boolean;
}

/** Email yang disusun dari token tersimpan, beserta token di dalamnya supaya pratinjau bisa menyamarkannya. */
export interface EmailTersimpan extends EmailKelompok {
  token: { token: string }[];
}

export interface PesertaKelompok {
  ujian_id: number;
  nama: string;
  /** Email dari peserta saat verifikasi. Null untuk peserta sebelum revisi HC 19 November 2026. */
  email: string | null;
  masuk_pada: string;
  status: string;
  /** Ada peserta lain di token ini dengan nama sama (tidak ditolak, hanya ditandai). */
  nama_kembar: boolean;
  /** Waktu peserta memilih "Saya Setuju" dan versi teksnya. */
  persetujuan_pada: string | null;
  persetujuan_versi: string | null;
}

export interface TokenPeserta extends JadwalTes {
  ujian_id: number;
  /** Token mentah: hanya ada di respons pembuatan, tidak pernah dari GET. */
  token: string;
}

export interface Undangan {
  email: string;
  nama: string | null;
  subjek: string;
  isi: string;
  mailto: string;
  mailtoTerlaluPanjang: boolean;
  token: TokenPeserta[];
}

export interface Template {
  subjek: string;
  isi: string;
}

export type StatusJadwal = 'BELUM_MULAI' | 'BERJALAN' | 'SELESAI';

export interface JadwalHariIni {
  sesi_id: number;
  nama_sesi: string;
  jenis_tes: JenisTes;
  mode: ModeSesi;
  /** Individu: jumlah token. Serentak: jumlah peserta yang sudah masuk (n dari kuota). */
  jumlah_peserta: number;
  kuota: number | null;
  /** HH:MM */
  waktu_buka: string;
  waktu_tutup: string;
  status: StatusJadwal;
}

export interface Ringkasan {
  /** Tanggal hari ini menurut jam server (YYYY-MM-DD, B-15). Opsional supaya server lama tetap terbaca. */
  tanggal_server?: string;
  total_selesai: number;
  selesai_hari_ini: number;
  sedang_mengerjakan: number;
  jadwal_hari_ini: JadwalHariIni[];
}

export interface BarisHasil {
  ujian_id: number;
  sesi_id: number | null;
  nama_sesi: string;
  tanggal: string;
  jenis_tes: JenisTes;
  /** Kode level jabatan dari baris ujian (db/14), contoh OPERATOR. Baris lama dibaca OPERATOR oleh server. */
  level?: string;
  mode: ModeSesi;
  email: string | null;
  nama: string | null;
  /** Departemen Asal atau Yang Dilamar (db/16, B-16); null untuk baris sebelum fitur ini. Tampilkan lewat PesertaHasil. */
  departemen?: string | null;
  status: string;
  selesai_pada: string | null;
  jumlah_benar: number | null;
  jumlah_salah: number | null;
  jumlah_dijawab: number | null;
  n_koran: number | null;
  kategori: string | null;
  skor_akhir: number | null;
  ringkasan_interval: Interval[] | null;
  /**
   * Koran: empat aspek Kraepelin dan cek kewajaran (B-06); null untuk Koran yang belum dihitung ulang dengan aturan v3.
   * Papikostik: skor per dimensi dan kecocokan jabatan (B-08); null bila belum dihitung atau TIDAK_SELESAI.
   * SJT: persentase per kompetensi, nilai akhir, dan keputusan (B-10); null bila belum dihitung.
   * null untuk TIU. Baca lewat rinciKoran / rinciPapi / rinciSjt (admin-alat), jangan langsung.
   */
  hasil_rinci?: HasilRinciKoran | HasilRinciPapi | HasilRinciSjt | null;
  /** Bukti persetujuan; null untuk ujian sebelum fitur persetujuan. */
  persetujuan_pada: string | null;
  persetujuan_versi: string | null;
  /** Catatan / komentar HC (revisi HC 19 November 2026), sama untuk semua tes peserta di laporan yang sama. */
  catatan_hc: string | null;
  catatan_hc_pada: string | null;
  catatan_hc_oleh: string | null;
}

/** Ketentuan tiap tes dari server (tes.json dan skoring.json) untuk kolom Keterangan dan kalimat kewajaran Review (B-12). */
export interface KetentuanTes {
  KORAN: { durasi_detik: number; interval_detik: number; jumlah_interval: number; kewajaran_kualitas_maks_persen: number };
  TIU5: { durasi_detik: number; jumlah_soal: number };
  TIU6: { durasi_detik: number; jumlah_soal: number; butir_per_soal: number };
  /** Papikostik (B-08): durasi anjuran (bukan batas keras), jumlah nomor, skor maksimal per dimensi, batas pengaman. */
  PAPI?: {
    anjuran_detik: number;
    jumlah_nomor: number;
    skor_maks: number;
    batas_pengaman_detik: number;
    /** Rentang kategori dimensi untuk legenda Review; opsional untuk server sebelum B-08 commit 4. */
    kategori?: { kategori: string; min: number; maks: number }[];
  };
  /** SJT (B-10): durasi dan jumlah soal per kode level, nama kompetensi urut baku, ambang Tinggi, ambang keputusan. */
  SJT?: {
    durasi_detik: Partial<Record<string, number>>;
    jumlah_soal: Partial<Record<string, number>>;
    kompetensi: { kode: string; nama: string }[];
    tinggi_min_persen: number;
    keputusan: { min_persen: number; keputusan: string }[];
  };
}

/** Satu kompetensi SJT. persen hanya tampilan (1 desimal); kategori dihitung server dari pecahan tepat. */
export interface KompetensiSjt {
  kode: string;
  jumlah_soal: number;
  skor: number;
  skor_maks: number;
  persen: number;
  kategori: string;
}

/** Isi HasilRinci SJT (backend modules/skoring/sjt.ts). */
export interface HasilRinciSjt {
  jenis: 'SJT';
  /** false bila ada jawaban tersimpan yang tidak sah: tanpa skor. */
  valid: boolean;
  jumlah_soal: number;
  jumlah_dijawab: number;
  /** Urutan baku kompetensi. Kosong bila tidak valid. */
  kompetensi: KompetensiSjt[];
  /** Tampilan saja (2 desimal). null bila tidak valid. */
  nilai_akhir: number | null;
  /** Dari pecahan tepat di server. null bila tidak valid. */
  keputusan: string | null;
}

/** Nama dimensi Papikostik dari server (hanya nama, tanpa interpretasi), untuk layar HC (B-08 commit 4, prototipe v54). */
export interface NamaDimensiPapi {
  kode: string;
  nama: string;
}

/** Satu dimensi Papikostik: kode PAPI standar, skor 0-9, kategori Tinggi/Sedang/Rendah. */
export interface DimensiPapi {
  kode: string;
  skor: number;
  kategori: string;
  /** Skor <= 1 atau >= 8, untuk wawancara. Hanya kolom Excel (D-31). */
  ekstrem: boolean;
}

/** Satu dimensi penentu kecocokan jabatan. Keputusan dari skor bulat; proporsi hanya tampilan. */
export interface KecocokanPapi {
  dimensi: string;
  skor: number;
  proporsi_persen: number;
  arah: '>=' | '<=';
  ambang: number;
  sesuai: boolean;
}

/** Isi HasilRinci Papikostik (backend modules/skoring/papikostik.ts). */
export interface HasilRinciPapi {
  jenis: 'PAPI';
  valid: boolean;
  /** BELUM_LENGKAP: kurang dari jumlah nomor. TIDAK_SAH: jawaban selain A/B atau total tidak cocok. */
  alasan_tidak_valid: 'BELUM_LENGKAP' | 'TIDAK_SAH' | null;
  jumlah_dijawab: number;
  jumlah_nomor: number;
  /** 20 dimensi urut laporan (G sampai W). Kosong bila tidak valid. */
  dimensi: DimensiPapi[];
  /** Dimensi penentu level peserta. Kosong bila tidak valid. */
  kecocokan: KecocokanPapi[];
  durasi_detik: number | null;
  anjuran_detik: number;
  kelebihan_detik: number | null;
}

/** Teks interpretasi satu kategori dimensi Papikostik. */
export interface TeksNormaPapi {
  interpretasi: string;
  kesimpulan: string;
}

/**
 * Norma Papikostik dari GET /api/admin/papikostik/norma (B-08 commit 3): nama dimensi, interpretasi per kategori,
 * definisi dimensi penentu per level. RAHASIA: hanya dirender di Cetak PDF dan Ekspor Excel, tidak di layar.
 */
export interface NormaPapi {
  bank_versi: string;
  versi: string;
  /** Urutan laporan (G sampai W). */
  dimensi: ({ kode: string; nama: string } & Record<'Tinggi' | 'Sedang' | 'Rendah', TeksNormaPapi>)[];
  /** Per kode level, per kode dimensi penentu. */
  definisi_penentu: Record<string, Record<string, { nama: string; definisi: string }>>;
}

/**
 * Norma SJT dari GET /api/admin/sjt/norma (B-10 commit 3): nama dan definisi kompetensi per kategori, deskripsi hasil
 * asesmen per keputusan akhir. RAHASIA: hanya dirender di Cetak PDF dan Ekspor Excel, tidak di layar.
 */
export interface NormaSjt {
  bank_versi: string;
  versi: string;
  /** Urutan baku kompetensi; teks definisi per label kategori (Tinggi, Rendah). */
  kompetensi: ({ kode: string; nama: string } & Record<string, string>)[];
  keputusan: { keputusan: string; deskripsi: string }[];
}

/** Satu aspek Kraepelin. null = tidak dapat dihitung (K-29), ditampilkan "–". */
export interface NilaiAspek {
  nilai: number | null;
  skor: number | null;
  kategori: string | null;
}

/** Isi HasilRinci Koran (backend modules/skoring/kraepelin.ts, versi_skema 1). */
export interface HasilRinciKoran {
  versi_skema: 1;
  ketahanan: NilaiAspek;
  kualitas: NilaiAspek;
  ketelitian: NilaiAspek;
  kestabilan: NilaiAspek;
  rata_rata_benar: number | null;
  interval_dihitung: number;
  lolos_kewajaran: boolean;
  alasan_kewajaran: ('tanpa_jawaban' | 'interval_kosong' | 'kualitas_rendah')[];
}

/** Catatan HC yang tersimpan beserta waktu dan admin penyimpannya. */
export interface CatatanHc {
  catatan_hc: string | null;
  catatan_hc_pada: string | null;
  catatan_hc_oleh: string | null;
}

/** Satu baris tabel hasil: semua tes seorang peserta dalam satu sesi. */
export interface PesertaHasil {
  kunci: string;
  nama: string;
  email: string | null;
  /** Kode level jabatan peserta (dari tes pertamanya), contoh OPERATOR. */
  level: string;
  /** Departemen dari semua tes peserta: nilai unik digabung " / ", "—" bila tidak ada (baris sebelum B-16). */
  departemen: string;
  sesi_id: number | null;
  nama_sesi: string;
  mode: ModeSesi;
  /** Tanggal tes yang berbeda, urut (YYYY-MM-DD). */
  tanggal: string[];
  /** Hanya tes yang sudah selesai, urut baku. */
  tes: BarisHasil[];
  /** Ada catatan lain dengan nama sama untuk tes yang sama di sesi ini, jadi tidak digabung otomatis. */
  nama_sama: boolean;
  /** Catatan HC tersimpan terbaru di antara tes peserta ini. */
  catatan: CatatanHc;
}

export interface JawabanNomor {
  nomor: number;
  jawaban: string | null;
  /** null = kosong. Kunci tidak pernah dikirim. Tidak ada untuk Papikostik (tanpa benar/salah). */
  benar?: boolean | null;
  waktu_ms?: number | null;
  /** Papikostik: kode dimensi pernyataan yang dipilih (B-08); null bila kosong. */
  dimensi?: string | null;
  /** SJT: kode kompetensi soal (B-10). */
  kompetensi?: string;
  /** SJT: skor soal 0-4 (bobot pilihan terpilih, 0 bila kosong). Bobot pilihan lain tidak dikirim. */
  skor?: number;
}

export const LABEL_STATUS: Record<string, string> = {
  BELUM_DIPAKAI: 'Belum dipakai',
  BERJALAN: 'Sedang dikerjakan',
  DIKIRIM: 'Selesai',
  WAKTU_HABIS: 'Selesai (waktu habis)',
  DICABUT: 'Dibatalkan',
  KEDALUWARSA: 'Kedaluwarsa',
  /** Papikostik dihentikan batas pengaman 30 menit tanpa jawaban baru (B-07 lanjutan, db/15). Tanpa skor. */
  TIDAK_SELESAI: 'Tidak selesai',
};
