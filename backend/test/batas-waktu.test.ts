// B-07 lanjutan: aturan batas waktu Papikostik (5.4.2, D-26 s.d. D-29). Tanpa database; data DUMMY.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { muatTes, validasiTes } from '../src/config/tes.js';
import {
  batasPengamanUji,
  batasWaktu,
  kelebihanDetik,
  responsTutup,
  sqlAktivitasTerakhir,
  sqlLewatPengaman,
  sqlMasihBerjalan,
  TES_WAKTU_ANJURAN,
} from '../src/modules/tes/batas-waktu.js';

const ENV_ASLI = { pengaman: process.env.BATAS_PENGAMAN_UJI_DETIK, node: process.env.NODE_ENV };
afterEach(() => {
  for (const [k, v] of [['BATAS_PENGAMAN_UJI_DETIK', ENV_ASLI.pengaman], ['NODE_ENV', ENV_ASLI.node]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

test('tes.json: batas pengaman Papikostik 30 menit (D-27), toleransi kirim tetap 5 detik', () => {
  delete process.env.BATAS_PENGAMAN_UJI_DETIK;
  assert.equal(muatTes().tes.PAPI.batas_pengaman_detik, 1800);
  assert.deepEqual(batasWaktu(), { toleransiDetik: 5, pengamanDetik: 1800 });
});

test('tes.json: batas_pengaman_detik wajib bilangan bulat positif', () => {
  const asli = muatTes();
  for (const salah of [0, -1, 1.5, '1800', undefined]) {
    const k = { ...asli, tes: { ...asli.tes, PAPI: { ...asli.tes.PAPI, batas_pengaman_detik: salah } } };
    assert.ok(validasiTes(k).some((g) => g.includes('PAPI.batas_pengaman_detik')), `nilai ${String(salah)} harus ditolak`);
  }
});

test('batas pengaman uji coba: hanya di luar produksi, harus bilangan bulat positif', () => {
  delete process.env.NODE_ENV;
  process.env.BATAS_PENGAMAN_UJI_DETIK = '60';
  assert.equal(batasPengamanUji(), 60);
  assert.equal(batasWaktu().pengamanDetik, 60);
  process.env.NODE_ENV = 'production';
  assert.equal(batasPengamanUji(), null);
  assert.equal(batasWaktu().pengamanDetik, 1800);
  delete process.env.NODE_ENV;
  process.env.BATAS_PENGAMAN_UJI_DETIK = 'abc';
  assert.throws(() => batasPengamanUji(), /bilangan bulat positif/);
});

test('kelebihan waktu = maks(0, durasi - 900) (5.4.2)', () => {
  assert.equal(kelebihanDetik(600, 900), 0);
  assert.equal(kelebihanDetik(900, 900), 0);
  assert.equal(kelebihanDetik(920, 900), 20);
});

test('hanya Papikostik yang memakai batas anjuran', () => {
  assert.equal(TES_WAKTU_ANJURAN, 'PAPI');
});

test('potongan SQL: Koran/TIU tetap batas keras, Papikostik memakai aktivitas terakhir, semua lewat parameter', () => {
  const s = sqlMasihBerjalan('u');
  assert.match(s, /u\.JenisTes <> @jenisAnjuran AND SYSDATETIME\(\) <= DATEADD\(SECOND, @toleransi, u\.BatasSelesai\)/);
  assert.match(s, /u\.JenisTes = @jenisAnjuran AND SYSDATETIME\(\) < DATEADD\(SECOND, @pengaman, /);
  assert.match(sqlAktivitasTerakhir('u'), /MAX\(j\.DijawabPada\).*u\.MulaiPada\)$/);
  // Lewat pengaman adalah kebalikan tepat dari "masih berjalan" untuk Papikostik (>= lawan <).
  assert.match(sqlLewatPengaman('u'), /SYSDATETIME\(\) >= DATEADD\(SECOND, @pengaman, /);
  assert.doesNotMatch(s + sqlLewatPengaman('u'), /'PAPI'|1800/);
});

test('potongan SQL menolak alias selain satu huruf kecil', () => {
  for (const alias of ['', 'uj', 'U', 'u; DROP', '1']) {
    assert.throws(() => sqlMasihBerjalan(alias), /Alias tabel tidak sah/);
  }
});

test('respons tutup membedakan penyebab dengan kode', () => {
  assert.deepEqual(responsTutup('TES_DIHENTIKAN', 1800), {
    pesan: 'Tes ini dihentikan karena tidak ada jawaban baru selama 30 menit.',
    kode: 'TES_DIHENTIKAN',
  });
  assert.equal(responsTutup('WAKTU_HABIS', 1800).pesan, 'Waktu pengerjaan sudah habis');
  assert.equal(responsTutup('TES_DITUTUP', 1800).kode, 'TES_DITUTUP');
  assert.match(responsTutup('TES_DIHENTIKAN', 60).pesan, /selama 1 menit/);
});
