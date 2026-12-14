// Instruksi bentuk dua-pernyataan (B-07, prototipe v54 layar 17). Data DUMMY.
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiPeserta } from '../core/api.service';
import type { InfoUjian } from '../core/model';
import { PengerjaanService } from '../core/pengerjaan.service';
import { Instruksi } from './instruksi';

const INFO: InfoUjian = {
  bentuk: 'dua-pernyataan', tes: 'tes-2', level: 'foreman', nama: 'Peserta Uji', nama_sesi: 'Sesi Uji', status: 'BELUM_MULAI',
  waktu_tutup: '2026-12-08T12:00:00', mulai_pada: null, batas_selesai: null,
  sisa_detik: null, berjalan_ms: null, durasi_detik: 900, jumlah_soal: 90, jumlah_nomor: 90, jumlah_halaman: null,
};

describe('Instruksi dua-pernyataan (B-07)', () => {
  let fixture: ComponentFixture<Instruksi>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  async function buka(): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiPeserta, useValue: api }] });
    TestBed.inject(PengerjaanService).info.set(INFO);
    fixture = TestBed.createComponent(Instruksi);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => fixture.destroy());

  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('durasi dan jumlah nomor dari server, paragraf dari bank, tiga ketentuan, tanpa latihan; mulai menuju pengerjaan', async () => {
    api = { latihan: vi.fn(async () => ({ instruksi: 'Paragraf instruksi dummy dari bank.', latihan: [] })) };
    await buka();
    expect(teks(akar().querySelector('.label-tes'))).toBe('Tes 2');
    expect([...akar().querySelectorAll('.statistik > div')].map(teks)).toEqual(['Durasi 15 menit', 'Jumlah nomor 90 nomor']);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar().querySelector('p.instruksi'))).toBe('Paragraf instruksi dummy dari bank.');
    });
    expect([...akar().querySelectorAll('ol.langkah li')].map(teks)).toEqual([
      'Setiap nomor berisi dua pernyataan. Klik pernyataan yang paling menggambarkan diri Anda.',
      'Tidak ada jawaban benar atau salah.',
      'Semua 90 nomor harus diisi sebelum jawaban dapat dikirim. Klik pernyataan lain pada nomor yang sama untuk mengganti pilihan.',
      // B-07 lanjutan: kalimat tambahan 5.4.2 (D-28 no. 3c).
      'Semua nomor wajib dijawab. Kerjakan secepat mungkin; waktu yang disarankan 15 menit.',
    ]);
    const mulai = akar().querySelector<HTMLAnchorElement>('a.tombol-utama')!;
    expect(teks(mulai)).toBe('Saya sudah membaca, mulai tes');
    expect(mulai.getAttribute('href')).toBe('/tes/kerjakan');
    // Langkah "Latihan" di kepala halaman tetap ada (prototipe), tetapi isi instruksi tidak menyebut latihan.
    expect(teks(akar().querySelector('.kartu'))).not.toMatch(/latihan/i);
    // Nama alat tes tidak pernah tampil ke peserta.
    expect(teks(akar())).not.toMatch(/papi|kostik/i);
  });

  it('gagal memuat instruksi dari server: pesan galat tampil, bukan halaman kosong diam-diam', async () => {
    api = { latihan: vi.fn(async () => Promise.reject(new HttpErrorResponse({ status: 503, error: { pesan: 'Gangguan server' } }))) };
    await buka();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar().querySelector('.kotak-galat'))).toBe('Gangguan server');
    });
  });

  it('bentuk situasi (B-09, layar 19): durasi dan jumlah soal dari server, teks prototipe, tanpa latihan, tanpa memanggil bank', async () => {
    api = { latihan: vi.fn(async () => ({ instruksi: null, latihan: [] })) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiPeserta, useValue: api }] });
    TestBed.inject(PengerjaanService).info.set({ ...INFO, bentuk: 'situasi', tes: 'tes-3', durasi_detik: 600, jumlah_soal: 5, jumlah_nomor: 5 });
    fixture = TestBed.createComponent(Instruksi);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(teks(akar().querySelector('.label-tes'))).toBe('Tes 3');
    expect([...akar().querySelectorAll('.statistik > div')].map(teks)).toEqual(['Durasi 10 menit', 'Jumlah soal 5 soal']);
    const paragraf = [...akar().querySelectorAll('.kartu > p')].map(teks);
    expect(paragraf).toEqual([
      'Saudara/i akan dihadapkan pada beberapa situasi kerja. Tiap situasi memiliki empat pilihan tindakan (A, B, C, D). Tugas Saudara/i:',
      'Dalam pengerjaan tes ini, tidak ada jawaban benar dan salah. Tiap pilihan memiliki tingkat efektivitas yang berbeda.',
    ]);
    expect([...akar().querySelectorAll('ol.langkah li')].map(teks)).toEqual([
      'Bayangkan Saudara/i berada langsung di situasi tersebut.',
      'Baca skenario dan keempat pilihan sampai selesai.',
      'Pilih satu tindakan yang menurut Saudara/i paling tepat dan sesuai dengan penilaian Saudara/i.',
      'Jawablah semua soal hingga waktu pengerjaan habis. Pastikan seluruh soal terisi.',
    ]);
    const mulai = akar().querySelector<HTMLAnchorElement>('a.tombol-utama')!;
    expect(teks(mulai)).toBe('Saya sudah membaca, mulai tes');
    expect(mulai.getAttribute('href')).toBe('/tes/kerjakan');
    expect(api['latihan']).not.toHaveBeenCalled();
    expect(teks(akar().querySelector('.kartu'))).not.toMatch(/latihan/i);
    expect(teks(akar())).not.toMatch(/sjt|judgement/i);
  });

  it('banner prototipe v54 (B-19b O-5): pil "Tes n" dan judul di banner, ilustrasi dekoratif aria-hidden', async () => {
    api = { latihan: vi.fn(async () => ({ instruksi: 'Paragraf.', latihan: [] })) };
    await buka();
    const banner = akar().querySelector('section.banner-instruksi');
    expect(teks(banner?.querySelector('.label-tes') ?? null)).toBe('Tes 2');
    expect(teks(banner?.querySelector('h1') ?? null)).toBe('Instruksi pengerjaan');
    expect(banner?.querySelector('app-ilustrasi')?.getAttribute('aria-hidden')).toBe('true');
    expect(akar().querySelector('.statistik.statistik-instruksi')).not.toBeNull();
  });

  it('bentuk pilihan-gambar (TIU): butir 2 memakai teks prototipe (D-36 no. 2), mulai menuju latihan', async () => {
    api = { latihan: vi.fn(async () => ({ instruksi: 'Instruksi TIU dummy.', latihan: [] })) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiPeserta, useValue: api }] });
    TestBed.inject(PengerjaanService).info.set({ ...INFO, bentuk: 'pilihan-gambar', tes: 'tes-2', level: 'operator', durasi_detik: 600, jumlah_soal: 30, jumlah_nomor: 30 });
    fixture = TestBed.createComponent(Instruksi);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect([...akar().querySelectorAll('ol.langkah li')].map(teks)).toEqual([
      'Anda akan mengerjakan 2 soal latihan lebih dulu. Kunci jawaban langsung ditampilkan setelah Anda menjawab.',
      'Klik kembali jawaban yang dipilih untuk membatalkan pilihan. Anda juga dapat melewati soal dan menjawabnya kembali nanti.',
      'Waktu mulai berjalan saat tes dimulai dan tidak dapat dihentikan.',
      'Jawaban dikirim otomatis saat waktu habis.',
    ]);
    expect(akar().querySelector<HTMLAnchorElement>('a.tombol-utama')?.getAttribute('href')).toBe('/tes/latihan');
  });
});
