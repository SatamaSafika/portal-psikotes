// Skoring Papikostik (B-08). Semua data DUMMY dan dibuat di dalam tes; tidak membaca backend/bank atau materi_rahasia.
// Dimensi dummy W, X, Y, Z (bukan susunan bank asli).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adaHitung, adaSkoring, muatSkoring, type AturanPapi } from '../src/config/skoring.js';
import { muatTes } from '../src/config/tes.js';
import { hasilUjianPapi } from '../src/modules/hasil/hasil.service.js';
import type { BahanHitung } from '../src/modules/hasil/hasil.repo.js';
import type { BarisJawaban } from '../src/modules/skoring/koreksi.js';
import { hitungPapi, jawabanPapiHc, kategoriPapi, proporsiPersen, type HasilPapi } from '../src/modules/skoring/papikostik.js';
import type { BankTermuat } from '../src/modules/tes/bank.js';
import { periksaNorma, type BankPapi } from '../src/modules/tes/papikostik.js';

const PENANDA = 'TEKS-DUMMY-JANGAN-BOCOR';
const PASANGAN = [['W', 'X'], ['Y', 'Z'], ['W', 'Y'], ['X', 'Z'], ['W', 'Z'], ['X', 'Y']];
const BANK: BankPapi = {
  versi: 'v1',
  instruksi: 'dummy',
  soal: PASANGAN.map(([a, b], i) => ({
    nomor: i + 1,
    a: { teks: `${PENANDA} ${i + 1}A`, dimensi: a },
    b: { teks: `${PENANDA} ${i + 1}B`, dimensi: b },
  })),
};
// Urutan laporan dummy sengaja tidak alfabetis.
const URUTAN = ['Z', 'Y', 'X', 'W'];
// Skala kecil: 6 nomor, tiap dimensi muncul 3 kali, jadi skor 0 sampai 3.
const ATURAN: AturanPapi = {
  skor_maks: 3,
  kategori: [
    { kategori: 'Rendah', min: 0, maks: 1 },
    { kategori: 'Sedang', min: 2, maks: 2 },
    { kategori: 'Tinggi', min: 3, maks: 3 },
  ],
  ekstrem: { rendah_maks: 0, tinggi_min: 3 },
  kecocokan: { FOREMAN: [{ dimensi: 'W', arah: '>=', ambang: 2 }], SENIOR_MANAGER: [{ dimensi: 'X', arah: '<=', ambang: 1 }] },
};
const WAKTU = { durasi_detik: 1000, anjuran_detik: 900 };
const semua = (pilihan: string): BarisJawaban[] => BANK.soal.map((s) => ({ nomor: s.nomor, jawaban: pilihan, waktu_ms: null }));

test('skor = jumlah pernyataan dimensi yang dipilih, urutan laporan dari norma, kategori dan ekstrem', () => {
  // Semua A: W, Y, W, X, W, X -> W 3, X 2, Y 1, Z 0 (total 6).
  const h = hitungPapi(semua('A'), BANK, URUTAN, ATURAN, 'FOREMAN', WAKTU);
  assert.equal(h.valid, true);
  assert.equal(h.alasan_tidak_valid, null);
  assert.equal(h.jumlah_dijawab, 6);
  assert.deepEqual(h.dimensi, [
    { kode: 'Z', skor: 0, kategori: 'Rendah', ekstrem: true },
    { kode: 'Y', skor: 1, kategori: 'Rendah', ekstrem: false },
    { kode: 'X', skor: 2, kategori: 'Sedang', ekstrem: false },
    { kode: 'W', skor: 3, kategori: 'Tinggi', ekstrem: true },
  ]);
  assert.equal(h.dimensi.reduce((n, d) => n + d.skor, 0), 6);
});

test('kecocokan: hanya dimensi penentu level ujian, dibandingkan dengan skor bulat', () => {
  const f = hitungPapi(semua('A'), BANK, URUTAN, ATURAN, 'FOREMAN', WAKTU);
  assert.deepEqual(f.kecocokan, [{ dimensi: 'W', skor: 3, proporsi_persen: 100, arah: '>=', ambang: 2, sesuai: true }]);
  // Semua B: X, Z, Y, Z, Z, Y -> W 0: Belum sesuai.
  assert.equal(hitungPapi(semua('B'), BANK, URUTAN, ATURAN, 'FOREMAN', WAKTU).kecocokan[0].sesuai, false);
});

