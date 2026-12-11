// SJT (B-09). Semua data DUMMY dan dibuat di dalam tes; tidak membaca backend/bank atau materi_rahasia.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { durasiDetik } from '../src/config/durasi.js';
import { FOLDER_CONFIG } from '../src/config/jalur.js';
import { validasiSkoring } from '../src/config/skoring.js';
import { jumlahSoalSjt, muatTes, validasiTes, type KonfigurasiTes } from '../src/config/tes.js';
import { bankMemuat, type BankTermuat } from '../src/modules/tes/bank.js';
import { latihanPublik } from '../src/modules/tes/latihan.js';
import { jumlahNomor, validasiJawabanTiu } from '../src/modules/tes/pengerjaan.validasi.js';
import {
  PILIHAN_SJT_MAKS,
  SITUASI_SJT_MAKS,
  periksaSjt,
  soalPublikSjt,
  soalSjtLevel,
  urutanKompetensi,
  type BankSjt,
} from '../src/modules/tes/sjt.js';
import { tesTersedia } from '../src/modules/token/sesi.service.js';

const ASLI = muatTes();
// Susunan kecil dengan kode kompetensi dummy: Foreman 1 KX + 2 KY, Supervisor 2 KX + 1 KY.
const K: KonfigurasiTes = {
  ...ASLI,
  tes: {
    ...ASLI.tes,
    SJT: { jumlah_pilihan: 4, kompetensi: ['KX', 'KY'], distribusi: { FOREMAN: { KX: 1, KY: 2 }, SUPERVISOR: { KX: 2, KY: 1 } } },
  },
};
const PENANDA = 'TEKS-DUMMY-JANGAN-BOCOR';
const BOBOT = [3, 1, 4, 2];

function soalDummy(kode: string[]) {
  return kode.map((kompetensi, i) => ({
    nomor: i + 1,
    kompetensi,
    situasi: `${PENANDA} situasi ${i + 1}`,
    pilihan: ['A', 'B', 'C', 'D'].map((huruf, j) => ({ huruf, teks: `${PENANDA} pilihan ${huruf}`, bobot: BOBOT[j] })),
  }));
}

function bankDummy(): { versi: string; level: Record<string, { soal: ReturnType<typeof soalDummy> }> } {
  return {
    versi: 'dummy',
    level: { FOREMAN: { soal: soalDummy(['KX', 'KY', 'KY']) }, SUPERVISOR: { soal: soalDummy(['KX', 'KX', 'KY']) } },
  };
}

/** Pesan galat tidak boleh memuat teks soal, kode kompetensi dummy, atau angka bobot sebagai isi. */
function galatAman(galat: string[]): void {
  const semua = galat.join('\n');
  assert.ok(!semua.includes(PENANDA), semua);
  assert.ok(!/\bK[XY]\b/.test(semua), semua);
}

const galatDari = (ubah: (d: ReturnType<typeof bankDummy>) => void): string[] => {
  const d = bankDummy();
  ubah(d);
  const h = periksaSjt(d, K);
  assert.equal(h.sjt, null);
  galatAman(h.galat);
  return h.galat;
};

// ---------- konfigurasi ----------

test('tes.json repo: SJT valid dan jumlah soal per level sesuai distribusi (D-32)', () => {
  assert.deepEqual(validasiTes(ASLI), []);
  const n = (['FOREMAN', 'SUPERVISOR', 'KOORDINATOR', 'MANAGER', 'SENIOR_MANAGER'] as const).map((l) => jumlahSoalSjt(ASLI, l));
  assert.deepEqual(n, [5, 8, 11, 13, 18]);
  assert.equal(jumlahSoalSjt(ASLI, 'OPERATOR'), 0);
  assert.equal(jumlahNomor('SJT', ASLI, 'MANAGER'), 13);
  assert.equal(jumlahNomor('SJT', ASLI), 0);
});

test('tes.json: SJT tanpa distribusi untuk level berpaket SJT, atau kompetensi asing, ditolak', () => {
  const tanpa = structuredClone(ASLI);
  delete tanpa.tes.SJT.distribusi.MANAGER;
  assert.match(validasiTes(tanpa).join('\n'), /SJT\.distribusi\.MANAGER wajib diisi/);
  const asing = structuredClone(ASLI);
  (asing.tes.SJT.distribusi.FOREMAN as Record<string, number>).ZZ = 1;
  assert.match(validasiTes(asing).join('\n'), /kompetensi tidak dikenal/);
  const ganda = structuredClone(ASLI);
  ganda.tes.SJT.kompetensi = ['DM', 'DM'];
  assert.match(validasiTes(ganda).join('\n'), /tanpa ganda/);
  const tanpaSjt = structuredClone(ASLI) as unknown as { tes: Record<string, unknown> };
  delete tanpaSjt.tes.SJT;
  assert.match(validasiTes(tanpaSjt).join('\n'), /tes\.SJT wajib diisi/);
});

