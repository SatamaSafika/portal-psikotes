// SJT di dashboard HC (B-10 commit 2). Data DUMMY: domain contoh.test, kode dan nama kompetensi rekaan, skor rekaan.
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
  catatanPerhatian,
  deskripsiKeputusanSjt,
  keadaanSjt,
  kelompokkanPeserta,
  keteranganTes,
  kompetensiSjtLaporan,
  perluNormaSjt,
  persenSjt,
  rinciKoran,
  rinciPapi,
  rinciSjt,
  ringkasHasil,
  ringkasPerhatian,
  teksKeadaanSjt,
} from './admin-alat';
import { AdminHasil } from './admin-hasil';
import type { BarisHasil, HasilRinciSjt, KetentuanTes, NormaSjt } from './admin-model';
import { lembarLaporan } from './laporan-excel';
import { LaporanPeserta } from './laporan-peserta';
import { ReviewPeserta } from './review-peserta';

const KETENTUAN: KetentuanTes = {
  KORAN: { durasi_detik: 572, interval_detik: 26, jumlah_interval: 22, kewajaran_kualitas_maks_persen: 30 },
  TIU5: { durasi_detik: 600, jumlah_soal: 30 },
  TIU6: { durasi_detik: 600, jumlah_soal: 8, butir_per_soal: 5 },
  SJT: {
    durasi_detik: { SUPERVISOR: 900 },
    jumlah_soal: { SUPERVISOR: 8 },
    // KX sengaja tanpa nama: layar memakai kode saja, tidak mengarang.
    kompetensi: [
      { kode: 'KA', nama: 'Kompetensi A' },
      { kode: 'KB', nama: 'Kompetensi B' },
      { kode: 'KC', nama: 'Kompetensi C' },
    ],
    tinggi_min_persen: 60,
    keputusan: [
      { min_persen: 80, keputusan: 'Keputusan Atas' },
      { min_persen: 60, keputusan: 'Keputusan Tengah' },
      { min_persen: 0, keputusan: 'Keputusan Bawah' },
    ],
  },
};

// Norma rekaan: KB tanpa definisi Tinggi dan KX tidak ada, supaya terlihat teks tidak dikarang.
const NORMA: NormaSjt = {
  bank_versi: 'v1',
  versi: 'norma-uji',
  kompetensi: [
    { kode: 'KA', nama: 'Nama Norma A', Tinggi: 'Definisi A tinggi', Rendah: 'Definisi A rendah' },
    { kode: 'KB', nama: 'Nama Norma B', Tinggi: '', Rendah: 'Definisi B rendah' },
  ],
  keputusan: [
    { keputusan: 'Keputusan Tengah', deskripsi: 'Deskripsi tengah' },
    { keputusan: 'Keputusan Bawah', deskripsi: 'Deskripsi bawah' },
  ],
};

const RINCI: HasilRinciSjt = {
  jenis: 'SJT',
  valid: true,
  jumlah_soal: 8,
  jumlah_dijawab: 7,
  kompetensi: [
    { kode: 'KA', jumlah_soal: 3, skor: 12, skor_maks: 12, persen: 100, kategori: 'Tinggi' },
    { kode: 'KB', jumlah_soal: 3, skor: 10, skor_maks: 12, persen: 83.3, kategori: 'Tinggi' },
    { kode: 'KX', jumlah_soal: 2, skor: 3, skor_maks: 8, persen: 37.5, kategori: 'Rendah' },
  ],
  nilai_akhir: 73.61,
  keputusan: 'Keputusan Tengah',
};

const baris = (ujian_id: number, email: string, ubah: Partial<BarisHasil>): BarisHasil => ({
  ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-12-11', jenis_tes: 'SJT', level: 'SUPERVISOR', mode: 'INDIVIDU',
  email, nama: email.split('@')[0], status: 'DIKIRIM', selesai_pada: null, jumlah_benar: null, jumlah_salah: null,
  jumlah_dijawab: 7, n_koran: null, kategori: null, skor_akhir: null, ringkasan_interval: null, hasil_rinci: RINCI,
  persetujuan_pada: null, persetujuan_versi: null, catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
});

