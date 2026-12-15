import { Component, computed, input, output } from '@angular/core';
import { Ikon } from '../core/ikon';
import {
  aspekKraepelin,
  formatDurasi,
  formatTanggal,
  kalimatKewajaran,
  keadaanPapi,
  keadaanSjt,
  keteranganTes,
  kodeDenganNama,
  LABEL_TES_SINGKAT,
  labelKecocokan,
  labelLevel,
  legendaKategoriPapi,
  nadaSkor,
  namaDenganKode,
  namaKompetensiSjt,
  persenSjt,
  rinciKoran,
  teksKeadaanPapi,
  teksKeadaanSjt,
  tupelSkorKoran,
  type AspekTampil,
  type KeadaanPapi,
  type NadaSkor,
  type PetaNamaDimensi,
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
        <div><span>Departemen</span>&ngsp;<b>{{ p.departemen }}</b></div>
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
                    } @else if (t.jenis_tes === 'PAPI') {
                      <!-- Papikostik tanpa skor 1-5: hasil per dimensi penentu (D-26). -->
                      <span [class.teks-redup]="papiKeadaan(t).jenis !== 'valid'" [class.teks-kecil]="papiKeadaan(t).jenis !== 'valid'">{{ teksPapi(papiKeadaan(t)) }}</span>
                    } @else if (t.jenis_tes === 'SJT') {
                      <!-- SJT tanpa skor 1-5: nilai akhir dan keputusan (B-10). -->
                      <span [class.teks-redup]="sjtKeadaan(t).jenis !== 'valid'" [class.teks-kecil]="sjtKeadaan(t).jenis !== 'valid'">{{ teksSjt(sjtKeadaan(t)) }}</span>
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
          <div class="tabel-gulir">
            <table class="tabel tabel-review tabel-tiga-kolom">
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
          </div>
          @if (kewajaran(); as w) {
            <p class="kalimat-kewajaran" [class.tidak-lolos]="!w.lolos">{{ w.teks }}</p>
          } @else {
            <p class="teks-redup teks-kecil">
              Analisa empat aspek belum tersedia: hasil ini dihitung dengan aturan lama dan jawaban mentahnya sudah terhapus (retensi).
            </p>
          }
        </section>
      }

      @if (papi(); as t) {
        @let s = papiKeadaan(t);
        <section class="kartu kartu-review analisa-gaya-kerja">
          <h2 class="judul-kartu">Analisa Tes Gaya Kerja</h2>
          @if (s.jenis === 'valid') {
            <p class="teks-redup">
              Papikostik · {{ s.rinci.jumlah_dijawab }} nomor · durasi {{ durasi(s.rinci.durasi_detik) }} (anjuran {{ durasi(s.rinci.anjuran_detik) }})@if (s.rinci.kelebihan_detik) { · kelebihan {{ durasi(s.rinci.kelebihan_detik) }}}
            </p>
            <h3 class="sub-judul-review">Kecocokan gaya kerja dengan jabatan {{ level() }}</h3>
            <div class="tabel-gulir">
              <table class="tabel tabel-review">
                <thead><tr><th>Dimensi</th><th>Skor (0-{{ skorMaks() }})</th><th>Proporsi</th><th>Ketentuan</th><th>Hasil</th></tr></thead>
                <tbody>
                  @for (c of s.rinci.kecocokan; track c.dimensi) {
                    <tr>
                      <td class="kol-dimensi"><b>{{ namaDim(c.dimensi) }}</b></td>
                      <td>{{ c.skor }}</td>
                      <td>{{ c.proporsi_persen }}%</td>
                      <td>skor {{ c.arah === '>=' ? '≥' : '≤' }} {{ c.ambang }}</td>
                      <td><span class="kategori-chip" [attr.data-nada]="c.sesuai ? 'baik' : 'tengah'">{{ kecocokan(c.sesuai) }}</span></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="teks-redup">Level ini tanpa dimensi penentu.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <!--
              Tabel 20 dimensi mengikuti prototipe v54 (HcReviewSupervisor): "G - Role of intense worker │ Skor │ Kategori",
              urut instrumen, legenda rentang dari skoring.json. Kategori tanpa warna di layar: Rendah hanya diwarnai di Cetak PDF
              (D-26, D-31). Penanda Ekstrem hanya di Ekspor Excel (D-31 no. 4).
            -->
            <h3 class="sub-judul-review">Skor 20 dimensi</h3>
            <p class="teks-redup teks-kecil">
              Urutan dimensi mengikuti instrumen · skor maksimal {{ skorMaks() }}@for (l of legenda(); track l) { · {{ l }}}
            </p>
            <div class="tabel-gulir">
              <table class="tabel tabel-review tabel-dimensi-papi tabel-tiga-kolom">
                <thead><tr><th>Dimensi</th><th>Skor</th><th>Kategori</th></tr></thead>
                <tbody>
                  @for (d of s.rinci.dimensi; track d.kode) {
                    <tr>
                      <td class="kol-dimensi">{{ kodeNama(d.kode) }}</td>
                      <td>{{ d.skor }}</td>
                      <td>{{ d.kategori }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else if (s.jenis === 'tidak_selesai') {
            <p class="kalimat-kewajaran tidak-lolos">
              Tes dihentikan karena tidak ada jawaban baru selama {{ menitPengaman() }} menit.
              {{ s.dijawab ?? 0 }}@if (s.total !== null) { dari {{ s.total }}} nomor terjawab. Tanpa skor dan interpretasi.
            </p>
          } @else {
            <p class="teks-redup">{{ teksPapi(s) }}. Tanpa skor dan interpretasi.</p>
          }
        </section>
      }

      @if (sjt(); as t) {
        @let s = sjtKeadaan(t);
        <!--
          Prototipe v54 HcReviewSupervisor: "Analisa Situational Judgement Test (SJT)", nilai akhir, keputusan akhir, tabel
          Kompetensi / Persentase kompetensi / Kategori. Tanpa warna dan tanpa definisi: kompetensi Rendah hanya disorot di
          Cetak PDF, definisi hanya di PDF dan Excel (K-21, K-45, D-33).
        -->
        <section class="kartu kartu-review analisa-sjt">
          <h2 class="judul-kartu">Analisa Situational Judgement Test (SJT)</h2>
          @if (s.jenis === 'valid') {
            <p class="teks-redup">SJT {{ level() }} · {{ s.rinci.jumlah_dijawab }} dari {{ s.rinci.jumlah_soal }} soal dijawab</p>
            <dl class="ringkas-sjt">
              <div><dt>Nilai akhir</dt><dd>{{ persen(s.rinci.nilai_akhir, 2) }}</dd></div>
              <div><dt>Keputusan akhir</dt><dd>{{ s.rinci.keputusan }}</dd></div>
            </dl>
            <div class="tabel-gulir">
              <table class="tabel tabel-review tabel-tiga-kolom">
                <thead><tr><th>Kompetensi</th><th>Persentase kompetensi</th><th>Kategori</th></tr></thead>
                <tbody>
                  @for (c of s.rinci.kompetensi; track c.kode) {
                    <tr>
                      <td class="kol-dimensi"><b>{{ namaKomp(c.kode) }}</b></td>
                      <td>{{ persen(c.persen, 1) }}</td>
                      <td>{{ c.kategori }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (ketentuan()?.SJT; as kt) {
              <p class="teks-redup teks-kecil">
                Persentase kompetensi = skor dibanding skor maksimal; Tinggi bila {{ kt.tinggi_min_persen }}% atau lebih.
                Nilai akhir = rata-rata persentase kompetensi.
              </p>
            }
          } @else {
            <p class="teks-redup">{{ teksSjt(s) }}. Tanpa skor dan interpretasi.</p>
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
  /** Nama dimensi Papikostik dari server (prototipe v54); kosong = kode saja, nama tidak dikarang. */
  readonly namaDimensi = input<PetaNamaDimensi>(new Map());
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
  protected readonly kewajaran = computed(() => {
    const k = this.koran();
    return kalimatKewajaran(k ? rinciKoran(k) : null, this.ketentuan());
  });
  protected readonly papi = computed(() => this.peserta().tes.find((t) => t.jenis_tes === 'PAPI') ?? null);
  protected readonly skorMaks = computed(() => this.ketentuan()?.PAPI?.skor_maks ?? 9);
  protected readonly menitPengaman = computed(() => Math.round((this.ketentuan()?.PAPI?.batas_pengaman_detik ?? 1800) / 60));
  protected readonly kecocokan = labelKecocokan;
  protected readonly teksPapi = teksKeadaanPapi;
  protected readonly durasi = formatDurasi;
  protected readonly legenda = computed(() => legendaKategoriPapi(this.ketentuan()));

  /** Kecocokan: "Leadership role (L)". */
  protected namaDim(kode: string): string {
    return namaDenganKode(kode, this.namaDimensi());
  }

  /** Tabel 20 dimensi: "L - Leadership role". */
  protected kodeNama(kode: string): string {
    return kodeDenganNama(kode, this.namaDimensi());
  }

  protected readonly sjt = computed(() => this.peserta().tes.find((t) => t.jenis_tes === 'SJT') ?? null);
  protected readonly teksSjt = teksKeadaanSjt;
  protected readonly persen = persenSjt;
  protected readonly sjtKeadaan = keadaanSjt;

  protected namaKomp(kode: string): string {
    return namaKompetensiSjt(kode, this.ketentuan());
  }

  protected papiKeadaan(t: BarisHasil): KeadaanPapi {
    return keadaanPapi(t, this.ketentuan());
  }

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
