// Tabel Hasil final prototipe v54 (B-11, D-18). Data DUMMY (domain contoh.test).
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { AdminHasil } from './admin-hasil';
import type { BarisHasil, HasilRinciKoran, NilaiAspek } from './admin-model';

const aspek = (skor: number | null, kategori: string | null): NilaiAspek => ({ nilai: skor, skor, kategori });
const RINCI: HasilRinciKoran = {
  versi_skema: 1,
  ketahanan: aspek(2, 'Kurang'),
  kualitas: aspek(4, 'Baik'),
  ketelitian: aspek(3, 'Rata-Rata'),
  kestabilan: aspek(5, 'Baik Sekali'),
  rata_rata_benar: 12,
  interval_dihitung: 22,
  lolos_kewajaran: false,
  alasan_kewajaran: ['interval_kosong'],
};

const baris = (ujian_id: number, email: string, nama: string, ubah: Partial<BarisHasil>): BarisHasil => ({
  ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-12-07', jenis_tes: 'KORAN', level: 'OPERATOR', mode: 'INDIVIDU',
  email, nama, status: 'DIKIRIM', selesai_pada: null, jumlah_benar: 200, jumlah_salah: 10, jumlah_dijawab: 210, n_koran: 9,
  kategori: 'Kurang', skor_akhir: 2, ringkasan_interval: null, hasil_rinci: null, persetujuan_pada: null, persetujuan_versi: null,
  catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
});

const HASIL: BarisHasil[] = [
  // Peserta 1: Koran dengan 4 aspek (Ketahanan 2, tidak lolos kewajaran) + TIU 5.
  baris(1, 'satu@contoh.test', 'Peserta Satu', { hasil_rinci: RINCI }),
  baris(2, 'satu@contoh.test', 'Peserta Satu', { jenis_tes: 'TIU5', kategori: 'Baik', skor_akhir: 4, n_koran: null }),
  // Peserta 2: hanya TIU 6 Kurang Sekali (1 catatan perhatian, D-20).
  baris(3, 'dua@contoh.test', 'Peserta Dua', { jenis_tes: 'TIU6', kategori: 'Kurang Sekali', skor_akhir: 1, n_koran: null }),
  // Peserta 3: hanya TIU 6 Baik (tanpa catatan perhatian).
  baris(4, 'tiga@contoh.test', 'Peserta Tiga', { jenis_tes: 'TIU6', kategori: 'Baik', skor_akhir: 4, n_koran: null }),
];

