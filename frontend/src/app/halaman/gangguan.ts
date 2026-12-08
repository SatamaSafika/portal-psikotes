import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Ikon } from '../core/ikon';
import { landingTerakhir } from '../core/level-peserta';

/** Hanya halaman pengerjaan yang boleh dituju tombol "Coba lagi" (bukan alamat bebas dari URL). */
const POLA_KEMBALI = /^\/tes(\/[a-z-]+)?$/;
/** Halaman dashboard HC (B-15): Overview, Token dan jadwal, Hasil dan laporan. */
const POLA_KEMBALI_ADMIN = /^\/admin(\/(token|hasil))?$/;

/**
 * Gangguan koneksi atau server saat membuka halaman tes (B-18). Sesi peserta tidak hilang: "Coba lagi"
 * membuka halaman yang sama. Gaya sama dengan halaman Belum tersedia (styles/_landing.scss).
 * Juga dipakai dashboard HC (B-15) bila server tidak bisa dihubungi saat membuka dashboard: teks tanpa "sesi tes",
 * tanpa tautan ke landing peserta.
 */
@Component({
  selector: 'app-gangguan',
  imports: [RouterLink, Ikon],
  template: `
    <main class="layar-gelap belum-tersedia">
      <div class="layar-titik" aria-hidden="true"></div>
      <div class="belum-isi">
        <div class="belum-lencana"><app-ikon nama="triangle-alert" [ukuran]="40" /></div>
        <h1>{{ judul() }}</h1>
        <p>{{ pesan() }}</p>
        <a class="belum-kembali" [routerLink]="tujuan()">Coba lagi</a>
        @if (!admin()) {
          <p><a class="belum-kembali" [routerLink]="landing">Kembali ke halaman utama</a></p>
        }
      </div>
    </main>
  `,
})
export class Gangguan {
  /** Dari ?kembali=/tes/... */
  readonly kembali = input<string | undefined>();
  /** Dari ?status=: 0 = koneksi putus, 429 = terlalu banyak permintaan, lainnya = gangguan server. */
  readonly status = input<string | undefined>();

  protected readonly landing = landingTerakhir();
  /** Dibuka dari dashboard HC (alamat kembali yang sah di bawah /admin). */
  protected readonly admin = computed(() => POLA_KEMBALI_ADMIN.test(this.kembali() ?? ''));
  protected readonly tujuan = computed(() => {
    const k = this.kembali();
    return k && (POLA_KEMBALI.test(k) || POLA_KEMBALI_ADMIN.test(k)) ? k : '/tes';
  });
  protected readonly judul = computed(() => (this.status() === '0' ? 'Koneksi terputus' : 'Layanan sedang terganggu'));
  protected readonly pesan = computed(() => {
    if (this.admin()) {
      switch (this.status()) {
        case '0':
          return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda, lalu coba lagi.';
        case '429':
          return 'Terlalu banyak permintaan. Tunggu sebentar, lalu coba lagi.';
        default:
          return 'Server sedang mengalami gangguan. Tunggu sebentar, lalu coba lagi. Bila berlanjut, hubungi tim IT.';
      }
    }
    switch (this.status()) {
      case '0':
        return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda, lalu coba lagi. Sesi tes Anda tidak hilang.';
      case '429':
        return 'Terlalu banyak permintaan. Tunggu sebentar, lalu coba lagi. Sesi tes Anda tidak hilang.';
      default:
        return 'Server sedang mengalami gangguan. Tunggu sebentar, lalu coba lagi. Sesi tes Anda tidak hilang. Bila berlanjut, hubungi pengawas.';
    }
  });
}
