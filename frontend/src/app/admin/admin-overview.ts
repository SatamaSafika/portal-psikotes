import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Catatan } from '../bersama/catatan';
import { pesanGalat, statusGalat } from '../core/api.service';
import { Ikon } from '../core/ikon';
import { LABEL_TES } from '../core/model';
import { formatHariTanggal, jamTitik, persenKuota, skalaGantt, statusPerSesi, urutJadwal } from './admin-alat';
import { ApiAdmin } from './admin-api.service';
import type { Ringkasan, StatusJadwal } from './admin-model';

const LABEL_STATUS: Record<StatusJadwal, string> = { BELUM_MULAI: 'Belum mulai', BERJALAN: 'Berjalan', SELESAI: 'Selesai' };
/** Warna status STYLE_UI (Berjalan, Selesai). Belum mulai abu netral (disetujui pemilik proyek 8 Desember, B-15). */
const WARNA_STATUS: Record<StatusJadwal, string> = { BERJALAN: '#397DB6', SELESAI: '#65A77D', BELUM_MULAI: '#C9D4E1' };
const URUT_STATUS: StatusJadwal[] = ['BERJALAN', 'SELESAI', 'BELUM_MULAI'];

/**
 * Overview (prototipe v54 HcOverview, B-15): hero Ringkasan dengan tiga KPI (dihitung per orang), gantt jadwal hari ini
 * per tes, donut status per sesi, dan tabel Sesi hari ini. Tanggal, status, dan angka mengikuti jam server; diperbarui
 * tiap menit. Hanya angka, nama sesi, dan jam: tanpa nama atau email peserta.
 *
 * Penanganan galat (pelajaran kritik pak Kundang): 401 = sesi login habis, pembaruan berhenti dan pindah ke Masuk;
 * galat lain saat memperbarui tidak menghapus data terakhir, tetapi diberi keterangan jujur dan dicoba lagi otomatis.
 */
