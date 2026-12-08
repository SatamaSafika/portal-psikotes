// Level jabatan dan paket tes (B-03, ADR 0001). Fungsi murni: konfigurasi selalu dioper sebagai argumen.
// Pemetaan level, label Tes 1/2/3, slug, dan flag aktif ada di config/tes.json (aturan keras 5), bukan di sini.
import type { KonfigurasiTes } from '../../config/tes.js';

/** Semua kode tes, termasuk yang belum tersedia. Urutan baku tetap dibaca dari tes.json (urutan). */
export const KODE_TES = ['KORAN', 'TIU5', 'TIU6', 'PAPI', 'SJT'] as const;
export type KodeTes = (typeof KODE_TES)[number];

/**
 * Bentuk tampilan pengerjaan untuk browser peserta (B-07, K-28). Menjelaskan bentuk soal, bukan nama alat tes,
 * supaya respons API peserta tidak memuat KORAN/TIU/PAPI/SJT (Panduan 6.1). Dashboard HC tetap memakai kode tes.
 */
export const BENTUK_TES = {
  KORAN: 'lajur-angka',
  TIU5: 'pilihan-gambar',
  TIU6: 'benar-salah-gambar',
  PAPI: 'dua-pernyataan',
  SJT: 'situasi',
} as const satisfies Record<KodeTes, string>;
export type BentukTes = (typeof BENTUK_TES)[KodeTes];

/** Info ujian untuk peserta: kolom jenis_tes dibuang, diganti bentuk netral (K-28). */
export function infoNetral<T extends { jenis_tes?: unknown }>(info: T | null, jenis: KodeTes): Omit<T, 'jenis_tes'> & { bentuk: BentukTes } {
  const { jenis_tes: _jenis, ...sisa } = info ?? ({} as T);
  return { ...sisa, bentuk: BENTUK_TES[jenis] };
}

export const LEVEL = ['OPERATOR', 'FOREMAN', 'SUPERVISOR', 'KOORDINATOR', 'MANAGER', 'SENIOR_MANAGER'] as const;
export type Level = (typeof LEVEL)[number];

/** Level untuk sesi yang tidak menyebut level dan untuk baris lama (kolom Level NULL). */
export const LEVEL_BAWAAN: Level = 'OPERATOR';

export interface KonfigurasiLevel {
  label: string;
  /** Slug landing, contoh "operator", "senior-manager". */
  slug: string;
  /** Level yang belum siap menampilkan "Belum tersedia" dan tidak bisa dipakai membuat sesi. */
  aktif: boolean;
  /** Tes paket level ini. */
  tes: KodeTes[];
}

export const adalahLevel = (x: unknown): x is Level => typeof x === 'string' && (LEVEL as readonly string[]).includes(x);
export const adalahKodeTes = (x: unknown): x is KodeTes => typeof x === 'string' && (KODE_TES as readonly string[]).includes(x);

/** Nilai kolom Level dari database; NULL (baris sebelum db/14) dibaca sebagai level bawaan. */
export function levelDari(nilai: string | null | undefined): Level {
  return adalahLevel(nilai) ? nilai : LEVEL_BAWAAN;
}

/** Mengurutkan kode tes menurut urutan baku. */
export function urutkanTes<T extends KodeTes>(k: KonfigurasiTes, tes: readonly T[]): T[] {
  return [...tes].sort((a, b) => k.urutan.indexOf(a) - k.urutan.indexOf(b));
}

/** Paket tes satu level, urut baku. */
export function paketLevel(k: KonfigurasiTes, level: Level): KodeTes[] {
  return urutkanTes(k, k.level[level].tes);
}

/** Nomor tes yang dilihat peserta (Tes 1, 2, 3). */
export function nomorPeserta(k: KonfigurasiTes, tes: KodeTes): number {
  return k.nomor_peserta[tes];
}

/** Slug netral tes untuk peserta (D-12), contoh "tes-2". */
export function slugTes(k: KonfigurasiTes, tes: KodeTes): string {
  return `tes-${nomorPeserta(k, tes)}`;
}

/** Kebalikan slugTes dalam satu level. Null bila slug tidak dikenal untuk level itu. */
export function tesDariSlug(k: KonfigurasiTes, level: Level, slug: string): KodeTes | null {
  return paketLevel(k, level).find((t) => slugTes(k, t) === slug) ?? null;
}

export function levelDariSlug(k: KonfigurasiTes, slug: string): Level | null {
  return LEVEL.find((l) => k.level[l].slug === slug) ?? null;
}

// ---------- Form HC (B-05) ----------

export interface LevelAdmin {
  kode: Level;
  label: string;
  aktif: boolean;
  /** Paket tes level ini, urut baku. */
  tes: KodeTes[];
}

/**
 * Isi pilihan Level jabatan dan baris tes di form "Buat sesi tes". tersedia = tes yang sudah ada di aplikasi;
 * tes lain tampil "belum tersedia". Server tetap memeriksa ulang saat sesi dibuat (periksaPaket).
 */
export function pilihanLevelAdmin(
  k: KonfigurasiTes,
  tersedia: readonly string[],
): { urutan: KodeTes[]; tersedia: KodeTes[]; level: LevelAdmin[] } {
  return {
    urutan: [...k.urutan],
    tersedia: k.urutan.filter((t) => tersedia.includes(t)),
    level: LEVEL.map((kode) => ({ kode, label: k.level[kode].label, aktif: k.level[kode].aktif, tes: paketLevel(k, kode) })),
  };
}

// ---------- Kontrak peserta netral (B-04, D-12) ----------

/** Slug tes yang dikirim peserta: "tes-1" sampai "tes-9". Bentuk saja; kecocokan dengan token dicek cocokSlug. */
export const POLA_SLUG_TES = /^tes-[1-9]$/;

