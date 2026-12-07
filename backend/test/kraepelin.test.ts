// B-06: empat aspek Kraepelin dan cek kewajaran (docs/tes/kraepelin.md, D-09, D-17, K-29).
// Semua data DUMMY: deret benar/salah per interval dibuat di dalam tes, hasil harapan dihitung tangan.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { muatSkoring, validasiSkoring } from '../src/config/skoring.js';
import type { Interval } from '../src/modules/skoring/koreksi.js';
import { nKoran } from '../src/modules/skoring/koreksi.js';
import { hitungKraepelin, kvKurangDari, nilaiKv } from '../src/modules/skoring/kraepelin.js';

const S = muatSkoring();
const K = S.KORAN;

/** 22 interval dari deret benar (dan salah, bila ada); sisa interval kosong. */
function interval(benar: number[], salah: number[] = []): Interval[] {
  return Array.from({ length: 22 }, (_, i) => {
    const b = benar[i] ?? 0;
    const s = salah[i] ?? 0;
    return { dikerjakan: b + s, benar: b, salah: s };
  });
}

const hitung = (iv: Interval[]) => {
  const benar = iv.reduce((n, x) => n + x.benar, 0);
  return hitungKraepelin(iv, nKoran(benar, K.pembagi), K.kategori_dan_skor, K.aspek);
};

test('contoh dokumen: B 302 dalam 22 interval, rata-rata 13,73, SD 1,80, KV 13,1 -> Kestabilan 3 (Rata-Rata)', () => {
  // Deret dummy dengan jumlah 302 dan jumlah kuadrat 4214 (SD sampel 1,80).
  const benar = [19, 15, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 8, 12, 13, 13, 13, 13];
  const h = hitung(interval(benar));
  assert.equal(h.rata_rata_benar!.toFixed(2), '13.73');
  assert.equal(h.kestabilan.nilai!.toFixed(1), '13.1');
  assert.deepEqual({ skor: h.kestabilan.skor, kategori: h.kestabilan.kategori }, { skor: 3, kategori: 'Rata-Rata' });
  assert.equal(h.interval_dihitung, 22);
  // N = 302/22 = 13,7 -> 14 -> Rata-Rata (11 sampai < 16), sama dengan skor Koran sekarang.
  assert.deepEqual(h.ketahanan, { nilai: 14, skor: 3, kategori: 'Rata-Rata' });
  assert.equal(h.lolos_kewajaran, true);
});

test('batas Ketahanan sama dengan skor Koran sekarang: B 120->1, 121->2, 230->2, 231->3, 450->4, 451->5', () => {
  for (const [b, skor] of [[120, 1], [121, 2], [230, 2], [231, 3], [450, 4], [451, 5]] as const) {
    // B dibagi rata ke 22 interval (sisa ke interval awal), semua benar.
    const deret = Array.from({ length: 22 }, (_, i) => Math.floor(b / 22) + (i < b % 22 ? 1 : 0));
    assert.equal(hitung(interval(deret)).ketahanan.skor, skor, `B ${b}`);
  }
});

test('batas Ketelitian (S / 22): S 10->5, 11->4, 21->4, 22->3, 32->3, 33->2, 43->2, 44->1', () => {
  for (const [s, skor] of [[10, 5], [11, 4], [21, 4], [22, 3], [32, 3], [33, 2], [43, 2], [44, 1]] as const) {
    const salah = Array.from({ length: 22 }, (_, i) => Math.floor(s / 22) + (i < s % 22 ? 1 : 0));
    const h = hitung(interval(Array(22).fill(20), salah));
    assert.equal(h.ketelitian.skor, skor, `S ${s}`);
    assert.equal(h.ketelitian.nilai, Math.round((s / 22) * 10_000) / 10_000);
  }
});

