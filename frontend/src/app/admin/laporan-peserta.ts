import { Component, computed, input } from '@angular/core';
import {
  LABEL_TES_SINGKAT,
  TEKS_NORMA_HILANG,
  aspekKraepelin,
  aspekKraepelinDitandai,
  deskripsiKeputusanSjt,
  dimensiPapiLaporan,
  formatDurasi,
  formatTanggal,
  kecocokanPapiLaporan,
  keadaanPapi,
  keadaanSjt,
  kompetensiSjtLaporan,
  labelKecocokan,
  labelLevel,
  persenSjt,
  teksKeadaanPapi,
  teksKeadaanSjt,
  teksKetentuanPapi,
  tiuDitandai,
  type AspekTampil,
  type BarisDimensiPapi,
  type BarisKecocokanPapi,
  type BarisKompetensiSjt,
} from './admin-alat';
import type { KetentuanTes, NormaPapi, NormaSjt, PesertaHasil } from './admin-model';
import { GrafikInterval } from './grafik-interval';

/**
 * Laporan Peserta untuk Cetak PDF (B-13), mengikuti prototipe v54 HcCetakOperator dan template Contoh Laporan HC:
 * judul, identitas (Nama Kandidat, Level, Sesi, Tanggal), Analisa Tes Kinerja (4 aspek Kraepelin + grafik per interval),
 * Analisa Tes TIU (D-20, menjawab K-11), Analisa Tes Gaya Kerja dan Analisis Kecocokan (Papikostik, B-08, D-31), lalu
 * Analisa Situational Judgement Test (SJT, B-10, prototipe v54 HcCetakSupervisor + kolom Definisi D-33), lalu
 * Catatan HC/Area Pengembangan.
 *
 * Highlight merah (baris skor 1-2, kategori Papikostik Rendah, kompetensi SJT Rendah) hanya di sini, tidak di UI (K-21). "Belum sesuai" tidak
 * disorot (D-31). Interpretasi, kesimpulan, dan definisi dimensi penentu dari norma server (rahasia, hanya PDF/Excel);
 * definisi kompetensi dan deskripsi hasil asesmen SJT dari norma SJT; teks yang tidak ada di norma ditulis "Teks norma tidak tersedia", tidak dikarang. Nama perusahaan hanya muncul di hasil
 * cetak, tidak di pratinjau layar (keputusan pemilik proyek 8 Desember, D-21). Tanpa kunci jawaban. Hanya untuk admin HC.
 */
