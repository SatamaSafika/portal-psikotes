// Teks persetujuan peserta (config/persetujuan.json). Teks dari HC/legal, bukan dari kode; versi ikut disimpan
// di catatan ujian sebagai bukti teks mana yang disetujui. Ubah teks = naikkan "versi".
// Sejak B-16 (D-27): Informed Consent berbagian (A. Kerahasiaan, B. Pernyataan), sama untuk semua level.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOLDER_CONFIG } from '../../config/jalur.js';

/** Satu bagian teks persetujuan: judul, kalimat pembuka (opsional), butir bernomor, kalimat penutup (opsional). */
export interface BagianPersetujuan {
  judul: string;
  pembuka?: string;
  butir: string[];
  penutup?: string;
}

export interface Persetujuan {
  versi: string;
  judul: string;
  bagian: BagianPersetujuan[];
  /** Kalimat di luar kotak gulir, tepat di atas pilihan Saya Setuju / Saya Tidak Setuju. */
  penutup: string;
  label_setuju: string;
  label_tidak_setuju: string;
  /** Pesan bila peserta memilih Saya Tidak Setuju. */
  teks_tidak_setuju: string;
}

const TEKS_MAKS = 1000;
const teksSah = (t: unknown, maks = TEKS_MAKS): t is string => typeof t === 'string' && t.trim() !== '' && t.length <= maks;
const opsionalSah = (t: unknown): boolean => t === undefined || teksSah(t);

/** Galat konfigurasi persetujuan. Kosong berarti sah. versi maksimal 20 karakter (kolom PersetujuanVersi). */
export function validasiPersetujuan(data: unknown): string[] {
  const d = (data ?? {}) as Record<string, unknown>;
  const galat: string[] = [];
  if (typeof d.versi !== 'string' || !/^[A-Za-z0-9._-]{1,20}$/.test(d.versi)) galat.push('versi wajib, 1-20 karakter huruf, angka, titik, garis');
  for (const k of ['judul', 'penutup', 'label_setuju', 'label_tidak_setuju', 'teks_tidak_setuju'] as const) {
    if (!teksSah(d[k])) galat.push(`${k} wajib diisi`);
  }
  if (!Array.isArray(d.bagian) || d.bagian.length === 0 || d.bagian.length > 10) {
    galat.push('bagian wajib berisi 1 sampai 10 bagian');
    return galat;
  }
  d.bagian.forEach((b: Record<string, unknown> | null, i) => {
    const label = `bagian ke-${i + 1}`;
    if (!teksSah(b?.judul)) galat.push(`${label}: judul wajib diisi`);
    if (!opsionalSah(b?.pembuka)) galat.push(`${label}: pembuka bila ada harus berisi teks`);
    if (!opsionalSah(b?.penutup)) galat.push(`${label}: penutup bila ada harus berisi teks`);
    const butir = b?.butir;
    if (!Array.isArray(butir) || butir.length === 0 || butir.length > 20 || !butir.every((x) => teksSah(x))) {
      galat.push(`${label}: butir wajib berisi 1 sampai 20 teks`);
    }
  });
  return galat;
}

let cache: Persetujuan | null = null;

export function muatPersetujuan(): Persetujuan {
  if (cache) return cache;
  const data = JSON.parse(readFileSync(join(FOLDER_CONFIG, 'persetujuan.json'), 'utf8')) as Record<string, unknown>;
  const galat = validasiPersetujuan(data);
  if (galat.length > 0) throw new Error(`persetujuan.json tidak valid: ${galat.join('; ')}`);
  // Catatan internal (_catatan) tidak dikirim ke peserta.
  const { _catatan: _, ...teks } = data;
  cache = teks as unknown as Persetujuan;
  return cache;
}

/**
 * Hasil cek persetujuan pada permintaan masuk:
 * - 'SAH': setuju = true dan versi sama dengan teks yang berlaku.
 * - 'BEDA_VERSI': setuju, tetapi teks di layar peserta sudah usang (teks diubah saat halaman terbuka).
 * - 'TIDAK': tidak setuju atau tidak dikirim.
 */
export function cekPersetujuan(data: unknown, versiBerlaku: string): 'SAH' | 'BEDA_VERSI' | 'TIDAK' {
  const d = (data ?? {}) as Record<string, unknown>;
  if (d.setuju !== true) return 'TIDAK';
  return d.persetujuan_versi === versiBerlaku ? 'SAH' : 'BEDA_VERSI';
}
