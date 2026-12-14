import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Ilustrasi } from '../bersama/ilustrasi';
import { landingTerakhir } from '../core/level-peserta';
import { TEKS_WAKTU_ANJURAN } from '../core/model';
import { KakiPortal } from '../tata-letak/kaki-portal';
import { KepalaPortal } from '../tata-letak/kepala-portal';

/**
 * Selesai (prototipe v50): lencana centang, judul, pesan terima kasih. Tidak ada skor yang ditampilkan ke peserta.
 * Tes dihentikan / ditutup memakai lencana jeda oranye, bukan centang.
 */
@Component({
  selector: 'app-selesai',
  imports: [RouterLink, KepalaPortal, KakiPortal, Ilustrasi],
  template: `
    <div class="halaman">
      <app-kepala-portal [langkah]="6" />
      <main class="isi-halaman">
        <div class="wadah wadah-sempit tengah selesai">
          <app-ilustrasi [varian]="berhenti() ? 'berhenti' : 'selesai'" />
          <h1 class="judul">{{ judul() }}</h1>
          @if (alasan() === 'dihentikan') {
            <!-- B-07 lanjutan: batas pengaman 30 menit (teks D-28 no. 3e). -->
            <p class="kotak-peringatan">{{ teksDihentikan }}</p>
          } @else if (alasan() === 'ditutup') {
            <p class="kotak-peringatan">{{ teksDitutup }}</p>
          } @else if (adaTertunda()) {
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
  /** Tes dihentikan atau ditutup server: tidak memakai lencana centang supaya tidak terbaca "berhasil". */
  protected readonly berhenti = computed(() => this.alasan() === 'dihentikan' || this.alasan() === 'ditutup');
  protected readonly judul = computed(() => {
    const a = this.alasan();
    if (a === 'waktu') return 'Waktu habis';
    if (a === 'dihentikan') return 'Tes dihentikan';
    if (a === 'ditutup') return 'Tes ditutup';
    return 'Tes selesai';
  });
  protected readonly teksDihentikan = TEKS_WAKTU_ANJURAN.dihentikan;
  /** Tes berbatas anjuran ditutup server karena sebab lain (mis. dibatalkan HC). Bukan "waktu habis". */
  protected readonly teksDitutup = 'Tes ini sudah ditutup. Jawaban yang sudah tersimpan tidak hilang. Bila perlu, sampaikan ke pengawas.';
  /** Landing level peserta (dicatat saat kirim), Operator bila tidak ada. */
  protected readonly kembali = landingTerakhir();
}