test('batas Kualitas tepat di ambang (tanpa pembulatan): 86->1, 87->2, 89->2, 90->3, 93->4, 95->4, 96->5', () => {
  // 100 jawaban di satu interval pertama: B benar dan 100 - B salah -> Kualitas = B persen persis.
  for (const [b, skor] of [[86, 1], [87, 2], [89, 2], [90, 3], [93, 4], [95, 4], [96, 5]] as const) {
    assert.equal(hitung(interval([b], [100 - b])).kualitas.skor, skor, `Kualitas ${b}`);
  }
  // 86,9% tetap skor 1: tidak dibulatkan menjadi 87 (K-19).
  // 9 interval 87 benar/13 salah + 1 interval 86/14 -> B 869, S 131 -> 86,9%.
  const benar = [...Array(9).fill(87), 86];
  const salah = [...Array(9).fill(13), 14];
  const h = hitung(interval(benar, salah));
  assert.equal(h.kualitas.nilai, 86.9);
  assert.equal(h.kualitas.skor, 1);
});

test('batas Kestabilan tepat di ambang: KV persis 8, 12, 16, 20 masuk kategori yang lebih buruk', () => {
  // Deret tiga interval dengan KV tepat (dicari dengan bilangan bulat, lalu dicek di sini).
  for (const [deret, t, skor] of [
    [[23, 25, 27], 8, 4],
    [[22, 25, 28], 12, 3],
    [[21, 25, 29], 16, 2],
    [[4, 5, 6], 20, 1],
  ] as const) {
    const h = hitung(interval([...deret]));
    assert.equal(h.kestabilan.nilai, t, `KV ${t}`);
    assert.equal(h.kestabilan.skor, skor, `KV tepat ${t} bukan "< ${t}"`);
    // Tipis di bawah ambang (deret x 10, ujung digeser 1, mis. 40/50/60 -> 41/50/59): satu kategori lebih baik.
    const lebihStabil = hitung(interval([deret[0] * 10 + 1, deret[1] * 10, deret[2] * 10 - 1]));
    assert.ok(lebihStabil.kestabilan.nilai! < t, `KV di bawah ${t}`);
    assert.equal(lebihStabil.kestabilan.skor, skor + 1, `KV tipis di bawah ${t}`);
  }
});

