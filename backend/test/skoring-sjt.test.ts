// Skoring SJT (B-10). Semua data DUMMY dan dibuat di dalam tes (kode kompetensi KA sampai KE, bobot A=1 ... D=4);
// tidak membaca backend/bank atau materi_rahasia.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adaHitung, adaSkoring, muatSkoring, validasiSkoring, type AturanSjt } from '../src/config/skoring.js';
import { muatTes } from '../src/config/tes.js';
import { hitungSjt, jawabanSjtHc } from '../src/modules/skoring/sjt.js';
import { periksaNormaSjt, type SoalSjt } from '../src/modules/tes/sjt.js';
import type { BarisJawaban } from '../src/modules/skoring/koreksi.js';

const KODE = ['KA', 'KB', 'KC', 'KD', 'KE'];
const ATURAN: AturanSjt = {
  ...muatSkoring().SJT,
  kompetensi: Object.fromEntries(KODE.map((k) => [k, `Kompetensi dummy ${k}`])),
};
const HURUF = ['A', 'B', 'C', 'D'];

/** Soal dummy berkelompok per kompetensi; bobot pilihan = urutan huruf (A=1, ..., D=4). */
function soalDummy(jumlah: number[]): SoalSjt[] {
  const kode = KODE.flatMap((k, i) => Array<string>(jumlah[i] ?? 0).fill(k));
  return kode.map((kompetensi, i) => ({
    nomor: i + 1,
    kompetensi,
    situasi: `Situasi dummy ${i + 1}`,
    pilihan: HURUF.map((huruf, j) => ({ huruf, teks: `Pilihan dummy ${huruf}`, bobot: j + 1 })),
  }));
}

/**
 * Jawaban yang menghasilkan skor tertentu per kompetensi: tiap soal diisi bobot sebesar mungkin (D=4) sampai sisa
 * skor habis; soal yang tidak perlu dibiarkan kosong (0).
 */
function jawabanUntuk(soal: SoalSjt[], skor: number[]): BarisJawaban[] {
  const sisa = [...skor];
  const hasil: BarisJawaban[] = [];
  for (const s of soal) {
    const i = KODE.indexOf(s.kompetensi);
    const b = Math.min(4, sisa[i]);
    if (b > 0) {
      hasil.push({ nomor: s.nomor, jawaban: HURUF[b - 1], waktu_ms: null });
      sisa[i] -= b;
    }
  }
  assert.ok(sisa.every((x) => x === 0), 'skor dummy melebihi maksimal');
  return hasil;
}

const SUPERVISOR = [2, 2, 2, 1, 1];
const SENIOR_MANAGER = [4, 4, 4, 3, 3];
const hitung = (jumlah: number[], skor: number[]) => {
  const soal = soalDummy(jumlah);
  return hitungSjt(jawabanUntuk(soal, skor), soal, KODE, ATURAN, 4);
};

test('skoring.json repo: aturan SJT valid, label kompetensi lengkap untuk semua kode tes.json, versi Norma SJT', () => {
  const s = muatSkoring().SJT;
  assert.deepEqual(Object.keys(s.kompetensi), muatTes().tes.SJT.kompetensi);
  assert.equal(s.kompetensi.QC, 'Quality Control & Continuous Improvement');
  assert.equal(s.kompetensi.PO, 'Planning, Organizing & Productivity');
  assert.equal(s.kategori_kompetensi.tinggi_min_persen, 60);
  assert.deepEqual(s.keputusan.map((k) => k.min_persen), [80, 60, 0]);
});

test('skoring.json: aturan SJT rusak ditolak', () => {
  const salah = (ubah: (s: any) => void): string => {
    const d = structuredClone(muatSkoring()) as any;
    ubah(d.SJT);
    return validasiSkoring(d).join('\n');
  };
  assert.match(salah((s) => (s.keputusan[1].min_persen = 90)), /harus menurun/);
  assert.match(salah((s) => (s.keputusan[2].min_persen = 10)), /baris terakhir harus min_persen 0/);
  assert.match(salah((s) => (s.keputusan[1].keputusan = s.keputusan[0].keputusan)), /tidak boleh ganda/);
  assert.match(salah((s) => (s.kategori_kompetensi.tinggi_min_persen = 60.5)), /kategori_kompetensi/);
  assert.match(salah((s) => (s.kompetensi.DM = ' ')), /SJT\.kompetensi\.DM: label/);
  assert.match(salah((s) => delete s.keputusan), /SJT\.keputusan wajib/);
});

test('SJT kini diambil penjadwal hitung, tetapi tidak memakai kunci benar/salah', () => {
  assert.equal(adaHitung('SJT'), true);
  assert.equal(adaSkoring('SJT'), false);
});