test('kecocokan Senior Manager terbalik: makin rendah makin sesuai, batas ambang termasuk', () => {
  const a = hitungPapi(semua('A'), BANK, URUTAN, ATURAN, 'SENIOR_MANAGER', WAKTU);
  assert.deepEqual(a.kecocokan, [{ dimensi: 'X', skor: 2, proporsi_persen: 67, arah: '<=', ambang: 1, sesuai: false }]);
  const tepat = { ...ATURAN, kecocokan: { SENIOR_MANAGER: [{ dimensi: 'X' as const, arah: '<=' as const, ambang: 2 }] } };
  assert.equal(hitungPapi(semua('A'), BANK, URUTAN, tepat, 'SENIOR_MANAGER', WAKTU).kecocokan[0].sesuai, true);
  const naik = { ...ATURAN, kecocokan: { FOREMAN: [{ dimensi: 'X' as const, arah: '>=' as const, ambang: 2 }] } };
  assert.equal(hitungPapi(semua('A'), BANK, URUTAN, naik, 'FOREMAN', WAKTU).kecocokan[0].sesuai, true);
});

test('level tanpa aturan kecocokan: skor tetap dihitung, kecocokan kosong', () => {
  const h = hitungPapi(semua('A'), BANK, URUTAN, ATURAN, 'MANAGER', WAKTU);
  assert.equal(h.valid, true);
  assert.deepEqual(h.kecocokan, []);
});

test('belum lengkap: tidak diinterpretasi (tanpa skor, kategori, kecocokan)', () => {
  const h = hitungPapi(semua('A').slice(0, 5), BANK, URUTAN, ATURAN, 'FOREMAN', WAKTU);
  assert.deepEqual(
    { valid: h.valid, alasan: h.alasan_tidak_valid, dijawab: h.jumlah_dijawab, dimensi: h.dimensi, kecocokan: h.kecocokan },
    { valid: false, alasan: 'BELUM_LENGKAP', dijawab: 5, dimensi: [], kecocokan: [] },
  );
  // Jawaban kosong tidak dihitung sebagai dijawab.
  const kosong = semua('A');
  kosong[2] = { nomor: 3, jawaban: null, waktu_ms: null };
  assert.equal(hitungPapi(kosong, BANK, URUTAN, ATURAN, 'FOREMAN', WAKTU).alasan_tidak_valid, 'BELUM_LENGKAP');
});

test('jawaban tidak sah: pilihan selain A/B, nomor asing, atau nomor ganda', () => {
  const kasus: BarisJawaban[][] = [
    [...semua('A').slice(0, 5), { nomor: 6, jawaban: 'C', waktu_ms: null }],
    [...semua('A'), { nomor: 7, jawaban: 'A', waktu_ms: null }],
    [...semua('A'), { nomor: 1, jawaban: 'B', waktu_ms: null }],
  ];
  for (const j of kasus) {
    const h = hitungPapi(j, BANK, URUTAN, ATURAN, 'FOREMAN', WAKTU);
    assert.equal(h.valid, false);
    assert.equal(h.alasan_tidak_valid, 'TIDAK_SAH');
    assert.deepEqual(h.dimensi, []);
  }
});

test('norma tidak cocok dengan bank: galat konfigurasi dilempar (dicoba lagi), tanpa kode dimensi', () => {
  for (const urutan of [['Z', 'Y', 'X'], ['Z', 'Y', 'X', 'V'], ['Z', 'Y', 'X', 'W', 'V']]) {
    assert.throws(
      () => hitungPapi(semua('A'), BANK, urutan, ATURAN, 'FOREMAN', WAKTU),
      (e: Error) => !/\b[V-Z]\b/.test(e.message) && /tidak sama/.test(e.message),
    );
  }
});

test('durasi dan kelebihan dari jam server: maks(0, durasi - anjuran)', () => {
  const k = (durasi: number | null): [number | null, number | null] => {
    const h = hitungPapi(semua('A'), BANK, URUTAN, ATURAN, 'FOREMAN', { durasi_detik: durasi, anjuran_detik: 900 });
    return [h.durasi_detik, h.kelebihan_detik];
  };
  assert.deepEqual(k(1000), [1000, 100]);
  assert.deepEqual(k(900), [900, 0]);
  assert.deepEqual(k(600), [600, 0]);
  assert.deepEqual(k(null), [null, null]);
  // Hasil tidak valid tetap membawa durasi (baris durasi tetap bisa dicetak).
  const b = hitungPapi(semua('A').slice(0, 2), BANK, URUTAN, ATURAN, 'FOREMAN', WAKTU);
  assert.deepEqual([b.durasi_detik, b.kelebihan_detik, b.anjuran_detik], [1000, 100, 900]);
});

