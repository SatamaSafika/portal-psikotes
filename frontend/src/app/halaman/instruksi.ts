import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Ilustrasi } from '../bersama/ilustrasi';
import { pesanGalat } from '../core/api.service';
import { LEVEL_BAWAAN } from '../core/level-peserta';
import { CATATAN_ALAS_TIU6, TEKS_WAKTU_ANJURAN, labelTesPeserta } from '../core/model';
import { PengerjaanService } from '../core/pengerjaan.service';
import { formatDurasi } from '../core/waktu';
import { KakiPortal } from '../tata-letak/kaki-portal';
import { KepalaPortal } from '../tata-letak/kepala-portal';

/** Instruksi: durasi dan jumlah soal dari server, teks instruksi dari bank soal (tidak ditulis di front-end). */
@Component({
  selector: 'app-instruksi',
  imports: [RouterLink, KepalaPortal, KakiPortal, Ilustrasi],
  template: `
    <div class="halaman">
      <app-kepala-portal [langkah]="3" />
      <main class="isi-halaman">
        <div class="wadah wadah-sedang">
          <!-- Banner prototipe v54 (B-19b O-5): pil "Tes n", judul putih, ilustrasi kecil dekoratif. -->
          <section class="banner-instruksi">
            <div>
              <span class="label-tes">{{ labelTes() }}</span>
              <h1 class="judul">Instruksi pengerjaan</h1>
            </div>
            <app-ilustrasi varian="instruksi" class="ilustrasi-banner" />
          </section>
          <div class="kartu">
            @if (info(); as i) {
              <div class="statistik statistik-instruksi">
                <div><span class="teks-kecil">Durasi</span>&ngsp;<span class="nilai">{{ durasi() }}</span></div>
                @if (i.bentuk === 'lajur-angka') {
                  <div><span class="teks-kecil">Jumlah halaman</span>&ngsp;<span class="nilai">{{ i.jumlah_halaman }} halaman</span></div>
                } @else if (i.bentuk === 'dua-pernyataan') {
                  <div><span class="teks-kecil">Jumlah nomor</span>&ngsp;<span class="nilai">{{ i.jumlah_nomor }} nomor</span></div>
                } @else {
                  <div><span class="teks-kecil">Jumlah soal</span>&ngsp;<span class="nilai">{{ jumlahSoal() }}</span></div>
                }
              </div>
            }
            @if (instruksi()) {
              <!-- Satu baris: .instruksi memakai pre-wrap, spasi template akan ikut tampil. -->
              <p class="instruksi">{{ instruksi() }}@if (info()?.bentuk === 'benar-salah-gambar') {<strong> {{ catatanAlasTiu6 }}</strong>}</p>
            }
            @if (galat()) {
              <div class="kotak-galat" role="alert">{{ galat() }}</div>
            }
            @if (info()?.bentuk === 'lajur-angka') {
              <p>
                Anda akan diberi daftar penjumlahan dua angka. Kerjakan secepat, seteliti mungkin, dan jawablah
                sebanyak-banyaknya dengan tepat dalam waktu yang tersedia.
              </p>
              <ol class="langkah">
                <li>Jumlahkan dua angka yang mengapit kotak, lalu tulis angka terakhir dari hasilnya di kotak kosong yang tersedia.</li>
                <li>Kerjakan berurutan dari atas ke bawah. Kotak tidak dapat dilewati dan Anda tidak dapat kembali ke halaman sebelumnya.</li>
                <li><strong>Satu angka yang Anda ketik langsung terkunci dan tidak dapat diubah.</strong> Kursor pindah otomatis ke kotak berikutnya, tanpa menekan Enter. Ketik angka terakhirnya saja: untuk hasil 12, ketik 2.</li>
                <li>Setelah kotak terakhir di satu halaman terisi, halaman berikutnya terbuka otomatis.</li>
                <li>Sebelum tes ada 2 contoh dan 1 uji coba. Uji coba tidak dinilai dan jawabannya tidak disimpan.</li>
                <li>Pada tes sebenarnya tidak muncul indikator benar atau salah. Peserta dimohon fokus mengerjakan soal dengan cepat, teliti, dan akurat.</li>
                <li>Waktu berjalan saat tes dimulai dan tidak dapat dihentikan. Jawaban dikirim otomatis saat waktu habis.</li>
              </ol>
              <div class="baris-tombol">
                <a class="tombol tombol-utama" routerLink="/tes/latihan">Saya sudah membaca, lihat contoh</a>
                <a class="tombol-tautan" [routerLink]="kembali()">Kembali</a>
              </div>
            } @else if (info()?.bentuk === 'dua-pernyataan') {
              <!-- Prototipe v54 layar 17: tanpa latihan (D-23); paragraf di atas dari bank. -->
              <ol class="langkah">
                <li>Setiap nomor berisi dua pernyataan. Klik pernyataan yang paling menggambarkan diri Anda.</li>
                <li>Tidak ada jawaban benar atau salah.</li>
                <li>Semua {{ info()?.jumlah_nomor }} nomor harus diisi sebelum jawaban dapat dikirim. Klik pernyataan lain pada nomor yang sama untuk mengganti pilihan.</li>
                <!-- B-07 lanjutan: kalimat tambahan 5.4.2 (teks D-28 no. 3c). -->
                <li><strong>{{ teksWaktuAnjuran }}</strong></li>
              </ol>
              <div class="baris-tombol">
                <a class="tombol tombol-utama" routerLink="/tes/kerjakan">Saya sudah membaca, mulai tes</a>
                <a class="tombol-tautan" [routerLink]="kembali()">Kembali</a>
              </div>
            } @else if (info()?.bentuk === 'situasi') {
              <!-- Prototipe v54 layar 19: tanpa latihan (D-32), teks instruksi tetap dari prototipe. -->
              <p>
                Saudara/i akan dihadapkan pada beberapa situasi kerja. Tiap situasi memiliki empat pilihan tindakan (A, B, C, D).
                Tugas Saudara/i:
              </p>
              <ol class="langkah">
                <li>Bayangkan Saudara/i berada langsung di situasi tersebut.</li>
                <li>Baca skenario dan keempat pilihan sampai selesai.</li>
                <li>Pilih satu tindakan yang menurut Saudara/i paling tepat dan sesuai dengan penilaian Saudara/i.</li>
                <li>Jawablah semua soal hingga waktu pengerjaan habis. Pastikan seluruh soal terisi.</li>
              </ol>
              <p>
                Dalam pengerjaan tes ini, tidak ada jawaban benar dan salah. Tiap pilihan memiliki tingkat efektivitas yang berbeda.
              </p>
              <div class="baris-tombol">
                <a class="tombol tombol-utama" routerLink="/tes/kerjakan">Saya sudah membaca, mulai tes</a>
                <a class="tombol-tautan" [routerLink]="kembali()">Kembali</a>
              </div>
            } @else {
            <ol class="langkah">
              <li>Anda akan mengerjakan 2 soal latihan lebih dulu. Kunci jawaban langsung ditampilkan setelah Anda menjawab.</li>
              <li>Klik kembali jawaban yang dipilih untuk membatalkan pilihan. Anda juga dapat melewati soal dan menjawabnya kembali nanti.</li>
              <li>Waktu mulai berjalan saat tes dimulai dan tidak dapat dihentikan.</li>
              <li>Jawaban dikirim otomatis saat waktu habis.</li>
            </ol>
            <div class="baris-tombol">
              <a class="tombol tombol-utama" routerLink="/tes/latihan">Saya sudah membaca, mulai latihan</a>
              <a class="tombol-tautan" [routerLink]="kembali()">Kembali</a>
            </div>
            }
          </div>
        </div>
      </main>
      <app-kaki-portal />
    </div>
  `,
})
export class Instruksi implements OnInit {
  private readonly pengerjaan = inject(PengerjaanService);
  private readonly router = inject(Router);
  protected readonly info = this.pengerjaan.info;
  protected readonly instruksi = signal<string | null>(null);
  protected readonly catatanAlasTiu6 = CATATAN_ALAS_TIU6;
  protected readonly teksWaktuAnjuran = TEKS_WAKTU_ANJURAN.instruksi;
  protected readonly galat = signal('');

  protected readonly labelTes = computed(() => labelTesPeserta(this.info()?.tes));
  /** Landing level peserta (dari info ujian), bukan selalu Operator. */
  protected readonly kembali = computed(() => ['/', this.info()?.level ?? LEVEL_BAWAAN]);
  protected readonly durasi = computed(() => formatDurasi(this.info()?.durasi_detik ?? 0));
  protected readonly jumlahSoal = computed(() => {
    const i = this.info();
    if (!i) return '';
    return i.bentuk === 'benar-salah-gambar' ? `${i.jumlah_soal} soal (${i.jumlah_nomor} butir)` : `${i.jumlah_soal} soal`;
  });

  async ngOnInit(): Promise<void> {
    if (this.pengerjaan.sudahMulai()) {
      await this.router.navigateByUrl('/tes/kerjakan');
      return;
    }
    // Instruksi Koran dan situasi tetap di halaman ini (situasi tanpa latihan dan tanpa instruksi dari bank).
    if (this.info()?.bentuk === 'lajur-angka' || this.info()?.bentuk === 'situasi') return;
    try {
      this.instruksi.set((await this.pengerjaan.muatLatihan()).instruksi);
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }
}
