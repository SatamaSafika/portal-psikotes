import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TandaProduk } from '../bersama/tanda-produk';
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
            <button type="button" class="tombol-keluar" (click)="keluar()" [attr.aria-label]="'Keluar (' + nama() + ')'">Keluar</button>
          </span>
        </div>
      </header>
      <main class="isi-halaman">
        <div class="wadah wadah-lebar"><router-outlet /></div>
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

  protected async keluar(): Promise<void> {
    try {
      await this.api.keluar();
    } finally {
      this.sesi.bersihkan();
      await this.router.navigateByUrl('/admin/masuk');
    }
  }
}
