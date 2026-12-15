// Aturan simpan jawaban dan nomor datar. Fungsi murni, tanpa database.
// Pesan galat tidak pernah memuat kunci.
import { jumlahSoalSjt, type KonfigurasiTes } from '../../config/tes.js';
import { slugTes, type Level } from '../level/level.js';
import type { JenisTes } from '../token/undangan.js';

/** Satu kiriman simpan otomatis paling banyak sekian baris. */
export const KIRIMAN_TIU_MAKS = 40;
export const KIRIMAN_KORAN_MAKS = 100;

// ---------- nomor datar ----------

/** TIU 6: nomor datar (soal - 1) x butir_per_soal + butir, mulai 1. */
export const nomorDatarTiu6 = (soal: number, butir: number, butirPerSoal: number): number => (soal - 1) * butirPerSoal + butir;

/** Koran: satu kotak = penjumlahan dua angka bersebelahan, jadi angka_per_lajur - 1 kotak per lajur. */
export const kotakPerLajur = (k: KonfigurasiTes): number => k.tes.KORAN.angka_per_lajur - 1;
export const jumlahKotakKoran = (k: KonfigurasiTes): number =>
  kotakPerLajur(k) * k.tes.KORAN.halaman * k.tes.KORAN.lajur_per_halaman;
/** Koran: nomor datar (lajur - 1) x kotak_per_lajur + kotak, mulai 1. Lajur dihitung dari 1 sampai 52. */
export const nomorDatarKoran = (lajur: number, kotak: number, k: KonfigurasiTes): number => (lajur - 1) * kotakPerLajur(k) + kotak;

/**
 * Jumlah nomor jawaban per tes (TIU 5: 30, TIU 6: 40 butir, Koran: 988 kotak, Papikostik: 90,
 * SJT: menurut distribusi level, 0 bila level tidak diberikan atau tidak memakai SJT).
 */
export function jumlahNomor(jenis: JenisTes, k: KonfigurasiTes, level: Level | null = null): number {
  switch (jenis) {
    case 'SJT':
      return level ? jumlahSoalSjt(k, level) : 0;
    case 'TIU5':
      return k.tes.TIU5.jumlah_soal;
    case 'TIU6':
      return k.tes.TIU6.jumlah_soal * k.tes.TIU6.butir_per_soal;
    case 'PAPI':
      return k.tes.PAPI.jumlah_nomor;
    case 'KORAN':
      return jumlahKotakKoran(k);
  }
}

// ---------- TIU 5, TIU 6, Papikostik, dan SJT ----------

/** Tes yang jawabannya disimpan lewat PUT /jawaban (boleh diubah sebelum kirim). */
export type TesPilihan = 'TIU5' | 'TIU6' | 'PAPI' | 'SJT';

export interface JawabanTiu {
  nomor: number;
  /** null = dikosongkan (hanya TIU). */
  jawaban: string | null;
}

/**
 * Aturan isi jawaban per tes. Papikostik wajib memilih A atau B: tidak bisa dikosongkan (D-23).
 * SJT: huruf pilihan (A sampai D untuk 4 pilihan) atau kosong; kosong bernilai 0 saat skoring (D-32).
 */
function aturanIsi(jenis: TesPilihan, k: KonfigurasiTes): { pola: RegExp; bolehKosong: boolean; uraian: string } {
  if (jenis === 'TIU5') return { pola: new RegExp(`^[1-${k.tes.TIU5.jumlah_pilihan}]$`), bolehKosong: true, uraian: `angka 1 sampai ${k.tes.TIU5.jumlah_pilihan}, atau kosong` };
  if (jenis === 'TIU6') return { pola: /^[BS]$/, bolehKosong: true, uraian: 'B atau S, atau kosong' };
  if (jenis === 'SJT') {
    const akhir = String.fromCharCode(64 + k.tes.SJT.jumlah_pilihan);
    return { pola: new RegExp(`^[A-${akhir}]$`), bolehKosong: true, uraian: `huruf A sampai ${akhir}, atau kosong` };
  }
  return { pola: /^[AB]$/, bolehKosong: false, uraian: 'A atau B' };
}

/**
 * TIU dan SJT boleh kosong dan boleh diubah; Papikostik boleh diubah tetapi tidak kosong. Nomor tidak boleh ganda
 * dalam satu kiriman. SJT memerlukan level (jumlah soal berbeda per level).
 */
