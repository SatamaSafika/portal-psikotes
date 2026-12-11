import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AntreanSimpan, type StatusSimpan } from './antrean-simpan';
import { ApiPeserta, kodeGalat, statusGalat } from './api.service';
import { AntreanKoran, JamKoran, reaksiTolakKoran, SusunanKoran, type SoalKoran } from './koran';
import type { DataLatihan, InfoUjian, SoalPapi, SoalPublik, SoalSjt } from './model';
import { ingatLevel } from './level-peserta';
import { TesSelesai } from './tes-selesai';
import { HitungMundur } from './waktu';

const SINKRON_MS = 30_000;

/**
 * Saat waktu habis, sisa jawaban dicoba disimpan beberapa kali lagi. Server masih menerima jawaban
 * toleransi_kirim_detik (5 detik) setelah batas, jadi seluruh percobaan harus selesai di bawah itu (B-18).
 */
export const PERCOBAAN_SIMPAN_WAKTU_HABIS = 3;
export const JEDA_SIMPAN_WAKTU_HABIS_MS = 1000;

/**
 * Penyebab pengerjaan ditutup: kirim manual, waktu habis (batas keras), dihentikan batas pengaman (B-07 lanjutan),
 * atau ditutup server karena sebab lain pada tes berbatas anjuran (mis. dibatalkan HC).
 */
export type AlasanSelesai = 'kirim' | 'waktu' | 'dihentikan' | 'ditutup';

const jeda = (ms: number): Promise<void> => new Promise((selesai) => setTimeout(selesai, ms));

/** Antrean simpan TIU atau Koran, sejauh yang dibutuhkan saat menutup pengerjaan. */
interface AntreanTutup {
  kosongkan(): Promise<boolean>;
  readonly ditolakPermanen: boolean;
}

/**
 * Keadaan satu ujian peserta (satu token = satu tes): info dari server, soal, jawaban,
 * hitung mundur, simpan otomatis, dan kirim (termasuk kirim otomatis saat waktu habis).
 * TIU, dua-pernyataan (B-07), dan situasi (B-09) memakai simpan otomatis per nomor; Koran memakai kiriman berurutan
 * dengan waktu_ms.
 */
@Injectable({ providedIn: 'root' })
export class PengerjaanService {
  private readonly api = inject(ApiPeserta);
  private readonly router = inject(Router);
  private readonly tesSelesai = inject(TesSelesai);

  readonly info = signal<InfoUjian | null>(null);
  readonly latihan = signal<DataLatihan | null>(null);
  readonly soal = signal<SoalPublik[]>([]);
  /** Bentuk dua-pernyataan: pernyataan A/B per nomor (urutan tetap) dan instruksi dari bank. */
  readonly soalPapi = signal<SoalPapi[]>([]);
  readonly instruksiPapi = signal<string | null>(null);
  /** Bentuk situasi (B-09): skenario dan pilihan A sampai D per soal, urutan tetap. */
  readonly soalSjt = signal<SoalSjt[]>([]);
  readonly soalKoran = signal<SoalKoran | null>(null);
  readonly susunanKoran = computed(() => {
    const s = this.soalKoran();
    return s ? new SusunanKoran(s) : null;
  });
  /** Jawaban per nomor (TIU 6 dan Koran: nomor datar). null = kosong. */
  readonly jawaban = signal<ReadonlyMap<number, string | null>>(new Map());
  readonly sisaDetik = signal<number | null>(null);
  /** Detik waktu tambahan setelah batas anjuran (B-07 lanjutan); 0 sebelum batas atau untuk tes berbatas keras. */
  readonly lewatDetik = signal(0);
  /** Durasi hanya anjuran (dua-pernyataan, 5.4.2): tidak ada kirim otomatis saat 00:00. */
  readonly waktuAnjuran = computed(() => this.info()?.waktu_anjuran === true);
  readonly sudahMulai = computed(() => !!this.info()?.mulai_pada);
  /** Soal dan jawaban sudah dimuat dan hitung mundur berjalan. */
  readonly siap = signal(false);

  private readonly antreanTiu = signal(this.antreanTiuBaru());
  private readonly antreanKoran = signal<AntreanKoran | null>(null);
  readonly statusSimpan = computed<StatusSimpan>(() => (this.antreanKoran() ?? this.antreanTiu()).status());

  private hitung: HitungMundur | null = null;
  private jam: JamKoran | null = null;
  private detik: ReturnType<typeof setInterval> | null = null;
  private sinkron: ReturnType<typeof setInterval> | null = null;
  private menutup = false;

