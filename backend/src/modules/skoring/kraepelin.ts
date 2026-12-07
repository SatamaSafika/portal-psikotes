// Empat aspek Kraepelin (B-06): Ketahanan, Kualitas, Ketelitian, Kestabilan, dan cek kewajaran.
// Fungsi murni dari 22 interval (dikerjakan, benar, salah) dan aturan di skoring.json; tanpa database,
// supaya bisa dipindah apa adanya ke scheduler enterprise-api. Spesifikasi: docs/tes/kraepelin.md.
//
// Semua perbandingan ke ambang memakai bilangan bulat, tanpa pembulatan (K-19, D-17). Nilai desimal
// (persen, KV) hanya untuk ditampilkan.
import type { AmbangAspek, AspekKraepelin, KategoriSkor } from '../../config/skoring.js';
import type { Interval } from './koreksi.js';

/** Satu aspek. null = tidak dapat dihitung (K-29), ditampilkan "–". */
export interface NilaiAspek {
  nilai: number | null;
  skor: number | null;
  kategori: string | null;
}

export type AlasanKewajaran = 'tanpa_jawaban' | 'interval_kosong' | 'kualitas_rendah';

/** Isi kolom HasilRinci untuk Koran (ADR 0002). */
export interface HasilKraepelin {
  versi_skema: 1;
  ketahanan: NilaiAspek;
  kualitas: NilaiAspek;
  ketelitian: NilaiAspek;
  kestabilan: NilaiAspek;
  /** Rata-rata benar per interval atas interval_dihitung (D-09). null bila tidak ada jawaban. */
  rata_rata_benar: number | null;
  /** Interval 1 sampai interval terakhir yang berisi jawaban (D-09). 0 bila tidak ada jawaban. */
  interval_dihitung: number;
  lolos_kewajaran: boolean;
  alasan_kewajaran: AlasanKewajaran[];
}

const TIDAK_DIHITUNG: NilaiAspek = { nilai: null, skor: null, kategori: null };

/** Nilai tampilan dengan 4 desimal (perbandingan ke ambang tidak memakai nilai ini). */
const tampil = (x: number): number => Math.round(x * 10_000) / 10_000;

/**
 * Skor 1 sampai 5 dari empat ambang. lolos(t) = nilai mencapai ambang t menurut arahnya
 * (naik: nilai >= t; turun: nilai < t), dihitung dengan bilangan bulat oleh pemanggil.
 */
function skorDari(a: AmbangAspek, lolos: (ambang: number) => boolean): number {
  return 1 + a.ambang.filter(lolos).length;
}

function aspek(nilai: number, skor: number, kategori: string[]): NilaiAspek {
  return { nilai: tampil(nilai), skor, kategori: kategori[skor - 1] };
}

/** Interval terakhir (mulai 1) yang berisi jawaban; 0 bila tidak ada sama sekali. */
export function intervalTerakhirBerisi(interval: Interval[]): number {
  for (let i = interval.length - 1; i >= 0; i--) if (interval[i].dikerjakan > 0) return i + 1;
  return 0;
}

/**
 * KV < t (persen) tanpa akar dan tanpa desimal. Dengan n interval, s1 = jumlah B, s2 = jumlah B kuadrat:
 * varians sampel = (n.s2 - s1^2) / (n(n-1)), rata-rata = s1/n, KV = 100 . sqrt(varians) / rata-rata, sehingga
 * KV < t  <=>  10000 . n . (n.s2 - s1^2) < t^2 . (n-1) . s1^2. Syarat: n >= 2 dan s1 > 0.
 */
export function kvKurangDari(n: number, s1: number, s2: number, t: number): boolean {
  return 10_000 * n * (n * s2 - s1 * s1) < t * t * (n - 1) * s1 * s1;
}

