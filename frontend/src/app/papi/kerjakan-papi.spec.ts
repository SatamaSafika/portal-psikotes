// Pengerjaan dua-pernyataan (B-07, prototipe v54 layar 18). Data DUMMY, bukan pernyataan asli.
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiPeserta } from '../core/api.service';
import type { InfoUjian, JawabanTersimpan } from '../core/model';
import { PengerjaanService } from '../core/pengerjaan.service';
import { KerjakanPapi } from './kerjakan-papi';

const INFO: InfoUjian = {
  bentuk: 'dua-pernyataan', tes: 'tes-2', level: 'foreman', nama: 'Peserta Uji', nama_sesi: 'Sesi Uji', status: 'BERJALAN',
  waktu_tutup: '2026-12-08T12:00:00', mulai_pada: '2026-12-08T09:00:00', batas_selesai: '2026-12-08T09:15:00',
  sisa_detik: 600, berjalan_ms: 300_000, durasi_detik: 900, jumlah_soal: 3, jumlah_nomor: 3, jumlah_halaman: null,
};
const SOAL = {
  instruksi: 'Instruksi dummy.',
  soal: [1, 2, 3].map((nomor) => ({ nomor, a: `Pernyataan dummy ${nomor}A`, b: `Pernyataan dummy ${nomor}B` })),
};

