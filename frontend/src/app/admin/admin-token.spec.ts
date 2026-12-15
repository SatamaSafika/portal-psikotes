import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { AdminToken } from './admin-token';
import type { DetailSesi, KelompokAdmin, PilihanLevel, UjianAdmin } from './admin-model';

// Data dummy. Bentuk sama dengan GET /api/admin/level di server (tes.json).
const PILIHAN: PilihanLevel = {
  urutan: ['KORAN', 'TIU5', 'TIU6', 'PAPI', 'SJT'],
  tersedia: ['KORAN', 'TIU5', 'TIU6'],
  level: [
    { kode: 'OPERATOR', label: 'Operator', aktif: true, tes: ['KORAN', 'TIU5', 'TIU6'] },
    { kode: 'FOREMAN', label: 'Foreman', aktif: false, tes: ['KORAN', 'PAPI', 'SJT'] },
    { kode: 'SUPERVISOR', label: 'Supervisor', aktif: false, tes: ['KORAN', 'PAPI', 'SJT'] },
  ],
};
const TEMPLATE = { subjek: 'Undangan', isi: '{daftar_token}' };

describe('form Buat sesi tes: Level jabatan dan 5 tes berurutan (B-05)', () => {
  let fixture: ComponentFixture<AdminToken>;
  let http: HttpTestingController;

  async function buka(pilihan: PilihanLevel = PILIHAN): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminToken);
    fixture.detectChanges();
    http.expectOne('/api/admin/template-bawaan').flush(TEMPLATE);
    http.expectOne('/api/admin/template-bawaan?mode=kelompok').flush(TEMPLATE);
    http.expectOne('/api/admin/level').flush(pilihan);
    http.expectOne('/api/admin/sesi').flush({ sesi: [] });
    // ngOnInit asinkron: tunggu sampai pilihan level dari server terpasang di layar.
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(baris().length).toBe(pilihan.urutan.length);
    });
  }

  async function segarkan(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  const akar = (): HTMLElement => fixture.nativeElement;
  const baris = (): HTMLElement[] => [...akar().querySelectorAll<HTMLElement>('.baris-jadwal')];
  const kotak = (b: HTMLElement): HTMLInputElement => b.querySelector('input[type="checkbox"]')!;
  const status = () =>
    baris().map((b) => [b.querySelector('.centang')!.textContent!.trim().replace(/\s+/g, ' '), kotak(b).checked, kotak(b).disabled]);

  it('lima baris urut baku; Operator mencentang Koran, TIU 5, TIU 6; Papikostik dan SJT tidak bisa dicentang', async () => {
    await buka();
    expect(status()).toEqual([
      ['Tes Koran / Kraepelin', true, false],
      ['TIU 5', true, false],
      ['TIU 6', true, false],
      ['Papikostik bukan paket Operator', false, true],
      ['Situational Judgement Tes bukan paket Operator', false, true],
    ]);
  });

  it('level belum aktif tampil dengan "(belum tersedia)" dan tidak bisa dipilih', async () => {
    await buka();
    const opsi = [...akar().querySelectorAll<HTMLOptionElement>('select option')].filter((o) => /Operator|Foreman|Supervisor/.test(o.text));
    expect(opsi.map((o) => [o.text.trim(), o.disabled])).toEqual([
      ['Operator', false],
      ['Foreman (belum tersedia)', true],
      ['Supervisor (belum tersedia)', true],
    ]);
  });

  it('level aktif dengan tes yang belum tersedia: hanya tes tersedia di paket yang tercentang', async () => {
    const aktif = { ...PILIHAN, level: PILIHAN.level.map((l) => (l.kode === 'FOREMAN' ? { ...l, aktif: true } : l)) };
    await buka(aktif);
    const pilih = akar().querySelector<HTMLSelectElement>('.form-sesi select')!;
    pilih.value = 'FOREMAN';
    pilih.dispatchEvent(new Event('change'));
    await segarkan();
    expect(status()).toEqual([
      ['Tes Koran / Kraepelin', true, false],
      ['TIU 5 bukan paket Foreman', false, true],
      ['TIU 6 bukan paket Foreman', false, true],
      ['Papikostik belum tersedia', false, true],
      ['Situational Judgement Tes belum tersedia', false, true],
    ]);
  });

  it('jam bawaan mengikuti urutan baku dan tetap bisa diubah', async () => {
    await buka();
    const jam = baris()
      .slice(0, 3)
      .map((b) => [...b.querySelectorAll<HTMLInputElement>('input[type="time"]')].map((i) => i.value));
    expect(jam).toEqual([
      ['08:00', '09:00'],
      ['09:30', '10:30'],
      ['11:00', '12:00'],
    ]);
    const buka1 = baris()[0].querySelector<HTMLInputElement>('input[type="time"]')!;
    buka1.value = '07:30';
    buka1.dispatchEvent(new Event('input'));
    await segarkan();
    expect(baris()[0].querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('07:30');
  });

  it('level dan jadwal urut baku ikut terkirim saat membuat sesi individu', async () => {
    await buka();
    const isi = (sel: string, nilai: string) => {
      const el = akar().querySelector<HTMLInputElement | HTMLTextAreaElement>(sel)!;
      el.value = nilai;
      el.dispatchEvent(new Event('input'));
    };
    isi('.form-sesi input:not([type])', 'Sesi Uji');
    isi('.form-sesi textarea', 'peserta.satu@contoh.test, Peserta Satu');
    // TIU 5 tidak diikutkan.
    kotak(baris()[1]).click();
    await segarkan();
    akar().querySelector<HTMLFormElement>('.form-sesi')!.dispatchEvent(new Event('submit'));
    const r = http.expectOne('/api/admin/sesi');
    expect(r.request.method).toBe('POST');
    expect(r.request.body.level).toBe('OPERATOR');
    expect(r.request.body.jadwal.map((j: { tes: string }) => j.tes)).toEqual(['KORAN', 'TIU6']);
  });
});

