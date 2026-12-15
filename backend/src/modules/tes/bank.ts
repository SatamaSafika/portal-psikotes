// Pembaca bank soal di server. Bank dimuat saat pertama dipakai, diperiksa, lalu disimpan di memori.
// Kunci hanya untuk modul skoring. Yang dikirim ke peserta lewat soalPublik(), tanpa kunci.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FOLDER_BANK } from '../../config/jalur.js';
import { muatTes } from '../../config/tes.js';
import type { BankSoal, BerkasKoran, SoalPublik, TesGambar } from './bank.types.js';
import { periksaKoran, petakanGambar, ratakanBank, susunTiu } from './bank.validasi.js';
import { muatSkoring } from '../../config/skoring.js';
import { periksaNorma, periksaPapi, type BankPapi, type NormaPapi } from './papikostik.js';
import { periksaNormaSjt, periksaSjt, soalSjtLevel, type BankSjt, type NormaSjt } from './sjt.js';
import type { Level } from '../level/level.js';
import { namaGambarPublik } from './pengerjaan.validasi.js';
import type { JenisTes } from '../token/undangan.js';

export const POLA_VERSI_BANK = /^v[1-9]\d*$/;

export interface BankTermuat {
  versi: string;
  soal: BankSoal;
  koran: BerkasKoran;
  folder: string;
  /** Nama berkas gambar yang dirujuk bank. Hanya nama ini yang boleh dilayani. */
  gambar: ReadonlySet<string>;
  /**
   * Bank Papikostik (B-07), null bila papikostik.json belum dipasang atau tidak valid.
   * Opsional supaya TIU dan Koran (level Operator) tetap berjalan; PAPI dianggap belum tersedia.
   */
  papi: BankPapi | null;
  /**
   * Norma Papikostik (B-08): urutan, nama, interpretasi, definisi dimensi penentu. null bila papikostik-norma.json
   * belum dipasang atau tidak valid; Papikostik tetap bisa dikerjakan, tetapi hasilnya belum dihitung.
   */
  norma: NormaPapi | null;
  /**
   * Bank SJT (B-09), null bila sjt.json belum dipasang atau tidak valid. Opsional seperti Papikostik;
   * level yang tidak ada di berkas berarti SJT belum tersedia untuk level itu.
   */
  sjt: BankSjt | null;
  /** Norma SJT (B-10): definisi kompetensi dan deskripsi keputusan, null bila sjt-norma.json belum dipasang atau tidak valid. */
  norma_sjt: NormaSjt | null;
}

const tersimpan = new Map<string, Promise<BankTermuat>>();

async function bacaJson(jalur: string, nama: string): Promise<unknown> {
  let teks: string;
  try {
    teks = await readFile(jalur, 'utf8');
  } catch {
    throw new Error(`${nama} tidak ditemukan`);
  }
  try {
    return JSON.parse(teks);
  } catch {
    // Pesan bawaan JSON.parse bisa memuat potongan isi berkas, jadi tidak diteruskan.
    throw new Error(`${nama} bukan JSON yang valid`);
  }
}

/**
 * papikostik.json opsional. Tidak ada: null tanpa catatan. Ada tetapi rusak: null, dicatat di log server
 * (hanya jenis galat, tanpa isi berkas), supaya PAPI tidak tersedia alih-alih tampil setengah jadi.
 */
async function bacaPapi(folder: string, label: string): Promise<BankPapi | null> {
  let teks: string;
  try {
    teks = await readFile(join(folder, 'papikostik.json'), 'utf8');
  } catch (galat) {
    if ((galat as NodeJS.ErrnoException).code === 'ENOENT') return null;
    console.error(`${label}/papikostik.json tidak dapat dibaca (${(galat as NodeJS.ErrnoException).code ?? 'galat tidak dikenal'}); Papikostik dianggap belum tersedia`);
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(teks);
  } catch {
    console.error(`${label}/papikostik.json bukan JSON yang valid; Papikostik dianggap belum tersedia`);
    return null;
  }
  const hasil = periksaPapi(data, muatTes());
  // Galat periksaPapi tidak memuat isi pernyataan atau kode dimensi, jadi aman dicatat.
  if (!hasil.papi) console.error(`${label}/papikostik.json tidak valid; Papikostik dianggap belum tersedia:\n- ${hasil.galat.join('\n- ')}`);
  return hasil.papi;
}