const VALID = baris(21, 'valid@contoh.test', {});
const BELUM = baris(22, 'belum@contoh.test', { hasil_rinci: null, jumlah_dijawab: null });
const TIDAK_VALID = baris(23, 'tidaksah@contoh.test', {
  hasil_rinci: { ...RINCI, valid: false, jumlah_dijawab: 5, kompetensi: [], nilai_akhir: null, keputusan: null },
});
const SEMUA_TINGGI = baris(24, 'tinggi@contoh.test', {
  hasil_rinci: { ...RINCI, kompetensi: RINCI.kompetensi.slice(0, 2), nilai_akhir: 80, keputusan: 'Keputusan Atas' },
});

describe('SJT: logika tampilan HC', () => {
  it('persen dengan koma desimal tanpa nol di belakang (prototipe v54: "100%", "83,3%", "81,67%")', () => {
    expect([persenSjt(81.67, 2), persenSjt(80, 2), persenSjt(81.6, 2), persenSjt(83.3, 1), persenSjt(100, 1), persenSjt(0, 1)]).toEqual([
      '81,67%', '80%', '81,6%', '83,3%', '100%', '0%',
    ]);
  });

  it('tiga keadaan dibedakan dan teksnya jujur', () => {
    expect(teksKeadaanSjt(keadaanSjt(VALID))).toBe('73,61% · Keputusan Tengah');
    expect(teksKeadaanSjt(keadaanSjt(BELUM))).toBe('Belum dihitung');
    expect(teksKeadaanSjt(keadaanSjt(TIDAK_VALID))).toBe('Hasil tidak valid: jawaban tidak sah (5/8)');
    expect(ringkasHasil(kelompokkanPeserta([VALID])[0])).toBe('SJT: 73,61% · Keputusan Tengah');
  });

  it('rinci dibaca menurut jenis tes: SJT tidak pernah terbaca sebagai Kraepelin atau Papikostik', () => {
    expect(rinciSjt(VALID)).toBe(RINCI);
    expect(rinciKoran(VALID)).toBeNull();
    expect(rinciPapi(VALID)).toBeNull();
    expect(rinciSjt({ ...VALID, jenis_tes: 'PAPI' })).toBeNull();
  });

  it('keterangan per level dari ketentuan server; kosong bila level atau ketentuan tidak ada', () => {
    expect(keteranganTes(VALID, KETENTUAN)).toBe('8 soal · 900 dtk');
    expect(keteranganTes({ ...VALID, level: 'MANAGER' }, KETENTUAN)).toBe('');
    expect(keteranganTes(VALID, { ...KETENTUAN, SJT: undefined })).toBe('');
  });

  it('Perlu perhatian: tiap kompetensi Rendah (K-45); keputusan bawah tanpa kompetensi Rendah tidak ditandai', () => {
    const p = kelompokkanPeserta([VALID])[0];
    expect(catatanPerhatian(p, KETENTUAN)).toEqual([{ kelompok: 'Kompetensi SJT Rendah', teks: 'SJT: KX 37,5% (Rendah)' }]);
    expect(catatanPerhatian(kelompokkanPeserta([SEMUA_TINGGI])[0], KETENTUAN)).toEqual([]);
    const bawah = baris(25, 'bawah@contoh.test', {
      hasil_rinci: { ...RINCI, kompetensi: RINCI.kompetensi.slice(0, 1), nilai_akhir: 50, keputusan: 'Keputusan Bawah' },
    });
    expect(catatanPerhatian(kelompokkanPeserta([bawah])[0], KETENTUAN)).toEqual([]);
    for (const b of [BELUM, TIDAK_VALID]) expect(catatanPerhatian(kelompokkanPeserta([b])[0], KETENTUAN)).toEqual([]);
    expect(ringkasPerhatian(kelompokkanPeserta([VALID, SEMUA_TINGGI]), KETENTUAN)).toEqual({
      peserta: 1,
      catatan: 1,
      chip: [{ label: 'Kompetensi SJT Rendah', jumlah: 1 }],
    });
  });

  it('nama kompetensi di catatan dari ketentuan server', () => {
    const rendahBernama = baris(26, 'nama@contoh.test', {
      hasil_rinci: { ...RINCI, kompetensi: [{ ...RINCI.kompetensi[2], kode: 'KC' }] },
    });
    expect(catatanPerhatian(kelompokkanPeserta([rendahBernama])[0], KETENTUAN)[0].teks).toBe('SJT: Kompetensi C 37,5% (Rendah)');
    expect(catatanPerhatian(kelompokkanPeserta([rendahBernama])[0])[0].teks).toBe('SJT: KC 37,5% (Rendah)');
  });

  it('urutan baku: SJT paling akhir setelah Papikostik dan Kraepelin', () => {
    const koran = baris(30, 'urut@contoh.test', { jenis_tes: 'KORAN', hasil_rinci: null });
    const papi = baris(31, 'urut@contoh.test', { jenis_tes: 'PAPI', hasil_rinci: null });
    const sjt = baris(32, 'urut@contoh.test', {});
    expect(kelompokkanPeserta([sjt, papi, koran])[0].tes.map((t) => t.jenis_tes)).toEqual(['KORAN', 'PAPI', 'SJT']);
  });

  it('nama dan definisi dari norma sesuai kategori peserta; teks yang tidak ada tidak dikarang', () => {
    const baris = kompetensiSjtLaporan(RINCI, NORMA, KETENTUAN);
    expect(baris.map((b) => [b.nama, b.kategori, b.rendah, b.definisi])).toEqual([
      ['Nama Norma A', 'Tinggi', false, 'Definisi A tinggi'],
      ['Nama Norma B', 'Tinggi', false, null],
      ['KX', 'Rendah', true, null],
    ]);
    // Tanpa norma: nama dari ketentuan server, definisi null.
    expect(kompetensiSjtLaporan(RINCI, null, KETENTUAN).map((b) => [b.nama, b.definisi])).toEqual([
      ['Kompetensi A', null],
      ['Kompetensi B', null],
      ['KX', null],
    ]);
    expect(deskripsiKeputusanSjt('Keputusan Tengah', NORMA)).toBe('Deskripsi tengah');
    expect(deskripsiKeputusanSjt('Keputusan Atas', NORMA)).toBeNull();
    expect(deskripsiKeputusanSjt('Keputusan Tengah', null)).toBeNull();
  });

  it('norma SJT hanya diperlukan bila ada SJT valid', () => {
    expect(perluNormaSjt(kelompokkanPeserta([VALID]))).toBe(true);
    expect(perluNormaSjt(kelompokkanPeserta([BELUM, TIDAK_VALID]))).toBe(false);
  });
});

