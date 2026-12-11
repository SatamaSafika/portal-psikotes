import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOLDER_CONFIG } from './jalur.js';
import { adalahLevel, validasiKonfigurasiLevel, type KodeTes, type KonfigurasiLevel, type Level } from '../modules/level/level.js';

export interface KonfigurasiTes {
  versi: string;
  /** Urutan baku semua tes (B-03): KORAN, TIU5, TIU6, PAPI, SJT. */
  urutan: KodeTes[];
  /** Nomor tes yang dilihat peserta (Tes 1, 2, 3). */
  nomor_peserta: Record<KodeTes, 1 | 2 | 3>;
  /** Paket tes, slug landing, dan flag aktif per level jabatan. */
  level: Record<Level, KonfigurasiLevel>;
  /** Versi bank soal yang dipakai untuk sesi baru, contoh "v1". */
  bank_aktif: string;
  pengerjaan: { toleransi_kirim_detik: number; toleransi_waktu_ms: number };
  tes: {
    TIU5: { jumlah_soal: number; jumlah_latihan: number; jumlah_pilihan: number };
    TIU6: { jumlah_soal: number; butir_per_soal: number; jumlah_latihan: number };
    KORAN: { halaman: number; lajur_per_halaman: number; angka_per_lajur: number; jumlah_latihan: number };
    /** Papikostik (B-07): susunan saja. Kode dimensi tidak di sini (aturan keras 1), hanya di bank. */
    PAPI: {
      jumlah_nomor: number;
      jumlah_dimensi: number;
      muncul_per_dimensi: number;
      /** B-07 lanjutan (D-27): detik tanpa jawaban baru sebelum ujian dihentikan sebagai TIDAK_SELESAI. */
      batas_pengaman_detik: number;
    };
    /**
     * SJT (B-09, D-32): susunan saja. Bobot pilihan tidak di sini (aturan keras 1), hanya di bank/<versi>/sjt.json.
     * kompetensi = urutan baku kode kompetensi; distribusi = jumlah soal per kompetensi per level.
     */
    SJT: {
      jumlah_pilihan: number;
      kompetensi: string[];
      distribusi: Partial<Record<Level, Record<string, number>>>;
    };
  };
}

const POLA_KOMPETENSI = /^[A-Z]{2,4}$/;

/** SJT: kompetensi unik, dan setiap level yang paketnya memuat SJT punya distribusi lengkap dengan total >= 1. */
function validasiSjt(d: Partial<KonfigurasiTes> | null, galat: string[]): void {
  const s = d?.tes?.SJT as Partial<KonfigurasiTes['tes']['SJT']> | undefined;
  if (!s || typeof s !== 'object') {
    galat.push('tes.json: tes.SJT wajib diisi');
    return;
  }
  if (!Number.isInteger(s.jumlah_pilihan) || (s.jumlah_pilihan as number) < 2 || (s.jumlah_pilihan as number) > 26) {
    galat.push('tes.json: SJT.jumlah_pilihan harus bilangan bulat 2 sampai 26');
  }
  const kp = s.kompetensi as unknown;
  if (!Array.isArray(kp) || kp.length === 0 || !kp.every((x) => typeof x === 'string' && POLA_KOMPETENSI.test(x)) || new Set(kp).size !== kp.length) {
    galat.push('tes.json: SJT.kompetensi harus daftar kode huruf besar tanpa ganda');
    return;
  }
  const dist = (s.distribusi ?? {}) as Record<string, Record<string, unknown> | undefined>;
  if (typeof dist !== 'object') {
    galat.push('tes.json: SJT.distribusi harus berupa objek');
    return;
  }
  for (const level of Object.keys(dist)) {
    if (!level.startsWith('_') && !adalahLevel(level)) galat.push(`tes.json: SJT.distribusi.${level} tidak dikenal`);
  }
  for (const [level, l] of Object.entries(d?.level ?? {}) as [Level, KonfigurasiLevel | undefined][]) {
    if (!l?.tes?.includes('SJT')) continue;
    const x = dist[level];
    if (!x || typeof x !== 'object') {
      galat.push(`tes.json: SJT.distribusi.${level} wajib diisi`);
      continue;
    }
    const asing = Object.keys(x).filter((k) => !k.startsWith('_') && !kp.includes(k));
    if (asing.length > 0) galat.push(`tes.json: SJT.distribusi.${level} memuat kompetensi tidak dikenal`);
    let total = 0;
    for (const k of kp as string[]) {
      const n = x[k];
      if (!Number.isInteger(n) || (n as number) < 0) galat.push(`tes.json: SJT.distribusi.${level}.${k} harus bilangan bulat >= 0`);
      else total += n as number;
    }
    if (total < 1) galat.push(`tes.json: SJT.distribusi.${level} harus berisi minimal satu soal`);
  }
}

