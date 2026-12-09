// Akses data pengerjaan: jawaban, kirim, dan penutupan otomatis saat waktu habis.
// Hanya menyentuh dbo.HCIS_Psikotes_Ujian dan dbo.HCIS_Psikotes_Jawaban. Semua query berparameter.
// Waktu selalu menurut jam server database (SYSDATETIME).
// Kolom database PascalCase (db/11); hasil query di-alias ke snake_case supaya tipe dan API tidak berubah.
import sql from 'mssql';
import { ambilPool } from '../../db/pool.js';
import {
  isiParameter,
  sqlAktivitasTerakhir,
  sqlLewatPengaman,
  sqlMasihBerjalan,
  TES_WAKTU_ANJURAN,
  type AlasanTutup,
  type BatasWaktu,
} from './batas-waktu.js';
import type { HasilValidasiKoran, JawabanTiu, KodeTolakKoran, KonteksKoran } from './pengerjaan.validasi.js';

/**
 * Pengerjaan masih menerima jawaban (alias tabel ujian: u). Koran/TIU: belum lewat BatasSelesai + toleransi.
 * Papikostik: belum lewat batas pengaman sejak aktivitas terakhir (B-07 lanjutan). Lihat batas-waktu.ts.
 */
const MASIH_BERJALAN = sqlMasihBerjalan('u');

export interface KeadaanUjian {
  bank_versi: string;
  sudah_mulai: boolean;
  /** true bila jawaban masih boleh disimpan. */
  boleh_tulis: boolean;
}

export async function keadaanUjian(id: number, b: BatasWaktu): Promise<KeadaanUjian | null> {
  const pool = await ambilPool();
  const hasil = await isiParameter(pool.request().input('id', sql.Int, id), b).query<KeadaanUjian>(
    `SELECT u.BankVersi AS bank_versi,
            CAST(CASE WHEN u.MulaiPada IS NULL THEN 0 ELSE 1 END AS BIT) AS sudah_mulai,
            CAST(CASE WHEN ${MASIH_BERJALAN} THEN 1 ELSE 0 END AS BIT) AS boleh_tulis
       FROM dbo.HCIS_Psikotes_Ujian u
      WHERE u.Id = @id`,
  );
  return hasil.recordset[0] ?? null;
}

/** Jawaban tersimpan, tanpa waktu (data waktu tidak dikirim ke peserta). */
export async function ambilJawaban(id: number): Promise<{ nomor: number; jawaban: string | null }[]> {
  const pool = await ambilPool();
  const hasil = await pool
    .request()
    .input('id', sql.Int, id)
    .query<{ nomor: number; jawaban: string | null }>(
      'SELECT NomorSoal AS nomor, Jawaban AS jawaban FROM dbo.HCIS_Psikotes_Jawaban WHERE UjianId = @id ORDER BY NomorSoal',
    );
  return hasil.recordset;
}

/** Menjalankan kerja dalam transaksi setelah mengunci baris ujian. Null bila pengerjaan sudah tidak berjalan. */
async function denganKunciUjian<T>(
  id: number,
  b: BatasWaktu,
  kerja: (tx: sql.Transaction, berjalanMs: number) => Promise<T>,
): Promise<T | null> {
  const tx = new sql.Transaction(await ambilPool());
  await tx.begin();
  try {
    // Batas pengaman Papikostik ikut diperiksa di sini, di dalam kunci yang sama dengan penyimpanan:
    // tidak ada celah antara menit ke-30 dan penutupan berkala berikutnya.
    const kunci = await isiParameter(new sql.Request(tx).input('id', sql.Int, id), b).query<{ berjalan_ms: number }>(
      `SELECT DATEDIFF(MILLISECOND, u.MulaiPada, SYSDATETIME()) AS berjalan_ms
         FROM dbo.HCIS_Psikotes_Ujian u WITH (UPDLOCK, ROWLOCK)
        WHERE u.Id = @id AND ${MASIH_BERJALAN}`,
    );
    if (kunci.recordset.length === 0) {
      await tx.rollback();
      return null;
    }
    const hasil = await kerja(tx, kunci.recordset[0].berjalan_ms);
    await tx.commit();
    return hasil;
  } catch (galat) {
    await tx.rollback().catch(() => undefined);
    throw galat;
  }
}

