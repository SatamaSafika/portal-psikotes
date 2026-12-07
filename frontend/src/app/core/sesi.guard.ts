import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { statusGalat } from './api.service';
import { landingTerakhir } from './level-peserta';
import { PengerjaanService } from './pengerjaan.service';

/** Status yang berarti sesi peserta memang tidak berlaku (bukan gangguan server). */
const SESI_TIDAK_BERLAKU = new Set([401, 403, 404]);

/**
 * Halaman /tes/** hanya untuk peserta dengan sesi yang berlaku (B-18):
 * - sesi tidak berlaku (401/403/404): kembali ke landing level terakhir;
 * - koneksi putus, server gangguan (5xx/503), atau terlalu banyak permintaan (429): halaman gangguan dengan
 *   tombol "Coba lagi" ke halaman yang sama, supaya peserta tidak mengira sesinya hilang.
 */
export const sesiPesertaGuard: CanActivateFn = async (_route, state) => {
  const pengerjaan = inject(PengerjaanService);
  const router = inject(Router);
  try {
    await pengerjaan.muatInfo();
    return true;
  } catch (galat) {
    if (SESI_TIDAK_BERLAKU.has(statusGalat(galat))) return router.parseUrl(landingTerakhir());
    return router.createUrlTree(['/gangguan'], { queryParams: { kembali: state.url, status: statusGalat(galat) } });
  }
};
