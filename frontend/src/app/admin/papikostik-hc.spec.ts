// Papikostik di dashboard HC (B-08 commit 2 dan 4). Data DUMMY: domain contoh.test, kode dimensi dan skor rekaan.
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
  catatanPerhatian,
  formatDurasi,
  keadaanPapi,
  kelompokkanPeserta,
  keteranganTes,
  rinciKoran,
  rinciPapi,
  ringkasHasil,
  teksKeadaanPapi,
} from './admin-alat';
import { AdminHasil } from './admin-hasil';
import type { BarisHasil, HasilRinciPapi, KetentuanTes } from './admin-model';
import { ReviewPeserta } from './review-peserta';

const KETENTUAN: KetentuanTes = {
  KORAN: { durasi_detik: 572, interval_detik: 26, jumlah_interval: 22, kewajaran_kualitas_maks_persen: 30 },
  TIU5: { durasi_detik: 600, jumlah_soal: 30 },
  TIU6: { durasi_detik: 600, jumlah_soal: 8, butir_per_soal: 5 },
  PAPI: {
    anjuran_detik: 900,
    jumlah_nomor: 90,
    skor_maks: 9,
    batas_pengaman_detik: 1800,
    kategori: [
      { kategori: 'Rendah', min: 0, maks: 3 },
      { kategori: 'Sedang', min: 4, maks: 5 },
      { kategori: 'Tinggi', min: 6, maks: 9 },
    ],
  },
};

// Nama dimensi rekaan dari server (B-08 commit 4). T sengaja tanpa nama: layar memakai kode saja, tidak mengarang.
const NAMA_DIMENSI = 'ABCDEFGHIJKLMNOPQRS'.split('').map((kode) => ({ kode, nama: `Dimensi ${kode}` }));

// Dua puluh dimensi rekaan (huruf A-T), skor total 90.
const SKOR = [9, 8, 7, 6, 6, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 1, 1];
const RINCI: HasilRinciPapi = {
  jenis: 'PAPI',
  valid: true,
  alasan_tidak_valid: null,
  jumlah_dijawab: 90,
  jumlah_nomor: 90,
  dimensi: 'ABCDEFGHIJKLMNOPQRST'.split('').map((kode, i) => ({
    kode,
    skor: SKOR[i],
    kategori: SKOR[i] >= 6 ? 'Tinggi' : SKOR[i] >= 4 ? 'Sedang' : 'Rendah',
    ekstrem: SKOR[i] <= 1 || SKOR[i] >= 8,
  })),
  kecocokan: [
    { dimensi: 'A', skor: 6, proporsi_persen: 67, arah: '>=', ambang: 5, sesuai: true },
    { dimensi: 'B', skor: 4, proporsi_persen: 44, arah: '>=', ambang: 5, sesuai: false },
  ],
  durasi_detik: 1000,
  anjuran_detik: 900,
  kelebihan_detik: 100,
};

const baris = (ujian_id: number, email: string, ubah: Partial<BarisHasil>): BarisHasil => ({
  ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-12-11', jenis_tes: 'PAPI', level: 'FOREMAN', mode: 'INDIVIDU',
  email, nama: email.split('@')[0], status: 'DIKIRIM', selesai_pada: null, jumlah_benar: null, jumlah_salah: null,
  jumlah_dijawab: 90, n_koran: null, kategori: null, skor_akhir: null, ringkasan_interval: null, hasil_rinci: RINCI,
  persetujuan_pada: null, persetujuan_versi: null, catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
});

const VALID = baris(11, 'valid@contoh.test', {});
const TIDAK_SELESAI = baris(12, 'henti@contoh.test', { status: 'TIDAK_SELESAI', jumlah_dijawab: 74, hasil_rinci: null });
const BELUM = baris(13, 'belum@contoh.test', { hasil_rinci: null, jumlah_dijawab: null });
const TIDAK_VALID = baris(14, 'kurang@contoh.test', {
  status: 'WAKTU_HABIS',
  jumlah_dijawab: 40,
  hasil_rinci: { ...RINCI, valid: false, alasan_tidak_valid: 'BELUM_LENGKAP', jumlah_dijawab: 40, dimensi: [], kecocokan: [] },
});

