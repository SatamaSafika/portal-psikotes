// Bank SJT (B-09): pemeriksaan berkas bank/<versi>/sjt.json dan bentuk publiknya.
// Fungsi murni. Bobot pilihan dan kode kompetensi hanya untuk skoring di server (B-10): tidak pernah dikirim
// ke peserta, dan pesan galat tidak pernah memuat teks soal, bobot, atau kompetensi soal (aturan keras 1 dan 3).
import type { KonfigurasiTes } from '../../config/tes.js';
import { adalahLevel, type Level } from '../level/level.js';

export interface PilihanSjt {
  huruf: string;
  teks: string;
  /** RAHASIA: hanya untuk skoring. */
  bobot: number;
}

export interface SoalSjt {
  nomor: number;
  /** Kode kompetensi. RAHASIA: hanya untuk skoring dan laporan HC. */
  kompetensi: string;
  situasi: string;
  pilihan: PilihanSjt[];
}

export interface BankSjt {
  versi: string;
  /** Level yang soalnya terpasang. Level tanpa entri dianggap SJT belum tersedia untuk level itu. */
  level: Partial<Record<Level, { soal: SoalSjt[] }>>;
}

/** Bentuk yang boleh dikirim ke peserta: tanpa bobot dan tanpa kompetensi. Tipe terpisah supaya tidak ikut tersalin. */
export interface SoalPublikSjt {
  nomor: number;
  situasi: string;
  pilihan: { huruf: string; teks: string }[];
}

/** Batas panjang teks supaya berkas rusak atau keliru tidak membanjiri layar peserta. */
export const SITUASI_SJT_MAKS = 1500;
export const PILIHAN_SJT_MAKS = 500;

const teksSah = (t: unknown, maks: number): t is string => typeof t === 'string' && t.trim() !== '' && t.length <= maks;

/** Huruf pilihan menurut jumlah_pilihan: 4 = A, B, C, D. */
export const hurufPilihanSjt = (k: KonfigurasiTes): string[] =>
  Array.from({ length: k.tes.SJT.jumlah_pilihan }, (_, i) => String.fromCharCode(65 + i));

/**
 * Urutan kompetensi yang diharapkan untuk satu level: kelompok berurutan menurut urutan baku, sebanyak distribusi.
 * Contoh Supervisor: DM, DM, LC, LC, PO, PO, CM, QC.
 */
export function urutanKompetensi(k: KonfigurasiTes, level: Level): string[] {
  const x = k.tes.SJT.distribusi[level] ?? {};
  return k.tes.SJT.kompetensi.flatMap((kode) => Array<string>(x[kode] ?? 0).fill(kode));
}

/** Memeriksa soal satu level. Galat hanya menyebut level dan nomor (bukan rahasia), tanpa isi. */
function periksaLevel(level: Level, data: unknown, k: KonfigurasiTes, galat: string[]): SoalSjt[] | null {
  const label = `sjt.json: level ${level}`;
  const daftar = (data as { soal?: unknown } | null)?.soal;
  if (!Array.isArray(daftar)) {
    galat.push(`${label}: soal harus berupa daftar`);
    return null;
  }
  const harap = urutanKompetensi(k, level);
  if (harap.length === 0) {
    galat.push(`${label}: level ini tidak memakai SJT menurut tes.json`);
    return null;
  }
  if (daftar.length !== harap.length) galat.push(`${label}: jumlah soal ${daftar.length}, seharusnya ${harap.length}`);

  const huruf = hurufPilihanSjt(k);
  const bobotHarap = huruf.map((_, i) => i + 1).join(',');
  const awal = galat.length;
  const soal: SoalSjt[] = [];
  daftar.forEach((s: Partial<SoalSjt> | null, i) => {
    const nomor = i + 1;
    const lb = `${label} soal ${nomor}`;
    if (s?.nomor !== nomor) {
      galat.push(`${lb}: harus bernomor ${nomor}`);
      return;
    }
    // Tidak menyebut kode yang diharapkan maupun yang tertulis.
    if (s.kompetensi !== harap[i]) galat.push(`${lb}: kompetensi tidak sesuai urutan dan distribusi di tes.json`);
    if (!teksSah(s.situasi, SITUASI_SJT_MAKS)) galat.push(`${lb}: situasi kosong atau terlalu panjang`);
    const p = s.pilihan as Partial<PilihanSjt>[] | undefined;
    if (!Array.isArray(p) || p.length !== huruf.length) {
      galat.push(`${lb}: harus berisi ${huruf.length} pilihan`);
      return;
    }
    const pilihan: PilihanSjt[] = [];
    p.forEach((x, j) => {
      if (x?.huruf !== huruf[j]) galat.push(`${lb}: pilihan ke-${j + 1} harus berhuruf ${huruf[j]}`);
      else if (!teksSah(x.teks, PILIHAN_SJT_MAKS)) galat.push(`${lb}: pilihan ${huruf[j]} kosong atau terlalu panjang`);
      else if (!Number.isInteger(x.bobot)) galat.push(`${lb}: bobot pilihan tidak sah`);
      else pilihan.push({ huruf: x.huruf, teks: x.teks.trim(), bobot: x.bobot as number });
    });
    if (pilihan.length !== huruf.length) return;
    // Bobot harus permutasi 1..n. Pesan tidak menyebut bobot mana yang salah.
    if ([...pilihan.map((x) => x.bobot)].sort((a, b) => a - b).join(',') !== bobotHarap) {
      galat.push(`${lb}: bobot pilihan harus memakai 1 sampai ${huruf.length} masing-masing sekali`);
    }
    soal.push({ nomor, kompetensi: s.kompetensi as string, situasi: (s.situasi as string).trim(), pilihan });
  });
  return galat.length === awal ? soal : null;
}

