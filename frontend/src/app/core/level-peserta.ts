import { POLA_SLUG_LEVEL } from './model';

const KUNCI = 'psikotes_level';
/** Landing bila belum pernah membuka landing level di tab ini (tautan undangan lama dan peserta Operator). */
export const LEVEL_BAWAAN = 'operator';

/**
 * Landing level terakhir di tab ini (B-04), untuk tombol Kembali dan halaman Selesai saat info ujian sudah tidak ada.
 * Hanya slug level, tanpa identitas. sessionStorage: hilang saat tab ditutup.
 */
export function ingatLevel(level: string): void {
  if (!POLA_SLUG_LEVEL.test(level)) return;
  try {
    sessionStorage.setItem(KUNCI, level);
  } catch {
    // Penyimpanan diblokir: kembali ke landing bawaan.
  }
}

export function levelTerakhir(): string {
  try {
    const level = sessionStorage.getItem(KUNCI);
    return level && POLA_SLUG_LEVEL.test(level) ? level : LEVEL_BAWAAN;
  } catch {
    return LEVEL_BAWAAN;
  }
}

/** URL landing level terakhir, contoh "/operator". */
export const landingTerakhir = (): string => `/${levelTerakhir()}`;
