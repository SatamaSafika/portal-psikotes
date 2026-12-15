// Akses data sesi dan ujian untuk admin. Hanya menyentuh dbo.HCIS_Psikotes_Sesi dan dbo.HCIS_Psikotes_Ujian.
// Semua query berparameter. Tanggal dan jam dikirim sebagai teks lalu di-CAST di SQL,
// supaya tidak ada pergeseran zona waktu dari driver.
// Kolom database PascalCase (db/11); hasil query di-alias ke snake_case supaya tipe dan API tidak berubah.
import sql from 'mssql';
import { ambilPool } from '../../db/pool.js';
import type { Level } from '../level/level.js';
import type { JadwalTes } from './sesi.validasi.js';
import type { JenisTes, Template } from './undangan.js';

/** Satu token: satu peserta, satu tes, dengan jadwal tes itu. */
export interface BarisUjianBaru {
  email: string;
  nama: string | null;
  jadwal: JadwalTes;
  tokenHash: string;
  /** Token terenkripsi (lib/sandi-token) untuk ditampilkan ke admin. */
  tokenSandi: string;
}

/** Data baris sesi. tanggal dan waktu_* hanya ringkasan hari pertama; jadwal sebenarnya per token. */
export interface SesiBaru {
  nama_sesi: string;
  level: Level;
  tanggal: string;
  waktu_buka: string;
  waktu_tutup: string;
  daftar_tes: string;
}

export interface SesiRingkas {
  id: number;
  nama_sesi: string;
  tanggal: string;
  waktu_buka: string;
  waktu_tutup: string;
  daftar_tes: string;
  bank_versi: string;
  /** INDIVIDU atau KELOMPOK (db/09). */
  mode: 'INDIVIDU' | 'KELOMPOK';
  /** Level jabatan sesi (db/14). */
  level: Level;
}

export interface SesiDetail extends SesiRingkas {
  template_subjek: string;
  template_isi: string;
  /** Hanya sesi serentak: penerima email token (PIC). */
  email_penerima: string | null;
}

export interface UjianAdmin {
  ujian_id: number;
  /** Null untuk peserta kelompok. */
  email: string | null;
  kelompok_id: number | null;
  nama: string | null;
  jenis_tes: JenisTes;
  tanggal: string;
  waktu_buka: string;
  waktu_tutup: string;
  status: string;
  mulai_pada: string | null;
  selesai_pada: string | null;
  // Hasil (hanya untuk admin). Null sampai dihitung.
  jumlah_benar: number | null;
  jumlah_salah: number | null;
  jumlah_dijawab: number | null;
  n_koran: number | null;
  kategori: string | null;
  skor_akhir: number | null;
  /** Koran: 22 interval { dikerjakan, benar, salah }. */
  ringkasan_interval: unknown[] | null;
  aturan_versi: string | null;
  /** Saat HC membuka undangan di aplikasi email (db/08). */
  undangan_dikirim_pada: string | null;
  /** Token terenkripsi (db/12). Dibuka di service, tidak dikirim mentah ke browser. Null untuk token lama atau peserta serentak. */
  token_sandi: string | null;
}

// Kolom sesi sebagai teks: tanggal YYYY-MM-DD, jam HH:MM.
const KOLOM_SESI = `s.Id AS id, s.NamaSesi AS nama_sesi, CONVERT(CHAR(10), s.Tanggal, 23) AS tanggal,
  CONVERT(CHAR(5), s.WaktuBuka, 108) AS waktu_buka, CONVERT(CHAR(5), s.WaktuTutup, 108) AS waktu_tutup,
  s.DaftarTes AS daftar_tes, s.BankVersi AS bank_versi, s.Mode AS mode, s.Level AS level`;

/** Kode galat SQL Server untuk pelanggaran UNIQUE. */
export function galatUnik(galat: unknown): boolean {
  const n = (galat as { number?: unknown })?.number;
  return n === 2627 || n === 2601;
}

