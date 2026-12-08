import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOLDER_CONFIG } from './jalur.js';

export type TesSkoring = 'TIU5' | 'TIU6' | 'KORAN';
const DAFTAR_TES: TesSkoring[] = ['TIU5', 'TIU6', 'KORAN'];
/** Tes yang sudah punya skoring. Ujian tes lain (PAPI sampai B-08) tidak diambil penjadwal hitung. */
export const TES_SKORING: readonly TesSkoring[] = DAFTAR_TES;
export const adaSkoring = (jenis: string): jenis is TesSkoring => (DAFTAR_TES as string[]).includes(jenis);
/** Tes yang punya durasi: tes berkategori di atas, ditambah Papikostik (B-07, D-23; skoringnya di B-08). */
export type TesBerdurasi = TesSkoring | 'PAPI';
const TES_BERDURASI: TesBerdurasi[] = [...DAFTAR_TES, 'PAPI'];

export interface KategoriSkor {
  min: number;
  /** Batas atas tidak termasuk. null = tanpa batas atas (hanya kategori terakhir). */
  maks_eksklusif: number | null;
  kategori: string;
  skor_akhir: number;
}

/**
 * Ambang satu aspek Kraepelin (B-06). Empat ambang menghasilkan skor 1 sampai 5:
 * - "naik" (makin tinggi makin baik): skor = 1 + jumlah ambang yang dicapai (nilai >= ambang);
 * - "turun" (makin rendah makin baik): skor = 1 + jumlah ambang yang tidak dicapai (nilai < ambang).
 */
export interface AmbangAspek {
  arah: 'naik' | 'turun';
  ambang: number[];
}

/** Empat aspek Kraepelin dan cek kewajaran (docs/tes/kraepelin.md). Ketahanan memakai kategori_dan_skor N. */
export interface AspekKraepelin {
  /** Nama kategori untuk skor 1 sampai 5 (indeks 0 = skor 1). */
  kategori: string[];
  /** Kualitas = benar / (benar + salah) x 100. Ambang bilangan bulat persen. */
  kualitas: AmbangAspek;
  /** Ketelitian = salah / jumlah interval. Ambang dengan paling banyak 2 desimal. */
  ketelitian: AmbangAspek;
  /** Kestabilan = KV benar per interval (SD sampel / rata-rata x 100), tanpa pembulatan (K-19). Ambang bilangan bulat. */
  kestabilan: AmbangAspek;
  /** Tidak lolos cek kewajaran bila Kualitas <= nilai ini (persen, bilangan bulat). */
  kewajaran_kualitas_maks_persen: number;
}

export interface KonfigurasiSkoring {
  versi: string;
  durasi_detik: Record<TesBerdurasi, number>;
  TIU5: { masukan: 'total_benar'; kategori_dan_skor: KategoriSkor[] };
  TIU6: { masukan: 'total_benar'; kategori_dan_skor: KategoriSkor[] };
  KORAN: {
    masukan: 'total_benar';
    pembagi: number;
    /** Panjang interval tracking Koran (detik). Jumlah interval = durasi / interval. */
    interval_detik: number;
    arah_pembulatan: 'setengah_ke_atas';
    ambang_total_benar?: number[];
    kategori_dan_skor: KategoriSkor[];
    aspek: AspekKraepelin;
  };
  retensi: { jawaban_bulan: number; ujian_bulan: number };
}

const bulatPositif = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0;

function validasiKategori(tes: string, daftar: unknown, galat: string[]): void {
  if (!Array.isArray(daftar) || daftar.length === 0) {
    galat.push(`${tes}: kategori_dan_skor wajib berisi minimal satu kategori`);
    return;
  }
  daftar.forEach((k: Partial<KategoriSkor>, i) => {
    const label = `${tes} kategori ke-${i + 1}`;
    const terakhir = i === daftar.length - 1;
    if (!Number.isInteger(k.min) || (k.min as number) < 0) galat.push(`${label}: min harus bilangan bulat >= 0`);
    if (i === 0 && k.min !== 0) galat.push(`${label}: kategori pertama harus mulai dari 0`);
    if (terakhir) {
      if (k.maks_eksklusif !== null) galat.push(`${label}: kategori terakhir harus maks_eksklusif null`);
    } else {
      if (!Number.isInteger(k.maks_eksklusif)) {
        galat.push(`${label}: maks_eksklusif harus bilangan bulat (null hanya untuk kategori terakhir)`);
      } else if ((k.maks_eksklusif as number) <= (k.min as number)) {
        galat.push(`${label}: maks_eksklusif harus lebih besar dari min`);
      }
      const berikut = daftar[i + 1] as Partial<KategoriSkor>;
      if (k.maks_eksklusif !== berikut.min) {
        galat.push(`${label}: maks_eksklusif harus sama dengan min kategori berikutnya (ada celah atau tumpang tindih)`);
      }
    }
    if (typeof k.kategori !== 'string' || k.kategori.trim() === '') galat.push(`${label}: nama kategori wajib diisi`);
    if (!Number.isInteger(k.skor_akhir)) galat.push(`${label}: skor_akhir harus bilangan bulat`);
    if (i > 0 && (k.skor_akhir as number) <= (daftar[i - 1] as KategoriSkor).skor_akhir) {
      galat.push(`${label}: skor_akhir harus naik`);
    }
  });
}

/** Ambang dengan paling banyak 2 desimal (dipakai sebagai bilangan bulat x 100 saat membandingkan). */
const duaDesimal = (x: unknown): x is number => typeof x === 'number' && x >= 0 && Math.abs(x * 100 - Math.round(x * 100)) < 1e-9;