test('perbandingan KV bilangan bulat sama dengan perbandingan desimal di luar titik ambang', () => {
  let seed = 3;
  const acak = (m: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % m;
  for (let i = 0; i < 5000; i++) {
    const n = 2 + acak(21);
    const deret = Array.from({ length: n }, () => acak(46));
    const s1 = deret.reduce((a, b) => a + b, 0);
    if (s1 === 0) continue;
    const s2 = deret.reduce((a, b) => a + b * b, 0);
    const kv = nilaiKv(n, s1, s2);
    for (const t of [8, 12, 16, 20]) {
      if (Math.abs(kv - t) < 1e-9) continue;
      assert.equal(kvKurangDari(n, s1, s2, t), kv < t, `deret ${deret.join(',')} t ${t}`);
    }
  }
});

test('D-09: peserta selesai lebih awal, KV dan rata-rata hanya atas interval sampai jawaban terakhir', () => {
  // Selesai di interval 10; interval 11-22 kosong setelah selesai.
  const benar = [40, 42, 44, 40, 42, 44, 40, 42, 44, 40];
  const h = hitung(interval(benar));
  assert.equal(h.interval_dihitung, 10);
  assert.equal(h.rata_rata_benar, 41.8);
  const s1 = 418;
  const s2 = benar.reduce((a, b) => a + b * b, 0);
  assert.equal(h.kestabilan.nilai, Math.round(nilaiKv(10, s1, s2) * 10_000) / 10_000);
  assert.equal(h.kestabilan.skor, 5); // KV sekitar 4,1 < 8
  // Interval kosong setelah selesai bukan tanda tidak wajar.
  assert.equal(h.lolos_kewajaran, true);
  // Ketahanan dan Ketelitian tetap dibagi 22: N = 418 / 22 = 19.
  assert.equal(h.ketahanan.nilai, 19);
});

test('cek kewajaran: interval kosong di tengah tidak lolos, kosong setelah selesai lolos, Kualitas <= 30% tidak lolos', () => {
  const tengahKosong = hitung(interval([20, 20, 0, 20, 20]));
  assert.equal(tengahKosong.lolos_kewajaran, false);
  assert.deepEqual(tengahKosong.alasan_kewajaran, ['interval_kosong']);

  const selesaiAwal = hitung(interval([20, 20, 20]));
  assert.equal(selesaiAwal.lolos_kewajaran, true);
  assert.deepEqual(selesaiAwal.alasan_kewajaran, []);

  // 30% persis: tidak lolos (<= 30). 31%: lolos.
  assert.deepEqual(hitung(interval([30, 30], [70, 70])).alasan_kewajaran, ['kualitas_rendah']);
  assert.equal(hitung(interval([31, 31], [69, 69])).lolos_kewajaran, true);
});

test('K-29: tanpa jawaban sama sekali -> Kualitas dan Kestabilan tidak dapat dihitung, tidak lolos kewajaran', () => {
  const h = hitung(interval([]));
  assert.deepEqual(h.kualitas, { nilai: null, skor: null, kategori: null });
  assert.deepEqual(h.kestabilan, { nilai: null, skor: null, kategori: null });
  assert.equal(h.rata_rata_benar, null);
  assert.equal(h.interval_dihitung, 0);
  assert.deepEqual(h.alasan_kewajaran, ['tanpa_jawaban']);
  // Ketahanan dan Ketelitian tetap ada (N = 0, S = 0).
  assert.deepEqual(h.ketahanan, { nilai: 0, skor: 1, kategori: 'Kurang Sekali' });
  assert.equal(h.ketelitian.skor, 5);
});

test('K-29: hanya satu interval berisi jawaban -> Kestabilan tidak dapat dihitung, aspek lain tetap', () => {
  const h = hitung(interval([25]));
  assert.deepEqual(h.kestabilan, { nilai: null, skor: null, kategori: null });
  assert.equal(h.kualitas.skor, 5);
  assert.equal(h.interval_dihitung, 1);
});

test('skoring.json: aspek wajib ada dan ambang harus konsisten', () => {
  assert.deepEqual(validasiSkoring(JSON.parse(JSON.stringify(S))), []);
  const ubah = (f: (d: any) => void): string[] => {
    const d = JSON.parse(JSON.stringify(S));
    f(d);
    return validasiSkoring(d);
  };
  assert.match(ubah((d) => delete d.KORAN.aspek).join('\n'), /KORAN\.aspek wajib diisi/);
  assert.match(ubah((d) => (d.KORAN.aspek.kualitas.ambang = [90, 87, 93, 96])).join('\n'), /kualitas: ambang harus menaik/);
  assert.match(ubah((d) => (d.KORAN.aspek.kestabilan.ambang = [20, 16, 12])).join('\n'), /kestabilan: ambang harus berisi 4 angka/);
  assert.match(ubah((d) => (d.KORAN.aspek.kestabilan.ambang = [20, 16, 12, 8.5])).join('\n'), /kestabilan: ambang harus bilangan bulat/);
  assert.match(ubah((d) => (d.KORAN.aspek.ketelitian.ambang = [2, 1.5, 1, 0.555])).join('\n'), /paling banyak 2 desimal/);
  assert.match(ubah((d) => (d.KORAN.aspek.ketelitian.arah = 'naik')).join('\n'), /ketelitian: arah harus "turun"/);
  assert.match(ubah((d) => (d.KORAN.aspek.kategori = ['a', 'b'])).join('\n'), /5 nama kategori/);
  assert.match(ubah((d) => (d.KORAN.aspek.kewajaran_kualitas_maks_persen = 101)).join('\n'), /kewajaran_kualitas_maks_persen/);
});
