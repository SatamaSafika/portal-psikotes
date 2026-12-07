import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Ilustrasi } from '../bersama/ilustrasi';
import { landingTerakhir } from '../core/level-peserta';
import { KakiPortal } from '../tata-letak/kaki-portal';
import { KepalaPortal } from '../tata-letak/kepala-portal';

/** Selesai (prototipe v50): lencana centang, judul, pesan terima kasih. Tidak ada skor yang ditampilkan ke peserta. */
@Component({
  selector: 'app-selesai',
  imports: [RouterLink, KepalaPortal, KakiPortal, Ilustrasi],
  template: `
    <div class="halaman">
      <app-kepala-portal />
      <main class="isi-halaman">
        <div class="wadah wadah-sempit tengah selesai">
          <app-ilustrasi varian="selesai" />
          <h1 class="judul">{{ alasan() === 'waktu' ? 'Waktu habis' : 'Tes selesai' }}</h1>
          @if (adaTertunda()) {
            <!-- B-18: tidak menulis "telah tersimpan" bila ada jawaban yang tidak tersimpan. -->
            <p class="kotak-peringatan">
              @if (alasan() === 'waktu') {
                Waktu habis. Sebagian jawaban terakhir tidak sempat tersimpan karena koneksi terputus. Jawaban yang
                sudah tersimpan tetap dinilai. Bila perlu, sampaikan ke pengawas.
              } @else {
                Sebagian jawaban terakhir tidak dapat disimpan. Jawaban yang sudah tersimpan tetap dinilai. Bila
                perlu, sampaikan ke pengawas.
              }
            </p>
            <p class="teks-redup teks-selesai">Terima kasih telah mengikuti tes. Tim HC akan menindaklanjuti hasilnya.</p>
          } @else {
            @if (alasan() === 'waktu') {
              <p class="kotak-peringatan">Waktu pengerjaan habis. Jawaban Anda telah dikirim otomatis.</p>
            }
            <p class="teks-redup teks-selesai">Jawaban Anda telah tersimpan. Terima kasih telah mengikuti tes. Tim HC akan menindaklanjuti hasilnya.</p>
          }
          <a class="tombol tombol-garis" [routerLink]="kembali">Kembali ke halaman utama</a>
        </div>
      </main>
      <app-kaki-portal />
    </div>
  `,
})
export class Selesai {
  /** Dari ?alasan=waktu */
  readonly alasan = input<string | undefined>();
  /** Dari ?tertunda=1: ada jawaban yang tidak tersimpan saat menutup pengerjaan (B-18). */
  readonly tertunda = input<string | undefined>();
  protected readonly adaTertunda = computed(() => this.tertunda() === '1');
  /** Landing level peserta (dicatat saat kirim), Operator bila tidak ada. */
  protected readonly kembali = landingTerakhir();
}