/** TIU 5 dan TIU 6: simpan atau ubah jawaban (null = dikosongkan). False bila waktu sudah habis. */
export async function simpanTiu(id: number, b: BatasWaktu, jawaban: JawabanTiu[]): Promise<boolean> {
  const hasil = await denganKunciUjian(id, b, async (tx) => {
    for (const j of jawaban) {
      await new sql.Request(tx)
        .input('id', sql.Int, id)
        .input('nomor', sql.Int, j.nomor)
        .input('jawaban', sql.VarChar(5), j.jawaban)
        .query(
          `UPDATE dbo.HCIS_Psikotes_Jawaban SET Jawaban = @jawaban, DijawabPada = SYSDATETIME()
            WHERE UjianId = @id AND NomorSoal = @nomor;
           IF @@ROWCOUNT = 0
             INSERT INTO dbo.HCIS_Psikotes_Jawaban (UjianId, NomorSoal, Jawaban) VALUES (@id, @nomor, @jawaban);`,
        );
    }
    return true;
  });
  return hasil === true;
}

export type HasilKoran =
  | { status: 'tutup' }
  | { status: 'tolak'; galat: string[]; kode: KodeTolakKoran }
  | { status: 'ok'; nomor_terakhir: number };

/**
 * Koran: periksa kiriman terhadap jawaban terakhir dan jam server di dalam transaksi yang sama,
 * lalu sisipkan. Kiriman yang melanggar ditolak seluruhnya.
 */
export async function simpanKoran(
  id: number,
  b: BatasWaktu,
  periksa: (ctx: Pick<KonteksKoran, 'terakhir' | 'berjalanMs'>) => HasilValidasiKoran,
): Promise<HasilKoran> {
  class Tolak extends Error {
    constructor(
      public readonly galat: string[],
      public readonly kode: KodeTolakKoran,
    ) {
      super('tolak');
    }
  }
  try {
    const hasil = await denganKunciUjian(id, b, async (tx, berjalanMs) => {
      const akhir = await new sql.Request(tx)
        .input('id', sql.Int, id)
        .query<{ nomor: number; waktu_ms: number | null }>(
          `SELECT TOP 1 NomorSoal AS nomor, WaktuMs AS waktu_ms FROM dbo.HCIS_Psikotes_Jawaban
            WHERE UjianId = @id ORDER BY NomorSoal DESC`,
        );
      const t = akhir.recordset[0];
      const v = periksa({ terakhir: t ? { nomor: t.nomor, waktu_ms: t.waktu_ms ?? 0 } : null, berjalanMs });
      if (v.galat.length > 0) throw new Tolak(v.galat, v.kode ?? 'KORAN_INVALID');
      for (const j of v.jawaban) {
        await new sql.Request(tx)
          .input('id', sql.Int, id)
          .input('nomor', sql.Int, j.nomor)
          .input('jawaban', sql.VarChar(5), j.jawaban)
          .input('waktu', sql.Int, j.waktu_ms)
          .query('INSERT INTO dbo.HCIS_Psikotes_Jawaban (UjianId, NomorSoal, Jawaban, WaktuMs) VALUES (@id, @nomor, @jawaban, @waktu)');
      }
      return v.jawaban[v.jawaban.length - 1].nomor;
    });
    return hasil === null ? { status: 'tutup' } : { status: 'ok', nomor_terakhir: hasil };
  } catch (galat) {
    if (galat instanceof Tolak) return { status: 'tolak', galat: galat.galat, kode: galat.kode };
    throw galat;
  }
}

/** Peserta menyelesaikan ujian. Sesi peserta ditutup. False bila sudah tidak berjalan. */
export async function kirim(id: number, b: BatasWaktu): Promise<boolean> {
  const pool = await ambilPool();
  const hasil = await isiParameter(pool.request().input('id', sql.Int, id), b).query(
    `UPDATE u
        SET Status = 'DIKIRIM', SelesaiPada = SYSDATETIME(), SesiPesertaHash = NULL, SesiPesertaAktif = NULL
       FROM dbo.HCIS_Psikotes_Ujian u
      WHERE u.Id = @id AND ${MASIH_BERJALAN}`,
  );
  return hasil.rowsAffected[0] === 1;
}