describe('SJT: Ekspor Excel', () => {
  const KET = { waktu: '2026-12-11 10:00:00', jenis: '' as const, sesi: '', tanggal: '' };

  it('lembar SJT satu baris per kompetensi dengan definisi dan deskripsi; keadaan lain satu baris', () => {
    const lembar = lembarLaporan(kelompokkanPeserta([VALID, BELUM, TIDAK_VALID]), KET, { norma: null, normaSjt: NORMA, ketentuan: KETENTUAN });
    expect(lembar.map((l) => l.nama)).toEqual(['Rekap Peserta', 'SJT', 'Keterangan']);
    const sjt = lembar[1];
    const kol = (judul: string): number => sjt.kolom.findIndex((k) => k.judul === judul);
    expect(sjt.baris.length).toBe(5);
    const [a, , x, belum, tidakSah] = sjt.baris;
    expect([a[kol('Kompetensi')], a[kol('Persentase kompetensi (%)')], a[kol('Kategori')], a[kol('Definisi')]]).toEqual([
      'Nama Norma A', 100, 'Tinggi', 'Definisi A tinggi',
    ]);
    expect([x[kol('Kompetensi')], x[kol('Definisi')]]).toEqual(['KX', 'Teks norma tidak tersedia']);
    // Highlight (B-14, D-35): hanya Persentase dan Kategori kompetensi Rendah; keputusan tidak disorot.
    expect([x[kol('Persentase kompetensi (%)')], x[kol('Kategori')]]).toEqual([{ nilai: 37.5, sorot: true }, { nilai: 'Rendah', sorot: true }]);
    // X-1 (D-36 no. 4): persentase kompetensi satu desimal, nilai akhir dua desimal.
    expect(sjt.kolom[kol('Persentase kompetensi (%)')].jenis).toBe('persen');
    expect(sjt.kolom[kol('Nilai akhir (%)')].jenis).toBe('persen-2');
    expect(typeof x[kol('Keputusan akhir')]).toBe('string');
    expect([a[kol('Nilai akhir (%)')], a[kol('Keputusan akhir')], a[kol('Deskripsi hasil asesmen')], a[kol('Level')]]).toEqual([
      73.61, 'Keputusan Tengah', 'Deskripsi tengah', 'Supervisor',
    ]);
    expect(belum[kol('Keadaan hasil')]).toBe('Belum dihitung');
    expect(tidakSah[kol('Keadaan hasil')]).toBe('Hasil tidak valid: jawaban tidak sah (5/8)');
    expect(belum.length).toBe(kol('Keadaan hasil') + 1);
  });

  it('rekap: nilai akhir angka dan keputusan; keadaan lain ditulis jujur', () => {
    const [rekap] = lembarLaporan(kelompokkanPeserta([VALID, BELUM]), KET, { norma: null, normaSjt: NORMA, ketentuan: KETENTUAN });
    const n = rekap.kolom.findIndex((k) => k.judul === 'SJT Nilai akhir (%)');
    // X-1: nilai akhir dua desimal di Excel, sama dengan layar dan PDF (73,61%).
    expect(rekap.kolom[n].jenis).toBe('persen-2');
    expect(rekap.kolom[n + 1].judul).toBe('SJT Keputusan akhir');
    expect(rekap.baris.map((b) => [b[n], b[n + 1]])).toEqual([
      [73.61, 'Keputusan Tengah'],
      [undefined, 'Belum dihitung'],
    ]);
  });

  it('filter jenis SJT: hanya lembar SJT', () => {
    const lembar = lembarLaporan(kelompokkanPeserta([VALID]), { ...KET, jenis: 'SJT' }, { norma: null, normaSjt: NORMA, ketentuan: KETENTUAN });
    expect(lembar.map((l) => l.nama)).toEqual(['Rekap Peserta', 'SJT', 'Keterangan']);
  });
});

