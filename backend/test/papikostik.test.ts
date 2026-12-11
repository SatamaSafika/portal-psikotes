// Papikostik (B-07). Semua data DUMMY dan dibuat di dalam tes; tidak membaca backend/bank atau materi_rahasia.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adaSkoring } from '../src/config/skoring.js';
import { muatTes, validasiTes, type KonfigurasiTes } from '../src/config/tes.js';
import type { BankTermuat } from '../src/modules/tes/bank.js';
import { latihanPublik } from '../src/modules/tes/latihan.js';
import { INSTRUKSI_PAPI_MAKS, TEKS_PAPI_MAKS, periksaPapi, soalPublikPapi, type BankPapi } from '../src/modules/tes/papikostik.js';
import { tesTersedia } from '../src/modules/token/sesi.service.js';

const ASLI = muatTes();
// Susunan kecil: 6 nomor, 4 dimensi x 3 kemunculan (6 x 2 = 4 x 3).
const K: KonfigurasiTes = { ...ASLI, tes: { ...ASLI.tes, PAPI: { jumlah_nomor: 6, jumlah_dimensi: 4, muncul_per_dimensi: 3, batas_pengaman_detik: 1800 } } };
const PASANGAN = [['W', 'X'], ['Y', 'Z'], ['W', 'Y'], ['X', 'Z'], ['W', 'Z'], ['X', 'Y']];
const PENANDA = 'TEKS-DUMMY-JANGAN-BOCOR';

function bankDummy() {
  return {
    versi: 'v1',
    instruksi: 'Instruksi dummy Papikostik.',
    soal: PASANGAN.map(([a, b], i) => ({
      nomor: i + 1,
      a: { teks: `${PENANDA} ${i + 1}A`, dimensi: a },
      b: { teks: `${PENANDA} ${i + 1}B`, dimensi: b },
    })),
  };
}

/** Pesan galat tidak boleh memuat isi pernyataan atau kode dimensi dummy (V sampai Z). */
function galatAman(galat: string[]): void {
  const semua = galat.join('\n');
  assert.ok(!semua.includes(PENANDA), semua);
  assert.ok(!/\b[V-Z]\b/.test(semua), semua);
}

test('bank dummy yang lengkap lolos dan teks dirapikan', () => {
  const data = bankDummy();
  data.soal[0].a.teks = `  ${data.soal[0].a.teks}  `;
  const h = periksaPapi(data, K);
  assert.deepEqual(h.galat, []);
  assert.equal(h.papi!.soal.length, 6);
  assert.equal(h.papi!.soal[0].a.teks, `${PENANDA} 1A`);
});

test('soalPublikPapi: hanya nomor, a, b; urutan tetap 1 sampai n; tanpa kode dimensi', () => {
  const papi = periksaPapi(bankDummy(), K).papi!;
  const publik = soalPublikPapi(papi);
  assert.deepEqual(publik.map((s) => s.nomor), [1, 2, 3, 4, 5, 6]);
  for (const s of publik) {
    assert.deepEqual(Object.keys(s).sort(), ['a', 'b', 'nomor']);
    assert.equal(typeof s.a, 'string');
    assert.equal(typeof s.b, 'string');
  }
  assert.ok(!JSON.stringify(publik).includes('dimensi'));
});

