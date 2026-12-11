// Level jabatan dan paket tes (B-03), kontrak peserta netral (B-04). Tanpa database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { muatTes, validasiTes } from '../src/config/tes.js';
import {
  BENTUK_TES,
  KODE_TES,
  cocokSlug,
  identitasPeserta,
  infoNetral,
  landingLevel,
  levelDari,
  pilihanLevelAdmin,
  levelDariSlug,
  nomorPeserta,
  paketLevel,
  periksaPaket,
  slugTes,
  tesDariSlug,
  urutkanTes,
} from '../src/modules/level/level.js';
import { tesTersedia } from '../src/modules/token/sesi.service.js';
import { DAFTAR_TES, validasiSesi, validasiSesiKelompok } from '../src/modules/token/sesi.validasi.js';

/** Tersedia bila bank aktif belum memuat Papikostik, dan bila sudah (B-07). Objek papi dummy, isinya tidak dipakai. */
const TANPA_PAPI = tesTersedia({ papi: null, sjt: null });
const DENGAN_PAPI = tesTersedia({ papi: { versi: 'v1', instruksi: 'x', soal: [] }, sjt: null });

const K = muatTes();

test('tes.json: bagian level valid dan paket sesuai panduan', () => {
  assert.deepEqual(paketLevel(K, 'OPERATOR'), ['KORAN', 'TIU5', 'TIU6']);
  for (const l of ['FOREMAN', 'SUPERVISOR', 'KOORDINATOR', 'MANAGER', 'SENIOR_MANAGER'] as const) {
    assert.deepEqual(paketLevel(K, l), ['KORAN', 'PAPI', 'SJT'], l);
  }
  // Semua level aktif sejak B-10: Foreman sampai Senior Manager dibuka sekaligus setelah SJT siap (D-26 no. 9, D-33).
  for (const l of ['OPERATOR', 'FOREMAN', 'SUPERVISOR', 'KOORDINATOR', 'MANAGER', 'SENIOR_MANAGER'] as const) {
    assert.equal(K.level[l].aktif, true, l);
  }
});

/** Salinan konfigurasi dengan Foreman dinonaktifkan, untuk menguji perilaku level "Belum tersedia". */
const FOREMAN_NONAKTIF = { ...K, level: { ...K.level, FOREMAN: { ...K.level.FOREMAN, aktif: false } } };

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
  assert.match(periksaPaket(FOREMAN_NONAKTIF, 'FOREMAN', ['KORAN'], DAFTAR_TES).join(), /Level Foreman belum tersedia/);
  // Foreman aktif: TIU ditolak, PAPI dan SJT ditolak bila bank tidak memuatnya.
  const aktif = K;
  assert.deepEqual(periksaPaket(aktif, 'FOREMAN', ['KORAN'], DAFTAR_TES), []);
  assert.match(periksaPaket(aktif, 'FOREMAN', ['TIU5'], DAFTAR_TES).join(), /bukan bagian paket/);
  assert.match(periksaPaket(aktif, 'FOREMAN', ['PAPI'], TANPA_PAPI).join(), /Tes PAPI belum tersedia/);
  assert.deepEqual(periksaPaket(aktif, 'FOREMAN', ['KORAN', 'PAPI'], DENGAN_PAPI), []);
  assert.match(periksaPaket(aktif, 'FOREMAN', ['SJT'], DENGAN_PAPI).join(), /Tes SJT belum tersedia/);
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

