// Overview prototipe v54 HcOverview (B-15). Data DUMMY.
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AdminOverview } from './admin-overview';
import type { Ringkasan } from './admin-model';

const RINGKASAN: Ringkasan = {
  tanggal_server: '2026-12-08',
  total_selesai: 214,
  selesai_hari_ini: 18,
  sedang_mengerjakan: 7,
  jadwal_hari_ini: [
    { sesi_id: 1, nama_sesi: 'Sesi Uji A', jenis_tes: 'TIU5', mode: 'INDIVIDU', jumlah_peserta: 3, kuota: null, waktu_buka: '09:00', waktu_tutup: '10:00', status: 'BELUM_MULAI' },
    { sesi_id: 1, nama_sesi: 'Sesi Uji A', jenis_tes: 'KORAN', mode: 'INDIVIDU', jumlah_peserta: 3, kuota: null, waktu_buka: '08:00', waktu_tutup: '09:00', status: 'BERJALAN' },
    { sesi_id: 2, nama_sesi: 'Sesi Serentak', jenis_tes: 'TIU6', mode: 'KELOMPOK', jumlah_peserta: 6, kuota: 40, waktu_buka: '07:00', waktu_tutup: '08:00', status: 'SELESAI' },
  ],
};

describe('Overview: prototipe v54 (B-15)', () => {
  let fixture: ComponentFixture<AdminOverview>;
  let http: HttpTestingController;

  async function buka(): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminOverview);
    fixture.detectChanges();
  }

  async function segarkan(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const semua = (sel: string): string[] => [...akar().querySelectorAll(sel)].map(teks);
  const muat = (): Promise<void> => (fixture.componentInstance as unknown as { muat(): Promise<void> }).muat();

  it('hero: tanggal server, badge sesi berjalan, tiga KPI', async () => {
    await buka();
    http.expectOne('/api/admin/ringkasan').flush(RINGKASAN);
    await segarkan();
    expect(teks(akar().querySelector('.ov-hero h1'))).toBe('Ringkasan');
    expect(teks(akar().querySelector('.ov-sub'))).toBe('Selasa, 8 Desember 2026');
    // Sesi Uji A: Koran berjalan, TIU 5 belum mulai = 1 sesi berjalan.
    expect(teks(akar().querySelector('.ov-live'))).toBe('1 sesi berjalan');
    expect(semua('.ov-kpi')).toEqual(['Sedang mengerjakan 7', 'Selesai hari ini 18', 'Total selesai 214']);
  });

  it('gantt per tes urut jam, sumbu per jam, legenda Belum mulai hanya bila ada', async () => {
    await buka();
    http.expectOne('/api/admin/ringkasan').flush(RINGKASAN);
    await segarkan();
    expect(teks(akar().querySelector('.ov-kartu .ov-h small'))).toBe('07.00 sampai 10.00');
    expect(semua('.ov-g-tick span')).toEqual(['07.00', '08.00', '09.00', '10.00']);
    expect(semua('.ov-g-nama')).toEqual(['Sesi Serentak TIU 6', 'Sesi Uji A Tes Koran / Kraepelin', 'Sesi Uji A TIU 5']);
    const bar = [...akar().querySelectorAll<HTMLElement>('.ov-g-bar')];
    expect(bar.map((b) => [teks(b), b.getAttribute('data-status'), b.style.left, b.style.width])).toEqual([
      ['07.00 - 08.00', 'SELESAI', '0%', '33.33%'],
      ['08.00 - 09.00', 'BERJALAN', '33.33%', '33.34%'],
      ['09.00 - 10.00', 'BELUM_MULAI', '66.67%', '33.33%'],
    ]);
    expect(semua('.ov-legenda li')).toEqual(['Berjalan', 'Selesai', 'Belum mulai']);
  });

  it('donut per sesi dan tabel Sesi hari ini (serentak n dari kuota)', async () => {
    await buka();
    http.expectOne('/api/admin/ringkasan').flush(RINGKASAN);
    await segarkan();
    const donut = akar().querySelector('.ov-donut')!;
    expect(donut.getAttribute('aria-label')).toBe('1 sesi berjalan, 1 sesi selesai');
    expect(donut.querySelectorAll('.ov-seg').length).toBe(2);
    expect(semua('.ov-dl li')).toEqual(['Berjalan 1', 'Selesai 1']);
    expect([...akar().querySelectorAll('.ov-tabel tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(teks))).toEqual([
      ['Sesi Serentak', 'Serentak', 'TIU 6', '6 dari 40 kuota 40 peserta', '07.00 - 08.00', 'Selesai'],
      ['Sesi Uji A', 'Individu', 'Tes Koran / Kraepelin', '3', '08.00 - 09.00', 'Berjalan'],
      ['Sesi Uji A', 'Individu', 'TIU 5', '3', '09.00 - 10.00', 'Belum mulai'],
    ]);
    expect(akar().querySelector('.ov-kuota-bar')!.getAttribute('aria-valuenow')).toBe('6');
    // Tanpa nama atau email peserta.
    expect(teks(akar())).not.toContain('@');
  });

  it('tanpa jadwal: keadaan kosong, tanpa badge berjalan, donut 0 sesi', async () => {
    await buka();
    http.expectOne('/api/admin/ringkasan').flush({ ...RINGKASAN, jadwal_hari_ini: [] });
    await segarkan();
    expect(akar().querySelector('.ov-live')).toBeNull();
    expect(akar().querySelector('.ov-gantt')).toBeNull();
    expect(semua('.ov-kartu p.teks-redup')).toEqual(['Tidak ada jadwal tes hari ini.']);
    expect(akar().querySelector('.ov-donut')!.getAttribute('aria-label')).toBe('Tidak ada sesi hari ini');
    expect(semua('.ov-dl li')).toEqual(['Berjalan 0', 'Selesai 0']);
  });

  it('gagal memperbarui: data terakhir tetap tampil dengan keterangan jujur; berhasil lagi menghapus keterangan', async () => {
    await buka();
    http.expectOne('/api/admin/ringkasan').flush(RINGKASAN);
    await segarkan();
    const proses = muat();
    http.expectOne('/api/admin/ringkasan').flush({ pesan: 'Gangguan' }, { status: 503, statusText: 'Service Unavailable' });
    await proses;
    await segarkan();
    expect(semua('.ov-kpi')[0]).toBe('Sedang mengerjakan 7');
    expect(teks(akar().querySelector('.kotak-peringatan'))).toMatch(/^Gagal memperbarui\. Data terakhir pukul \d\d\.\d\d, dicoba lagi otomatis\.$/);

    const lagi = muat();
    http.expectOne('/api/admin/ringkasan').flush(RINGKASAN);
    await lagi;
    await segarkan();
    expect(akar().querySelector('.kotak-peringatan')).toBeNull();
  });

  it('gagal pada muatan pertama: pesan galat dengan Coba lagi, tanpa angka palsu', async () => {
    await buka();
    http.expectOne('/api/admin/ringkasan').flush({ pesan: 'Gangguan' }, { status: 503, statusText: 'Service Unavailable' });
    await segarkan();
    expect(akar().querySelector('.ov-galat')).not.toBeNull();
    expect(semua('.ov-kv')).toEqual(['–', '–', '–']);
    akar().querySelector<HTMLButtonElement>('.ov-galat button')!.click();
    http.expectOne('/api/admin/ringkasan').flush(RINGKASAN);
    await segarkan();
    await segarkan();
    expect(akar().querySelector('.ov-galat')).toBeNull();
  });

  it('401 (sesi login habis): berhenti memperbarui dan pindah ke Masuk', async () => {
    vi.useFakeTimers();
    try {
      await buka();
      const pindah = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      http.expectOne('/api/admin/ringkasan').flush({ pesan: 'Belum login' }, { status: 401, statusText: 'Unauthorized' });
      await vi.waitFor(() => expect(pindah).toHaveBeenCalledWith('/admin/masuk'));
      // Tidak ada permintaan baru setelah satu menit.
      vi.advanceTimersByTime(60_000);
      http.expectNone('/api/admin/ringkasan');
    } finally {
      vi.useRealTimers();
    }
  });
});
