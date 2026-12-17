import 'dotenv/config';
import { app } from './app.js';
import { durasiUji } from './config/durasi.js';
import { muatSkoring } from './config/skoring.js';
import { muatTes } from './config/tes.js';
import { tutupPool } from './db/pool.js';
import { kunciToken } from './lib/sandi-token.js';
import { hitungTertunda } from './modules/hasil/hasil.service.js';
import { batasPengamanUji, batasWaktu } from './modules/tes/batas-waktu.js';
import { tutupOtomatis } from './modules/tes/pengerjaan.repo.js';

// Konfigurasi tes dan skoring diperiksa saat mulai: server tidak jalan bila tidak valid.
muatTes();
muatSkoring();
// Kunci enkripsi token (TOKEN_KUNCI) wajib ada, supaya token yang dibuat selalu bisa ditampilkan ke admin.
kunciToken();
const uji = durasiUji();
if (uji !== null) console.warn(`PERINGATAN: DURASI_UJI_DETIK aktif, semua tes berdurasi ${uji} detik (hanya untuk pengujian).`);
const pengamanUji = batasPengamanUji();
if (pengamanUji !== null) {
  console.warn(`PERINGATAN: BATAS_PENGAMAN_UJI_DETIK aktif, Papikostik dihentikan setelah ${pengamanUji} detik tanpa jawaban (hanya untuk pengujian).`);
}

const port = Number(process.env.PORT ?? 3000);

// Express 5 juga memanggil callback ini saat port gagal dibuka, dengan galatnya sebagai argumen.
// Tanpa port, proses berhenti dan tutup otomatis tidak pernah dimulai: backend kedua dengan setelan uji
// tidak boleh ikut menutup ujian yang sedang dilayani backend pertama.
const server = app.listen(port, (galat?: Error) => {
  if (galat) {
    const kode = (galat as NodeJS.ErrnoException).code;
    console.error(
      kode === 'EADDRINUSE'
        ? `API TIDAK berjalan: port ${port} sudah dipakai proses lain. Hentikan proses itu dulu, atau ubah PORT di .env.`
        : `API TIDAK berjalan: port ${port} gagal dibuka (${kode ?? galat.message}).`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(`API berjalan di http://localhost:${port}`);
  mulaiTutupOtomatis();
});

// Ujian yang waktunya habis terkirim otomatis (bukan Papikostik); Papikostik tanpa jawaban baru selama batas
// pengaman menjadi tidak selesai; token yang jadwalnya lewat menjadi kedaluwarsa;
// lalu ujian selesai yang belum punya hasil dihitung.
// Galat hanya dicetak nomornya atau pesannya, tanpa data peserta.
const SELANG_TUTUP_MS = 15_000;
async function jalankanTutupOtomatis(): Promise<void> {
  try {
    await tutupOtomatis(batasWaktu());
    await hitungTertunda();
  } catch (galat) {
    const nomor = (galat as { number?: unknown })?.number;
    console.error('Tutup otomatis gagal:', typeof nomor === 'number' ? `galat database nomor ${nomor}` : galat instanceof Error ? galat.message : 'galat tidak dikenal');
  }
}
let pewaktuTutup: NodeJS.Timeout | undefined;
function mulaiTutupOtomatis(): void {
  void jalankanTutupOtomatis();
  pewaktuTutup = setInterval(() => void jalankanTutupOtomatis(), SELANG_TUTUP_MS);
  pewaktuTutup.unref();
}

// Tutup koneksi HTTP dan pool database dengan rapi saat dihentikan.
function berhenti(): void {
  clearInterval(pewaktuTutup);
  server.close(() => {
    tutupPool().finally(() => process.exit(0));
  });
}
process.once('SIGINT', berhenti);
process.once('SIGTERM', berhenti);
