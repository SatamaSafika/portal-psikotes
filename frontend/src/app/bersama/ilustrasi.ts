import { Component, input } from '@angular/core';

/**
 * Ilustrasi vektor dekoratif (bentuk prototipe v50, warna palet v54 sejak B-19b):
 * - main: halaman Pilih tes, kanan hero;
 * - selesai: lencana centang di atas judul Selesai;
 * - berhenti: lencana jeda oranye di atas judul "Tes dihentikan" / "Tes ditutup" (bukan tanda berhasil);
 * - instruksi: gambar kecil di banner Instruksi pengerjaan;
 * - hclogin: panel kiri Masuk admin.
 * SVG buatan sendiri, bukan karakter atau logo pihak lain. Id gradien diberi awalan unik per varian.
 */
@Component({
  selector: 'app-ilustrasi',
  host: { 'aria-hidden': 'true', class: 'ilustrasi' },
  template: `
    @switch (varian()) {
      @case ('main') {
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 460" width="520" height="460" focusable="false">
          <defs>
            <linearGradient id="im-g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8FB0D3" /><stop offset="1" stop-color="#397DB6" /></linearGradient>
            <linearGradient id="im-g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DDE7F2" /><stop offset="1" stop-color="#A9C4DE" /></linearGradient>
            <linearGradient id="im-g3" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#003C71" /><stop offset="1" stop-color="#2C6CA6" /></linearGradient>
            <linearGradient id="im-gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
          </defs>
          <ellipse cx="270" cy="230" rx="230" ry="200" fill="#C9D8E8" opacity=".55" />
          <g transform="rotate(-14 260 230)"><rect x="150" y="80" width="230" height="290" rx="34" fill="url(#im-g2)" opacity=".75" /></g>
          <g transform="rotate(10 300 240)">
            <rect x="210" y="70" width="210" height="270" rx="34" fill="url(#im-g1)" opacity=".9" />
            <rect x="210" y="70" width="210" height="270" rx="34" fill="url(#im-gl)" opacity=".5" />
          </g>
          <g transform="rotate(-4 250 260)">
            <rect x="120" y="150" width="200" height="250" rx="34" fill="url(#im-g3)" />
            <rect x="120" y="150" width="200" height="250" rx="34" fill="url(#im-gl)" opacity=".28" />
            <rect x="150" y="190" width="70" height="10" rx="5" fill="#fff" opacity=".85" />
            <rect x="150" y="214" width="120" height="8" rx="4" fill="#fff" opacity=".45" />
            <rect x="150" y="234" width="100" height="8" rx="4" fill="#fff" opacity=".45" />
            <circle cx="170" cy="330" r="22" fill="#CB6015" />
            <path d="m160 330 7 7 14-15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
          </g>
          <circle cx="420" cy="90" r="14" fill="#CB6015" opacity=".9" />
          <circle cx="90" cy="110" r="8" fill="#8FB0D3" />
          <!-- Perbaikan dari prototipe: titik dipindah keluar dari pil (sebelumnya tertindih tepi bawah pil). -->
          <circle cx="474" cy="408" r="9" fill="#8FB0D3" opacity=".7" />
          <path d="M60 380q30-40 70-20" fill="none" stroke="#397DB6" stroke-width="2" stroke-dasharray="3 6" stroke-linecap="round" />
          <!-- Pil "Waktu terukur": lebar dihitung dari teks (padding kiri dan kanan sama 16), ikon dan teks sejajar tengah. -->
          <g transform="translate(340 318)">
            <rect width="170" height="54" rx="27" fill="#fff" opacity=".92" />
            <g transform="translate(16 14)" fill="none" stroke="#CB6015" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="13" cy="13" r="10.8" />
              <path d="M13 6.5v6.5l4.3 2.2" />
            </g>
            <text x="50" y="27" dominant-baseline="central" font-family="Inter,sans-serif" font-size="14" font-weight="600"
                  fill="#003C71" textLength="104" lengthAdjust="spacingAndGlyphs">Waktu terukur</text>
          </g>
        </svg>
      }
      @case ('selesai') {
        <svg xmlns="http://www.w3.org/2000/svg" width="190" height="170" viewBox="0 0 190 170" focusable="false">
          <defs>
            <linearGradient id="is-g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8FB0D3" /><stop offset="1" stop-color="#397DB6" /></linearGradient>
            <linearGradient id="is-g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DDE7F2" /><stop offset="1" stop-color="#A9C4DE" /></linearGradient>
          </defs>
          <ellipse cx="95" cy="88" rx="88" ry="76" fill="#C9D8E8" opacity=".6" />
          <g transform="rotate(-12 95 85)"><rect x="40" y="25" width="80" height="100" rx="22" fill="url(#is-g2)" /></g>
          <g transform="rotate(10 100 90)"><rect x="70" y="30" width="80" height="100" rx="22" fill="url(#is-g1)" /></g>
          <circle cx="95" cy="88" r="40" fill="#fff" />
          <circle cx="95" cy="88" r="32" fill="#3E8A63" />
          <path d="m80 88 11 11 20-23" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="155" cy="38" r="7" fill="#CB6015" />
          <circle cx="30" cy="120" r="5" fill="#8FB0D3" />
        </svg>
      }
      @case ('berhenti') {
        <!-- Tes dihentikan / ditutup: komposisi sama dengan 'selesai', lencana oranye bertanda jeda (bukan centang). -->
        <svg xmlns="http://www.w3.org/2000/svg" width="190" height="170" viewBox="0 0 190 170" focusable="false">
          <defs>
            <linearGradient id="ib-g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8FB0D3" /><stop offset="1" stop-color="#397DB6" /></linearGradient>
            <linearGradient id="ib-g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DDE7F2" /><stop offset="1" stop-color="#A9C4DE" /></linearGradient>
          </defs>
          <ellipse cx="95" cy="88" rx="88" ry="76" fill="#C9D8E8" opacity=".6" />
          <g transform="rotate(-12 95 85)"><rect x="40" y="25" width="80" height="100" rx="22" fill="url(#ib-g2)" /></g>
          <g transform="rotate(10 100 90)"><rect x="70" y="30" width="80" height="100" rx="22" fill="url(#ib-g1)" /></g>
          <circle cx="95" cy="88" r="40" fill="#fff" />
          <circle cx="95" cy="88" r="32" fill="#CB6015" />
          <rect x="82" y="73" width="9" height="30" rx="3" fill="#fff" />
          <rect x="99" y="73" width="9" height="30" rx="3" fill="#fff" />
          <circle cx="155" cy="38" r="7" fill="#8FB0D3" />
          <circle cx="30" cy="120" r="5" fill="#8FB0D3" />
        </svg>
      }
      @case ('instruksi') {
        <!-- Banner instruksi (prototipe v54 layar 04): dua lembar, lembar depan putih bergaris dengan centang oranye. -->
        <svg xmlns="http://www.w3.org/2000/svg" width="110" height="96" viewBox="0 0 110 96" focusable="false">
          <g transform="rotate(10 64 46)"><rect x="40" y="10" width="54" height="68" rx="12" fill="#fff" opacity=".28" /></g>
          <rect x="26" y="16" width="54" height="70" rx="12" fill="#fff" />
          <rect x="37" y="30" width="26" height="5" rx="2.5" fill="#003C71" />
          <rect x="37" y="42" width="32" height="4" rx="2" fill="#A9C4DE" />
          <rect x="37" y="51" width="26" height="4" rx="2" fill="#A9C4DE" />
          <circle cx="44" cy="70" r="7" fill="#CB6015" />
          <path d="m40.5 70 2.6 2.6 4.6-5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="98" cy="12" r="5" fill="#E07A35" />
          <circle cx="10" cy="64" r="4" fill="#fff" opacity=".6" />
        </svg>
      }      @case ('hclogin') {
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 300" width="420" height="300" focusable="false">
          <g transform="rotate(-12 150 150)"><rect x="60" y="40" width="170" height="210" rx="30" fill="#fff" opacity=".16" /></g>
          <g transform="rotate(8 230 150)"><rect x="150" y="30" width="170" height="210" rx="30" fill="#fff" opacity=".24" /></g>
          <rect x="100" y="90" width="170" height="200" rx="30" fill="#fff" opacity=".92" />
          <rect x="128" y="124" width="70" height="10" rx="5" fill="#003C71" />
          <rect x="128" y="148" width="112" height="8" rx="4" fill="#A9C4DE" />
          <rect x="128" y="168" width="96" height="8" rx="4" fill="#A9C4DE" />
          <rect x="128" y="206" width="30" height="50" rx="8" fill="#397DB6" />
          <rect x="166" y="190" width="30" height="66" rx="8" fill="#8FB0D3" />
          <rect x="204" y="222" width="30" height="34" rx="8" fill="#CB6015" />
          <circle cx="330" cy="70" r="12" fill="#CB6015" />
          <circle cx="50" cy="230" r="7" fill="#A9C4DE" />
        </svg>
      }
    }
  `,
})
export class Ilustrasi {
  readonly varian = input.required<'main' | 'selesai' | 'berhenti' | 'instruksi' | 'hclogin'>();
}