async function sisipkanUjian(tx: sql.Transaction, sesiId: number, baris: BarisUjianBaru[]): Promise<number[]> {
  const id: number[] = [];
  for (const b of baris) {
    // Jadwal (tanggal, jam) per token; berlaku_sampai = jam tutup tes itu.
    const hasil = await new sql.Request(tx)
      .input('sesiId', sql.Int, sesiId)
      .input('tes', sql.VarChar(10), b.jadwal.tes)
      .input('tanggal', sql.VarChar(10), b.jadwal.tanggal)
      .input('buka', sql.VarChar(5), b.jadwal.waktu_buka)
      .input('tutup', sql.VarChar(5), b.jadwal.waktu_tutup)
      .input('email', sql.NVarChar(150), b.email)
      .input('nama', sql.NVarChar(100), b.nama)
      .input('hash', sql.Char(64), b.tokenHash)
      .input('sandi', sql.VarChar(100), b.tokenSandi)
      .query<{ id: number }>(
        `INSERT INTO dbo.HCIS_Psikotes_Ujian
           (NamaSesi, JenisTes, Tanggal, WaktuBuka, WaktuTutup, BankVersi, Email, Nama, TokenHash, TokenSandi, BerlakuSampai, SesiId, Level)
         OUTPUT inserted.Id AS id
         SELECT s.NamaSesi, @tes, CAST(@tanggal AS DATE), CAST(@buka AS TIME(0)), CAST(@tutup AS TIME(0)),
                s.BankVersi, @email, @nama, @hash, @sandi,
                DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00:00' AS TIME(0)), CAST(@tutup AS TIME(0))),
                        CAST(CAST(@tanggal AS DATE) AS DATETIME2(0))),
                s.Id, s.Level
           FROM dbo.HCIS_Psikotes_Sesi s
          WHERE s.Id = @sesiId`,
      );
    id.push(hasil.recordset[0].id);
  }
  return id;
}

async function dalamTransaksi<T>(kerja: (tx: sql.Transaction) => Promise<T>): Promise<T> {
  const tx = new sql.Transaction(await ambilPool());
  await tx.begin();
  try {
    const hasil = await kerja(tx);
    await tx.commit();
    return hasil;
  } catch (galat) {
    await tx.rollback().catch(() => undefined);
    throw galat;
  }
}

/**
 * Membuat sesi dan seluruh baris ujian dalam satu transaksi.
 * Null bila hari pertama sesi sudah lewat menurut jam server database
 * (tanggal sesi = tanggal tes paling awal, jadi semua tes tidak di masa lalu).
 */
export function buatSesi(
  sesi: SesiBaru,
  template: Template,
  bankVersi: string,
  adminId: number,
  baris: BarisUjianBaru[],
): Promise<{ sesiId: number; ujianId: number[] } | null> {
  return dalamTransaksi(async (tx) => {
    const hasil = await new sql.Request(tx)
      .input('nama', sql.NVarChar(100), sesi.nama_sesi)
      .input('tanggal', sql.VarChar(10), sesi.tanggal)
      .input('buka', sql.VarChar(5), sesi.waktu_buka)
      .input('tutup', sql.VarChar(5), sesi.waktu_tutup)
      .input('tes', sql.VarChar(20), sesi.daftar_tes)
      .input('bank', sql.VarChar(20), bankVersi)
      .input('subjek', sql.NVarChar(200), template.subjek)
      .input('isi', sql.NVarChar(4000), template.isi)
      .input('admin', sql.Int, adminId)
      .input('level', sql.VarChar(20), sesi.level)
      .query<{ id: number }>(
        `INSERT INTO dbo.HCIS_Psikotes_Sesi
           (NamaSesi, Tanggal, WaktuBuka, WaktuTutup, DaftarTes, BankVersi, TemplateSubjek, TemplateIsi, DibuatOleh, Level)
         OUTPUT inserted.Id AS id
         SELECT @nama, CAST(@tanggal AS DATE), CAST(@buka AS TIME(0)), CAST(@tutup AS TIME(0)), @tes, @bank, @subjek, @isi, @admin, @level
          WHERE CAST(@tanggal AS DATE) >= CAST(SYSDATETIME() AS DATE)`,
      );
    const sesiId = hasil.recordset[0]?.id;
    if (sesiId === undefined) return null;
    return { sesiId, ujianId: await sisipkanUjian(tx, sesiId, baris) };
  });
}

export function tambahUjian(sesiId: number, baris: BarisUjianBaru[]): Promise<number[]> {
  return dalamTransaksi((tx) => sisipkanUjian(tx, sesiId, baris));
}