describe('SJT: Cetak PDF', () => {
  let fixture: ComponentFixture<LaporanPeserta>;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  function buka(b: BarisHasil, norma: NormaSjt | null = NORMA): void {
    fixture = TestBed.createComponent(LaporanPeserta);
    fixture.componentRef.setInput('peserta', kelompokkanPeserta([b])[0]);
    fixture.componentRef.setInput('intervalDetik', 26);
    fixture.componentRef.setInput('normaSjt', norma);
    fixture.componentRef.setInput('ketentuan', KETENTUAN);
    fixture.detectChanges();
  }

  it('kolom persis Contoh Laporan, tanpa Definisi (D-40); nilai akhir, keputusan, deskripsi digabung; Rendah disorot', () => {
    buka(VALID);
    const bagian = akar().querySelector('.laporan-sjt')!;
    expect(teks(bagian.querySelector('h3'))).toBe('Analisa Situational Judgement Test (SJT)');
    expect([...bagian.querySelectorAll('th')].map(teks)).toEqual([
      'Kompetensi', 'Persentase Kompetensi', 'Kategori', 'Nilai Akhir', 'Keputusan Akhir', 'Deskripsi Hasil Asesmen',
    ]);
    const tr = [...bagian.querySelectorAll('tbody tr')];
    const sel = (r: Element): string[] => [...r.querySelectorAll('td')].map(teks);
    expect(sel(tr[0])).toEqual(['Nama Norma A', '100%', 'Tinggi', '73,61%', 'Keputusan Tengah', 'Deskripsi tengah']);
    expect(sel(tr[1])).toEqual(['Nama Norma B', '83,3%', 'Tinggi']);
    expect(sel(tr[2])).toEqual(['KX', '37,5%', 'Rendah']);
    expect([...tr[0].querySelectorAll('td[rowspan]')].map((td) => td.getAttribute('rowspan'))).toEqual(['3', '3', '3']);
    // Highlight hanya baris Rendah, kategori merah; keputusan tidak disorot.
    expect(tr.map((r) => r.classList.contains('flag'))).toEqual([false, false, true]);
    expect(teks(tr[2].querySelector('td.flagc'))).toBe('Rendah');
    expect(teks(bagian)).not.toContain('Norma SJT belum dimuat');
  });

  it('tanpa norma: keterangan jujur, teks tidak dikarang', () => {
    buka(VALID, null);
    const bagian = akar().querySelector('.laporan-sjt')!;
    expect(teks(bagian)).toContain('Norma SJT belum dimuat');
    expect(teks(bagian.querySelector('tbody td'))).toBe('Kompetensi A');
    expect(teks(bagian.querySelector('tbody td:last-child'))).toBe('Teks norma tidak tersedia');
  });

  it('belum dihitung dan tidak valid: tanpa tabel', () => {
    buka(TIDAK_VALID);
    expect(teks(akar().querySelector('.laporan-sjt'))).toContain('Hasil tidak valid: jawaban tidak sah (5/8). Skor dan interpretasi tidak tersedia.');
    expect(akar().querySelector('.tabel-sjt')).toBeNull();
    buka(BELUM);
    expect(teks(akar().querySelector('.laporan-sjt'))).toContain('Belum dihitung. Skor dan interpretasi tidak tersedia.');
  });
});

