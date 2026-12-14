import { Component, HostListener, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiPeserta, pesanGalat } from '../core/api.service';
import {
  BUTIR_PER_SOAL_TIU6,
  CATATAN_ALAS_TIU6,
  LAMA_PEMBERITAHUAN_MS,
  SISA_PEMBERITAHUAN_DETIK,
  TEKS_WAKTU_ANJURAN,
  labelTesPeserta,
} from '../core/model';
import { statusNomor, type StatusNomor } from '../core/navigasi';
import { PemuatGambar } from '../core/pemuat-gambar';
import { PengerjaanService } from '../core/pengerjaan.service';
import { formatSisa } from '../core/waktu';
import { TandaProduk } from '../bersama/tanda-produk';
import { Ikon } from '../core/ikon';
import { KerjakanKoran } from '../koran/kerjakan-koran';
import { KerjakanPapi } from '../papi/kerjakan-papi';
import { KerjakanSjt } from '../sjt/kerjakan-sjt';

/**
 * Pengerjaan TIU 5 dan TIU 6. Boleh melewati, mengosongkan (klik pilihan yang sama lagi), dan mengubah jawaban.
 * Koran, dua-pernyataan (Papikostik), dan situasi (SJT) memakai komponen sendiri di dalam halaman ini
 * (kepala tes dan timer sama).
 * Timer dari server; jawaban disimpan otomatis; waktu habis -> kirim otomatis.
 */
@Component({
  selector: 'app-kerjakan',
  imports: [KerjakanKoran, KerjakanPapi, KerjakanSjt, TandaProduk, Ikon],
  templateUrl: './kerjakan.html',
})
export class Kerjakan implements OnInit, OnDestroy {
  private readonly api = inject(ApiPeserta);
  private readonly pengerjaan = inject(PengerjaanService);
  private readonly router = inject(Router);

  protected readonly info = this.pengerjaan.info;
  protected readonly soal = this.pengerjaan.soal;
  protected readonly jawaban = this.pengerjaan.jawaban;
  protected readonly statusSimpan = this.pengerjaan.statusSimpan;
  protected readonly instruksi = computed(() => this.pengerjaan.latihan()?.instruksi ?? null);
  protected readonly catatanAlasTiu6 = CATATAN_ALAS_TIU6;
  protected readonly bentuk = computed(() => this.info()?.bentuk ?? null);
  protected readonly labelTes = computed(() => labelTesPeserta(this.info()?.tes));
  protected readonly sisa = computed(() => formatSisa(this.pengerjaan.sisaDetik() ?? 0));
  protected readonly hampirHabis = computed(() => (this.pengerjaan.sisaDetik() ?? 999) <= 60);

