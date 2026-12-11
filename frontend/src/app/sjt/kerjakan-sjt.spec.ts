// Pengerjaan bentuk situasi (B-09, prototipe v54 layar 19). Data DUMMY, bukan soal asli.
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiPeserta } from '../core/api.service';
import type { InfoUjian, JawabanTersimpan } from '../core/model';
import { PengerjaanService } from '../core/pengerjaan.service';
import { KerjakanSjt } from './kerjakan-sjt';

const INFO: InfoUjian = {
  bentuk: 'situasi', tes: 'tes-3', level: 'foreman', nama: 'Peserta Uji', nama_sesi: 'Sesi Uji', status: 'BERJALAN',
  waktu_tutup: '2026-12-11T12:00:00', mulai_pada: '2026-12-11T09:00:00', batas_selesai: '2026-12-11T09:10:00',
  sisa_detik: 300, berjalan_ms: 300_000, durasi_detik: 600, jumlah_soal: 3, jumlah_nomor: 3, jumlah_halaman: null,
};
const SOAL = {
  soal: [1, 2, 3].map((nomor) => ({
    nomor,
    situasi: `Situasi dummy ${nomor}`,
    pilihan: ['A', 'B', 'C', 'D'].map((huruf) => ({ huruf, teks: `Tindakan dummy ${nomor}${huruf}` })),
  })),
};

