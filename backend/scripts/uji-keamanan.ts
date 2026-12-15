// Uji keamanan otomatis (B-17). Menguji server uji lewat HTTP seperti browser, memakai DATA DUMMY (@contoh.test).
// Hanya berjalan terhadap server lokal port 3100 dengan database PSIKOTES_UJI; selain itu berhenti sebelum menguji.
// Kata sandi admin diketik di terminal, tidak ditampilkan. Token, kata sandi, dan isi soal tidak pernah dicetak.
//
// Jalankan dari folder backend, dengan server uji berjalan (npm start):
//   npm run uji:keamanan             uji lengkap (perlu login admin)
//   npm run uji:keamanan -- --akses  hanya uji akses tanpa login
//   npm run uji:keamanan -- --batas  uji batas percobaan; mengunci login dari laptop ini sekitar 15 menit
//
// Setiap uji lengkap membuat 4 sesi baru bernama "Uji Keamanan ...". Akun aplikasi tidak punya hak DELETE, jadi tetap ada.
// LULUS = sesuai harapan, GAGAL = perlu diperbaiki, TIDAK DIUJI = server tidak menjawab atau membatasi permintaan.
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sql from 'mssql';
import { ambilPool, tutupPool } from '../src/db/pool.js';
import { muatPersetujuan } from '../src/modules/token/persetujuan.js';
import { daftarSesi } from '../src/modules/token/sesi.repo.js';
import { buatTokenPeserta } from '../src/modules/token/token.js';
import { tanyaTerlihat, tanyaTersembunyi } from './tanya-terminal.js';

const API = 'http://localhost:3100';
const DATABASE_UJI = 'PSIKOTES_UJI';
const DEPARTEMEN = 'Departemen Uji';

// ---------- pencatatan hasil ----------

/** Server tidak menjawab atau membatasi permintaan: bukan lulus, bukan gagal. */
class TidakBisaDiuji extends Error {}

const jumlah = { lulus: 0, gagal: 0, tidakDiuji: 0 };
const daftarGagal: string[] = [];
let bagianAktif = '';

function periksa(nama: string, lulus: boolean, rincian = ''): void {
  if (lulus) jumlah.lulus++;
  else {
    jumlah.gagal++;
    daftarGagal.push(`${bagianAktif}: ${nama}${rincian ? ` (${rincian})` : ''}`);
  }
  console.log(`  ${lulus ? 'LULUS' : 'GAGAL'}  ${nama}${!lulus && rincian ? ` (${rincian})` : ''}`);
}

/** Galat tidak terduga dianggap "tidak diuji", supaya bagian yang putus tidak terbaca sebagai lulus. */
async function bagian(judul: string, kerja: () => Promise<void>): Promise<boolean> {
  bagianAktif = judul;
  console.log(`\n${judul}`);
  try {
    await kerja();
    return true;
  } catch (galat) {
    jumlah.tidakDiuji++;
    console.log(`  TIDAK DIUJI  sisa bagian ini: ${uraiGalat(galat)}`);
    return false;
  }
}

/** Pesan galat SQL Server bisa memuat nilai data, jadi hanya nomornya. */
function uraiGalat(galat: unknown): string {
  const nomor = (galat as { number?: unknown })?.number;
  if (typeof nomor === 'number') return `galat database nomor ${nomor}`;
  return galat instanceof Error ? galat.message : 'galat tidak dikenal';
}

// ---------- HTTP ----------

interface Balasan {
  status: number;
  header: Headers;
  /** null bila bukan JSON. */
  isi: unknown;
  teks: string;
}

interface Opsi {
  cookie?: string;
  body?: unknown;
  /** Body apa adanya, untuk menguji JSON rusak atau jenis isi lain. */
  mentah?: { isi: string; jenis: string };
  header?: Record<string, string>;
  /** Uji batas percobaan memang mengharapkan 429. */
  boleh429?: boolean;
}

