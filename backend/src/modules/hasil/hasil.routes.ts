// Rute hasil untuk admin HC: ringkasan hari ini, tabel hasil, dan jawaban per nomor (tanpa kunci).
// Semua wajib sesi admin. Peserta tidak punya rute hasil.
import { Router, type Request } from 'express';
import { adaSkoring, muatSkoring } from '../../config/skoring.js';
import { muatTes } from '../../config/tes.js';
import { adminAktif, wajibAdmin } from '../admin/wajib-admin.js';
import { kunciUntuk, tandaiJawaban } from '../skoring/koreksi.js';
import { muatBank } from '../tes/bank.js';
import * as repo from './hasil.repo.js';
import { ketentuanTes } from './hasil.service.js';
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
    // PAPI: belum ada penanda benar/salah (B-08); 409 dengan kode supaya layar HC menjelaskan, bukan gangguan.
    if (!adaSkoring(bahan.jenis_tes)) {
      res.status(409).json({ pesan: 'Detail jawaban tes ini belum tersedia', kode: 'SKORING_BELUM_TERSEDIA' });
      return;
    }
    const bank = await muatBank(bahan.bank_versi);
    const kunci = kunciUntuk(bahan.jenis_tes, bank, muatTes());
    res.json({ jenis_tes: bahan.jenis_tes, jawaban: tandaiJawaban(bahan.jawaban, kunci) });
  });

  return rute;
}