@Component({
  selector: 'app-laporan-peserta',
  imports: [GrafikInterval],
  template: `
    @let p = peserta();
    <article class="laporan">
      <h2 class="laporan-judul">
        LAPORAN HASIL PSIKOTES SELEKSI
        <span class="laporan-perusahaan hanya-cetak">PT BAKRIE AUTOPARTS</span>
      </h2>

      <table class="laporan-identitas">
        <tbody>
          <tr><th scope="row">Nama Kandidat</th><td>: {{ p.nama }}</td></tr>
          <tr><th scope="row">Level</th><td>: {{ level() }}</td></tr>
          <tr><th scope="row">Departemen</th><td>: {{ p.departemen }}</td></tr>
          <tr><th scope="row">Sesi</th><td>: {{ p.nama_sesi }} · {{ p.mode === 'KELOMPOK' ? 'Serentak' : 'Individu' }}</td></tr>
          <tr><th scope="row">Tanggal</th><td>: {{ tanggal() }}</td></tr>
        </tbody>
      </table>

      @if (koran(); as k) {
        <section class="laporan-bagian">
          <h3>Analisa Tes Kinerja</h3>
          <table class="laporan-tabel">
            <thead><tr><th>Aspek Penilaian</th><th class="kol-skor">Skor</th><th>Kategori</th></tr></thead>
            <tbody>
              @for (a of aspek(); track a.nama) {
                <tr [class.flag]="aspekDitandai(a.skor)">
                  <td><b>{{ a.nama }} Kerja</b></td>
                  <td>{{ a.skor ?? '—' }}</td>
                  <td [class.flagc]="aspekDitandai(a.skor)">{{ a.kategori ?? a.ket ?? '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
          @if (k.ringkasan_interval; as iv) {
            <app-grafik-interval [interval]="iv" [detik]="intervalDetik()" [denganTabel]="false" gaya="cetak" />
          }
        </section>
      }

      @if (tiu().length > 0) {
        <section class="laporan-bagian">
          <h3>Analisa Tes TIU</h3>
          <table class="laporan-tabel">
            <thead><tr><th>Tes</th><th class="kol-skor">Skor</th><th>Kategori</th></tr></thead>
            <tbody>
              @for (t of tiu(); track t.ujian_id) {
                <tr [class.flag]="tiuDitandai(t.skor_akhir)">
                  <td><b>{{ labelTes[t.jenis_tes] }}</b></td>
                  <td>{{ t.skor_akhir ?? '—' }}</td>
                  <td [class.flagc]="tiuDitandai(t.skor_akhir)">{{ t.kategori ?? 'Belum dihitung' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      }

      @if (keadaan(); as s) {
        <section class="laporan-bagian laporan-papi">
          <h3>Analisa Tes Gaya Kerja</h3>
          @if (s.jenis === 'valid') {
            @if (!norma()) {
              <p class="laporan-keterangan">Norma Papikostik belum dimuat, jadi interpretasi dan kesimpulan tidak dapat ditampilkan.</p>
            }
            <table class="laporan-tabel tabel-papi">
              <thead>
                <tr><th>Dimensi</th><th class="kol-skor">Skor</th><th class="kol-kategori">Kategori</th><th>Interpretasi</th><th>Kesimpulan</th></tr>
              </thead>
              <tbody>
                @for (d of dimensi(); track d.kode) {
                  <tr [class.flag]="d.kategori === 'Rendah'">
                    <td class="kol-teks"><b>{{ d.nama ?? d.kode }}</b> ({{ d.kode }})</td>
                    <td>{{ d.skor }}</td>
                    <td [class.flagc]="d.kategori === 'Rendah'">{{ d.kategori }}</td>
                    <td class="kol-teks">{{ d.interpretasi ?? teksHilang }}</td>
                    <td class="kol-teks">{{ d.kesimpulan ?? teksHilang }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <table class="laporan-tabel tabel-durasi">
              <tbody>
                <tr>
                  <th scope="row">Durasi pengerjaan</th><td>{{ durasi(s.rinci.durasi_detik) }}</td>
                  <th scope="row">Anjuran</th><td>{{ durasi(s.rinci.anjuran_detik) }}</td>
                  <th scope="row">Kelebihan waktu</th><td>{{ durasi(s.rinci.kelebihan_detik) }}</td>
                </tr>
              </tbody>
            </table>
          } @else {
            <p class="laporan-keterangan">{{ teksKeadaan(s) }}. Skor dan interpretasi tidak tersedia.</p>
          }
        </section>

        @if (s.jenis === 'valid') {
          <section class="laporan-bagian laporan-kecocokan">
            <h3>Analisis Kecocokan Gaya Kerja dengan Jabatan</h3>
            @if (kecocokan().length === 0) {
              <p class="laporan-keterangan">Level {{ level() }} tidak memiliki ketentuan kecocokan gaya kerja.</p>
            } @else {
              <table class="laporan-tabel tabel-kecocokan">
                <thead>
                  <tr><th>Level</th><th>Dimensi Penentu</th><th>Ketentuan</th><th class="kol-skor">Proporsi</th><th>Hasil</th></tr>
                </thead>
                <tbody>
                  @for (c of kecocokan(); track c.dimensi; let pertama = $first) {
                    <tr>
                      @if (pertama) {
                        <td [attr.rowspan]="kecocokan().length"><b>{{ level() }}</b></td>
                      }
                      <td class="kol-teks">
                        <b>{{ c.nama ?? c.dimensi }}</b> ({{ c.dimensi }})
                        <div class="definisi-penentu">{{ c.definisi ?? teksHilang }}</div>
                      </td>
                      <td>{{ ketentuanPapi(c) }}</td>
                      <td>{{ c.proporsi_persen }}%</td>
                      <td>{{ labelKecocokan(c.sesuai) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </section>
        }
      }

      @if (keadaanSjt(); as s) {
        <!--
          Prototipe v54 HcCetakSupervisor: Kompetensi │ Persentase Kompetensi │ Kategori │ Nilai Akhir │ Keputusan Akhir │
          Deskripsi Hasil Asesmen (tiga kolom terakhir digabung). Kolom Definisi (sesuai kategori peserta) ditambah sesudah
          Kategori (D-33 no. 1). Kompetensi Rendah disorot (K-45); keputusan "Tidak Direkomendasikan" tidak disorot.
        -->
        <section class="laporan-bagian laporan-sjt">
          <h3>Analisa Situational Judgement Test (SJT)</h3>
          @if (s.jenis === 'valid') {
            @if (!normaSjt()) {
              <p class="laporan-keterangan">Norma SJT belum dimuat, jadi definisi dan deskripsi hasil asesmen tidak dapat ditampilkan.</p>
            }
            <table class="laporan-tabel tabel-sjt">
              <thead>
                <tr>
                  <th>Kompetensi</th><th class="kol-persen">Persentase Kompetensi</th><th class="kol-kategori">Kategori</th><th>Definisi</th>
                  <th class="kol-persen">Nilai Akhir</th><th class="kol-keputusan">Keputusan Akhir</th><th>Deskripsi Hasil Asesmen</th>
                </tr>
              </thead>
              <tbody>
                @for (c of kompetensiSjt(); track c.kode; let pertama = $first) {
                  <tr [class.flag]="c.rendah">
                    <td class="kol-teks"><b>{{ c.nama }}</b></td>
                    <td>{{ persen(c.persen, 1) }}</td>
                    <td [class.flagc]="c.rendah">{{ c.kategori }}</td>
                    <td class="kol-teks">{{ c.definisi ?? teksHilang }}</td>
                    @if (pertama) {
                      <td class="sel-gabung" [attr.rowspan]="kompetensiSjt().length"><b>{{ persen(s.rinci.nilai_akhir, 2) }}</b></td>
                      <td class="sel-gabung" [attr.rowspan]="kompetensiSjt().length"><b>{{ s.rinci.keputusan }}</b></td>
                      <td class="sel-gabung kol-teks" [attr.rowspan]="kompetensiSjt().length">{{ deskripsiSjt() ?? teksHilang }}</td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <p class="laporan-keterangan">{{ teksSjt(s) }}. Skor dan interpretasi tidak tersedia.</p>
          }
        </section>
      }

      <table class="laporan-catatan">
        <tbody>
          <tr>
            <td>
              <b>Catatan HC/Area Pengembangan</b>
              <div class="laporan-catatan-isi">{{ catatan().trim() }}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  `,
})
export class LaporanPeserta {
  readonly peserta = input.required<PesertaHasil>();
  readonly intervalDetik = input.required<number>();
  /** Catatan HC (draf bila ada, selain itu yang tersimpan). Kosong = kotak kosong untuk ditulis tangan. */
  readonly catatan = input('');
  /** Norma Papikostik (dimuat halaman Hasil sebelum mencetak); null = belum dimuat atau peserta tanpa Papikostik valid. */
  readonly norma = input<NormaPapi | null>(null);
  /** Norma SJT (dimuat halaman Hasil sebelum mencetak); null = belum dimuat atau peserta tanpa SJT valid. */
  readonly normaSjt = input<NormaSjt | null>(null);
  /** Ketentuan tes dari server, untuk jumlah nomor Papikostik "Tidak selesai (74/90)". */
  readonly ketentuan = input<KetentuanTes | null>(null);

