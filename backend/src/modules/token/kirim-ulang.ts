// Kirim ulang undangan dan email token kelompok dengan token yang SAMA (prototipe v54, disetujui pemilik proyek 15 Desember 2026).
// Token dibuka dari kolom terenkripsi (db/12) dan emailnya disusun ulang di server. Tidak ada yang ditulis ke database, dan
// token baru tidak pernah dibuat diam-diam: bila satu token aktif tidak bisa dibuka, permintaan ditolak dengan alasannya.
// Token hanya ada di isi respons untuk admin yang login; tidak di URL dan tidak di log.
import type { KonfigurasiAplikasi } from '../../config/env.js';
import { bukaToken } from '../../lib/sandi-token.js';
import { daftarKelompokSesi } from './kelompok.repo.js';
import * as repo from './sesi.repo.js';
import { GalatPermintaan, type UndanganPeserta } from './sesi.service.js';
import { DAFTAR_TES, type JadwalTes } from './sesi.validasi.js';
import { LABEL_TES, isiEmailKelompok, isiUndangan, type Template, type Undangan } from './undangan.js';

const urutBaku = (a: JadwalTes, b: JadwalTes): number => DAFTAR_TES.indexOf(a.tes) - DAFTAR_TES.indexOf(b.tes);
const templateSesi = (s: repo.SesiDetail): Template => ({ subjek: s.template_subjek, isi: s.template_isi });

/**
 * Membuka semua token, atau menolak semuanya. Dua sebab dibedakan: token lama yang memang tidak disimpan (HC membuat token
 * baru), dan token tersimpan yang tidak terbuka (kunci berbeda atau isi rusak; urusan pengelola sistem).
 */
export function bukaSemuaToken<T extends JadwalTes & { token_sandi: string | null }>(baris: readonly T[]): (Omit<T, 'token_sandi'> & { token: string })[] {
  const nama = (b: readonly T[]): string => b.map((x) => LABEL_TES[x.tes]).join(', ');
  const kosong = baris.filter((b) => !b.token_sandi);
  if (kosong.length > 0) {
    throw new GalatPermintaan(409, `Token ${nama(kosong)} dibuat sebelum token disimpan, jadi tidak bisa dikirim ulang. Buat token baru untuk mengirimnya.`);
  }
  const hasil = baris.map(({ token_sandi, ...sisa }) => ({ ...sisa, token: bukaToken(token_sandi) }));
  const rusak = baris.filter((_, i) => hasil[i].token === null);
  if (rusak.length > 0) {
    console.error(`Token tersimpan tidak dapat dibuka (${rusak.length} token): periksa TOKEN_KUNCI.`);
    throw new GalatPermintaan(409, `Token ${nama(rusak)} tersimpan tetapi tidak dapat dibuka di server ini. Hubungi pengelola sistem, atau buat token baru.`);
  }
  return hasil as (Omit<T, 'token_sandi'> & { token: string })[];
}

/** Kuota untuk {kuota}: satu angka bila sama, rentang bila berbeda antartes (setelah Tambah kuota). */
export function teksKuota(kuota: readonly number[]): string {
  const min = Math.min(...kuota);
  const maks = Math.max(...kuota);
  return min === maks ? String(min) : `${min} sampai ${maks}`;
}

async function sesiMode(sesiId: number, mode: repo.SesiDetail['mode']): Promise<repo.SesiDetail> {
  const sesi = await repo.ambilSesi(sesiId);
  if (!sesi) throw new GalatPermintaan(404, 'Sesi tidak ditemukan');
  if (sesi.mode !== mode) {
    throw new GalatPermintaan(409, mode === 'INDIVIDU' ? 'Sesi serentak memakai token kelompok, bukan token per peserta' : 'Sesi individu tidak memakai token kelompok');
  }
  return sesi;
}

/** Undangan satu peserta: hanya token yang belum dipakai dan jadwalnya belum tutup. */
export async function undanganTersimpan(sesiId: number, email: string, konfig: KonfigurasiAplikasi): Promise<UndanganPeserta> {
  const sesi = await sesiMode(sesiId, 'INDIVIDU');
  const ujian = (await repo.ujianBisaDikirim(sesiId, email)).sort(urutBaku);
  if (ujian.length === 0) {
    throw new GalatPermintaan(409, 'Tidak ada token aktif untuk peserta ini: sudah dipakai, dibatalkan, atau lewat jadwal');
  }
  const nama = ujian[0].nama;
  const token = bukaSemuaToken(ujian).map(({ nama: _nama, ...t }) => t);
  return { ...isiUndangan(templateSesi(sesi), { email, nama, portalUrl: konfig.portalUrl, level: sesi.level, token }), nama, token };
}

/** Email untuk penerima (PIC): semua token kelompok yang masih berlaku. Penuh tetap ikut, karena kuotanya bisa ditambah. */
export async function emailKelompokTersimpan(
  sesiId: number,
  konfig: KonfigurasiAplikasi,
): Promise<Undangan & { token: (JadwalTes & { kelompok_id: number; token: string })[] }> {
  const sesi = await sesiMode(sesiId, 'KELOMPOK');
  if (!sesi.email_penerima) throw new GalatPermintaan(409, 'Sesi ini tidak punya email penerima token');
  const aktif = (await daftarKelompokSesi(sesiId)).filter((k) => k.status !== 'DICABUT' && k.status !== 'SELESAI').sort(urutBaku);
  if (aktif.length === 0) throw new GalatPermintaan(409, 'Tidak ada token kelompok yang masih berlaku: sudah dibatalkan atau lewat jadwal');
  const token = bukaSemuaToken(aktif).map(({ kelompok_id, tes, tanggal, waktu_buka, waktu_tutup, token: t }) => ({
    kelompok_id, tes, tanggal, waktu_buka, waktu_tutup, token: t,
  }));
  const email = isiEmailKelompok(templateSesi(sesi), {
    email: sesi.email_penerima,
    namaSesi: sesi.nama_sesi,
    kuota: teksKuota(aktif.map((k) => k.kuota)),
    portalUrl: konfig.portalUrl,
    level: sesi.level,
    token,
  });
  return { ...email, token };
}