export async function daftarSesi(): Promise<(SesiRingkas & Record<string, number>)[]> {
  const pool = await ambilPool();
  const hasil = await pool.request().query(
    // Individu: peserta = email berbeda. Kelompok: setiap catatan ujian adalah satu peserta
    // (email serentak sejak db/12 tidak dihitung terpisah, karena boleh sama).
    `SELECT ${KOLOM_SESI},
            COUNT(DISTINCT CASE WHEN u.KelompokId IS NULL THEN u.Email END)
              + SUM(CASE WHEN u.KelompokId IS NOT NULL THEN 1 ELSE 0 END) AS jumlah_peserta,
            COUNT(u.Id) AS jumlah_token,
            SUM(CASE WHEN u.Status = 'BELUM_DIPAKAI' THEN 1 ELSE 0 END) AS belum_dipakai,
            SUM(CASE WHEN u.Status = 'BERJALAN' THEN 1 ELSE 0 END) AS berjalan,
            SUM(CASE WHEN u.Status IN ('DIKIRIM', 'WAKTU_HABIS') THEN 1 ELSE 0 END) AS selesai,
            SUM(CASE WHEN u.Status = 'DICABUT' THEN 1 ELSE 0 END) AS dicabut,
            SUM(CASE WHEN u.Status = 'TIDAK_SELESAI' THEN 1 ELSE 0 END) AS tidak_selesai
       FROM dbo.HCIS_Psikotes_Sesi s
       LEFT JOIN dbo.HCIS_Psikotes_Ujian u ON u.SesiId = s.Id
      GROUP BY s.Id, s.NamaSesi, s.Tanggal, s.WaktuBuka, s.WaktuTutup, s.DaftarTes, s.BankVersi, s.Mode, s.Level
      ORDER BY s.Tanggal DESC, s.Id DESC`,
  );
  return hasil.recordset;
}

export async function ambilSesi(id: number): Promise<SesiDetail | null> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('id', sql.Int, id)
    .query<SesiDetail>(
      `SELECT ${KOLOM_SESI}, s.TemplateSubjek AS template_subjek, s.TemplateIsi AS template_isi, s.EmailPenerima AS email_penerima
         FROM dbo.HCIS_Psikotes_Sesi s WHERE s.Id = @id`,
    );
  return hasil.recordset[0] ?? null;
}

export async function daftarUjianSesi(sesiId: number): Promise<UjianAdmin[]> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('id', sql.Int, sesiId)
    .query<UjianAdmin>(
      `SELECT Id AS ujian_id, Email AS email, KelompokId AS kelompok_id, Nama AS nama, JenisTes AS jenis_tes,
              CONVERT(CHAR(10), Tanggal, 23) AS tanggal,
              CONVERT(CHAR(5), WaktuBuka, 108) AS waktu_buka, CONVERT(CHAR(5), WaktuTutup, 108) AS waktu_tutup,
              Status AS status,
              CONVERT(VARCHAR(19), MulaiPada, 120) AS mulai_pada,
              CONVERT(VARCHAR(19), SelesaiPada, 120) AS selesai_pada,
              JumlahBenar AS jumlah_benar, JumlahSalah AS jumlah_salah, JumlahDijawab AS jumlah_dijawab,
              NKoran AS n_koran, Kategori AS kategori, SkorAkhir AS skor_akhir,
              RingkasanInterval AS ringkasan_interval, AturanVersi AS aturan_versi,
              CONVERT(VARCHAR(19), UndanganDikirimPada, 120) AS undangan_dikirim_pada,
              TokenSandi AS token_sandi
         FROM dbo.HCIS_Psikotes_Ujian
        WHERE SesiId = @id
        ORDER BY COALESCE(Nama, Email), Email, CASE JenisTes WHEN 'TIU5' THEN 1 WHEN 'TIU6' THEN 2 ELSE 3 END`,
    );
  return hasil.recordset.map((u) => ({
    ...u,
    ringkasan_interval: typeof u.ringkasan_interval === 'string' ? (JSON.parse(u.ringkasan_interval) as unknown[]) : null,
  }));
}

/** Tandai undangan satu peserta di satu sesi sudah dibuka di aplikasi email. Jumlah baris yang ditandai. */
export async function tandaiUndanganDikirim(sesiId: number, email: string): Promise<number> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('sesiId', sql.Int, sesiId)
    .input('email', sql.NVarChar(150), email)
    .query('UPDATE dbo.HCIS_Psikotes_Ujian SET UndanganDikirimPada = SYSDATETIME() WHERE SesiId = @sesiId AND Email = @email');
  return hasil.rowsAffected[0];
}

export async function simpanTemplate(id: number, t: Template): Promise<boolean> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('id', sql.Int, id)
    .input('subjek', sql.NVarChar(200), t.subjek)
    .input('isi', sql.NVarChar(4000), t.isi)
    .query('UPDATE dbo.HCIS_Psikotes_Sesi SET TemplateSubjek = @subjek, TemplateIsi = @isi WHERE Id = @id');
  return hasil.rowsAffected[0] === 1;
}

