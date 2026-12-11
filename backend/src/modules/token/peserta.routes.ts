// Rute peserta: landing level, masuk dengan email dan token, info ujian, dan mulai ujian.
// Tidak ada respons yang memuat kunci, skor, atau token. Peserta memilih tes dengan slug netral "tes-1..3" (D-12);
// jenis tes ditentukan dari level token (B-04). /saya masih membawa jenis_tes untuk tampilan pengerjaan (K-28, B-07).
import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { KonfigurasiAplikasi } from '../../config/env.js';
import { durasiDetik } from '../../config/durasi.js';
import { buatTokenSesi, hashTokenSesi, tulisCookieSesi } from '../../lib/cookie.js';
import { infoUjian, masuk, mulai } from './peserta.repo.js';
import { muatTes } from '../../config/tes.js';
import { bankMemuat, muatBank } from '../tes/bank.js';
import { batasWaktu, TES_WAKTU_ANJURAN } from '../tes/batas-waktu.js';
import { keadaanUjian } from '../tes/pengerjaan.repo.js';
import { jumlahNomor } from '../tes/pengerjaan.validasi.js';
import { cocokSlug, identitasPeserta, infoNetral, landingLevel, levelDari, type Level } from '../level/level.js';
import { cekTokenIndividu, cekTokenKelompok, klaimKelompok, tesToken } from './kelompok.repo.js';
import { cekPersetujuan, muatPersetujuan } from './persetujuan.js';
import {
  DAFTAR_TES,
  DEPARTEMEN_MAKS,
  DEPARTEMEN_MIN,
  validasiCekToken,
  validasiDepartemen,
  validasiEmailPeserta,
  validasiMasuk,
  validasiMasukKelompok,
} from './sesi.validasi.js';
import type { JenisTes } from './undangan.js';
import { hashTokenPeserta, normalisasiToken, normalisasiTokenApaSaja } from './token.js';
import { COOKIE_PESERTA, COOKIE_PESERTA_MAKS_MS, ujianAktif, wajibPeserta } from './wajib-peserta.js';

// Banyak peserta bisa berbagi satu IP kantor, jadi yang dihitung hanya percobaan gagal.
// Token 100 bit acak, jadi menebak tetap tidak mungkin; batas ini untuk meredam percobaan beruntun.
const batasMasuk = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { pesan: 'Terlalu banyak percobaan. Coba lagi nanti.' },
});

const GAGAL_MASUK = 'Email atau token salah, sudah dipakai, atau di luar jam sesi';

/**
 * Jalur token (langkah 1) dan masuk kelompok: satu ruang tes biasanya satu IP publik, jadi batas per IP jauh
 * lebih longgar (300 gagal per 15 menit, yang berhasil tidak dihitung) supaya salah ketik tidak mengunci peserta lain.
 * Token kelompok 10 karakter dari 32 huruf (sekitar 50 bit) tetap tidak mungkin ditebak dengan batas ini.
 */
const batasToken = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { pesan: 'Terlalu banyak percobaan. Coba lagi nanti.' },
});

/** Pesan seragam: tidak membedakan salah, penuh, kedaluwarsa, dicabut, atau tes lain (teks akhir menunggu HC). */
const GAGAL_TOKEN = 'Token tidak dapat digunakan. Periksa kembali token Anda atau hubungi pengawas atau tim HC.';

const WAJIB_SETUJU = 'Tes tidak dapat dilanjutkan tanpa persetujuan. Hubungi pengawas atau tim HC.';
const EMAIL_TIDAK_SAH = 'Email wajib diisi dengan format yang benar, contoh nama@email.com.';
const PERSETUJUAN_BERUBAH = 'Teks persetujuan telah diperbarui. Muat ulang halaman, baca kembali, lalu setujui.';
const DEPARTEMEN_TIDAK_SAH = `Departemen wajib diisi, ${DEPARTEMEN_MIN} sampai ${DEPARTEMEN_MAKS} karakter.`;

/**
 * Departemen (B-16) dicek sebelum token dipakai, seperti persetujuan: isian salah dibalas pesan sendiri (bukan pesan
 * token), dan token serta kuota tidak tersentuh. Null bila respons galat sudah dikirim.
 */
function departemenDari(req: Request, res: Response): string | null {
  const d = validasiDepartemen((req.body as Record<string, unknown> | null)?.departemen);
  if (d === null) res.status(400).json({ pesan: DEPARTEMEN_TIDAK_SAH, kode: 'DEPARTEMEN_TIDAK_SAH' });
  return d;
}

