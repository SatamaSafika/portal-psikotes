// Level jabatan dan paket tes (B-03, ADR 0001). Fungsi murni: konfigurasi selalu dioper sebagai argumen.
// Pemetaan level, label Tes 1/2/3, slug, dan flag aktif ada di config/tes.json (aturan keras 5), bukan di sini.
import type { KonfigurasiTes } from '../../config/tes.js';

/** Semua kode tes, termasuk yang belum tersedia. Urutan baku tetap dibaca dari tes.json (urutan). */
export const KODE_TES = ['KORAN', 'TIU5', 'TIU6', 'PAPI', 'SJT'] as const;
export type KodeTes = (typeof KODE_TES)[number];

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
