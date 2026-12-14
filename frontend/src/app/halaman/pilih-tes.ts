import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink, type ResolveFn } from '@angular/router';
import { Ilustrasi } from '../bersama/ilustrasi';
import { ApiPeserta } from '../core/api.service';
import { Ikon, IKON, type NamaIkon } from '../core/ikon';
import { ingatLevel } from '../core/level-peserta';
import { POLA_SLUG_LEVEL, type LandingLevel } from '../core/model';
import { TesSelesai } from '../core/tes-selesai';
import { KakiPortal } from '../tata-letak/kaki-portal';
import { KepalaPortal } from '../tata-letak/kepala-portal';
import { BelumTersedia } from './belum-tersedia';

const BELUM: LandingLevel = { aktif: false, kartu: [] };

/** Ikon dari server hanya dipakai bila dikenal frontend. */
const ikonKartu = (nama: string): NamaIkon => (Object.hasOwn(IKON, nama) ? (nama as NamaIkon) : 'file-text');

/**
 * Data landing diambil sebelum pindah halaman, supaya layar sebelumnya tetap tampil sampai jawaban server datang
 * dan tidak ada kedipan tampilan kartu sebelum "Belum tersedia". null = gagal dimuat (halaman menampilkan coba lagi).
 */
export const muatLanding: ResolveFn<LandingLevel | null> = async (route) => {
  const level = route.paramMap.get('level') ?? '';
  if (!POLA_SLUG_LEVEL.test(level)) return BELUM;
  try {
    return await inject(ApiPeserta).landing(level);
  } catch {
    return null;
  }
};

/**
 * Landing satu level (B-04, prototipe v54 Main dan LandingForeman): hero dua kolom dengan ilustrasi, lalu kartu
 * Tes 1-3 dari server (paket level di tes.json, urut baku). Peserta hanya melihat "Tes n"; jenis tes ditentukan
 * server dari level token. Level yang belum aktif atau tidak dikenal menampilkan "Belum tersedia".
 * Kartu tanpa keterangan jenis tes (permintaan pemilik proyek 11 November 2026).
 * Seluruh kartu satu tautan ke verifikasi tes itu. Tes yang sudah dikirim dari tab ini tampil redup dengan
 * label Selesai dan tanpa tautan (penanda di sessionStorage, tanpa identitas; token tetap sekali pakai di server).
 * Tautan "Peserta lain" untuk komputer yang dipakai bergantian.
 */
@Component({
  selector: 'app-pilih-tes',
  imports: [RouterLink, KepalaPortal, KakiPortal, Ikon, Ilustrasi, BelumTersedia],
  template: `
    @if (belumTersedia()) {
      <app-belum-tersedia />
    } @else {
      <div class="halaman">
        <app-kepala-portal [langkah]="1" />
        <main class="isi-halaman">
          <div class="wadah">
            <section class="hero">
              <div class="hero-teks">
                <h1 class="judul-hero">Pilih tes<br />yang akan<br /><span class="judul-gradien">Anda ikuti</span></h1>
                <p>Siapkan token dari pengawas atau tim HC. Setiap tes memiliki token dan jadwalnya sendiri.</p>
                <!-- Chip info prototipe v54 (B-19b O-2): sesuai perilaku nyata (token per tes, timer server, simpan otomatis). -->
                <ul class="chip-info" aria-label="Ketentuan tes">
                  <li><span class="chip-ikon"><app-ikon nama="lock" [ukuran]="14" /></span>Satu token per tes</li>
                  <li><span class="chip-ikon"><app-ikon nama="clock" [ukuran]="14" /></span>Waktu terukur</li>
                  <li><span class="chip-ikon"><app-ikon nama="circle-check" [ukuran]="14" /></span>Jawaban tersimpan otomatis</li>
                </ul>
              </div>
              <app-ilustrasi varian="main" class="hero-ilustrasi" />
            </section>

            @if (hasil() === null) {
              <div class="kotak-galat" role="alert">
                Daftar tes gagal dimuat. Periksa koneksi internet lalu
                <button type="button" class="tombol-tautan" [disabled]="memuat()" (click)="muatUlang()">coba lagi</button>.
              </div>
            }

            <section class="daftar-ubin" aria-label="Pilihan tes" [attr.aria-busy]="memuat()">
              @for (k of kartu(); track k.tes) {
                @if (selesai.sudah(level(), k.tes)) {
                  <div class="ubin-tes kaca sudah">
                    <div class="ubin-tes-kepala">
                      <span class="ubin-ikon"><app-ikon [nama]="ikon(k.ikon)" [ukuran]="26" /></span>
                      <h2>{{ k.label }}</h2>
                    </div>
                    <span class="lencana SELESAI label-selesai"><app-ikon nama="circle-check" [ukuran]="14" />Selesai</span>
                  </div>
                } @else {
                  <a class="ubin-tes kaca" [routerLink]="['/', level(), k.tes]">
                    <div class="ubin-tes-kepala">
                      <span class="ubin-ikon"><app-ikon [nama]="ikon(k.ikon)" [ukuran]="26" /></span>
                      <h2>{{ k.label }}</h2>
                    </div>
                    <span class="tautan-ubin">Pilih tes<app-ikon nama="arrow-right" [ukuran]="18" /></span>
                  </a>
                }
              }
            </section>

            @if (selesai.adaDi(level())) {
              <p class="teks-redup teks-kecil peserta-lain">
                Penanda Selesai hanya berlaku di browser ini.
                <button type="button" class="tombol-tautan" (click)="selesai.lupakan()">Peserta lain memakai komputer ini</button>
              </p>
            }
          </div>
        </main>
        <app-kaki-portal />
      </div>
    }
  `,
})
export class PilihTes {
  private readonly api = inject(ApiPeserta);
  protected readonly selesai = inject(TesSelesai);

  /** Dari rute /:level, contoh "operator". */
  readonly level = input.required<string>();
  /** Dari resolver muatLanding (sudah tersedia saat halaman tampil). null = gagal dimuat. */
  readonly landing = input<LandingLevel | null>(null);
  /** Hasil resolver, bisa diganti tombol "coba lagi". */
  protected readonly hasil = linkedSignal(() => this.landing());
  protected readonly memuat = signal(false);
  protected readonly belumTersedia = computed(() => {
    const h = this.hasil();
    return h !== null && (!h.aktif || h.kartu.length === 0);
  });
  protected readonly kartu = computed(() => (this.belumTersedia() ? [] : (this.hasil()?.kartu ?? [])));
  protected readonly ikon = ikonKartu;

  constructor() {
    effect(() => {
      if (this.kartu().length > 0) ingatLevel(this.level());
    });
  }

  protected async muatUlang(): Promise<void> {
    const level = this.level();
    this.memuat.set(true);
    try {
      const h = await this.api.landing(level);
      if (level === this.level()) this.hasil.set(h);
    } catch {
      // Tetap menampilkan pesan gagal.
    } finally {
      this.memuat.set(false);
    }
  }
}