  private antreanTiuBaru(): AntreanSimpan {
    return new AntreanSimpan(
      async (kiriman) => {
        try {
          await this.api.simpanJawaban(kiriman);
        } catch (galat) {
          this.tanganiGalatSimpan(galat);
          throw galat;
        }
      },
      undefined,
      undefined,
      // 400 "Jawaban tidak valid" tidak akan pernah diterima: jangan mengulang selamanya (B-18).
      (galat) => statusGalat(galat) === 400,
    );
  }

  private antreanKoranBaru(): AntreanKoran {
    return new AntreanKoran(
      async (kiriman) => {
        try {
          await this.api.simpanKoran(kiriman);
        } catch (galat) {
          this.tanganiGalatSimpan(galat);
          // Jam browser mendahului jam server: samakan jam sekarang, kiriman dicoba lagi oleh antrean.
          if (kodeGalat(galat) === 'KORAN_TIME_AHEAD') this.sinkronInfo();
          throw galat;
        }
      },
      // Reaksi mengikuti kode penolakan server, bukan semua 400 dianggap salah urutan (B-18).
      (galat) => reaksiTolakKoran(statusGalat(galat), kodeGalat(galat)),
      async () => {
        const { jawaban } = await this.api.jawaban();
        return jawaban.reduce((m, j) => Math.max(m, j.nomor), 0);
      },
    );
  }

  /** 409 = ujian sudah tidak menerima jawaban, 401 = sesi sudah ditutup server: tutup pengerjaan, tidak dicoba lagi. */
  private tanganiGalatSimpan(galat: unknown): void {
    const s = statusGalat(galat);
    if (s === 409 || s === 401) void this.selesai(this.alasanTutup(galat));
  }

  /**
   * Penyebab ujian ditutup server, menurut kode (B-07 lanjutan): batas pengaman (TES_DIHENTIKAN) punya halaman
   * sendiri. Tes berbatas anjuran tidak pernah "waktu habis", jadi penutupan lain di sana = ditutup.
   */
  private alasanTutup(galat: unknown): AlasanSelesai {
    if (kodeGalat(galat) === 'TES_DIHENTIKAN') return 'dihentikan';
    return this.waktuAnjuran() ? 'ditutup' : 'waktu';
  }

  /** Muat info ujian dari server. Melempar galat (mis. 401) bila sesi peserta tidak berlaku. */
  async muatInfo(): Promise<InfoUjian> {
    const info = await this.api.saya();
    this.terimaInfo(info);
    return info;
  }

  async muatLatihan(): Promise<DataLatihan> {
    const ada = this.latihan();
    if (ada) return ada;
    const data = await this.api.latihan();
    this.latihan.set(data);
    return data;
  }

  /**
   * Mulai tes (aman diulang), lalu muat soal dan jawaban tersimpan, lalu jalankan hitung mundur.
   * Bila sudah siap (mis. kembali dari halaman konfirmasi), tidak memuat ulang supaya jawaban yang
   * belum terkirim tidak tertimpa.
   */
  async siapkanPengerjaan(): Promise<void> {
    if (this.siap()) {
      if (!this.menutup && this.detik === null) this.jalankanWaktu();
      return;
    }
    this.menutup = false;
    if (!this.sudahMulai()) this.terimaInfo(await this.api.mulai());
    const info = this.info()!;

    if (info.bentuk === 'lajur-angka') {
      const [soal, jawaban] = await Promise.all([this.api.soalKoran(), this.api.jawaban()]);
      this.soalKoran.set(soal);
      this.jawaban.set(new Map(jawaban.jawaban.map((j) => [j.nomor, j.jawaban])));
      this.antreanKoran.set(this.antreanKoranBaru());
    } else if (info.bentuk === 'dua-pernyataan') {
      // Tanpa latihan (D-23): instruksi ikut di respons soal.
      const [soal, jawaban] = await Promise.all([this.api.soalPapi(), this.api.jawaban()]);
      this.soalPapi.set(soal.soal);
      this.instruksiPapi.set(soal.instruksi);
      this.jawaban.set(new Map(jawaban.jawaban.map((j) => [j.nomor, j.jawaban])));
    } else if (info.bentuk === 'situasi') {
      // Tanpa latihan dan tanpa gambar (D-32); instruksi tetap di layar Instruksi.
      const [soal, jawaban] = await Promise.all([this.api.soalSjt(), this.api.jawaban()]);
      this.soalSjt.set(soal.soal);
      this.jawaban.set(new Map(jawaban.jawaban.map((j) => [j.nomor, j.jawaban])));
    } else {
      const [soal, jawaban] = await Promise.all([this.api.soal(), this.api.jawaban(), this.muatLatihan()]);
      this.soal.set(soal.soal);
      this.jawaban.set(new Map(jawaban.jawaban.map((j) => [j.nomor, j.jawaban])));
    }
    this.siap.set(true);
    this.jalankanWaktu();
  }