describe('Hasil dan laporan: tabel final v54 (B-11)', () => {
  let fixture: ComponentFixture<AdminHasil>;

  async function buka(hasil: BarisHasil[] = HASIL, terpotong = false): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminHasil);
    fixture.detectChanges();
    http.expectOne('/api/admin/sesi').flush({ sesi: [] });
    (await vi.waitFor(() => http.expectOne('/api/admin/hasil'))).flush({ hasil, interval_detik: 26, terpotong });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(barisHasil().length).toBe(3);
    });
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  const akar = (): HTMLElement => fixture.nativeElement;
  const barisHasil = (): HTMLElement[] => [...akar().querySelectorAll<HTMLElement>('tr.baris-hasil')];
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const sel = (b: HTMLElement, label: string): HTMLElement => b.querySelector<HTMLElement>(`td[data-l="${label}"]`)!;
  async function segarkan(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('lima grup kolom dan sub-kolom Hasil tes urut baku', async () => {
    await buka();
    expect([...akar().querySelectorAll('tr.grup-kepala th')].map((th) => th.childNodes[0].textContent!.trim())).toEqual([
      'Peserta', 'Sesi', 'Hasil tes', 'Perhatian', 'Aksi',
    ]);
    expect([...akar().querySelectorAll('tr.sub-kepala th')].map((th) => th.childNodes[0].textContent!.trim())).toEqual([
      'Kraepelin', 'TIU 5', 'TIU 6', 'Papikostik', 'SJT',
    ]);
  });

  it('Kraepelin 4 chip berurutan dengan nada tanpa merah; tidak diujikan dan Papikostik/SJT tampil "—"', async () => {
    await buka();
    const [satu, dua] = barisHasil();
    const chip = [...sel(satu, 'Kraepelin').querySelectorAll('.skor-chip')];
    expect(chip.map((c) => [teks(c), c.getAttribute('data-nada'), c.getAttribute('aria-label')])).toEqual([
      ['2', 'rendah', 'Ketahanan: 2 (Kurang)'],
      ['4', 'baik', 'Kualitas: 4 (Baik)'],
      ['3', 'tengah', 'Ketelitian: 3 (Rata-Rata)'],
      ['5', 'baik-sekali', 'Kestabilan: 5 (Baik Sekali)'],
    ]);
    const tiu5 = sel(satu, 'TIU 5');
    expect([teks(tiu5.querySelector('b')), teks(tiu5.querySelector('.kategori-chip'))]).toEqual(['4', 'Baik']);
    expect(tiu5.querySelector('.kategori-chip')!.getAttribute('data-nada')).toBe('baik');
    expect(teks(sel(satu, 'TIU 6'))).toBe('—');
    expect(teks(sel(dua, 'Kraepelin'))).toBe('—');
    expect(teks(sel(satu, 'Papikostik'))).toBe('—');
    expect(teks(sel(satu, 'SJT'))).toBe('—');
    // K-21: tidak ada pewarnaan kategori lama (data-skor) di tabel.
    expect(akar().querySelector('.tabel-hasil [data-skor]')).toBeNull();
    expect(teks(sel(satu, 'Peserta'))).toContain('Operator');
  });

  it('kartu Peserta dan Hasil tes: rincian per level dan per tes urut baku, hanya yang ada datanya, jumlahnya sama dengan total', async () => {
    const [a, b, c, d] = HASIL;
    await buka([{ ...d, level: 'SENIOR_MANAGER' }, { ...a, level: 'FOREMAN' }, { ...b, level: 'FOREMAN' }, c]);
    const kartu = [...akar().querySelectorAll('.tumpuk-ringkasan .kartu-ringkasan')];
    expect(kartu.map((k) => teks(k.querySelector('.kepala-ringkasan')))).toEqual(['Peserta 3 level jabatan 3', 'Hasil tes 3 jenis tes 4']);
    expect(kartu.map((k) => [...k.querySelectorAll('.rincian-ringkasan li')].map(teks))).toEqual([
      ['Operator 1', 'Foreman 1', 'Senior Manager 1'],
      ['Kraepelin 1', 'TIU 5 1', 'TIU 6 2'],
    ]);
  });

  it('data terpotong di server: rincian per level dan per tes tidak ditampilkan', async () => {
    await buka(HASIL, true);
    expect(akar().querySelector('.rincian-ringkasan')).toBeNull();
    expect(teks(akar().querySelector('.tumpuk-ringkasan'))).toContain('Rincian tidak ditampilkan karena data belum lengkap.');
  });

  it('kartu dan pill Perlu perhatian: Kraepelin dan TIU Kurang dihitung (D-20), pill menyaring baris', async () => {
    await buka();
    const kartu = akar().querySelector('.ringkasan-perhatian')!;
    expect(teks(kartu.querySelector('.kepala-ringkasan'))).toBe('Perlu perhatian dari 3 peserta · 3 catatan 2');
    // Email tidak tampil di tabel (prototipe v54).
    expect(teks(akar().querySelector('.tabel-hasil'))).not.toContain('@contoh.test');
    expect([...kartu.querySelectorAll('.judul-grup, .grup-perhatian li')].map(teks)).toEqual([
      'Kraepelin', 'Ketahanan Kurang 1', 'Tidak lolos cek kewajaran 1', 'TIU 6', 'Kurang Sekali 1',
    ]);
    const bar = [...kartu.querySelectorAll<HTMLElement>('.bar-perhatian i')].map((b) => Math.round(parseFloat(b.style.width)));
    expect(bar).toEqual([33, 33, 33]);
    expect(barisHasil().map((b) => teks(sel(b, 'Perhatian')))).toEqual(['2 catatan', '1 catatan', '—']);

    const pill = [...akar().querySelectorAll<HTMLButtonElement>('.pill-tampilan .pill')];
    expect(teks(pill[1])).toBe('Perlu perhatian 2');
    pill[1].click();
    await segarkan();
    expect(barisHasil().map((b) => teks(b.querySelector('strong')))).toEqual(['Peserta Satu', 'Peserta Dua']);
    expect(pill[1].getAttribute('aria-pressed')).toBe('true');
    pill[0].click();
    await segarkan();
    expect(barisHasil().length).toBe(3);
  });

  it('B-12: Review dan Detail jawaban tampil penuh; Kembali/Tutup memulihkan tabel dengan pill tetap', async () => {
    await buka();
    // Pill Perlu perhatian aktif, lalu buka Review peserta pertama.
    akar().querySelectorAll<HTMLButtonElement>('.pill-tampilan .pill')[1].click();
    await segarkan();
    barisHasil()[0].querySelector<HTMLButtonElement>('.tombol-aksi-utama')!.click();
    await segarkan();
    expect(akar().querySelector('.tabel-hasil')).toBeNull();
    expect(teks(akar().querySelector('.kepala-review h1'))).toBe('Laporan peserta');

    // Detail jawaban dari Review: tab urut baku, Koran dulu (memuat jawaban Koran).
    const http = TestBed.inject(HttpTestingController);
    [...akar().querySelectorAll<HTMLButtonElement>('.kepala-review button')].find((b) => teks(b) === 'Detail jawaban')!.click();
    (await vi.waitFor(() => http.expectOne('/api/admin/ujian/1/jawaban'))).flush({
      jenis_tes: 'KORAN',
      jawaban: [{ nomor: 1, jawaban: '3', benar: true, waktu_ms: 500 }, { nomor: 2, jawaban: null, benar: null, waktu_ms: null }],
    });
    await segarkan();
    expect([...akar().querySelectorAll('.pilih-tes-detail [role="tab"]')].map(teks)).toEqual(['Tes Koran / Kraepelin', 'TIU 5']);
    expect(teks(akar().querySelector('.ringkas-jawaban strong'))).toBe('Benar 1, salah 0, kosong 1');

    // Tutup Detail kembali ke Review; Kembali ke tabel dengan pill Perlu perhatian masih aktif.
    akar().querySelector<HTMLButtonElement>('.kartu-detail-jawaban .tombol-tautan')!.click();
    await segarkan();
    expect(akar().querySelector('.kepala-review')).not.toBeNull();
    [...akar().querySelectorAll<HTMLButtonElement>('.kepala-review button')].find((b) => teks(b) === 'Kembali')!.click();
    await segarkan();
    expect(barisHasil().map((b) => teks(b.querySelector('strong')))).toEqual(['Peserta Satu', 'Peserta Dua']);
    expect(akar().querySelectorAll('.pill-tampilan .pill')[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('Ekspor Excel di Review Foreman ke atas hanya berisi peserta yang dibuka', async () => {
    await buka(HASIL.map((b) => (b.ujian_id === 1 ? { ...b, level: 'FOREMAN' } : b)).filter((b) => b.ujian_id !== 2));
    const berkas: Blob[] = [];
    const asli = { buat: URL.createObjectURL, cabut: URL.revokeObjectURL };
    URL.createObjectURL = (b: Blob | MediaSource) => (berkas.push(b as Blob), 'blob:uji');
    URL.revokeObjectURL = () => undefined;
    const klik = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      barisHasil()[0].querySelector<HTMLButtonElement>('.tombol-aksi-utama')!.click();
      await segarkan();
      [...akar().querySelectorAll<HTMLButtonElement>('.kepala-review button')].find((b) => teks(b) === 'Ekspor Excel')!.click();
      await vi.waitFor(() => expect(berkas.length).toBe(1));
      const isi = new TextDecoder().decode(await berkas[0].arrayBuffer());
      expect(isi).toContain('Peserta Satu');
      expect(isi).not.toContain('Peserta Dua');
      expect(isi).not.toContain('Peserta Tiga');
    } finally {
      klik.mockRestore();
      URL.createObjectURL = asli.buat;
      URL.revokeObjectURL = asli.cabut;
    }
  });

  it('B-13: ikon Cetak dan tombol Review membuka Pratinjau cetak PDF; Unduh PDF mencetak; Kembali ke laporan pulang ke asal', async () => {
    await buka();
    const cetak = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const tombolPratinjau = (label: string): HTMLButtonElement =>
      [...akar().querySelectorAll<HTMLButtonElement>('.pratinjau-cetak .kepala-review button')].find((b) => teks(b) === label)!;

    // Dari ikon Cetak di baris tabel.
    barisHasil()[0].querySelector<HTMLButtonElement>('[aria-label="Cetak PDF Peserta Satu"]')!.click();
    await segarkan();
    expect(akar().querySelector('.tabel-hasil')).toBeNull();
    expect(teks(akar().querySelector('.pratinjau-cetak h1'))).toBe('Pratinjau cetak PDF');
    expect(teks(akar().querySelector('.pratinjau-cetak .kotak-info'))).toContain('Pratinjau PDF mengikuti template laporan HC.');
    expect(teks(akar().querySelector('.pratinjau-cetak .laporan-identitas'))).toContain('Peserta Satu');
    // B-2: kertas A4 di wadah bergulir yang bisa difokus keyboard; area cetak tidak memakai wadah itu.
    expect(akar().querySelector('.gulir-kertas > app-laporan-peserta')).not.toBeNull();
    expect(akar().querySelector('.gulir-kertas')!.getAttribute('tabindex')).toBe('0');
    expect(akar().querySelector('.area-cetak .gulir-kertas')).toBeNull();
    expect(cetak).not.toHaveBeenCalled();

    // Unduh PDF: laporan dirender di area cetak lalu dialog cetak browser.
    tombolPratinjau('Unduh PDF').click();
    await segarkan();
    expect(akar().querySelectorAll('.area-cetak app-laporan-peserta').length).toBe(1);
    expect(cetak).toHaveBeenCalledTimes(1);

    // Kembali ke laporan dari tabel: kembali ke tabel.
    tombolPratinjau('Kembali ke laporan').click();
    await segarkan();
    expect(barisHasil().length).toBe(3);

    // Dari Review: Kembali ke laporan kembali ke Review.
    barisHasil()[0].querySelector<HTMLButtonElement>('.tombol-aksi-utama')!.click();
    await segarkan();
    [...akar().querySelectorAll<HTMLButtonElement>('.kepala-review button')].find((b) => teks(b) === 'Cetak PDF')!.click();
    await segarkan();
    expect(akar().querySelector('.pratinjau-cetak')).not.toBeNull();
    tombolPratinjau('Kembali ke laporan').click();
    await segarkan();
    expect(teks(akar().querySelector('.kepala-review h1'))).toBe('Laporan peserta');
    cetak.mockRestore();
  });

  it('Cetak PDF di toolbar mencetak semua baris yang tampil, satu laporan per peserta', async () => {
    await buka();
    const cetak = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const tombol = [...akar().querySelectorAll<HTMLButtonElement>('button')].find((b) => teks(b) === 'Cetak PDF')!;
    tombol.click();
    await segarkan();
    expect([...akar().querySelectorAll('.area-cetak app-laporan-peserta .laporan-identitas tr:first-child td')].map(teks)).toEqual([
      ': Peserta Satu', ': Peserta Dua', ': Peserta Tiga',
    ]);
    expect(cetak).toHaveBeenCalledTimes(1);
    cetak.mockRestore();
  });

  it('chevron membuka dan menutup baris detail: skor per tes, cek kewajaran, catatan, tautan review', async () => {
    await buka();
    const tombol = barisHasil()[0].querySelector<HTMLButtonElement>('.tombol-buka')!;
    expect(tombol.getAttribute('aria-expanded')).toBe('false');
    tombol.click();
    await segarkan();
    expect(tombol.getAttribute('aria-expanded')).toBe('true');
    const detail = akar().querySelector<HTMLElement>('tr.baris-detail')!;
    expect(detail.id).toBe(tombol.getAttribute('aria-controls'));
    expect(teks(detail)).toContain('Kinerja (Kraepelin)');
    expect(teks(detail)).toContain('Cek kewajaran: tidak lolos');
    // H-8 (D-37): cukup jumlah, tanpa daftar butir; rincian ditandai di Cetak PDF dan Excel.
    expect(detail.querySelector('.catatan-perhatian li')).toBeNull();
    expect(teks(detail.querySelector('.catatan-perhatian h4'))).toBe('Catatan perhatian 2 rincian ditandai di Cetak PDF dan Excel');
    expect(teks(detail.querySelector('.catatan-perhatian .tombol-tautan'))).toContain('Buka review lengkap');
    tombol.click();
    await segarkan();
    expect(akar().querySelector('tr.baris-detail')).toBeNull();
  });

  it('baris tanpa catatan: "Tidak ada catatan." dan tetap ada tautan review', async () => {
    await buka();
    barisHasil()[2].querySelector<HTMLButtonElement>('.tombol-buka')!.click();
    await segarkan();
    const bagian = akar().querySelector('tr.baris-detail .catatan-perhatian')!;
    expect(teks(bagian)).toContain('Tidak ada catatan.');
    expect(bagian.querySelector('.jumlah-catatan')).toBeNull();
  });
});

// B-4 (D-38): paging 50 baris; ringkasan, pill, Excel, dan Cetak PDF tetap atas semua baris terfilter.
describe('Hasil dan laporan: paging 50 baris (B-4)', () => {
  let fixture: ComponentFixture<AdminHasil>;
  // 120 peserta dummy: TIU 6, nomor genap Kurang Sekali (60 perlu perhatian).
  const BANYAK: BarisHasil[] = Array.from({ length: 120 }, (_, i) => {
    const n = String(i + 1).padStart(3, '0');
    const kurang = (i + 1) % 2 === 0;
    return baris(100 + i, `p${n}@contoh.test`, `Peserta ${n}`, {
      jenis_tes: 'TIU6', n_koran: null, kategori: kurang ? 'Kurang Sekali' : 'Baik', skor_akhir: kurang ? 1 : 4,
    });
  });

  async function buka(): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminHasil);
    fixture.detectChanges();
    http.expectOne('/api/admin/sesi').flush({ sesi: [] });
    (await vi.waitFor(() => http.expectOne('/api/admin/hasil'))).flush({ hasil: BANYAK, interval_detik: 26, terpotong: false });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(barisHasil().length).toBe(50);
    });
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  const akar = (): HTMLElement => fixture.nativeElement;
  const barisHasil = (): HTMLElement[] => [...akar().querySelectorAll<HTMLElement>('tr.baris-hasil')];
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const nama = (): string[] => barisHasil().map((b) => teks(b.querySelector('.sel-peserta strong')));
  const tombolPaging = (label: string): HTMLButtonElement =>
    [...akar().querySelectorAll<HTMLButtonElement>('.paging-hasil button')].find((b) => teks(b) === label)!;
  async function segarkan(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('50 baris per halaman, Sebelumnya/Berikutnya, halaman terakhir 20 baris', async () => {
    await buka();
    const status = (): string => teks(akar().querySelector('.paging-hasil span'));
    expect(status()).toBe('Halaman 1 dari 3 · baris 1-50 dari 120');
    expect(nama()[0]).toBe('Peserta 001');
    expect(tombolPaging('Sebelumnya').disabled).toBe(true);

    tombolPaging('Berikutnya').click();
    await segarkan();
    expect(status()).toBe('Halaman 2 dari 3 · baris 51-100 dari 120');
    expect(nama()[0]).toBe('Peserta 051');

    tombolPaging('Berikutnya').click();
    await segarkan();
    expect(barisHasil().length).toBe(20);
    expect(status()).toBe('Halaman 3 dari 3 · baris 101-120 dari 120');
    expect(tombolPaging('Berikutnya').disabled).toBe(true);
  });

  it('ringkasan dan pill tetap atas semua baris; pill dan Cari nama kembali ke halaman 1', async () => {
    await buka();
    expect(teks(akar().querySelector('.ringkasan-perhatian .kepala-ringkasan'))).toBe('Perlu perhatian dari 120 peserta · 60 catatan 60');
    tombolPaging('Berikutnya').click();
    tombolPaging('Berikutnya').click();
    await segarkan();
    expect(nama()[0]).toBe('Peserta 101');

    // Pill Perlu perhatian: 60 baris, kembali ke halaman 1.
    akar().querySelectorAll<HTMLButtonElement>('.pill-tampilan .pill')[1].click();
    await segarkan();
    expect(nama()[0]).toBe('Peserta 002');
    expect(teks(akar().querySelector('.paging-hasil span'))).toBe('Halaman 1 dari 2 · baris 1-50 dari 60');

    // Cari nama yang hanya cocok sedikit baris: paging hilang.
    tombolPaging('Berikutnya').click();
    await segarkan();
    const cari = akar().querySelector<HTMLInputElement>('.isian-cari input')!;
    cari.value = 'Peserta 11';
    cari.dispatchEvent(new Event('input'));
    await segarkan();
    expect(nama()).toEqual(['Peserta 110', 'Peserta 112', 'Peserta 114', 'Peserta 116', 'Peserta 118']);
    expect(akar().querySelector('.paging-hasil')).toBeNull();
  });

  it('Cetak PDF di toolbar mencetak semua 120 baris, bukan hanya halaman yang tampil', async () => {
    await buka();
    const cetak = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    [...akar().querySelectorAll<HTMLButtonElement>('.aksi-ekspor button')].find((b) => teks(b) === 'Cetak PDF')!.click();
    await segarkan();
    expect(akar().querySelectorAll('.area-cetak app-laporan-peserta').length).toBe(120);
    expect(cetak).toHaveBeenCalledTimes(1);
    cetak.mockRestore();
  });

  it('Review peserta di halaman 2 tetap terbuka dan Kembali pulang ke halaman 2', async () => {
    await buka();
    tombolPaging('Berikutnya').click();
    await segarkan();
    barisHasil()[0].querySelector<HTMLButtonElement>('.tombol-aksi-utama')!.click();
    await segarkan();
    expect(teks(akar().querySelector('.identitas-review'))).toContain('Peserta 051');
    [...akar().querySelectorAll<HTMLButtonElement>('.kepala-review button')].find((b) => teks(b) === 'Kembali')!.click();
    await segarkan();
    expect(nama()[0]).toBe('Peserta 051');
  });
});

