// Aturan kapan pengerjaan masih menerima jawaban (B-07 lanjutan, Panduan Bridging v1.11 5.4.2, D-26 s.d. D-29).
// - Koran, TIU 5, TIU 6: batas keras BatasSelesai + toleransi kirim, lalu WAKTU_HABIS (terkirim otomatis). Tidak berubah.
// - Papikostik: BatasSelesai hanya batas anjuran (tanpa kirim paksa). Ujian berjalan selama jawaban terakhir
//   (atau waktu mulai bila belum ada jawaban) belum lewat batas pengaman; setelah itu TIDAK_SELESAI tanpa skor.
// Potongan SQL di sini dipakai bersama oleh repo pengerjaan dan repo peserta, supaya aturan yang sama berlaku
// untuk simpan, kirim, sesi peserta, dan penutupan berkala. Semua nilai masuk lewat parameter (isiParameter).
import sql from 'mssql';
import { muatTes } from '../../config/tes.js';
import type { JenisTes } from '../token/undangan.js';

/** Tes yang batas waktunya hanya anjuran (D-26). Kode dari program, bukan masukan pengguna. */
export const TES_WAKTU_ANJURAN: JenisTes = 'PAPI';

export interface BatasWaktu {
  /** Detik setelah BatasSelesai yang masih diterima untuk tes berbatas keras (jaringan). */
  toleransiDetik: number;
  /** Detik tanpa jawaban baru sebelum Papikostik dihentikan (D-27: 30 menit). */
  pengamanDetik: number;
}

/**
 * Batas pengaman uji coba: BATAS_PENGAMAN_UJI_DETIK di .env memperpendek batas pengaman, supaya penghentian
 * bisa diuji tanpa menunggu 30 menit. Diabaikan bila NODE_ENV=production (sama seperti DURASI_UJI_DETIK).
 */
export function batasPengamanUji(): number | null {
  const nilai = process.env.BATAS_PENGAMAN_UJI_DETIK;
  if (!nilai || process.env.NODE_ENV === 'production') return null;
  const n = Number(nilai);
  if (!Number.isInteger(n) || n <= 0) throw new Error('BATAS_PENGAMAN_UJI_DETIK harus bilangan bulat positif');
  return n;
}

/** Batas waktu dari tes.json (atau batas pengaman uji coba di luar produksi). */
export function batasWaktu(): BatasWaktu {
  const k = muatTes();
  return {
    toleransiDetik: k.pengerjaan.toleransi_kirim_detik,
    pengamanDetik: batasPengamanUji() ?? k.tes.PAPI.batas_pengaman_detik,
  };
}

/** Mengisi parameter yang dipakai potongan SQL di bawah. */
export function isiParameter(req: sql.Request, b: BatasWaktu): sql.Request {
  return req
    .input('toleransi', sql.Int, b.toleransiDetik)
    .input('pengaman', sql.Int, b.pengamanDetik)
    .input('jenisAnjuran', sql.VarChar(10), TES_WAKTU_ANJURAN);
}

/** Alias tabel ujian di query. Dibatasi pola supaya tidak pernah menyusun SQL dari teks sembarang. */
function cekAlias(a: string): string {
  if (!/^[a-z]$/.test(a)) throw new Error('Alias tabel tidak sah');
  return a;
}

/** Aktivitas terakhir: jawaban terakhir disimpan (DijawabPada), atau MulaiPada bila belum ada jawaban (D-27). */
export function sqlAktivitasTerakhir(alias: string): string {
  const a = cekAlias(alias);
  return `COALESCE((SELECT MAX(j.DijawabPada) FROM dbo.HCIS_Psikotes_Jawaban j WHERE j.UjianId = ${a}.Id), ${a}.MulaiPada)`;
}

/** Pengerjaan masih menerima jawaban dan kiriman. */
export function sqlMasihBerjalan(alias: string): string {
  const a = cekAlias(alias);
  return `(${a}.Status = 'BERJALAN' AND ${a}.MulaiPada IS NOT NULL AND (
      (${a}.JenisTes <> @jenisAnjuran AND SYSDATETIME() <= DATEADD(SECOND, @toleransi, ${a}.BatasSelesai))
      OR (${a}.JenisTes = @jenisAnjuran AND SYSDATETIME() < DATEADD(SECOND, @pengaman, ${sqlAktivitasTerakhir(a)}))))`;
}

/** Papikostik yang masih BERJALAN tetapi sudah lewat batas pengaman: siap ditandai TIDAK_SELESAI. */
export function sqlLewatPengaman(alias: string): string {
  const a = cekAlias(alias);
  return `(${a}.Status = 'BERJALAN' AND ${a}.MulaiPada IS NOT NULL AND ${a}.JenisTes = @jenisAnjuran
      AND SYSDATETIME() >= DATEADD(SECOND, @pengaman, ${sqlAktivitasTerakhir(a)}))`;
}

/**
 * Kelebihan waktu Papikostik = maks(0, durasi - batas anjuran), dalam detik (5.4.2). Dipakai laporan (B-08, B-13).
 * Durasi = SelesaiPada - MulaiPada menurut jam server.
 */
export function kelebihanDetik(durasiDetik: number, anjuranDetik: number): number {
  return Math.max(0, durasiDetik - anjuranDetik);
}

/** Respons saat ujian ditutup, dibedakan menurut penyebab (kritik pak Kundang: jangan satu pesan untuk semua). */
export type AlasanTutup = 'WAKTU_HABIS' | 'TES_DIHENTIKAN' | 'TES_DITUTUP';

export function responsTutup(alasan: AlasanTutup, pengamanDetik: number): { pesan: string; kode: AlasanTutup } {
  if (alasan === 'TES_DIHENTIKAN') {
    const menit = Math.max(1, Math.round(pengamanDetik / 60));
    return { pesan: `Tes ini dihentikan karena tidak ada jawaban baru selama ${menit} menit.`, kode: alasan };
  }
  if (alasan === 'TES_DITUTUP') return { pesan: 'Tes ini sudah ditutup.', kode: alasan };
  return { pesan: 'Waktu pengerjaan sudah habis', kode: alasan };
}
