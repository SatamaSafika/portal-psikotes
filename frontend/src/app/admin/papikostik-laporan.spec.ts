// Papikostik di Cetak PDF dan Ekspor Excel (B-08 commit 3). Data DUMMY: domain contoh.test, kode dimensi, skor,
// dan teks norma rekaan (bukan norma asli).
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { kelompokkanPeserta, perluNormaPapi } from './admin-alat';
import { AdminHasil } from './admin-hasil';
import type { BarisHasil, HasilRinciPapi, KetentuanTes, NormaPapi } from './admin-model';
import { lembarLaporan } from './laporan-excel';
import { LaporanPeserta } from './laporan-peserta';

const KETENTUAN: KetentuanTes = {
  KORAN: { durasi_detik: 572, interval_detik: 26, jumlah_interval: 22, kewajaran_kualitas_maks_persen: 30 },
  TIU5: { durasi_detik: 600, jumlah_soal: 30 },
  TIU6: { durasi_detik: 600, jumlah_soal: 8, butir_per_soal: 5 },
  PAPI: { anjuran_detik: 900, jumlah_nomor: 90, skor_maks: 9, batas_pengaman_detik: 1800 },
};

const KODE = 'ABCDEFGHIJKLMNOPQRST'.split('');
const SKOR = [9, 8, 7, 6, 6, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 1, 1];
const kategori = (s: number): string => (s >= 6 ? 'Tinggi' : s >= 4 ? 'Sedang' : 'Rendah');
const RINCI: HasilRinciPapi = {
  jenis: 'PAPI',
  valid: true,
  alasan_tidak_valid: null,
  jumlah_dijawab: 90,
  jumlah_nomor: 90,
  dimensi: KODE.map((kode, i) => ({ kode, skor: SKOR[i], kategori: kategori(SKOR[i]), ekstrem: SKOR[i] <= 1 || SKOR[i] >= 8 })),
  kecocokan: [
    { dimensi: 'A', skor: 9, proporsi_persen: 100, arah: '>=', ambang: 5, sesuai: true },
    { dimensi: 'I', skor: 4, proporsi_persen: 44, arah: '>=', ambang: 5, sesuai: false },
  ],
  durasi_detik: 1000,
  anjuran_detik: 900,
  kelebihan_detik: 100,
};

const teks3 = (kode: string) => ({
  Tinggi: { interpretasi: `Interpretasi ${kode} tinggi`, kesimpulan: `Kesimpulan ${kode} tinggi` },
  Sedang: { interpretasi: `Interpretasi ${kode} sedang`, kesimpulan: `Kesimpulan ${kode} sedang` },
  Rendah: { interpretasi: `Interpretasi ${kode} rendah`, kesimpulan: `Kesimpulan ${kode} rendah` },
});
// Dimensi T sengaja tidak ada di norma: laporan menulis "Teks norma tidak tersedia", tidak mengarang.
const NORMA: NormaPapi = {
  bank_versi: 'v1',
  versi: 'uji',
  dimensi: KODE.filter((k) => k !== 'T').map((kode) => ({ kode, nama: `Dimensi ${kode}`, ...teks3(kode) })),
  definisi_penentu: {
    FOREMAN: { A: { nama: 'Dimensi A', definisi: 'Definisi A rekaan' }, I: { nama: 'Dimensi I', definisi: 'Definisi I rekaan' } },
  },
};

const baris = (ujian_id: number, email: string, ubah: Partial<BarisHasil>): BarisHasil => ({
  ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-12-11', jenis_tes: 'PAPI', level: 'FOREMAN', mode: 'INDIVIDU',
  email, nama: email.split('@')[0], status: 'DIKIRIM', selesai_pada: null, jumlah_benar: null, jumlah_salah: null,
  jumlah_dijawab: 90, n_koran: null, kategori: null, skor_akhir: null, ringkasan_interval: null, hasil_rinci: RINCI,
  persetujuan_pada: null, persetujuan_versi: null, catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
});

