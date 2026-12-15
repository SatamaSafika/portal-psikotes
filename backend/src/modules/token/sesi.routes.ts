// Rute admin untuk sesi, token, dan undangan. Semua rute wajib sesi admin.
// Token mentah ada di respons buat sesi, tambah peserta, token baru, kirim ulang, dan detail sesi (audit trail, db/12).
import { Router, type Request, type Response } from 'express';
import type { KonfigurasiAplikasi } from '../../config/env.js';
import { adminAktif, wajibAdmin } from '../admin/wajib-admin.js';
import { undanganTersimpan } from './kirim-ulang.js';
import * as repo from './sesi.repo.js';
import { GalatPermintaan, buatSesi, detailSesi, tambahPeserta, tesTersedia, tokenBaru } from './sesi.service.js';
import { muatBank } from '../tes/bank.js';
import { muatTes } from '../../config/tes.js';
import { pilihanLevelAdmin } from '../level/level.js';
import { validasiPeserta, validasiSesi } from './sesi.validasi.js';
import { templateBawaan, validasiTemplate, type Template } from './undangan.js';

function idDari(req: Request): number | null {
  const id = String(req.params.id ?? '');
  return /^[1-9]\d{0,9}$/.test(id) ? Number(id) : null;
}

/** Template opsional pada permintaan. undefined = tidak dikirim. */
function templateDari(body: Record<string, unknown>): Template | null | { galat: string[] } {
  if (body.template === undefined || body.template === null) return null;
  const t = body.template as Partial<Template>;
  const galat = validasiTemplate(t);
  return galat.length > 0 ? { galat } : { subjek: t.subjek!, isi: t.isi! };
}

function tanganiGalat(res: Response, galat: unknown): void {
  if (galat instanceof GalatPermintaan) {
    res.status(galat.status).json({ pesan: galat.message });
    return;
  }
  throw galat;
}