  /** TIU, dua-pernyataan, situasi: simpan atau kosongkan jawaban satu nomor. */
  jawab(nomor: number, nilai: string | null): void {
    if (this.menutup) return;
    const baru = new Map(this.jawaban());
    baru.set(nomor, nilai);
    this.jawaban.set(baru);
    this.antreanTiu().tandai(nomor, nilai);
  }

  /**
   * Koran: kunci jawaban satu kotak dengan waktu_ms-nya. false bila waktu sudah habis
   * (jawaban pada atau setelah durasi tidak dihitung, sama dengan aturan server).
   */
  jawabKoran(nomor: number, digit: string): boolean {
    const antrean = this.antreanKoran();
    const info = this.info();
    if (this.menutup || !antrean || !this.jam || !info) return false;
    const waktu = this.jam.ambil(performance.now());
    if (waktu >= info.durasi_detik * 1000) return false;
    const baru = new Map(this.jawaban());
    baru.set(nomor, digit);
    this.jawaban.set(baru);
    antrean.tambah({ nomor, jawaban: digit, waktu_ms: waktu });
    return true;
  }

  /** Koran: kirim yang tertunda sekarang (mis. saat pindah halaman), tanpa menunggu jeda. */
  simpanKoranSekarang(): void {
    void this.antreanKoran()?.kosongkan();
  }

  /** Kirim jawaban (dari tombol konfirmasi). */
  async kirim(): Promise<void> {
    await this.selesai('kirim');
  }

  private terimaInfo(info: InfoUjian): void {
    this.info.set(info);
    const sekarang = performance.now();
    if (info.sisa_detik !== null) {
      const lewat = info.lewat_detik ?? 0;
      if (this.hitung) this.hitung.sinkron(info.sisa_detik, sekarang, lewat);
      else this.hitung = new HitungMundur(info.sisa_detik, sekarang, lewat);
      this.perbaruiWaktu(sekarang);
    }
    if (info.bentuk === 'lajur-angka' && info.berjalan_ms !== null) {
      if (this.jam) this.jam.sinkron(info.berjalan_ms, sekarang);
      else this.jam = new JamKoran(info.berjalan_ms, sekarang);
    }
  }

  private jalankanWaktu(): void {
    this.hentikanWaktu();
    this.detik = setInterval(() => {
      if (!this.hitung) return;
      const sisa = this.perbaruiWaktu(performance.now());
      // Waktu anjuran (5.4.2): tidak ada kirim otomatis, timer beralih ke hitung naik.
      if (sisa === 0 && !this.waktuAnjuran()) void this.selesai('waktu');
    }, 250);
    this.sinkron = setInterval(() => this.sinkronInfo(), SINKRON_MS);
  }

  /** Perbarui sisa dan waktu tambahan dari jam yang disamakan dengan server. Mengembalikan sisa. */
  private perbaruiWaktu(sekarang: number): number {
    const sisa = this.hitung!.sisa(sekarang);
    this.sisaDetik.set(sisa);
    this.lewatDetik.set(this.waktuAnjuran() ? this.hitung!.lewat(sekarang) : 0);
    return sisa;
  }

  /** Samakan info dan jam dengan server. Galat lain diabaikan (dicoba lagi di sinkron berikutnya). */
  private sinkronInfo(): void {
    this.api.saya().then(
      (info) => this.terimaInfo(info),
      (galat) => {
        // Sesi sudah ditutup server (waktu habis lebih dulu di server, atau batas pengaman dua-pernyataan).
        if (statusGalat(galat) === 401) void this.selesai(this.alasanTutup(galat));
      },
    );
  }

  private hentikanWaktu(): void {
    if (this.detik !== null) clearInterval(this.detik);
    if (this.sinkron !== null) clearInterval(this.sinkron);
    this.detik = this.sinkron = null;
  }

  /**
   * Saat waktu habis: coba simpan sisa jawaban beberapa kali lagi selama server masih menerima (toleransi
   * kirim). Berhenti lebih awal bila server menolak secara permanen. true bila semua tersimpan.
   */
  private async simpanSisaSaatWaktuHabis(antrean: AntreanTutup): Promise<boolean> {
    for (let i = 0; i < PERCOBAAN_SIMPAN_WAKTU_HABIS; i++) {
      if (i > 0) await jeda(JEDA_SIMPAN_WAKTU_HABIS_MS);
      if (await antrean.kosongkan()) return true;
      if (antrean.ditolakPermanen) return false;
    }
    return false;
  }

