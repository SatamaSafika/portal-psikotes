// Level jabatan dan paket tes (B-03). Tanpa database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { muatTes, validasiTes } from '../src/config/tes.js';
import {
  levelDari,
  levelDariSlug,
  nomorPeserta,
  paketLevel,
  periksaPaket,
  slugTes,
  tesDariSlug,
  urutkanTes,
} from '../src/modules/level/level.js';
import { DAFTAR_TES, validasiSesi, validasiSesiKelompok } from '../src/modules/token/sesi.validasi.js';

const K = muatTes();

test('tes.json: bagian level valid dan paket sesuai panduan', () => {
  assert.deepEqual(paketLevel(K, 'OPERATOR'), ['KORAN', 'TIU5', 'TIU6']);
  for (const l of ['FOREMAN', 'SUPERVISOR', 'KOORDINATOR', 'MANAGER', 'SENIOR_MANAGER'] as const) {
    assert.deepEqual(paketLevel(K, l), ['KORAN', 'PAPI', 'SJT'], l);
  }
  // Sampai Papikostik dan SJT siap, hanya Operator yang aktif.
  assert.equal(K.level.OPERATOR.aktif, true);
  assert.equal(K.level.FOREMAN.aktif, false);
});

test('label peserta Tes 1/2/3 dan slug netral', () => {
  assert.deepEqual((['KORAN', 'TIU5', 'TIU6', 'PAPI', 'SJT'] as const).map((t) => nomorPeserta(K, t)), [1, 2, 3, 2, 3]);
  assert.equal(slugTes(K, 'TIU5'), 'tes-2');
  assert.equal(slugTes(K, 'PAPI'), 'tes-2');
  assert.equal(tesDariSlug(K, 'OPERATOR', 'tes-2'), 'TIU5');
  assert.equal(tesDariSlug(K, 'FOREMAN', 'tes-2'), 'PAPI');
  assert.equal(tesDariSlug(K, 'FOREMAN', 'tes-3'), 'SJT');
  assert.equal(tesDariSlug(K, 'OPERATOR', 'tes-4'), null);
  assert.equal(tesDariSlug(K, 'OPERATOR', 'TIU5'), null);
  assert.equal(levelDariSlug(K, 'senior-manager'), 'SENIOR_MANAGER');
  assert.equal(levelDariSlug(K, 'direktur'), null);
});

test('urutan baku Kraepelin, TIU 5, TIU 6, Papikostik, SJT', () => {
  assert.deepEqual(urutkanTes(K, ['SJT', 'TIU6', 'KORAN', 'PAPI', 'TIU5']), ['KORAN', 'TIU5', 'TIU6', 'PAPI', 'SJT']);
});

test('baris lama tanpa level dibaca Operator', () => {
  assert.equal(levelDari(null), 'OPERATOR');
  assert.equal(levelDari(undefined), 'OPERATOR');
  assert.equal(levelDari('MANAGER'), 'MANAGER');
  assert.equal(levelDari('LAIN'), 'OPERATOR');
});

test('periksaPaket: level aktif, tes dalam paket, tes tersedia', () => {
  assert.deepEqual(periksaPaket(K, 'OPERATOR', ['KORAN', 'TIU5', 'TIU6'], DAFTAR_TES), []);
  assert.deepEqual(periksaPaket(K, 'OPERATOR', ['KORAN'], DAFTAR_TES), []);
  assert.match(periksaPaket(K, 'OPERATOR', ['PAPI'], DAFTAR_TES).join(), /bukan bagian paket level Operator/);
  assert.match(periksaPaket(K, 'FOREMAN', ['KORAN'], DAFTAR_TES).join(), /Level Foreman belum tersedia/);
  // Bila Foreman nanti aktif: TIU ditolak, PAPI ditolak sampai tersedia.
  const aktif = { ...K, level: { ...K.level, FOREMAN: { ...K.level.FOREMAN, aktif: true } } };
  assert.deepEqual(periksaPaket(aktif, 'FOREMAN', ['KORAN'], DAFTAR_TES), []);
  assert.match(periksaPaket(aktif, 'FOREMAN', ['TIU5'], DAFTAR_TES).join(), /bukan bagian paket/);
  assert.match(periksaPaket(aktif, 'FOREMAN', ['PAPI'], DAFTAR_TES).join(), /Tes PAPI belum tersedia/);
});

test('validasiTes menolak bagian level yang rusak', () => {
  const salah = (ubah: object) => validasiTes({ ...K, ...ubah });
  assert.deepEqual(validasiTes(K), []);
  assert.match(salah({ urutan: ['KORAN', 'TIU5', 'TIU6', 'PAPI'] }).join(), /urutan/);
  assert.match(salah({ nomor_peserta: { ...K.nomor_peserta, SJT: 4 } }).join(), /nomor_peserta\.SJT/);
  assert.match(salah({ level: { ...K.level, MANAGER: undefined } }).join(), /level\.MANAGER wajib ada/);
  assert.match(salah({ level: { ...K.level, MANAGER: { ...K.level.MANAGER, slug: 'Manager' } } }).join(), /slug/);
  assert.match(salah({ level: { ...K.level, MANAGER: { ...K.level.MANAGER, slug: 'foreman' } } }).join(), /slug ganda/);
  assert.match(salah({ level: { ...K.level, MANAGER: { ...K.level.MANAGER, tes: ['KORAN', 'TIU5', 'PAPI'] } } }).join(), /nomor peserta yang sama/);
  assert.match(salah({ level: { ...K.level, DIREKTUR: K.level.MANAGER } }).join(), /level\.DIREKTUR tidak dikenal/);
});

test('validasi sesi: level bawaan Operator, level tak dikenal ditolak, PAPI belum tersedia', () => {
  const dasar = {
    nama_sesi: 'Uji Level',
    jadwal: [{ tes: 'KORAN', tanggal: '2026-12-10', waktu_buka: '08:00', waktu_tutup: '09:00' }],
    peserta: [{ email: 'uji@contoh.test' }],
  };
  assert.equal(validasiSesi(dasar).sesi!.level, 'OPERATOR');
  assert.equal(validasiSesi({ ...dasar, level: 'FOREMAN' }).sesi!.level, 'FOREMAN');
  assert.match(validasiSesi({ ...dasar, level: 'DIREKTUR' }).galat.join(), /level harus salah satu/);
  const papi = validasiSesi({ ...dasar, jadwal: [{ ...dasar.jadwal[0], tes: 'PAPI' }] });
  assert.equal(papi.sesi, null);
  assert.match(papi.galat.join(), /tes PAPI belum tersedia/);

  const kelompok = { nama_sesi: 'Uji', kuota: 10, email_penerima: 'pic@contoh.test', jadwal: dasar.jadwal };
  assert.equal(validasiSesiKelompok(kelompok).sesi!.level, 'OPERATOR');
  assert.equal(validasiSesiKelompok({ ...kelompok, level: 'x' }).sesi, null);
});
