// Verifikasi peserta (B-16): Informed Consent berbagian dan Departemen wajib. Data DUMMY: teks rekaan, domain contoh.test.
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { Persetujuan } from '../core/api.service';
import { Verifikasi } from './verifikasi';

const PERSETUJUAN: Persetujuan = {
  versi: 'uji-1',
  judul: 'Judul Persetujuan',
  bagian: [
    { judul: 'A. Bagian Satu', butir: ['Butir A1', 'Butir A2'] },
    { judul: 'B. Bagian Dua', pembuka: 'Pembuka B', butir: ['Butir B1'], penutup: 'Penutup B' },
  ],
  penutup: 'Penutup luar',
  label_setuju: 'Saya Setuju',
  label_tidak_setuju: 'Saya Tidak Setuju',
  teks_tidak_setuju: 'Pesan tidak setuju',
};

describe('Verifikasi: Informed Consent dan Departemen', () => {
  let fixture: ComponentFixture<Verifikasi>;
  let http: HttpTestingController;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const isi = (nama: string, nilai: string): void => {
    const el = akar().querySelector<HTMLInputElement>(`input[name="${nama}"]`)!;
    el.value = nilai;
    el.dispatchEvent(new Event('input'));
  };
  const kirim = (): void => {
    akar().querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  };

  async function sampaiLangkah2(mode: 'INDIVIDU' | 'KELOMPOK'): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Verifikasi);
    fixture.componentRef.setInput('level', 'foreman');
    fixture.componentRef.setInput('tes', 'tes-3');
    fixture.detectChanges();
    // Belum ada sesi peserta: tetap di formulir.
    (await vi.waitFor(() => http.expectOne('/api/peserta/saya'))).flush({ pesan: 'x' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    fixture.detectChanges();
    isi('token', 'ABCDE-FGHJK');
    kirim();
    (await vi.waitFor(() => http.expectOne('/api/peserta/token'))).flush({ mode, persetujuan: PERSETUJUAN });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(akar().querySelector('.persetujuan')).not.toBeNull();
    });
  }

  const pilihSetuju = (i: 0 | 1): void => {
    akar().querySelectorAll<HTMLInputElement>('input[name="setuju"]')[i].dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  afterEach(() => http.verify());

  it('teks berbagian di kotak gulir yang bisa difokus; penutup dan pilihan di luar kotak; tanpa pilihan bawaan', async () => {
    await sampaiLangkah2('INDIVIDU');
    const gulir = akar().querySelector('.gulir-persetujuan')!;
    expect(gulir.getAttribute('tabindex')).toBe('0');
    expect(gulir.getAttribute('aria-label')).toBe('Isi lembar persetujuan');
    expect([...gulir.querySelectorAll('h2')].map(teks)).toEqual(['A. Bagian Satu', 'B. Bagian Dua']);
    expect([...gulir.querySelectorAll('li')].map(teks)).toEqual(['Butir A1', 'Butir A2', 'Butir B1']);
    expect([...gulir.querySelectorAll('p')].map(teks)).toEqual(['Pembuka B', 'Penutup B']);
    expect(teks(akar().querySelector('.penutup-persetujuan'))).toBe('Penutup luar');
    expect(gulir.contains(akar().querySelector('.penutup-persetujuan'))).toBe(false);
    expect([...akar().querySelectorAll<HTMLInputElement>('input[name="setuju"]')].map((r) => r.checked)).toEqual([false, false]);
    expect(akar().querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });

  it('Saya Tidak Setuju: pesan dari server, tombol tetap nonaktif', async () => {
    await sampaiLangkah2('INDIVIDU');
    pilihSetuju(1);
    expect(teks(akar().querySelector('.persetujuan [role="alert"]'))).toBe('Pesan tidak setuju');
    expect(akar().querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    pilihSetuju(0);
    expect(akar().querySelector('.persetujuan [role="alert"]')).toBeNull();
    expect(akar().querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('Departemen kosong atau terlalu pendek ditolak di browser tanpa memanggil server', async () => {
    await sampaiLangkah2('INDIVIDU');
    pilihSetuju(0);
    isi('nama', 'Peserta Uji');
    isi('email', 'peserta@contoh.test');
    for (const d of ['', '   ', 'A']) {
      isi('departemen', d);
      kirim();
      fixture.detectChanges();
      expect(teks(akar().querySelector('.galat-identitas'))).toBe('Departemen wajib diisi, 2 sampai 100 karakter.');
    }
    http.expectNone('/api/peserta/masuk');
    expect(akar().querySelector<HTMLInputElement>('input[name="departemen"]')!.maxLength).toBe(100);
  });

  it('individu: departemen dirapikan dan dikirim bersama persetujuan; pesan server ditampilkan', async () => {
    await sampaiLangkah2('INDIVIDU');
    pilihSetuju(0);
    isi('nama', 'Peserta Uji');
    isi('email', 'peserta@contoh.test');
    isi('departemen', '  Produksi   Gudang ');
    kirim();
    const req = await vi.waitFor(() => http.expectOne('/api/peserta/masuk'));
    expect(req.request.body).toEqual({
      email: 'peserta@contoh.test',
      token: 'ABCDE-FGHJK',
      tes: 'tes-3',
      nama: 'Peserta Uji',
      departemen: 'Produksi Gudang',
      setuju: true,
      persetujuan_versi: 'uji-1',
    });
    req.flush({ pesan: 'Pesan galat dari server', kode: 'DEPARTEMEN_TIDAK_SAH' }, { status: 400, statusText: 'Bad Request' });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar().querySelector('.galat-identitas'))).toBe('Pesan galat dari server');
    });
  });

  it('serentak: departemen ikut dikirim ke masuk-kelompok, email tetap wajib (D-13)', async () => {
    await sampaiLangkah2('KELOMPOK');
    expect(akar().querySelector('input[name="email"]')).not.toBeNull();
    pilihSetuju(0);
    isi('nama', 'Peserta Uji');
    isi('email', 'peserta@contoh.test');
    isi('departemen', 'Quality Control');
    kirim();
    const req = await vi.waitFor(() => http.expectOne('/api/peserta/masuk-kelompok'));
    expect(req.request.body.departemen).toBe('Quality Control');
    req.flush({ pesan: 'x' }, { status: 401, statusText: 'Unauthorized' });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar().querySelector('.galat-identitas'))).toContain('Token tidak dapat digunakan');
    });
  });

  async function bukaDenganGalat(status: number): Promise<ReturnType<typeof vi.spyOn>> {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    const pindah = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(Verifikasi);
    fixture.componentRef.setInput('level', 'foreman');
    fixture.componentRef.setInput('tes', 'tes-3');
    fixture.detectChanges();
    const r = await vi.waitFor(() => http.expectOne('/api/peserta/saya'));
    if (status === 0) r.error(new ProgressEvent('error'));
    else r.flush({ pesan: 'Terlalu banyak permintaan.' }, { status, statusText: 'Galat' });
    await fixture.whenStable();
    fixture.detectChanges();
    return pindah;
  }

  it.each([0, 500, 503])('pemeriksaan sesi gagal (%i): halaman gangguan, bukan formulir token', async (status) => {
    const pindah = await bukaDenganGalat(status);
    expect(pindah).toHaveBeenCalledWith(['/gangguan'], { queryParams: { kembali: '/foreman/tes-3', status }, replaceUrl: true });
  });

  it('terlalu banyak permintaan (429): formulir tetap ada dengan alasannya', async () => {
    const pindah = await bukaDenganGalat(429);
    expect(pindah).not.toHaveBeenCalled();
    expect(akar().querySelector('input[name="token"]')).not.toBeNull();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar())).toContain('Terlalu banyak permintaan.');
    });
  });
});
