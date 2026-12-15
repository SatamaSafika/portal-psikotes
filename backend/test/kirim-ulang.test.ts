// Kirim ulang dengan token yang sama: membuka token tersimpan. Kunci acak khusus tes, token dummy.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { lupakanKunciToken, sandiToken } from '../src/lib/sandi-token.js';
import { bukaSemuaToken, teksKuota } from '../src/modules/token/kirim-ulang.js';
import { GalatPermintaan } from '../src/modules/token/sesi.service.js';
import { buatTokenPeserta } from '../src/modules/token/token.js';
import type { JenisTes } from '../src/modules/token/undangan.js';

function pakaiKunci(): void {
  process.env.TOKEN_KUNCI = randomBytes(32).toString('base64');
  lupakanKunciToken();
}
const baris = (tes: JenisTes, token_sandi: string | null) => ({ tes, tanggal: '2026-12-16', waktu_buka: '08:00', waktu_tutup: '09:00', token_sandi });

test('token yang dikirim ulang sama persis dan sandinya tidak ikut di hasil', () => {
  pakaiKunci();
  const [a, b] = [buatTokenPeserta(), buatTokenPeserta()];
  const hasil = bukaSemuaToken([baris('KORAN', sandiToken(a)), baris('TIU5', sandiToken(b))]);
  assert.deepEqual(hasil.map((x) => [x.tes, x.token]), [['KORAN', a], ['TIU5', b]]);
  assert.ok(hasil.every((x) => !('token_sandi' in x)));
});

test('token lama yang tidak disimpan: ditolak semua, menyebut tesnya dan menyarankan token baru', () => {
  pakaiKunci();
  const token = buatTokenPeserta();
  assert.throws(
    () => bukaSemuaToken([baris('KORAN', sandiToken(token)), baris('TIU6', null)]),
    (e: unknown) => e instanceof GalatPermintaan && e.status === 409 && /TIU 6 dibuat sebelum token disimpan/.test(e.message) && !e.message.includes(token),
  );
});

test('token tersimpan tetapi kunci berbeda: pesan lain, log tanpa token', (t) => {
  const log = t.mock.method(console, 'error', () => undefined);
  pakaiKunci();
  const token = buatTokenPeserta();
  const sandi = sandiToken(token);
  pakaiKunci();
  assert.throws(
    () => bukaSemuaToken([baris('TIU5', sandi)]),
    (e: unknown) => e instanceof GalatPermintaan && e.status === 409 && /tidak dapat dibuka di server ini/.test(e.message),
  );
  const teks = log.mock.calls.map((c) => c.arguments.join(' ')).join(' ');
  assert.ok(teks.length > 0 && !teks.includes(token) && !teks.includes(sandi));
});

test('kuota: satu angka bila sama, rentang bila berbeda', () => {
  assert.equal(teksKuota([40, 40, 40]), '40');
  assert.equal(teksKuota([40, 42, 41]), '40 sampai 42');
});
