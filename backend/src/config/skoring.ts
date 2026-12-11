import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOLDER_CONFIG } from './jalur.js';

import { LEVEL, type Level } from '../modules/level/level.js';

/** Tes yang dinilai benar/salah dengan kategori_dan_skor (kunci jawaban). */
export type TesSkoring = 'TIU5' | 'TIU6' | 'KORAN';
const DAFTAR_TES: TesSkoring[] = ['TIU5', 'TIU6', 'KORAN'];
export const adaSkoring = (jenis: string): jenis is TesSkoring => (DAFTAR_TES as string[]).includes(jenis);
/** Tes yang punya durasi: tes berkategori di atas, ditambah Papikostik (B-07, D-23). */
export type TesBerdurasi = TesSkoring | 'PAPI';
const TES_BERDURASI: TesBerdurasi[] = [...DAFTAR_TES, 'PAPI'];
/**
 * Tes yang diambil penjadwal hitung: tes berkunci di atas, ditambah Papikostik (B-08, skor per dimensi tanpa kunci)
 * dan SJT (B-10, skor per kompetensi dari bobot pilihan).
 */
export type TesDihitung = TesSkoring | 'PAPI' | 'SJT';
export const TES_DIHITUNG: readonly TesDihitung[] = [...DAFTAR_TES, 'PAPI', 'SJT'];
export const adaHitung = (jenis: string): jenis is TesDihitung => (TES_DIHITUNG as readonly string[]).includes(jenis);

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

/** Kategori satu dimensi Papikostik, batas min dan maks inklusif (Tinggi 6-9, Sedang 4-5, Rendah 0-3). */
export interface KategoriPapi {
  kategori: string;
  min: number;
  maks: number;
}

/** Satu dimensi penentu kecocokan jabatan: Sesuai bila skor >= ambang (atau <= untuk arah "<="). */
export interface PenentuPapi {
  dimensi: string;
  arah: '>=' | '<=';
  ambang: number;
}

export interface AturanPapi {
  skor_maks: number;
  kategori: KategoriPapi[];
  /** Penanda ekstrem: skor <= rendah_maks atau >= tinggi_min. */
  ekstrem: { rendah_maks: number; tinggi_min: number };
  /** Dimensi penentu per level (bukan Operator). */
  kecocokan: Partial<Record<Level, PenentuPapi[]>>;
}

/** Level yang memakai SJT: semua kecuali Operator. Durasi SJT berbeda per level (B-09, D-32). */
export const LEVEL_SJT = LEVEL.filter((l) => l !== 'OPERATOR');

/** Satu baris keputusan akhir SJT: berlaku bila nilai akhir >= min_persen. Urut menurun, baris terakhir min 0. */
export interface KeputusanSjt {
  min_persen: number;
  keputusan: string;
}

/** Aturan SJT (B-10, D-33). Bobot pilihan tidak di sini (aturan keras 1), hanya di bank. */
export interface AturanSjt {
  /** Label kompetensi per kode (Norma SJT, K-13). Kode sama dengan tes.json tes.SJT.kompetensi. */
  kompetensi: Record<string, string>;
  kategori_kompetensi: { tinggi_min_persen: number; tinggi: string; rendah: string };
  keputusan: KeputusanSjt[];
}

