import type { Level } from '../modules/level/level.js';
import { muatSkoring, type TesBerdurasi } from './skoring.js';

/**
 * Durasi uji coba: DURASI_UJI_DETIK di .env memperpendek durasi semua tes, supaya waktu habis
 * bisa diuji tanpa menunggu 10 menit. Diabaikan bila NODE_ENV=production.
 */
export function durasiUji(): number | null {
  const nilai = process.env.DURASI_UJI_DETIK;
  if (!nilai || process.env.NODE_ENV === 'production') return null;
  const n = Number(nilai);
  if (!Number.isInteger(n) || n <= 0) throw new Error('DURASI_UJI_DETIK harus bilangan bulat positif');
  return n;
}

/**
 * Durasi tes dalam detik: dari skoring.json, atau durasi uji coba di luar produksi.
 * SJT berbeda per level (B-09, D-32), jadi level wajib untuk SJT. Level tanpa durasi SJT adalah salah pasang
 * di server (skoring.json sudah divalidasi), jadi melempar galat alih-alih memakai angka tebakan.
 */
export function durasiDetik(jenis: TesBerdurasi | 'SJT', level: Level | null = null): number {
  const uji = durasiUji();
  if (uji !== null) return uji;
  const d = muatSkoring().durasi_detik;
  if (jenis !== 'SJT') return d[jenis];
  const n = level ? d.SJT[level] : undefined;
  if (n === undefined) throw new Error(`Durasi SJT untuk level ${level ?? '(kosong)'} tidak ada di skoring.json`);
  return n;
}