/** papikostik-norma.json opsional, sama seperti papikostik.json: tidak ada = null; rusak = null dan dicatat tanpa isi. */
async function bacaNorma(folder: string, label: string, papi: BankPapi | null): Promise<NormaPapi | null> {
  if (!papi) return null;
  let teks: string;
  try {
    teks = await readFile(join(folder, 'papikostik-norma.json'), 'utf8');
  } catch (galat) {
    const kode = (galat as NodeJS.ErrnoException).code;
    if (kode === 'ENOENT') console.error(`${label}/papikostik-norma.json belum dipasang; hasil Papikostik belum dapat dihitung`);
    else console.error(`${label}/papikostik-norma.json tidak dapat dibaca (${kode ?? 'galat tidak dikenal'}); hasil Papikostik belum dapat dihitung`);
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(teks);
  } catch {
    console.error(`${label}/papikostik-norma.json bukan JSON yang valid; hasil Papikostik belum dapat dihitung`);
    return null;
  }
  const hasil = periksaNorma(data, papi, muatSkoring().PAPI.kecocokan);
  if (!hasil.norma) console.error(`${label}/papikostik-norma.json tidak valid; hasil Papikostik belum dapat dihitung:\n- ${hasil.galat.join('\n- ')}`);
  return hasil.norma;
}

/** sjt.json opsional, sama seperti papikostik.json: tidak ada = null tanpa catatan; rusak = null dan dicatat tanpa isi. */
async function bacaSjt(folder: string, label: string): Promise<BankSjt | null> {
  let teks: string;
  try {
    teks = await readFile(join(folder, 'sjt.json'), 'utf8');
  } catch (galat) {
    if ((galat as NodeJS.ErrnoException).code === 'ENOENT') return null;
    console.error(`${label}/sjt.json tidak dapat dibaca (${(galat as NodeJS.ErrnoException).code ?? 'galat tidak dikenal'}); SJT dianggap belum tersedia`);
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(teks);
  } catch {
    console.error(`${label}/sjt.json bukan JSON yang valid; SJT dianggap belum tersedia`);
    return null;
  }
  const hasil = periksaSjt(data, muatTes());
  // Galat periksaSjt hanya menyebut level dan nomor, tanpa teks, bobot, atau kompetensi, jadi aman dicatat.
  if (!hasil.sjt) console.error(`${label}/sjt.json tidak valid; SJT dianggap belum tersedia:\n- ${hasil.galat.join('\n- ')}`);
  return hasil.sjt;
}

/** sjt-norma.json opsional: tidak ada = null (dicatat bila SJT terpasang); rusak = null dan dicatat tanpa isi. */
async function bacaNormaSjt(folder: string, label: string, sjt: BankSjt | null): Promise<NormaSjt | null> {
  if (!sjt) return null;
  let teks: string;
  try {
    teks = await readFile(join(folder, 'sjt-norma.json'), 'utf8');
  } catch (galat) {
    const kode = (galat as NodeJS.ErrnoException).code;
    if (kode === 'ENOENT') console.error(`${label}/sjt-norma.json belum dipasang; laporan SJT belum dapat dicetak`);
    else console.error(`${label}/sjt-norma.json tidak dapat dibaca (${kode ?? 'galat tidak dikenal'}); laporan SJT belum dapat dicetak`);
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(teks);
  } catch {
    console.error(`${label}/sjt-norma.json bukan JSON yang valid; laporan SJT belum dapat dicetak`);
    return null;
  }
  const a = muatSkoring().SJT;
  const hasil = periksaNormaSjt(data, muatTes().tes.SJT.kompetensi, {
    kategori: [a.kategori_kompetensi.tinggi, a.kategori_kompetensi.rendah],
    keputusan: a.keputusan.map((k) => k.keputusan),
  });
  if (!hasil.norma) console.error(`${label}/sjt-norma.json tidak valid; laporan SJT belum dapat dicetak:\n- ${hasil.galat.join('\n- ')}`);
  return hasil.norma;
}