test('skoring.json: durasi SJT per level 10/15/20/25/30 menit, wajib lengkap', () => {
  const salinan = (): any => JSON.parse(readFileSync(join(FOLDER_CONFIG, 'skoring.json'), 'utf8'));
  assert.deepEqual(salinan().durasi_detik.SJT, { FOREMAN: 600, SUPERVISOR: 900, KOORDINATOR: 1200, MANAGER: 1500, SENIOR_MANAGER: 1800 });
  const kurang = salinan();
  delete kurang.durasi_detik.SJT.KOORDINATOR;
  assert.match(validasiSkoring(kurang).join('\n'), /durasi_detik\.SJT\.KOORDINATOR/);
  const operator = salinan();
  operator.durasi_detik.SJT.OPERATOR = 600;
  assert.match(validasiSkoring(operator).join('\n'), /tidak memakai SJT/);
  const tanpa = salinan();
  delete tanpa.durasi_detik.SJT;
  assert.match(validasiSkoring(tanpa).join('\n'), /durasi_detik\.SJT wajib/);
});

test('durasiDetik: SJT menurut level, tanpa level melempar galat', () => {
  const lama = process.env.DURASI_UJI_DETIK;
  delete process.env.DURASI_UJI_DETIK;
  try {
    assert.equal(durasiDetik('SJT', 'FOREMAN'), 600);
    assert.equal(durasiDetik('SJT', 'SENIOR_MANAGER'), 1800);
    assert.equal(durasiDetik('TIU5'), 600);
    assert.throws(() => durasiDetik('SJT'), /Durasi SJT/);
    assert.throws(() => durasiDetik('SJT', 'OPERATOR'), /Durasi SJT/);
  } finally {
    if (lama !== undefined) process.env.DURASI_UJI_DETIK = lama;
  }
});

// ---------- pemeriksaan bank ----------

test('bank dummy lengkap lolos, teks dirapikan, urutan kompetensi mengikuti distribusi', () => {
  const d = bankDummy();
  d.level.FOREMAN.soal[0].situasi = `  ${d.level.FOREMAN.soal[0].situasi}  `;
  const h = periksaSjt(d, K);
  assert.deepEqual(h.galat, []);
  assert.equal(h.sjt?.level.FOREMAN?.soal[0].situasi, `${PENANDA} situasi 1`);
  assert.deepEqual(urutanKompetensi(K, 'SUPERVISOR'), ['KX', 'KX', 'KY']);
});

test('level yang tidak ada di berkas berarti belum tersedia, bukan galat', () => {
  const d = bankDummy();
  delete (d.level as Record<string, unknown>).SUPERVISOR;
  const sjt = periksaSjt(d, K).sjt;
  assert.ok(sjt);
  assert.ok(soalSjtLevel(sjt, 'FOREMAN'));
  assert.equal(soalSjtLevel(sjt, 'SUPERVISOR'), null);
  assert.equal(soalSjtLevel(null, 'FOREMAN'), null);
});

test('bank rusak ditolak seluruhnya, galat tanpa teks dan tanpa kode kompetensi', () => {
  assert.match(galatDari((d) => d.level.FOREMAN.soal.pop()).join(), /jumlah soal 2, seharusnya 3/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[1].nomor = 5)).join(), /harus bernomor 2/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[0].kompetensi = 'KY')).join(), /kompetensi tidak sesuai/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[0].situasi = ' ')).join(), /situasi kosong/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[0].situasi = 'x'.repeat(SITUASI_SJT_MAKS + 1))).join(), /terlalu panjang/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[0].pilihan[1].teks = 'x'.repeat(PILIHAN_SJT_MAKS + 1))).join(), /pilihan B kosong atau terlalu panjang/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[0].pilihan[2].huruf = 'E')).join(), /harus berhuruf C/);
  assert.match(galatDari((d) => d.level.FOREMAN.soal[0].pilihan.pop()).join(), /harus berisi 4 pilihan/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[0].pilihan[0].bobot = 1)).join(), /1 sampai 4 masing-masing sekali/);
  assert.match(galatDari((d) => (d.level.FOREMAN.soal[0].pilihan[0].bobot = 2.5)).join(), /bobot pilihan tidak sah/);
  assert.match(galatDari((d) => (d.level.DIREKTUR = d.level.FOREMAN)).join(), /level DIREKTUR tidak dikenal/);
  assert.match(galatDari((d) => (d.level.OPERATOR = d.level.FOREMAN)).join(), /tidak memakai SJT/);
  assert.match(galatDari((d) => (d.level = {})).join(), /belum ada level/);
  assert.deepEqual(periksaSjt(null, K).galat, ['sjt.json: bukan objek']);
  assert.deepEqual(periksaSjt({ level: [] }, K).galat, ['sjt.json: level harus berupa objek']);
});