export function validasiJawabanTiu(
  jenis: TesPilihan,
  data: unknown,
  k: KonfigurasiTes,
  level: Level | null = null,
): { jawaban: JawabanTiu[]; galat: string[] } {
  const galat: string[] = [];
  if (!Array.isArray(data) || data.length === 0 || data.length > KIRIMAN_TIU_MAKS) {
    return { jawaban: [], galat: [`jawaban harus berisi 1 sampai ${KIRIMAN_TIU_MAKS} baris`] };
  }
  const maks = jumlahNomor(jenis, k, level);
  if (maks < 1) return { jawaban: [], galat: ['tes ini tidak menerima jawaban untuk level ini'] };
  const { pola, bolehKosong, uraian } = aturanIsi(jenis, k);
  const jawaban: JawabanTiu[] = [];
  const terlihat = new Set<number>();
  data.forEach((b: { nomor?: unknown; jawaban?: unknown } | null, i) => {
    const label = `baris ke-${i + 1}`;
    if (!Number.isInteger(b?.nomor) || (b!.nomor as number) < 1 || (b!.nomor as number) > maks) {
      galat.push(`${label}: nomor harus 1 sampai ${maks}`);
      return;
    }
    const nomor = b!.nomor as number;
    if (terlihat.has(nomor)) {
      galat.push(`${label}: nomor ${nomor} ganda`);
      return;
    }
    terlihat.add(nomor);
    const isi = b?.jawaban;
    if (bolehKosong && (isi === null || isi === '' || isi === undefined)) {
      jawaban.push({ nomor, jawaban: null });
    } else if (typeof isi === 'string' && pola.test(isi)) {
      jawaban.push({ nomor, jawaban: isi });
    } else {
      galat.push(`${label}: jawaban harus ${uraian}`);
    }
  });
  return { jawaban: galat.length > 0 ? [] : jawaban, galat };
}

// ---------- Koran ----------

export interface JawabanKoran {
  nomor: number;
  /** Satu digit "0" sampai "9". */
  jawaban: string;
  /** Milidetik sejak tes dimulai, dicatat browser. */
  waktu_ms: number;
}

export interface KonteksKoran {
  /** Jawaban terakhir yang sudah tersimpan, null bila belum ada. */
  terakhir: { nomor: number; waktu_ms: number } | null;
  maksNomor: number;
  durasiMs: number;
  /** Waktu berjalan sejak mulai_pada menurut jam server. */
  berjalanMs: number;
  toleransiMs: number;
}

/**
 * Kode penolakan kiriman Koran (B-18, D-16). Dikirim ke browser bersama pesan supaya browser bereaksi sesuai
 * penyebabnya, bukan menganggap semua 400 sebagai salah urutan:
 * - KORAN_SEQUENCE_CONFLICT: nomor tidak melanjutkan jawaban terakhir (mis. kiriman sebelumnya ternyata sudah masuk).
 * - KORAN_TIME_AHEAD: waktu_ms mendahului jam server; akan diterima begitu waktu server menyusul.
 * - KORAN_COMPLETE: semua kotak sudah terisi.
 * - KORAN_AFTER_DURATION: waktu_ms pada atau setelah durasi tes; jawaban itu memang tidak dihitung.
 * - KORAN_INVALID: bentuk kiriman salah atau waktu mundur (tidak terjadi dari portal yang benar).
 */
export type KodeTolakKoran =
  | 'KORAN_SEQUENCE_CONFLICT'
  | 'KORAN_TIME_AHEAD'
  | 'KORAN_COMPLETE'
  | 'KORAN_AFTER_DURATION'
  | 'KORAN_INVALID';

export interface HasilValidasiKoran {
  jawaban: JawabanKoran[];
  galat: string[];
  /** Ada bila ditolak. */
  kode?: KodeTolakKoran;
}

const tolakKoran = (kode: KodeTolakKoran, pesan: string): HasilValidasiKoran => ({ jawaban: [], galat: [pesan], kode });

/**
 * Koran ketat satu per satu: kiriman harus melanjutkan tepat dari nomor terakhir, tanpa celah,
 * setiap kotak satu digit, waktu tidak mundur, di bawah durasi, dan tidak mendahului jam server.
 * Satu pelanggaran menolak seluruh kiriman.
 */
