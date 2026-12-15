import cors from 'cors';
import { createHash } from 'node:crypto';
import express, { type Express, type Request, type RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { KonfigurasiAplikasi } from '../config/env.js';

const LIMA_BELAS_MENIT = 15 * 60 * 1000;

/** Helmet, CORS terbatas, batas laju umum, dan parser JSON berukuran kecil. */
export function pasangKeamanan(app: Express, konfig: KonfigurasiAplikasi): void {
  app.set('trust proxy', konfig.trustProxy);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      // Hanya origin terdaftar. Origin lain tidak mendapat header CORS.
      origin: konfig.corsOrigin,
      credentials: true,
    }),
  );
  app.use(
    '/api',
    rateLimit({
      windowMs: LIMA_BELAS_MENIT,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      // Peserta di kantor bisa berbagi satu IP, jadi rute pengerjaan dibatasi per peserta (di bawah).
      // /peserta/masuk tetap dibatasi per IP di sini dan punya batas percobaan gagal sendiri.
      skip: (req) => req.path.startsWith('/peserta/') && req.path !== '/peserta/masuk',
      message: { pesan: 'Terlalu banyak permintaan. Coba lagi nanti.' },
    }),
  );
  app.use('/api/peserta', batasSesiKarangan());
  app.use(
    '/api/peserta',
    rateLimit({
      windowMs: LIMA_BELAS_MENIT,
      limit: 600,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      keyGenerator: kunciPeserta,
      // Jalur sebelum peserta punya cookie (masuk, token, masuk-kelompok) punya batas sendiri; bila dihitung di sini,
      // satu ruang tes dengan satu IP bisa terkunci karena semua permintaan tanpa cookie dihitung per IP.
      // Landing level (/level/:slug) hanya membaca tes.json tanpa database, jadi juga tidak dihitung.
      skip: (req) => tanpaSesi(req.path),
      message: { pesan: 'Terlalu banyak permintaan. Coba lagi nanti.' },
    }),
  );
  // Respons API tidak boleh disimpan di cache browser atau proxy (ada token dan data peserta).
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  // Daftar peserta saat membuat sesi bisa lebih besar dari batas umum. Harus dipasang sebelum
  // parser umum; body yang sudah diurai tidak diurai lagi.
  app.use('/api/admin/sesi', express.json({ limit: '200kb' }));
  app.use(express.json({ limit: '10kb' }));
}

/** Jalur peserta tanpa sesi; punya batas percobaan sendiri (atau hanya membaca tes.json). */
const tanpaSesi = (jalur: string): boolean =>
  jalur === '/masuk' || jalur === '/token' || jalur === '/masuk-kelompok' || jalur.startsWith('/level/');

/** Permintaan dengan cookie sesi yang ditolak, per IP per 15 menit. */
export const SESI_DITOLAK_MAKS = 600;
/** Jauh di atas jumlah peserta bersamaan; hanya supaya memori tidak tumbuh terus. */
const SESI_DIKENAL_MAKS = 5000;

/**
 * Batas per peserta di bawah memakai cookie sebagai kunci, jadi cookie karangan yang terus diganti tidak pernah terkena
 * batas itu. Di sini permintaan bercookie yang ditolak (401) dihitung per IP. Sesi yang sudah terbukti sah selalu
 * dilewatkan: satu ruang tes biasanya satu IP, jadi satu orang iseng tidak boleh mengunci peserta lain.
 */
function batasSesiKarangan(): RequestHandler[] {
  // Hash cookie yang sah saja, jadi tidak bisa diisi dari luar. Kosong lagi saat server dimulai ulang.
  const dikenal = new Set<string>();
  const ingat = (kunci: string): void => {
    if (dikenal.size >= SESI_DIKENAL_MAKS) dikenal.delete(dikenal.values().next().value!);
    dikenal.add(kunci);
  };
  const catat: RequestHandler = (req, res, next) => {
    const kunci = kunciCookie(req.headers.cookie);
    const masuk = tanpaSesi(req.path);
    res.on('finish', () => {
      if (masuk) {
        // Baru masuk: cookie yang diterbitkan server langsung dikenal.
        const baru = res.statusCode === 200 ? kunciCookie([res.getHeader('set-cookie')].flat().join('; ')) : null;
        if (baru) ingat(baru);
      } else if (kunci) {
        if (res.statusCode === 401) dikenal.delete(kunci);
        else if (res.statusCode < 400 && !dikenal.has(kunci)) ingat(kunci);
      }
    });
    next();
  };
  const batas = rateLimit({
    windowMs: LIMA_BELAS_MENIT,
    limit: SESI_DITOLAK_MAKS,
    standardHeaders: false,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    skip: (req) => {
      const kunci = kunciCookie(req.headers.cookie);
      return tanpaSesi(req.path) || kunci === null || dikenal.has(kunci);
    },
    message: { pesan: 'Terlalu banyak permintaan. Coba lagi nanti.' },
  });
  return [catat, batas];
}

/** Hash cookie sesi peserta (cookie mentah tidak disimpan di memori). Null bila tidak ada atau bentuknya salah. */
function kunciCookie(cookie: string | undefined): string | null {
  const cocok = /(?:^|;\s*)psikotes_peserta=([A-Za-z0-9_-]{43})/.exec(cookie ?? '');
  return cocok ? createHash('sha256').update(cocok[1]).digest('hex') : null;
}

/**
 * Kunci batas laju peserta: hash cookie sesi peserta, atau IP bila tidak ada cookie.
 */
function kunciPeserta(req: Request): string {
  const kunci = kunciCookie(req.headers.cookie);
  if (kunci) return `p:${kunci}`;
  return `ip:${ipKeyGenerator(req.ip ?? '')}`;
}

/** Batas laju khusus login per IP, di samping penguncian akun di database. */
export const batasLogin = rateLimit({
  windowMs: LIMA_BELAS_MENIT,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { pesan: 'Terlalu banyak percobaan login. Coba lagi nanti.' },
});
