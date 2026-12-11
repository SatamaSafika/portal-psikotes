// Menghitung dan menyimpan hasil ujian yang sudah selesai (DIKIRIM atau WAKTU_HABIS).
// Log hanya berisi jumlah atau id ujian, tanpa nama, email, jawaban, atau kunci.
import { adaHitung, LEVEL_SJT, muatSkoring, type KategoriPapi, type KeputusanSjt, type KonfigurasiSkoring } from '../../config/skoring.js';
import { jumlahSoalSjt, muatTes, type KonfigurasiTes } from '../../config/tes.js';
import { hitungHasil, type HasilUjian } from '../skoring/koreksi.js';
import { hitungPapi } from '../skoring/papikostik.js';
import { hitungSjt } from '../skoring/sjt.js';
import type { Level } from '../level/level.js';
import { soalSjtLevel } from '../tes/sjt.js';
import { muatBank, type BankTermuat } from '../tes/bank.js';
import type { NormaPapi } from '../tes/papikostik.js';
import * as repo from './hasil.repo.js';

/** belum_didukung: tes belum punya skoring; jawaban mentah tetap tersimpan untuk dihitung nanti. */
export type StatusHitung = 'dihitung' | 'dilewati' | 'tidak_ada' | 'belum_didukung';

/** Ketentuan tiap tes untuk kolom Keterangan di Review HC (B-12), dari tes.json dan skoring.json. */
export interface KetentuanTes {
  KORAN: { durasi_detik: number; interval_detik: number; jumlah_interval: number; kewajaran_kualitas_maks_persen: number };
  TIU5: { durasi_detik: number; jumlah_soal: number };
  TIU6: { durasi_detik: number; jumlah_soal: number; butir_per_soal: number };
  /** Papikostik (B-08): durasi anjuran (bukan batas keras), jumlah nomor, skor maksimal per dimensi, batas pengaman. */
  PAPI: {
    anjuran_detik: number;
    jumlah_nomor: number;
    skor_maks: number;
    batas_pengaman_detik: number;
    /** Rentang kategori dimensi, untuk legenda Review (prototipe v54: Tinggi 6-9, Sedang 4-5, Rendah 0-3). */
    kategori: KategoriPapi[];
  };
  /** SJT (B-10): durasi dan jumlah soal per level, label kompetensi urut baku, ambang kategori, dan keputusan. */
  SJT: {
    durasi_detik: Partial<Record<Level, number>>;
    jumlah_soal: Partial<Record<Level, number>>;
    kompetensi: { kode: string; nama: string }[];
    tinggi_min_persen: number;
    keputusan: KeputusanSjt[];
  };
}

/**
 * Durasi resmi dari skoring.json (bukan durasi uji coba DURASI_UJI_DETIK), jumlah soal dari tes.json.
 * Fungsi murni, supaya angka di layar HC tidak ditulis tetap di frontend (aturan keras 5).
 */
export function ketentuanTes(skoring: KonfigurasiSkoring, tes: KonfigurasiTes): KetentuanTes {
  return {
    KORAN: {
      durasi_detik: skoring.durasi_detik.KORAN,
      interval_detik: skoring.KORAN.interval_detik,
      jumlah_interval: skoring.durasi_detik.KORAN / skoring.KORAN.interval_detik,
      kewajaran_kualitas_maks_persen: skoring.KORAN.aspek.kewajaran_kualitas_maks_persen,
    },
    TIU5: { durasi_detik: skoring.durasi_detik.TIU5, jumlah_soal: tes.tes.TIU5.jumlah_soal },
    TIU6: { durasi_detik: skoring.durasi_detik.TIU6, jumlah_soal: tes.tes.TIU6.jumlah_soal, butir_per_soal: tes.tes.TIU6.butir_per_soal },
    // Batas pengaman resmi dari tes.json (bukan BATAS_PENGAMAN_UJI_DETIK), sama seperti durasi resmi di atas.
    PAPI: {
      anjuran_detik: skoring.durasi_detik.PAPI,
      jumlah_nomor: tes.tes.PAPI.jumlah_nomor,
      skor_maks: skoring.PAPI.skor_maks,
      batas_pengaman_detik: tes.tes.PAPI.batas_pengaman_detik,
      kategori: skoring.PAPI.kategori.map((k) => ({ ...k })),
    },
    SJT: {
      durasi_detik: { ...skoring.durasi_detik.SJT },
      jumlah_soal: Object.fromEntries(LEVEL_SJT.map((l) => [l, jumlahSoalSjt(tes, l)])),
      kompetensi: tes.tes.SJT.kompetensi.map((kode) => ({ kode, nama: skoring.SJT.kompetensi[kode] ?? kode })),
      tinggi_min_persen: skoring.SJT.kategori_kompetensi.tinggi_min_persen,
      keputusan: skoring.SJT.keputusan.map((k) => ({ ...k })),
    },
  };
}

/**
 * Nama dimensi Papikostik untuk layar HC (B-08 commit 4, prototipe v54: "L - Leadership role"). Hanya kode dan nama,
 * urut laporan; interpretasi, kesimpulan, dan definisi tidak ikut (D-24: hanya PDF/Excel). null bila norma belum ada.
 */
export function namaDimensiPapi(norma: NormaPapi | null): { kode: string; nama: string }[] | null {
  return norma ? norma.dimensi.map((d) => ({ kode: d.kode, nama: d.nama })) : null;
}

/**
 * Nama dimensi dari norma bank aktif. Bank atau norma yang belum tersedia tidak menggagalkan daftar hasil: layar HC
 * menampilkan kode saja (galat bank sudah dicatat saat dimuat, tanpa isi).
 */