describe('Token tersamar, undangan, dan aksi kelompok (prototipe v54)', () => {
  let fixture: ComponentFixture<AdminToken>;
  let http: HttpTestingController;
  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (e: Element | null): string => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

  const ujian = (ujian_id: number, n: number, jenis_tes: string, status: string, token: string | null) =>
    ({ ujian_id, email: `peserta${n}@contoh.test`, nama: `Peserta contoh ${n}`, jenis_tes, tanggal: '2026-11-10', waktu_buka: '08:00', waktu_tutup: '10:00', status, undangan_dikirim_pada: null, token }) as unknown as UjianAdmin;
  const kelompok = (kelompok_id: number, tes: string, status: string, token: string) =>
    ({ kelompok_id, tes, tanggal: '2026-11-10', waktu_buka: '08:00', waktu_tutup: '10:00', kuota: 40, terpakai: 6, status, email_dikirim_pada: null, token }) as unknown as KelompokAdmin;
  const sesi = (id: number, mode: string, isi: Partial<DetailSesi>) =>
    ({ id, nama_sesi: `Sesi ${id}`, mode, level: 'OPERATOR', tanggal: '2026-11-10', jumlah_peserta: 2, template_subjek: 'S', template_isi: 'I', email_penerima: null, jadwal: [], ujian: [], kelompok: [], ...isi }) as unknown as DetailSesi;

  const INDIVIDU = sesi(1, 'INDIVIDU', {
    ujian: [ujian(1, 1, 'KORAN', 'DIKIRIM', 'AB3C-D12K'), ujian(2, 1, 'TIU5', 'BELUM_DIPAKAI', 'EF5G-H67J'), ujian(3, 2, 'TIU6', 'KEDALUWARSA', null)],
  });
  const SERENTAK = sesi(2, 'KELOMPOK', { kelompok: [kelompok(1, 'KORAN', 'AKTIF', '7KQ4M-X9RTC'), kelompok(2, 'TIU5', 'DICABUT', '2PW8N-B4HZD')] });

  async function buka(): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminToken);
    fixture.detectChanges();
    http.expectOne('/api/admin/template-bawaan').flush(TEMPLATE);
    http.expectOne('/api/admin/template-bawaan?mode=kelompok').flush(TEMPLATE);
    http.expectOne('/api/admin/level').flush(PILIHAN);
    http.expectOne('/api/admin/sesi').flush({ sesi: [INDIVIDU, SERENTAK] });
    await jawabDetail(INDIVIDU);
  }

  async function jawabDetail(d: DetailSesi): Promise<void> {
    await vi.waitFor(() => http.expectOne(`/api/admin/sesi/${d.id}`).flush(d));
    const rute = d.mode === 'KELOMPOK' ? 'email-kelompok' : 'undangan';
    const r = await vi.waitFor(() => http.expectOne(`/api/admin/sesi/${d.id}/${rute}`));
    if (galatEmail) r.flush({ pesan: galatEmail }, { status: 409, statusText: 'Conflict' });
    else r.flush(d.mode === 'KELOMPOK' ? { email: EMAIL_K } : { undangan: UNDANGAN });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(akar().querySelectorAll('table .tombol-mata').length).toBe(2);
      expect(teks(akar().querySelector('.kolom-pratinjau'))).toContain(galatEmail || 'Subjek: Siap');
    });
  }

  const email = (kepada: string, token: string) => ({ email: kepada, nama: null, subjek: 'Siap', isi: `Token: ${token}`, mailto: `mailto:${kepada}?body=${token}`, mailtoTerlaluPanjang: false, token: [{ token }] });
  const UNDANGAN = email('peserta1@contoh.test', 'EF5G-H67J');
  const EMAIL_K = email('panitia@contoh.test', '7KQ4M-X9RTC');
  let galatEmail = '';
  const pratinjau = (): string => teks(akar().querySelector('.isi-email'));
  const tombol = (label: string): HTMLButtonElement =>
    [...akar().querySelectorAll<HTMLButtonElement>('button')].find((b) => teks(b) === label || b.getAttribute('aria-label') === label)!;
  function tangkapEmail(): string[] {
    const dibuka: string[] = [];
    (fixture.componentInstance as unknown as { bukaEmail: (m: string) => void }).bukaEmail = (m) => dibuka.push(m);
    return dibuka;
  }

  async function pindah(d: DetailSesi): Promise<void> {
    const pilih = akar().querySelector<HTMLSelectElement>('.pilih-sesi select')!;
    pilih.value = String(d.id);
    pilih.dispatchEvent(new Event('change'));
    await jawabDetail(d);
  }

  const nilai = (): string[] => [...akar().querySelectorAll('.nilai-token')].map(teks);
  const mata = (): HTMLButtonElement[] => [...akar().querySelectorAll<HTMLButtonElement>('table .tombol-mata')];

  afterEach(() => {
    galatEmail = '';
    vi.restoreAllMocks();
    http.verify();
  });

  it('token tersamar sejak awal; ikon mata hanya membuka barisnya sendiri dan bisa menutup lagi', async () => {
    await buka();
    expect(nilai()).toEqual(['••••-••••', '••••-••••']);
    expect(akar().innerHTML).not.toContain('AB3C-D12K');
    expect(teks(akar())).toContain('Tidak tersimpan');
    expect(mata()[1].getAttribute('aria-label')).toBe('Tampilkan token Peserta contoh 1 TIU 5');
    mata()[1].click();
    fixture.detectChanges();
    expect(nilai()).toEqual(['••••-••••', 'EF5G-H67J']);
    expect(mata()[1].getAttribute('aria-label')).toBe('Sembunyikan token Peserta contoh 1 TIU 5');
    mata()[1].click();
    fixture.detectChanges();
    expect(nilai()).toEqual(['••••-••••', '••••-••••']);
  });

  it('token kembali tersamar setelah pindah sesi', async () => {
    await buka();
    mata()[0].click();
    fixture.detectChanges();
    await pindah(SERENTAK);
    expect(nilai()).toEqual(['•••••-•••••', '•••••-•••••']);
    await pindah(INDIVIDU);
    expect(nilai()).toEqual(['••••-••••', '••••-••••']);
  });

  it('Tes diundang hanya memuat tes yang tokennya masih aktif', async () => {
    await buka();
    const baris = [...akar().querySelectorAll('table')[0].querySelectorAll('tbody tr')].map((r) => teks(r.children[2]));
    expect(baris).toEqual(['TIU 5', '—']);
  });

  it('aksi kelompok berupa ikon bernama; token dibatalkan hanya bisa dilihat pesertanya', async () => {
    await buka();
    await pindah(SERENTAK);
    const aksi = [...akar().querySelectorAll('.aksi-ikon')].map((a) => [...a.querySelectorAll('button')].map((b) => b.getAttribute('aria-label')));
    expect(aksi).toEqual([
      ['Lihat peserta: Tes Koran', 'Tambah kuota: Tes Koran', 'Token baru: Tes Koran', 'Batalkan token: Tes Koran'],
      ['Lihat peserta: TIU 5'],
    ]);
    const tooltip = [...akar().querySelectorAll('.aksi-ikon')[0].querySelectorAll('button')].map((b) => b.getAttribute('data-tooltip'));
    expect(tooltip).toEqual(['Lihat peserta', 'Tambah kuota', 'Token baru', 'Batalkan token']);
    expect([...akar().querySelectorAll('.ket-dibatalkan')].map(teks)).toEqual(['Dibatalkan, hanya bisa dilihat']);
  });

  it('pratinjau berisi email sungguhan dengan token tersamar; ikon mata membukanya', async () => {
    await buka();
    expect(pratinjau()).toBe('Token: ••••-••••');
    tombol('Tampilkan token di pratinjau').click();
    fixture.detectChanges();
    expect(pratinjau()).toBe('Token: EF5G-H67J');
  });

  it('Kirim undangan memakai token yang sama: tanpa konfirmasi, tanpa membuat token baru, lalu ditandai', async () => {
    await buka();
    const dibuka = tangkapEmail();
    const tanya = vi.spyOn(window, 'confirm');
    tombol('Kirim undangan').click();
    const r = http.expectOne('/api/admin/sesi/1/undangan');
    expect(r.request.body).toEqual({ email: 'peserta1@contoh.test' });
    r.flush({ undangan: UNDANGAN });
    await vi.waitFor(() => http.expectOne('/api/admin/sesi/1/undangan-dikirim').flush(null));
    expect(dibuka).toEqual(['mailto:peserta1@contoh.test?body=EF5G-H67J']);
    expect(tanya).not.toHaveBeenCalled();
    http.expectNone('/api/admin/sesi/1/token-baru');
    await jawabDetail(INDIVIDU);
  });

  it('kirim ditolak server: alasannya tampil, email tidak dibuka, tidak ditandai, tombol aktif lagi', async () => {
    await buka();
    const dibuka = tangkapEmail();
    tombol('Kirim undangan').click();
    fixture.detectChanges();
    expect(tombol('Kirim undangan').disabled).toBe(true);
    http.expectOne('/api/admin/sesi/1/undangan').flush({ pesan: 'Ditolak: lewat jadwal' }, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teks(akar())).toContain('Ditolak: lewat jadwal');
      expect(tombol('Kirim undangan').disabled).toBe(false);
    });
    expect(dibuka).toEqual([]);
  });

  it('Token baru hanya setelah konfirmasi', async () => {
    await buka();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    tombol('Token baru: Peserta contoh 1').click();
    await fixture.whenStable();
    http.expectNone('/api/admin/sesi/1/token-baru');
  });

  it('email token kelompok bisa dikirim ulang setelah halaman dimuat ulang, dengan token yang sama', async () => {
    await buka();
    await pindah(SERENTAK);
    const dibuka = tangkapEmail();
    tombol('Kirim email token ke penerima').click();
    http.expectOne('/api/admin/sesi/2/email-kelompok').flush({ email: EMAIL_K });
    await vi.waitFor(() => http.expectOne('/api/admin/sesi/2/email-kelompok-dikirim').flush(null));
    expect(dibuka).toEqual(['mailto:panitia@contoh.test?body=7KQ4M-X9RTC']);
    await jawabDetail(SERENTAK);
  });

  it('pratinjau gagal disusun: alasannya tampil di kartu pratinjau', async () => {
    galatEmail = 'Token TIU 5 tersimpan tetapi tidak dapat dibuka di server ini.';
    await buka();
    expect(teks(akar().querySelector('.kolom-pratinjau .kotak-galat'))).toContain(galatEmail);
  });

  // ---------- B-17: jawaban terlambat dan galat yang tidak tertukar ----------

  function pilihSesi(id: number) {
    const pilih = akar().querySelector<HTMLSelectElement>('.pilih-sesi select')!;
    pilih.value = String(id);
    pilih.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return http.expectOne(`/api/admin/sesi/${id}`);
  }

  it('ganti sesi cepat: isi sesi lama hilang dan jawaban yang terlambat diabaikan', async () => {
    await buka();
    const serentak = pilihSesi(2);
    expect(akar().querySelectorAll('table').length).toBe(0);
    const individu = pilihSesi(1);
    individu.flush(INDIVIDU);
    (await vi.waitFor(() => http.expectOne('/api/admin/sesi/1/undangan'))).flush({ undangan: UNDANGAN });
    serentak.flush(SERENTAK);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(teks(akar())).not.toContain('Token kelompok');
    expect(nilai()).toEqual(['••••-••••', '••••-••••']);
  });

  it('isi sesi gagal dimuat: sesi sebelumnya tidak tetap tampil', async () => {
    await buka();
    pilihSesi(2).flush({ pesan: 'Server sibuk' }, { status: 503, statusText: 'Galat' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(akar().querySelectorAll('table').length).toBe(0);
    expect(teks(akar())).toContain('Server sibuk');
    expect(teks(akar())).toContain('Isi sesi gagal dimuat');
  });

  it('Lihat peserta: token lain yang dibuka terakhir yang tampil; gagal dimuat bukan "belum ada peserta"', async () => {
    await buka();
    await pindah(SERENTAK);
    const peserta = (ujian_id: number, nama: string) => ({ ujian_id, nama, email: null, masuk_pada: '2026-11-10T08:05:00', persetujuan_pada: null, persetujuan_versi: null, status: 'DIKIRIM', nama_kembar: false });
    tombol('Lihat peserta: Tes Koran').click();
    const koran = http.expectOne('/api/admin/kelompok/1/peserta');
    tombol('Lihat peserta: TIU 5').click();
    http.expectOne('/api/admin/kelompok/2/peserta').flush({ peserta: [peserta(22, 'Peserta Dua')] });
    koran.flush({ peserta: [peserta(11, 'Peserta Satu')] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(teks(akar().querySelector('.tabel-peserta-masuk tbody'))).toContain('Peserta Dua');
    expect(teks(akar().querySelector('.tabel-peserta-masuk tbody'))).not.toContain('Peserta Satu');
    tombol('Lihat peserta: Tes Koran').click();
    http.expectOne('/api/admin/kelompok/1/peserta').flush({ pesan: 'Server sibuk' }, { status: 503, statusText: 'Galat' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(teks(akar().querySelector('.tabel-peserta-masuk tbody'))).toContain('Daftar peserta gagal dimuat');
  });

  it('setelah sesi dibuat, pilihan Sesi menunjuk sesi yang isinya ditampilkan', async () => {
    await buka();
    const BARU = { ...INDIVIDU, id: 9, nama_sesi: 'Sesi 9' } as DetailSesi;
    const k = fixture.componentInstance as unknown as { kirimBuat: (b: () => Promise<number>) => Promise<void> };
    const selesai = k.kirimBuat(async () => 9);
    (await vi.waitFor(() => http.expectOne('/api/admin/sesi'))).flush({ sesi: [INDIVIDU, SERENTAK, BARU] });
    await jawabDetail(BARU);
    await selesai;
    fixture.detectChanges();
    const pilih = akar().querySelector<HTMLSelectElement>('.pilih-sesi select')!;
    expect(pilih.value).toBe('9');
    expect(teks(pilih.selectedOptions[0])).toContain('Sesi 9');
  });

  it('sesi berhasil dibuat tetapi daftar gagal dimuat: bukan pesan gagal membuat', async () => {
    await buka();
    const k = fixture.componentInstance as unknown as { kirimBuat: (b: () => Promise<number>) => Promise<void>; galatBuat: () => string[] };
    const selesai = k.kirimBuat(async () => 9);
    (await vi.waitFor(() => http.expectOne('/api/admin/sesi'))).flush({ pesan: 'Server sibuk' }, { status: 503, statusText: 'Galat' });
    await selesai;
    fixture.detectChanges();
    expect(k.galatBuat()).toEqual([]);
    expect(teks(akar())).toContain('Sesi sudah dibuat, tetapi daftar sesi gagal dimuat. Jangan buat ulang');
  });
});
