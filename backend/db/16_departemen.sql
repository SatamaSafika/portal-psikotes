/* Portal Psikotes - Departemen peserta (B-16, Panduan Bridging v1.11, D-26 no. 8, D-27 no. 1, 11 Desember 2026).
   Jalankan setelah 15. Dijalankan manual lewat SSMS. Hanya menyentuh dbo.HCIS_Psikotes_Ujian.

   PENGAMAN: skrip ini hanya berjalan di database PSIKOTES_UJI (database uji lokal). Untuk BA atau versi perusahaan
   perlu persetujuan kak Rifai; ubah pengaman di bawah secara sadar, jangan dihapus diam-diam.

   Kolom baru di HCIS_Psikotes_Ujian (NULL, tanpa nilai bawaan):
   - Departemen NVARCHAR(100) : "Departemen Asal atau Yang Dilamar", diisi peserta saat verifikasi (wajib untuk semua
                                level sejak B-16). NULL untuk baris sebelum fitur ini dan token yang belum dipakai.
                                Tampil di Review, Cetak PDF, dan Ekspor Excel HC sebagai "Departemen: (isi)".
   Termasuk data peserta: ikut terhapus bersama baris ujian pada retensi 4 bulan.

   Hanya ADD COLUMN. Tidak ada DROP dan tidak ada data yang diubah. Satu transaksi, aman dijalankan ulang. */

DECLARE @db SYSNAME = DB_NAME();
IF @db <> N'PSIKOTES_UJI'
BEGIN
    RAISERROR(N'Dihentikan: db/16 hanya untuk database PSIKOTES_UJI. Database sekarang: %s', 16, 1, @db);
    SET NOEXEC ON;
END;
GO

SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    IF COL_LENGTH('dbo.HCIS_Psikotes_Ujian', 'Departemen') IS NULL
        ALTER TABLE dbo.HCIS_Psikotes_Ujian ADD Departemen NVARCHAR(100) NULL;

    COMMIT TRANSACTION;
    PRINT 'Selesai: kolom Departemen ditambahkan (atau sudah ada).';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT 'Dibatalkan, tidak ada yang berubah.';
    THROW;
END CATCH;
GO

/* ---------- Pemeriksaan (hanya SELECT): harus 1 baris, nvarchar, max_length 200 (byte), is_nullable 1 ---------- */
SELECT c.name AS kolom, TYPE_NAME(c.user_type_id) AS tipe, c.max_length, c.is_nullable
  FROM sys.columns c
 WHERE c.object_id = OBJECT_ID('dbo.HCIS_Psikotes_Ujian') AND c.name = 'Departemen';

SET NOEXEC OFF;
GO