describe('Papikostik: logika tampilan HC', () => {
  it('empat keadaan dibedakan dan teksnya jujur', () => {
    expect(teksKeadaanPapi(keadaanPapi(VALID, KETENTUAN))).toBe('A Sesuai · B Belum sesuai');
    expect(teksKeadaanPapi(keadaanPapi(TIDAK_SELESAI, KETENTUAN))).toBe('Tidak selesai (74/90)');
    expect(teksKeadaanPapi(keadaanPapi(TIDAK_SELESAI, null))).toBe('Tidak selesai (74 terjawab)');
    expect(teksKeadaanPapi(keadaanPapi(BELUM, KETENTUAN))).toBe('Belum dihitung');
    expect(teksKeadaanPapi(keadaanPapi(TIDAK_VALID, KETENTUAN))).toBe('Hasil tidak valid: jawaban belum lengkap (40/90)');
  });

  it('rinci dibaca menurut jenis tes: Papikostik tidak pernah terbaca sebagai Kraepelin', () => {
    expect(rinciPapi(VALID)).toBe(RINCI);
    expect(rinciKoran(VALID)).toBeNull();
    expect(rinciPapi({ ...VALID, jenis_tes: 'KORAN' })).toBeNull();
  });

  it('keterangan, durasi, dan ringkasan hasil', () => {
    expect(keteranganTes(VALID, KETENTUAN)).toBe('90 nomor · anjuran 900 dtk');
    expect(keteranganTes(VALID, { ...KETENTUAN, PAPI: undefined })).toBe('');
    expect([formatDurasi(889), formatDurasi(60), formatDurasi(0), formatDurasi(null)]).toEqual(['14:49', '1:00', '0:00', '–']);
    expect(ringkasHasil(kelompokkanPeserta([VALID])[0])).toBe('Papikostik: A Sesuai · B Belum sesuai');
  });

  it('Papikostik tidak masuk Perlu perhatian: Belum sesuai dan dimensi Rendah tidak ditandai di layar (D-26, D-31)', () => {
    for (const b of [VALID, TIDAK_SELESAI, TIDAK_VALID]) expect(catatanPerhatian(kelompokkanPeserta([b])[0])).toEqual([]);
  });
});

describe('Papikostik: tabel Hasil dan Detail jawaban', () => {
  let fixture: ComponentFixture<AdminHasil>;
  let http: HttpTestingController;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const barisHasil = (): HTMLElement[] => [...akar().querySelectorAll<HTMLElement>('tr.baris-hasil')];
  const papi = (b: HTMLElement): HTMLElement => b.querySelector<HTMLElement>('td[data-l="Papikostik"]')!;

  async function buka(): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminHasil);
    fixture.detectChanges();
    http.expectOne('/api/admin/sesi').flush({ sesi: [] });
    (await vi.waitFor(() => http.expectOne('/api/admin/hasil'))).flush({
      hasil: [VALID, TIDAK_SELESAI, BELUM, TIDAK_VALID],
      interval_detik: 26,
      ketentuan: KETENTUAN,
      dimensi_papi: NAMA_DIMENSI,
      terpotong: false,
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(barisHasil().length).toBe(4);
    });
  }

  afterEach(() => http.verify());

  it('sel Papikostik: kotak kode + proporsi (prototipe "K 56%") tanpa warna; hasil lewat tooltip dan teks pembaca layar', async () => {
    await buka();
    const [valid, henti, belum, kurang] = barisHasil();
    const chip = [...papi(valid).querySelectorAll('.proporsi-dimensi')];
    // Teks terlihat = kode dan proporsi; ", Sesuai" hanya untuk pembaca layar (.sr-only).
    expect(chip.map((c) => [teks(c), teks(c.querySelector('.kode-dimensi')), teks(c.querySelector('.sr-only'))])).toEqual([
      ['A 67%, Sesuai', 'A', ', Sesuai'],
      ['B 44%, Belum sesuai', 'B', ', Belum sesuai'],
    ]);
    expect(papi(valid).querySelector('[data-nada]')).toBeNull();
    expect(chip.map((c) => c.getAttribute('title'))).toEqual([
      'Dimensi A (A): 6 dari 9 (67%), Sesuai',
      'Dimensi B (B): 4 dari 9 (44%), Belum sesuai',
    ]);
    expect(teks(papi(henti))).toBe('Tidak selesai (74/90)');
    expect(teks(papi(belum))).toBe('Belum dihitung');
    expect(teks(papi(kurang))).toBe('Hasil tidak valid: jawaban belum lengkap (40/90)');
    // Tanpa catatan perhatian untuk Papikostik.
    expect(barisHasil().map((b) => teks(b.querySelector('td[data-l="Perhatian"]')))).toEqual(['—', '—', '—', '—']);
  });

  it('panel baris: nama dimensi penentu, proporsi, skor dari maksimal (prototipe v54)', async () => {
    await buka();
    barisHasil()[0].querySelector<HTMLButtonElement>('.tombol-buka')!.click();
    fixture.detectChanges();
    const panel = akar().querySelector('.panel-detail-hasil')!;
    expect(teks(panel)).toContain('Gaya kerja (Papikostik)');
    const isi = [...panel.querySelectorAll('.daftar-skor div')].map((d) => [teks(d.querySelector('dt')), teks(d.querySelector('dd'))]);
    expect(isi).toEqual([
      ['Dimensi A (A)', '67% 6 dari 9, Sesuai'],
      ['Dimensi B (B)', '44% 4 dari 9, Belum sesuai'],
    ]);
    expect([...panel.querySelectorAll<HTMLElement>('.batang-proporsi i')].map((i) => i.style.width)).toEqual(['67%', '44%']);
  });

  it('Detail jawaban Papikostik: kode dimensi per nomor tanpa benar/salah', async () => {
    await buka();
    barisHasil()[0].querySelector<HTMLButtonElement>('button[title="Detail jawaban"]')!.click();
    const jawaban = [
      { nomor: 1, jawaban: 'A', dimensi: 'C' },
      { nomor: 2, jawaban: 'B', dimensi: 'D' },
      { nomor: 3, jawaban: null, dimensi: null },
    ];
    (await vi.waitFor(() => http.expectOne('/api/admin/ujian/11/jawaban'))).flush({ jenis_tes: 'PAPI', jawaban });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(akar().querySelectorAll('.sel-jawaban').length).toBe(3);
    });
    expect(teks(akar().querySelector('.ringkas-jawaban strong'))).toBe('Dijawab 2 dari 3');
    expect([...akar().querySelectorAll('.sel-jawaban')].map(teks)).toEqual(['1C', '2D', '3–']);
    expect(akar().querySelector('.sel-jawaban.benar, .sel-jawaban.salah')).toBeNull();
    expect(teks(akar())).not.toContain('Benar 0');
  });

  it('Detail jawaban Papikostik tidak selesai: penjelasan tanpa memanggil server', async () => {
    await buka();
    barisHasil()[1].querySelector<HTMLButtonElement>('button[title="Detail jawaban"]')!.click();
    fixture.detectChanges();
    expect(teks(akar())).toContain('Tes ini tidak selesai');
    http.expectNone('/api/admin/ujian/12/jawaban');
  });
});

