import { Component, computed, input } from '@angular/core';
import { LABEL_TES_SINGKAT, aspekKraepelin, formatTanggal, labelLevel, type AspekTampil } from './admin-alat';
import type { PesertaHasil } from './admin-model';
import { GrafikInterval } from './grafik-interval';

/**
 * Laporan Peserta untuk Cetak PDF (B-13), mengikuti prototipe v54 HcCetakOperator dan template Contoh Laporan HC:
 * judul, identitas (Nama Kandidat, Level, Sesi, Tanggal), Analisa Tes Kinerja (4 aspek Kraepelin + grafik per interval),
 * Analisa Tes TIU (D-20, menjawab K-11), lalu Catatan HC/Area Pengembangan. Bagian Papikostik dan SJT ditambah di B-08/B-10.
 *
 * Highlight merah (baris skor 1-2) hanya di sini, tidak di UI (K-21). Nama perusahaan hanya muncul di hasil cetak,
 * tidak di pratinjau layar (keputusan pemilik proyek 8 Desember, D-21). Tanpa kunci jawaban. Hanya untuk admin HC.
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
                <tr [class.flag]="rendah(a.skor)">
                  <td><b>{{ a.nama }} Kerja</b></td>
                  <td>{{ a.skor ?? '—' }}</td>
                  <td [class.flagc]="rendah(a.skor)">{{ a.kategori ?? a.ket ?? '—' }}</td>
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
                <tr [class.flag]="rendah(t.skor_akhir)">
                  <td><b>{{ labelTes[t.jenis_tes] }}</b></td>
                  <td>{{ t.skor_akhir ?? '—' }}</td>
                  <td [class.flagc]="rendah(t.skor_akhir)">{{ t.kategori ?? 'Belum dihitung' }}</td>
                </tr>
              }
            </tbody>
          </table>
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

  /** Kurang / Kurang Sekali (skor 1-2) diberi highlight di PDF. */
  protected rendah(skor: number | null): boolean {
    return skor !== null && skor <= 2;
  }
}