const KOLOM_JADWAL = `JenisTes AS tes, CONVERT(CHAR(10), Tanggal, 23) AS tanggal,
  CONVERT(CHAR(5), WaktuBuka, 108) AS waktu_buka, CONVERT(CHAR(5), WaktuTutup, 108) AS waktu_tutup`;

/**
 * Jadwal per tes sebuah sesi, dibaca dari token yang sudah ada (semua peserta sesi berjadwal sama).
 * Null bila jadwal satu tes ternyata tidak seragam.
 */
export async function jadwalSesi(sesiId: number): Promise<JadwalTes[] | null> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('sesiId', sql.Int, sesiId)
    .query<JadwalTes>(`SELECT DISTINCT ${KOLOM_JADWAL} FROM dbo.HCIS_Psikotes_Ujian WHERE SesiId = @sesiId`);
  const jadwal = hasil.recordset;
  if (new Set(jadwal.map((j) => j.tes)).size !== jadwal.length) return null;
  return jadwal;
}

/** Ujian milik satu email di satu sesi yang tokennya belum dipakai, beserta jadwalnya. */
export async function ujianBelumDipakai(sesiId: number, email: string): Promise<(JadwalTes & { id: number; nama: string | null })[]> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('sesiId', sql.Int, sesiId)
    .input('email', sql.NVarChar(150), email)
    .query<JadwalTes & { id: number; nama: string | null }>(
      `SELECT Id AS id, Nama AS nama, ${KOLOM_JADWAL} FROM dbo.HCIS_Psikotes_Ujian
        WHERE SesiId = @sesiId AND Email = @email AND Status = 'BELUM_DIPAKAI'`,
    );
  return hasil.recordset;
}

/** Token satu peserta yang masih bisa dikirim: belum dipakai dan jadwalnya belum tutup menurut jam server database. */
export async function ujianBisaDikirim(
  sesiId: number,
  email: string,
): Promise<(JadwalTes & { ujian_id: number; nama: string | null; token_sandi: string | null })[]> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('sesiId', sql.Int, sesiId)
    .input('email', sql.NVarChar(150), email)
    .query<JadwalTes & { ujian_id: number; nama: string | null; token_sandi: string | null }>(
      `SELECT Id AS ujian_id, Nama AS nama, TokenSandi AS token_sandi, ${KOLOM_JADWAL} FROM dbo.HCIS_Psikotes_Ujian
        WHERE SesiId = @sesiId AND Email = @email AND Status = 'BELUM_DIPAKAI' AND SYSDATETIME() < BerlakuSampai`,
    );
  return hasil.recordset;
}

class StatusBerubah extends Error {}

/**
 * Mengganti hash token, semua atau tidak sama sekali. Hanya untuk token yang belum dipakai.
 * Mengembalikan false (dan membatalkan semua) bila salah satu sudah tidak BELUM_DIPAKAI.
 */
export async function gantiToken(ganti: { id: number; tokenHash: string; tokenSandi: string }[]): Promise<boolean> {
  try {
    await dalamTransaksi(async (tx) => {
      for (const g of ganti) {
        const hasil = await new sql.Request(tx)
          .input('id', sql.Int, g.id)
          .input('hash', sql.Char(64), g.tokenHash)
          .input('sandi', sql.VarChar(100), g.tokenSandi)
          .query(
            `UPDATE dbo.HCIS_Psikotes_Ujian SET TokenHash = @hash, TokenSandi = @sandi WHERE Id = @id AND Status = 'BELUM_DIPAKAI'`,
          );
        if (hasil.rowsAffected[0] !== 1) throw new StatusBerubah();
      }
    });
    return true;
  } catch (galat) {
    if (galat instanceof StatusBerubah) return false;
    throw galat;
  }
}

/** Mencabut token yang belum dipakai atau sedang berjalan. Sesi peserta ikut diputus. */
export async function cabutUjian(id: number): Promise<boolean> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('id', sql.Int, id)
    .query(
      `UPDATE dbo.HCIS_Psikotes_Ujian
          SET Status = 'DICABUT', SesiPesertaHash = NULL, SesiPesertaAktif = NULL
        WHERE Id = @id AND Status IN ('BELUM_DIPAKAI', 'BERJALAN')`,
    );
  return hasil.rowsAffected[0] === 1;
}