async function minta(metode: string, jalur: string, o: Opsi = {}): Promise<Balasan> {
  const header: Record<string, string> = { ...o.header };
  if (o.cookie) header.Cookie = o.cookie;
  let body: string | undefined;
  if (o.mentah) {
    body = o.mentah.isi;
    header['Content-Type'] = o.mentah.jenis;
  } else if (o.body !== undefined) {
    body = JSON.stringify(o.body);
    header['Content-Type'] = 'application/json';
  }
  let r: Response;
  let teks: string;
  try {
    r = await fetch(`${API}${jalur}`, { method: metode, headers: header, body, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    teks = await r.text();
  } catch {
    throw new TidakBisaDiuji(`server ${API} tidak menjawab`);
  }
  if (r.status === 429 && !o.boleh429) {
    throw new TidakBisaDiuji('server membatasi permintaan (429). Tunggu 15 menit atau mulai ulang server uji, lalu ulangi');
  }
  let isi: unknown = null;
  try {
    isi = JSON.parse(teks);
  } catch {
    // Bukan JSON (gambar atau kosong).
  }
  return { status: r.status, header: r.headers, isi, teks };
}

const pesanDari = (b: Balasan): unknown => (b.isi as { pesan?: unknown } | null)?.pesan;
const kodeDari = (b: Balasan): unknown => (b.isi as { kode?: unknown } | null)?.kode;

/** Nilai "nama=isi" dari Set-Cookie. Null bila tidak ada. */
function cookieDari(b: Balasan, nama: string): string | null {
  const baris = b.header.getSetCookie().find((c) => c.startsWith(`${nama}=`));
  const nilai = baris?.split(';')[0];
  return nilai && nilai.length > nama.length + 1 ? nilai : null;
}

function atributCookieAman(b: Balasan, nama: string): boolean {
  const baris = b.header.getSetCookie().find((c) => c.startsWith(`${nama}=`)) ?? '';
  return /;\s*HttpOnly/i.test(baris) && /;\s*SameSite=Strict/i.test(baris) && /;\s*Path=\/api(;|$)/i.test(baris);
}

/** Langkah persiapan (bukan butir uji): status lain berarti uji sesudahnya tidak bisa dijalankan. */
function wajib(b: Balasan, status: number, langkah: string): Balasan {
  if (b.status !== status) throw new TidakBisaDiuji(`${langkah} membalas ${b.status}, seharusnya ${status}`);
  return b;
}

const tunda = (ms: number): Promise<void> => new Promise((s) => setTimeout(s, ms));

// ---------- daftar rute, dibaca dari kode supaya rute baru otomatis ikut diuji ----------

interface Rute {
  metode: string;
  jalur: string;
}

/** Rute yang memang terbuka tanpa login. Menambah isi daftar ini berarti menambah pintu masuk: pertimbangkan dulu. */
const RUTE_TERBUKA = new Set([
  'POST /api/admin/login',
  'POST /api/admin/logout',
  'GET /api/peserta/level/:slug',
  'POST /api/peserta/token',
  'POST /api/peserta/masuk',
  'POST /api/peserta/masuk-kelompok',
]);

function bacaRute(): Rute[] {
  const folder = fileURLToPath(new URL('../src/modules', import.meta.url));
  const berkas = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.routes.ts'));
  const rute: Rute[] = [];
  for (const f of berkas) {
    const isi = readFileSync(join(folder, f), 'utf8');
    const awalan = /(^|[\\/])(peserta|pengerjaan)\.routes\.ts$/.test(f) ? '/api/peserta' : '/api/admin';
    const cocok = [...isi.matchAll(/\brute\s*\.\s*(get|post|put|patch|delete)\s*\(\s*'([^']+)'/g)];
    const semua = isi.match(/\brute\s*\.\s*(get|post|put|patch|delete|all)\s*\(/g) ?? [];
    if (cocok.length !== semua.length) throw new Error(`${f}: ada rute yang bentuknya tidak terbaca skrip ini`);
    for (const c of cocok) rute.push({ metode: c[1].toUpperCase(), jalur: `${awalan}${c[2]}` });
  }
  return rute;
}

const isiJalur = (jalur: string): string => jalur.replace(':id', '1').replace(':nama', 'tes-2-soal-01.png').replace(':slug', 'operator');

// ---------- kebocoran ----------

/** Nama alat tes yang tidak boleh terlihat peserta (Panduan 6.1). */
const NAMA_ASLI = /kraepelin|papikostik|\bpapi\b|\bsjt\b|\btiu|situational|jenis_tes/i;

/** Semua nama kolom di respons, sedalam apa pun. */
function kolomDari(isi: unknown, hasil = new Set<string>()): Set<string> {
  if (Array.isArray(isi)) for (const x of isi) kolomDari(x, hasil);
  else if (isi && typeof isi === 'object') {
    for (const [k, v] of Object.entries(isi)) {
      hasil.add(k);
      kolomDari(v, hasil);
    }
  }
  return hasil;
}

const KOLOM_SAYA = [
  'bentuk', 'level', 'tes', 'nama', 'status', 'waktu_tutup', 'mulai_pada', 'batas_selesai', 'sisa_detik', 'lewat_detik',
  'berjalan_ms', 'durasi_detik', 'waktu_anjuran', 'jumlah_soal', 'jumlah_nomor', 'jumlah_halaman',
];
const KOLOM_GALAT = ['pesan', 'galat', 'kode', 'belum'];

/**
 * Daftar kolom yang BOLEH, bukan daftar yang dilarang: kolom baru apa pun (kunci, bobot, dimensi, skor)
 * langsung gagal sampai sengaja ditambahkan di sini. Yang dicetak hanya nama kolom, tidak pernah isinya.
 */
function periksaKolom(nama: string, b: Balasan, boleh: string[]): void {
  const asing = [...kolomDari(b.isi)].filter((k) => !boleh.includes(k));
  periksa(
    `${nama}: hanya memuat kolom yang diizinkan`,
    b.isi !== null && asing.length === 0,
    asing.length > 0 ? `kolom asing: ${asing.join(', ')}` : `status ${b.status}, bukan JSON`,
  );
}

// ---------- uji akses tanpa login ----------

async function ujiAkses(): Promise<void> {
  const tertutup = bacaRute().filter((r) => !RUTE_TERBUKA.has(`${r.metode} ${r.jalur}`));
  for (const area of ['admin', 'peserta'] as const) {
    const milik = tertutup.filter((r) => r.jalur.startsWith(`/api/${area}/`));
    const salah: string[] = [];
    for (const r of milik) {
      const b = await minta(r.metode, isiJalur(r.jalur), r.metode === 'GET' ? {} : { body: {} });
      if (b.status !== 401) {
        salah.push(`${r.metode} ${r.jalur} membalas ${b.status}${b.status === 404 ? ', server mungkin belum di-build ulang' : ''}`);
      }
    }
    periksa(`${milik.length} rute ${area} menolak tanpa login`, milik.length > 0 && salah.length === 0, salah.join('; '));
  }

  const palsu = randomBytes(32).toString('base64url');
  periksa('cookie admin karangan ditolak', (await minta('GET', '/api/admin/hasil', { cookie: `psikotes_admin=${palsu}` })).status === 401);
  periksa('cookie peserta karangan ditolak', (await minta('GET', '/api/peserta/soal', { cookie: `psikotes_peserta=${palsu}` })).status === 401);

  const asing = await minta('GET', '/api/peserta/level/operator', { header: { Origin: 'https://situs-lain.contoh.test' } });
  periksa('situs lain tidak mendapat izin CORS', asing.header.get('access-control-allow-origin') === null);
  periksa('respons API tidak boleh disimpan di cache', asing.header.get('cache-control') === 'no-store');
  periksa('header server tidak menyebut Express', asing.header.get('x-powered-by') === null);
  periksa('landing level tidak menyebut nama tes asli', asing.status === 200 && !NAMA_ASLI.test(asing.teks));

  const formulir = await minta('POST', '/api/peserta/token', { mentah: { isi: 'token=x&tes=tes-1', jenis: 'application/x-www-form-urlencoded' } });
  periksa('kiriman formulir (bukan JSON) ditolak', formulir.status === 415, `status ${formulir.status}`);
  const rusak = await minta('POST', '/api/peserta/token', { mentah: { isi: '{"token":', jenis: 'application/json' } });
  periksa(
    'JSON rusak dibalas pesan umum tanpa rincian server',
    rusak.status === 400 && [...kolomDari(rusak.isi)].join() === 'pesan',
    `status ${rusak.status}`,
  );
}

// ---------- data dummy ----------

interface TokenUjian {
  tes: string;
  token: string;
  ujian_id: number;
}
interface Orang {
  email: string;
  nama: string;
  token: TokenUjian[];
}
interface SesiBaru {
  id: number;
  orang: Orang[];
}

const tanggal = (geserHari = 0): string => {
  const d = new Date();
  d.setDate(d.getDate() + geserHari);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sedangBuka = (tes: string) => ({ tes, tanggal: tanggal(), waktu_buka: '00:00', waktu_tutup: '23:59' });

async function buatSesi(admin: string, nama: string, level: string, jadwal: unknown[], huruf: string[]): Promise<SesiBaru> {
  const peserta = huruf.map((h) => ({ email: `uji.${h.toLowerCase()}@contoh.test`, nama: `Peserta Uji ${h}` }));
  const b = await minta('POST', '/api/admin/sesi', { cookie: admin, body: { nama_sesi: nama, level, jadwal, peserta } });
  const isi = wajib(b, 201, `membuat sesi ${level}`).isi as { sesi_id: number; undangan: { token: TokenUjian[] }[] };
  return { id: isi.sesi_id, orang: peserta.map((p, i) => ({ ...p, token: isi.undangan[i].token })) };
}

function tokenUntuk(o: Orang, tes: string): TokenUjian {
  const t = o.token.find((x) => x.tes === tes);
  if (!t) throw new TidakBisaDiuji(`token ${tes} untuk ${o.nama} tidak terbentuk`);
  return t;
}

const SLUG: Record<string, string> = { KORAN: 'tes-1', TIU5: 'tes-2', PAPI: 'tes-2', TIU6: 'tes-3', SJT: 'tes-3' };

const identitas = (nama: string, email: string) => ({
  nama,
  email,
  departemen: DEPARTEMEN,
  setuju: true,
  persetujuan_versi: muatPersetujuan().versi,
});

const cekToken = (token: string, tes: string): Promise<Balasan> => minta('POST', '/api/peserta/token', { body: { token, tes: SLUG[tes] } });

const masuk = (o: { email: string; nama: string }, token: string, tes: string, ganti: Record<string, unknown> = {}): Promise<Balasan> =>
  minta('POST', '/api/peserta/masuk', { body: { ...identitas(o.nama, o.email), token, tes: SLUG[tes], ...ganti } });

const masukKelompok = (nama: string, token: string, tes: string): Promise<Balasan> =>
  minta('POST', '/api/peserta/masuk-kelompok', { body: { ...identitas(nama, 'uji.serentak@contoh.test'), token, tes: SLUG[tes] } });

function cookiePeserta(b: Balasan): string {
  const cookie = cookieDari(b, 'psikotes_peserta');
  if (!cookie) throw new TidakBisaDiuji('cookie peserta tidak diterima');
  return cookie;
}

async function masukDanMulai(o: Orang, tes: string): Promise<string> {
  const cookie = cookiePeserta(wajib(await masuk(o, tokenUntuk(o, tes).token, tes), 200, `${o.nama} masuk ${tes}`));
  wajib(await minta('POST', '/api/peserta/mulai', { cookie }), 200, `${o.nama} mulai ${tes}`);
  return cookie;
}

interface JawabanTersimpan {
  nomor: number;
  jawaban: string | null;
}

async function jawabanDari(cookie: string, tambahan = ''): Promise<JawabanTersimpan[]> {
  const b = wajib(await minta('GET', `/api/peserta/jawaban${tambahan}`, { cookie }), 200, 'membaca jawaban');
  return (b.isi as { jawaban: JawabanTersimpan[] }).jawaban;
}

const simpan = (cookie: string, nomor: number, jawaban: unknown, tambahan: Record<string, unknown> = {}): Promise<Balasan> =>
  minta('PUT', '/api/peserta/jawaban', { cookie, body: { jawaban: [{ nomor, jawaban }], ...tambahan } });

const ditutup = (b: Balasan): boolean => b.status === 401 || b.status === 409;

// ---------- uji lengkap ----------

async function login(): Promise<string> {
  const username = await tanyaTerlihat('\nUsername admin: ');
  const password = await tanyaTersembunyi('Kata sandi (tidak ditampilkan): ');
  const b = await minta('POST', '/api/admin/login', { body: { username, password } });
  if (b.status !== 200) throw new Error(`Login admin ditolak (status ${b.status}). Uji lengkap tidak dijalankan.`);
  const cookie = cookieDari(b, 'psikotes_admin');
  if (!cookie) throw new Error('Server tidak mengirim cookie admin.');
  bagianAktif = 'Login';
  console.log('\nLogin');
  periksa('cookie admin HttpOnly, SameSite=Strict, hanya untuk /api', atributCookieAman(b, 'psikotes_admin'));
  periksa('isi balasan login tidak memuat token sesi', !b.teks.includes(cookie.split('=')[1]));
  return cookie;
}

/** Server 3100 harus memakai database yang sama dengan skrip ini. Dibuktikan dari daftar sesinya, sebelum ada yang ditulis. */
async function pastikanDatabaseSama(admin: string): Promise<void> {
  const b = wajib(await minta('GET', '/api/admin/sesi', { cookie: admin }), 200, 'membaca daftar sesi');
  const ringkas = (d: { id: number; nama_sesi: string }[]): string => JSON.stringify(d.map((s) => `${s.id} ${s.nama_sesi}`).sort());
  const server = (b.isi as { sesi: { id: number; nama_sesi: string }[] }).sesi;
  const skrip = await daftarSesi();
  if (skrip.length === 0 || ringkas(server) !== ringkas(skrip)) {
    throw new Error(`Daftar sesi server ${API} berbeda dengan database ${DATABASE_UJI}. Berhenti tanpa menulis apa pun.`);
  }
}

interface Bahan {
  admin: string;
  cap: string;
  op: SesiBaru;
  a: Orang;
  b: Orang;
  c: Orang;
  f: Orang;
  j: Orang;
  /** Cookie peserta per ujian yang sudah dibuka bagian sebelumnya. */
  cookie: { koranA?: string; tiuB?: string; tiuC?: string };
}

const perlu = (cookie: string | undefined, siapa: string): string => {
  if (!cookie) throw new TidakBisaDiuji(`${siapa} belum masuk (lihat bagian sebelumnya)`);
  return cookie;
};

async function ujiToken({ admin, op, a, b, c, j, cookie }: Bahan): Promise<void> {
  const karangan = await cekToken(buatTokenPeserta(), 'KORAN');
  periksa('token karangan ditolak', karangan.status === 401, `status ${karangan.status}`);
  const tolakMasuk = await masuk(a, buatTokenPeserta(), 'KORAN');
  periksa('masuk dengan token karangan ditolak', tolakMasuk.status === 401, `status ${tolakMasuk.status}`);
  // Semua penolakan lain harus sama persis dengan penolakan token karangan, supaya tidak membocorkan token mana yang ada.
  const samaCek = (x: Balasan): boolean => x.status === 401 && x.teks === karangan.teks;
  const samaMasuk = (x: Balasan): boolean => x.status === 401 && x.teks === tolakMasuk.teks;
  const keduanyaTolak = async (o: Orang, token: string, tes: string): Promise<boolean> =>
    samaCek(await cekToken(token, tes)) && samaMasuk(await masuk(o, token, tes));

  const tKoran = tokenUntuk(a, 'KORAN').token;
  const sah = wajib(await cekToken(tKoran, 'KORAN'), 200, 'memeriksa token yang sah');
  periksa('pemeriksaan token tidak menyebut nama tes asli', !NAMA_ASLI.test(sah.teks));
  periksa('token untuk tes lain ditolak, pesan sama', samaCek(await cekToken(tKoran, 'TIU5')));
  periksa('masuk dengan email orang lain ditolak, pesan sama', samaMasuk(await masuk({ ...a, email: b.email }, tKoran, 'KORAN')));
  periksa('masuk tanpa persetujuan ditolak', (await masuk(a, tKoran, 'KORAN', { setuju: false })).status === 400);
  periksa('masuk tanpa departemen ditolak', (await masuk(a, tKoran, 'KORAN', { departemen: '' })).status === 400);

  const pertama = await masuk(a, tKoran, 'KORAN');
  periksa('percobaan salah tadi tidak menghanguskan token', pertama.status === 200, `status ${pertama.status}`);
  cookie.koranA = cookiePeserta(wajib(pertama, 200, 'masuk pertama'));
  periksa('cookie peserta HttpOnly, SameSite=Strict, hanya untuk /api', atributCookieAman(pertama, 'psikotes_peserta'));
  periksaKolom('balasan masuk', pertama, ['tes', 'level']);
  periksa('token yang sudah dipakai ditolak, pesan sama', await keduanyaTolak(a, tKoran, 'KORAN'));

  const tB = tokenUntuk(b, 'TIU5').token;
  const serentak = await Promise.all([masuk(b, tB, 'TIU5'), masuk(b, tB, 'TIU5')]);
  const status = serentak.map((x) => x.status).sort().join();
  periksa('satu token dipakai bersamaan dari dua perangkat: hanya satu yang masuk', status === '200,401', status);
  const pemenang = serentak.find((x) => x.status === 200);
  if (pemenang) cookie.tiuB = cookiePeserta(pemenang);

  periksa('token yang jadwalnya sudah lewat ditolak, pesan sama', await keduanyaTolak(j, tokenUntuk(j, 'KORAN').token, 'KORAN'));
  periksa('token yang jadwalnya belum mulai ditolak, pesan sama', await keduanyaTolak(j, tokenUntuk(j, 'TIU5').token, 'TIU5'));

  // Token baru dulu, baru pembatalan: token baru mengganti semua token C yang belum dipakai.
  const lama = tokenUntuk(c, 'TIU5').token;
  const ganti = wajib(await minta('POST', `/api/admin/sesi/${op.id}/token-baru`, { cookie: admin, body: { email: c.email } }), 200, 'membuat token baru');
  c.token = (ganti.isi as { undangan: { token: TokenUjian[] } }).undangan.token;
  periksa('setelah token baru dibuat, token lama ditolak', samaCek(await cekToken(lama, 'TIU5')));
  periksa('setelah token baru dibuat, token baru diterima', (await cekToken(tokenUntuk(c, 'TIU5').token, 'TIU5')).status === 200);

  const batal = tokenUntuk(c, 'KORAN');
  wajib(await minta('POST', `/api/admin/ujian/${batal.ujian_id}/cabut`, { cookie: admin }), 204, 'membatalkan token');
  periksa('token yang dibatalkan ditolak, pesan sama', await keduanyaTolak(c, batal.token, 'KORAN'));
}

async function ujiKelompok({ admin, cap }: Bahan): Promise<void> {
  const b = wajib(
    await minta('POST', '/api/admin/sesi-kelompok', {
      cookie: admin,
      body: {
        nama_sesi: `Uji Keamanan ${cap} KUOTA`,
        level: 'OPERATOR',
        kuota: 1,
        email_penerima: 'uji.panitia@contoh.test',
        jadwal: ['TIU5', 'TIU6'].map(sedangBuka),
      },
    }),
    201,
    'membuat sesi serentak',
  );
  const token = (b.isi as { token: { tes: string; kelompok_id: number; token: string }[] }).token;
  const t5 = token.find((t) => t.tes === 'TIU5')!;
  const t6 = token.find((t) => t.tes === 'TIU6')!;
  const hasil = await Promise.all(['Serentak Satu', 'Serentak Dua', 'Serentak Tiga'].map((n) => masukKelompok(n, t5.token, 'TIU5')));
  const status = hasil.map((x) => x.status).sort().join();
  periksa('kuota 1, tiga peserta masuk bersamaan: hanya satu yang diterima', status === '200,401,401', status);
  periksa('token dengan kuota penuh ditolak', (await cekToken(t5.token, 'TIU5')).status === 401);
  wajib(await minta('POST', `/api/admin/kelompok/${t6.kelompok_id}/cabut`, { cookie: admin }), 204, 'membatalkan token kelompok');
  periksa(
    'token kelompok yang dibatalkan ditolak',
    (await cekToken(t6.token, 'TIU6')).status === 401 && (await masukKelompok('Serentak Empat', t6.token, 'TIU6')).status === 401,
  );
}

async function ujiAntarperan({ admin, a, cookie }: Bahan): Promise<void> {
  const peserta = perlu(cookie.koranA, 'peserta A');
  const sesiPeserta = peserta.split('=')[1];
  for (const jalur of ['/hasil', '/sesi', `/ujian/${tokenUntuk(a, 'KORAN').ujian_id}/jawaban`, '/papikostik/norma', '/sjt/norma']) {
    const x = await minta('GET', `/api/admin${jalur}`, { cookie: `${peserta}; psikotes_admin=${sesiPeserta}` });
    periksa(`peserta tidak bisa membuka ${jalur.replace(/\d+/, ':id')} milik admin`, x.status === 401, `status ${x.status}`);
  }
  const balik = await minta('GET', '/api/peserta/soal', { cookie: `psikotes_peserta=${admin.split('=')[1]}` });
  periksa('sesi admin tidak berlaku di halaman tes', balik.status === 401, `status ${balik.status}`);
  const terbuka: string[] = [];
  for (const nama of ['hasil', 'skor', 'kunci', 'interval', 'norma', 'ringkasan', 'laporan']) {
    const x = await minta('GET', `/api/peserta/${nama}`, { cookie: peserta });
    if (x.status !== 404) terbuka.push(`${nama} membalas ${x.status}`);
  }
  periksa('tidak ada alamat hasil, skor, atau kunci untuk peserta', terbuka.length === 0, terbuka.join('; '));
}

async function ujiKoran({ cookie }: Bahan): Promise<void> {
  const k = perlu(cookie.koranA, 'peserta A');
  const kirim = (nomor: number, jawaban: unknown, waktu_ms: unknown): Promise<Balasan> =>
    minta('POST', '/api/peserta/koran', { cookie: k, body: { jawaban: [{ nomor, jawaban, waktu_ms }] } });
  const tolak = (nama: string, x: Balasan, kode: string): void =>
    periksa(nama, x.status === 400 && kodeDari(x) === kode, `status ${x.status}, kode ${String(kodeDari(x))}`);

  periksaKolom('info ujian sebelum mulai', await minta('GET', '/api/peserta/saya', { cookie: k }), KOLOM_SAYA);
  periksa('soal tidak bisa diambil sebelum mulai', (await minta('GET', '/api/peserta/soal', { cookie: k })).status === 409);
  periksa('jawaban sebelum mulai ditolak', (await kirim(1, '5', 0)).status === 409);
  const mulai = wajib(await minta('POST', '/api/peserta/mulai', { cookie: k }), 200, 'memulai Koran');
  const durasiMs = (mulai.isi as { durasi_detik: number }).durasi_detik * 1000;
  periksaKolom(
    'soal Koran',
    wajib(await minta('GET', '/api/peserta/soal', { cookie: k }), 200, 'mengambil soal Koran'),
    ['halaman', 'lajur_per_halaman', 'angka_per_lajur', 'lajur'],
  );

  await tunda(2500);
  tolak('melompat nomor ditolak', await kirim(2, '5', 1000), 'KORAN_SEQUENCE_CONFLICT');
  tolak('jawaban kosong ditolak', await kirim(1, '', 1000), 'KORAN_INVALID');
  tolak('jawaban dua digit ditolak', await kirim(1, '12', 1000), 'KORAN_INVALID');
  tolak('waktu negatif ditolak', await kirim(1, '5', -1), 'KORAN_INVALID');
  wajib(await kirim(1, '5', 1000), 200, 'menyimpan jawaban Koran pertama');
  tolak('mengubah jawaban yang sudah terkunci ditolak', await kirim(1, '6', 1200), 'KORAN_SEQUENCE_CONFLICT');
  tolak('waktu mundur ditolak', await kirim(2, '5', 500), 'KORAN_INVALID');
  tolak('waktu mendahului jam server ditolak', await kirim(2, '5', durasiMs - 1000), 'KORAN_TIME_AHEAD');
  tolak('waktu setelah durasi tes ditolak', await kirim(2, '5', durasiMs), 'KORAN_AFTER_DURATION');
  periksa('jalur simpan tes lain tidak bisa dipakai untuk Koran', (await simpan(k, 1, '6')).status === 400);
  const simpanan = wajib(await minta('GET', '/api/peserta/jawaban', { cookie: k }), 200, 'membaca jawaban Koran');
  periksaKolom('jawaban Koran tersimpan, tanpa waktu per kotak', simpanan, ['jawaban', 'nomor']);
  const isi = (simpanan.isi as { jawaban: JawabanTersimpan[] }).jawaban;
  periksa('setelah semua percobaan, hanya jawaban pertama yang tersimpan', isi.length === 1 && isi[0].nomor === 1 && isi[0].jawaban === '5');
}

async function ujiAntarpeserta({ a, b, cookie }: Bahan): Promise<void> {
  const ckB = perlu(cookie.tiuB, 'peserta B');
  const ckA = await masukDanMulai(a, 'TIU5');
  wajib(await minta('POST', '/api/peserta/mulai', { cookie: ckB }), 200, 'peserta B mulai');
  const idB = tokenUntuk(b, 'TIU5').ujian_id;
  const nomor1 = async (ck: string, tambahan = ''): Promise<string | null | undefined> =>
    (await jawabanDari(ck, tambahan)).find((x) => x.nomor === 1)?.jawaban;

  wajib(await simpan(ckA, 1, '1'), 204, 'A menyimpan');
  wajib(await simpan(ckB, 1, '2'), 204, 'B menyimpan');
  periksa('A hanya membaca jawabannya sendiri walau menyebut ujian B', (await nomor1(ckA, `?ujian_id=${idB}&id=${idB}`)) === '1');
  await simpan(ckA, 1, '3', { ujian_id: idB, id: idB });
  periksa('A tidak bisa mengubah jawaban B walau menyebut ujian B', (await nomor1(ckB)) === '2');
  wajib(await minta('POST', '/api/peserta/kirim', { cookie: ckA, body: { ujian_id: idB } }), 204, 'A mengirim');
  periksa('kiriman A tidak menutup tes B', (await minta('GET', '/api/peserta/saya', { cookie: ckB })).status === 200);
  periksa('setelah kirim, A tidak bisa mengubah jawaban', ditutup(await simpan(ckA, 1, '4')));
  periksa('setelah kirim, A tidak bisa mengambil soal', ditutup(await minta('GET', '/api/peserta/soal', { cookie: ckA })));
}

async function ujiBocorTiu({ c, cookie }: Bahan): Promise<void> {
  const ckB = perlu(cookie.tiuB, 'peserta B');
  const gambar = (nama: string, ck?: string): Promise<Balasan> => minta('GET', `/api/peserta/gambar/${nama}`, { cookie: ck });

  const latihan5 = wajib(await minta('GET', '/api/peserta/latihan', { cookie: ckB }), 200, 'mengambil latihan TIU 5');
  periksaKolom('latihan TIU 5', latihan5, ['instruksi', 'latihan', 'nomor', 'gambar']);
  const intip = await minta('POST', '/api/peserta/latihan/periksa', { cookie: ckB, body: { nomor: 1, jawaban: '' } });
  periksaKolom('kunci latihan tidak keluar tanpa menjawab', intip, KOLOM_GALAT);
  const soal5 = wajib(await minta('GET', '/api/peserta/soal', { cookie: ckB }), 200, 'mengambil soal TIU 5');
  periksaKolom('soal TIU 5', soal5, ['soal', 'nomor', 'gambar']);
  periksaKolom('balasan jawaban tidak sah', await simpan(ckB, 999, 'X'), KOLOM_GALAT);

  const ckC = cookiePeserta(wajib(await masuk(c, tokenUntuk(c, 'TIU6').token, 'TIU6'), 200, 'C masuk TIU 6'));
  cookie.tiuC = ckC;
  const latihan6 = wajib(await minta('GET', '/api/peserta/latihan', { cookie: ckC }), 200, 'mengambil latihan TIU 6');
  periksaKolom('latihan TIU 6', latihan6, ['instruksi', 'latihan', 'nomor', 'gambar', 'jumlah_butir']);

  const gambar5 = (soal5.isi as { soal: { gambar: string }[] }).soal[0].gambar;
  periksa('gambar soal tidak bisa diambil tanpa login', (await gambar(gambar5)).status === 401);
  const sebelum = await gambar('tes-3-soal-01.png', ckC);
  wajib(await minta('POST', '/api/peserta/mulai', { cookie: ckC }), 200, 'C mulai TIU 6');
  const soal6 = wajib(await minta('GET', '/api/peserta/soal', { cookie: ckC }), 200, 'mengambil soal TIU 6');
  periksaKolom('soal TIU 6', soal6, ['soal', 'nomor', 'gambar', 'jumlah_butir']);
  const gambar6 = (soal6.isi as { soal: { gambar: string }[] }).soal[0].gambar;
  const sesudah = await gambar(gambar6, ckC);
  periksa('gambar soal tes lain tetap tidak bisa diambil saat mengerjakan', (await gambar(gambar5, ckC)).status === 404);
  periksa('gambar soal hanya bisa diambil setelah tes dimulai', sebelum.status === 404 && sesudah.status === 200, `sebelum ${sebelum.status}, sesudah ${sesudah.status}`);

  const keluar: string[] = [];
  for (const nama of ['..%2Fsoal.json', '..%2F..%2Fsoal.json', '..%5Csoal.json', 'soal.json', '%2e%2e%2fsjt.json', 'tiu6-01.png']) {
    const x = await gambar(nama, ckC);
    if (x.status !== 400 && x.status !== 404) keluar.push(`${nama} membalas ${x.status}`);
  }
  periksa('berkas lain di folder bank tidak bisa diambil lewat alamat gambar', keluar.length === 0, keluar.join('; '));

  const semua = [latihan5, soal5, latihan6, soal6];
  const tanpaGambar = semua.map((x) => JSON.stringify(x.isi, (kolom, nilai: unknown) => (kolom === 'gambar' ? undefined : nilai)));
  periksa('instruksi dan soal tidak menyebut nama tes asli', !tanpaGambar.some((t) => NAMA_ASLI.test(t)));
  periksa(
    'nama berkas gambar tidak menyebut nama tes asli',
    !semua.some((x) => /"gambar":"[^"]*(tiu|koran|papi|sjt)/i.test(x.teks)),
    'nama berkas gambar yang dikirim ke browser menyebut nama tes',
  );
}

async function ujiBocorForeman({ admin, f }: Bahan): Promise<void> {
  const p = await masukDanMulai(f, 'PAPI');
  periksaKolom('info ujian Papikostik', await minta('GET', '/api/peserta/saya', { cookie: p }), KOLOM_SAYA);
  const papi = wajib(await minta('GET', '/api/peserta/soal', { cookie: p }), 200, 'mengambil soal Papikostik');
  periksaKolom('soal Papikostik, tanpa kode dimensi', papi, ['instruksi', 'soal', 'nomor', 'a', 'b']);
  periksa('soal Papikostik tidak menyebut nama tes asli', !NAMA_ASLI.test(papi.teks));
  periksa('Papikostik tidak bisa dikosongkan', (await simpan(p, 1, null)).status === 400);
  const belum = await minta('POST', '/api/peserta/kirim', { cookie: p });
  periksa('Papikostik yang belum lengkap tidak bisa dikirim', belum.status === 409 && kodeDari(belum) === 'BELUM_LENGKAP', `status ${belum.status}`);
  wajib(await minta('POST', `/api/admin/ujian/${tokenUntuk(f, 'PAPI').ujian_id}/cabut`, { cookie: admin }), 204, 'membatalkan tes yang berjalan');
  periksa(
    'tes yang dibatalkan saat berjalan langsung terputus',
    (await minta('GET', '/api/peserta/soal', { cookie: p })).status === 401 && (await simpan(p, 1, 'A')).status === 401,
  );

  const s = await masukDanMulai(f, 'SJT');
  periksaKolom('info ujian SJT', await minta('GET', '/api/peserta/saya', { cookie: s }), KOLOM_SAYA);
  const sjt = wajib(await minta('GET', '/api/peserta/soal', { cookie: s }), 200, 'mengambil soal SJT');
  periksaKolom('soal SJT, tanpa bobot dan kompetensi', sjt, ['soal', 'nomor', 'situasi', 'pilihan', 'huruf', 'teks']);
  periksa('soal SJT tidak menyebut nama tes asli', !NAMA_ASLI.test(sjt.teks));
  const kirim = await minta('POST', '/api/peserta/kirim', { cookie: s });
  periksa('balasan kirim tidak memuat skor', kirim.status === 204 && kirim.teks === '', `status ${kirim.status}`);
}

async function ujiWaktuHabis({ c, cookie }: Bahan): Promise<void> {
  const ck = perlu(cookie.tiuC, 'peserta C');
  const id = tokenUntuk(c, 'TIU6').ujian_id;
  wajib(await simpan(ck, 1, 'B'), 204, 'C menyimpan sebelum waktu habis');
  // Waktu satu ujian dummy dimundurkan di database uji, supaya tidak perlu menunggu durasi penuh.
  const pool = await ambilPool();
  const ubah = await pool
    .request()
    .input('id', sql.Int, id)
    .input('email', sql.NVarChar(150), c.email)
    .query(
      `UPDATE dbo.HCIS_Psikotes_Ujian
          SET MulaiPada = DATEADD(MINUTE, -30, SYSDATETIME()), BatasSelesai = DATEADD(MINUTE, -2, SYSDATETIME())
        WHERE Id = @id AND Email = @email AND Status = 'BERJALAN'`,
    );
  if (ubah.rowsAffected[0] !== 1) throw new TidakBisaDiuji('waktu ujian dummy tidak bisa dimundurkan');
  const telat = await simpan(ck, 2, 'S');
  periksa('jawaban setelah batas waktu ditolak', ditutup(telat), `status ${telat.status}`);
  const ada = await pool
    .request()
    .input('id', sql.Int, id)
    .query<{ nomor: number }>('SELECT NomorSoal AS nomor FROM dbo.HCIS_Psikotes_Jawaban WHERE UjianId = @id');
  periksa('jawaban yang terlambat tidak tersimpan', ada.recordset.map((x) => x.nomor).join() === '1');
}

async function ujiLengkap(): Promise<void> {
  const sekarang = new Date();
  const menit = sekarang.getHours() * 60 + sekarang.getMinutes();
  if (menit < 2 || menit > 23 * 60 + 40) throw new Error('Jalankan antara pukul 00.02 dan 23.40 (jadwal uji memakai hari ini).');

  const admin = await login();
  await pastikanDatabaseSama(admin);

  const cap = `${tanggal()} ${sekarang.toTimeString().slice(0, 8)}`;
  let bahan: Bahan | null = null;
  await bagian('Persiapan data dummy', async () => {
    const op = await buatSesi(admin, `Uji Keamanan ${cap} OP`, 'OPERATOR', ['KORAN', 'TIU5', 'TIU6'].map(sedangBuka), ['A', 'B', 'C']);
    const fo = await buatSesi(admin, `Uji Keamanan ${cap} FO`, 'FOREMAN', ['PAPI', 'SJT'].map(sedangBuka), ['F']);
    const jadwal = [
      { tes: 'KORAN', tanggal: tanggal(), waktu_buka: '00:00', waktu_tutup: '00:01' },
      { tes: 'TIU5', tanggal: tanggal(1), waktu_buka: '00:00', waktu_tutup: '23:59' },
    ];
    const ja = await buatSesi(admin, `Uji Keamanan ${cap} JADWAL`, 'OPERATOR', jadwal, ['J']);
    const [a, b, c] = op.orang;
    bahan = { admin, cap, op, a, b, c, f: fo.orang[0], j: ja.orang[0], cookie: {} };
    console.log(`  Sesi dummy ${op.id}, ${fo.id}, dan ${ja.id} dibuat.`);
  });
  if (bahan) {
    const x: Bahan = bahan;
    await bagian('Token', () => ujiToken(x));
    await bagian('Token kelompok dan kuota', () => ujiKelompok(x));
    await bagian('Hak akses antarperan', () => ujiAntarperan(x));
    await bagian('Tes Koran', () => ujiKoran(x));
    await bagian('Antarpeserta (A dan B, tes yang sama)', () => ujiAntarpeserta(x));
    await bagian('Kebocoran TIU 5 dan TIU 6', () => ujiBocorTiu(x));
    await bagian('Kebocoran Papikostik dan SJT', () => ujiBocorForeman(x));
    await bagian('Jawaban setelah waktu habis', () => ujiWaktuHabis(x));
  }
  await bagian('Keluar', async () => {
    wajib(await minta('POST', '/api/admin/logout', { cookie: admin }), 204, 'logout admin');
    periksa('setelah logout, cookie admin lama tidak berlaku', (await minta('GET', '/api/admin/hasil', { cookie: admin })).status === 401);
  });
}

// ---------- batas percobaan (dijalankan terpisah) ----------

async function ujiBatas(): Promise<void> {
  // Username karangan: akun admin yang asli tidak ikut terkunci.
  const login: number[] = [];
  for (let i = 0; i < 11; i++) {
    login.push((await minta('POST', '/api/admin/login', { body: { username: 'uji-tidak-ada', password: 'salah-semua' }, boleh429: true })).status);
  }
  periksa('login salah dibatasi setelah paling banyak 10 kali', login.at(-1) === 429 && login.every((s) => s === 401 || s === 429), login.join());

  const tebak: number[] = [];
  for (let i = 0; i < 31; i++) {
    const body = { ...identitas('Penebak Uji', 'uji.tebak@contoh.test'), token: buatTokenPeserta(), tes: 'tes-1' };
    tebak.push((await minta('POST', '/api/peserta/masuk', { body, boleh429: true })).status);
  }
  periksa('menebak token dibatasi setelah paling banyak 30 kali', tebak.at(-1) === 429 && tebak.every((s) => s === 401 || s === 429), `status terakhir ${tebak.at(-1)}`);

  let ditolak = 0;
  let status = 401;
  while (status === 401 && ditolak <= 600) {
    const cookie = `psikotes_peserta=${randomBytes(32).toString('base64url')}`;
    status = (await minta('GET', '/api/peserta/saya', { cookie, boleh429: true })).status;
    if (status === 401) ditolak++;
  }
  periksa('cookie karangan yang berganti-ganti dibatasi setelah paling banyak 600 kali', status === 429, `status terakhir ${status} setelah ${ditolak} kali`);
  console.log('  Login dan masuk dari laptop ini sekarang terkunci sekitar 15 menit. Mulai ulang server uji untuk membukanya.');
}

// ---------- jalan ----------

async function main(): Promise<void> {
  const argumen = process.argv.slice(2);
  if (argumen.length > 1 || (argumen[0] !== undefined && !['--akses', '--batas'].includes(argumen[0]))) {
    throw new Error('Pilihan: tanpa argumen, --akses, atau --batas');
  }
  if (process.env.DB_NAME !== DATABASE_UJI) throw new Error(`DB_NAME di .env bukan ${DATABASE_UJI}. Uji ini tidak boleh memakai database lain.`);
  const lengkap = argumen.length === 0;
  if (lengkap && !process.stdin.isTTY) throw new Error('Jalankan langsung di terminal, karena kata sandi admin harus diketik. Tanpa login: --akses');

  await minta('GET', '/api/health');
  console.log(`Uji keamanan terhadap ${API}, database ${DATABASE_UJI}, ${new Date().toLocaleString('id-ID')}`);

  if (argumen[0] === '--batas') await bagian('Batas percobaan', ujiBatas);
  else await bagian('Akses tanpa login', ujiAkses);
  if (lengkap) await ujiLengkap();

  console.log(`\nLULUS ${jumlah.lulus}, GAGAL ${jumlah.gagal}, bagian yang tidak selesai diuji ${jumlah.tidakDiuji}`);
  for (const g of daftarGagal) console.log(`  GAGAL  ${g}`);
  if (jumlah.gagal > 0 || jumlah.tidakDiuji > 0) process.exitCode = 1;
}

main()
  .catch((galat: unknown) => {
    console.error('\nBerhenti:', uraiGalat(galat));
    process.exitCode = 1;
  })
  .finally(() => tutupPool());