export function validasiKoran(data: unknown, ctx: KonteksKoran): HasilValidasiKoran {
  if (!Array.isArray(data) || data.length === 0 || data.length > KIRIMAN_KORAN_MAKS) {
    return tolakKoran('KORAN_INVALID', `jawaban harus berisi 1 sampai ${KIRIMAN_KORAN_MAKS} baris`);
  }
  const jawaban: JawabanKoran[] = [];
  let nomorBerikut = (ctx.terakhir?.nomor ?? 0) + 1;
  let waktuSebelum = ctx.terakhir?.waktu_ms ?? 0;
  const batasServer = ctx.berjalanMs + ctx.toleransiMs;

  for (let i = 0; i < data.length; i++) {
    const b = data[i] as { nomor?: unknown; jawaban?: unknown; waktu_ms?: unknown } | null;
    const label = `baris ke-${i + 1}`;
    if (b?.nomor !== nomorBerikut) {
      return tolakKoran('KORAN_SEQUENCE_CONFLICT', `${label}: nomor harus ${nomorBerikut} (berurutan, tidak melompat, tidak mengubah)`);
    }
    if (nomorBerikut > ctx.maksNomor) return tolakKoran('KORAN_COMPLETE', `${label}: semua ${ctx.maksNomor} kotak sudah terisi`);

    const isi = typeof b.jawaban === 'number' ? String(b.jawaban) : b.jawaban;
    if (typeof isi !== 'string' || !/^[0-9]$/.test(isi)) {
      return tolakKoran('KORAN_INVALID', `${label}: jawaban harus satu digit 0 sampai 9`);
    }
    const w = b.waktu_ms;
    if (!Number.isInteger(w) || (w as number) < 0) return tolakKoran('KORAN_INVALID', `${label}: waktu_ms harus bilangan bulat >= 0`);
    const waktu = w as number;
    if (waktu < waktuSebelum) return tolakKoran('KORAN_INVALID', `${label}: waktu_ms mundur`);
    if (waktu >= ctx.durasiMs) return tolakKoran('KORAN_AFTER_DURATION', `${label}: waktu_ms melewati durasi tes`);
    if (waktu > batasServer) return tolakKoran('KORAN_TIME_AHEAD', `${label}: waktu_ms mendahului waktu server`);

    jawaban.push({ nomor: nomorBerikut, jawaban: isi, waktu_ms: waktu });
    nomorBerikut++;
    waktuSebelum = waktu;
  }
  return { jawaban, galat: [] };
}

// ---------- gambar ----------

/**
 * Nama gambar yang dikirim ke peserta: "tes-2-soal-01.png", "tes-2-latihan-01.png". Nama berkas di bank menyebut alat tes
 * (tiu5-01.png), jadi tidak pernah keluar dari server. Slug tes ikut di nama supaya alamat gambar dua tes tidak pernah sama
 * (browser bisa memakai ulang gambar lama untuk alamat yang sama).
 */
export function namaGambarPublik(berkas: string, jenis: JenisTes, k: KonfigurasiTes): string {
  const cocok = /^(latihan-)?tiu[56]-(\d{2})\.png$/.exec(berkas);
  if (!cocok) throw new Error('Nama berkas gambar bank tidak sesuai pola');
  return `${slugTes(k, jenis)}-${cocok[1] ? 'latihan' : 'soal'}-${cocok[2]}.png`;
}

/**
 * Kebalikan namaGambarPublik: nama berkas di bank, atau null bila tidak boleh diambil. Hanya gambar milik jenis tes peserta
 * sendiri; gambar latihan boleh kapan saja selama sesi, gambar soal hanya selama pengerjaan berjalan.
 */
export function berkasGambar(nama: string, jenis: JenisTes, sedangMengerjakan: boolean, k: KonfigurasiTes): string | null {
  // Koran, Papikostik, dan SJT tidak memakai gambar.
  if (jenis !== 'TIU5' && jenis !== 'TIU6') return null;
  const cocok = /^(tes-\d)-(latihan|soal)-(\d{2})\.png$/.exec(nama);
  if (!cocok || cocok[1] !== slugTes(k, jenis)) return null;
  const latihan = cocok[2] === 'latihan';
  if (!latihan && !sedangMengerjakan) return null;
  return `${latihan ? 'latihan-' : ''}${jenis.toLowerCase()}-${cocok[3]}.png`;
}
