import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { pesanGalat } from '../core/api.service';
import { INSTRUKSI_SINGKAT_PAPI, TEKS_WAKTU_ANJURAN } from '../core/model';
import { jumlahDijawab, statusNomor, type StatusNomor } from '../core/navigasi';
import { PengerjaanService } from '../core/pengerjaan.service';

/**
 * Pengerjaan bentuk dua-pernyataan (prototipe v54 layar 18, B-07). Satu nomor per tampilan, pilih A atau B.
 * Memilih langsung pindah ke nomor berikutnya; pilihan bisa diganti tetapi tidak dikosongkan. Tombol Kirim
 * nonaktif sampai semua nomor terisi, dengan penghitung "Belum dijawab: n" (5.4.2); server tetap memeriksa
 * kelengkapan saat kirim. Konfirmasi kirim
 * berupa tahap di halaman ini. Tidak ada jawaban benar atau salah, dan tidak ada kode dimensi di browser.
 */
@Component({
  selector: 'app-kerjakan-papi',
  template: `
    <main class="wadah area-tes area-papi">
      @if (tahap() === 'soal') {
        @if (item(); as s) {
          <section class="kolom-soal">
            <div class="papi-instruksi"><b>Instruksi:</b> {{ instruksiSingkat }}</div>
            <div class="kartu-polos papi-kartu" role="radiogroup" [attr.aria-label]="'Nomor ' + s.nomor">
              @for (o of opsi(s); track o.huruf) {
                <button type="button" class="papi-opsi" role="radio" [attr.aria-checked]="nilai(s.nomor) === o.huruf"
                        (click)="pilih(s.nomor, o.huruf)">
                  <span class="papi-huruf" aria-hidden="true">{{ o.huruf }}</span>&ngsp;<span>{{ o.teks }}</span>
                </button>
              }
            </div>
            @if (statusSimpan() === 'gagal') {
              <p class="status-simpan gagal" role="status">Gagal menyimpan, mencoba lagi...</p>
            } @else if (statusSimpan() === 'ditolak') {
              <p class="status-simpan gagal" role="alert">Jawaban ditolak server dan tidak tersimpan. Hubungi pengawas.</p>
            }
            <div class="baris-navigasi">
              <button type="button" class="tombol tombol-garis" [disabled]="indeks() === 0" (click)="ke(indeks() - 1)">Sebelumnya</button>
              <button type="button" class="tombol tombol-garis" [disabled]="indeks() === soal().length - 1" (click)="ke(indeks() + 1)">Berikutnya</button>
            </div>
          </section>

          <aside class="kolom-panel">
            <div class="kartu-polos">
              <strong class="judul-navigasi">Navigasi soal</strong>
              <div class="grid-nomor papi-grid" aria-label="Nomor soal">
                @for (x of soal(); track x.nomor; let i = $index) {
                  <button type="button" [class]="'nomor ' + status(i)" [attr.data-indeks]="i"
                          [attr.aria-current]="i === indeks() ? 'step' : null" [attr.aria-label]="'Nomor ' + x.nomor"
                          (click)="ke(i)">{{ x.nomor }}</button>
                }
              </div>
              <ul class="legenda teks-kecil">
                <li><span class="nomor saat-ini"></span> Soal saat ini</li>
                <li><span class="nomor dijawab"></span> Sudah dijawab</li>
                <li><span class="nomor kosong"></span> Belum dijawab</li>
              </ul>
            </div>
            <!-- B-07 lanjutan (5.4.2): penghitung nomor kosong; Kirim nonaktif sampai semua terisi (teks D-28 no. 3d). -->
            @if (!lengkap()) {
              <p class="papi-belum" role="status"><strong>Belum dijawab: {{ total() - dijawab() }}</strong></p>
            }
            <button type="button" class="tombol tombol-navy tombol-penuh" [disabled]="!lengkap()" (click)="keKonfirmasi()">Kirim jawaban</button>
            @if (!lengkap()) {
              <p class="teks-redup teks-kecil papi-petunjuk">{{ teksKirimBelumAktif }}</p>
            }
          </aside>
        }
      } @else {
        <section class="papi-konfirmasi">
          <h1 class="judul">Kirim jawaban sekarang?</h1>
          <div class="kartu">
            <div class="statistik">
              <div><span class="teks-kecil">Sudah diisi</span>&ngsp;<span class="nilai">{{ dijawab() }}</span></div>
              <div class="oranye"><span class="teks-kecil">Belum diisi</span>&ngsp;<span class="nilai">{{ total() - dijawab() }}</span></div>
            </div>
            <p>Setelah dikirim, jawaban tidak dapat diubah.</p>
            @if (galat()) {
              <div class="kotak-galat" role="alert">{{ galat() }}</div>
            }
            <div class="baris-tombol">
              <button type="button" class="tombol tombol-utama" [disabled]="mengirim()" (click)="kirim()">
                {{ mengirim() ? 'Mengirim...' : 'Ya, kirim jawaban' }}
              </button>
              <button type="button" class="tombol tombol-garis" [disabled]="mengirim()" (click)="kembaliKeSoal()">Kembali ke soal</button>
            </div>
          </div>
        </section>
      }
    </main>
  `,
})
export class KerjakanPapi {
  private readonly pengerjaan = inject(PengerjaanService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly instruksiSingkat = INSTRUKSI_SINGKAT_PAPI;
  protected readonly teksKirimBelumAktif = TEKS_WAKTU_ANJURAN.kirimBelumAktif;
  protected readonly soal = this.pengerjaan.soalPapi;
  protected readonly jawaban = this.pengerjaan.jawaban;
  protected readonly statusSimpan = this.pengerjaan.statusSimpan;
  protected readonly total = computed(() => this.soal().length);
  protected readonly dijawab = computed(() => jumlahDijawab(this.total(), this.jawaban()));
  protected readonly lengkap = computed(() => this.total() > 0 && this.dijawab() === this.total());

  /** Mulai dari nomor pertama yang belum diisi (setelah muat ulang halaman), atau nomor 1. */
  protected readonly indeks = signal(this.nomorKosongPertama());
  protected readonly item = computed(() => this.soal()[this.indeks()] ?? null);
  protected readonly tahap = signal<'soal' | 'konfirmasi'>('soal');
  protected readonly mengirim = signal(false);
  protected readonly galat = signal('');

  private nomorKosongPertama(): number {
    const i = this.soal().findIndex((s) => (this.jawaban().get(s.nomor) ?? null) === null);
    return i < 0 ? 0 : i;
  }

  protected opsi(s: { a: string; b: string }): { huruf: 'A' | 'B'; teks: string }[] {
    return [
      { huruf: 'A', teks: s.a },
      { huruf: 'B', teks: s.b },
    ];
  }

  protected nilai(nomor: number): string | null {
    return this.jawaban().get(nomor) ?? null;
  }

  /** Pilih atau ganti pernyataan, lalu pindah ke nomor berikutnya. Klik pilihan yang sama tidak mengosongkan. */
  protected pilih(nomor: number, huruf: 'A' | 'B'): void {
    if (this.nilai(nomor) !== huruf) this.pengerjaan.jawab(nomor, huruf);
    if (this.indeks() < this.total() - 1) this.ke(this.indeks() + 1);
  }

  protected status(i: number): StatusNomor {
    return statusNomor(i === this.indeks(), [this.soal()[i].nomor], this.jawaban());
  }

  protected ke(i: number): void {
    if (i < 0 || i >= this.total()) return;
    this.indeks.set(i);
    // Grid 90 nomor bergulir di dalam kartu: pastikan nomor aktif terlihat.
    queueMicrotask(() =>
      this.host.nativeElement.querySelector(`[data-indeks="${i}"]`)?.scrollIntoView?.({ block: 'nearest' }),
    );
  }

  protected keKonfirmasi(): void {
    this.galat.set('');
    this.tahap.set('konfirmasi');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected kembaliKeSoal(): void {
    this.tahap.set('soal');
    this.indeks.set(this.nomorKosongPertama());
  }

  protected async kirim(): Promise<void> {
    this.mengirim.set(true);
    this.galat.set('');
    try {
      await this.pengerjaan.kirim();
    } catch (galat) {
      this.galat.set(galat instanceof Error && !('status' in galat) ? galat.message : pesanGalat(galat));
      this.mengirim.set(false);
    }
  }
}
