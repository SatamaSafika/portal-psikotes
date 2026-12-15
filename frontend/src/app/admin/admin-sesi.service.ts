import { Injectable, signal } from '@angular/core';

/**
 * Keadaan admin selama aplikasi terbuka. Token peserta tidak disimpan di sini maupun di browser storage: email undangan selalu
 * disusun ulang oleh server dari token yang tersimpan terenkripsi, jadi tidak ada salinan basi setelah token dibatalkan.
 */
@Injectable({ providedIn: 'root' })
export class AdminSesi {
  readonly username = signal<string | null>(null);

  /** Dipanggil saat keluar. */
  bersihkan(): void {
    this.username.set(null);
  }
}
