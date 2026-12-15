// Batas permintaan dengan cookie peserta karangan (B-17). Server kecil di port acak, tanpa database.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { pasangKeamanan, SESI_DITOLAK_MAKS } from '../src/middleware/keamanan.js';

const KONFIG = {
  produksi: false,
  corsOrigin: ['http://localhost:4201'],
  trustProxy: false,
  loginMaksGagal: 5,
  loginKunciMenit: 15,
  portalUrl: 'http://localhost:4201',
};
const acak = (): string => randomBytes(32).toString('base64url');

test('cookie karangan yang berganti-ganti dibatasi per IP, peserta yang sah tetap dilayani', async () => {
  const sah = new Set<string>([acak()]);
  const [lama] = sah;
  const app = express();
  pasangKeamanan(app, KONFIG);
  app.post('/api/peserta/masuk-kelompok', (_req, res) => {
    const baru = acak();
    sah.add(baru);
    res.cookie('psikotes_peserta', baru, { path: '/api' }).json({});
  });
  app.get('/api/peserta/saya', (req, res) => {
    const c = /psikotes_peserta=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
    res.status(c && sah.has(c) ? 200 : 401).json({});
  });
  const server = app.listen(0);
  try {
    const dasar = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/peserta`;
    const saya = async (cookie?: string): Promise<number> => {
      const r = await fetch(`${dasar}/saya`, { headers: cookie ? { Cookie: `psikotes_peserta=${cookie}` } : {} });
      await r.text();
      return r.status;
    };
    assert.equal(await saya(lama), 200);
    for (let i = 0; i < SESI_DITOLAK_MAKS; i++) assert.equal(await saya(acak()), 401);
    assert.equal(await saya(acak()), 429, 'cookie karangan berikutnya dibatasi');
    assert.equal(await saya(lama), 200, 'peserta yang sedang mengerjakan tidak ikut terkunci');

    const masuk = await fetch(`${dasar}/masuk-kelompok`, { method: 'POST' });
    const baru = /psikotes_peserta=([^;]+)/.exec(masuk.headers.getSetCookie()[0])![1];
    assert.equal(await saya(baru), 200, 'peserta yang baru masuk tidak ikut terkunci');
    assert.equal(await saya(), 401, 'tanpa cookie memakai batas per IP yang sudah ada');

    // Sesi yang sudah berakhir kembali dianggap tidak dikenal.
    sah.delete(lama);
    assert.equal(await saya(lama), 401);
    assert.equal(await saya(lama), 429);
  } finally {
    server.close();
  }
});
