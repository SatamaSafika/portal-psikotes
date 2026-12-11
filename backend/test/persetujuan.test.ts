// Persetujuan peserta (Part 8c; Informed Consent berbagian sejak B-16, D-27), tanpa database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cekPersetujuan, muatPersetujuan, validasiPersetujuan } from '../src/modules/token/persetujuan.js';

test('persetujuan.json sah: bagian A (4 butir) dan B (5 butir), frasa D-27, tanpa catatan internal', () => {
  const p = muatPersetujuan();
  assert.deepEqual(validasiPersetujuan(p), []);
  assert.ok(p.versi.length <= 20);
  assert.deepEqual(
    p.bagian.map((b) => [b.judul, b.butir.length]),
    [
      ['A. Kerahasiaan dan Pengelolaan Data', 4],
      ['B. Pernyataan Persetujuan', 5],
    ],
  );
  // D-27 no. 2: memilih "Saya Setuju", bukan menandatangani.
  assert.doesNotMatch(JSON.stringify(p), /menandatangani/i);
  assert.match(p.bagian[1].pembuka ?? '', /Dengan memilih "Saya Setuju" di bawah ini/);
  assert.deepEqual([p.label_setuju, p.label_tidak_setuju], ['Saya Setuju', 'Saya Tidak Setuju']);
  assert.ok(!('_catatan' in p), 'catatan internal tidak dikirim ke peserta');
});

test('nama perusahaan hanya di butir persetujuan data (pengecualian D-27), tidak di judul, label, atau pesan', () => {
  const p = muatPersetujuan();
  const butirBernama = p.bagian.flatMap((b) => b.butir).filter((t) => /bakrie|autoparts/i.test(t));
  assert.equal(butirBernama.length, 1);
  const { bagian, ...lain } = p;
  assert.doesNotMatch(JSON.stringify(lain), /bakrie|autoparts/i);
  assert.doesNotMatch(JSON.stringify(bagian.map((b) => [b.judul, b.pembuka, b.penutup])), /bakrie|autoparts/i);
});

test('konfigurasi persetujuan yang rusak ditolak', () => {
  const sah = muatPersetujuan();
  const bagian = (ubah: object) => ({ ...sah, bagian: [{ ...sah.bagian[0], ...ubah }] });
  assert.ok(validasiPersetujuan({ ...sah, versi: 'versi dengan spasi' }).length > 0);
  assert.ok(validasiPersetujuan({ ...sah, versi: 'x'.repeat(21) }).length > 0);
  assert.ok(validasiPersetujuan({ ...sah, bagian: [] }).length > 0);
  assert.ok(validasiPersetujuan({ ...sah, bagian: undefined }).length > 0);
  assert.ok(validasiPersetujuan(bagian({ butir: [] })).length > 0);
  assert.ok(validasiPersetujuan(bagian({ butir: ['ok', ''] })).length > 0);
  assert.ok(validasiPersetujuan(bagian({ judul: '' })).length > 0);
  assert.ok(validasiPersetujuan(bagian({ pembuka: '' })).length > 0);
  assert.ok(validasiPersetujuan(bagian({ penutup: 5 })).length > 0);
  assert.deepEqual(validasiPersetujuan(bagian({ pembuka: undefined, penutup: undefined })), []);
  assert.ok(validasiPersetujuan({ ...sah, judul: '' }).length > 0);
  assert.ok(validasiPersetujuan({ ...sah, teks_tidak_setuju: '' }).length > 0);
  assert.ok(validasiPersetujuan(null).length > 0);
});

test('masuk hanya sah bila setuju = true dengan versi yang berlaku', () => {
  assert.equal(cekPersetujuan({ setuju: true, persetujuan_versi: 'v1' }, 'v1'), 'SAH');
  assert.equal(cekPersetujuan({ setuju: true, persetujuan_versi: 'v0' }, 'v1'), 'BEDA_VERSI');
  assert.equal(cekPersetujuan({ setuju: true }, 'v1'), 'BEDA_VERSI');
  // Hanya boolean true; string "true", 1, false, atau tidak dikirim berarti tidak setuju.
  for (const setuju of [false, 'true', 1, null, undefined]) {
    assert.equal(cekPersetujuan({ setuju, persetujuan_versi: 'v1' }, 'v1'), 'TIDAK');
  }
  assert.equal(cekPersetujuan(null, 'v1'), 'TIDAK');
});
