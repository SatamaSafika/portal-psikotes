// B-07 lanjutan: waktu anjuran dua-pernyataan (Panduan Bridging v1.11 5.4.2, D-26 s.d. D-29). Data DUMMY.
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiPeserta } from './api.service';
import type { InfoUjian } from './model';
import { PengerjaanService } from './pengerjaan.service';
import { HitungMundur } from './waktu';

/** Dua-pernyataan dummy: sudah mulai, sisa 2 detik dari batas anjuran. */
const INFO: InfoUjian = {
  bentuk: 'dua-pernyataan', tes: 'tes-2', level: 'foreman', nama: 'Peserta Uji', nama_sesi: 'Sesi Uji', status: 'BERJALAN',
  waktu_tutup: '2026-12-09T12:00:00', mulai_pada: '2026-12-09T09:00:00', batas_selesai: '2026-12-09T09:15:00',
  sisa_detik: 2, lewat_detik: 0, berjalan_ms: 898_000, durasi_detik: 900, jumlah_soal: 3, jumlah_nomor: 3,
  jumlah_halaman: null, waktu_anjuran: true,
};
const SOAL = { instruksi: 'x', soal: [1, 2, 3].map((nomor) => ({ nomor, a: `dummy ${nomor}A`, b: `dummy ${nomor}B` })) };

const galat = (status: number, kode?: string) => new HttpErrorResponse({ status, error: { pesan: 'dummy', kode } });

describe('HitungMundur: hitung naik setelah batas (5.4.2)', () => {
  it('lewat 0 sebelum batas, lalu naik per detik', () => {
    const h = new HitungMundur(2, 0);
    expect(h.lewat(1000)).toBe(0);
    expect(h.sisa(2000)).toBe(0);
    expect(h.lewat(2000)).toBe(0);
    expect(h.lewat(22_500)).toBe(20);
  });

  it('disamakan dengan lewat_detik dari server bila sisa sudah 0 (muat ulang halaman)', () => {
    const h = new HitungMundur(0, 10_000, 75);
    expect(h.sisa(10_000)).toBe(0);
    expect(h.lewat(10_000)).toBe(75);
    h.sinkron(0, 20_000, 90);
    expect(h.lewat(20_000)).toBe(90);
  });
});

describe('PengerjaanService waktu anjuran (B-07 lanjutan)', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let navigasi: ReturnType<typeof vi.fn>;
  let layanan: PengerjaanService;

  beforeEach(async () => {
    vi.useFakeTimers();
    sessionStorage.clear();
    api = {
      saya: vi.fn(async () => INFO),
      mulai: vi.fn(async () => INFO),
      soalPapi: vi.fn(async () => SOAL),
      jawaban: vi.fn(async () => ({ jawaban: [] })),
      simpanJawaban: vi.fn(async () => undefined),
      kirim: vi.fn(async () => undefined),
    };
    navigasi = vi.fn(async () => true);
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiPeserta, useValue: api },
        { provide: Router, useValue: { navigate: navigasi } },
      ],
    });
    layanan = TestBed.inject(PengerjaanService);
    await layanan.muatInfo();
    await layanan.siapkanPengerjaan();
  });

  afterEach(() => vi.useRealTimers());

  it('00:00 tidak mengirim otomatis; timer beralih ke hitung naik', async () => {
    expect(layanan.waktuAnjuran()).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(layanan.sisaDetik()).toBe(0);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(layanan.lewatDetik()).toBeGreaterThanOrEqual(19);
    expect(api['kirim']).not.toHaveBeenCalled();
    expect(navigasi).not.toHaveBeenCalled();
  });

  it('simpan ditolak karena batas pengaman (409 TES_DIHENTIKAN): ke halaman penghentian', async () => {
    api['simpanJawaban'].mockRejectedValue(galat(409, 'TES_DIHENTIKAN'));
    layanan.jawab(1, 'A');
    await vi.advanceTimersByTimeAsync(1000);
    expect(api['kirim']).not.toHaveBeenCalled();
    // Jawaban yang ditolak tetap tercatat tertunda: halaman tidak boleh menulis "tersimpan".
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'dihentikan', tertunda: '1' } });
  });

  it('sinkron berkala menerima 401 TES_DIHENTIKAN (peserta diam 30 menit): ke halaman penghentian', async () => {
    api['saya'].mockRejectedValue(galat(401, 'TES_DIHENTIKAN'));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'dihentikan' } });
  });

  it('sesi ditutup karena sebab lain (401 tanpa kode, mis. dibatalkan HC): "ditutup", bukan "waktu habis"', async () => {
    api['saya'].mockRejectedValue(galat(401));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'ditutup' } });
  });

  it('kirim ditolak karena batas pengaman: ke halaman penghentian, bukan "Tes selesai"', async () => {
    api['kirim'].mockRejectedValue(galat(409, 'TES_DIHENTIKAN'));
    await layanan.kirim();
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'dihentikan' } });
  });
});