  // ---- Waktu anjuran (B-07 lanjutan, 5.4.2, teks D-28 no. 3) ----
  protected readonly teks = TEKS_WAKTU_ANJURAN;
  /** Lewat 00:00 pada tes berbatas anjuran: timer hitung naik dan pita menetap. */
  protected readonly waktuTambahan = computed(
    () => this.pengerjaan.waktuAnjuran() && this.pengerjaan.siap() && this.pengerjaan.sisaDetik() === 0,
  );
  protected readonly tambahan = computed(() => formatSisa(this.pengerjaan.lewatDetik()));
  /** Pemberitahuan sisa 5 menit: sekali per halaman, hilang sendiri atau ditutup peserta. */
  protected readonly pemberitahuanTampil = signal(false);
  private pemberitahuanSudah = false;
  private pewaktuPemberitahuan: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const sisa = this.pengerjaan.sisaDetik();
      if (this.pemberitahuanSudah || !this.pengerjaan.waktuAnjuran() || !this.pengerjaan.siap()) return;
      if (sisa === null || sisa <= 0 || sisa > SISA_PEMBERITAHUAN_DETIK) return;
      this.pemberitahuanSudah = true;
      this.pemberitahuanTampil.set(true);
      this.pewaktuPemberitahuan = setTimeout(() => this.tutupPemberitahuan(), LAMA_PEMBERITAHUAN_MS);
    });
  }

  protected tutupPemberitahuan(): void {
    if (this.pewaktuPemberitahuan !== null) clearTimeout(this.pewaktuPemberitahuan);
    this.pewaktuPemberitahuan = null;
    this.pemberitahuanTampil.set(false);
  }

  protected readonly pilihan5 = [1, 2, 3, 4, 5].map(String);
  protected readonly butir = Array.from({ length: BUTIR_PER_SOAL_TIU6 }, (_, i) => i + 1);

  protected readonly indeks = signal(0);
  protected readonly item = computed(() => this.soal()[this.indeks()] ?? null);
  protected readonly siap = signal(false);
  protected readonly galat = signal('');

  /** Gambar soal diunduh sekali di awal, supaya pergantian soal langsung menampilkan gambarnya. */
  private readonly pemuat = new PemuatGambar((nama) => this.api.gambarBlob(nama));
  /** Nama gambar yang sudah selesai dimuat oleh elemen <img>. Gambar lain disembunyikan sampai termuat. */
  protected readonly gambarTermuat = signal<string | null>(null);
  /** Elemen <img> gagal memuat gambar (jalur cadangan tanpa blob). */
  protected readonly gambarGalat = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      await this.pengerjaan.siapkanPengerjaan();
      this.siap.set(true);
      // Hanya bentuk bergambar (TIU) yang mengunduh gambar soal.
      if (this.bentuk() === 'pilihan-gambar' || this.bentuk() === 'benar-salah-gambar') this.muatGambar();
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }

  ngOnDestroy(): void {
    this.tutupPemberitahuan();
    this.pemuat.tutup();
  }

  /** Gambar soal yang sedang dibuka lebih dulu, lalu soal-soal sesudahnya, lalu sisanya. */
  private muatGambar(): void {
    const daftar = this.soal().map((s) => s.gambar);
    const i = Math.min(this.indeks(), Math.max(daftar.length - 1, 0));
    this.pemuat.muat([...daftar.slice(i), ...daftar.slice(0, i)]);
  }

  /** Peringatan browser bila halaman ditutup saat masih ada jawaban yang belum tersimpan. */
  @HostListener('window:beforeunload', ['$event'])
  protected cegahTutup(e: BeforeUnloadEvent): void {
    if (this.statusSimpan() !== 'tersimpan') e.preventDefault();
  }

  /**
   * Sumber gambar: URL blob bila sudah diunduh; bila unduhan awal gagal, alamat server seperti sebelumnya;
   * null selama masih diunduh (template menampilkan "Memuat gambar...").
   */
  protected gambar(nama: string): string | null {
    const st = this.pemuat.status(nama);
    if (st === 'siap') return this.pemuat.url(nama);
    if (st === 'gagal') return this.api.gambarUrl(nama);
    return null;
  }

  /** Gambar ditampilkan hanya bila yang termuat di <img> adalah gambar soal yang sedang dibuka. */
  protected gambarTampil(nama: string): boolean {
    return this.gambarTermuat() === nama;
  }

  protected ulangiGambar(nama: string): void {
    this.gambarGalat.set(null);
    this.gambarTermuat.set(null);
    this.pemuat.ulangi(nama);
  }

  /** Nomor jawaban: TIU 5 = nomor soal; TIU 6 = nomor datar (soal - 1) x 5 + butir. */
  protected nomor(soalNomor: number, butir = 0): number {
    return this.bentuk() === 'benar-salah-gambar' ? (soalNomor - 1) * BUTIR_PER_SOAL_TIU6 + butir : soalNomor;
  }

  protected nilai(nomor: number): string | null {
    return this.jawaban().get(nomor) ?? null;
  }

  /** Klik pilihan yang sama lagi mengosongkan jawaban. */
  protected pilih(nomor: number, nilai: string): void {
    this.pengerjaan.jawab(nomor, this.nilai(nomor) === nilai ? null : nilai);
  }

  protected status(i: number): StatusNomor {
    const s = this.soal()[i];
    const nomor = this.bentuk() === 'benar-salah-gambar' ? this.butir.map((b) => this.nomor(s.nomor, b)) : [s.nomor];
    return statusNomor(i === this.indeks(), nomor, this.jawaban());
  }

  protected ke(i: number): void {
    if (i >= 0 && i < this.soal().length) {
      this.indeks.set(i);
      this.pemuat.dahulukan(this.soal()[i].gambar);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  protected async keKirim(): Promise<void> {
    await this.router.navigateByUrl('/tes/kirim');
  }
}
