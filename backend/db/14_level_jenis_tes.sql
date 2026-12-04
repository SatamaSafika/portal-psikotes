/* Portal Psikotes - level jabatan dan jenis tes baru (B-03, ADR 0001 dan 0002, 3 Desember 2026). Jalankan setelah 13.
   Dijalankan manual lewat SSMS. Hanya menyentuh dbo.HCIS_Psikotes_Sesi, dbo.HCIS_Psikotes_Ujian, dbo.HCIS_Psikotes_Kelompok.

   PENGAMAN: skrip ini hanya berjalan di database PSIKOTES_UJI (database uji lokal). Untuk BA atau versi perusahaan
   perlu persetujuan kak Rifai; ubah pengaman di bawah secara sadar, jangan dihapus diam-diam.

   Perubahan:
   - Sesi.Level        VARCHAR(20) NOT NULL DEFAULT 'OPERATOR', CHECK level yang dikenal. Sesi lama otomatis OPERATOR.
   - Ujian.Level       VARCHAR(20) NULL, CHECK level yang dikenal. Disalin dari sesi saat token dibuat atau kuota diklaim.
                       NULL pada baris lama dibaca OPERATOR oleh aplikasi.
   - Ujian.HasilRinci  NVARCHAR(4000) NULL, CHECK ISJSON. Hasil rinci per jenis tes (4 aspek Kraepelin, 20 dimensi
                       Papikostik, 5 kompetensi SJT). Ikut terhapus bersama baris ujian pada retensi 4 bulan.
   - CHECK JenisTes di Ujian dan Kelompok diperluas dengan PAPI dan SJT (constraint lama diganti, data tidak diubah).

   Tidak ada DROP TABLE, DROP COLUMN, atau perubahan data. Satu transaksi, aman dijalankan ulang. */

DECLARE @db SYSNAME = DB_NAME();
IF @db <> N'PSIKOTES_UJI'
BEGIN
    RAISERROR(N'Dihentikan: db/14 hanya untuk database PSIKOTES_UJI. Database sekarang: %s', 16, 1, @db);
    SET NOEXEC ON;
END;
GO

SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    -- Level sesi
    IF COL_LENGTH('dbo.HCIS_Psikotes_Sesi', 'Level') IS NULL
        ALTER TABLE dbo.HCIS_Psikotes_Sesi ADD Level VARCHAR(20) NOT NULL
            CONSTRAINT DF_HCIS_Psikotes_Sesi_Level DEFAULT 'OPERATOR'
            CONSTRAINT CK_HCIS_Psikotes_Sesi_Level CHECK (Level IN
                ('OPERATOR','FOREMAN','SUPERVISOR','KOORDINATOR','MANAGER','SENIOR_MANAGER'));

    -- Level ujian (salinan dari sesi)
    IF COL_LENGTH('dbo.HCIS_Psikotes_Ujian', 'Level') IS NULL
        ALTER TABLE dbo.HCIS_Psikotes_Ujian ADD Level VARCHAR(20) NULL
            CONSTRAINT CK_HCIS_Psikotes_Ujian_Level CHECK (Level IS NULL OR Level IN
                ('OPERATOR','FOREMAN','SUPERVISOR','KOORDINATOR','MANAGER','SENIOR_MANAGER'));

    -- Hasil rinci
    IF COL_LENGTH('dbo.HCIS_Psikotes_Ujian', 'HasilRinci') IS NULL
        ALTER TABLE dbo.HCIS_Psikotes_Ujian ADD HasilRinci NVARCHAR(4000) NULL
            CONSTRAINT CK_HCIS_Psikotes_Ujian_HasilRinci CHECK (HasilRinci IS NULL OR ISJSON(HasilRinci) = 1);

    -- Jenis tes: PAPI dan SJT
    IF EXISTS (SELECT 1 FROM sys.check_constraints
                WHERE name = 'CK_HCIS_Psikotes_Ujian_Jenis' AND parent_object_id = OBJECT_ID('dbo.HCIS_Psikotes_Ujian'))
        ALTER TABLE dbo.HCIS_Psikotes_Ujian DROP CONSTRAINT CK_HCIS_Psikotes_Ujian_Jenis;
    ALTER TABLE dbo.HCIS_Psikotes_Ujian WITH CHECK ADD CONSTRAINT CK_HCIS_Psikotes_Ujian_Jenis
        CHECK (JenisTes IN ('TIU5','TIU6','KORAN','PAPI','SJT'));

    IF EXISTS (SELECT 1 FROM sys.check_constraints
                WHERE name = 'CK_HCIS_Psikotes_Kelompok_Jenis' AND parent_object_id = OBJECT_ID('dbo.HCIS_Psikotes_Kelompok'))
        ALTER TABLE dbo.HCIS_Psikotes_Kelompok DROP CONSTRAINT CK_HCIS_Psikotes_Kelompok_Jenis;
    ALTER TABLE dbo.HCIS_Psikotes_Kelompok WITH CHECK ADD CONSTRAINT CK_HCIS_Psikotes_Kelompok_Jenis
        CHECK (JenisTes IN ('TIU5','TIU6','KORAN','PAPI','SJT'));

    COMMIT TRANSACTION;
    PRINT 'Selesai: Level (Sesi, Ujian), HasilRinci, dan CHECK JenisTes diperbarui.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT 'Dibatalkan, tidak ada yang berubah.';
    THROW;
END CATCH;
GO

/* ---------- Pemeriksaan (hanya SELECT) ---------- */
-- Harus 3 baris: Sesi.Level, Ujian.Level, Ujian.HasilRinci
SELECT OBJECT_NAME(c.object_id) AS tabel, c.name AS kolom, TYPE_NAME(c.user_type_id) AS tipe, c.max_length, c.is_nullable
  FROM sys.columns c
 WHERE (c.object_id = OBJECT_ID('dbo.HCIS_Psikotes_Sesi') AND c.name = 'Level')
    OR (c.object_id = OBJECT_ID('dbo.HCIS_Psikotes_Ujian') AND c.name IN ('Level', 'HasilRinci'));

-- Harus 5 baris constraint, definisi JenisTes memuat PAPI dan SJT
SELECT OBJECT_NAME(parent_object_id) AS tabel, name, definition
  FROM sys.check_constraints
 WHERE name IN ('CK_HCIS_Psikotes_Sesi_Level', 'CK_HCIS_Psikotes_Ujian_Level', 'CK_HCIS_Psikotes_Ujian_HasilRinci',
                'CK_HCIS_Psikotes_Ujian_Jenis', 'CK_HCIS_Psikotes_Kelompok_Jenis');

-- Semua sesi lama harus OPERATOR
SELECT Level, COUNT(*) AS jumlah_sesi FROM dbo.HCIS_Psikotes_Sesi GROUP BY Level;

SET NOEXEC OFF;
GO