function validasiAmbang(nama: string, a: Partial<AmbangAspek> | undefined, arahHarus: 'naik' | 'turun', bulat: boolean, galat: string[]): void {
  const label = `KORAN.aspek.${nama}`;
  if (a?.arah !== arahHarus) galat.push(`${label}: arah harus "${arahHarus}"`);
  if (!Array.isArray(a?.ambang) || a.ambang.length !== 4) {
    galat.push(`${label}: ambang harus berisi 4 angka (batas skor 2, 3, 4, 5)`);
    return;
  }
  if (!a.ambang.every((x) => (bulat ? Number.isInteger(x) && x >= 0 : duaDesimal(x)))) {
    galat.push(`${label}: ambang harus ${bulat ? 'bilangan bulat >= 0' : 'angka >= 0 dengan paling banyak 2 desimal'}`);
    return;
  }
  // naik: ambang menaik (87, 90, ...); turun: ambang menurun (20, 16, ...).
  const urut = a.ambang.every((x, i) => i === 0 || (arahHarus === 'naik' ? x > a.ambang![i - 1] : x < a.ambang![i - 1]));
  if (!urut) galat.push(`${label}: ambang harus ${arahHarus === 'naik' ? 'menaik' : 'menurun'} tanpa nilai sama`);
}

function validasiAspek(aspek: Partial<AspekKraepelin> | undefined, galat: string[]): void {
  if (!aspek || typeof aspek !== 'object') {
    galat.push('KORAN.aspek wajib diisi (empat aspek Kraepelin)');
    return;
  }
  if (!Array.isArray(aspek.kategori) || aspek.kategori.length !== 5 || !aspek.kategori.every((k) => typeof k === 'string' && k.trim() !== '')) {
    galat.push('KORAN.aspek.kategori harus berisi 5 nama kategori (skor 1 sampai 5)');
  }
  validasiAmbang('kualitas', aspek.kualitas, 'naik', true, galat);
  validasiAmbang('ketelitian', aspek.ketelitian, 'turun', false, galat);
  validasiAmbang('kestabilan', aspek.kestabilan, 'turun', true, galat);
  const w = aspek.kewajaran_kualitas_maks_persen;
  if (!Number.isInteger(w) || (w as number) < 0 || (w as number) > 100) {
    galat.push('KORAN.aspek.kewajaran_kualitas_maks_persen harus bilangan bulat 0 sampai 100');
  }
}

/** Mengembalikan daftar galat. Kosong berarti valid. */
export function validasiSkoring(data: unknown): string[] {
  const galat: string[] = [];
  const d = data as Partial<KonfigurasiSkoring> & Record<string, unknown>;
  if (typeof d?.versi !== 'string' || d.versi === '') galat.push('versi wajib diisi');

  for (const tes of TES_BERDURASI) {
    if (!bulatPositif(d?.durasi_detik?.[tes])) galat.push(`durasi_detik.${tes} harus bilangan bulat positif`);
  }
  for (const tes of DAFTAR_TES) {
    const bagian = d?.[tes] as { masukan?: unknown; kategori_dan_skor?: unknown } | undefined;
    if (bagian?.masukan !== 'total_benar') galat.push(`${tes}: masukan harus "total_benar"`);
    validasiKategori(tes, bagian?.kategori_dan_skor, galat);
  }

  const koran = d?.KORAN;
  if (koran) {
    if (!bulatPositif(koran.pembagi)) galat.push('KORAN: pembagi harus bilangan bulat positif');
    if (koran.arah_pembulatan !== 'setengah_ke_atas') galat.push('KORAN: arah_pembulatan harus "setengah_ke_atas"');
    if (!bulatPositif(koran.interval_detik)) {
      galat.push('KORAN: interval_detik harus bilangan bulat positif');
    } else if (bulatPositif(d?.durasi_detik?.KORAN) && d.durasi_detik!.KORAN % koran.interval_detik !== 0) {
      galat.push('KORAN: durasi_detik.KORAN harus habis dibagi interval_detik');
    }
    // Ambang total benar opsional, tapi bila ada harus cocok dengan pembagi dan batas kategori.
    // N >= m  <=>  total >= ceil(p*m - p/2), karena N dibulatkan setengah ke atas.
    if (koran.ambang_total_benar !== undefined && bulatPositif(koran.pembagi) && Array.isArray(koran.kategori_dan_skor)) {
      const p = koran.pembagi;
      const harapan = koran.kategori_dan_skor.slice(1).map((k) => Math.ceil((2 * p * k.min - p) / 2));
      if (JSON.stringify(koran.ambang_total_benar) !== JSON.stringify(harapan)) {
        galat.push(`KORAN: ambang_total_benar tidak cocok dengan pembagi dan kategori (harusnya ${harapan.join(', ')})`);
      }
    }
    validasiAspek(koran.aspek, galat);
  }

  const r = d?.retensi;
  if (!bulatPositif(r?.jawaban_bulan) || !bulatPositif(r?.ujian_bulan)) {
    galat.push('retensi: jawaban_bulan dan ujian_bulan harus bilangan bulat positif');
  } else if (r.jawaban_bulan > r.ujian_bulan) {
    galat.push('retensi: jawaban_bulan tidak boleh lebih lama dari ujian_bulan');
  }
  return galat;
}

let tersimpan: KonfigurasiSkoring | null = null;

/** Memuat dan memvalidasi config/skoring.json. Melempar galat bila tidak valid. */
export function muatSkoring(): KonfigurasiSkoring {
  if (tersimpan) return tersimpan;
  const data: unknown = JSON.parse(readFileSync(join(FOLDER_CONFIG, 'skoring.json'), 'utf8'));
  const galat = validasiSkoring(data);
  if (galat.length > 0) throw new Error(`skoring.json tidak valid:\n- ${galat.join('\n- ')}`);
  tersimpan = data as KonfigurasiSkoring;
  return tersimpan;
}