test('soal publik tanpa bobot dan tanpa kompetensi, urutan tetap', () => {
  const sjt = periksaSjt(bankDummy(), K).sjt as BankSjt;
  const publik = soalPublikSjt(soalSjtLevel(sjt, 'SUPERVISOR')!);
  assert.deepEqual(publik.map((s) => s.nomor), [1, 2, 3]);
  assert.deepEqual(Object.keys(publik[0]).sort(), ['nomor', 'pilihan', 'situasi']);
  assert.deepEqual(Object.keys(publik[0].pilihan[0]).sort(), ['huruf', 'teks']);
  const teks = JSON.stringify(publik);
  assert.ok(!/bobot|kompetensi|"K[XY]"/.test(teks), teks);
});

// ---------- ketersediaan, jawaban, latihan ----------

test('ketersediaan: SJT hanya bila sjt.json sah, dan per level bila level diberikan', () => {
  const sjt = periksaSjt({ ...bankDummy(), level: { FOREMAN: bankDummy().level.FOREMAN } }, K).sjt;
  assert.deepEqual(tesTersedia({ papi: null, sjt: null }), ['KORAN', 'TIU5', 'TIU6']);
  assert.deepEqual(tesTersedia({ papi: null, sjt }), ['KORAN', 'TIU5', 'TIU6', 'SJT']);
  assert.deepEqual(tesTersedia({ papi: null, sjt }, 'FOREMAN'), ['KORAN', 'TIU5', 'TIU6', 'SJT']);
  assert.deepEqual(tesTersedia({ papi: null, sjt }, 'SUPERVISOR'), ['KORAN', 'TIU5', 'TIU6']);
  assert.equal(bankMemuat({ papi: null, sjt }, 'SJT', 'FOREMAN'), true);
  assert.equal(bankMemuat({ papi: null, sjt }, 'SJT', 'SUPERVISOR'), false);
  assert.equal(bankMemuat({ papi: null, sjt: null }, 'KORAN', 'OPERATOR'), true);
});

test('jawaban SJT: A sampai D atau kosong, nomor dalam jumlah soal level, level wajib', () => {
  const ok = validasiJawabanTiu('SJT', [{ nomor: 1, jawaban: 'A' }, { nomor: 5, jawaban: 'D' }, { nomor: 2, jawaban: null }, { nomor: 3, jawaban: '' }], ASLI, 'FOREMAN');
  assert.deepEqual(ok.galat, []);
  assert.deepEqual(ok.jawaban.map((j) => j.jawaban), ['A', 'D', null, null]);
  for (const salah of [
    [{ nomor: 6, jawaban: 'A' }],
    [{ nomor: 0, jawaban: 'A' }],
    [{ nomor: 1, jawaban: 'E' }],
    [{ nomor: 1, jawaban: 'a' }],
    [{ nomor: 1, jawaban: 'AB' }],
    [{ nomor: 1, jawaban: 1 }],
    [{ nomor: 1, jawaban: 'A' }, { nomor: 1, jawaban: 'B' }],
  ]) {
    assert.ok(validasiJawabanTiu('SJT', salah, ASLI, 'FOREMAN').galat.length > 0, JSON.stringify(salah));
  }
  // Senior Manager 18 soal: nomor 18 sah.
  assert.deepEqual(validasiJawabanTiu('SJT', [{ nomor: 18, jawaban: 'C' }], ASLI, 'SENIOR_MANAGER').galat, []);
  assert.ok(validasiJawabanTiu('SJT', [{ nomor: 1, jawaban: 'A' }], ASLI).galat.length > 0);
  assert.ok(validasiJawabanTiu('SJT', [{ nomor: 1, jawaban: 'A' }], ASLI, 'OPERATOR').galat.length > 0);
});

test('latihan SJT: tanpa contoh soal dan tanpa instruksi dari bank', () => {
  assert.deepEqual(latihanPublik({ sjt: null } as BankTermuat, 'SJT'), { instruksi: null, latihan: [] });
});