/** KV (persen) untuk ditampilkan. Syarat: n >= 2 dan s1 > 0. */
export function nilaiKv(n: number, s1: number, s2: number): number {
  const varians = (n * s2 - s1 * s1) / (n * (n - 1));
  return (100 * Math.sqrt(Math.max(0, varians))) / (s1 / n);
}

/**
 * Empat aspek dan cek kewajaran dari interval Koran.
 * @param interval  22 interval dari koreksiKoran (jumlahnya = durasi / panjang interval).
 * @param nKoran    N (Ketahanan) yang sudah dihitung, dibulatkan setengah ke atas.
 * @param kategoriN kategori_dan_skor Koran (Ketahanan).
 * @param aturan    skoring.json KORAN.aspek.
 */
export function hitungKraepelin(interval: Interval[], nKoran: number, kategoriN: KategoriSkor[], aturan: AspekKraepelin): HasilKraepelin {
  const jumlahInterval = interval.length;
  const benar = interval.reduce((n, x) => n + x.benar, 0);
  const salah = interval.reduce((n, x) => n + x.salah, 0);
  const alasan: AlasanKewajaran[] = [];

  // Ketahanan: N dan kategori Koran yang sudah berjalan (D-03), skor = skor_akhir kategori N.
  const kN = kategoriN.find((k) => nKoran >= k.min && (k.maks_eksklusif === null || nKoran < k.maks_eksklusif));
  if (!kN) throw new Error('N Koran di luar semua kategori skoring');
  const ketahanan: NilaiAspek = { nilai: nKoran, skor: kN.skor_akhir, kategori: kN.kategori };

  // Ketelitian: salah / jumlah interval (22), tetap dibagi 22 juga untuk yang selesai lebih awal (K-29).
  // nilai < a  <=>  100 . salah < round(100 . a) . jumlahInterval.
  const ketelitian = aspek(
    salah / jumlahInterval,
    skorDari(aturan.ketelitian, (a) => 100 * salah < Math.round(100 * a) * jumlahInterval),
    aturan.kategori,
  );

  // Kualitas: benar / (benar + salah) x 100. nilai >= t  <=>  100 . benar >= t . (benar + salah).
  const dikerjakan = benar + salah;
  const kualitas = dikerjakan === 0
    ? TIDAK_DIHITUNG
    : aspek((100 * benar) / dikerjakan, skorDari(aturan.kualitas, (t) => 100 * benar >= t * dikerjakan), aturan.kategori);

  // Kestabilan dan rata-rata hanya atas interval 1 sampai interval terakhir berisi jawaban (D-09).
  const n = intervalTerakhirBerisi(interval);
  const dihitung = interval.slice(0, n);
  const s1 = dihitung.reduce((m, x) => m + x.benar, 0);
  const s2 = dihitung.reduce((m, x) => m + x.benar * x.benar, 0);
  const kestabilan = n < 2 || s1 === 0
    ? TIDAK_DIHITUNG
    : aspek(nilaiKv(n, s1, s2), skorDari(aturan.kestabilan, (t) => kvKurangDari(n, s1, s2, t)), aturan.kategori);

  // Cek kewajaran: tanpa jawaban, interval kosong sebelum interval terakhir berisi jawaban, atau Kualitas rendah.
  // Interval kosong SETELAH peserta selesai tidak dihitung kosong.
  if (n === 0) alasan.push('tanpa_jawaban');
  if (dihitung.some((x) => x.dikerjakan === 0)) alasan.push('interval_kosong');
  if (dikerjakan > 0 && 100 * benar <= aturan.kewajaran_kualitas_maks_persen * dikerjakan) alasan.push('kualitas_rendah');

  return {
    versi_skema: 1,
    ketahanan,
    kualitas,
    ketelitian,
    kestabilan,
    rata_rata_benar: n === 0 ? null : tampil(s1 / n),
    interval_dihitung: n,
    lolos_kewajaran: alasan.length === 0,
    alasan_kewajaran: alasan,
  };
}