export async function namaDimensiBankAktif(): Promise<{ kode: string; nama: string }[] | null> {
  try {
    return namaDimensiPapi((await muatBank(muatTes().bank_aktif)).norma);
  } catch {
    return null;
  }
}

/**
 * Hasil Papikostik dalam bentuk baris ujian: tanpa benar/salah dan tanpa kategori keseluruhan (D-26).
 * Bank atau norma belum tersedia = galat konfigurasi: dilempar supaya ujian tetap "belum dihitung" dan dicoba lagi.
 * Kelebihan waktu dari durasi anjuran resmi skoring.json, bukan durasi uji coba.
 */
export function hasilUjianPapi(bahan: repo.BahanHitung, bank: BankTermuat, skoring: KonfigurasiSkoring): HasilUjian {
  if (!bank.papi) throw new Error(`Bank ${bank.versi} tanpa Papikostik`);
  if (!bank.norma) throw new Error(`Norma Papikostik bank ${bank.versi} belum tersedia`);
  const h = hitungPapi(
    bahan.jawaban,
    bank.papi,
    bank.norma.dimensi.map((d) => d.kode),
    skoring.PAPI,
    bahan.level,
    { durasi_detik: bahan.durasi_detik, anjuran_detik: skoring.durasi_detik.PAPI },
  );
  return {
    jumlah_benar: null,
    jumlah_salah: null,
    jumlah_dijawab: h.jumlah_dijawab,
    skor_mentah: null,
    kategori: null,
    skor_akhir: null,
    n_koran: null,
    ringkasan_interval: null,
    hasil_rinci: h,
  };
}

/**
 * Hasil SJT dalam bentuk baris ujian: semua angka di hasil_rinci, kolom kategori dan skor kosong (label keputusan lebih
 * panjang dari kolom Kategori, dan nilai akhir berdesimal). Bank tanpa soal level ini = galat konfigurasi: dilempar
 * supaya ujian tetap "belum dihitung" dan dicoba lagi setelah bank diperbaiki.
 */
export function hasilUjianSjt(bahan: repo.BahanHitung, bank: BankTermuat, skoring: KonfigurasiSkoring, tes: KonfigurasiTes): HasilUjian {
  const soal = soalSjtLevel(bank.sjt, bahan.level);
  if (!soal) throw new Error(`Bank ${bank.versi} tanpa soal SJT level ${bahan.level}`);
  const h = hitungSjt(bahan.jawaban, soal, tes.tes.SJT.kompetensi, skoring.SJT, tes.tes.SJT.jumlah_pilihan);
  return {
    jumlah_benar: null,
    jumlah_salah: null,
    jumlah_dijawab: h.jumlah_dijawab,
    skor_mentah: null,
    kategori: null,
    skor_akhir: null,
    n_koran: null,
    ringkasan_interval: null,
    hasil_rinci: h,
  };
}

/**
 * Hitung dan simpan hasil satu ujian dari jawaban mentah.
 * "dilewati" bila jawaban mentah sudah terhapus (retensi 3 bulan) padahal sebelumnya ada jawaban,
 * supaya hasil lama tidak tertimpa nol.
 */
export async function hitungDanSimpan(id: number): Promise<StatusHitung> {
  const bahan = await repo.bahanHitung(id);
  if (!bahan) return 'tidak_ada';
  const jenis = bahan.jenis_tes;
  if (!adaHitung(jenis)) return 'belum_didukung';
  if (bahan.jawaban.length === 0 && (bahan.jumlah_dijawab_lama ?? 0) > 0) return 'dilewati';

  const skoring = muatSkoring();
  const bank = await muatBank(bahan.bank_versi);
  const tes = muatTes();
  const hasil =
    jenis === 'PAPI'
      ? hasilUjianPapi(bahan, bank, skoring)
      : jenis === 'SJT'
        ? hasilUjianSjt(bahan, bank, skoring, tes)
        : hitungHasil(jenis, bahan.jawaban, bank, skoring, tes);
  return (await repo.simpanHasil(id, hasil, skoring.versi)) ? 'dihitung' : 'tidak_ada';
}

/** Hitung semua ujian selesai yang belum punya hasil. Dipanggil berkala. */
export async function hitungTertunda(): Promise<number> {
  let jumlah = 0;
  for (const id of await repo.ujianBelumDihitung(100)) {
    try {
      if ((await hitungDanSimpan(id)) === 'dihitung') jumlah++;
    } catch (galat) {
      // Satu ujian gagal tidak menghentikan yang lain. Hanya id dan pesan, tanpa data peserta.
      console.error(`Hitung hasil ujian ${id} gagal:`, galat instanceof Error ? galat.message : 'galat tidak dikenal');
    }
  }
  return jumlah;
}

/** Hitung ulang dari jawaban mentah dengan aturan skoring terbaru: semua ujian selesai, atau satu sesi. */
export async function hitungUlang(sesiId: number | null): Promise<Record<StatusHitung | 'gagal', number>> {
  const ringkas = { dihitung: 0, dilewati: 0, tidak_ada: 0, belum_didukung: 0, gagal: 0 };
  for (const id of await repo.ujianSelesai(sesiId)) {
    try {
      ringkas[await hitungDanSimpan(id)]++;
    } catch (galat) {
      ringkas.gagal++;
      console.error(`Hitung ulang ujian ${id} gagal:`, galat instanceof Error ? galat.message : 'galat tidak dikenal');
    }
  }
  return ringkas;
}