describe('SJT: tabel Hasil dan Detail jawaban', () => {
  let fixture: ComponentFixture<AdminHasil>;
  let http: HttpTestingController;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const barisHasil = (): HTMLElement[] => [...akar().querySelectorAll<HTMLElement>('tr.baris-hasil')];
  const sel = (b: HTMLElement): HTMLElement => b.querySelector<HTMLElement>('td[data-l="SJT"]')!;

  async function buka(): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminHasil);
    fixture.detectChanges();
    http.expectOne('/api/admin/sesi').flush({ sesi: [] });
    (await vi.waitFor(() => http.expectOne('/api/admin/hasil'))).flush({
      hasil: [VALID, BELUM, TIDAK_VALID],
      interval_detik: 26,
      ketentuan: KETENTUAN,
      terpotong: false,
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(barisHasil().length).toBe(3);
    });
  }

  afterEach(() => http.verify());

  it('sel SJT: nilai akhir dua desimal dengan koma, keputusan di tooltip dan teks pembaca layar, tanpa warna', async () => {
    await buka();
    const [valid, belum, tidakSah] = barisHasil();
    expect(teks(sel(valid))).toBe('73,61%, Keputusan Tengah');
    expect(teks(sel(valid).querySelector('b'))).toBe('73,61%');
    expect(sel(valid).querySelector('.nilai-sjt')!.getAttribute('title')).toBe('Keputusan Tengah');
    expect(sel(valid).querySelector('[data-nada]')).toBeNull();
    expect(teks(sel(belum))).toBe('Belum dihitung');
    expect(teks(sel(tidakSah))).toBe('Hasil tidak valid: jawaban tidak sah (5/8)');
    // Perlu perhatian: hanya baris dengan kompetensi Rendah.
    expect(barisHasil().map((b) => teks(b.querySelector('td[data-l="Perhatian"]')))).toEqual(['1 catatan', '—', '—']);
    expect(teks(akar().querySelector('.chip-perhatian'))).toBe('Kompetensi SJT Rendah 1');
  });

  it('Cetak PDF: norma SJT dimuat dulu, lalu pratinjau memuat Analisa SJT', async () => {
    await buka();
    barisHasil()[0].querySelector<HTMLButtonElement>('button[title="Cetak PDF"]')!.click();
    (await vi.waitFor(() => http.expectOne('/api/admin/sjt/norma'))).flush(NORMA);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(akar().querySelector('.pratinjau-cetak .laporan-sjt')).not.toBeNull();
    });
    expect([...akar().querySelectorAll('.tabel-sjt th')].map(teks)).toEqual([
      'Kompetensi', 'Persentase Kompetensi', 'Kategori', 'Nilai Akhir', 'Keputusan Akhir', 'Deskripsi Hasil Asesmen',
    ]);
    // Definisi kompetensi hanya di Excel (D-40).
    expect(teks(akar().querySelector('.laporan-sjt'))).not.toContain('Definisi A tinggi');
    // Norma Papikostik tidak diminta karena tidak ada Papikostik valid.
    http.expectNone('/api/admin/papikostik/norma');
  });

  it('Cetak PDF ditolak dengan pesan bila norma SJT belum tersedia; tidak dicetak tanpa deskripsi diam-diam', async () => {
    await buka();
    barisHasil()[0].querySelector<HTMLButtonElement>('button[title="Cetak PDF"]')!.click();
    (await vi.waitFor(() => http.expectOne('/api/admin/sjt/norma'))).flush(
      { pesan: 'Norma SJT belum tersedia di server', kode: 'NORMA_TIDAK_TERSEDIA' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar().querySelector('[role="alert"]'))).toContain('Norma SJT belum tersedia di server');
    });
    expect(akar().querySelector('.pratinjau-cetak')).toBeNull();
  });

  it('Cetak PDF peserta SJT tanpa hasil valid tidak meminta norma', async () => {
    await buka();
    barisHasil()[1].querySelector<HTMLButtonElement>('button[title="Cetak PDF"]')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(akar().querySelector('.pratinjau-cetak')).not.toBeNull();
    });
    http.expectNone('/api/admin/sjt/norma');
  });

  it('filter jenis tes memuat SJT', async () => {
    await buka();
    const opsi = [...akar().querySelectorAll<HTMLSelectElement>('.filter-hasil select')[1].options].map((o) => o.value);
    expect(opsi).toContain('SJT');
  });

  it('panel baris: cukup nilai akhir (prototipe v54); keputusan di tooltip dan pembaca layar, kompetensi di Review', async () => {
    await buka();
    barisHasil()[0].querySelector<HTMLButtonElement>('.tombol-buka')!.click();
    fixture.detectChanges();
    const panel = akar().querySelector('.panel-detail-hasil')!;
    const isi = [...panel.querySelectorAll('.daftar-skor div')].map((d) => [teks(d.querySelector('dt')), teks(d.querySelector('dd'))]);
    expect(isi).toEqual([
      ['Nilai akhir', '73,61%, Keputusan Tengah'],
    ]);
    expect(panel.querySelector('.nilai-akhir-sjt div')!.getAttribute('title')).toBe('Keputusan Tengah');
    // H-8 (D-37): cukup jumlah, rincian "SJT: KX 37,5% (Rendah)" hanya di Cetak PDF dan Excel.
    expect(teks(panel.querySelector('.catatan-perhatian .jumlah-catatan'))).toBe('1');
    expect(panel.querySelector('.catatan-perhatian ul')).toBeNull();
    expect(teks(panel.querySelector('.catatan-perhatian'))).not.toContain('KX');
  });

  it('Detail jawaban SJT: tab "SJT Supervisor", tabel nomor, kompetensi, jawaban, skor; tanpa benar/salah', async () => {
    await buka();
    barisHasil()[0].querySelector<HTMLButtonElement>('button[title="Detail jawaban"]')!.click();
    const jawaban = [
      { nomor: 1, kompetensi: 'KA', jawaban: 'B', skor: 4 },
      { nomor: 2, kompetensi: 'KB', jawaban: 'D', skor: 2 },
      { nomor: 3, kompetensi: 'KX', jawaban: null, skor: 0 },
    ];
    (await vi.waitFor(() => http.expectOne('/api/admin/ujian/21/jawaban'))).flush({ jenis_tes: 'SJT', jawaban });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(akar().querySelectorAll('.tabel-jawaban-sjt tbody tr').length).toBe(3);
    });
    expect(teks(akar().querySelector('.pilih-tes-detail [role="tab"]'))).toBe('SJT Supervisor');
    expect(teks(akar().querySelector('.ringkas-jawaban strong'))).toBe('Dijawab 2 dari 3');
    const isi = [...akar().querySelectorAll('.tabel-jawaban-sjt tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(teks));
    expect(isi).toEqual([
      ['1', 'Kompetensi A', 'B', '4'],
      ['2', 'Kompetensi B', 'D', '2'],
      ['3', 'KX', 'Kosong', '0'],
    ]);
    expect(akar().querySelector('.sel-jawaban.benar, .sel-jawaban.salah')).toBeNull();
    expect(teks(akar())).not.toContain('Benar 0');
  });
});