@Component({
  selector: 'app-admin-overview',
  imports: [Ikon, Catatan],
  template: `
    @let d = data();
    <section class="ov-hero" aria-labelledby="judul-ringkasan">
      <div class="ov-hero-judul">
        <span class="ov-eyebrow">Dashboard HC</span>
        <h1 id="judul-ringkasan">Ringkasan</h1>
        <div class="ov-sub">{{ hariIni() }}</div>
      </div>
      @if (status().BERJALAN > 0) {
        <span class="ov-live"><i aria-hidden="true"></i>{{ status().BERJALAN }} sesi berjalan</span>
      }
      <div class="ov-kpis">
        <div class="ov-kpi">
          <span class="ov-ki ov-ki-panas"><app-ikon nama="clock" [ukuran]="22" /></span>
          <div><span class="ov-kl">Sedang mengerjakan</span>&ngsp;<strong class="ov-kv">{{ d?.sedang_mengerjakan ?? '–' }}</strong></div>
        </div>
        <div class="ov-kpi">
          <span class="ov-ki ov-ki-selesai"><app-ikon nama="circle-check-big" [ukuran]="22" /></span>
          <div><span class="ov-kl">Selesai hari ini</span>&ngsp;<strong class="ov-kv">{{ d?.selesai_hari_ini ?? '–' }}</strong></div>
        </div>
        <div class="ov-kpi">
          <span class="ov-ki ov-ki-total"><app-ikon nama="chart-column" [ukuran]="22" /></span>
          <div><span class="ov-kl">Total selesai</span>&ngsp;<strong class="ov-kv">{{ d?.total_selesai ?? '–' }}</strong></div>
        </div>
      </div>
    </section>

    @if (galat(); as g) {
      <div class="kotak-galat ov-galat" role="alert">
        <span>{{ g }}</span>
        <button type="button" class="tombol-tautan" (click)="muat()">Coba lagi</button>
      </div>
    } @else if (gagalPerbarui(); as w) {
      <div class="kotak-peringatan" role="status">Gagal memperbarui. Data terakhir pukul {{ w }}, dicoba lagi otomatis.</div>
    }

    @if (d) {
      <div class="ov-baris">
        <section class="kartu ov-kartu" aria-labelledby="judul-jadwal">
          <div class="ov-h">
            <h2 id="judul-jadwal" class="ov-judul">Jadwal sesi hari ini</h2>
            @if (gantt(); as g) { <small>{{ g.tick[0] }} sampai {{ g.tick[g.tick.length - 1] }}</small> }
          </div>
          @if (gantt(); as g) {
            <div class="ov-gantt" [style.--ov-kolom]="'calc(100% / ' + (g.tick.length - 1) + ')'">
              <div class="ov-g-sumbu" aria-hidden="true">
                <span></span>
                <div class="ov-g-tick">@for (t of g.tick; track t) { <span>{{ t }}</span> }</div>
              </div>
              @for (j of jadwal(); track j.sesi_id + j.jenis_tes; let i = $index) {
                <div class="ov-g-baris">
                  <div class="ov-g-nama" [attr.title]="j.nama_sesi">{{ j.nama_sesi }}&ngsp;<small>{{ label[j.jenis_tes] }}</small></div>
                  <div class="ov-g-lintasan">
                    <div class="ov-g-bar" [attr.data-status]="j.status" [style.left.%]="g.bar[i].kiri" [style.width.%]="g.bar[i].lebar"
                         [attr.title]="j.nama_sesi + ': ' + waktu(j.waktu_buka, j.waktu_tutup) + ' · ' + labelStatus[j.status]"
                         [attr.aria-label]="j.nama_sesi + ', ' + label[j.jenis_tes] + ': ' + waktu(j.waktu_buka, j.waktu_tutup) + ', ' + labelStatus[j.status]">
                      <span class="ov-g-jam">{{ waktu(j.waktu_buka, j.waktu_tutup) }}</span>
                    </div>
                  </div>
                </div>
              }
            </div>
            <ul class="ov-legenda">
              @for (s of legendaGantt(); track s) {
                <li><i [style.background]="warna[s]"></i>{{ labelStatus[s] }}</li>
              }
            </ul>
          } @else {
            <p class="teks-redup">Tidak ada jadwal tes hari ini.</p>
          }
        </section>

        <section class="kartu ov-kartu" aria-labelledby="judul-status">
          <div class="ov-h">
            <h2 id="judul-status" class="ov-judul">Status sesi</h2>
            <small>{{ status().total }} sesi hari ini</small>
          </div>
          <div class="ov-donut-w">
            <svg class="ov-donut" viewBox="0 0 42 42" role="img" [attr.aria-label]="uraianDonut()">
              <circle cx="21" cy="21" r="15.915" stroke="#E8EEF0" />
              @for (s of segmen(); track s.status) {
                <circle class="ov-seg" cx="21" cy="21" r="15.915" [attr.stroke]="warna[s.status]"
                        [attr.stroke-dasharray]="s.panjang + ' ' + (100 - s.panjang)" [attr.stroke-dashoffset]="s.offset" />
              }
              <text x="21" y="21" text-anchor="middle" font-size="9" font-weight="800" fill="#12263F">{{ status().total }}</text>
              <text x="21" y="27" text-anchor="middle" font-size="3.4" fill="#64748B">sesi</text>
            </svg>
            <ul class="ov-dl">
              @for (s of legendaDonut(); track s) {
                <li><i [style.background]="warna[s]"></i>{{ labelStatus[s] }}&ngsp;<b>{{ status()[s] }}</b></li>
              }
            </ul>
          </div>
        </section>
      </div>

      <section class="kartu ov-kartu" aria-labelledby="judul-sesi">
        <div class="ov-h"><h2 id="judul-sesi" class="ov-judul">Sesi hari ini</h2></div>
        <div class="tabel-gulir">
          <table class="tabel ov-tabel">
            <thead><tr><th>Nama sesi</th><th>Mode</th><th>Jenis tes</th><th>Jumlah peserta</th><th>Waktu</th><th>Status</th></tr></thead>
            <tbody>
              @for (j of jadwal(); track j.sesi_id + j.jenis_tes) {
                <tr>
                  <td><span class="ov-nama-sesi">{{ j.nama_sesi }}</span></td>
                  <td class="ov-mode">{{ j.mode === 'KELOMPOK' ? 'Serentak' : 'Individu' }}</td>
                  <td><span class="ov-tag">{{ label[j.jenis_tes] }}</span></td>
                  <td>
                    @if (j.mode === 'KELOMPOK' && j.kuota) {
                      <div class="ov-kuota">
                        <b>{{ j.jumlah_peserta }} dari {{ j.kuota }}</b>
                        <div class="ov-kuota-bar" role="progressbar" aria-label="Peserta masuk" aria-valuemin="0"
                             [attr.aria-valuemax]="j.kuota" [attr.aria-valuenow]="j.jumlah_peserta">
                          <span [style.width.%]="persenKuota(j.jumlah_peserta, j.kuota)"></span>
                        </div>
                        &ngsp;<small>kuota {{ j.kuota }} peserta</small>
                      </div>
                    } @else {
                      <b>{{ j.jumlah_peserta }}</b>
                    }
                  </td>
                  <td class="ov-waktu">{{ waktu(j.waktu_buka, j.waktu_tutup) }}</td>
                  <td><span class="ov-status" [attr.data-status]="j.status">{{ labelStatus[j.status] }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="teks-redup">Tidak ada jadwal tes hari ini.</td></tr>
              }
            </tbody>
          </table>
        </div>
        <app-catatan class="catatan-bawah">
          Angka dihitung per orang. Sedang mengerjakan: timer tes masih berjalan. Selesai hari ini: jawaban terkirim hari ini.
          Total selesai: semua data yang masih tersimpan (data peserta dihapus 4 bulan setelah tanggal tes).
          Jadwal dan tabel satu baris per tes; Status sesi dihitung per sesi (Selesai bila semua tesnya selesai).
          Sesi serentak: jumlah peserta = yang sudah masuk dari kuota. Jadwal dan status mengikuti jam server dan diperbarui tiap menit.
        </app-catatan>
      </section>
    }
  `,
})
export class AdminOverview implements OnInit, OnDestroy {
  private readonly api = inject(ApiAdmin);
  private readonly router = inject(Router);
  protected readonly data = signal<Ringkasan | null>(null);
  /** Galat saat belum ada data sama sekali. */
  protected readonly galat = signal('');
  /** Jam (HH.MM) data terakhir yang berhasil dimuat, bila pembaruan terakhir gagal. */
  protected readonly gagalPerbarui = signal<string | null>(null);
  private terakhirBerhasil = '';
  protected readonly label = LABEL_TES;
  protected readonly labelStatus = LABEL_STATUS;
  protected readonly warna = WARNA_STATUS;
  private pewaktu: ReturnType<typeof setInterval> | null = null;