const VALID = baris(11, 'valid@contoh.test', {});
const TIDAK_SELESAI = baris(12, 'henti@contoh.test', { status: 'TIDAK_SELESAI', jumlah_dijawab: 74, hasil_rinci: null });
const TIU = baris(13, 'operator@contoh.test', { jenis_tes: 'TIU5', level: 'OPERATOR', hasil_rinci: null, jumlah_benar: 20, kategori: 'Baik', skor_akhir: 4 });

const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Papikostik: Laporan Peserta (Cetak PDF)', () => {
  let fixture: ComponentFixture<LaporanPeserta>;
  const akar = (): HTMLElement => fixture.nativeElement;

  function buka(b: BarisHasil, norma: NormaPapi | null = NORMA): void {
    fixture = TestBed.createComponent(LaporanPeserta);
    fixture.componentRef.setInput('peserta', kelompokkanPeserta([b])[0]);
    fixture.componentRef.setInput('intervalDetik', 26);
    fixture.componentRef.setInput('norma', norma);
    fixture.componentRef.setInput('ketentuan', KETENTUAN);
    fixture.detectChanges();
  }

  it('Analisa Tes Gaya Kerja: 20 dimensi dengan interpretasi dan kesimpulan; hanya Rendah disorot merah', () => {
    buka(VALID);
    expect([...akar().querySelectorAll('h3')].map(teks)).toEqual(['Analisa Tes Gaya Kerja', 'Analisis Kecocokan Gaya Kerja dengan Jabatan']);
    const tr = [...akar().querySelectorAll<HTMLTableRowElement>('.tabel-papi tbody tr')];
    expect(tr.length).toBe(20);
    expect([...tr[0].querySelectorAll('td')].map(teks)).toEqual(['A - Dimensi A', '9', 'Tinggi', 'Interpretasi A tinggi', 'Kesimpulan A tinggi']);
    expect([...tr[15].querySelectorAll('td')].map(teks)).toEqual(['P - Dimensi P', '3', 'Rendah', 'Interpretasi P rendah', 'Kesimpulan P rendah']);
    // Rendah: baris dan kategori disorot; Tinggi/Sedang tidak.
    expect(tr.filter((r) => r.classList.contains('flag')).map((r) => teks(r.querySelector('td')))).toEqual([
      'P - Dimensi P', 'Q - Dimensi Q', 'R - Dimensi R', 'S - Dimensi S', 'T',
    ]);
    expect(tr[15].querySelector('td.flagc')).not.toBeNull();
    // Teks yang tidak ada di norma tidak dikarang.
    expect([...tr[19].querySelectorAll('td')].map(teks)).toEqual(['T', '1', 'Rendah', 'Teks norma tidak tersedia', 'Teks norma tidak tersedia']);
    expect([...akar().querySelectorAll('.tabel-durasi td')].map(teks)).toEqual(['16:40', '15:00', '1:40']);
  });

  it('Analisis Kecocokan: kolom persis Contoh Laporan, penjelasan terpisah, tanpa ketentuan; Belum sesuai tidak disorot', () => {
    buka(VALID);
    expect([...akar().querySelectorAll('.tabel-kecocokan th')].map(teks)).toEqual(['Level', 'Dimensi', 'Penjelasan', 'Proporsi Skor', 'Hasil']);
    const tr = [...akar().querySelectorAll('.tabel-kecocokan tbody tr')];
    expect(tr.map((r) => [...r.querySelectorAll('td')].map(teks))).toEqual([
      ['Foreman', 'Dimensi A (A)', 'Definisi A rekaan', '100%', 'Sesuai'],
      ['Dimensi I (I)', 'Definisi I rekaan', '44%', 'Belum sesuai'],
    ]);
    expect(tr[0].querySelector('td')!.getAttribute('rowspan')).toBe('2');
    expect(akar().querySelector('.tabel-kecocokan .flag, .tabel-kecocokan .flagc')).toBeNull();
  });

  it('norma belum dimuat: keterangan jujur, teks diganti "Teks norma tidak tersedia"', () => {
    buka(VALID, null);
    expect(teks(akar().querySelector('.laporan-papi'))).toContain('Norma Papikostik belum dimuat');
    expect(teks(akar().querySelector('.tabel-papi tbody tr td:nth-child(4)'))).toBe('Teks norma tidak tersedia');
  });

  it('tidak selesai: keterangan tanpa tabel skor dan tanpa bagian kecocokan', () => {
    buka(TIDAK_SELESAI);
    expect(teks(akar().querySelector('.laporan-papi'))).toContain('Tidak selesai (74/90). Skor dan interpretasi tidak tersedia.');
    expect(akar().querySelector('.tabel-papi')).toBeNull();
    expect(akar().querySelector('.tabel-kecocokan')).toBeNull();
  });

  it('peserta Operator tanpa Papikostik: tidak ada bagian gaya kerja', () => {
    buka(TIU, null);
    expect(akar().querySelector('.laporan-papi')).toBeNull();
  });
});

