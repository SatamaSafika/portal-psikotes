import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TandaProduk } from '../bersama/tanda-produk';
import { pesanGalat, statusGalat } from '../core/api.service';
import { KakiPortal } from '../tata-letak/kaki-portal';
import { ApiAdmin } from './admin-api.service';
import { AdminSesi } from './admin-sesi.service';

/**
 * Inisial avatar dari username: huruf pertama tiap bagian (dipisah titik, garis bawah, tanda hubung, atau spasi),
 * maksimal dua, huruf besar. "admin.uji" -> "AU", "hc" -> "H". Kosong -> "HC".
 */
export function inisialAdmin(username: string | null | undefined): string {
  const bagian = (username ?? '').split(/[._\-\s]+/).filter((b) => b.length > 0);
  const huruf = bagian.slice(0, 2).map((b) => b[0]).join('').toUpperCase();
  return huruf || 'HC';
}

/**
 * Kerangka dashboard HC (prototipe v54, B-19b H-1): satu bar bergradien navy berisi tanda produk, menu pil di tengah,
 * avatar + username + Keluar di kanan; tetap gelap dan terpisah dari isi (permintaan pemilik proyek 11 November 2026).
 * Tanpa nama dan logo perusahaan.
 */
@Component({
  selector: 'app-admin-tata-letak',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, KakiPortal, TandaProduk],
  template: `
    <div class="halaman">
      <header class="bar-hc">
        <div class="wadah wadah-lebar bar-hc-isi">
          <span class="merek-hc"><app-tanda-produk [putih]="true" [ukuran]="26" />Portal Psikotes<small>HC</small></span>
          <nav class="menu-hc" aria-label="Menu dashboard">
            <a routerLink="/admin" routerLinkActive="aktif" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">Overview</a>
            <a routerLink="/admin/token" routerLinkActive="aktif" ariaCurrentWhenActive="page">Token dan jadwal</a>
            <a routerLink="/admin/hasil" routerLinkActive="aktif" ariaCurrentWhenActive="page">Hasil dan laporan</a>
          </nav>
          <span class="akun-admin">
            <span class="avatar-admin" aria-hidden="true">{{ inisial() }}</span>
            <span class="nama-admin">{{ nama() }}</span>
            <button type="button" class="tombol-keluar" [disabled]="keluarBerjalan()" (click)="keluar()" [attr.aria-label]="'Keluar (' + nama() + ')'">Keluar</button>
          </span>
        </div>
      </header>
      <main class="isi-halaman">
        <div class="wadah wadah-lebar">
          @if (galatKeluar()) {
            <div class="kotak-galat tanpa-cetak" role="alert">{{ galatKeluar() }}</div>
          }
          <router-outlet />
        </div>
      </main>
      <app-kaki-portal keterangan="Dashboard HC" />
    </div>
  `,
})
export class AdminTataLetak {
  private readonly api = inject(ApiAdmin);
  private readonly router = inject(Router);
  protected readonly sesi = inject(AdminSesi);
  protected readonly nama = computed(() => this.sesi.username() ?? 'Admin HC');
  protected readonly inisial = computed(() => inisialAdmin(this.sesi.username()));

  protected readonly keluarBerjalan = signal(false);
  protected readonly galatKeluar = signal('');

  /** Pindah ke halaman masuk hanya bila sesi di server benar-benar berakhir; bila gagal, admin diberi tahu dan bisa mencoba lagi. */
  protected async keluar(): Promise<void> {
    if (this.keluarBerjalan()) return;
    this.keluarBerjalan.set(true);
    this.galatKeluar.set('');
    try {
      await this.api.keluar();
    } catch (galat) {
      // 401: sesi di server memang sudah berakhir, jadi keluar dianggap selesai.
      if (statusGalat(galat) !== 401) {
        this.galatKeluar.set(`Anda belum keluar, sesi masih aktif di browser ini. Klik Keluar lagi sebelum meninggalkan komputer. ${pesanGalat(galat)}`);
        return;
      }
    } finally {
      this.keluarBerjalan.set(false);
    }
    this.sesi.bersihkan();
    await this.router.navigateByUrl('/admin/masuk');
  }
}