/**
 * Persetujuan dicek sebelum token dipakai: tanpa persetujuan, token dan kuota tidak tersentuh.
 * Mengembalikan versi yang disetujui, atau null bila respons galat sudah dikirim.
 */
function persetujuanDari(req: Request, res: Response): string | null {
  const versi = muatPersetujuan().versi;
  const cek = cekPersetujuan(req.body, versi);
  if (cek === 'SAH') return versi;
  res.status(cek === 'BEDA_VERSI' ? 409 : 400).json({ pesan: cek === 'BEDA_VERSI' ? PERSETUJUAN_BERUBAH : WAJIB_SETUJU });
  return null;
}

/**
 * Jumlah soal untuk layar instruksi: TIU 5 = 30 soal, TIU 6 = 8 Soal (40 butir), Koran = 988 kotak dalam 13 halaman,
 * SJT menurut level (B-09). Semua dari tes.json, jadi susunan yang berubah cukup diubah di konfigurasi dan bank.
 */
function jumlahSoal(jenis: JenisTes, level: Level): { jumlah_soal: number; jumlah_nomor: number; jumlah_halaman: number | null } {
  const k = muatTes();
  return {
    jumlah_soal: jenis === 'TIU6' ? k.tes.TIU6.jumlah_soal : jumlahNomor(jenis, k, level),
    jumlah_nomor: jumlahNomor(jenis, k, level),
    jumlah_halaman: jenis === 'KORAN' ? k.tes.KORAN.halaman : null,
  };
}

/**
 * Jenis tes dari token dan slug pilihan peserta (token mengunci level). Null untuk semua alasan gagal
 * (token tidak ada, slug menunjuk tes lain, tes belum tersedia), supaya pemanggil membalas pesan seragam.
 */
async function petakanTes(tokenHash: string, mode: 'INDIVIDU' | 'KELOMPOK', slug: string | null) {
  const t = await tesToken(tokenHash, mode);
  const jenis = t ? cocokSlug(muatTes(), slug, t) : null;
  return t && jenis && (DAFTAR_TES as string[]).includes(jenis) ? { jenis: jenis as JenisTes, level: t.level } : null;
}

/** Info ujian beserta durasi dan jumlah soal. sisa_detik tidak melebihi durasi (mulai_pada tersimpan dibulatkan ke detik). */
async function infoDenganDurasi(id: number, jenis: JenisTes, level: Level, durasi: number) {
  const info = await infoUjian(id);
  const sisa = info?.sisa_detik ?? null;
  return {
    // K-28 (B-07): kode jenis tes tidak dikirim ke peserta; browser memilih tampilan dari bentuk netral.
    ...infoNetral(info, jenis),
    // Slug netral menggantikan kolom Level mentah (D-12).
    ...identitasPeserta(muatTes(), jenis, info?.level ?? null),
    sisa_detik: sisa === null ? null : Math.min(sisa, durasi),
    durasi_detik: durasi,
    // B-07 lanjutan (5.4.2): durasi hanya anjuran, tanpa kirim otomatis; browser beralih ke hitung naik dari lewat_detik.
    waktu_anjuran: jenis === TES_WAKTU_ANJURAN,
    ...jumlahSoal(jenis, level),
  };
}

