// Validasi masukan admin untuk sesi dan peserta. Fungsi murni, tanpa database.
import { adalahKodeTes, adalahLevel, LEVEL, LEVEL_BAWAAN, POLA_SLUG_TES, type Level } from '../level/level.js';
import type { JenisTes } from './undangan.js';

/**
 * Tes yang sudah didukung kode, dalam urutan baku (sama dengan urutan di tes.json; dicek tes level.test).
 * Dipakai juga untuk mengurutkan jadwal sesi. PAPI dan SJT hanya benar-benar tersedia bila bank aktif memuatnya
 * (lihat tesTersedia), dan levelnya hanya bisa dipakai bila aktif di tes.json.
 */
export const DAFTAR_TES: JenisTes[] = ['KORAN', 'TIU5', 'TIU6', 'PAPI', 'SJT'];

/** Level sesi dari masukan admin. Tidak dikirim = level bawaan (form HC lama tetap jalan). */
function validasiLevel(x: unknown): { level: Level | null; galat: string[] } {
  if (x === undefined || x === null || x === '') return { level: LEVEL_BAWAAN, galat: [] };
  return adalahLevel(x) ? { level: x, galat: [] } : { level: null, galat: [`level harus salah satu dari ${LEVEL.join(', ')}`] };
}
export const PESERTA_MAKS = 200;
// Sengaja sempit: aman dipakai langsung di tautan mailto tanpa encode.
const POLA_EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const POLA_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

export interface PesertaMasukan {
  email: string;
  nama: string | null;
}

/** Jadwal satu tes dalam sesi. Sama untuk semua peserta sesi itu. */
export interface JadwalTes {
  tes: JenisTes;
  /** YYYY-MM-DD */
  tanggal: string;
  /** HH:MM */
  waktu_buka: string;
  waktu_tutup: string;
}

export interface SesiMasukan {
  nama_sesi: string;
  /** Level jabatan sesi (ADR 0001). */
  level: Level;
  /** Urut baku TIU5, TIU6, KORAN. */
  jadwal: JadwalTes[];
  peserta: PesertaMasukan[];
}