/** Jumlah soal SJT satu level menurut distribusi (0 bila level itu tidak punya distribusi). */
export function jumlahSoalSjt(k: KonfigurasiTes, level: Level): number {
  const x = k.tes.SJT.distribusi[level];
  return x ? k.tes.SJT.kompetensi.reduce((a, kode) => a + (x[kode] ?? 0), 0) : 0;
}

/** Kolom bilangan bulat positif per tes. SJT berbentuk lain, diperiksa validasiSjt. */
const KOLOM: { [T in Exclude<keyof KonfigurasiTes['tes'], 'SJT'>]: (keyof KonfigurasiTes['tes'][T])[] } = {
  TIU5: ['jumlah_soal', 'jumlah_latihan', 'jumlah_pilihan'],
  TIU6: ['jumlah_soal', 'butir_per_soal', 'jumlah_latihan'],
  KORAN: ['halaman', 'lajur_per_halaman', 'angka_per_lajur', 'jumlah_latihan'],
  PAPI: ['jumlah_nomor', 'jumlah_dimensi', 'muncul_per_dimensi', 'batas_pengaman_detik'],
};

/** Mengembalikan daftar galat. Kosong berarti valid. */
export function validasiTes(data: unknown): string[] {
  const galat: string[] = [];
  const d = data as Partial<KonfigurasiTes> | null;
  if (typeof d?.versi !== 'string' || d.versi === '') galat.push('tes.json: versi wajib diisi');
  if (typeof d?.bank_aktif !== 'string' || !/^v[1-9]\d*$/.test(d.bank_aktif)) {
    galat.push('tes.json: bank_aktif harus berbentuk v1, v2, dan seterusnya');
  }
  for (const k of ['toleransi_kirim_detik', 'toleransi_waktu_ms'] as const) {
    const nilai = d?.pengerjaan?.[k];
    if (!Number.isInteger(nilai) || (nilai as number) < 0) galat.push(`tes.json: pengerjaan.${k} harus bilangan bulat >= 0`);
  }
  galat.push(...validasiKonfigurasiLevel(d));
  for (const [tes, kolom] of Object.entries(KOLOM)) {
    const bagian = (d?.tes as Record<string, Record<string, unknown>> | undefined)?.[tes];
    for (const k of kolom as string[]) {
      const nilai = bagian?.[k];
      if (!Number.isInteger(nilai) || (nilai as number) < 1) {
        galat.push(`tes.json: ${tes}.${k} harus bilangan bulat positif`);
      }
    }
  }
  // Papikostik: tiap nomor dua pernyataan, jadi kemunculan seluruh dimensi = 2 x jumlah nomor.
  const p = d?.tes?.PAPI;
  if (p && Number.isInteger(p.jumlah_nomor) && p.jumlah_nomor * 2 !== p.jumlah_dimensi * p.muncul_per_dimensi) {
    galat.push('tes.json: PAPI.jumlah_dimensi x PAPI.muncul_per_dimensi harus sama dengan 2 x PAPI.jumlah_nomor');
  }
  validasiSjt(d, galat);
  return galat;
}

let tersimpan: KonfigurasiTes | null = null;

export function muatTes(): KonfigurasiTes {
  if (tersimpan) return tersimpan;
  const data: unknown = JSON.parse(readFileSync(join(FOLDER_CONFIG, 'tes.json'), 'utf8'));
  const galat = validasiTes(data);
  if (galat.length > 0) throw new Error(galat.join('\n'));
  tersimpan = data as KonfigurasiTes;
  return tersimpan;
}