test('validasi sesi: level bawaan Operator, level tak dikenal ditolak, SJT belum tersedia', () => {
  const dasar = {
    nama_sesi: 'Uji Level',
    jadwal: [{ tes: 'KORAN', tanggal: '2026-12-10', waktu_buka: '08:00', waktu_tutup: '09:00' }],
    peserta: [{ email: 'uji@contoh.test' }],
  };
  assert.equal(validasiSesi(dasar).sesi!.level, 'OPERATOR');
  assert.equal(validasiSesi({ ...dasar, level: 'FOREMAN' }).sesi!.level, 'FOREMAN');
  assert.match(validasiSesi({ ...dasar, level: 'DIREKTUR' }).galat.join(), /level harus salah satu/);
  // PAPI dan SJT didukung kode (B-07, B-09); ketersediaan menurut bank dan paket level dicek periksaPaketSesi.
  assert.deepEqual(validasiSesi({ ...dasar, jadwal: [{ ...dasar.jadwal[0], tes: 'PAPI' }] }).galat, []);
  assert.deepEqual(validasiSesi({ ...dasar, jadwal: [{ ...dasar.jadwal[0], tes: 'SJT' }] }).galat, []);

  const kelompok = { nama_sesi: 'Uji', kuota: 10, email_penerima: 'pic@contoh.test', jadwal: dasar.jadwal };
  assert.equal(validasiSesiKelompok(kelompok).sesi!.level, 'OPERATOR');
  assert.equal(validasiSesiKelompok({ ...kelompok, level: 'x' }).sesi, null);
});

// ---------- B-05: form HC ----------

test('tes yang tersedia di aplikasi mengikuti urutan baku tes.json', () => {
  assert.deepEqual(DAFTAR_TES, urutkanTes(K, DAFTAR_TES));
});

test('pilihan level form HC: enam level, paket urut baku, PAPI dan SJT tersedia hanya bila bank memuatnya', () => {
  const p = pilihanLevelAdmin(K, TANPA_PAPI);
  assert.deepEqual(p.urutan, ['KORAN', 'TIU5', 'TIU6', 'PAPI', 'SJT']);
  assert.deepEqual(p.tersedia, ['KORAN', 'TIU5', 'TIU6']);
  assert.deepEqual(pilihanLevelAdmin(K, DENGAN_PAPI).tersedia, ['KORAN', 'TIU5', 'TIU6', 'PAPI']);
  assert.deepEqual(
    p.level.map((l) => [l.kode, l.aktif]),
    [
      ['OPERATOR', true],
      ['FOREMAN', true],
      ['SUPERVISOR', true],
      ['KOORDINATOR', true],
      ['MANAGER', true],
      ['SENIOR_MANAGER', true],
    ],
  );
  assert.equal(pilihanLevelAdmin(FOREMAN_NONAKTIF, TANPA_PAPI).level[1].aktif, false);
  assert.deepEqual(p.level[0].tes, ['KORAN', 'TIU5', 'TIU6']);
  assert.deepEqual(p.level[1].tes, ['KORAN', 'PAPI', 'SJT']);
  assert.equal(p.level[5].label, 'Senior Manager');
});

// ---------- B-04: landing level dan slug netral ----------

test('landing level: kartu Tes 1/2/3 urut baku tanpa nama tes; level belum aktif atau tak dikenal kosong', () => {
  const op = landingLevel(K, 'operator');
  assert.equal(op.aktif, true);
  assert.deepEqual(
    op.kartu.map((x) => [x.tes, x.label]),
    [
      ['tes-1', 'Tes 1'],
      ['tes-2', 'Tes 2'],
      ['tes-3', 'Tes 3'],
    ],
  );
  assert.ok(!/KORAN|TIU|PAPI|SJT|koran|tiu|papi|sjt/.test(JSON.stringify(op)), 'tidak boleh memuat kode atau nama tes');
  assert.deepEqual(landingLevel(FOREMAN_NONAKTIF, 'foreman'), { aktif: false, kartu: [] });
  for (const slug of ['', 'OPERATOR', 'tidak-ada', '__proto__', 'constructor']) {
    assert.deepEqual(landingLevel(K, slug), { aktif: false, kartu: [] }, slug);
  }
});