  /** Tanggal dari server; sebelum data pertama (atau server lama) memakai jam browser. */
  protected readonly hariIni = computed(() => {
    const t = this.data()?.tanggal_server;
    if (t) return formatHariTanggal(t);
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  });
  protected readonly jadwal = computed(() => urutJadwal(this.data()?.jadwal_hari_ini ?? []));
  protected readonly gantt = computed(() => skalaGantt(this.jadwal()));
  protected readonly status = computed(() => statusPerSesi(this.jadwal()));
  /** Legenda gantt (per tes) dan donut (per sesi): Berjalan dan Selesai selalu (prototipe); Belum mulai hanya bila ada. */
  protected readonly legendaGantt = computed<StatusJadwal[]>(() =>
    URUT_STATUS.filter((s) => s !== 'BELUM_MULAI' || this.jadwal().some((j) => j.status === 'BELUM_MULAI')),
  );
  protected readonly legendaDonut = computed<StatusJadwal[]>(() =>
    URUT_STATUS.filter((s) => s !== 'BELUM_MULAI' || this.status().BELUM_MULAI > 0),
  );
  /** Segmen donut (keliling 100), mulai dari atas searah jarum jam, celah kecil antarsegmen bila lebih dari satu. */
  protected readonly segmen = computed(() => {
    const st = this.status();
    if (st.total === 0) return [];
    const ada = URUT_STATUS.filter((s) => st[s] > 0);
    const celah = ada.length > 1 ? 2 : 0;
    let mulai = 0;
    return ada.map((s) => {
      const persen = (st[s] / st.total) * 100;
      const seg = { status: s, panjang: +Math.max(0.5, persen - celah).toFixed(2), offset: +(25 - mulai).toFixed(2) };
      mulai += persen;
      return seg;
    });
  });
  protected readonly uraianDonut = computed(() => {
    const st = this.status();
    if (st.total === 0) return 'Tidak ada sesi hari ini';
    return URUT_STATUS.filter((s) => st[s] > 0)
      .map((s) => `${st[s]} sesi ${LABEL_STATUS[s].toLowerCase()}`)
      .join(', ');
  });

  ngOnInit(): void {
    void this.muat();
    this.pewaktu = setInterval(() => void this.muat(), 60_000);
  }

  ngOnDestroy(): void {
    this.hentikan();
  }

  private hentikan(): void {
    if (this.pewaktu !== null) clearInterval(this.pewaktu);
    this.pewaktu = null;
  }

  protected async muat(): Promise<void> {
    try {
      this.data.set(await this.api.ringkasan());
      this.terakhirBerhasil = jamSekarang();
      this.galat.set('');
      this.gagalPerbarui.set(null);
    } catch (galat) {
      if (statusGalat(galat) === 401) {
        // Sesi login habis: jangan terus mengulang; kembali ke Masuk.
        this.hentikan();
        void this.router.navigateByUrl('/admin/masuk');
        return;
      }
      if (this.data()) this.gagalPerbarui.set(this.terakhirBerhasil);
      else this.galat.set(pesanGalat(galat));
    }
  }

  protected waktu(buka: string, tutup: string): string {
    return `${jamTitik(buka)} - ${jamTitik(tutup)}`;
  }

  protected readonly persenKuota = persenKuota;
}

function jamSekarang(): string {
  const w = new Date();
  return `${String(w.getHours()).padStart(2, '0')}.${String(w.getMinutes()).padStart(2, '0')}`;
}