/**
 * Papikostik yang lewat batas pengaman menjadi TIDAK_SELESAI (tanpa skor, jawaban mentah tetap tersimpan, D-29).
 * SelesaiPada = aktivitas terakhir. SesiPesertaHash sengaja dibiarkan supaya browser peserta yang masih terbuka
 * bisa diberi tahu alasannya (401 TES_DIHENTIKAN, lihat sesiDihentikan); sesi itu tetap tidak berlaku karena
 * hanya status BERJALAN yang diterima. Hash ikut terhapus bersama baris ujian pada retensi.
 */
const HENTIKAN = `UPDATE u
    SET Status = 'TIDAK_SELESAI', SelesaiPada = ${sqlAktivitasTerakhir('u')}, SesiPesertaAktif = NULL
   FROM dbo.HCIS_Psikotes_Ujian u`;

/**
 * Dipanggil saat simpan/kirim ditolak: bila penyebabnya batas pengaman, tandai sekarang (tidak menunggu penutupan
 * berkala) dan kembalikan alasan tutup supaya rute membalas dengan kode yang tepat.
 */
export async function alasanTutup(id: number, b: BatasWaktu): Promise<AlasanTutup> {
  const pool = await ambilPool();
  const hasil = await isiParameter(pool.request().input('id', sql.Int, id), b).query<{ status: string; jenis_tes: string }>(
    `${HENTIKAN} WHERE u.Id = @id AND ${sqlLewatPengaman('u')};
     SELECT Status AS status, JenisTes AS jenis_tes FROM dbo.HCIS_Psikotes_Ujian WHERE Id = @id;`,
  );
  const r = hasil.recordset[0];
  if (r?.status === 'TIDAK_SELESAI') return 'TES_DIHENTIKAN';
  if (r?.status === 'WAKTU_HABIS') return 'WAKTU_HABIS';
  // Tes berbatas keras yang masih BERJALAN tapi lewat batas: belum disentuh penutupan berkala.
  if (r?.status === 'BERJALAN' && r.jenis_tes !== TES_WAKTU_ANJURAN) return 'WAKTU_HABIS';
  return 'TES_DITUTUP';
}

/**
 * Penutupan otomatis (dijalankan berkala):
 * - Koran/TIU sudah mulai dan lewat batas_selesai + toleransi -> WAKTU_HABIS (terkirim otomatis, jawaban tersimpan
 *   tetap dinilai). Papikostik tidak pernah ditutup paksa karena waktu (5.4.2).
 * - Papikostik tanpa jawaban baru selama batas pengaman -> TIDAK_SELESAI.
 * - token belum dipakai, atau sudah dipakai tapi tidak pernah mulai, dan jadwal sudah tutup -> KEDALUWARSA.
 */
export async function tutupOtomatis(b: BatasWaktu): Promise<{ waktu_habis: number; tidak_selesai: number; kedaluwarsa: number }> {
  const pool = await ambilPool();
  const hasil = await isiParameter(pool.request(), b).query(
    `UPDATE dbo.HCIS_Psikotes_Ujian
        SET Status = 'WAKTU_HABIS', SelesaiPada = BatasSelesai, SesiPesertaHash = NULL, SesiPesertaAktif = NULL
      WHERE Status = 'BERJALAN' AND MulaiPada IS NOT NULL AND JenisTes <> @jenisAnjuran
        AND SYSDATETIME() > DATEADD(SECOND, @toleransi, BatasSelesai);
     ${HENTIKAN} WHERE ${sqlLewatPengaman('u')};
     UPDATE dbo.HCIS_Psikotes_Ujian
        SET Status = 'KEDALUWARSA', SesiPesertaHash = NULL, SesiPesertaAktif = NULL
      WHERE Status IN ('BELUM_DIPAKAI', 'BERJALAN') AND MulaiPada IS NULL
        AND SYSDATETIME() >= BerlakuSampai;`,
  );
  return {
    waktu_habis: hasil.rowsAffected[0] ?? 0,
    tidak_selesai: hasil.rowsAffected[1] ?? 0,
    kedaluwarsa: hasil.rowsAffected[2] ?? 0,
  };
}