test('semua maksimal: 100%, semua Tinggi, Layak Dipertimbangkan', () => {
  const h = hitung(SUPERVISOR, [8, 8, 8, 4, 4]);
  assert.equal(h.valid, true);
  assert.deepEqual(h.kompetensi.map((k) => [k.kode, k.skor, k.skor_maks, k.persen, k.kategori]), [
    ['KA', 8, 8, 100, 'Tinggi'],
    ['KB', 8, 8, 100, 'Tinggi'],
    ['KC', 8, 8, 100, 'Tinggi'],
    ['KD', 4, 4, 100, 'Tinggi'],
    ['KE', 4, 4, 100, 'Tinggi'],
  ]);
  assert.equal(h.nilai_akhir, 100);
  assert.equal(h.keputusan, 'Layak Dipertimbangkan');
  assert.equal(h.jumlah_dijawab, 8);
});

test('semua kosong: skor 0 tetap masuk skor maksimal (K-16), Tidak Direkomendasikan', () => {
  const soal = soalDummy(SUPERVISOR);
  const h = hitungSjt([], soal, KODE, ATURAN, 4);
  assert.equal(h.valid, true);
  assert.equal(h.jumlah_dijawab, 0);
  assert.deepEqual(h.kompetensi.map((k) => [k.skor, k.skor_maks, k.kategori]), [
    [0, 8, 'Rendah'], [0, 8, 'Rendah'], [0, 8, 'Rendah'], [0, 4, 'Rendah'], [0, 4, 'Rendah'],
  ]);
  assert.equal(h.nilai_akhir, 0);
  assert.equal(h.keputusan, 'Tidak Direkomendasikan');
  // Baris kosong eksplisit (null atau '') sama dengan tidak menjawab.
  const kosong = hitungSjt([{ nomor: 1, jawaban: null, waktu_ms: null }, { nomor: 2, jawaban: '', waktu_ms: null }], soal, KODE, ATURAN, 4);
  assert.deepEqual([kosong.valid, kosong.jumlah_dijawab, kosong.nilai_akhir], [true, 0, 0]);
});

test('ambang keputusan tanpa pembulatan: 80,0 Layak; 79,58 dengan Catatan; 60,0 dengan Catatan; di bawah 60 Tidak', () => {
  const tepat80 = hitung(SUPERVISOR, [0, 8, 8, 4, 4]);
  assert.deepEqual([tepat80.nilai_akhir, tepat80.keputusan], [80, 'Layak Dipertimbangkan']);
  // Nilai tertinggi di bawah 80 untuk Senior Manager: 79,583...
  const hampir80 = hitung(SENIOR_MANAGER, [1, 16, 16, 11, 12]);
  assert.deepEqual([hampir80.nilai_akhir, hampir80.keputusan], [79.58, 'Layak Dipertimbangkan dengan Catatan']);
  const tepat60 = hitung(SUPERVISOR, [0, 0, 8, 4, 4]);
  assert.deepEqual([tepat60.nilai_akhir, tepat60.keputusan], [60, 'Layak Dipertimbangkan dengan Catatan']);
  const bawah60 = hitung(SUPERVISOR, [0, 0, 7, 4, 4]);
  assert.deepEqual([bawah60.nilai_akhir, bawah60.keputusan], [57.5, 'Tidak Direkomendasikan']);
});

test('kategori kompetensi dari pecahan tepat: 60% Tinggi, 55% Rendah; tampilan 1 desimal setengah ke atas', () => {
  // 5 soal (maks 20): skor 12 = tepat 60%.
  const h = hitung([5, 3, 3, 1, 1], [12, 10, 1, 2, 0]);
  assert.deepEqual(h.kompetensi.map((k) => [k.persen, k.kategori]), [
    [60, 'Tinggi'],
    [83.3, 'Tinggi'],
    [8.3, 'Rendah'],
    [50, 'Rendah'],
    [0, 'Rendah'],
  ]);
  const rendah = hitung([5, 1, 1, 1, 1], [11, 0, 0, 0, 0]);
  assert.deepEqual([rendah.kompetensi[0].persen, rendah.kompetensi[0].kategori], [55, 'Rendah']);
  // 2/3 = 66,67 (setengah ke atas), bukan 66,66.
  assert.equal(hitung([3, 1, 1, 1, 1], [8, 0, 0, 0, 0]).kompetensi[0].persen, 66.7);
});