export interface KonfigurasiSkoring {
  versi: string;
  /** Satu angka per tes, kecuali SJT: satu angka per level (batas keras). */
  durasi_detik: Record<TesBerdurasi, number> & { SJT: Partial<Record<Level, number>> };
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
  PAPI: AturanPapi;
  SJT: AturanSjt;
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

const POLA_DIMENSI = /^[A-Z]$/;

/** Aturan Papikostik (B-08): kategori menutup 0 sampai skor_maks tanpa celah, ekstrem, dan dimensi penentu per level. */
function validasiPapi(p: Partial<AturanPapi> | undefined, galat: string[]): void {
  if (!p || typeof p !== 'object') {
    galat.push('PAPI wajib diisi (aturan skoring Papikostik)');
    return;
  }
  const maks = p.skor_maks;
  if (!bulatPositif(maks)) {
    galat.push('PAPI.skor_maks harus bilangan bulat positif');
    return;
  }
  const bulatDalam = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= maks;

  if (!Array.isArray(p.kategori) || p.kategori.length === 0) {
    galat.push('PAPI.kategori wajib berisi minimal satu kategori');
  } else {
    let harapMin = 0;
    p.kategori.forEach((k: Partial<KategoriPapi>, i) => {
      const label = `PAPI kategori ke-${i + 1}`;
      if (typeof k.kategori !== 'string' || k.kategori.trim() === '') galat.push(`${label}: nama kategori wajib diisi`);
      if (!bulatDalam(k.min) || !bulatDalam(k.maks) || k.maks < k.min) {
        galat.push(`${label}: min dan maks harus bilangan bulat 0 sampai ${maks}, maks >= min`);
        return;
      }
      if (k.min !== harapMin) galat.push(`${label}: harus mulai dari ${harapMin} (ada celah atau tumpang tindih)`);
      harapMin = k.maks + 1;
    });
    if (harapMin !== maks + 1) galat.push(`PAPI.kategori harus menutup 0 sampai ${maks}`);
  }

  const e = p.ekstrem;
  if (!bulatDalam(e?.rendah_maks) || !bulatDalam(e?.tinggi_min) || e.rendah_maks >= e.tinggi_min) {
    galat.push(`PAPI.ekstrem: rendah_maks dan tinggi_min harus bilangan bulat 0 sampai ${maks}, rendah_maks < tinggi_min`);
  }

  const kc = p.kecocokan as Record<string, unknown> | undefined;
  if (!kc || typeof kc !== 'object') {
    galat.push('PAPI.kecocokan wajib diisi');
    return;
  }
  for (const [level, daftar] of Object.entries(kc)) {
    const label = `PAPI.kecocokan.${level}`;
    if (!(LEVEL as readonly string[]).includes(level) || level === 'OPERATOR') {
      galat.push(`${label}: level tidak dikenal atau tidak memakai Papikostik`);
      continue;
    }
    if (!Array.isArray(daftar) || daftar.length === 0) {
      galat.push(`${label}: wajib berisi minimal satu dimensi penentu`);
      continue;
    }
    const dilihat = new Set<string>();
    daftar.forEach((d: Partial<PenentuPapi>, i) => {
      const lb = `${label} ke-${i + 1}`;
      if (typeof d.dimensi !== 'string' || !POLA_DIMENSI.test(d.dimensi)) galat.push(`${lb}: dimensi harus satu huruf besar`);
      else if (dilihat.has(d.dimensi)) galat.push(`${lb}: dimensi ganda`);
      else dilihat.add(d.dimensi);
      if (d.arah !== '>=' && d.arah !== '<=') galat.push(`${lb}: arah harus ">=" atau "<="`);
      if (!bulatDalam(d.ambang)) galat.push(`${lb}: ambang harus bilangan bulat 0 sampai ${maks}`);
    });
  }
}

const persenBulat = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 100;
const teksIsi = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';

/** Aturan SJT (B-10): label kompetensi, ambang kategori, dan keputusan menurun dengan baris terakhir 0. */
function validasiSjt(s: Partial<AturanSjt> | undefined, galat: string[]): void {
  if (!s || typeof s !== 'object') {
    galat.push('SJT wajib diisi (aturan skoring SJT)');
    return;
  }
  const kp = s.kompetensi as Record<string, unknown> | undefined;
  const kode = kp && typeof kp === 'object' ? Object.keys(kp).filter((k) => !k.startsWith('_')) : [];
  if (kode.length === 0) galat.push('SJT.kompetensi wajib berisi label per kode kompetensi');
  for (const k of kode) {
    if (!/^[A-Z]{2,4}$/.test(k)) galat.push(`SJT.kompetensi.${k}: kode harus huruf besar`);
    if (!teksIsi(kp![k])) galat.push(`SJT.kompetensi.${k}: label wajib diisi`);
  }
  const kk = s.kategori_kompetensi;
  if (!persenBulat(kk?.tinggi_min_persen) || !teksIsi(kk?.tinggi) || !teksIsi(kk?.rendah) || kk.tinggi === kk.rendah) {
    galat.push('SJT.kategori_kompetensi: tinggi_min_persen 0 sampai 100, label tinggi dan rendah wajib dan berbeda');
  }
  const kep = s.keputusan;
  if (!Array.isArray(kep) || kep.length === 0) {
    galat.push('SJT.keputusan wajib berisi minimal satu baris');
    return;
  }
  kep.forEach((x: Partial<KeputusanSjt>, i) => {
    const label = `SJT keputusan ke-${i + 1}`;
    if (!persenBulat(x?.min_persen)) galat.push(`${label}: min_persen harus bilangan bulat 0 sampai 100`);
    else if (i > 0 && x.min_persen >= (kep[i - 1] as KeputusanSjt).min_persen) galat.push(`${label}: min_persen harus menurun`);
    if (!teksIsi(x?.keputusan)) galat.push(`${label}: keputusan wajib diisi`);
  });
  if ((kep[kep.length - 1] as Partial<KeputusanSjt>)?.min_persen !== 0) galat.push('SJT.keputusan: baris terakhir harus min_persen 0');
  if (new Set(kep.map((x: Partial<KeputusanSjt>) => x?.keputusan)).size !== kep.length) galat.push('SJT.keputusan: label tidak boleh ganda');
}

/** Mengembalikan daftar galat. Kosong berarti valid. */
export function validasiSkoring(data: unknown): string[] {
  const galat: string[] = [];
  const d = data as Partial<KonfigurasiSkoring> & Record<string, unknown>;
  if (typeof d?.versi !== 'string' || d.versi === '') galat.push('versi wajib diisi');

  for (const tes of TES_BERDURASI) {
    if (!bulatPositif(d?.durasi_detik?.[tes])) galat.push(`durasi_detik.${tes} harus bilangan bulat positif`);
  }
  const sjt = d?.durasi_detik?.SJT as Record<string, unknown> | undefined;
  if (!sjt || typeof sjt !== 'object') {
    galat.push('durasi_detik.SJT wajib berisi durasi per level');
  } else {
    for (const level of LEVEL_SJT) {
      if (!bulatPositif(sjt[level])) galat.push(`durasi_detik.SJT.${level} harus bilangan bulat positif`);
    }
    for (const k of Object.keys(sjt)) {
      if (!(LEVEL_SJT as readonly string[]).includes(k)) galat.push(`durasi_detik.SJT.${k}: level tidak dikenal atau tidak memakai SJT`);
    }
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
  validasiPapi(d?.PAPI, galat);
  validasiSjt(d?.SJT, galat);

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
