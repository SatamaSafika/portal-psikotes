import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { statusGalat } from '../core/api.service';
import { ApiAdmin } from './admin-api.service';
import { AdminSesi } from './admin-sesi.service';

/** Status yang berarti admin memang belum atau tidak lagi login (bukan gangguan server). */
const BELUM_LOGIN = new Set([401, 403]);

/**
 * Dashboard hanya untuk admin HC yang sudah login (B-15, pelajaran kritik pak Kundang: jangan memukul rata galat):
 * - belum login atau sesi habis (401/403): ke halaman Masuk;
 * - koneksi putus, server gangguan (5xx), atau terlalu banyak permintaan (429): halaman gangguan dengan "Coba lagi"
 *   ke halaman dashboard yang sama, supaya admin tidak mengira harus login ulang.
 */
export const adminGuard: CanActivateFn = async (_route, state) => {
  // inject() hanya boleh sebelum await.
  const api = inject(ApiAdmin);
  const sesi = inject(AdminSesi);
  const router = inject(Router);
  try {
    sesi.username.set((await api.saya()).username);
    return true;
  } catch (galat) {
    const status = statusGalat(galat);
    if (BELUM_LOGIN.has(status)) return router.parseUrl('/admin/masuk');
    return router.createUrlTree(['/gangguan'], { queryParams: { kembali: state.url.split(/[?#]/)[0], status } });
  }
};
