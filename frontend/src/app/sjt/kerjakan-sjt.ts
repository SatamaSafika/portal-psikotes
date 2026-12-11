import { Component, computed, inject, signal } from '@angular/core';
import { pesanGalat } from '../core/api.service';
import { jumlahDijawab, statusNomor, type StatusNomor } from '../core/navigasi';
import { PengerjaanService } from '../core/pengerjaan.service';

/**
 * Pengerjaan bentuk situasi (prototipe v54 layar 19, B-09). Skenario dan empat pilihan A sampai D, tata letak TIU,
 * tanpa baris "Soal x dari y". Navigasi bebas; klik pilihan yang sama lagi membatalkan pilihan (prototipe), dan soal
 * boleh dikosongkan (D-32: kosong bernilai 0). Kirim selalu aktif; konfirmasi berupa tahap di halaman ini (3.7).
 * Waktu habis = terkirim otomatis (batas keras, diatur PengerjaanService). Tidak ada bobot atau kompetensi di browser.
 */
@Component({
  selector: 'app-kerjakan-sjt',
  template: `
    <main class="wadah area-tes area-sjt">
      @if (tahap() === 'soal') {
        @if (item(); as s) {
          <section class="kolom-soal">
            <div class="kartu-polos kartu-soal sjt-kartu">
              <div class="kepala-soal sjt-kepala">
                <span class="status-simpan" [class.gagal]="statusSimpan() === 'gagal' || statusSimpan() === 'ditolak'" role="status">
                  @switch (statusSimpan()) {
                    @case ('tersimpan') { Jawaban tersimpan }
                    @case ('menyimpan') { Menyimpan... }
                    @case ('gagal') { Gagal menyimpan, mencoba lagi... }
                    @case ('ditolak') { Jawaban ditolak server dan tidak tersimpan. Hubungi pengawas. }
                  }
                </span>
              </div>
              <p class="sjt-situasi">{{ s.situasi }}</p>
              <div class="sjt-pilihan" role="radiogroup" [attr.aria-label]="'Pilihan tindakan soal ' + s.nomor">
                @for (o of s.pilihan; track o.huruf) {
                  <button type="button" class="sjt-opsi" role="radio" [attr.aria-checked]="nilai(s.nomor) === o.huruf"
                          (click)="pilih(s.nomor, o.huruf)">
                    <span class="sjt-huruf" aria-hidden="true">{{ o.huruf }}</span>&ngsp;<span>{{ o.teks }}</span>
                  </button>
                }
              </div>
            </div>
            <div class="baris-navigasi">
              <button type="button" class="tombol tombol-garis" [disabled]="indeks() === 0" (click)="ke(indeks() - 1)">Sebelumnya</button>
              <button type="button" class="tombol tombol-garis" [disabled]="indeks() === total() - 1" (click)="ke(indeks() + 1)">Berikutnya</button>
            </div>
          </section>

          <aside class="kolom-panel">
            <div class="kartu-polos">
              <strong class="judul-navigasi">Navigasi soal</strong>
              <div class="grid-nomor sjt-grid" aria-label="Nomor soal">
                @for (x of soal(); track x.nomor; let i = $index) {
                  <button type="button" [class]="'nomor ' + status(i)" [attr.aria-current]="i === indeks() ? 'step' : null"
                          [attr.aria-label]="'Soal ' + x.nomor" (click)="ke(i)">{{ x.nomor }}</button>
                }
              </div>
              <ul class="legenda teks-kecil">
                <li><span class="nomor saat-ini"></span> Soal saat ini</li>
                <li><span class="nomor dijawab"></span> Sudah dijawab</li>
                <li><span class="nomor kosong"></span> Belum dijawab</li>
              </ul>
            </div>
            <button type="button" class="tombol tombol-navy tombol-penuh" (click)="keKonfirmasi()">Kirim jawaban</button>
          </aside>
        }
      } @else {
        <section class="sjt-konfirmasi">
          <h1 class="judul">Kirim jawaban sekarang?</h1>
          <div class="kartu">
            <div class="statistik">
              <div><span class="teks-kecil">Sudah dijawab</span>&ngsp;<span class="nilai">{{ dijawab() }}</span></div>
              <div class="oranye"><span class="teks-kecil">Belum dijawab</span>&ngsp;<span class="nilai">{{ total() - dijawab() }}</span></div>
            </div>
            <p>Setelah dikirim, jawaban tidak dapat diubah. Soal yang belum dijawab dianggap kosong.</p>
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
export class KerjakanSjt {
  private readonly pengerjaan = inject(PengerjaanService);

  protected readonly soal = this.pengerjaan.soalSjt;
  protected readonly jawaban = this.pengerjaan.jawaban;
  protected readonly statusSimpan = this.pengerjaan.statusSimpan;
  protected readonly total = computed(() => this.soal().length);
  protected readonly dijawab = computed(() => jumlahDijawab(this.total(), this.jawaban()));

  /** Mulai dari soal pertama yang belum dijawab (setelah muat ulang halaman), atau soal 1. */
  protected readonly indeks = signal(this.soalKosongPertama());
  protected readonly item = computed(() => this.soal()[this.indeks()] ?? null);
  protected readonly tahap = signal<'soal' | 'konfirmasi'>('soal');
  protected readonly mengirim = signal(false);
  protected readonly galat = signal('');

  private soalKosongPertama(): number {
    const i = this.soal().findIndex((s) => (this.jawaban().get(s.nomor) ?? null) === null);
    return i < 0 ? 0 : i;
  }

  protected nilai(nomor: number): string | null {
    return this.jawaban().get(nomor) ?? null;
  }

  /** Pilih satu tindakan; klik pilihan yang sama lagi membatalkan. Tidak pindah soal otomatis. */
  protected pilih(nomor: number, huruf: string): void {
    this.pengerjaan.jawab(nomor, this.nilai(nomor) === huruf ? null : huruf);
  }

  protected status(i: number): StatusNomor {
    return statusNomor(i === this.indeks(), [this.soal()[i].nomor], this.jawaban());
  }

  protected ke(i: number): void {
    if (i < 0 || i >= this.total()) return;
    this.indeks.set(i);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected keKonfirmasi(): void {
    this.galat.set('');
    this.tahap.set('konfirmasi');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected kembaliKeSoal(): void {
    this.tahap.set('soal');
    this.indeks.set(this.soalKosongPertama());
  }

  protected async kirim(): Promise<void> {
    this.mengirim.set(true);
    this.galat.set('');
    try {
      await this.pengerjaan.kirim();
    } catch (galat) {
      // Galat jaringan dari layanan (Error biasa) atau galat HTTP dari server: tampilkan apa adanya, tetap di halaman.
      this.galat.set(galat instanceof Error && !('status' in galat) ? galat.message : pesanGalat(galat));
      this.mengirim.set(false);
    }
  }
}
