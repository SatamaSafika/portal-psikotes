// Membuat akun admin HC. Kata sandi diminta lewat input tersembunyi, tidak pernah lewat argumen.
// Tidak menimpa akun yang sudah ada. Hanya menulis ke dbo.HCIS_Psikotes_Admin (INSERT berparameter).
// Jalankan: npm run admin:buat
import 'dotenv/config';
import argon2 from 'argon2';
import { tutupPool } from '../src/db/pool.js';
import { cariPerUsername, tambahAdmin } from '../src/modules/admin/admin.repo.js';
import { OPSI_ARGON2, PASSWORD_MAKS, PASSWORD_MIN, POLA_USERNAME } from '../src/modules/admin/admin.service.js';
import { tanyaTerlihat, tanyaTersembunyi } from './tanya-terminal.js';

async function main(): Promise<void> {
  if (!process.stdin.isTTY) {
    throw new Error('Jalankan langsung di terminal. Kata sandi tidak boleh dikirim lewat pipe atau argumen.');
  }

  const username = await tanyaTerlihat('Username admin: ');
  if (!POLA_USERNAME.test(username)) {
    throw new Error('Username 3 sampai 50 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.');
  }
  if (await cariPerUsername(username)) {
    throw new Error('Username sudah ada. Akun yang ada tidak ditimpa.');
  }

  const password = await tanyaTersembunyi(`Kata sandi (min. ${PASSWORD_MIN} karakter): `);
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAKS) {
    throw new Error(`Kata sandi harus ${PASSWORD_MIN} sampai ${PASSWORD_MAKS} karakter.`);
  }
  const ulang = await tanyaTersembunyi('Ulangi kata sandi: ');
  if (ulang !== password) {
    throw new Error('Kata sandi tidak sama.');
  }

  await tambahAdmin(username, await argon2.hash(password, OPSI_ARGON2));
  console.log(`Akun admin "${username}" dibuat.`);
}

main()
  .catch((galat: unknown) => {
    // Pesan saja, bukan objek galat lengkap, supaya konfigurasi tidak ikut tercetak.
    console.error('Gagal:', galat instanceof Error ? galat.message : 'galat tidak dikenal');
    process.exitCode = 1;
  })
  .finally(() => tutupPool());