/** Tanggal YYYY-MM-DD yang benar-benar ada di kalender. */
export function tanggalSah(t: string): boolean {
  if (!POLA_TANGGAL.test(t)) return false;
  const [y, m, d] = t.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Email diseragamkan ke huruf kecil. Galat menyebut urutan peserta, bukan alamatnya. */
export function validasiPeserta(data: unknown): { peserta: PesertaMasukan[]; galat: string[] } {
  const galat: string[] = [];
  const peserta: PesertaMasukan[] = [];
  if (!Array.isArray(data) || data.length === 0) return { peserta, galat: ['Daftar peserta wajib diisi'] };
  if (data.length > PESERTA_MAKS) return { peserta, galat: [`Maksimal ${PESERTA_MAKS} peserta per permintaan`] };

  const terlihat = new Set<string>();
  data.forEach((p: { email?: unknown; nama?: unknown } | null, i) => {
    const label = `Peserta ke-${i + 1}`;
    const email = typeof p?.email === 'string' ? p.email.trim().toLowerCase() : '';
    if (email.length > 150 || !POLA_EMAIL.test(email)) {
      galat.push(`${label}: email tidak valid`);
      return;
    }
    if (terlihat.has(email)) {
      galat.push(`${label}: email ganda dalam daftar`);
      return;
    }
    terlihat.add(email);
    let nama: string | null = null;
    if (p?.nama !== undefined && p.nama !== null && p.nama !== '') {
      if (typeof p.nama !== 'string' || p.nama.trim().length > 100) {
        galat.push(`${label}: nama maksimal 100 karakter`);
        return;
      }
      nama = p.nama.trim() || null;
    }
    peserta.push({ email, nama });
  });
  return { peserta, galat };
}

export interface MasukanMasuk {
  email: string;
  /** Token yang sudah dinormalisasi. */
  token: string;
  /** Slug tes yang dipilih peserta ("tes-2"). Null = tidak dicek. Dipetakan ke jenis tes menurut level token (B-04). */
  tes: string | null;
  /** Nama yang diketik peserta. Disimpan hanya bila HC belum mengisi nama. */
  nama: string | null;
}

/**
 * Masukan halaman verifikasi. Null bila bentuknya pasti salah; pemanggil membalas pesan gagal yang seragam.
 * normalisasi: fungsi penyeragam token (disuntikkan supaya modul ini tetap tanpa ketergantungan).
 */
export function validasiMasuk(data: unknown, normalisasi: (t: string) => string | null): MasukanMasuk | null {
  const d = (data ?? {}) as Record<string, unknown>;
  const email = validasiPeserta([{ email: d.email }]).peserta[0]?.email;
  const token = typeof d.token === 'string' && d.token.length <= 64 ? normalisasi(d.token) : null;
  if (!email || !token) return null;

  let tes: string | null = null;
  if (d.tes !== undefined && d.tes !== null) {
    if (typeof d.tes !== 'string' || !POLA_SLUG_TES.test(d.tes)) return null;
    tes = d.tes;
  }
  let nama: string | null = null;
  if (typeof d.nama === 'string' && d.nama.trim() !== '') {
    if (d.nama.trim().length > 100) return null;
    nama = d.nama.trim();
  }
  return { email, token, tes, nama };
}

// ---------- sesi serentak / kelompok (Part 8b) ----------

export const KUOTA_MAKS = 1000;
export const NAMA_MIN = 2;
export const NAMA_MAKS = 100;

/** Nama peserta kelompok: spasi dirapikan, 2 sampai 100 karakter. Null bila tidak sah. */
export function validasiNama(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const nama = x.trim().replace(/\s+/g, ' ');
  return nama.length >= NAMA_MIN && nama.length <= NAMA_MAKS ? nama : null;
}

export const DEPARTEMEN_MIN = 2;
export const DEPARTEMEN_MAKS = 100;

/**
 * "Departemen Asal atau Yang Dilamar" (B-16, D-27 no. 1): wajib untuk semua level, diisi peserta saat verifikasi.
 * Teks bebas: spasi di awal/akhir dibuang, spasi beruntun dirapikan, 2 sampai 100 karakter, tanpa karakter kontrol.
 * Null bila tidak sah.
 */
export function validasiDepartemen(x: unknown): string | null {
  if (typeof x !== 'string' || /\p{Cc}/u.test(x.replace(/[\t\r\n]/g, ' '))) return null;
  const d = x.trim().replace(/\s+/g, ' ');
  return d.length >= DEPARTEMEN_MIN && d.length <= DEPARTEMEN_MAKS ? d : null;
}

export interface SesiKelompokMasukan {
  nama_sesi: string;
  /** Level jabatan sesi (ADR 0001). */
  level: Level;
  kuota: number;
  email_penerima: string;
  /** 1 sampai 3 tes, urut baku. */
  jadwal: JadwalTes[];
}

export function validasiSesiKelompok(data: unknown): { sesi: SesiKelompokMasukan | null; galat: string[] } {
  const galat: string[] = [];
  const d = (data ?? {}) as Record<string, unknown>;

  const nama = typeof d.nama_sesi === 'string' ? d.nama_sesi.trim() : '';
  if (nama === '' || nama.length > 100) galat.push('nama_sesi wajib diisi, maksimal 100 karakter');

  const kuota = d.kuota;
  if (!Number.isInteger(kuota) || (kuota as number) < 1 || (kuota as number) > KUOTA_MAKS) {
    galat.push(`kuota harus bilangan bulat 1 sampai ${KUOTA_MAKS}`);
  }

  const email = validasiPeserta([{ email: d.email_penerima }]).peserta[0]?.email;
  if (!email) galat.push('email_penerima tidak valid');

  const lv = validasiLevel(d.level);
  galat.push(...lv.galat);
  const j = validasiJadwal(d.jadwal);
  galat.push(...j.galat);

  if (galat.length > 0) return { sesi: null, galat };
  return { sesi: { nama_sesi: nama, level: lv.level!, kuota: kuota as number, email_penerima: email!, jadwal: j.jadwal }, galat };
}

/** Langkah 1 verifikasi: token apa saja (individu atau kelompok) dan slug tes yang dipilih ("tes-1".."tes-3"). */
export function validasiCekToken(
  data: unknown,
  normalisasi: (t: string) => { jenis: 'INDIVIDU' | 'KELOMPOK'; token: string } | null,
): { jenis: 'INDIVIDU' | 'KELOMPOK'; token: string; tes: string } | null {
  const d = (data ?? {}) as Record<string, unknown>;
  if (typeof d.tes !== 'string' || !POLA_SLUG_TES.test(d.tes) || typeof d.token !== 'string') return null;
  const t = normalisasi(d.token);
  return t ? { ...t, tes: d.tes } : null;
}

/** Langkah 2 mode kelompok: token kelompok, tes yang dipilih, dan nama. */
/**
 * Email peserta serentak (revisi HC 19 November 2026): wajib, huruf kecil, pola sama dengan email individu.
 * Hanya untuk membedakan peserta bernama sama; tidak terikat ke token dan boleh sama antarpeserta.
 */
export function validasiEmailPeserta(data: unknown): string | null {
  const email = typeof data === 'string' ? data.trim().toLowerCase() : '';
  return email.length <= 150 && POLA_EMAIL.test(email) ? email : null;
}

export function validasiMasukKelompok(
  data: unknown,
  normalisasi: (t: string) => { jenis: 'INDIVIDU' | 'KELOMPOK'; token: string } | null,
): { token: string; tes: string; nama: string; email: string } | null {
  const t = validasiCekToken(data, normalisasi);
  const d = data as Record<string, unknown> | null;
  const nama = validasiNama(d?.nama);
  const email = validasiEmailPeserta(d?.email);
  if (!t || t.jenis !== 'KELOMPOK' || !nama || !email) return null;
  return { token: t.token, tes: t.tes, nama, email };
}

export function validasiJadwal(data: unknown): { jadwal: JadwalTes[]; galat: string[] } {
  const galat: string[] = [];
  if (!Array.isArray(data) || data.length === 0) {
    return { jadwal: [], galat: [`jadwal wajib berisi satu atau lebih tes (${DAFTAR_TES.join(', ')})`] };
  }
  const jadwal: JadwalTes[] = [];
  const terlihat = new Set<string>();
  data.forEach((j: Record<string, unknown> | null, i) => {
    const label = `jadwal ke-${i + 1}`;
    const tes = j?.tes as JenisTes;
    if (!DAFTAR_TES.includes(tes)) {
      galat.push(adalahKodeTes(tes) ? `${label}: tes ${tes} belum tersedia` : `${label}: tes harus salah satu dari ${DAFTAR_TES.join(', ')}`);
      return;
    }
    if (terlihat.has(tes)) {
      galat.push(`${label}: tes ${tes} ganda`);
      return;
    }
    terlihat.add(tes);
    const tanggal = typeof j?.tanggal === 'string' ? j.tanggal : '';
    const buka = typeof j?.waktu_buka === 'string' ? j.waktu_buka : '';
    const tutup = typeof j?.waktu_tutup === 'string' ? j.waktu_tutup : '';
    if (!tanggalSah(tanggal)) galat.push(`${label} (${tes}): tanggal harus berbentuk YYYY-MM-DD`);
    else if (!POLA_JAM.test(buka) || !POLA_JAM.test(tutup)) galat.push(`${label} (${tes}): waktu_buka dan waktu_tutup harus berbentuk HH:MM`);
    else if (tutup <= buka) galat.push(`${label} (${tes}): waktu_tutup harus setelah waktu_buka`);
    else jadwal.push({ tes, tanggal, waktu_buka: buka, waktu_tutup: tutup });
  });
  // Urutan mengikuti urutan baku, bukan urutan kiriman.
  jadwal.sort((a, b) => DAFTAR_TES.indexOf(a.tes) - DAFTAR_TES.indexOf(b.tes));
  return { jadwal, galat };
}

/**
 * Ringkasan untuk kolom wajib di tabel sesi: hari pertama dan rentang jam tes di hari itu.
 * Jadwal sebenarnya tersimpan per token di tabel ujian.
 */
export function ringkasJadwal(jadwal: JadwalTes[]): { tanggal: string; waktu_buka: string; waktu_tutup: string } {
  const tanggal = jadwal.map((j) => j.tanggal).sort()[0];
  const hariPertama = jadwal.filter((j) => j.tanggal === tanggal);
  return {
    tanggal,
    waktu_buka: hariPertama.map((j) => j.waktu_buka).sort()[0],
    waktu_tutup: hariPertama.map((j) => j.waktu_tutup).sort().at(-1)!,
  };
}

export function validasiSesi(data: unknown): { sesi: SesiMasukan | null; galat: string[] } {
  const galat: string[] = [];
  const d = (data ?? {}) as Record<string, unknown>;

  const nama = typeof d.nama_sesi === 'string' ? d.nama_sesi.trim() : '';
  if (nama === '' || nama.length > 100) galat.push('nama_sesi wajib diisi, maksimal 100 karakter');

  const lv = validasiLevel(d.level);
  galat.push(...lv.galat);
  const j = validasiJadwal(d.jadwal);
  galat.push(...j.galat);
  const p = validasiPeserta(d.peserta);
  galat.push(...p.galat);

  if (galat.length > 0) return { sesi: null, galat };
  return { sesi: { nama_sesi: nama, level: lv.level!, jadwal: j.jadwal, peserta: p.peserta }, galat };
}