describe('Pengerjaan dua-pernyataan (B-07)', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let navigasi: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<KerjakanPapi>;

  async function buka(tersimpan: JawabanTersimpan[] = []): Promise<void> {
    api = {
      saya: vi.fn(async () => INFO),
      mulai: vi.fn(async () => INFO),
      soalPapi: vi.fn(async () => SOAL),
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
    const layanan = TestBed.inject(PengerjaanService);
    await layanan.muatInfo();
    await layanan.siapkanPengerjaan();
    fixture = TestBed.createComponent(KerjakanPapi);
    fixture.detectChanges();
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const opsi = (): HTMLButtonElement[] => [...akar().querySelectorAll<HTMLButtonElement>('.papi-opsi')];
  const statusNav = (): (string | undefined)[] =>
    [...akar().querySelectorAll('.papi-grid .nomor')].map((b) => ['saat-ini', 'dijawab', 'kosong'].find((c) => b.classList.contains(c)));
  const tombol = (label: string): HTMLButtonElement | undefined =>
    [...akar().querySelectorAll<HTMLButtonElement>('button')].find((b) => teks(b) === label);

  it('menampilkan instruksi singkat, dua pernyataan A/B, dan navigasi nomor; tanpa baris "Nomor x dari y"', async () => {
    await buka();
    expect(api['soalPapi']).toHaveBeenCalledTimes(1);
    expect(teks(akar().querySelector('.papi-instruksi'))).toMatch(/^Instruksi: setiap nomor memiliki dua pernyataan\./);
    expect(opsi().map(teks)).toEqual(['A Pernyataan dummy 1A', 'B Pernyataan dummy 1B']);
    expect(statusNav()).toEqual(['saat-ini', 'kosong', 'kosong']);
    expect(teks(akar())).not.toMatch(/dari 3/);
    // 5.4.2 (D-28 no. 3d): Kirim tampil nonaktif dengan penghitung nomor kosong.
    expect(tombol('Kirim jawaban')?.disabled).toBe(true);
    expect(teks(akar().querySelector('.papi-belum'))).toBe('Belum dijawab: 3');
    expect(teks(akar().querySelector('.papi-petunjuk'))).toBe('Jawaban dapat dikirim setelah semua nomor terjawab.');
  });

  it('memilih langsung pindah ke nomor berikutnya, tersimpan otomatis, dan pilihan bisa diganti tetapi tidak dikosongkan', async () => {
    await buka();
    opsi()[1].click();
    fixture.detectChanges();
    expect(opsi().map(teks)[0]).toBe('A Pernyataan dummy 2A');
    expect(statusNav()).toEqual(['dijawab', 'saat-ini', 'kosong']);
    await vi.advanceTimersByTimeAsync(2000);
    expect(api['simpanJawaban']).toHaveBeenCalledWith([{ nomor: 1, jawaban: 'B' }]);

    // Kembali ke nomor 1: klik B lagi tidak mengosongkan, klik A mengganti.
    tombol('Sebelumnya')!.click();
    fixture.detectChanges();
    expect(opsi()[1].getAttribute('aria-checked')).toBe('true');
    opsi()[1].click();
    fixture.detectChanges();
    expect(statusNav()[0]).toBe('dijawab');
    tombol('Sebelumnya')!.click();
    fixture.detectChanges();
    opsi()[0].click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(api['simpanJawaban']).toHaveBeenLastCalledWith([{ nomor: 1, jawaban: 'A' }]);
    expect(api['simpanJawaban'].mock.calls.flat(2).every((j: JawabanTersimpan) => j.jawaban === 'A' || j.jawaban === 'B')).toBe(true);
  });

  it('setelah muat ulang: mulai dari nomor kosong pertama; Kirim muncul bila semua terisi, lalu konfirmasi di halaman', async () => {
    await buka([{ nomor: 1, jawaban: 'A' }, { nomor: 3, jawaban: 'B' }]);
    expect(statusNav()).toEqual(['dijawab', 'saat-ini', 'dijawab']);
    opsi()[0].click();
    fixture.detectChanges();
    tombol('Kirim jawaban')!.click();
    fixture.detectChanges();
    expect(teks(akar().querySelector('.papi-konfirmasi h1'))).toBe('Kirim jawaban sekarang?');
    expect([...akar().querySelectorAll('.statistik > div')].map(teks)).toEqual(['Sudah diisi 3', 'Belum diisi 0']);

    tombol('Ya, kirim jawaban')!.click();
    await vi.advanceTimersByTimeAsync(100);
    expect(api['simpanJawaban']).toHaveBeenCalledWith([{ nomor: 2, jawaban: 'A' }]);
    expect(api['kirim']).toHaveBeenCalledTimes(1);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: {} });
  });

  it('server menolak kirim karena ada nomor belum tersimpan: pesan jujur, tetap di halaman, jawaban disamakan dengan server', async () => {
    await buka([{ nomor: 1, jawaban: 'A' }, { nomor: 2, jawaban: 'B' }, { nomor: 3, jawaban: 'A' }]);
    api['kirim'].mockRejectedValue(
      new HttpErrorResponse({ status: 409, error: { pesan: 'Masih ada 1 nomor yang belum tersimpan', kode: 'BELUM_LENGKAP', belum: 1 } }),
    );
    // Server ternyata hanya menyimpan dua nomor.
    api['jawaban'].mockResolvedValue({ jawaban: [{ nomor: 1, jawaban: 'A' }, { nomor: 3, jawaban: 'A' }] });
    tombol('Kirim jawaban')!.click();
    fixture.detectChanges();
    tombol('Ya, kirim jawaban')!.click();
    await vi.advanceTimersByTimeAsync(100);
    fixture.detectChanges();
    expect(navigasi).not.toHaveBeenCalled();
    expect(teks(akar().querySelector('.kotak-galat'))).toBe('Masih ada 1 nomor yang belum tersimpan');
    expect([...akar().querySelectorAll('.statistik > div')].map(teks)).toEqual(['Sudah diisi 2', 'Belum diisi 1']);

    tombol('Kembali ke soal')!.click();
    fixture.detectChanges();
    expect(statusNav()).toEqual(['dijawab', 'saat-ini', 'dijawab']);
    expect(tombol('Kirim jawaban')?.disabled).toBe(true);
    expect(teks(akar().querySelector('.papi-belum'))).toBe('Belum dijawab: 1');
  });
});