describe('Hasil dan laporan: jawaban server yang terlambat dan galat (B-17)', () => {
  let fixture: ComponentFixture<AdminHasil>;
  let http: HttpTestingController;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const ekspor = (): boolean[] => [...akar().querySelectorAll<HTMLButtonElement>('.aksi-ekspor button')].map((b) => b.disabled);
  const jawab = (hasil: BarisHasil[]) => ({ hasil, interval_detik: 26, terpotong: false });
  const DAFTAR = [1, 2].map((id) => ({ id, nama_sesi: `Sesi ${id}`, tanggal: '2026-12-07' }));

  async function buka(sesiGagal = false): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminHasil);
    fixture.detectChanges();
    const r = http.expectOne('/api/admin/sesi');
    if (sesiGagal) r.flush({ pesan: 'Server sibuk' }, { status: 503, statusText: 'Galat' });
    else r.flush({ sesi: DAFTAR });
    (await vi.waitFor(() => http.expectOne('/api/admin/hasil'))).flush(jawab(HASIL));
    await segarkan();
  }
  async function segarkan(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }
  function pilih(id: string) {
    const s = akar().querySelector<HTMLSelectElement>('select')!;
    s.value = id;
    s.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return http.expectOne((r) => r.urlWithParams === `/api/admin/hasil?sesi=${id}`);
  }
  afterEach(() => http.verify());

  it('ganti sesi cepat: jawaban sesi pertama yang datang belakangan diabaikan', async () => {
    await buka();
    expect(ekspor()).toEqual([false, false]);
    const satu = pilih('1');
    // Data lama langsung hilang: tidak bisa diekspor dengan nama sesi yang baru.
    expect(akar().querySelectorAll('tr.baris-hasil').length).toBe(0);
    expect(ekspor()).toEqual([true, true]);
    const dua = pilih('2');
    dua.flush(jawab([HASIL[2]]));
    await segarkan();
    satu.flush(jawab([HASIL[3]]));
    await segarkan();
    expect(akar().querySelectorAll('tr.baris-hasil').length).toBe(1);
    expect(teks(akar().querySelector('tr.baris-hasil'))).toContain('Peserta Dua');
  });

  it('hasil sesi gagal dimuat: tidak ditulis "Belum ada hasil"', async () => {
    await buka();
    pilih('1').flush({ pesan: 'Server sibuk' }, { status: 503, statusText: 'Galat' });
    await segarkan();
    expect(teks(akar().querySelector('[role="alert"]'))).toBe('Server sibuk');
    expect(teks(akar())).toContain('Hasil gagal dimuat');
    expect(teks(akar())).not.toContain('Belum ada hasil');
    expect(ekspor()).toEqual([true, true]);
  });

  it('daftar sesi gagal dimuat tetap diberitahukan walau hasil berhasil dimuat', async () => {
    await buka(true);
    expect(akar().querySelectorAll('tr.baris-hasil').length).toBe(3);
    expect(teks(akar().querySelector('[role="alert"]'))).toContain('Daftar sesi gagal dimuat');
  });

  it('Detail jawaban: pindah tab cepat tidak menampilkan jawaban tes lain; gagal dimuat bukan "0 benar"', async () => {
    await buka();
    akar().querySelector<HTMLButtonElement>('tr.baris-hasil .tombol-aksi-utama')!.click();
    await segarkan();
    [...akar().querySelectorAll<HTMLButtonElement>('.kepala-review button')].find((b) => teks(b) === 'Detail jawaban')!.click();
    fixture.detectChanges();
    const koran = http.expectOne('/api/admin/ujian/1/jawaban');
    expect(teks(akar().querySelector('.kartu-detail-jawaban'))).toContain('Memuat...');
    const tab = (): HTMLButtonElement[] => [...akar().querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    tab()[1].click();
    http.expectOne('/api/admin/ujian/2/jawaban').flush({ jenis_tes: 'TIU5', jawaban: [{ nomor: 1, jawaban: '3', benar: true, waktu_ms: null }] });
    await segarkan();
    koran.flush({ jenis_tes: 'KORAN', jawaban: [{ nomor: 1, jawaban: '9', benar: false, waktu_ms: 1 }] });
    await segarkan();
    expect([...akar().querySelectorAll('.sel-jawaban')].map(teks)).toEqual(['13']);
    tab()[0].click();
    http.expectOne('/api/admin/ujian/1/jawaban').flush({ pesan: 'Server sibuk' }, { status: 503, statusText: 'Galat' });
    await segarkan();
    expect(teks(akar().querySelector('.kartu-detail-jawaban'))).toContain('Detail jawaban gagal dimuat');
    expect(akar().querySelector('.ringkas-jawaban')).toBeNull();
  });
});
