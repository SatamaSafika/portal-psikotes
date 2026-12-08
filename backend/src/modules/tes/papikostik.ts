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

/** Soal untuk peserta: urutan tetap 1 sampai 90 (D-23), tanpa kode dimensi. */
export function soalPublikPapi(papi: BankPapi): SoalPublikPapi[] {
  return papi.soal.map(({ nomor, a, b }) => ({ nomor, a: a.teks, b: b.teks }));
}
