// Skoring SJT (B-10, docs/tes/sjt.md, Panduan Bridging v1.11 D.3, D-20, D-33). Fungsi murni, terpisah dari rute.
// - Skor soal = bobot pilihan terpilih (1 sampai jumlah pilihan). Kosong = 0, tetap masuk skor maksimal (K-16).
// - Persentase kompetensi = skor / (bobot_maks x jumlah soal) x 100; Tinggi bila >= ambang.
// - Nilai akhir = rata-rata persentase kompetensi; keputusan dari ambang menurun.
// - TANPA PEMBULATAN sebelum dibandingkan (K-15): semua perbandingan memakai pecahan bilangan bulat, tanpa float.
//   Angka persen di hasil hanya untuk tampilan (kompetensi 1 desimal, nilai akhir 2 desimal, setengah ke atas).
// Kode kompetensi dan skor di hasil ini hanya untuk HC, tidak pernah dikirim ke peserta.
import type { AturanSjt } from '../../config/skoring.js';
import type { SoalSjt } from '../tes/sjt.js';
import type { BarisJawaban } from './koreksi.js';

export interface KompetensiHasilSjt {
  kode: string;
  jumlah_soal: number;
  skor: number;
  skor_maks: number;
  /** Tampilan saja: 1 desimal, setengah ke atas (contoh 83.3). Kategori TIDAK diturunkan dari angka ini. */
  persen: number;
  kategori: string;
}

export interface HasilSjt {
  jenis: 'SJT';
  /** false bila ada jawaban tersimpan yang tidak sah (bukan huruf pilihan, nomor asing, atau ganda): tanpa skor. */
  valid: boolean;
  jumlah_soal: number;
  /** Soal berjawaban huruf pilihan yang sah. */
  jumlah_dijawab: number;
  /** Urutan baku kompetensi. Kosong bila tidak valid. */
  kompetensi: KompetensiHasilSjt[];
  /** Tampilan saja: 2 desimal, setengah ke atas (contoh 81.67). null bila tidak valid. */
  nilai_akhir: number | null;
  /** Dari pecahan tepat, bukan dari nilai_akhir yang dibulatkan. null bila tidak valid. */
  keputusan: string | null;
}

const fpb = (a: number, b: number): number => (b === 0 ? a : fpb(b, a % b));
const kpk = (a: number, b: number): number => (a / fpb(a, b)) * b;

/** Pembulatan setengah ke atas dari pembilang/penyebut x 10^desimal, dikembalikan sebagai angka berdesimal. */
function bulatTampil(pembilang: number, penyebut: number, desimal: number): number {
  const f = 10 ** desimal;
  return Math.floor((2 * pembilang * f + penyebut) / (2 * penyebut)) / f;
}

/**
 * Hasil SJT dari jawaban mentah.
 * @param soal soal level ujian dari bank (berisi bobot dan kompetensi).
 * @param urutan kode kompetensi dalam urutan baku (tes.json); kompetensi tanpa soal di level ini dilewati.
 * @param bobotMaks bobot tertinggi = jumlah pilihan (4).
 */
export function hitungSjt(
  jawaban: BarisJawaban[],
  soal: readonly SoalSjt[],
  urutan: readonly string[],
  aturan: AturanSjt,
  bobotMaks: number,
): HasilSjt {
  const asing = soal.find((s) => !urutan.includes(s.kompetensi));
  // Salah pasang bank dan konfigurasi: galat konfigurasi, bukan kesalahan peserta. Dicoba lagi setelah diperbaiki.
  if (asing) throw new Error('Kompetensi soal SJT tidak ada di urutan tes.json');
  for (const kode of urutan) if (!aturan.kompetensi[kode]) throw new Error(`Label kompetensi SJT ${kode} tidak ada di skoring.json`);

  const dasar = { jenis: 'SJT' as const, jumlah_soal: soal.length };
  const perNomor = new Map(soal.map((s) => [s.nomor, s]));
  const skorSoal = new Map<number, number>();
  let tidakSah = false;
  for (const j of jawaban) {
    if (j.jawaban === null || j.jawaban === '') continue;
    const s = perNomor.get(j.nomor);
    const p = s?.pilihan.find((x) => x.huruf === j.jawaban);
    if (!s || !p || skorSoal.has(j.nomor)) {
      tidakSah = true;
      continue;
    }
    skorSoal.set(j.nomor, p.bobot);
  }
  if (tidakSah) return { ...dasar, valid: false, jumlah_dijawab: skorSoal.size, kompetensi: [], nilai_akhir: null, keputusan: null };

  const kk = aturan.kategori_kompetensi;
  const kompetensi = urutan
    .map((kode) => {
      const milik = soal.filter((s) => s.kompetensi === kode);
      const skor = milik.reduce((a, s) => a + (skorSoal.get(s.nomor) ?? 0), 0);
      const maks = bobotMaks * milik.length;
      return { kode, jumlah_soal: milik.length, skor, skor_maks: maks };
    })
    .filter((k) => k.jumlah_soal > 0)
    .map((k) => ({
      ...k,
      persen: bulatTampil(100 * k.skor, k.skor_maks, 1),
      // skor/maks x 100 >= ambang  <=>  100 x skor >= ambang x maks
      kategori: 100 * k.skor >= kk.tinggi_min_persen * k.skor_maks ? kk.tinggi : kk.rendah,
    }));
  if (kompetensi.length === 0) throw new Error('Soal SJT level ini tidak memuat kompetensi');

  // Nilai akhir = (1/K) x jumlah(100 x skor_i / maks_i) = pembilang / penyebut, dengan penyebut bersama L = KPK(maks_i).
  const L = kompetensi.reduce((a, k) => kpk(a, k.skor_maks), 1);
  const pembilang = kompetensi.reduce((a, k) => a + (100 * k.skor * L) / k.skor_maks, 0);
  const penyebut = kompetensi.length * L;
  // nilai >= min  <=>  pembilang >= min x penyebut. Baris terakhir selalu 0 (divalidasi), jadi selalu ada yang cocok.
  const kep = aturan.keputusan.find((x) => pembilang >= x.min_persen * penyebut)!;
  return {
    ...dasar,
    valid: true,
    jumlah_dijawab: skorSoal.size,
    kompetensi,
    nilai_akhir: bulatTampil(pembilang, penyebut, 2),
    keputusan: kep.keputusan,
  };
}

/**
 * Detail jawaban HC (D-33 no. 2): nomor, kode kompetensi, huruf terpilih, dan skor soal itu (0 bila kosong).
 * Tanpa teks soal dan tanpa bobot pilihan lain.
 */
export function jawabanSjtHc(
  jawaban: BarisJawaban[],
  soal: readonly SoalSjt[],
): { nomor: number; kompetensi: string; jawaban: string | null; skor: number }[] {
  const per = new Map(jawaban.map((j) => [j.nomor, j.jawaban]));
  return soal.map((s) => {
    const isi = per.get(s.nomor) ?? null;
    const p = isi ? s.pilihan.find((x) => x.huruf === isi) : undefined;
    return { nomor: s.nomor, kompetensi: s.kompetensi, jawaban: p ? p.huruf : null, skor: p ? p.bobot : 0 };
  });
}