export function ruteSesiAdmin(konfig: KonfigurasiAplikasi): Router {
  const rute = Router();

  rute.post('/sesi', wajibAdmin, async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const v = validasiSesi(body);
    const template = templateDari(body);
    const galat = [...v.galat, ...(template && 'galat' in template ? template.galat : [])];
    if (!v.sesi || galat.length > 0) {
      res.status(400).json({ pesan: 'Data sesi tidak valid', galat });
      return;
    }
    try {
      const hasil = await buatSesi(v.sesi, template as Template | null, adminAktif(res).id, konfig);
      res.status(201).json(hasil);
    } catch (e) {
      tanganiGalat(res, e);
    }
  });

  // Pilihan Level jabatan dan baris tes di form Buat sesi tes (B-05), dari tes.json.
  // Tes "tersedia" mengikuti bank aktif (PAPI hanya bila papikostik.json sah, B-07; SJT bila sjt.json sah, B-09).
  rute.get('/level', wajibAdmin, async (_req, res) => {
    const konfig = muatTes();
    let tersedia;
    try {
      tersedia = tesTersedia(await muatBank(konfig.bank_aktif));
    } catch (galat) {
      // Bank rusak: jujur ke HC (bukan menampilkan semua tes "belum tersedia"); rincian hanya di log server.
      console.error('Bank aktif tidak dapat dimuat:', galat instanceof Error ? galat.message : 'galat tidak dikenal');
      res.status(503).json({ pesan: 'Bank soal aktif tidak dapat dimuat. Hubungi pengelola sistem.', kode: 'BANK_TIDAK_VALID' });
      return;
    }
    res.json(pilihanLevelAdmin(konfig, tersedia));
  });

  rute.get('/sesi', wajibAdmin, async (_req, res) => {
    res.json({ sesi: await repo.daftarSesi() });
  });

  rute.get('/sesi/:id', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    if (id === null) {
      res.status(404).json({ pesan: 'Sesi tidak ditemukan' });
      return;
    }
    try {
      res.json(await detailSesi(id));
    } catch (e) {
      tanganiGalat(res, e);
    }
  });

  rute.put('/sesi/:id/template', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    const sesi = id === null ? null : await repo.ambilSesi(id);
    if (!sesi) {
      res.status(404).json({ pesan: 'Sesi tidak ditemukan' });
      return;
    }
    // Penanda yang boleh dipakai bergantung pada mode sesi (individu atau serentak).
    const t = (req.body ?? {}) as Partial<Template>;
    const galat = validasiTemplate(t, sesi.mode);
    if (galat.length > 0) {
      res.status(400).json({ pesan: 'Template tidak valid', galat });
      return;
    }
    await repo.simpanTemplate(sesi.id, { subjek: t.subjek!, isi: t.isi! });
    res.status(204).end();
  });

  rute.post('/sesi/:id/peserta', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    const v = validasiPeserta((req.body as Record<string, unknown> | undefined)?.peserta);
    if (v.galat.length > 0) {
      res.status(400).json({ pesan: 'Data peserta tidak valid', galat: v.galat });
      return;
    }
    if (id === null) {
      res.status(404).json({ pesan: 'Sesi tidak ditemukan' });
      return;
    }
    try {
      res.status(201).json({ undangan: await tambahPeserta(id, v.peserta, konfig) });
    } catch (e) {
      tanganiGalat(res, e);
    }
  });

  // Email di body, bukan di URL, supaya tidak tercatat di log akses.
  rute.post('/sesi/:id/token-baru', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    const v = validasiPeserta([{ email: (req.body as Record<string, unknown> | undefined)?.email }]);
    if (v.galat.length > 0) {
      res.status(400).json({ pesan: 'Email tidak valid' });
      return;
    }
    if (id === null) {
      res.status(404).json({ pesan: 'Sesi tidak ditemukan' });
      return;
    }
    try {
      res.json({ undangan: await tokenBaru(id, v.peserta[0].email, konfig) });
    } catch (e) {
      tanganiGalat(res, e);
    }
  });

  // Kirim ulang: email disusun dari token yang sama, tanpa mengubah data. POST karena email peserta ada di body, bukan URL.
  rute.post('/sesi/:id/undangan', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    const v = validasiPeserta([{ email: (req.body as Record<string, unknown> | undefined)?.email }]);
    if (v.galat.length > 0) {
      res.status(400).json({ pesan: 'Email tidak valid' });
      return;
    }
    if (id === null) {
      res.status(404).json({ pesan: 'Sesi tidak ditemukan' });
      return;
    }
    try {
      res.json({ undangan: await undanganTersimpan(id, v.peserta[0].email, konfig) });
    } catch (e) {
      tanganiGalat(res, e);
    }
  });

  // HC menekan tombol kirim undangan (mailto). Email di body, bukan di URL.
  rute.post('/sesi/:id/undangan-dikirim', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    const v = validasiPeserta([{ email: (req.body as Record<string, unknown> | undefined)?.email }]);
    if (v.galat.length > 0) {
      res.status(400).json({ pesan: 'Email tidak valid' });
      return;
    }
    if (id === null || (await repo.tandaiUndanganDikirim(id, v.peserta[0].email)) === 0) {
      res.status(404).json({ pesan: 'Peserta tidak ditemukan di sesi ini' });
      return;
    }
    res.status(204).end();
  });

  // Template bawaan, untuk diedit HC sebelum membuat sesi.
  rute.get('/template-bawaan', wajibAdmin, (req, res) => {
    res.json(templateBawaan(req.query.mode === 'kelompok' ? 'KELOMPOK' : 'INDIVIDU'));
  });

  rute.post('/ujian/:id/cabut', wajibAdmin, async (req, res) => {
    const id = idDari(req);
    if (id === null || !(await repo.cabutUjian(id))) {
      res.status(404).json({ pesan: 'Token tidak ditemukan, sudah selesai, atau sudah dibatalkan' });
      return;
    }
    res.status(204).end();
  });

  return rute;
}
