import { Component, computed, input, signal } from '@angular/core';
import { UKURAN_GRAFIK, skalaGrafik } from './admin-alat';
import type { Interval } from './admin-model';

/**
 * Grafik garis 22 interval Koran (dikerjakan, benar, salah), SVG tanpa pustaka. Hanya untuk admin HC.
 * Disertai tabel 22 interval yang bisa dibuka, supaya angkanya bisa dibaca persis.
 */
/** Satu warna untuk layar dan Cetak PDF (D-36 no. 3); semuanya minimal 3:1 terhadap putih. */
export const WARNA_GRAFIK = { dikerjakan: '#003C71', benar: '#3E8A63', salah: '#B4493F' } as const;

@Component({
  selector: 'app-grafik-interval',
  template: `
    @let w = warna;
    @let s = skala();
    @if (gaya() === 'cetak') {
      <!-- Review dan Cetak PDF (prototipe v54 HcLaporan, HcCetakOperator): garis tanpa titik, label sumbu tiap 3 interval, legenda di bawah. -->
      <svg viewBox="0 0 760 260" class="grafik grafik-cetak" role="img"
           [attr.aria-label]="'Grafik jumlah dikerjakan, benar, dan salah per ' + detik() + ' detik'">
        @for (g of s.gridY; track g.label) {
          <line x1="44" x2="744" [attr.y1]="g.y" [attr.y2]="g.y" stroke="#DCE4ED" />
          <text x="36" [attr.y]="g.y + 4" text-anchor="end" font-size="11" fill="#64748B">{{ g.label }}</text>
        }
        @for (x of s.x; track $index) {
          @if ($index % 3 === 0 || $index === s.x.length - 1) {
            <text [attr.x]="x" [attr.y]="s.dasarY + 18" text-anchor="middle" font-size="10" fill="#64748B">{{ $index + 1 }}</text>
          }
        }
        <polyline [attr.points]="s.garis.dikerjakan" fill="none" [attr.stroke]="w.dikerjakan" stroke-width="2.5" />
        <polyline [attr.points]="s.garis.benar" fill="none" [attr.stroke]="w.benar" stroke-width="2.5" />
        <polyline [attr.points]="s.garis.salah" fill="none" [attr.stroke]="w.salah" stroke-width="2.5" />
        <text x="394" y="255" text-anchor="middle" font-size="11" fill="#64748B">Interval ke- (setiap {{ detik() }} detik)</text>
      </svg>
      <ul class="legenda-cetak">
        <li><b [style.color]="w.dikerjakan">━</b>&ngsp;Dikerjakan</li>
        <li><b [style.color]="w.benar">━</b>&ngsp;Benar</li>
        <li><b [style.color]="w.salah">━</b>&ngsp;Salah</li>
      </ul>
    } @else {
    <ul class="legenda-grafik">
      <li><span [style.background]="w.dikerjakan"></span>Dikerjakan</li>
      <li><span [style.background]="w.benar"></span>Benar</li>
      <li><span [style.background]="w.salah"></span>Salah</li>
    </ul>
    <svg viewBox="0 0 760 260" class="grafik" role="img"
         [attr.aria-label]="'Grafik ' + interval().length + ' interval: dikerjakan, benar, dan salah per ' + detik() + ' detik'">
      @for (g of s.gridY; track g.label) {
        <line x1="44" x2="744" [attr.y1]="g.y" [attr.y2]="g.y" stroke="#EAEEF3" />
        <text x="36" [attr.y]="g.y + 4" text-anchor="end" class="label-sumbu">{{ g.label }}</text>
      }
      @for (x of s.x; track $index) {
        <text [attr.x]="x" [attr.y]="s.dasarY + 18" text-anchor="middle" class="label-sumbu">{{ $index + 1 }}</text>
      }
      <text x="394" y="256" text-anchor="middle" class="label-sumbu">Interval ke- (setiap {{ detik() }} detik, total {{ interval().length }})</text>
      <polyline [attr.points]="s.garis.dikerjakan" fill="none" [attr.stroke]="w.dikerjakan" stroke-width="2" />
      <polyline [attr.points]="s.garis.benar" fill="none" [attr.stroke]="w.benar" stroke-width="2" />
      <polyline [attr.points]="s.garis.salah" fill="none" [attr.stroke]="w.salah" stroke-width="2" />
      @for (t of s.titik.dikerjakan; track $index) {
        <circle [attr.cx]="t.x" [attr.cy]="t.y" r="3" [attr.fill]="w.dikerjakan"><title>Interval {{ $index + 1 }}: dikerjakan {{ interval()[$index].dikerjakan }}</title></circle>
      }
      @for (t of s.titik.benar; track $index) {
        <circle [attr.cx]="t.x" [attr.cy]="t.y" r="3" [attr.fill]="w.benar"><title>Interval {{ $index + 1 }}: benar {{ interval()[$index].benar }}</title></circle>
      }
      @for (t of s.titik.salah; track $index) {
        <circle [attr.cx]="t.x" [attr.cy]="t.y" r="3" [attr.fill]="w.salah"><title>Interval {{ $index + 1 }}: salah {{ interval()[$index].salah }}</title></circle>
      }
    </svg>
    }

    @if (denganTabel()) {
      <button type="button" class="tombol-tautan" (click)="tabelTerbuka.set(!tabelTerbuka())" [attr.aria-expanded]="tabelTerbuka()">
        {{ tabelTerbuka() ? '▾' : '▸' }} Lihat tabel {{ interval().length }} interval
      </button>
    }
    @if (denganTabel() && tabelTerbuka()) {
      <div class="tabel-gulir">
        <table class="tabel tabel-rapat">
          <thead><tr><th>Interval</th><th>Detik</th><th>Dikerjakan</th><th>Benar</th><th>Salah</th></tr></thead>
          <tbody>
            @for (iv of interval(); track $index) {
              <tr><td>{{ $index + 1 }}</td><td>{{ $index * detik() }}–{{ ($index + 1) * detik() }}</td>
                <td>{{ iv.dikerjakan }}</td><td>{{ iv.benar }}</td><td>{{ iv.salah }}</td></tr>
            }
            <tr class="baris-jumlah"><td colspan="2">Jumlah</td><td>{{ jumlah().dikerjakan }}</td><td>{{ jumlah().benar }}</td><td>{{ jumlah().salah }}</td></tr>
          </tbody>
        </table>
      </div>
    }
  `,
})
export class GrafikInterval {
  readonly interval = input.required<Interval[]>();
  /** Panjang interval (detik) dari server, sesuai interval_detik di skoring.json. */
  readonly detik = input.required<number>();
  /** false di Laporan Peserta: grafik saja. */
  readonly denganTabel = input(true);
  /** 'cetak' = gaya prototipe v54 untuk Review dan Cetak PDF: tanpa titik, label tiap 3 interval, legenda di bawah. */
  readonly gaya = input<'layar' | 'cetak'>('layar');
  // Cetak: garis atas grafik di y=40 seperti prototipe (layar y=16).
  protected readonly skala = computed(() =>
    skalaGrafik(this.interval(), this.gaya() === 'cetak' ? { ...UKURAN_GRAFIK, atas: 40 } : UKURAN_GRAFIK),
  );
  protected readonly warna = WARNA_GRAFIK;
  protected readonly tabelTerbuka = signal(false);
  protected readonly jumlah = computed(() =>
    this.interval().reduce((a, x) => ({ dikerjakan: a.dikerjakan + x.dikerjakan, benar: a.benar + x.benar, salah: a.salah + x.salah }), {
      dikerjakan: 0,
      benar: 0,
      salah: 0,
    }),
  );
}
