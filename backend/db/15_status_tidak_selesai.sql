/* Portal Psikotes - status TIDAK_SELESAI untuk Papikostik (B-07 lanjutan, Panduan Bridging v1.11 5.4.2, D-28 dan D-29,
   9 Desember 2026). Jalankan setelah 14. Dijalankan manual lewat SSMS. Hanya menyentuh dbo.HCIS_Psikotes_Ujian.

   PENGAMAN: skrip ini hanya berjalan di database PSIKOTES_UJI (database uji lokal). Untuk BA atau versi perusahaan
   perlu persetujuan kak Rifai; ubah pengaman di bawah secara sadar, jangan dihapus diam-diam.

   Perubahan:
   - CHECK Status di Ujian diperluas dengan TIDAK_SELESAI (constraint lama diganti, data tidak diubah).
     TIDAK_SELESAI = Papikostik dihentikan server karena tidak ada jawaban baru selama batas pengaman (30 menit sejak
     jawaban terakhir, atau sejak mulai bila belum ada jawaban). Tanpa skor; jawaban mentah tetap tersimpan.
     HC dapat menerbitkan token baru. Panjang 'TIDAK_SELESAI' 13 karakter, muat di Status VARCHAR(15).

   Tidak ada kolom baru, DROP TABLE, DROP COLUMN, atau perubahan data. Satu transaksi, aman dijalankan ulang. */

DECLARE @db SYSNAME = DB_NAME();
IF @db <> N'PSIKOTES_UJI'
BEGIN
    RAISERROR(N'Dihentikan: db/15 hanya untuk database PSIKOTES_UJI. Database sekarang: %s', 16, 1, @db);
    SET NOEXEC ON;
END;
GO

SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    IF EXISTS (SELECT 1 FROM sys.check_constraints
                WHERE name = 'CK_HCIS_Psikotes_Ujian_Status' AND parent_object_id = OBJECT_ID('dbo.HCIS_Psikotes_Ujian'))
        ALTER TABLE dbo.HCIS_Psikotes_Ujian DROP CONSTRAINT CK_HCIS_Psikotes_Ujian_Status;
    ALTER TABLE dbo.HCIS_Psikotes_Ujian WITH CHECK ADD CONSTRAINT CK_HCIS_Psikotes_Ujian_Status
        CHECK (Status IN ('BELUM_DIPAKAI','BERJALAN','DIKIRIM','WAKTU_HABIS','DICABUT','KEDALUWARSA','TIDAK_SELESAI'));

    COMMIT TRANSACTION;
    PRINT 'Selesai: CHECK Status Ujian memuat TIDAK_SELESAI.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT 'Dibatalkan, tidak ada yang berubah.';
    THROW;
END CATCH;
GO

/* ---------- Pemeriksaan (hanya SELECT) ---------- */
-- Harus 1 baris, definisi memuat TIDAK_SELESAI, is_not_trusted = 0
SELECT name, definition, is_not_trusted, is_disabled
  FROM sys.check_constraints
 WHERE name = 'CK_HCIS_Psikotes_Ujian_Status' AND parent_object_id = OBJECT_ID('dbo.HCIS_Psikotes_Ujian');

-- Sebaran status sekarang (TIDAK_SELESAI belum ada sebelum B-07 lanjutan berjalan)
SELECT Status, COUNT(*) AS jumlah FROM dbo.HCIS_Psikotes_Ujian GROUP BY Status;

SET NOEXEC OFF;
GO
