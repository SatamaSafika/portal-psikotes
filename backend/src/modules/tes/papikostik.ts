// Bank Papikostik (B-07): pemeriksaan berkas bank/<versi>/papikostik.json dan bentuk publiknya.
// Fungsi murni. Kode dimensi hanya untuk skoring di server (B-08): tidak pernah dikirim ke peserta,
// dan pesan galat tidak pernah memuat isi pernyataan atau kode dimensi (aturan keras 1 dan 3).
import type { KonfigurasiTes } from '../../config/tes.js';

export interface PernyataanPapi {
  teks: string;
  /** Kode dimensi, satu huruf besar. RAHASIA: hanya untuk skoring. */
  dimensi: string;
}

export interface ItemPapi {
  nomor: number;
  a: PernyataanPapi;
  b: PernyataanPapi;
}

export interface BankPapi {
  versi: string;
  instruksi: string;
  soal: ItemPapi[];
}

/** Bentuk yang boleh dikirim ke peserta: nomor dan dua teks, tanpa dimensi. Tipe terpisah supaya dimensi tidak ikut tersalin. */
export interface SoalPublikPapi {
  nomor: number;
  a: string;
  b: string;
}

/** Batas panjang teks supaya berkas rusak atau keliru tidak membanjiri layar peserta. */
export const TEKS_PAPI_MAKS = 300;
export const INSTRUKSI_PAPI_MAKS = 2000;
const POLA_DIMENSI = /^[A-Z]$/;

const teksSah = (t: unknown, maks: number): t is string => typeof t === 'string' && t.trim() !== '' && t.length <= maks;

/**
 * Memeriksa isi papikostik.json terhadap susunan di tes.json: nomor 1 sampai jumlah_nomor tanpa celah,
 * dua pernyataan per nomor, jumlah dimensi dan kemunculan per dimensi sesuai. Galat tanpa isi berkas.
 */
export function periksaPapi(data: unknown, k: KonfigurasiTes): { papi: BankPapi | null; galat: string[] } {
  const galat: string[] = [];
  const s = k.tes.PAPI;
  const d = data as Partial<BankPapi> | null;
  if (typeof d !== 'object' || d === null) return { papi: null, galat: ['papikostik.json: bukan objek'] };
  if (!teksSah(d.instruksi, INSTRUKSI_PAPI_MAKS)) galat.push(`papikostik.json: instruksi wajib diisi (maksimal ${INSTRUKSI_PAPI_MAKS} karakter)`);
  if (!Array.isArray(d.soal)) return { papi: null, galat: [...galat, 'papikostik.json: soal harus berupa daftar'] };
  if (d.soal.length !== s.jumlah_nomor) galat.push(`papikostik.json: jumlah nomor ${d.soal.length}, seharusnya ${s.jumlah_nomor}`);

  const hitung = new Map<string, number>();
  const soal: ItemPapi[] = [];
  d.soal.forEach((item: Partial<ItemPapi> | null, i) => {
    const nomor = i + 1;
    if (item?.nomor !== nomor) {
      galat.push(`papikostik.json: baris ke-${nomor} harus bernomor ${nomor}`);
      return;
    }
    const pernyataan: PernyataanPapi[] = [];
    for (const sisi of ['a', 'b'] as const) {
      const p = item[sisi] as Partial<PernyataanPapi> | undefined;
      if (!teksSah(p?.teks, TEKS_PAPI_MAKS)) galat.push(`papikostik.json: nomor ${nomor} pernyataan ${sisi.toUpperCase()} kosong atau terlalu panjang`);
      else if (typeof p?.dimensi !== 'string' || !POLA_DIMENSI.test(p.dimensi)) {
        galat.push(`papikostik.json: nomor ${nomor} pernyataan ${sisi.toUpperCase()} kode dimensi tidak sah`);
      } else pernyataan.push({ teks: p.teks.trim(), dimensi: p.dimensi });
    }
    if (pernyataan.length !== 2) return;
    if (pernyataan[0].dimensi === pernyataan[1].dimensi) galat.push(`papikostik.json: nomor ${nomor} dua pernyataan berdimensi sama`);
    for (const p of pernyataan) hitung.set(p.dimensi, (hitung.get(p.dimensi) ?? 0) + 1);
    soal.push({ nomor, a: pernyataan[0], b: pernyataan[1] });
  });

  if (galat.length === 0) {
    if (hitung.size !== s.jumlah_dimensi) galat.push(`papikostik.json: ada ${hitung.size} dimensi, seharusnya ${s.jumlah_dimensi}`);
    const tidakPas = [...hitung.values()].filter((n) => n !== s.muncul_per_dimensi).length;
    // Hanya jumlahnya, tanpa menyebut kode dimensi.
    if (tidakPas > 0) galat.push(`papikostik.json: ${tidakPas} dimensi tidak muncul tepat ${s.muncul_per_dimensi} kali`);
  }
  if (galat.length > 0) return { papi: null, galat };
  return { papi: { versi: String(d.versi ?? ''), instruksi: d.instruksi!.trim(), soal }, galat: [] };
}

