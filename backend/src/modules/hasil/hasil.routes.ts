// Rute hasil untuk admin HC: ringkasan hari ini, tabel hasil, dan jawaban per nomor (tanpa kunci).
// Semua wajib sesi admin. Peserta tidak punya rute hasil.
import { Router, type Request } from 'express';
import { adaSkoring, muatSkoring } from '../../config/skoring.js';
import { muatTes } from '../../config/tes.js';
import { adminAktif, wajibAdmin } from '../admin/wajib-admin.js';
import { kunciUntuk, tandaiJawaban } from '../skoring/koreksi.js';
import { jawabanPapiHc } from '../skoring/papikostik.js';
import { jawabanSjtHc } from '../skoring/sjt.js';
import { soalSjtLevel } from '../tes/sjt.js';
import { muatBank, POLA_VERSI_BANK } from '../tes/bank.js';
import * as repo from './hasil.repo.js';
import { ketentuanTes, namaDimensiBankAktif } from './hasil.service.js';
import { CATATAN_MAKS, validasiCatatan, validasiFilterHasil } from './hasil.validasi.js';

function idDari(req: Request): number | null {
  const id = String(req.params.id ?? '');
  return /^[1-9]\d{0,9}$/.test(id) ? Number(id) : null;
}

export function ruteHasilAdmin(): Router {
  const rute = Router();

  rute.get('/ringkasan', wajibAdmin, async (_req, res) => {
    res.json(await repo.ringkasanHariIni());
  });

  rute.get('/hasil', wajibAdmin, async (req, res) => {
    const f = validasiFilterHasil(req.query as Record<string, unknown>);
    if (!f) {
      res.status(400).json({ pesan: 'Filter tidak valid' });
      return;
    }
    const hasil = await repo.daftarHasil(f);
    // Panjang interval dari skoring.json untuk label grafik dan tabel Koran; ketentuan untuk kolom Keterangan Review (B-12).
    const skoring = muatSkoring();
    res.json({
      hasil,
      interval_detik: skoring.KORAN.interval_detik,
      ketentuan: ketentuanTes(skoring, muatTes()),
      // Nama dimensi Papikostik (hanya nama, tanpa interpretasi); null bila norma belum ada, layar lalu memakai kode.
      dimensi_papi: await namaDimensiBankAktif(),
      terpotong: hasil.length === repo.BATAS_HASIL,
    });
  });

  // Catatan / komentar HC pada Laporan Peserta (revisi HC 19 November 2026): disimpan ke semua tes peserta di laporan itu.
  rute.post('/hasil/catatan', wajibAdmin, async (req, res) => {
    const m = validasiCatatan(req.body);
    if (!m) {
      res.status(400).json({ pesan: `Catatan tidak valid (maksimal ${CATATAN_MAKS} karakter)` });
      return;
    }
    const hasil = await repo.simpanCatatan(m.ujianId, m.catatan, adminAktif(res).username);
    if (!hasil) {
      res.status(409).json({ pesan: 'Data peserta berubah atau belum selesai. Muat ulang halaman lalu coba lagi.' });
      return;
    }
    res.json({ catatan_hc: m.catatan, ...hasil });
  });

  // Jawaban per nomor dengan tanda benar/salah. Kunci tidak dikirim (CLAUDE.md aturan keras 3).
  rute.get('/ujian/:id/jawaban', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    const bahan = id === null ? null : await repo.bahanHitung(id);
    if (!bahan) {
      res.status(404).json({ pesan: 'Ujian tidak ditemukan atau belum selesai' });
      return;
    }
    const bank = await muatBank(bahan.bank_versi);
    // Papikostik (B-08): kode dimensi yang dipilih per nomor, tanpa benar/salah dan tanpa teks pernyataan.
    if (bahan.jenis_tes === 'PAPI') {
      if (!bank.papi) {
        res.status(503).json({ pesan: 'Bank Papikostik belum tersedia di server', kode: 'BANK_TIDAK_TERSEDIA' });
        return;
      }
      res.json({ jenis_tes: 'PAPI', jawaban: jawabanPapiHc(bahan.jawaban, bank.papi) });
      return;
    }
    // SJT (B-10, D-33 no. 2): kode kompetensi, huruf terpilih, dan skor soal itu; tanpa teks soal dan bobot pilihan lain.
    if (bahan.jenis_tes === 'SJT') {
      const soal = soalSjtLevel(bank.sjt, bahan.level);
      if (!soal) {
        res.status(503).json({ pesan: 'Bank SJT level ini belum tersedia di server', kode: 'BANK_TIDAK_TERSEDIA' });
        return;
      }
      res.json({ jenis_tes: 'SJT', jawaban: jawabanSjtHc(bahan.jawaban, soal) });
      return;
    }
    // Tes lain tanpa skoring: 409 dengan kode supaya layar HC menjelaskan, bukan gangguan.
    if (!adaSkoring(bahan.jenis_tes)) {
      res.status(409).json({ pesan: 'Detail jawaban tes ini belum tersedia', kode: 'SKORING_BELUM_TERSEDIA' });
      return;
    }
    const kunci = kunciUntuk(bahan.jenis_tes, bank, muatTes());
    res.json({ jenis_tes: bahan.jenis_tes, jawaban: tandaiJawaban(bahan.jawaban, kunci) });
  });

  // Norma Papikostik (B-08, D-24, D-28): nama, urutan, interpretasi, definisi dimensi penentu. RAHASIA: hanya admin,
  // hanya diambil saat cetak PDF / ekspor Excel. Cache-Control no-store sudah dipasang untuk semua /api (middleware keamanan).
  rute.get('/papikostik/norma', wajibAdmin, async (req, res) => {
    const versi = req.query.versi === undefined ? muatTes().bank_aktif : String(req.query.versi);
    if (!POLA_VERSI_BANK.test(versi)) {
      res.status(400).json({ pesan: 'Versi bank tidak valid' });
      return;
    }
    let bank;
    try {
      bank = await muatBank(versi);
    } catch {
      // Rinciannya sudah di log saat bank dimuat; jangan teruskan ke browser.
      res.status(503).json({ pesan: 'Norma Papikostik belum tersedia di server', kode: 'NORMA_TIDAK_TERSEDIA' });
      return;
    }
    if (!bank.norma) {
      res.status(503).json({ pesan: 'Norma Papikostik belum tersedia di server', kode: 'NORMA_TIDAK_TERSEDIA' });
      return;
    }
    res.json({ bank_versi: versi, ...bank.norma });
  });

  // Norma SJT (B-10, D-33): definisi kompetensi Tinggi/Rendah dan deskripsi keputusan. RAHASIA: hanya admin, hanya
  // diambil saat cetak PDF / ekspor Excel; pola sama dengan norma Papikostik.
  rute.get('/sjt/norma', wajibAdmin, async (req, res) => {
    const versi = req.query.versi === undefined ? muatTes().bank_aktif : String(req.query.versi);
    if (!POLA_VERSI_BANK.test(versi)) {
      res.status(400).json({ pesan: 'Versi bank tidak valid' });
      return;
    }
    let bank;
    try {
      bank = await muatBank(versi);
    } catch {
      res.status(503).json({ pesan: 'Norma SJT belum tersedia di server', kode: 'NORMA_TIDAK_TERSEDIA' });
      return;
    }
    if (!bank.norma_sjt) {
      res.status(503).json({ pesan: 'Norma SJT belum tersedia di server', kode: 'NORMA_TIDAK_TERSEDIA' });
      return;
    }
    res.json({ bank_versi: versi, ...bank.norma_sjt });
  });

  return rute;
}
