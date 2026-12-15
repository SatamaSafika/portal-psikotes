import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import type { LandingLevel } from '../core/model';

/** Balasan server untuk /operator (paket Operator, label netral). */
const OPERATOR: LandingLevel = {
  aktif: true,
  kartu: [
    { tes: 'tes-1', label: 'Tes 1', ikon: 'calculator' },
    { tes: 'tes-2', label: 'Tes 2', ikon: 'shapes' },
    { tes: 'tes-3', label: 'Tes 3', ikon: 'layers' },
  ],
};
const BELUM: LandingLevel = { aktif: false, kartu: [] };

describe('layar awal dan route peserta', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    harness = await RouterTestingHarness.create('/');
  });

  // Semua permintaan ke backend harus dilayani di tes (tidak ada panggilan tak terduga).
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  const akar = (): HTMLElement => harness.fixture.nativeElement;
  const ada = (selektor: string): boolean => akar().querySelector(selektor) !== null;
  const url = (): string => TestBed.inject(Router).url;
  const tautan = (): (string | null)[] => [...akar().querySelectorAll('a')].map((a) => a.getAttribute('href'));

  /** Melayani satu permintaan GET yang ditunggu, lalu menunggu layar stabil. */
  async function layani(alamat: string, isi: LandingLevel | null, status = 200): Promise<void> {
    const r = await vi.waitFor(() => TestBed.inject(HttpTestingController).expectOne(alamat));
    if (status === 200) r.flush(isi);
    else r.flush(null, { status, statusText: 'Galat' });
    await harness.fixture.whenStable();
  }

  async function buka(alamat: string, landing?: [string, LandingLevel]): Promise<void> {
    const pindah = harness.navigateByUrl(alamat);
    if (landing) await layani(`/api/peserta/level/${landing[0]}`, landing[1]);
    await pindah;
    await harness.fixture.whenStable();
  }

  async function tekan(
    key: string,
    opsi: KeyboardEventInit = {},
    target: HTMLElement = document.body,
    landing?: [string, LandingLevel],
  ): Promise<string> {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...opsi }));
    if (landing) await layani(`/api/peserta/level/${landing[0]}`, landing[1]);
    await harness.fixture.whenStable();
    return url();
  }

  it('layar awal POP: judul beraksesibilitas, tanpa tombol, tautan, input, atau daftar', () => {
    const h1 = akar().querySelector('h1');
    expect(h1?.getAttribute('aria-label')).toBe('POP – Psychotest Online Platform');
    // Huruf, ikon, angka hiasan, dan tagline hanya dekorasi: disembunyikan dari pembaca layar.
    for (const anak of h1?.children ?? []) expect(anak.getAttribute('aria-hidden')).toBe('true');
    expect(akar().querySelectorAll('[aria-label]').length).toBe(1);
    expect(akar().textContent).toContain('Psychotest Online Platform');
    expect(akar().textContent).not.toContain('Portal Psikotes');
    expect(ada('a, button, input, li, [title]')).toBe(false);
    expect(TestBed.inject(Title).getTitle()).toBe('POP – Psychotest Online Platform');
  });

  it('judul tab halaman lain tetap Portal Psikotes', async () => {
    await buka('/belum-tersedia');
    expect(TestBed.inject(Title).getTitle()).toBe('Belum tersedia · Portal Psikotes');
  });

  it.each(['o', 'O'])('%s ke landing Operator', async (key) => {
    expect(await tekan(key, {}, document.body, ['operator', OPERATOR])).toBe('/operator');
    expect(ada('app-pilih-tes')).toBe(true);
    expect(akar().querySelectorAll('.ubin-tes').length).toBe(3);
  });

  it.each([
    ['f', 'foreman'],
    ['S', 'supervisor'],
    ['k', 'koordinator'],
    ['m', 'manager'],
    ['n', 'senior-manager'],
  ])('%s ke landing %s, yang selama belum aktif menampilkan Belum tersedia', async (key, level) => {
    expect(await tekan(key, {}, document.body, [level, BELUM])).toBe(`/${level}`);
    expect(ada('app-belum-tersedia')).toBe(true);
    expect(ada('.ubin-tes')).toBe(false);
  });

  it('tombol lain, Ctrl+O, Alt+F, Cmd+O, dan tombol ditahan tidak berpindah', async () => {
    for (const key of ['p', 'x', 'Enter', ' ', '1']) expect(await tekan(key)).toBe('/');
    expect(await tekan('o', { ctrlKey: true })).toBe('/');
    expect(await tekan('f', { altKey: true })).toBe('/');
    expect(await tekan('o', { metaKey: true })).toBe('/');
    expect(await tekan('o', { repeat: true })).toBe('/');
  });

  it('input yang sedang fokus diabaikan', async () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    expect(await tekan('o', {}, input)).toBe('/');
    input.remove();
  });

  it('memakai push: Back kembali ke layar awal', async () => {
    const router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    await tekan('o', {}, document.body, ['operator', OPERATOR]);
    TestBed.inject(Location).back();
    await vi.waitFor(() => expect(url()).toBe('/'));
    await harness.fixture.whenStable();
    expect(ada('app-landing')).toBe(true);
  });

  it('tidak aktif di halaman lain', async () => {
    await buka('/operator', ['operator', OPERATOR]);
    expect(await tekan('f')).toBe('/operator');
    await buka('/belum-tersedia');
    expect(await tekan('o')).toBe('/belum-tersedia');
  });

  it('tombol Kembali di /belum-tersedia menuju layar awal', async () => {
    await buka('/belum-tersedia');
    expect(akar().querySelector('a')?.getAttribute('href')).toBe('/');
  });

  it('kartu landing menaut ke /level/tes-n tanpa kode tes, penanda Selesai per level tetap tampil', async () => {
    sessionStorage.setItem('psikotes_tes_selesai', '["operator/tes-1","foreman/tes-2"]');
    await buka('/operator', ['operator', OPERATOR]);
    expect(tautan()).toEqual(['/operator/tes-2', '/operator/tes-3']);
    expect(akar().querySelectorAll('.ubin-tes.sudah').length).toBe(1);
    expect(akar().textContent).not.toMatch(/TIU|Koran|Kraepelin|Papikostik|SJT/);
  });

  it('level tidak dikenal atau belum aktif menampilkan Belum tersedia', async () => {
    await buka('/tidak-ada', ['tidak-ada', BELUM]);
    expect(ada('app-belum-tersedia')).toBe(true);
    // Bukan bentuk slug: tidak bertanya ke server.
    await buka('/Bukan_Slug');
    expect(ada('app-belum-tersedia')).toBe(true);
  });

  it('daftar tes gagal dimuat: pesan dan tombol coba lagi', async () => {
    const pindah = harness.navigateByUrl('/operator');
    await layani('/api/peserta/level/operator', null, 500);
    await pindah;
    await vi.waitFor(() => expect(akar().querySelector('[role="alert"]')?.textContent).toContain('gagal dimuat'));
    (akar().querySelector('[role="alert"] button') as HTMLButtonElement).click();
    await layani('/api/peserta/level/operator', OPERATOR);
    expect(akar().querySelectorAll('.ubin-tes').length).toBe(3);
  });

  it('tautan undangan lama /masuk dan /masuk/<kode tes> dialihkan ke slug netral', async () => {
    await buka('/masuk', ['operator', OPERATOR]);
    expect(url()).toBe('/operator');
    // Landing yang sama dipakai ulang tanpa memuat ulang daftar tes.
    await buka('/masuk/LAIN');
    expect(url()).toBe('/operator');
    // Verifikasi memeriksa sesi yang sudah ada; tanpa sesi tetap di formulir.
    const pindah = harness.navigateByUrl('/masuk/TIU5');
    await layani('/api/peserta/saya', null, 401);
    await pindah;
    expect(url()).toBe('/operator/tes-2');
    expect(ada('app-verifikasi')).toBe(true);
    expect(akar().querySelector('.label-tes')?.textContent?.trim()).toBe('Tes 2');
    expect(tautan()).toContain('/operator');
  });

  it('verifikasi dengan slug tes yang salah kembali ke landing level', async () => {
    const pindah = harness.navigateByUrl('/operator/TIU5');
    await layani('/api/peserta/level/operator', OPERATOR);
    await pindah;
    await vi.waitFor(() => expect(url()).toBe('/operator'));
  });

  it('halaman selesai kembali ke landing level terakhir; alamat tak dikenal ke layar awal', async () => {
    await buka('/selesai');
    expect(akar().querySelector('a')?.getAttribute('href')).toBe('/operator');
    sessionStorage.setItem('psikotes_level', 'foreman');
    await buka('/');
    await buka('/selesai');
    expect(akar().querySelector('a')?.getAttribute('href')).toBe('/foreman');
    await buka('/a/b/c');
    expect(url()).toBe('/');
  });

  it('halaman tes tanpa sesi kembali ke landing level', async () => {
    const pindah = harness.navigateByUrl('/tes/instruksi');
    const http = TestBed.inject(HttpTestingController);
    // Tanpa menunggu layar stabil di antaranya: pengalihan langsung menunggu data landing (resolver).
    (await vi.waitFor(() => http.expectOne('/api/peserta/saya'))).flush(null, { status: 401, statusText: 'Galat' });
    await layani('/api/peserta/level/operator', OPERATOR);
    await pindah;
    expect(url()).toBe('/operator');
  });

  // ---------- B-18: gangguan server bukan "sesi hilang" ----------

  async function bukaTes(alamat: string, galat: { status: number; jaringan?: boolean }): Promise<void> {
    const pindah = harness.navigateByUrl(alamat);
    const r = await vi.waitFor(() => TestBed.inject(HttpTestingController).expectOne('/api/peserta/saya'));
    if (galat.jaringan) r.error(new ProgressEvent('error'));
    else r.flush(null, { status: galat.status, statusText: 'Galat' });
    await pindah;
    await harness.fixture.whenStable();
  }

  it('server gangguan (503) saat membuka halaman tes: halaman gangguan, Coba lagi ke halaman yang sama', async () => {
    await bukaTes('/tes/kerjakan', { status: 503 });
    expect(url()).toBe('/gangguan?kembali=%2Ftes%2Fkerjakan&status=503');
    expect(akar().querySelector('h1')?.textContent).toContain('Layanan sedang terganggu');
    expect(akar().textContent).toContain('Sesi tes Anda tidak hilang');
    expect(tautan()).toEqual(['/tes/kerjakan', '/operator']);
  });

  it('koneksi putus saat membuka halaman tes: pesan koneksi, bukan kembali ke landing', async () => {
    await bukaTes('/tes/instruksi', { status: 0, jaringan: true });
    expect(url()).toBe('/gangguan?kembali=%2Ftes%2Finstruksi&status=0');
    expect(akar().querySelector('h1')?.textContent).toContain('Koneksi terputus');
  });

  it('terlalu banyak permintaan (429): halaman gangguan dengan pesan tunggu sebentar', async () => {
    await bukaTes('/tes/instruksi', { status: 429 });
    expect(akar().textContent).toContain('Terlalu banyak permintaan');
  });

  it('halaman gangguan menolak alamat Coba lagi di luar halaman tes dan dashboard HC', async () => {
    await buka('/gangguan?kembali=https:%2F%2Fcontoh.test&status=500');
    expect(tautan()[0]).toBe('/tes');
    await buka('/gangguan?kembali=%2Fadmin%2Fmasuk&status=500');
    expect(tautan()[0]).toBe('/tes');
    await buka('/gangguan?kembali=%2Fadmin%2F..%2Fsaya&status=500');
    expect(tautan()[0]).toBe('/tes');
  });

  it('B-17: gangguan dari Verifikasi kembali ke Verifikasi, kalimat sesi bersyarat', async () => {
    await buka('/gangguan?kembali=%2Fforeman%2Ftes-2&status=503');
    expect(tautan()[0]).toBe('/foreman/tes-2');
    expect(akar().textContent).toContain('Bila Anda sudah masuk, sesi tes Anda tidak hilang');
  });

  it('B-15: gangguan dari dashboard HC kembali ke halaman dashboard, teks tanpa "sesi tes", tanpa tautan landing', async () => {
    await buka('/gangguan?kembali=%2Fadmin%2Fhasil&status=503');
    expect(tautan()).toEqual(['/admin/hasil']);
    expect(akar().textContent).toContain('Server sedang mengalami gangguan');
    expect(akar().textContent).not.toContain('Sesi tes');
    await buka('/gangguan?kembali=%2Fadmin&status=0');
    expect(tautan()).toEqual(['/admin']);
    expect(akar().querySelector('h1')?.textContent).toContain('Koneksi terputus');
  });

  it('halaman selesai: "telah tersimpan" hanya bila semua jawaban tersimpan', async () => {
    await buka('/selesai?alasan=waktu');
    expect(akar().textContent).toContain('Jawaban Anda telah dikirim otomatis');
    expect(akar().textContent).toContain('Jawaban Anda telah tersimpan');

    await buka('/selesai?alasan=waktu&tertunda=1');
    expect(akar().textContent).toContain('Sebagian jawaban terakhir tidak sempat tersimpan karena koneksi terputus');
    expect(akar().textContent).toContain('Jawaban yang sudah tersimpan tetap dinilai');
    expect(akar().textContent).not.toContain('telah tersimpan');

    await buka('/selesai?tertunda=1');
    expect(akar().querySelector('h1')?.textContent).toContain('Tes selesai');
    expect(akar().textContent).toContain('Sebagian jawaban terakhir tidak dapat disimpan');
    expect(akar().textContent).not.toContain('telah tersimpan');
  });
});
