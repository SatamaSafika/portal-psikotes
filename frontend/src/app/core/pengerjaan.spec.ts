import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiPeserta } from './api.service';
import type { InfoUjian } from './model';
import { JEDA_SIMPAN_WAKTU_HABIS_MS, PERCOBAAN_SIMPAN_WAKTU_HABIS, PengerjaanService } from './pengerjaan.service';

/** Info ujian TIU 5 dummy: sudah mulai, sisa 2 detik. */
const INFO: InfoUjian = {
  bentuk: 'pilihan-gambar', tes: 'tes-2', level: 'operator', nama: 'Peserta Uji', nama_sesi: 'Sesi Uji', status: 'BERJALAN',
  waktu_tutup: '2026-12-07T12:00:00', mulai_pada: '2026-12-07T09:00:00', batas_selesai: '2026-12-07T09:10:00',
  sisa_detik: 2, berjalan_ms: 598_000, durasi_detik: 600, jumlah_soal: 30, jumlah_nomor: 30, jumlah_halaman: null,
};

const jaringanPutus = () => new HttpErrorResponse({ status: 0 });
const tolak400 = () => new HttpErrorResponse({ status: 400, error: { pesan: 'Jawaban tidak valid' } });

describe('menutup pengerjaan (B-18)', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let navigasi: ReturnType<typeof vi.fn>;
  let layanan: PengerjaanService;

  beforeEach(async () => {
    vi.useFakeTimers();
    sessionStorage.clear();
    api = {
      saya: vi.fn(async () => INFO),
      mulai: vi.fn(async () => INFO),
      soal: vi.fn(async () => ({ soal: [{ nomor: 1, gambar: 'tiu5-01.png' }] })),
      jawaban: vi.fn(async () => ({ jawaban: [] })),
      latihan: vi.fn(async () => ({ instruksi: 'x', latihan: [] })),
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

  /** Biarkan waktu habis (sisa 2 detik) lalu tunggu semua percobaan simpan ulang. */
  async function waktuHabis(): Promise<void> {
    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(PERCOBAAN_SIMPAN_WAKTU_HABIS * JEDA_SIMPAN_WAKTU_HABIS_MS);
  }

  it('waktu habis, koneksi sempat putus lalu pulih: jawaban tersimpan pada percobaan ulang, tanpa tanda tertunda', async () => {
    let gagal = 2;
    api['simpanJawaban'].mockImplementation(async () => {
      if (gagal-- > 0) throw jaringanPutus();
    });
    layanan.jawab(1, '3');
    await waktuHabis();
    // Simpan otomatis biasa gagal, percobaan pertama saat waktu habis gagal, percobaan kedua berhasil.
    expect(api['simpanJawaban']).toHaveBeenCalledTimes(3);
    expect(api['kirim']).toHaveBeenCalledTimes(1);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'waktu' } });
  });

  it('waktu habis dan koneksi tetap putus: dicoba terbatas, lalu halaman selesai diberi tanda tertunda', async () => {
    api['simpanJawaban'].mockRejectedValue(jaringanPutus());
    api['kirim'].mockRejectedValue(jaringanPutus());
    layanan.jawab(1, '3');
    await waktuHabis();
    // 1 simpan otomatis biasa (detik 0,8, sebelum waktu habis) + percobaan terbatas saat waktu habis.
    expect(api['simpanJawaban']).toHaveBeenCalledTimes(1 + PERCOBAAN_SIMPAN_WAKTU_HABIS);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'waktu', tertunda: '1' } });
  });

  it('waktu habis tanpa jawaban tertunda: langsung selesai tanpa tanda tertunda', async () => {
    await waktuHabis();
    expect(api['simpanJawaban']).not.toHaveBeenCalled();
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { alasan: 'waktu' } });
  });

  it('kirim manual saat koneksi putus: peserta tetap di halaman dan bisa mencoba lagi', async () => {
    api['simpanJawaban'].mockRejectedValue(jaringanPutus());
    layanan.jawab(1, '3');
    await expect(layanan.kirim()).rejects.toThrow(/belum tersimpan/);
    expect(api['kirim']).not.toHaveBeenCalled();
    expect(navigasi).not.toHaveBeenCalled();
  });

  it('kirim manual saat server menolak isi jawaban secara permanen: tetap bisa mengirim, selesai bertanda tertunda', async () => {
    api['simpanJawaban'].mockRejectedValue(tolak400());
    layanan.jawab(1, '3');
    await layanan.kirim();
    expect(api['simpanJawaban']).toHaveBeenCalledTimes(1);
    expect(api['kirim']).toHaveBeenCalledTimes(1);
    expect(navigasi).toHaveBeenCalledWith(['/selesai'], { queryParams: { tertunda: '1' } });
  });
});