describe('Papikostik: Review peserta', () => {
  let fixture: ComponentFixture<ReviewPeserta>;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  function buka(b: BarisHasil): void {
    fixture = TestBed.createComponent(ReviewPeserta);
    fixture.componentRef.setInput('peserta', kelompokkanPeserta([b])[0]);
    fixture.componentRef.setInput('intervalDetik', 26);
    fixture.componentRef.setInput('ketentuan', KETENTUAN);
    fixture.componentRef.setInput('namaDimensi', new Map(NAMA_DIMENSI.map((d) => [d.kode, d.nama])));
    fixture.detectChanges();
  }

  it('hasil valid: tanpa Hasil per tes, kecocokan bernama di kartu sendiri, tabel 20 dimensi bernama dengan legenda, tanpa warna', () => {
    buka(VALID);
    expect(teks(akar())).not.toContain('Hasil per tes');
    const analisa = akar().querySelector('.analisa-gaya-kerja')!;
    expect(teks(analisa)).toContain('durasi 16:40 (anjuran 15:00) · kelebihan 1:40');
    const cocok = akar().querySelector('.analisa-kecocokan')!;
    expect(teks(cocok)).toContain('Hanya dimensi penentu level yang diseleksi: Foreman');
    expect(teks(cocok.querySelector('app-catatan'))).toContain('Dimensi A (A): skor 6, ketentuan skor ≥ 5.');
    const sel = (tr: Element): string[] => [...tr.querySelectorAll('td')].map(teks);
    const tabelCocok = cocok.querySelector('table')!;
    const tabelDimensi = analisa.querySelector('table')!;
    expect([...tabelCocok.querySelectorAll('tbody tr')].map(sel)).toEqual([
      ['Dimensi A (A)', '67%', 'Sesuai'],
      ['Dimensi B (B)', '44%', 'Belum sesuai'],
    ]);
    expect(tabelDimensi.classList).toContain('tabel-dimensi-papi');
    const dimensi = [...tabelDimensi.querySelectorAll('tbody tr')];
    expect(dimensi.length).toBe(20);
    expect(sel(dimensi[0])).toEqual(['A - Dimensi A', '9', 'Tinggi']);
    // Tanpa nama dari server: kode saja.
    expect(sel(dimensi[19])).toEqual(['T', '1', 'Rendah']);
    // Legenda rentang dari ketentuan server, tertinggi dulu.
    expect(teks(analisa)).toContain('Urutan dimensi mengikuti instrumen · skor maksimal 9 Tinggi 6-9 Sedang 4-5 Rendah 0-3');
    // Rendah tidak diwarnai di layar (hanya di PDF); Ekstrem hanya di Excel.
    expect(tabelDimensi.querySelector('[data-nada], .flag')).toBeNull();
    expect(teks(tabelDimensi)).not.toContain('Ekstrem');
    // Interpretasi tidak pernah ada di layar.
    expect(teks(akar())).not.toMatch(/interpretasi:/i);
  });

  it('tidak selesai: penjelasan batas pengaman, tanpa skor', () => {
    buka(TIDAK_SELESAI);
    const analisa = teks(akar().querySelector('.analisa-gaya-kerja'));
    expect(analisa).toContain('Tes dihentikan karena tidak ada jawaban baru selama 30 menit.');
    expect(analisa).toContain('74 dari 90 nomor terjawab. Tanpa skor dan interpretasi.');
    expect(akar().querySelector('.tabel-dimensi-papi')).toBeNull();
  });

  it('tidak valid dan belum dihitung: tanpa skor dan interpretasi', () => {
    buka(TIDAK_VALID);
    expect(teks(akar().querySelector('.analisa-gaya-kerja'))).toContain('Hasil tidak valid: jawaban belum lengkap (40/90). Tanpa skor dan interpretasi.');
    buka(BELUM);
    expect(teks(akar().querySelector('.analisa-gaya-kerja'))).toContain('Belum dihitung. Tanpa skor dan interpretasi.');
  });
});