export function rutePeserta(konfig: KonfigurasiAplikasi): Router {
  const rute = Router();

  // Kartu landing satu level dari tes.json (label Tes 1/2/3, slug, ikon). Level belum aktif atau tidak dikenal: aktif false.
  rute.get('/level/:slug', (req, res) => {
    res.json(landingLevel(muatTes(), String(req.params.slug)));
  });

  // Langkah 1: periksa token (individu atau kelompok) tanpa memakainya, lalu beri tahu mode untuk langkah 2.
  rute.post('/token', batasToken, async (req, res) => {
    if (!req.is('application/json')) {
      res.status(415).json({ pesan: 'Gunakan application/json' });
      return;
    }
    const t = validasiCekToken(req.body, normalisasiTokenApaSaja);
    const hash = t ? hashTokenPeserta(t.token) : null;
    const p = t && hash ? await petakanTes(hash, t.jenis, t.tes) : null;
    const sah =
      t && hash && p ? (t.jenis === 'KELOMPOK' ? await cekTokenKelompok(hash, p.jenis) : await cekTokenIndividu(hash, p.jenis)) : false;
    if (!t || !sah) {
      res.status(401).json({ pesan: GAGAL_TOKEN });
      return;
    }
    // Teks persetujuan ikut di sini (bukan rute sendiri) supaya tidak menambah permintaan tanpa cookie per IP.
    res.json({ mode: t.jenis, persetujuan: muatPersetujuan() });
  });

  // Langkah 2 mode kelompok: klaim kuota atomik lalu sesi peserta sendiri.
  rute.post('/masuk-kelompok', batasToken, async (req, res) => {
    if (!req.is('application/json')) {
      res.status(415).json({ pesan: 'Gunakan application/json' });
      return;
    }
    const versi = persetujuanDari(req, res);
    if (versi === null) return;
    // Email salah format dibalas pesan sendiri (bukan pesan token), supaya peserta tahu yang perlu diperbaiki.
    if (!validasiEmailPeserta((req.body as Record<string, unknown> | null)?.email)) {
      res.status(400).json({ pesan: EMAIL_TIDAK_SAH });
      return;
    }
    const departemen = departemenDari(req, res);
    if (departemen === null) return;
    const m = validasiMasukKelompok(req.body, normalisasiTokenApaSaja);
    if (!m) {
      res.status(401).json({ pesan: GAGAL_TOKEN });
      return;
    }
    const hash = hashTokenPeserta(m.token);
    const p = await petakanTes(hash, 'KELOMPOK', m.tes);
    const sesi = buatTokenSesi();
    const ujian = p ? await klaimKelompok(hash, p.jenis, m.nama, m.email, departemen, hashTokenSesi(sesi), versi) : null;
    if (!p || !ujian) {
      res.status(401).json({ pesan: GAGAL_TOKEN });
      return;
    }
    tulisCookieSesi(res, COOKIE_PESERTA, sesi, COOKIE_PESERTA_MAKS_MS, konfig.produksi);
    res.json(identitasPeserta(muatTes(), ujian.jenis_tes, p.level));
  });

  rute.post('/masuk', batasMasuk, async (req, res) => {
    if (!req.is('application/json')) {
      res.status(415).json({ pesan: 'Gunakan application/json' });
      return;
    }
    const versi = persetujuanDari(req, res);
    if (versi === null) return;
    const departemen = departemenDari(req, res);
    if (departemen === null) return;
    const m = validasiMasuk(req.body, normalisasiToken);
    // Pesan sama untuk semua alasan gagal (termasuk token untuk tes lain), supaya tidak membocorkan token mana yang ada.
    if (!m) {
      res.status(401).json({ pesan: GAGAL_MASUK });
      return;
    }
    const hash = hashTokenPeserta(m.token);
    const p = await petakanTes(hash, 'INDIVIDU', m.tes);
    const sesi = buatTokenSesi();
    const ujian = p ? await masuk(m.email, hash, hashTokenSesi(sesi), p.jenis, m.nama, departemen, versi) : null;
    if (!p || !ujian) {
      res.status(401).json({ pesan: GAGAL_MASUK });
      return;
    }
    tulisCookieSesi(res, COOKIE_PESERTA, sesi, COOKIE_PESERTA_MAKS_MS, konfig.produksi);
    res.json(identitasPeserta(muatTes(), ujian.jenis_tes, p.level));
  });

  rute.get('/saya', wajibPeserta, async (_req, res) => {
    const ujian = ujianAktif(res);
    const level = levelDari(ujian.level);
    res.json(await infoDenganDurasi(ujian.id, ujian.jenis_tes, level, durasiDetik(ujian.jenis_tes, level)));
  });

  // Aman diulang: bila sudah mulai, mengembalikan waktu yang sudah tercatat.
  rute.post('/mulai', wajibPeserta, async (_req, res) => {
    const ujian = ujianAktif(res);
    const level = levelDari(ujian.level);
    // Papikostik dan SJT (bank opsional): pastikan bank ujian ini memuat soalnya SEBELUM timer berjalan, supaya waktu
    // peserta tidak terbuang (B-07, B-09). SJT juga harus memuat soal level peserta.
    if (ujian.jenis_tes === 'PAPI' || ujian.jenis_tes === 'SJT') {
      const keadaan = await keadaanUjian(ujian.id, batasWaktu());
      if (keadaan && !bankMemuat(await muatBank(keadaan.bank_versi), ujian.jenis_tes, level)) {
        res.status(503).json({ pesan: 'Soal tes ini belum tersedia. Hubungi panitia.', kode: 'BANK_TIDAK_TERSEDIA' });
        return;
      }
    }
    const durasi = durasiDetik(ujian.jenis_tes, level);
    await mulai(ujian.id, durasi);
    const info = await infoDenganDurasi(ujian.id, ujian.jenis_tes, level, durasi);
    if (!info.mulai_pada) {
      res.status(409).json({ pesan: 'Ujian tidak bisa dimulai: jam sesi sudah lewat' });
      return;
    }
    res.json(info);
  });

  return rute;
}
