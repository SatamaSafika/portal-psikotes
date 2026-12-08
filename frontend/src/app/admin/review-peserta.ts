import { Component, computed, input, output } from '@angular/core';
import { Ikon } from '../core/ikon';
import {
  aspekKraepelin,
  formatTanggal,
  kalimatKewajaran,
  keteranganTes,
  LABEL_TES_SINGKAT,
  labelLevel,
  nadaSkor,
  tupelSkorKoran,
  type AspekTampil,
  type NadaSkor,
} from './admin-alat';
import type { BarisHasil, KetentuanTes, PesertaHasil } from './admin-model';
import { GrafikInterval } from './grafik-interval';

/**
 * Review peserta di layar (prototipe v54 HcLaporan, B-12, D-19): identitas, Hasil per tes, Analisa Tes Kinerja
 * (4 aspek Kraepelin + cek kewajaran), grafik Koran, dan Catatan HC. Hanya skor dan kategori; interpretasi dan
 * highlight hanya di Cetak PDF dan Ekspor Excel (K-21). Tombol Cetak PDF membuka Pratinjau cetak PDF (B-13).
 * Tanpa kunci jawaban. Hanya untuk admin HC.
 */
@Component({
  selector: 'app-review-peserta',
  imports: [GrafikInterval, Ikon],
  template: `
    @let p = peserta();
    <div class="review">
      <div class="kepala-review">
        <h1 class="judul">Laporan peserta</h1>
        <div class="grup-aksi">
          <button type="button" class="tombol tombol-garis-navy" (click)="cetak.emit()"><app-ikon nama="printer" />Cetak PDF</button>
          <button type="button" class="tombol tombol-garis-navy" (click)="detail.emit()">Detail jawaban</button>
          <button type="button" class="tombol tombol-garis-navy" (click)="kembali.emit()">Kembali</button>
        </div>
      </div>

      <section class="identitas-review" aria-label="Identitas peserta">
        <div><span>Nama</span>&ngsp;<strong>{{ p.nama }}</strong></div>
        <div><span>Level</span>&ngsp;<b>{{ level() }}</b></div>
        <div><span>Sesi</span>&ngsp;<b>{{ p.nama_sesi }} · {{ p.mode === 'KELOMPOK' ? 'Serentak' : 'Individu' }}</b></div>
        <div><span>Tanggal</span>&ngsp;<b>{{ tanggal() }}</b></div>
      </section>

      <section class="kartu kartu-review">
        <h2 class="judul-kartu">Hasil per tes</h2>
        <div class="tabel-gulir">
          <table class="tabel tabel-review">
            <thead>
              <tr><th>Tes</th><th>Benar</th><th>Salah</th><th>Dijawab / Dikerjakan</th><th>Keterangan</th><th>Skor (1-5)</th></tr>
            </thead>
            <tbody>
              @for (t of p.tes; track t.ujian_id) {
                <tr>
                  <td><b>{{ singkat[t.jenis_tes] }}</b></td>
                  <td>{{ t.jumlah_benar ?? '—' }}</td>
                  <td>{{ t.jumlah_salah ?? '—' }}</td>
                  <td>{{ t.jumlah_dijawab ?? '—' }}</td>
                  <td>
                    {{ keterangan(t) }}
                    @if (t.status === 'WAKTU_HABIS') { <div class="teks-redup teks-kecil">Terkirim otomatis karena waktu habis.</div> }
                  </td>
                  <td>
                    @if (t.jenis_tes === 'KORAN') {
                      <b class="tupel-skor">{{ tupel(t) }}</b>&ngsp;<div class="teks-redup teks-kecil">Ketahanan · Kualitas · Ketelitian · Kestabilan</div>
                    } @else if (t.skor_akhir !== null) {
                      <span class="skor-tiu"><b>{{ t.skor_akhir }}</b>&ngsp;<span class="kategori-chip" [attr.data-nada]="nada(t.skor_akhir)">{{ t.kategori }}</span></span>
                    } @else {
                      <span class="teks-redup teks-kecil">Belum dihitung</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      @if (koran(); as k) {
        <section class="kartu kartu-review analisa-kinerja">
          <h2 class="judul-kartu">Analisa Tes Kinerja</h2>
          <p class="teks-redup">
            Tes Koran / Kraepelin@if (ketentuan(); as kt) { · {{ kt.KORAN.jumlah_interval }} interval × {{ kt.KORAN.interval_detik }} detik}
          </p>
          <table class="tabel tabel-review">
            <thead><tr><th>Aspek penilaian</th><th>Skor</th><th>Kategori</th></tr></thead>
            <tbody>
              @for (a of aspek(k); track a.nama) {
                <tr>
                  <td><b>{{ a.nama }} Kerja</b></td>
                  <td>{{ a.skor ?? '–' }}</td>
                  <td>
                    @if (a.skor !== null) {
                      <span class="kategori-chip" [attr.data-nada]="nada(a.skor)">{{ a.kategori }}</span>
                    } @else {
                      <span class="teks-redup teks-kecil">{{ a.ket }}</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          @if (kewajaran(); as w) {
            <p class="kalimat-kewajaran" [class.tidak-lolos]="!w.lolos">{{ w.teks }}</p>
          } @else {
            <p class="teks-redup teks-kecil">
              Analisa empat aspek belum tersedia: hasil ini dihitung dengan aturan lama dan jawaban mentahnya sudah terhapus (retensi).
            </p>
          }
        </section>
      }

      <p class="kotak-info" role="note">
        <app-ikon nama="info" />
        <span>Layar ini hanya menampilkan skor dan kategori. Interpretasi, kesimpulan, dan definisi tercantum di <b>Cetak PDF</b> dan <b>Ekspor Excel</b>.</span>
      </p>

      @if (koran()?.ringkasan_interval; as iv) {
        <section class="kartu kartu-review">
          <h2 class="judul-kartu">Tes Koran per {{ intervalDetik() }} detik</h2>
          <p class="teks-redup">{{ iv.length }} interval · hanya terlihat oleh admin HC</p>
          <app-grafik-interval [interval]="iv" [detik]="intervalDetik()" [denganTabel]="false" />
        </section>
      }

      <section class="kartu kartu-review">
        <h2 class="judul-kartu">Catatan HC</h2>
        <textarea class="laporan-isian" rows="4" maxlength="2000" aria-label="Catatan HC"
                  placeholder="Tulis catatan untuk dicetak bersama laporan" [value]="catatan()" (input)="ubahCatatan.emit(nilai($event))"></textarea>
        <div class="baris-simpan-catatan">
          <button type="button" class="tombol-aksi tombol-aksi-sorot" [disabled]="!belumDisimpan() || menyimpan()"
                  (click)="simpanCatatan.emit()">{{ menyimpan() ? 'Menyimpan...' : 'Simpan catatan' }}</button>
          <span class="teks-redup teks-kecil" role="status">
            @if (galatSimpan()) {
              <span class="teks-galat">{{ galatSimpan() }}</span>
            } @else if (belumDisimpan()) {
              Belum disimpan.
            } @else if (p.catatan.catatan_hc_pada; as w) {
              Tersimpan {{ waktuSimpan(w) }} oleh {{ p.catatan.catatan_hc_oleh }}.
            } @else {
              Catatan disimpan untuk peserta ini dan ikut tercetak pada laporan.
            }
          </span>
        </div>
      </section>
    </div>
  `,
})
export class ReviewPeserta {
  readonly peserta = input.required<PesertaHasil>();
  readonly intervalDetik = input.required<number>();
  /** Ketentuan tes dari server; null bila server belum mengirimnya (kolom Keterangan kosong). */
  readonly ketentuan = input<KetentuanTes | null>(null);
  readonly catatan = input('');
  readonly belumDisimpan = input(false);
  readonly menyimpan = input(false);
  readonly galatSimpan = input('');
  readonly ubahCatatan = output<string>();
  readonly simpanCatatan = output<void>();
  readonly cetak = output<void>();
  readonly detail = output<void>();
  readonly kembali = output<void>();

  protected readonly singkat = LABEL_TES_SINGKAT;
  protected readonly level = computed(() => labelLevel(this.peserta().level));
  protected readonly tanggal = computed(() => this.peserta().tanggal.map(formatTanggal).join(', '));
  protected readonly koran = computed(() => this.peserta().tes.find((t) => t.jenis_tes === 'KORAN') ?? null);
  protected readonly kewajaran = computed(() => kalimatKewajaran(this.koran()?.hasil_rinci, this.ketentuan()));

  protected keterangan(t: BarisHasil): string {
    return keteranganTes(t, this.ketentuan());
  }

  protected tupel(t: BarisHasil): string {
    return tupelSkorKoran(t);
  }

  protected aspek(t: BarisHasil): AspekTampil[] {
    return aspekKraepelin(t);
  }

  protected nada(skor: number | null): NadaSkor {
    return nadaSkor(skor);
  }

  /** "2026-11-19 10:32:05" menjadi "19 November 2026 10:32". */
  protected waktuSimpan(w: string): string {
    return `${formatTanggal(w.slice(0, 10))} ${w.slice(11, 16)}`;
  }

  protected nilai(e: Event): string {
    return (e.target as HTMLTextAreaElement).value;
  }
}