/** Ikon kartu landing (nama ikon frontend). Generik, tidak menyebut nama tes. */
const IKON_TES: Record<KodeTes, string> = {
  KORAN: 'calculator',
  TIU5: 'shapes',
  TIU6: 'layers',
  PAPI: 'list-ordered',
  SJT: 'user-check',
};

/** Label yang dilihat peserta: "Tes 1", "Tes 2", "Tes 3". */
export function labelPeserta(k: KonfigurasiTes, tes: KodeTes): string {
  return `Tes ${nomorPeserta(k, tes)}`;
}

export interface KartuLanding {
  tes: string;
  label: string;
  ikon: string;
}

/** Isi landing satu level untuk peserta. Level tidak dikenal atau belum aktif: aktif false tanpa kartu. */
export function landingLevel(k: KonfigurasiTes, slug: string): { aktif: boolean; kartu: KartuLanding[] } {
  const level = levelDariSlug(k, slug);
  if (!level || !k.level[level].aktif) return { aktif: false, kartu: [] };
  return {
    aktif: true,
    kartu: paketLevel(k, level).map((t) => ({ tes: slugTes(k, t), label: labelPeserta(k, t), ikon: IKON_TES[t] })),
  };
}

/** Jenis tes dan level yang tersimpan untuk satu token (baris Ujian, atau Kelompok + Sesi). */
export interface TesToken {
  jenis: string;
  level: string | null;
}

/**
 * Token mengunci level (ADR 0001): slug pilihan peserta harus menunjuk jenis tes token itu menurut level token.
 * slug null = tidak dicek (klien lama tanpa pilihan tes). Null bila tidak cocok; pemanggil membalas pesan seragam.
 */
export function cocokSlug(k: KonfigurasiTes, slug: string | null, token: TesToken): KodeTes | null {
  if (!adalahKodeTes(token.jenis)) return null;
  const level = levelDari(token.level);
  if (!paketLevel(k, level).includes(token.jenis)) return null;
  if (slug !== null && tesDariSlug(k, level, slug) !== token.jenis) return null;
  return token.jenis;
}

/** Identitas tes untuk respons peserta: slug tes dan slug landing level, tanpa kode instrumen. */
export function identitasPeserta(k: KonfigurasiTes, jenis: KodeTes, level: string | null): { tes: string; level: string } {
  return { tes: slugTes(k, jenis), level: k.level[levelDari(level)].slug };
}

/**
 * Pemeriksaan sebelum sesi dibuat: level aktif, setiap tes termasuk paket level, dan sudah tersedia di aplikasi.
 * Mengembalikan daftar galat yang aman ditampilkan ke admin; kosong berarti boleh.
 */
export function periksaPaket(k: KonfigurasiTes, level: Level, tes: readonly string[], tersedia: readonly string[]): string[] {
  const l = k.level[level];
  if (!l.aktif) return [`Level ${l.label} belum tersedia`];
  const galat: string[] = [];
  for (const t of tes) {
    if (!(l.tes as string[]).includes(t)) galat.push(`Tes ${t} bukan bagian paket level ${l.label}`);
    else if (!tersedia.includes(t)) galat.push(`Tes ${t} belum tersedia`);
  }
  return galat;
}

/** Validasi bagian level di tes.json. Dipanggil dari validasiTes. */
export function validasiKonfigurasiLevel(d: Partial<KonfigurasiTes> | null): string[] {
  const galat: string[] = [];
  const urutan = d?.urutan as unknown;
  if (
    !Array.isArray(urutan) ||
    urutan.length !== KODE_TES.length ||
    new Set(urutan).size !== KODE_TES.length ||
    !urutan.every(adalahKodeTes)
  ) {
    galat.push(`tes.json: urutan harus berisi tepat ${KODE_TES.join(', ')} masing-masing sekali`);
  }
  const nomor = d?.nomor_peserta as Record<string, unknown> | undefined;
  for (const t of KODE_TES) {
    const n = nomor?.[t];
    if (n !== 1 && n !== 2 && n !== 3) galat.push(`tes.json: nomor_peserta.${t} harus 1, 2, atau 3`);
  }
  const level = d?.level as Record<string, Partial<KonfigurasiLevel>> | undefined;
  const slug = new Set<string>();
  for (const kode of LEVEL) {
    const l = level?.[kode];
    const p = `tes.json: level.${kode}`;
    if (!l) {
      galat.push(`${p} wajib ada`);
      continue;
    }
    if (typeof l.label !== 'string' || l.label.trim() === '') galat.push(`${p}.label wajib diisi`);
    if (typeof l.slug !== 'string' || !/^[a-z]+(-[a-z]+)*$/.test(l.slug)) galat.push(`${p}.slug harus huruf kecil dan tanda hubung`);
    else if (slug.has(l.slug)) galat.push(`${p}.slug ganda`);
    else slug.add(l.slug);
    if (typeof l.aktif !== 'boolean') galat.push(`${p}.aktif harus true atau false`);
    const tes = l.tes as unknown;
    if (!Array.isArray(tes) || tes.length === 0 || !tes.every(adalahKodeTes) || new Set(tes).size !== tes.length) {
      galat.push(`${p}.tes harus daftar kode tes tanpa ganda`);
    } else if (nomor && new Set(tes.map((t) => nomor[t])).size !== tes.length) {
      galat.push(`${p}.tes: dua tes tidak boleh memakai nomor peserta yang sama`);
    }
  }
  if (level) for (const k of Object.keys(level)) if (!k.startsWith('_') && !adalahLevel(k)) galat.push(`tes.json: level.${k} tidak dikenal`);
  return galat;
}