test('proporsi skor/9 dibulatkan setengah ke atas tanpa float: 5 = 56%, 4 = 44%', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => proporsiPersen(s, 9)), [0, 11, 22, 33, 44, 56, 67, 78, 89, 100]);
  for (let s = 0; s <= 9; s++) assert.equal(proporsiPersen(s, 9), Math.round((s * 100) / 9));
});

test('Detail jawaban HC: kode dimensi yang dipilih per nomor, tanpa teks pernyataan', () => {
  const j = semua('A');
  j[1] = { nomor: 2, jawaban: 'B', waktu_ms: null };
  j.pop();
  const hc = jawabanPapiHc(j, BANK);
  assert.equal(hc.length, 6);
  assert.deepEqual(hc[0], { nomor: 1, jawaban: 'A', dimensi: 'W' });
  assert.deepEqual(hc[1], { nomor: 2, jawaban: 'B', dimensi: 'Z' });
  assert.deepEqual(hc[5], { nomor: 6, jawaban: null, dimensi: null });
  assert.ok(!JSON.stringify(hc).includes(PENANDA));
});

// ---------- norma ----------

function normaDummy(): any {
  const teks = (k: string, kat: string) => ({ interpretasi: `${PENANDA} ${k} ${kat} i`, kesimpulan: `${PENANDA} ${k} ${kat} k` });
  return {
    versi: 'norma-dummy',
    dimensi: URUTAN.map((k) => ({ kode: k, nama: `${PENANDA} nama ${k}`, Tinggi: teks(k, 'T'), Sedang: teks(k, 'S'), Rendah: teks(k, 'R') })),
    definisi_penentu: {
      FOREMAN: { W: { nama: `${PENANDA} W`, definisi: `${PENANDA} def W` } },
      SENIOR_MANAGER: { X: { nama: `${PENANDA} X`, definisi: `${PENANDA} def X` } },
    },
  };
}

function galatAman(galat: string[]): void {
  const s = galat.join('\n');
  assert.ok(!s.includes(PENANDA), s);
  assert.ok(!/\b[V-Z]\b/.test(s), s);
}

test('norma dummy lengkap lolos dan urutannya dipertahankan', () => {
  const h = periksaNorma(normaDummy(), BANK, ATURAN.kecocokan);
  assert.deepEqual(h.galat, []);
  assert.deepEqual(h.norma!.dimensi.map((d) => d.kode), URUTAN);
});

test('norma rusak ditolak tanpa membocorkan teks atau kode dimensi', () => {
  const kasus: [string, (n: any) => void, RegExp][] = [
    ['dimensi kurang', (n) => n.dimensi.pop(), /tidak sama dengan bank/],
    ['dimensi asing', (n) => (n.dimensi[0].kode = 'V'), /tidak sama dengan bank/],
    ['kode ganda', (n) => (n.dimensi[1].kode = 'Z'), /kode ganda/],
    ['teks kategori kosong', (n) => (n.dimensi[2].Rendah.kesimpulan = '  '), /teks Rendah kosong/],
    ['teks terlalu panjang', (n) => (n.dimensi[0].Tinggi.interpretasi = 'a'.repeat(601)), /terlalu panjang/],
    ['definisi penentu hilang', (n) => delete n.definisi_penentu.SENIOR_MANAGER, /definisi dimensi penentu SENIOR_MANAGER belum lengkap/],
    ['versi kosong', (n) => (n.versi = ''), /versi wajib/],
  ];
  for (const [nama, ubah, pola] of kasus) {
    const n = normaDummy();
    ubah(n);
    const h = periksaNorma(n, BANK, ATURAN.kecocokan);
    assert.equal(h.norma, null, nama);
    assert.match(h.galat.join('\n'), pola, nama);
    galatAman(h.galat);
  }
  assert.match(periksaNorma(null, BANK, ATURAN.kecocokan).galat.join(), /bukan objek/);
});

// ---------- hasil ujian ----------

const BAHAN: BahanHitung = {
  jenis_tes: 'PAPI',
  bank_versi: 'v1',
  level: 'FOREMAN',
  durasi_detik: 950,
  jumlah_dijawab_lama: null,
  jawaban: semua('A'),
};

