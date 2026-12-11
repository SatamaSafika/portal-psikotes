// Skoring Papikostik (B-08, docs/tes/papikostik.md, D-20, D-25, D-26, D-28). Fungsi murni, terpisah dari rute dan database.
// - Skor dimensi = jumlah pernyataan dimensi itu yang dipilih (0 sampai skor_maks). Data ipsatif.
// - Kategori per dimensi dari skoring.json; tanpa kesimpulan keseluruhan dan tanpa klaster (D-26).
// - Kecocokan jabatan hanya untuk dimensi penentu level ujian. Dibandingkan dengan skor bulat; proporsi hanya tampilan.
// - Hasil tidak diinterpretasi bila jawaban tidak lengkap atau tidak sah (tanpa skor, kategori, atau kecocokan).
// Kode dimensi di hasil ini hanya untuk HC (dashboard, PDF, Excel), tidak pernah dikirim ke peserta.
import type { AturanPapi } from '../../config/skoring.js';
import type { Level } from '../level/level.js';
import { kelebihanDetik } from '../tes/batas-waktu.js';
import type { BankPapi } from '../tes/papikostik.js';
import type { BarisJawaban } from './koreksi.js';

/** BELUM_LENGKAP: kurang dari jumlah nomor (mis. ujian lama WAKTU_HABIS). TIDAK_SAH: jawaban selain A/B, nomor asing, atau total skor tidak cocok. */
export type AlasanTidakValid = 'BELUM_LENGKAP' | 'TIDAK_SAH';

export interface DimensiHasilPapi {
  kode: string;
  skor: number;
  kategori: string;
  /** Skor <= ekstrem.rendah_maks atau >= ekstrem.tinggi_min (untuk wawancara; hanya kolom Excel). */
  ekstrem: boolean;
}

export interface KecocokanPapi {
  dimensi: string;
  skor: number;
  /** skor / skor_maks x 100, dibulatkan setengah ke atas. Hanya tampilan, bukan dasar keputusan. */
  proporsi_persen: number;
  arah: '>=' | '<=';
  ambang: number;
  sesuai: boolean;
}

export interface HasilPapi {
  jenis: 'PAPI';
  valid: boolean;
  alasan_tidak_valid: AlasanTidakValid | null;
  /** Nomor berjawaban A/B yang sah. */
  jumlah_dijawab: number;
  jumlah_nomor: number;
  /** 20 dimensi dalam urutan laporan (norma). Kosong bila tidak valid. */
  dimensi: DimensiHasilPapi[];
  /** Dimensi penentu level ujian. Kosong bila tidak valid atau level tanpa aturan kecocokan. */
  kecocokan: KecocokanPapi[];
  /** Durasi menurut jam server (SelesaiPada - MulaiPada); null bila salah satu waktu tidak ada. */
  durasi_detik: number | null;
  anjuran_detik: number;
  /** maks(0, durasi - anjuran) (5.4.2). Baris durasi di PDF/Excel, bukan highlight. */
  kelebihan_detik: number | null;
}

/** Bilangan bulat terdekat dari skor x 100 / maks, setengah ke atas, tanpa float: floor((200 x skor + maks) / (2 x maks)). */
export function proporsiPersen(skor: number, maks: number): number {
  return Math.floor((200 * skor + maks) / (2 * maks));
}

export function kategoriPapi(skor: number, aturan: AturanPapi): string {
  const k = aturan.kategori.find((x) => skor >= x.min && skor <= x.maks);
  if (!k) throw new Error('Skor Papikostik di luar semua kategori');
  return k.kategori;
}

export function sesuaiPenentu(skor: number, arah: '>=' | '<=', ambang: number): boolean {
  return arah === '>=' ? skor >= ambang : skor <= ambang;
}

/**
 * Hasil Papikostik dari jawaban mentah.
 * @param urutan kode dimensi dalam urutan laporan (dari norma); harus sama dengan himpunan dimensi bank.
 */