  /**
   * Menutup pengerjaan: simpan sisa jawaban, kirim, lalu ke halaman selesai.
   * - Kirim manual: hanya bila semua jawaban tersimpan (jaringan putus: peserta mencoba lagi). Bila server menolak
   *   sisa jawaban secara permanen, kirim tetap diizinkan supaya peserta tidak terkunci.
   * - Waktu habis: sisa jawaban dicoba disimpan beberapa kali lagi; kegagalan kirim diabaikan karena server tetap
   *   menutup ujian otomatis.
   * Bila ada jawaban yang tidak tersimpan, halaman selesai diberi tahu (?tertunda=1) supaya tidak menulis
   * "Jawaban Anda telah tersimpan" (B-18).
   */
  private async selesai(alasan: AlasanSelesai): Promise<void> {
    if (this.menutup) return;
    this.menutup = true;
    this.hentikanWaktu();
    const antrean: AntreanTutup = this.antreanKoran() ?? this.antreanTiu();
    let tersimpan = false;
    try {
      if (alasan === 'dihentikan' || alasan === 'ditutup') {
        // Server sudah menutup ujian (B-07 lanjutan): tidak ada yang bisa disimpan atau dikirim lagi.
        // Jujur ke peserta: "tertunda" hanya bila memang masih ada jawaban yang belum sampai ke server.
        // Status ikut diperiksa: kiriman yang sedang berjalan (lalu ditolak) sudah keluar dari daftar tertunda
        // tetapi belum tersimpan.
        const a = this.antreanTiu();
        tersimpan = a.status() === 'tersimpan' && !a.adaTertunda;
      } else {
        tersimpan = alasan === 'waktu' ? await this.simpanSisaSaatWaktuHabis(antrean) : await antrean.kosongkan();
        if (!tersimpan && alasan === 'kirim' && !antrean.ditolakPermanen) {
          throw new Error('Sebagian jawaban belum tersimpan. Periksa koneksi lalu coba lagi.');
        }
        await this.api.kirim();
      }
    } catch (galat) {
      const s = statusGalat(galat);
      const kode = kodeGalat(galat);
      // Kirim ditolak karena batas pengaman (409/401 TES_DIHENTIKAN): halaman akhirnya halaman penghentian.
      if (kode === 'TES_DIHENTIKAN') alasan = 'dihentikan';
      // Tes berbatas anjuran tidak pernah "waktu habis": kirim yang ditolak karena ujian sudah ditutup = ditutup.
      // Tes berbatas keras tetap seperti sebelumnya (alur Operator tidak berubah).
      else if (alasan === 'kirim' && (s === 409 || s === 401) && kode !== 'BELUM_LENGKAP' && this.waktuAnjuran()) {
        alasan = 'ditutup';
      }
      // Dua-pernyataan: server menolak kirim karena masih ada nomor yang belum tersimpan (B-07). Bukan waktu habis:
      // muat ulang jawaban dari server supaya navigasi menunjukkan nomor yang kosong, lalu peserta melanjutkan.
      if (alasan === 'kirim' && kode === 'BELUM_LENGKAP') {
        this.menutup = false;
        this.jalankanWaktu();
        await this.segarkanJawaban();
        throw galat;
      }
      if (alasan === 'kirim' && s !== 409 && s !== 401) {
        // Kirim manual gagal karena jaringan: biarkan peserta mencoba lagi.
        this.menutup = false;
        this.jalankanWaktu();
        throw galat;
      }
    }
    this.antreanTiu().berhenti();
    this.antreanKoran()?.berhenti();
    const info = this.info();
    if (info) {
      this.tesSelesai.catat(info.level, info.tes);
      ingatLevel(info.level);
    }
    this.reset();
    const queryParams: Record<string, string> = {};
    if (alasan !== 'kirim') queryParams['alasan'] = alasan;
    if (!tersimpan) queryParams['tertunda'] = '1';
    await this.router.navigate(['/selesai'], { queryParams });
  }

  /** Samakan jawaban di layar dengan yang tersimpan di server. Gagal: biarkan (galat kirim sudah ditampilkan). */
  private async segarkanJawaban(): Promise<void> {
    try {
      const { jawaban } = await this.api.jawaban();
      this.jawaban.set(new Map(jawaban.map((j) => [j.nomor, j.jawaban])));
    } catch {
      // Sengaja tidak dilempar: pesan "belum tersimpan" dari server lebih penting dan sudah diteruskan.
    }
  }

  private reset(): void {
    this.info.set(null);
    this.latihan.set(null);
    this.soal.set([]);
    this.soalPapi.set([]);
    this.instruksiPapi.set(null);
    this.soalSjt.set([]);
    this.soalKoran.set(null);
    this.jawaban.set(new Map());
    this.sisaDetik.set(null);
    this.lewatDetik.set(0);
    this.siap.set(false);
    this.hitung = null;
    this.jam = null;
    this.antreanTiu.set(this.antreanTiuBaru());
    this.antreanKoran.set(null);
  }
}
