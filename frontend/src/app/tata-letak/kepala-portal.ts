import { Component, input } from '@angular/core';
import { TandaProduk } from '../bersama/tanda-produk';

const LANGKAH = ['Pilih tes', 'Verifikasi', 'Instruksi', 'Latihan', 'Tes', 'Selesai'];

/**
 * Header portal: nama netral "Portal Psikotes" (tanpa nama atau logo perusahaan) dan stepper alur peserta
 * (prototipe v54, B-19b F-4): wadah pil, bulatan angka, langkah lewat bertanda centang, langkah aktif pil navy.
 * Layar sempit: hanya langkah aktif yang berlabel (lihat _dasar.scss).
 */
@Component({
  selector: 'app-kepala-portal',
  imports: [TandaProduk],
  template: `
    <header class="kepala">
      <div class="wadah wadah-lebar kepala-isi">
        <span class="merek"><app-tanda-produk />Portal Psikotes</span>
        @if (langkah(); as aktif) {
          <ol class="stepper" [attr.aria-label]="'Tahapan tes, langkah ' + aktif + ' dari ' + daftar.length">
            @for (nama of daftar; track nama; let i = $index) {
              <li [class.selesai]="i + 1 < aktif" [class.aktif]="i + 1 === aktif" [attr.aria-current]="i + 1 === aktif ? 'step' : null">
                <span class="titik" aria-hidden="true">{{ i + 1 < aktif ? '✓' : i + 1 }}</span>
                <span class="label">{{ nama }}@if (i + 1 < aktif) {<span class="sr-only"> (selesai)</span>}</span>
              </li>
            }
          </ol>
        } @else if (keterangan()) {
          <span class="teks-redup teks-kecil">{{ keterangan() }}</span>
        }
      </div>
    </header>
  `,
})
export class KepalaPortal {
  /** 1 sampai 6; kosong = tanpa stepper. */
  readonly langkah = input<number | null>(null);
  /** Teks kecil di kanan bila tanpa stepper (mis. nama tes). */
  readonly keterangan = input<string | null>(null);
  protected readonly daftar = LANGKAH;
}
