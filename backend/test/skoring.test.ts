import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FOLDER_CONFIG } from '../src/config/jalur.js';
import { muatSkoring, validasiSkoring } from '../src/config/skoring.js';
import { muatTes } from '../src/config/tes.js';

// Salinan baru skoring.json asli untuk tiap tes, supaya perubahan tidak saling memengaruhi.
const salinan = (): any => JSON.parse(readFileSync(join(FOLDER_CONFIG, 'skoring.json'), 'utf8'));
const galatDari = (ubah: (d: any) => void): string => {
  const d = salinan();
  ubah(d);
  return validasiSkoring(d).join('\n');
};

test('skoring.json dan tes.json di repo valid', () => {
  assert.deepEqual(validasiSkoring(salinan()), []);
  assert.doesNotThrow(() => muatSkoring());
  assert.doesNotThrow(() => muatTes());
});

test('celah antar kategori ditolak', () => {
  assert.match(galatDari((d) => (d.TIU5.kategori_dan_skor[1].min = 7)), /celah atau tumpang tindih/);
});

test('tumpang tindih antar kategori ditolak', () => {
  assert.match(galatDari((d) => (d.TIU6.kategori_dan_skor[0].maks_eksklusif = 10)), /celah atau tumpang tindih/);
});

test('kategori pertama harus mulai dari 0', () => {
  assert.match(galatDari((d) => (d.KORAN.kategori_dan_skor[0].min = 1)), /mulai dari 0/);
});

test('kategori terakhir harus tanpa batas atas', () => {
  assert.match(galatDari((d) => (d.TIU5.kategori_dan_skor[4].maks_eksklusif = 31)), /terakhir harus maks_eksklusif null/);
});

test('skor akhir harus naik', () => {
  assert.match(galatDari((d) => (d.TIU6.kategori_dan_skor[2].skor_akhir = 2)), /skor_akhir harus naik/);
});

test('ambang total benar Koran harus cocok dengan pembagi', () => {
  assert.match(galatDari((d) => (d.KORAN.ambang_total_benar = [120, 231, 341, 451])), /ambang_total_benar tidak cocok.*121, 231, 341, 451/);
  assert.match(galatDari((d) => (d.KORAN.pembagi = 20)), /ambang_total_benar tidak cocok/);
});

test('interval Koran harus membagi habis durasi', () => {
  assert.match(galatDari((d) => (d.KORAN.interval_detik = 30)), /habis dibagi/);
  assert.match(galatDari((d) => (d.KORAN.interval_detik = 0)), /interval_detik/);
  assert.deepEqual(validasiSkoring(salinan()), []);
});

test('durasi harus bilangan bulat positif', () => {
  assert.match(galatDari((d) => (d.durasi_detik.KORAN = 0)), /durasi_detik\.KORAN/);
});

test('B-07: durasi Papikostik wajib ada, 900 detik di repo (D-23)', () => {
  assert.equal(salinan().durasi_detik.PAPI, 900);
  assert.match(galatDari((d) => delete (d.durasi_detik as Record<string, number>).PAPI), /durasi_detik\.PAPI/);
});

test('B-08: aturan PAPI wajib ada dan kategorinya menutup 0 sampai skor_maks tanpa celah', () => {
  assert.match(galatDari((d) => delete d.PAPI), /PAPI wajib diisi/);
  assert.match(galatDari((d) => (d.PAPI.kategori[1].min = 5)), /harus mulai dari 4/);
  assert.match(galatDari((d) => (d.PAPI.kategori[2].maks = 8)), /menutup 0 sampai 9/);
  assert.match(galatDari((d) => (d.PAPI.kategori[0].maks = 10)), /0 sampai 9/);
  assert.match(galatDari((d) => (d.PAPI.skor_maks = 0)), /skor_maks/);
});

test('B-08: ekstrem dan dimensi penentu PAPI divalidasi', () => {
  assert.match(galatDari((d) => (d.PAPI.ekstrem.rendah_maks = 8)), /rendah_maks < tinggi_min/);
  assert.match(galatDari((d) => (d.PAPI.kecocokan.OPERATOR = [{ dimensi: 'L', arah: '>=', ambang: 5 }])), /tidak memakai Papikostik/);
  assert.match(galatDari((d) => (d.PAPI.kecocokan.DIREKTUR = [{ dimensi: 'L', arah: '>=', ambang: 5 }])), /level tidak dikenal/);
  assert.match(galatDari((d) => (d.PAPI.kecocokan.FOREMAN = [])), /minimal satu dimensi/);
  assert.match(galatDari((d) => (d.PAPI.kecocokan.FOREMAN[0].dimensi = 'l')), /satu huruf besar/);
  assert.match(galatDari((d) => (d.PAPI.kecocokan.FOREMAN[1].dimensi = 'L')), /dimensi ganda/);
  assert.match(galatDari((d) => (d.PAPI.kecocokan.FOREMAN[0].arah = '>')), /arah harus/);
  assert.match(galatDari((d) => (d.PAPI.kecocokan.SENIOR_MANAGER[0].ambang = 4.5)), /ambang harus bilangan bulat/);
  assert.deepEqual(validasiSkoring(salinan()), []);
});