test('bentuk berkas salah ditolak tanpa membocorkan isi', () => {
  const kasus: [string, (d: ReturnType<typeof bankDummy>) => unknown, RegExp][] = [
    ['bukan objek', () => null, /bukan objek/],
    ['soal bukan daftar', (d) => ({ ...d, soal: 'x' }), /soal harus berupa daftar/],
    ['instruksi kosong', (d) => ({ ...d, instruksi: '  ' }), /instruksi wajib diisi/],
    ['instruksi terlalu panjang', (d) => ({ ...d, instruksi: 'x'.repeat(INSTRUKSI_PAPI_MAKS + 1) }), /instruksi wajib diisi/],
    ['jumlah nomor kurang', (d) => ({ ...d, soal: d.soal.slice(0, 5) }), /jumlah nomor 5, seharusnya 6/],
    ['nomor bolong', (d) => { d.soal[2].nomor = 9; return d; }, /baris ke-3 harus bernomor 3/],
    ['teks kosong', (d) => { d.soal[1].b.teks = ''; return d; }, /nomor 2 pernyataan B kosong/],
    ['teks terlalu panjang', (d) => { d.soal[1].a.teks = 'x'.repeat(TEKS_PAPI_MAKS + 1); return d; }, /nomor 2 pernyataan A kosong atau terlalu panjang/],
    ['dimensi huruf kecil', (d) => { d.soal[0].a.dimensi = 'w'; return d; }, /nomor 1 pernyataan A kode dimensi tidak sah/],
    ['dimensi dua huruf', (d) => { d.soal[0].b.dimensi = 'WX'; return d; }, /nomor 1 pernyataan B kode dimensi tidak sah/],
    ['dua pernyataan berdimensi sama', (d) => { d.soal[0].b.dimensi = 'W'; return d; }, /nomor 1 dua pernyataan berdimensi sama/],
  ];
  for (const [nama, ubah, pola] of kasus) {
    const h = periksaPapi(ubah(bankDummy()), K);
    assert.equal(h.papi, null, nama);
    assert.match(h.galat.join('\n'), pola, nama);
    galatAman(h.galat);
  }
});

test('jumlah dimensi dan kemunculan per dimensi harus sesuai tes.json', () => {
  // Tukar satu dimensi: W muncul 2 kali, V muncul 1 kali, jadi 5 dimensi.
  const d = bankDummy();
  d.soal[4].a.dimensi = 'V';
  const h = periksaPapi(d, K);
  assert.equal(h.papi, null);
  assert.match(h.galat.join('\n'), /ada 5 dimensi, seharusnya 4/);
  assert.match(h.galat.join('\n'), /2 dimensi tidak muncul tepat 3 kali/);
  galatAman(h.galat.map((g) => g.replace('V', '')));
  assert.ok(!h.galat.join('\n').includes(' V'), 'kode dimensi tidak disebut');
});

test('tes.json: PAPI wajib ada dan konsisten (dimensi x kemunculan = 2 x nomor)', () => {
  assert.deepEqual(validasiTes(ASLI), []);
  const { jumlah_nomor, jumlah_dimensi, muncul_per_dimensi } = ASLI.tes.PAPI;
  assert.deepEqual({ jumlah_nomor, jumlah_dimensi, muncul_per_dimensi }, { jumlah_nomor: 90, jumlah_dimensi: 20, muncul_per_dimensi: 9 });
  const tanpa = { ...ASLI, tes: { ...ASLI.tes, PAPI: undefined } };
  assert.match(validasiTes(tanpa).join('\n'), /PAPI\.jumlah_nomor harus bilangan bulat positif/);
  const tidakKonsisten = { ...ASLI, tes: { ...ASLI.tes, PAPI: { jumlah_nomor: 90, jumlah_dimensi: 20, muncul_per_dimensi: 8, batas_pengaman_detik: 1800 } } };
  assert.match(validasiTes(tidakKonsisten).join('\n'), /harus sama dengan 2 x PAPI\.jumlah_nomor/);
});

test('ketersediaan: PAPI hanya tersedia bila bank memuat papikostik yang sah', () => {
  assert.deepEqual(tesTersedia({ papi: null, sjt: null }), ['KORAN', 'TIU5', 'TIU6']);
  const papi = periksaPapi(bankDummy(), K).papi as BankPapi;
  assert.deepEqual(tesTersedia({ papi, sjt: null }), ['KORAN', 'TIU5', 'TIU6', 'PAPI']);
});

test('latihan Papikostik: tanpa contoh soal, instruksi dari bank (null bila bank belum ada)', () => {
  const papi = periksaPapi(bankDummy(), K).papi!;
  assert.deepEqual(latihanPublik({ papi } as BankTermuat, 'PAPI'), { instruksi: 'Instruksi dummy Papikostik.', latihan: [] });
  assert.deepEqual(latihanPublik({ papi: null } as BankTermuat, 'PAPI'), { instruksi: null, latihan: [] });
});

test('skoring PAPI belum ada (B-08): penjadwal melewatinya', () => {
  assert.equal(adaSkoring('PAPI'), false);
  for (const t of ['KORAN', 'TIU5', 'TIU6']) assert.equal(adaSkoring(t), true);
});