async function bacaBank(versi: string): Promise<BankTermuat> {
  if (!POLA_VERSI_BANK.test(versi)) throw new Error('Versi bank tidak valid');
  const folder = join(FOLDER_BANK, versi);
  const label = `bank/${versi}`;

  const soalMentah = await bacaJson(join(folder, 'soal.json'), `${label}/soal.json`);
  const koranMentah = await bacaJson(join(folder, 'koran.json'), `${label}/koran.json`);
  let berkasGambar: string[];
  try {
    berkasGambar = await readdir(join(folder, 'gambar'));
  } catch {
    throw new Error(`${label}/gambar tidak ditemukan`);
  }

  const konfig = muatTes();
  const rata = ratakanBank(soalMentah);
  const tiu = susunTiu(rata.baris, petakanGambar(berkasGambar).dikenal, rata.instruksi, konfig);
  const koran = periksaKoran(koranMentah, konfig);
  const galat = [...rata.galat, ...tiu.galat, ...koran.galat];

  const s = soalMentah as Partial<BankSoal>;
  if (koran.koran && s.sidik_jari_koran !== koran.koran.sidik_jari_sha256) {
    galat.push('soal.json: sidik_jari_koran tidak cocok dengan koran.json');
  }
  if (galat.length > 0 || !tiu.TIU5 || !tiu.TIU6 || !koran.koran) {
    throw new Error(`Bank ${versi} tidak valid:\n- ${galat.join('\n- ')}`);
  }
  const papi = await bacaPapi(folder, label);
  const sjt = await bacaSjt(folder, label);

  return {
    versi,
    soal: {
      versi: String(s.versi ?? versi),
      dibuat_pada: String(s.dibuat_pada ?? ''),
      sidik_jari_koran: koran.koran.sidik_jari_sha256,
      TIU5: tiu.TIU5,
      TIU6: tiu.TIU6,
    },
    koran: koran.koran,
    folder,
    gambar: new Set(tiu.gambarDipakai),
    papi,
    norma: await bacaNorma(folder, label, papi),
    sjt,
    norma_sjt: await bacaNormaSjt(folder, label, sjt),
  };
}

/** Memuat bank versi tertentu (contoh "v1"). Hasil disimpan di memori. Melempar galat bila tidak valid. */
export function muatBank(versi: string): Promise<BankTermuat> {
  let janji = tersimpan.get(versi);
  if (!janji) {
    janji = bacaBank(versi);
    // Gagal: jangan disimpan, supaya bisa dicoba lagi setelah bank diperbaiki.
    janji.catch(() => tersimpan.delete(versi));
    tersimpan.set(versi, janji);
  }
  return janji;
}

/**
 * true bila bank memuat soal tes itu untuk level tersebut. TIU dan Koran selalu ada (bank tanpa keduanya tidak termuat);
 * Papikostik dan SJT opsional; SJT juga harus memuat level peserta (B-09).
 */
export function bankMemuat(bank: Pick<BankTermuat, 'papi' | 'sjt'>, jenis: JenisTes, level: Level): boolean {
  if (jenis === 'PAPI') return bank.papi !== null;
  if (jenis === 'SJT') return soalSjtLevel(bank.sjt, level) !== null;
  return true;
}

/** Daftar soal untuk peserta, tanpa kunci dan dengan nama gambar netral. */
export function soalPublik(bank: BankTermuat, tes: TesGambar): SoalPublik[] {
  const netral = (gambar: string): string => namaGambarPublik(gambar, tes, muatTes());
  if (tes === 'TIU5') return bank.soal.TIU5.soal.map(({ nomor, gambar }) => ({ nomor, gambar: netral(gambar) }));
  return bank.soal.TIU6.soal.map(({ nomor, gambar, butir }) => ({ nomor, gambar: netral(gambar), jumlah_butir: butir.length }));
}

/** Angka Koran per lajur. Angka memang ditampilkan ke peserta; kuncinya dihitung di server. */
export function angkaKoran(bank: BankTermuat): number[][] {
  return bank.koran.lajur.map((l) => [...l.angka]);
}

/**
 * Jalur berkas gambar di disk, atau null bila nama tidak dirujuk bank.
 * Hanya nama persis dari bank yang diterima, jadi "../" dan sejenisnya selalu ditolak.
 */
export function jalurGambar(bank: BankTermuat, nama: string): string | null {
  return bank.gambar.has(nama) ? join(bank.folder, 'gambar', nama) : null;
}
