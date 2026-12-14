// Header tes dan progress soal TIU (B-19b O-7). Hanya tampilan; perilaku pengerjaan diuji di pengerjaan.spec. Data DUMMY.
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiPeserta } from '../core/api.service';
import type { InfoUjian } from '../core/model';
import { PengerjaanService } from '../core/pengerjaan.service';
import { Kerjakan } from './kerjakan';

const INFO = {
  bentuk: 'pilihan-gambar', tes: 'tes-2', level: 'operator', nama: 'Peserta Uji', nama_sesi: 'Sesi Uji', status: 'BERJALAN',
  waktu_tutup: '2026-12-14T12:00:00', mulai_pada: null, batas_selesai: null,
  sisa_detik: 455, berjalan_ms: null, durasi_detik: 600, jumlah_soal: 4, jumlah_nomor: 4, jumlah_halaman: null,
} as InfoUjian;

describe('Kerjakan: header tes dan progress (B-19b O-7)', () => {
  let fixture: ComponentFixture<Kerjakan>;
  let sisa: ReturnType<typeof signal<number | null>>;

  async function buka(): Promise<HTMLElement> {
    sisa = signal<number | null>(455);
    const palsu = {
      info: signal(INFO),
      soal: signal([1, 2, 3, 4].map((n) => ({ nomor: n, gambar: `dummy-${n}.png` }))),
      jawaban: signal(new Map<number, string | null>()),
      statusSimpan: signal('tersimpan'),
      latihan: signal(null),
      sisaDetik: sisa,
      waktuAnjuran: signal(false),
      siap: signal(true),
      lewatDetik: signal(0),
      siapkanPengerjaan: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PengerjaanService, useValue: palsu },
        // Gambar tidak pernah selesai diunduh: cukup untuk menguji kerangka halaman.
        { provide: ApiPeserta, useValue: { gambarBlob: vi.fn(() => new Promise(() => undefined)), gambarUrl: (n: string) => n } },
      ],
    });
    fixture = TestBed.createComponent(Kerjakan);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => fixture.destroy());

  const teks = (el: Element | null | undefined): string => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('header: tanda produk putih, "Tes n", nama peserta; pil waktu dengan label dan angka', async () => {
    const akar = await buka();
    const kepala = akar.querySelector('header.kepala-tes');
    expect(kepala?.querySelector('app-tanda-produk rect')?.getAttribute('fill')).toBe('#FFFFFF');
    expect(teks(kepala?.querySelector('.merek'))).toBe('Tes 2');
    const pil = kepala?.querySelector('.pil-waktu');
    expect(pil?.getAttribute('role')).toBe('timer');
    expect(teks(pil)).toBe('Sisa waktu 07:35');
    expect(pil?.querySelector('.ikon-waktu')?.getAttribute('aria-hidden')).toBe('true');
    expect(pil?.classList.contains('genting')).toBe(false);
  });

  it('satu menit terakhir: pil tetap bertanda genting (perilaku lama)', async () => {
    const akar = await buka();
    sisa.set(42);
    fixture.detectChanges();
    expect(akar.querySelector('.pil-waktu')?.classList.contains('genting')).toBe(true);
  });

  it('progress posisi soal dekoratif (aria-hidden) dan mengikuti "Soal n dari N"', async () => {
    const akar = await buka();
    const bar = akar.querySelector('.kartu-soal .bilah-progres');
    expect(bar?.getAttribute('aria-hidden')).toBe('true');
    expect(teks(akar.querySelector('.kepala-soal .teks-redup'))).toBe('Soal 1 dari 4');
    expect((bar?.querySelector('span') as HTMLElement).style.width).toBe('25%');
    (akar.querySelectorAll<HTMLButtonElement>('.baris-navigasi .tombol')[1]).click();
    fixture.detectChanges();
    expect(teks(akar.querySelector('.kepala-soal .teks-redup'))).toBe('Soal 2 dari 4');
    expect((akar.querySelector('.kartu-soal .bilah-progres span') as HTMLElement).style.width).toBe('50%');
  });
});
