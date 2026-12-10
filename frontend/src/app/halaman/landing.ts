import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { tujuanPintasan } from '../core/pintasan';

/**
 * Angka hiasan kolom samar di tepi layar. Acak dummy buatan sendiri, BUKAN dari bank Tes Koran
 * (angka bank rahasia dan menentukan kunci, CLAUDE.md aturan keras 1).
 */
const KOLOM_ANGKA: readonly string[] = [
  '386142975318264971523849',
  '729415863172948356214739',
  '541936278415729368142957',
  '963258147392651847263915',
];

/**
 * Layar awal portal: branding POP (Psychotest Online Platform), hanya tampilan dan animasi
 * (gaya di styles/_landing.scss). Navigasi tetap lewat pintasan huruf awal level (core/pintasan.ts).
 */
@Component({
  selector: 'app-landing',
  host: { '(document:keydown)': 'tekan($event)' },
  template: `
    <main class="pop">
      <div class="pop-titik" aria-hidden="true"></div>
      <div class="pop-cahaya" aria-hidden="true"></div>
      @for (kolom of kolomAngka; track $index) {
        <div class="pop-angka" [class]="'k' + $index" aria-hidden="true">
          @for (d of kolom; track $index) {
            <span>{{ d }}</span>
          }
        </div>
      }
      <svg class="pop-cincin" aria-hidden="true" focusable="false" viewBox="0 0 520 520">
        <g class="pop-orbit" fill="none" stroke="#A9C9EA">
          <circle cx="260" cy="260" r="250" stroke-opacity=".2" />
          <circle cx="260" cy="260" r="190" stroke-opacity=".26" stroke-dasharray="2 9" stroke-linecap="round" stroke-width="2" />
          <circle cx="260" cy="10" r="9" fill="#CB6015" stroke="none" />
          <circle cx="450" cy="260" r="6" fill="#A9C9EA" stroke="none" />
        </g>
        <g class="pop-orbit balik" fill="none" stroke="#A9C9EA">
          <circle cx="260" cy="260" r="130" stroke-opacity=".3" />
          <circle cx="260" cy="260" r="70" stroke-opacity=".35" stroke-dasharray="2 7" stroke-linecap="round" stroke-width="2" />
          <circle cx="130" cy="260" r="7" fill="#A9C9EA" stroke="none" />
          <circle cx="260" cy="190" r="5" fill="#CB6015" stroke="none" />
        </g>
      </svg>

      <div class="pop-panggung">
        <h1 class="pop-judul" aria-label="POP – Psychotest Online Platform">
          <span class="pop-p kiri" aria-hidden="true">P</span>
          <span class="pop-o" aria-hidden="true">
            <svg class="pop-o-cincin" viewBox="0 0 200 200" focusable="false">
              <circle cx="100" cy="100" r="84" fill="none" stroke="#CB6015" stroke-width="32" />
              @for (g of garis; track $index) {
                <line class="pop-garis" [attr.x1]="g[0]" [attr.y1]="g[1]" [attr.x2]="g[2]" [attr.y2]="g[3]" pathLength="1" />
              }
              @for (s of simpul; track $index) {
                <circle class="pop-simpul" [class]="'d' + $index" [attr.cx]="s[0]" [attr.cy]="s[1]" r="8.5" fill="#fff" />
              }
              <g class="pop-denyut">
                <circle class="pop-simpul d5" cx="97.7" cy="98.8" r="12.5" fill="#A9C9EA" />
              </g>
            </svg>
            @for (i of partikel; track i) {
              <i class="pop-partikel" [class]="'s' + i"></i>
            }
          </span>
          <span class="pop-p kanan" aria-hidden="true">P</span>
        </h1>

        <div class="pop-ikon" aria-hidden="true">
          <div class="pop-wadah w0">
            <div class="pop-chip c0">
              <svg viewBox="2 2 20 20" focusable="false">
                <path d="M9 21v-3H6.6A1.6 1.6 0 0 1 5 16.4V14l-1.7-.7L5 9.8A7.2 7.2 0 0 1 12.2 3 7 7 0 0 1 19 10c0 2.3-1 4.2-2.6 5.4V21z" fill="#003C71" />
                <g stroke="#fff" stroke-width="1.1" fill="#fff">
                  <path d="M9.5 8.5l3.4-1 2 2.8-2.6 2.4-2.8-1.2z" fill="none" />
                  <circle cx="9.5" cy="8.5" r="1.1" />
                  <circle cx="12.9" cy="7.5" r="1.1" />
                  <circle cx="14.9" cy="10.3" r="1.1" />
                  <circle cx="12.3" cy="12.7" r="1.1" />
                  <circle cx="9.5" cy="11.5" r="1.1" />
                </g>
              </svg>
            </div>
          </div>
          <div class="pop-wadah w1">
            <div class="pop-chip c1">
              <svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="#003C71" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 18h6M10 21h4" />
                <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z" />
              </svg>
            </div>
          </div>
          <div class="pop-wadah w2">
            <div class="pop-chip c2">
              <svg viewBox="3 3 18 18" focusable="false" fill="#003C71">
                <path d="M5 7h3.2a2.3 2.3 0 1 1 4.6 0H16v3.2a2.3 2.3 0 1 1 0 4.6V18h-3.2a2.3 2.3 0 1 0-4.6 0H5v-3.4a2.2 2.2 0 1 0 0-4.4z" />
              </svg>
            </div>
          </div>
          <div class="pop-wadah w3">
            <div class="pop-chip c3">
              <svg viewBox="0 0 24 24" focusable="false">
                <g fill="#fff" font-weight="900" font-size="8.5" text-anchor="middle">
                  <text x="7" y="9">7</text>
                  <text x="7" y="20">3</text>
                  <text x="17" y="9">5</text>
                  <text x="17" y="20">8</text>
                </g>
                <path d="M12 3v18" stroke="#fff" stroke-width="1.4" opacity=".5" />
              </svg>
            </div>
          </div>
        </div>

        <div class="pop-tagline" aria-hidden="true">
          <span class="pop-tag"><span class="pop-tag-teks">Psychotest Online Platform</span><i class="pop-kursor"></i></span>
        </div>
      </div>
    </main>
  `,
})
export class Landing {
  private readonly router = inject(Router);

  protected readonly kolomAngka = KOLOM_ANGKA;
  /** Simpul jaringan di dalam cincin O: lima di tepi, satu pusat (d5) digambar terpisah. */
  protected readonly simpul: readonly (readonly [number, number])[] = [
    [77.0, 82.8],
    [118.4, 64.3],
    [141.4, 105.8],
    [100.0, 135.7],
    [58.6, 121.8],
  ];
  /** Garis: keliling segi lima lalu jari-jari ke pusat (97.7, 98.8). */
  protected readonly garis: readonly (readonly [number, number, number, number])[] = [
    ...this.simpul.map(([x, y], i) => {
      const [x2, y2] = this.simpul[(i + 1) % this.simpul.length];
      return [x, y, x2, y2] as const;
    }),
    ...this.simpul.map(([x, y]) => [97.7, 98.8, x, y] as const),
  ];
  protected readonly partikel = [0, 1, 2, 3, 4];

  protected tekan(e: KeyboardEvent): void {
    const tujuan = tujuanPintasan(e);
    if (tujuan) void this.router.navigateByUrl(tujuan);
  }
}
