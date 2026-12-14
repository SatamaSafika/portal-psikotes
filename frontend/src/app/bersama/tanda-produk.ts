import { Component, input } from '@angular/core';

/**
 * Tanda produk generik "Portal Psikotes": empat kotak membulat (navy, biru muda, biru muda, oranye).
 * Warna sama dengan prototipe v54 (navy #003C71, biru muda #8FB0D3, oranye #CB6015). Bukan logo perusahaan (CLAUDE.md aturan keras 10). Varian putih untuk latar navy (panel Masuk admin, bar HC).
 */
@Component({
  selector: 'app-tanda-produk',
  host: { 'aria-hidden': 'true', style: 'display:inline-flex;line-height:0' },
  template: `
    <svg xmlns="http://www.w3.org/2000/svg" [attr.width]="ukuran()" [attr.height]="ukuran()" viewBox="0 0 30 30" focusable="false">
      <rect x="2" y="2" width="12" height="12" rx="4" [attr.fill]="putih() ? '#FFFFFF' : '#003C71'" />
      <rect x="16" y="2" width="12" height="12" rx="4" fill="#8FB0D3" />
      <rect x="2" y="16" width="12" height="12" rx="4" fill="#8FB0D3" />
      <rect x="16" y="16" width="12" height="12" rx="6" fill="#CB6015" />
    </svg>
  `,
})
export class TandaProduk {
  readonly ukuran = input(28);
  readonly putih = input(false);
}