describe('Papikostik: Ekspor Excel', () => {
  const ket = { waktu: '2026-12-11 10:00:00', jenis: '' as const, sesi: '', tanggal: '' };
  const peserta = kelompokkanPeserta([VALID, TIDAK_SELESAI]);

  it('lembar Papikostik: 20 baris per hasil valid, satu baris keadaan untuk yang tidak selesai', () => {
    const l = lembarLaporan(peserta, ket, { norma: NORMA, ketentuan: KETENTUAN });
    expect(l.map((x) => x.nama)).toEqual(['Rekap Peserta', 'Papikostik', 'Keterangan']);
    const papi = l[1];
    const kol = (judul: string): number => papi.kolom.findIndex((k) => k.judul === judul);
    expect(papi.baris.length).toBe(21);
    const a = papi.baris.find((b) => b[kol('Kode')] === 'A')!;
    expect([a[kol('Level')], a[kol('Keadaan hasil')], a[kol('Durasi (detik)')], a[kol('Kelebihan (detik)')]]).toEqual(['Foreman', 'Valid', 1000, 100]);
    expect([a[kol('Skor')], a[kol('Kategori')], a[kol('Ekstrem')], a[kol('Interpretasi')], a[kol('Kesimpulan')]]).toEqual([
      9, 'Tinggi', 'Ya', 'Interpretasi A tinggi', 'Kesimpulan A tinggi',
    ]);
    expect([a[kol('Penentu level')], a[kol('Ketentuan')], a[kol('Proporsi (%)')], a[kol('Kecocokan')]]).toEqual(['Ya', 'skor ≥ 5', 100, 'Sesuai']);
    const c = papi.baris.find((b) => b[kol('Kode')] === 'C')!;
    expect([c[kol('Ekstrem')], c[kol('Penentu level')], c[kol('Kecocokan')]]).toEqual(['', '', '']);
    // Highlight (B-14, D-35): Skor dan Kategori hanya untuk dimensi Rendah; Tinggi/Sedang tanpa warna.
    const disorot = (v: unknown): boolean => typeof v === 'object' && v !== null;
    const valid = papi.baris.filter((b) => b[kol('Keadaan hasil')] === 'Valid');
    const kategori = (b: (typeof valid)[number]): unknown => (disorot(b[kol('Kategori')]) ? (b[kol('Kategori')] as { nilai: unknown }).nilai : b[kol('Kategori')]);
    expect(valid.some((b) => kategori(b) === 'Rendah')).toBe(true);
    for (const b of valid) {
      const rendah = kategori(b) === 'Rendah';
      expect([disorot(b[kol('Skor')]), disorot(b[kol('Kategori')]), disorot(b[kol('Kecocokan')])]).toEqual([rendah, rendah, false]);
    }
    const t = papi.baris.find((b) => b[kol('Kode')] === 'T')!;
    expect([t[kol('Dimensi')], t[kol('Interpretasi')]]).toEqual(['Teks norma tidak tersedia', 'Teks norma tidak tersedia']);
    const henti = papi.baris.find((b) => b[1] === 'henti@contoh.test')!;
    expect(henti[kol('Status')]).toBe('Tidak selesai');
    expect(henti[kol('Keadaan hasil')]).toBe('Tidak selesai (74/90)');
    expect(henti.length).toBe(kol('Keadaan hasil') + 1);
  });

  it('rekap: kolom Papikostik Kecocokan', () => {
    const rekap = lembarLaporan(peserta, ket, { norma: NORMA, ketentuan: KETENTUAN })[0];
    const i = rekap.kolom.findIndex((k) => k.judul === 'Papikostik Kecocokan');
    expect(rekap.baris.map((b) => b[i])).toEqual(['A Sesuai · I Belum sesuai', 'Tidak selesai (74/90)']);
  });
});