/**
 * Memeriksa isi sjt.json terhadap tes.json: setiap level yang ada sesuai jumlah dan urutan kompetensi distribusi,
 * pilihan A sampai D berurutan, bobot permutasi 1 sampai 4. Level yang tidak ada di berkas boleh (belum tersedia).
 * Satu galat menolak seluruh berkas, supaya SJT tidak tampil setengah jadi.
 */
export function periksaSjt(data: unknown, k: KonfigurasiTes): { sjt: BankSjt | null; galat: string[] } {
  const d = data as { versi?: unknown; level?: unknown } | null;
  if (typeof d !== 'object' || d === null) return { sjt: null, galat: ['sjt.json: bukan objek'] };
  const lv = d.level as Record<string, unknown> | undefined;
  if (typeof lv !== 'object' || lv === null || Array.isArray(lv)) return { sjt: null, galat: ['sjt.json: level harus berupa objek'] };

  const galat: string[] = [];
  const hasil: BankSjt['level'] = {};
  for (const [kunci, isi] of Object.entries(lv)) {
    if (kunci.startsWith('_')) continue;
    if (!adalahLevel(kunci)) {
      galat.push(`sjt.json: level ${kunci} tidak dikenal`);
      continue;
    }
    const soal = periksaLevel(kunci, isi, k, galat);
    if (soal) hasil[kunci] = { soal };
  }
  if (galat.length === 0 && Object.keys(hasil).length === 0) galat.push('sjt.json: belum ada level yang berisi soal');
  if (galat.length > 0) return { sjt: null, galat };
  return { sjt: { versi: String(d.versi ?? ''), level: hasil }, galat: [] };
}

/** Soal satu level, null bila bank atau level itu belum tersedia. */
export function soalSjtLevel(sjt: BankSjt | null, level: Level): SoalSjt[] | null {
  return sjt?.level[level]?.soal ?? null;
}

/** Soal untuk peserta: urutan tetap (D-32), tanpa bobot dan tanpa kompetensi. */
export function soalPublikSjt(soal: readonly SoalSjt[]): SoalPublikSjt[] {
  return soal.map(({ nomor, situasi, pilihan }) => ({ nomor, situasi, pilihan: pilihan.map(({ huruf, teks }) => ({ huruf, teks })) }));
}

// ---------- norma (B-10): bank/<versi>/sjt-norma.json ----------

/**
 * Definisi kompetensi Tinggi/Rendah dan deskripsi keputusan (Norma SJT, D-33). RAHASIA: hanya untuk PDF dan Excel HC,
 * tidak pernah ke peserta. Kategori dan keputusan memakai label yang sama dengan skoring.json.
 */
export interface NormaSjt {
  versi: string;
  kompetensi: ({ kode: string; nama: string } & Record<string, string>)[];
  keputusan: { keputusan: string; deskripsi: string }[];
}

export const TEKS_NORMA_SJT_MAKS = 600;

/**
 * Memeriksa sjt-norma.json terhadap tes.json (kode kompetensi sama, urutan baku) dan skoring.json (label kategori dan
 * keputusan sama). Galat tanpa isi teks.
 */
export function periksaNormaSjt(
  data: unknown,
  kompetensi: readonly string[],
  aturan: { kategori: readonly string[]; keputusan: readonly string[] },
): { norma: NormaSjt | null; galat: string[] } {
  const galat: string[] = [];
  const d = data as Partial<NormaSjt> | null;
  if (typeof d !== 'object' || d === null) return { norma: null, galat: ['sjt-norma.json: bukan objek'] };
  if (typeof d.versi !== 'string' || d.versi.trim() === '') galat.push('sjt-norma.json: versi wajib diisi');
  if (!Array.isArray(d.kompetensi) || !Array.isArray(d.keputusan)) {
    return { norma: null, galat: [...galat, 'sjt-norma.json: kompetensi dan keputusan harus berupa daftar'] };
  }
  const kode = d.kompetensi.map((k) => (k as { kode?: unknown } | null)?.kode);
  if (kode.length !== kompetensi.length || kode.some((k, i) => k !== kompetensi[i])) {
    galat.push('sjt-norma.json: kode kompetensi harus sama dan berurutan seperti tes.json');
  }
  d.kompetensi.forEach((k, i) => {
    const label = `sjt-norma.json: kompetensi ke-${i + 1}`;
    if (!teksSah(k?.nama, 120)) galat.push(`${label} nama kosong atau terlalu panjang`);
    for (const kat of aturan.kategori) if (!teksSah(k?.[kat], TEKS_NORMA_SJT_MAKS)) galat.push(`${label} definisi ${kat} kosong atau terlalu panjang`);
  });
  const kep = d.keputusan.map((x) => (x as { keputusan?: unknown } | null)?.keputusan);
  if (kep.length !== aturan.keputusan.length || kep.some((x, i) => x !== aturan.keputusan[i])) {
    galat.push('sjt-norma.json: keputusan harus sama dan berurutan seperti skoring.json');
  }
  d.keputusan.forEach((x, i) => {
    if (!teksSah(x?.deskripsi, TEKS_NORMA_SJT_MAKS)) galat.push(`sjt-norma.json: deskripsi keputusan ke-${i + 1} kosong atau terlalu panjang`);
  });
  if (galat.length > 0) return { norma: null, galat };
  return { norma: d as NormaSjt, galat: [] };
}
