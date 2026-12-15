// Data DUMMY.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bacaId } from '../src/lib/id.js';
import { CATATAN_MAKS, validasiCatatan, validasiFilterHasil } from '../src/modules/hasil/hasil.validasi.js';

test('catatan HC: dirapikan, kosong menjadi null, id ganda digabung', () => {
  assert.deepEqual(validasiCatatan({ ujian_id: [3, 5, 3], catatan: '  Baris 1\nBaris 2  ' }), {
    ujianId: [3, 5],
    catatan: 'Baris 1\nBaris 2',
  });
  assert.deepEqual(validasiCatatan({ ujian_id: [7], catatan: '   ' }), { ujianId: [7], catatan: null });
  assert.ok(validasiCatatan({ ujian_id: [7], catatan: 'x'.repeat(CATATAN_MAKS) }));
});

test('catatan HC: bentuk salah ditolak', () => {
  for (const salah of [
    null,
    {},
    { ujian_id: [], catatan: 'a' },
    { ujian_id: [1, 2, 3, 4], catatan: 'a' },
    { ujian_id: [0], catatan: 'a' },
    { ujian_id: ['1'], catatan: 'a' },
    { ujian_id: [1.5], catatan: 'a' },
    { ujian_id: [1] },
    { ujian_id: [1], catatan: 5 },
    { ujian_id: [1], catatan: 'x'.repeat(CATATAN_MAKS + 1) },
  ]) {
    assert.equal(validasiCatatan(salah), null, JSON.stringify(salah)?.slice(0, 60));
  }
});
import { tandaiJawaban } from '../src/modules/skoring/koreksi.js';
import { muatSkoring } from '../src/config/skoring.js';
import { muatTes } from '../src/config/tes.js';
import { ketentuanTes, namaDimensiPapi } from '../src/modules/hasil/hasil.service.js';

test('ketentuan tes untuk kolom Keterangan Review (B-12): dari skoring.json dan tes.json', () => {
  assert.deepEqual(ketentuanTes(muatSkoring(), muatTes()), {
    KORAN: { durasi_detik: 572, interval_detik: 26, jumlah_interval: 22, kewajaran_kualitas_maks_persen: 30 },
    TIU5: { durasi_detik: 600, jumlah_soal: 30 },
    TIU6: { durasi_detik: 600, jumlah_soal: 8, butir_per_soal: 5 },
    PAPI: {
      anjuran_detik: 900,
      jumlah_nomor: 90,
      skor_maks: 9,
      batas_pengaman_detik: 1800,
      kategori: [
        { kategori: 'Rendah', min: 0, maks: 3 },
        { kategori: 'Sedang', min: 4, maks: 5 },
        { kategori: 'Tinggi', min: 6, maks: 9 },
      ],
    },
    SJT: {
      durasi_detik: { FOREMAN: 600, SUPERVISOR: 900, KOORDINATOR: 1200, MANAGER: 1500, SENIOR_MANAGER: 1800 },
      jumlah_soal: { FOREMAN: 5, SUPERVISOR: 8, KOORDINATOR: 11, MANAGER: 13, SENIOR_MANAGER: 18 },
      kompetensi: [
        { kode: 'DM', nama: 'Decision Making & Problem Solving' },
        { kode: 'LC', nama: 'Leadership & Communication' },
        { kode: 'PO', nama: 'Planning, Organizing & Productivity' },
        { kode: 'CM', nama: 'Conflict Management' },
        { kode: 'QC', nama: 'Quality Control & Continuous Improvement' },
      ],
      tinggi_min_persen: 60,
      keputusan: [
        { min_persen: 80, keputusan: 'Layak Dipertimbangkan' },
        { min_persen: 60, keputusan: 'Layak Dipertimbangkan dengan Catatan' },
        { min_persen: 0, keputusan: 'Tidak Direkomendasikan' },
      ],
    },
  });
});

test('filter hasil: kosong berarti tidak disaring', () => {
  assert.deepEqual(validasiFilterHasil({}), { jenis: null, sesiId: null, tanggal: null });
  assert.deepEqual(validasiFilterHasil({ jenis: 'KORAN', sesi: '12', tanggal: '2026-11-04' }), {
    jenis: 'KORAN',
    sesiId: 12,
    tanggal: '2026-11-04',
  });
});

test('filter hasil: bentuk salah ditolak', () => {
  assert.equal(validasiFilterHasil({ jenis: 'SJT' })?.jenis, 'SJT');
  for (const q of [{ jenis: 'TIU7' }, { sesi: '0' }, { sesi: 'abc' }, { tanggal: '04-11-2026' }, { tanggal: '2026-13-45' }, { tanggal: '2026-02-30' }, { sesi: "1; DROP" }, { sesi: '2147483648' }]) {
    assert.equal(validasiFilterHasil(q), null, JSON.stringify(q));
  }
});

test('lihat jawaban: benar/salah/kosong per nomor, tanpa kunci', () => {
  const kunci = ['3', '1', '5', '2'];
  const hasil = tandaiJawaban(
    [
      { nomor: 1, jawaban: '3', waktu_ms: null },
      { nomor: 2, jawaban: '4', waktu_ms: null },
      { nomor: 3, jawaban: null, waktu_ms: null },
    ],
    kunci,
  );
  assert.deepEqual(hasil, [
    { nomor: 1, jawaban: '3', benar: true, waktu_ms: null },
    { nomor: 2, jawaban: '4', benar: false, waktu_ms: null },
    { nomor: 3, jawaban: null, benar: null, waktu_ms: null },
    { nomor: 4, jawaban: null, benar: null, waktu_ms: null },
  ]);
  // Kunci tidak ikut di respons: tidak ada nilai kunci yang tidak dijawab peserta.
  assert.ok(!JSON.stringify(hasil).includes('"5"'));
  assert.ok(!('kunci' in hasil[0]));
});

test('nama dimensi Papikostik untuk layar HC: hanya kode dan nama, tanpa interpretasi atau definisi (B-08)', () => {
  // Norma DUMMY (kode dan teks rekaan).
  const teks = { interpretasi: 'interpretasi rekaan', kesimpulan: 'kesimpulan rekaan' };
  const norma = {
    versi: 'uji',
    dimensi: [
      { kode: 'Q', nama: 'Dimensi Q', Tinggi: teks, Sedang: teks, Rendah: teks },
      { kode: 'R', nama: 'Dimensi R', Tinggi: teks, Sedang: teks, Rendah: teks },
    ],
    definisi_penentu: { FOREMAN: { Q: { nama: 'Dimensi Q', definisi: 'definisi rekaan' } } },
  };
  const nama = namaDimensiPapi(norma);
  assert.deepEqual(nama, [
    { kode: 'Q', nama: 'Dimensi Q' },
    { kode: 'R', nama: 'Dimensi R' },
  ]);
  assert.ok(!JSON.stringify(nama).includes('rekaan'));
  assert.equal(namaDimensiPapi(null), null);
});

test('nomor di alamat: hanya yang muat di kolom INT', () => {
  assert.equal(bacaId('1'), 1);
  assert.equal(bacaId('2147483647'), 2147483647);
  for (const salah of ['2147483648', '9999999999', '0', '-1', '01', '1.5', '1e3', '', ' 1', undefined]) assert.equal(bacaId(salah), null, String(salah));
});