describe('Papikostik: norma dimuat sebelum Cetak PDF / Ekspor Excel', () => {
  let fixture: ComponentFixture<AdminHasil>;
  let http: HttpTestingController;
  const akar = (): HTMLElement => fixture.nativeElement;
  const tombol = (label: string): HTMLButtonElement =>
    [...akar().querySelectorAll<HTMLButtonElement>('.aksi-ekspor button')].find((b) => teks(b).startsWith(label))!;

  async function buka(hasil: BarisHasil[]): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminHasil);
    fixture.detectChanges();
    http.expectOne('/api/admin/sesi').flush({ sesi: [] });
    (await vi.waitFor(() => http.expectOne('/api/admin/hasil'))).flush({ hasil, interval_detik: 26, ketentuan: KETENTUAN, terpotong: false });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(akar().querySelectorAll('tr.baris-hasil').length).toBe(hasil.length);
    });
  }

  afterEach(() => http.verify());

  it('norma belum tersedia (503): Cetak PDF ditolak dengan pesan jelas; setelah tersedia, dicetak dan norma tidak diminta ulang', async () => {
    const cetak = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await buka([VALID]);

    tombol('Cetak PDF').click();
    http.expectOne('/api/admin/papikostik/norma').flush(
      { pesan: 'Norma Papikostik belum tersedia di server', kode: 'NORMA_TIDAK_TERSEDIA' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar().querySelector('.kotak-galat'))).toContain('Norma Papikostik belum tersedia di server');
    });
    expect(cetak).not.toHaveBeenCalled();
    expect(akar().querySelectorAll('.area-cetak app-laporan-peserta').length).toBe(0);

    tombol('Cetak PDF').click();
    http.expectOne('/api/admin/papikostik/norma').flush(NORMA);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(cetak).toHaveBeenCalledTimes(1);
    });
    expect(akar().querySelector('.kotak-galat')).toBeNull();
    expect(teks(akar().querySelector('.area-cetak .tabel-papi'))).toContain('Interpretasi A tinggi');

    // Norma sudah ada: cetak berikutnya tanpa permintaan baru (http.verify di afterEach).
    tombol('Cetak PDF').click();
    await vi.waitFor(() => expect(cetak).toHaveBeenCalledTimes(2));
    cetak.mockRestore();
  });

  it('galat jaringan saat memuat norma: Ekspor Excel ditolak dan pesannya menyebut sebabnya', async () => {
    await buka([VALID]);
    tombol('Ekspor Excel').click();
    http.expectOne('/api/admin/papikostik/norma').error(new ProgressEvent('error'), { status: 0 });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar().querySelector('.kotak-galat'))).toBe(
        'Norma Papikostik gagal dimuat, laporan belum dicetak atau diekspor. Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
      );
    });
  });

  it('tanpa Papikostik valid (Operator, atau Papikostik tidak selesai): norma tidak diminta', async () => {
    expect(perluNormaPapi(kelompokkanPeserta([TIU, TIDAK_SELESAI]))).toBe(false);
    const cetak = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await buka([TIU, TIDAK_SELESAI]);
    tombol('Cetak PDF').click();
    await vi.waitFor(() => expect(cetak).toHaveBeenCalledTimes(1));
    http.expectNone('/api/admin/papikostik/norma');
    cetak.mockRestore();
  });
});