  protected readonly labelTes = LABEL_TES_SINGKAT;
  protected readonly level = computed(() => labelLevel(this.peserta().level));
  protected readonly tanggal = computed(() => this.peserta().tanggal.map(formatTanggal).join(', '));
  protected readonly koran = computed(() => this.peserta().tes.find((t) => t.jenis_tes === 'KORAN') ?? null);
  protected readonly aspek = computed<AspekTampil[]>(() => {
    const k = this.koran();
    return k ? aspekKraepelin(k) : [];
  });
  /** TIU yang diikuti, urut baku (tes peserta sudah urut baku). */
  protected readonly tiu = computed(() => this.peserta().tes.filter((t) => t.jenis_tes === 'TIU5' || t.jenis_tes === 'TIU6'));

  /** Keadaan Papikostik peserta; null bila tidak mengikuti Papikostik. */
  protected readonly keadaan = computed(() => {
    const t = this.peserta().tes.find((x) => x.jenis_tes === 'PAPI');
    return t ? keadaanPapi(t, this.ketentuan()) : null;
  });
  protected readonly dimensi = computed<BarisDimensiPapi[]>(() => {
    const s = this.keadaan();
    return s?.jenis === 'valid' ? dimensiPapiLaporan(s.rinci, this.norma()) : [];
  });
  protected readonly kecocokan = computed<BarisKecocokanPapi[]>(() => {
    const s = this.keadaan();
    return s?.jenis === 'valid' ? kecocokanPapiLaporan(s.rinci, this.peserta().level, this.norma()) : [];
  });
  /** Keadaan SJT peserta; null bila tidak mengikuti SJT. */
  protected readonly keadaanSjt = computed(() => {
    const t = this.peserta().tes.find((x) => x.jenis_tes === 'SJT');
    return t ? keadaanSjt(t) : null;
  });
  protected readonly kompetensiSjt = computed<BarisKompetensiSjt[]>(() => {
    const s = this.keadaanSjt();
    return s?.jenis === 'valid' ? kompetensiSjtLaporan(s.rinci, this.normaSjt(), this.ketentuan()) : [];
  });
  protected readonly deskripsiSjt = computed(() => {
    const s = this.keadaanSjt();
    return s?.jenis === 'valid' ? deskripsiKeputusanSjt(s.rinci.keputusan, this.normaSjt()) : null;
  });
  protected readonly persen = persenSjt;
  protected readonly teksSjt = teksKeadaanSjt;
  protected readonly teksHilang = TEKS_NORMA_HILANG;
  protected readonly teksKeadaan = teksKeadaanPapi;
  protected readonly durasi = formatDurasi;
  protected readonly ketentuanPapi = teksKetentuanPapi;
  protected readonly labelKecocokan = labelKecocokan;

  /** Highlight PDF: aspek Kraepelin skor 1-2, TIU hanya skor 1 (aturan di admin-alat). */
  protected readonly aspekDitandai = aspekKraepelinDitandai;
  protected readonly tiuDitandai = tiuDitandai;
}