test('nilai akhir tampilan 2 desimal setengah ke atas; keputusan dari pecahan, bukan dari angka tampilan', () => {
  // (100 + 83,33 + 8,33 + 50 + 0) / 5 = 48,333...
  const h = hitung([5, 3, 3, 1, 1], [20, 10, 1, 2, 0]);
  assert.equal(h.nilai_akhir, 48.33);
  assert.equal(h.keputusan, 'Tidak Direkomendasikan');
  // Ambang dummy 67: 2/3 x 100 = 66,67 tampil, tetapi tetap di bawah 67 (dan 66,666... < 66,67 tidak naik kelas).
  const aturan = { ...ATURAN, keputusan: [{ min_persen: 67, keputusan: 'Atas' }, { min_persen: 0, keputusan: 'Bawah' }] };
  const soal = soalDummy([3, 0, 0, 0, 0]);
  const x = hitungSjt(jawabanUntuk(soal, [8, 0, 0, 0, 0]), soal, KODE, aturan, 4);
  assert.deepEqual([x.nilai_akhir, x.keputusan, x.kompetensi.length], [66.67, 'Bawah', 1]);
});

test('jawaban tersimpan tidak sah (huruf asing, nomor asing, ganda): tanpa skor dan tanpa keputusan', () => {
  const soal = soalDummy(SUPERVISOR);
  for (const salah of [
    [{ nomor: 1, jawaban: 'E', waktu_ms: null }],
    [{ nomor: 99, jawaban: 'A', waktu_ms: null }],
    [{ nomor: 1, jawaban: 'A', waktu_ms: null }, { nomor: 1, jawaban: 'B', waktu_ms: null }],
  ]) {
    const h = hitungSjt(salah, soal, KODE, ATURAN, 4);
    assert.deepEqual([h.valid, h.kompetensi, h.nilai_akhir, h.keputusan], [false, [], null, null], JSON.stringify(salah));
  }
});

test('salah pasang bank dan konfigurasi dilempar sebagai galat konfigurasi', () => {
  const soal = soalDummy(SUPERVISOR);
  assert.throws(() => hitungSjt([], soal, ['KA', 'KB'], ATURAN, 4), /tidak ada di urutan/);
  assert.throws(() => hitungSjt([], soal, [...KODE, 'KZ'], ATURAN, 4), /Label kompetensi SJT KZ/);
});

test('detail jawaban HC: kode kompetensi, huruf terpilih, dan skor soal itu saja; kosong = 0', () => {
  const soal = soalDummy([1, 1, 0, 0, 0]);
  const d = jawabanSjtHc([{ nomor: 1, jawaban: 'C', waktu_ms: null }], soal);
  assert.deepEqual(d, [
    { nomor: 1, kompetensi: 'KA', jawaban: 'C', skor: 3 },
    { nomor: 2, kompetensi: 'KB', jawaban: null, skor: 0 },
  ]);
  const teks = JSON.stringify(d);
  assert.ok(!/bobot|situasi|Pilihan dummy/.test(teks), teks);
});

// ---------- norma ----------

const PENANDA = 'NORMA-DUMMY-JANGAN-BOCOR';
const ATURAN_NORMA = {
  kategori: ['Tinggi', 'Rendah'],
  keputusan: ['Layak Dipertimbangkan', 'Layak Dipertimbangkan dengan Catatan', 'Tidak Direkomendasikan'],
};
function normaDummy(): any {
  return {
    versi: 'dummy',
    kompetensi: KODE.map((kode) => ({ kode, nama: `Nama ${kode}`, Tinggi: `${PENANDA} tinggi`, Rendah: `${PENANDA} rendah` })),
    keputusan: ATURAN_NORMA.keputusan.map((keputusan) => ({ keputusan, deskripsi: `${PENANDA} deskripsi` })),
  };
}

test('norma SJT dummy lengkap lolos; rusak ditolak dengan galat tanpa isi teks', () => {
  assert.deepEqual(periksaNormaSjt(normaDummy(), KODE, ATURAN_NORMA).galat, []);
  const galat = (ubah: (d: any) => void): string => {
    const d = normaDummy();
    ubah(d);
    const h = periksaNormaSjt(d, KODE, ATURAN_NORMA);
    assert.equal(h.norma, null);
    const g = h.galat.join('\n');
    assert.ok(!g.includes(PENANDA), g);
    return g;
  };
  assert.match(galat((d) => d.kompetensi.reverse()), /berurutan seperti tes\.json/);
  assert.match(galat((d) => d.kompetensi.pop()), /berurutan seperti tes\.json/);
  assert.match(galat((d) => (d.kompetensi[0].Rendah = '')), /definisi Rendah kosong/);
  assert.match(galat((d) => (d.kompetensi[1].Tinggi = 'x'.repeat(601))), /definisi Tinggi kosong atau terlalu panjang/);
  assert.match(galat((d) => (d.keputusan[0].keputusan = 'Lain')), /seperti skoring\.json/);
  assert.match(galat((d) => (d.keputusan[2].deskripsi = ' ')), /deskripsi keputusan ke-3/);
  assert.match(galat((d) => delete d.versi), /versi wajib/);
  assert.deepEqual(periksaNormaSjt(null, KODE, ATURAN_NORMA).galat, ['sjt-norma.json: bukan objek']);
});