describe('SJT: Review peserta', () => {
  let fixture: ComponentFixture<ReviewPeserta>;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  function buka(b: BarisHasil, ketentuan: KetentuanTes | null = KETENTUAN): void {
    fixture = TestBed.createComponent(ReviewPeserta);
    fixture.componentRef.setInput('peserta', kelompokkanPeserta([b])[0]);
    fixture.componentRef.setInput('intervalDetik', 26);
    fixture.componentRef.setInput('ketentuan', ketentuan);
    fixture.detectChanges();
  }

  it('hasil valid: Hasil per tes, nilai akhir, keputusan akhir, tabel kompetensi tanpa warna (prototipe v54)', () => {
    buka(VALID);
    const hasil = [...akar().querySelectorAll('.tabel-review')[0].querySelectorAll('tbody td')].map(teks);
    expect(hasil).toEqual(['SJT', '—', '—', '7', '8 soal · 900 dtk', '73,61% · Keputusan Tengah']);
    const analisa = akar().querySelector('.analisa-sjt')!;
    expect(teks(analisa.querySelector('h2'))).toBe('Analisa Situational Judgement Test (SJT)');
    expect(teks(analisa)).toContain('SJT Supervisor · 7 dari 8 soal dijawab');
    const ringkas = [...analisa.querySelectorAll('.ringkas-sjt div')].map((d) => [teks(d.querySelector('dt')), teks(d.querySelector('dd'))]);
    expect(ringkas).toEqual([
      ['Nilai akhir', '73,61%'],
      ['Keputusan akhir', 'Keputusan Tengah'],
    ]);
    const tabel = analisa.querySelector('table')!;
    expect([...tabel.querySelectorAll('th')].map(teks)).toEqual(['Kompetensi', 'Persentase kompetensi', 'Kategori']);
    expect([...tabel.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(teks))).toEqual([
      ['Kompetensi A', '100%', 'Tinggi'],
      ['Kompetensi B', '83,3%', 'Tinggi'],
      ['KX', '37,5%', 'Rendah'],
    ]);
    // Rendah tidak diwarnai di layar (hanya di PDF); definisi tidak pernah di layar.
    expect(tabel.querySelector('[data-nada], .flag, .flagc')).toBeNull();
    expect(teks(akar())).not.toMatch(/definisi:/i);
    expect(teks(analisa)).toContain('Tinggi bila 60% atau lebih');
  });

  it('tanpa ketentuan server: kode kompetensi saja, tanpa kalimat ambang', () => {
    buka(VALID, null);
    const analisa = akar().querySelector('.analisa-sjt')!;
    expect(teks(analisa.querySelector('tbody td'))).toBe('KA');
    expect(teks(analisa)).not.toContain('Tinggi bila');
  });

  it('tidak valid dan belum dihitung: tanpa skor dan interpretasi', () => {
    buka(TIDAK_VALID);
    expect(teks(akar().querySelector('.analisa-sjt'))).toContain('Hasil tidak valid: jawaban tidak sah (5/8). Tanpa skor dan interpretasi.');
    expect(akar().querySelector('.analisa-sjt table')).toBeNull();
    buka(BELUM);
    expect(teks(akar().querySelector('.analisa-sjt'))).toContain('Belum dihitung. Tanpa skor dan interpretasi.');
  });
});