export function hitungPapi(
  jawaban: BarisJawaban[],
  bank: BankPapi,
  urutan: readonly string[],
  aturan: AturanPapi,
  level: Level,
  waktu: { durasi_detik: number | null; anjuran_detik: number },
): HasilPapi {
  const kodeBank = new Set(bank.soal.flatMap((s) => [s.a.dimensi, s.b.dimensi]));
  if (urutan.length !== kodeBank.size || !urutan.every((k) => kodeBank.has(k))) {
    // Salah pasang norma dan bank: galat konfigurasi, bukan kesalahan peserta. Dicoba lagi setelah diperbaiki.
    throw new Error('Urutan dimensi norma tidak sama dengan dimensi bank Papikostik');
  }

  const durasi = waktu.durasi_detik;
  const dasar = {
    jenis: 'PAPI' as const,
    jumlah_nomor: bank.soal.length,
    durasi_detik: durasi,
    anjuran_detik: waktu.anjuran_detik,
    kelebihan_detik: durasi === null ? null : kelebihanDetik(Math.max(0, durasi), waktu.anjuran_detik),
  };
  const perNomor = new Map(bank.soal.map((s) => [s.nomor, s]));
  const skor = new Map(urutan.map((k) => [k, 0]));
  const dijawab = new Set<number>();
  let tidakSah = false;

  for (const j of jawaban) {
    if (j.jawaban === null || j.jawaban === '') continue;
    const item = perNomor.get(j.nomor);
    if (!item || (j.jawaban !== 'A' && j.jawaban !== 'B') || dijawab.has(j.nomor)) {
      tidakSah = true;
      continue;
    }
    dijawab.add(j.nomor);
    const d = (j.jawaban === 'A' ? item.a : item.b).dimensi;
    skor.set(d, (skor.get(d) ?? 0) + 1);
  }

  const total = [...skor.values()].reduce((a, b) => a + b, 0);
  const lewatMaks = [...skor.values()].some((s) => s > aturan.skor_maks);
  const alasan: AlasanTidakValid | null =
    tidakSah || lewatMaks ? 'TIDAK_SAH' : dijawab.size < bank.soal.length ? 'BELUM_LENGKAP' : total !== bank.soal.length ? 'TIDAK_SAH' : null;
  if (alasan) return { ...dasar, valid: false, alasan_tidak_valid: alasan, jumlah_dijawab: dijawab.size, dimensi: [], kecocokan: [] };

  const dimensi = urutan.map((kode) => {
    const s = skor.get(kode)!;
    return {
      kode,
      skor: s,
      kategori: kategoriPapi(s, aturan),
      ekstrem: s <= aturan.ekstrem.rendah_maks || s >= aturan.ekstrem.tinggi_min,
    };
  });
  const kecocokan = (aturan.kecocokan[level] ?? []).map((p) => {
    const s = skor.get(p.dimensi);
    if (s === undefined) throw new Error(`Dimensi penentu level ${level} tidak ada di bank Papikostik`);
    return {
      dimensi: p.dimensi,
      skor: s,
      proporsi_persen: proporsiPersen(s, aturan.skor_maks),
      arah: p.arah,
      ambang: p.ambang,
      sesuai: sesuaiPenentu(s, p.arah, p.ambang),
    };
  });
  return { ...dasar, valid: true, alasan_tidak_valid: null, jumlah_dijawab: dijawab.size, dimensi, kecocokan };
}

/** Detail jawaban HC: nomor, pilihan, dan kode dimensi yang dipilih (spesifikasi: kode dimensi, bukan A/B). Tanpa teks pernyataan. */
export function jawabanPapiHc(
  jawaban: BarisJawaban[],
  bank: BankPapi,
): { nomor: number; jawaban: 'A' | 'B' | null; dimensi: string | null }[] {
  const per = new Map(jawaban.map((j) => [j.nomor, j.jawaban]));
  return bank.soal.map((s) => {
    const isi = per.get(s.nomor);
    if (isi !== 'A' && isi !== 'B') return { nomor: s.nomor, jawaban: null, dimensi: null };
    return { nomor: s.nomor, jawaban: isi, dimensi: (isi === 'A' ? s.a : s.b).dimensi };
  });
}