test('landing level aktif memakai paket level itu (Foreman: Kraepelin, Papikostik, SJT)', () => {
  const k = K;
  const f = landingLevel(k, 'foreman');
  assert.equal(f.aktif, true);
  for (const slug of ['supervisor', 'koordinator', 'manager', 'senior-manager']) {
    assert.deepEqual(landingLevel(k, slug).kartu.map((x) => x.tes), ['tes-1', 'tes-2', 'tes-3'], slug);
  }
  assert.deepEqual(f.kartu.map((x) => x.tes), ['tes-1', 'tes-2', 'tes-3']);
  // Ikon Tes 2 dan 3 Foreman berbeda dengan Operator, tetapi tetap tanpa nama tes.
  assert.notDeepEqual(f.kartu.map((x) => x.ikon), landingLevel(k, 'operator').kartu.map((x) => x.ikon));
});

test('slug tes dipetakan menurut level token: tes-2 Operator = TIU5, tes-2 Foreman = PAPI', () => {
  assert.equal(cocokSlug(K, 'tes-1', { jenis: 'KORAN', level: 'OPERATOR' }), 'KORAN');
  assert.equal(cocokSlug(K, 'tes-2', { jenis: 'TIU5', level: 'OPERATOR' }), 'TIU5');
  assert.equal(cocokSlug(K, 'tes-3', { jenis: 'TIU6', level: 'OPERATOR' }), 'TIU6');
  assert.equal(cocokSlug(K, 'tes-2', { jenis: 'PAPI', level: 'FOREMAN' }), 'PAPI');
  assert.equal(cocokSlug(K, 'tes-3', { jenis: 'SJT', level: 'SENIOR_MANAGER' }), 'SJT');
  // Baris lama tanpa level dibaca Operator.
  assert.equal(cocokSlug(K, 'tes-2', { jenis: 'TIU5', level: null }), 'TIU5');
  // Tanpa slug (tidak dicek): jenis token apa adanya.
  assert.equal(cocokSlug(K, null, { jenis: 'TIU6', level: 'OPERATOR' }), 'TIU6');
});

test('slug yang menunjuk tes lain, level yang tidak memuat tes token, atau jenis asing ditolak', () => {
  assert.equal(cocokSlug(K, 'tes-3', { jenis: 'TIU5', level: 'OPERATOR' }), null);
  assert.equal(cocokSlug(K, 'tes-2', { jenis: 'TIU5', level: 'FOREMAN' }), null);
  assert.equal(cocokSlug(K, 'tes-2', { jenis: 'PAPI', level: 'OPERATOR' }), null);
  assert.equal(cocokSlug(K, null, { jenis: 'PAPI', level: 'OPERATOR' }), null);
  assert.equal(cocokSlug(K, 'tes-4', { jenis: 'KORAN', level: 'OPERATOR' }), null);
  assert.equal(cocokSlug(K, 'tes-1', { jenis: 'LAIN', level: 'OPERATOR' }), null);
});

test('identitas peserta: slug tes dan slug landing, tanpa kode instrumen', () => {
  assert.deepEqual(identitasPeserta(K, 'TIU5', 'OPERATOR'), { tes: 'tes-2', level: 'operator' });
  assert.deepEqual(identitasPeserta(K, 'KORAN', null), { tes: 'tes-1', level: 'operator' });
  assert.deepEqual(identitasPeserta(K, 'SJT', 'SENIOR_MANAGER'), { tes: 'tes-3', level: 'senior-manager' });
});

test('K-28 (B-07): info peserta tanpa kode jenis tes, bentuk netral tanpa nama alat tes', () => {
  const info = infoNetral({ jenis_tes: 'KORAN', nama: 'Peserta Uji', sisa_detik: 10 }, 'KORAN');
  assert.deepEqual(info, { nama: 'Peserta Uji', sisa_detik: 10, bentuk: 'lajur-angka' });
  assert.ok(!('jenis_tes' in info));
  assert.deepEqual(infoNetral(null, 'PAPI'), { bentuk: 'dua-pernyataan' });
  // Setiap tes punya bentuk berbeda, dan tidak ada yang memuat nama atau kode alat tes.
  const bentuk = KODE_TES.map((t) => BENTUK_TES[t]);
  assert.equal(new Set(bentuk).size, KODE_TES.length);
  for (const b of bentuk) assert.doesNotMatch(b, /koran|kraepelin|tiu|papi|kostick|sjt/i);
});