test('hasil ujian PAPI: tanpa benar/salah dan tanpa kategori keseluruhan; rinci di hasil_rinci', () => {
  const norma = periksaNorma(normaDummy(), BANK, ATURAN.kecocokan).norma!;
  const bank = { versi: 'v1', papi: BANK, norma } as unknown as BankTermuat;
  const skoring = { ...muatSkoring(), PAPI: ATURAN };
  const h = hasilUjianPapi(BAHAN, bank, skoring);
  assert.deepEqual(
    [h.jumlah_benar, h.jumlah_salah, h.skor_mentah, h.kategori, h.skor_akhir, h.n_koran, h.ringkasan_interval],
    [null, null, null, null, null, null, null],
  );
  assert.equal(h.jumlah_dijawab, 6);
  const r = h.hasil_rinci as HasilPapi;
  assert.equal(r.jenis, 'PAPI');
  // Anjuran resmi dari skoring.json (900), bukan durasi uji coba.
  assert.deepEqual([r.anjuran_detik, r.kelebihan_detik], [900, 50]);
  assert.ok(!JSON.stringify(h).includes(PENANDA), 'teks bank/norma tidak ikut tersimpan');
});

test('hasil ujian PAPI: bank atau norma belum tersedia = galat (ujian tetap belum dihitung)', () => {
  const skoring = muatSkoring();
  assert.throws(() => hasilUjianPapi(BAHAN, { versi: 'v1', papi: null, norma: null } as unknown as BankTermuat, skoring), /tanpa Papikostik/);
  assert.throws(() => hasilUjianPapi(BAHAN, { versi: 'v1', papi: BANK, norma: null } as unknown as BankTermuat, skoring), /Norma Papikostik/);
});

test('ukuran hasil rinci 20 dimensi x 9 kemunculan muat di NVARCHAR(4000)', () => {
  // Bank dummy 90 nomor, 20 dimensi huruf A-T, tiap dimensi 9 kali (susunan siklik, bukan susunan asli).
  const kode = 'ABCDEFGHIJKLMNOPQRST'.split('');
  const soal = Array.from({ length: 90 }, (_, i) => ({
    nomor: i + 1,
    a: { teks: 't', dimensi: kode[i % 20] },
    b: { teks: 't', dimensi: kode[(i + 1 + Math.floor(i / 20)) % 20] },
  }));
  const besar: BankPapi = { versi: 'v1', instruksi: 'x', soal };
  const jawaban = soal.map((s) => ({ nomor: s.nomor, jawaban: 'A', waktu_ms: null }));
  const skoring = muatSkoring();
  const h = hitungPapi(jawaban, besar, kode, skoring.PAPI, 'KOORDINATOR', { durasi_detik: 1234, anjuran_detik: 900 });
  assert.equal(h.valid, true);
  assert.equal(h.dimensi.length, 20);
  assert.ok(JSON.stringify(h).length < 4000, `panjang ${JSON.stringify(h).length}`);
});

// ---------- konfigurasi di repo ----------

test('skoring.json PAPI sesuai keputusan: kategori, ekstrem, dimensi penentu D-25', () => {
  const p = muatSkoring().PAPI;
  assert.equal(p.skor_maks, 9);
  assert.deepEqual([0, 3, 4, 5, 6, 9].map((s) => kategoriPapi(s, p)), ['Rendah', 'Rendah', 'Sedang', 'Sedang', 'Tinggi', 'Tinggi']);
  assert.deepEqual(p.ekstrem, { rendah_maks: 1, tinggi_min: 8 });
  const ringkas = Object.fromEntries(Object.entries(p.kecocokan).map(([lv, d]) => [lv, d!.map((x) => `${x.dimensi}${x.arah}${x.ambang}`)]));
  assert.deepEqual(ringkas, {
    FOREMAN: ['L>=5', 'P>=5'],
    SUPERVISOR: ['W>=5', 'F>=5'],
    KOORDINATOR: ['N>=5', 'G>=5', 'A>=5'],
    MANAGER: ['R>=5', 'C>=5'],
    SENIOR_MANAGER: ['X<=4', 'B<=4'],
  });
});

test('setiap level yang memakai Papikostik di tes.json punya aturan kecocokan', () => {
  const kc = muatSkoring().PAPI.kecocokan as Record<string, unknown>;
  for (const [level, l] of Object.entries(muatTes().level)) {
    if (l.tes.includes('PAPI')) assert.ok(kc[level], `${level} tanpa aturan kecocokan`);
  }
});

test('PAPI diambil penjadwal hitung, tetapi tetap tanpa kunci jawaban', () => {
  assert.equal(adaHitung('PAPI'), true);
  assert.equal(adaSkoring('PAPI'), false);
  assert.equal(adaHitung('SJT'), false);
});