// ---------- norma (B-08): bank/<versi>/papikostik-norma.json ----------

/** Kategori dimensi yang punya teks interpretasi. Nama sama dengan kategori di skoring.json PAPI. */
export const KATEGORI_NORMA = ['Tinggi', 'Sedang', 'Rendah'] as const;
export type KategoriNorma = (typeof KATEGORI_NORMA)[number];

export interface TeksNorma {
  interpretasi: string;
  kesimpulan: string;
}

export type DimensiNorma = { kode: string; nama: string } & Record<KategoriNorma, TeksNorma>;

/**
 * Nama, urutan laporan, interpretasi, dan definisi dimensi penentu (Excel Norma/Profil Jabatan, D-24, D-28).
 * RAHASIA: hanya untuk PDF dan Excel HC, tidak pernah ke peserta. Urutan `dimensi` = urutan laporan (G sampai W).
 */
export interface NormaPapi {
  versi: string;
  dimensi: DimensiNorma[];
  /** Per level, per kode dimensi penentu. */
  definisi_penentu: Record<string, Record<string, { nama: string; definisi: string }>>;
}

export const TEKS_NORMA_MAKS = 600;
const NAMA_NORMA_MAKS = 120;

/**
 * Memeriksa papikostik-norma.json terhadap bank Papikostik (himpunan kode sama, tiap kode sekali) dan dimensi penentu
 * di skoring.json (setiap penentu punya nama dan definisi). Galat tanpa isi teks dan tanpa kode dimensi.
 */
export function periksaNorma(
  data: unknown,
  papi: BankPapi,
  penentu: Partial<Record<string, { dimensi: string }[]>>,
): { norma: NormaPapi | null; galat: string[] } {
  const galat: string[] = [];
  const d = data as Partial<NormaPapi> | null;
  if (typeof d !== 'object' || d === null) return { norma: null, galat: ['papikostik-norma.json: bukan objek'] };
  if (typeof d.versi !== 'string' || d.versi.trim() === '') galat.push('papikostik-norma.json: versi wajib diisi');
  if (!Array.isArray(d.dimensi)) return { norma: null, galat: [...galat, 'papikostik-norma.json: dimensi harus berupa daftar'] };

  const kodeBank = new Set(papi.soal.flatMap((s) => [s.a.dimensi, s.b.dimensi]));
  const dilihat = new Set<string>();
  d.dimensi.forEach((x: Partial<DimensiNorma> | null, i) => {
    const label = `papikostik-norma.json: dimensi ke-${i + 1}`;
    if (typeof x?.kode !== 'string' || !POLA_DIMENSI.test(x.kode)) {
      galat.push(`${label} kode tidak sah`);
      return;
    }
    if (dilihat.has(x.kode)) galat.push(`${label} kode ganda`);
    dilihat.add(x.kode);
    if (!teksSah(x.nama, NAMA_NORMA_MAKS)) galat.push(`${label} nama kosong atau terlalu panjang`);
    for (const k of KATEGORI_NORMA) {
      const t = x[k] as Partial<TeksNorma> | undefined;
      if (!teksSah(t?.interpretasi, TEKS_NORMA_MAKS) || !teksSah(t?.kesimpulan, TEKS_NORMA_MAKS)) {
        galat.push(`${label} teks ${k} kosong atau terlalu panjang`);
      }
    }
  });
  const samaDenganBank = dilihat.size === kodeBank.size && [...kodeBank].every((k) => dilihat.has(k));
  if (!samaDenganBank) galat.push('papikostik-norma.json: kode dimensi tidak sama dengan bank Papikostik');

  const def = (d.definisi_penentu ?? {}) as NormaPapi['definisi_penentu'];
  if (typeof def !== 'object') galat.push('papikostik-norma.json: definisi_penentu harus berupa objek');
  for (const [level, daftar] of Object.entries(penentu)) {
    for (const p of daftar ?? []) {
      const x = def[level]?.[p.dimensi];
      if (!teksSah(x?.nama, NAMA_NORMA_MAKS) || !teksSah(x?.definisi, TEKS_NORMA_MAKS)) {
        // Level boleh disebut (bukan rahasia); kode dimensi tidak.
        galat.push(`papikostik-norma.json: definisi dimensi penentu ${level} belum lengkap`);
      } else if (!dilihat.has(p.dimensi)) {
        galat.push(`papikostik-norma.json: dimensi penentu ${level} tidak ada di daftar dimensi`);
      }
    }
  }
  if (galat.length > 0) return { norma: null, galat };
  return { norma: d as NormaPapi, galat: [] };
}

/** Soal untuk peserta: urutan tetap 1 sampai 90 (D-23), tanpa kode dimensi. */
export function soalPublikPapi(papi: BankPapi): SoalPublikPapi[] {
  return papi.soal.map(({ nomor, a, b }) => ({ nomor, a: a.teks, b: b.teks }));
}