describe('Pengerjaan situasi (B-09)', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let navigasi: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<KerjakanSjt>;
  let layanan: PengerjaanService;

  async function buka(tersimpan: JawabanTersimpan[] = [], info: InfoUjian = INFO): Promise<void> {
    api = {
      saya: vi.fn(async () => info),
      mulai: vi.fn(async () => info),
      soalSjt: vi.fn(async () => SOAL),
      jawaban: vi.fn(async () => ({ jawaban: tersimpan })),
      simpanJawaban: vi.fn(async () => undefined),
      kirim: vi.fn(async () => undefined),
    };
    navigasi = vi.fn(async () => true);
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiPeserta, useValue: api },
        { provide: Router, useValue: { navigate: navigasi, navigateByUrl: navigasi } },
      ],
    });
    layanan = TestBed.inject(PengerjaanService);
    await layanan.muatInfo();
    await layanan.siapkanPengerjaan();
    fixture = TestBed.createComponent(KerjakanSjt);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });
  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const opsi = (): HTMLButtonElement[] => [...akar().querySelectorAll<HTMLButtonElement>('.sjt-opsi')];
  const statusNav = (): (string | undefined)[] =>
    [...akar().querySelectorAll('.sjt-grid .nomor')].map((b) => ['saat-ini', 'dijawab', 'kosong'].find((c) => b.classList.contains(c)));
  const tombol = (label: string): HTMLButtonElement | undefined =>
    [...akar().querySelectorAll<HTMLButtonElement>('button')].find((b) => teks(b) === label);

  it('menampilkan situasi dan empat pilihan A-D, navigasi nomor; tanpa "Soal x dari y"; Kirim selalu aktif', async () => {
    await buka();
    expect(api['soalSjt']).toHaveBeenCalledTimes(1);
    expect(teks(akar().querySelector('.sjt-situasi'))).toBe('Situasi dummy 1');
    expect(opsi().map(teks)).toEqual(['A Tindakan dummy 1A', 'B Tindakan dummy 1B', 'C Tindakan dummy 1C', 'D Tindakan dummy 1D']);
    expect(statusNav()).toEqual(['saat-ini', 'kosong', 'kosong']);
    expect(teks(akar())).not.toMatch(/dari 3/);
    expect(tombol('Kirim jawaban')?.disabled).toBe(false);
  });

  it('memilih tersimpan otomatis tanpa pindah soal; klik ulang mengosongkan; navigasi bebas', async () => {
    await buka();
    opsi()[2].click();
    fixture.detectChanges();
    expect(teks(akar().querySelector('.sjt-situasi'))).toBe('Situasi dummy 1');
    expect(opsi()[2].getAttribute('aria-checked')).toBe('true');
    await vi.advanceTimersByTimeAsync(2000);
    expect(api['simpanJawaban']).toHaveBeenCalledWith([{ nomor: 1, jawaban: 'C' }]);
    fixture.detectChanges();
    expect(teks(akar().querySelector('.status-simpan'))).toBe('Jawaban tersimpan');

    opsi()[2].click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(api['simpanJawaban']).toHaveBeenLastCalledWith([{ nomor: 1, jawaban: null }]);

    // Lompat ke soal 3 lewat navigasi, lalu kembali dengan Sebelumnya.
    (akar().querySelectorAll<HTMLButtonElement>('.sjt-grid .nomor')[2]).click();
    fixture.detectChanges();
    expect(teks(akar().querySelector('.sjt-situasi'))).toBe('Situasi dummy 3');
    expect(tombol('Berikutnya')?.disabled).toBe(true);
    tombol('Sebelumnya')!.click();
    fixture.detectChanges();
    expect(statusNav()).toEqual(['kosong', 'saat-ini', 'kosong']);
  });

  it('setelah muat ulang: jawaban dipulihkan, mulai dari soal kosong pertama; konfirmasi di halaman lalu kirim walau belum lengkap', async () => {
    await buka([{ nomor: 1, jawaban: 'B' }]);
    expect(statusNav()).toEqual(['dijawab', 'saat-ini', 'kosong']);
    opsi()[3].click();
    fixture.detectChanges();
    tombol('Kirim jawaban')!.click();
    fixture.detectChanges();
    expect(teks(akar().querySelector('.sjt-konfirmasi h1'))).toBe('Kirim jawaban sekarang?');
    expect([...akar().querySelectorAll('.statistik > div')].map(teks)).toEqual(['Sudah dijawab 2', 'Belum dijawab 1']);
    expect(teks(akar().querySelector('.sjt-konfirmasi p'))).toBe(
      'Setelah dikirim, jawaban tidak dapat diubah. Soal yang belum dijawab dianggap kosong.',
    );

    tombol('Ya, kirim jawaban')!.click();
    await vi.advanceTimersByTimeAsync(100);
    expect(api['simpanJawaban']).toHaveBeenCalledWith([{ nomor: 2, jawaban: 'D' }]);
    expect(api['kirim']).toHaveBeenCalledTimes(1);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: {} });
  });

  it('Kembali ke soal dari konfirmasi: kembali ke soal kosong pertama', async () => {
    await buka([{ nomor: 1, jawaban: 'A' }, { nomor: 3, jawaban: 'A' }]);
    tombol('Kirim jawaban')!.click();
    fixture.detectChanges();
    tombol('Kembali ke soal')!.click();
    fixture.detectChanges();
    expect(statusNav()).toEqual(['dijawab', 'saat-ini', 'dijawab']);
  });

  it('kirim gagal karena jaringan: pesan tampil, tetap di halaman, bisa dicoba lagi', async () => {
    await buka([{ nomor: 1, jawaban: 'A' }]);
    api['kirim'].mockRejectedValueOnce(new HttpErrorResponse({ status: 0, error: null }));
    tombol('Kirim jawaban')!.click();
    fixture.detectChanges();
    tombol('Ya, kirim jawaban')!.click();
    await vi.advanceTimersByTimeAsync(100);
    fixture.detectChanges();
    expect(navigasi).not.toHaveBeenCalled();
    expect(akar().querySelector('.kotak-galat')).not.toBeNull();
    expect(tombol('Ya, kirim jawaban')?.disabled).toBe(false);
  });

  it('waktu habis (batas keras): sisa jawaban disimpan lalu terkirim otomatis, halaman selesai varian waktu', async () => {
    await buka([], { ...INFO, sisa_detik: 2 });
    opsi()[0].click();
    await vi.advanceTimersByTimeAsync(3000);
    expect(api['simpanJawaban']).toHaveBeenCalledWith([{ nomor: 1, jawaban: 'A' }]);
    expect(api['kirim']).toHaveBeenCalledTimes(1);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'waktu' } });
  });
});
