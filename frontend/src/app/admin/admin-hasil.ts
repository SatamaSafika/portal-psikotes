import { Component, ElementRef, Injector, OnInit, afterNextRender, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { Avatar } from '../bersama/avatar';
import { Catatan } from '../bersama/catatan';
import { kodeGalat, pesanGalat } from '../core/api.service';
import { Ikon } from '../core/ikon';
import { DAFTAR_TES, LABEL_TES, type JenisTes } from '../core/model';
import {
  aspekKraepelin,
  catatanPerhatian,
  formatTanggalPendek,
  keadaanPapi,
  keadaanSjt,
  kelompokkanPeserta,
  labelKecocokan,
  labelLevel,
  nadaSkor,
  namaDenganKode,
  namaKompetensiSjt,
  persenSjt,
  perluNormaPapi,
  perluNormaSjt,
  petaNamaDimensi,
  skorDariMaks,
  rinciKoran,
  rincianLevel,
  rincianTes,
  ringkasPerhatian,
  teksKeadaanPapi,
  teksKeadaanSjt,
  type AspekTampil,
  type CatatanPerhatian,
  type KeadaanPapi,
  type NadaSkor,
  type PetaNamaDimensi,
} from './admin-alat';
import { ApiAdmin } from './admin-api.service';
import type { BarisHasil, JawabanNomor, KetentuanTes, NormaPapi, NormaSjt, PesertaHasil, SesiRingkas } from './admin-model';
import { GrafikInterval } from './grafik-interval';
import { lembarLaporan } from './laporan-excel';
import { LaporanPeserta } from './laporan-peserta';
import { ReviewPeserta } from './review-peserta';
import { buatXlsx, unduhXlsx } from './xlsx';

/** Baris tabel Hasil per halaman (D-38). */
export const BARIS_PER_HALAMAN = 50;

/** Norma satu tes gagal dimuat; `asal` = galat dari ApiAdmin (kode dan pesan server). */
class GalatNorma extends Error {
  constructor(
    readonly tes: 'Papikostik' | 'SJT',
    readonly asal: unknown,
  ) {
    super(`Norma ${tes} gagal dimuat`);
  }
}

/**
 * Hasil dan laporan: satu baris per peserta berisi ringkasan semua tesnya. Review membuka laporan di layar,
 * Cetak PDF membuka Pratinjau cetak PDF (B-13, prototipe v54 HcCetakOperator) dengan tombol Unduh PDF (dialog cetak
 * browser, Simpan sebagai PDF); tombol Cetak PDF di toolbar mencetak semua baris yang tampil. Detail jawaban membuka jawaban per nomor
 * dan tracking Koran per interval (benar/salah, tanpa kunci). Ekspor Excel (.xlsx) berisi rekap per peserta dan detail per tes. Hanya admin HC.
 *
 * Tabel final prototipe v54 (B-11, D-18): lima grup kolom (Peserta, Sesi, Hasil tes, Perhatian, Aksi), sub-kolom Hasil
 * tes urut baku (Kraepelin 4 aspek, TIU 5, TIU 6, Papikostik, SJT), baris bisa dibuka, kartu dan pill Perlu perhatian.
 * Tanpa highlight merah di UI (K-21); highlight hanya di Cetak PDF.
 */
@Component({
  selector: 'app-admin-hasil',
  imports: [GrafikInterval, LaporanPeserta, ReviewPeserta, Ikon, Avatar, Catatan],
  templateUrl: './admin-hasil.html',
})
export class AdminHasil implements OnInit {
  private readonly api = inject(ApiAdmin);
  private readonly injector = inject(Injector);
  protected readonly daftarTes = DAFTAR_TES;
  protected readonly label = LABEL_TES;

  protected readonly jenis = signal<JenisTes | ''>('');
  protected readonly sesi = signal('');
  protected readonly tanggal = signal('');
  /** Cari nama: tanpa membedakan huruf besar/kecil, di sisi browser (data sudah dimuat). */
  protected readonly cari = signal('');
  protected readonly daftarSesi = signal<SesiRingkas[]>([]);
  private readonly hasil = signal<BarisHasil[]>([]);
  protected readonly intervalDetik = signal(0);
  /** Ketentuan tes dari server untuk kolom Keterangan Review (B-12); null bila server lama tidak mengirimnya. */
  protected readonly ketentuan = signal<KetentuanTes | null>(null);
  /** Awal halaman, untuk menggulir ke atas saat berganti tampilan (tabel, Review, Detail jawaban). */
  private readonly atas = viewChild<ElementRef<HTMLElement>>('atas');
  protected readonly terpotong = signal(false);
  protected readonly memuat = signal(false);
  protected readonly galat = signal('');
  /** Daftar sesi untuk filter gagal dimuat; terpisah dari `galat` supaya tidak terhapus saat hasil berhasil dimuat. */
  protected readonly galatSesi = signal('');
  /** Hasil untuk filter sesi terpilih gagal dimuat: tabel kosong bukan berarti belum ada hasil. */
  protected readonly gagalMuat = signal(false);
  protected readonly statusJawaban = signal<'memuat' | 'siap' | 'gagal'>('siap');
  /** Nomor permintaan hasil terakhir; jawaban permintaan yang lebih lama diabaikan. */
  private urutMuat = 0;

  /** Pill di atas tabel: semua peserta, atau hanya yang punya catatan perhatian. */
  protected readonly tampilan = signal<'semua' | 'perhatian'>('semua');

  /** Filter jenis tes dan tanggal memilih peserta, tetapi semua tes peserta itu tetap masuk laporan. */
  private readonly pesertaTersaring = computed(() => {
    const jenis = this.jenis();
    const tanggal = this.tanggal();
    const cari = this.cari().trim().toLocaleLowerCase('id');
    return kelompokkanPeserta(this.hasil()).filter(
      (p) =>
        (!jenis || p.tes.some((t) => t.jenis_tes === jenis)) &&
        (!tanggal || p.tanggal.includes(tanggal)) &&
        (!cari || p.nama.toLocaleLowerCase('id').includes(cari)),
    );
  });

  /** Baris yang tampil (filter + pill). Ekspor Excel dan Cetak PDF di toolbar memakai baris ini. */
  protected readonly peserta = computed(() => {
    const daftar = this.pesertaTersaring();
    const k = this.ketentuan();
    return this.tampilan() === 'perhatian' ? daftar.filter((p) => catatanPerhatian(p, k).length > 0) : daftar;
  });

  // ----- Paging tabel (B-4, D-38) -----
  /**
   * Halaman tabel (mulai 1). Kembali ke 1 setiap filter, sesi, kata cari, atau pill berubah; tidak berubah saat data
   * diperbarui di tempat (mis. catatan HC disimpan), supaya HC tetap di halaman yang sama.
   */
  protected readonly halaman = linkedSignal({
    source: () => [this.jenis(), this.sesi(), this.tanggal(), this.cari(), this.tampilan()],
    computation: () => 1,
  });

  protected readonly jumlahHalaman = computed(() => Math.max(1, Math.ceil(this.peserta().length / BARIS_PER_HALAMAN)));

  /** Halaman yang ditampilkan: dijepit ke jangkauan, supaya data yang menyusut tidak menghasilkan tabel kosong. */
  protected readonly halamanTampil = computed(() => Math.min(Math.max(1, this.halaman()), this.jumlahHalaman()));

  /**
   * Hanya baris halaman ini yang dirender. Ringkasan, pill, Ekspor Excel, Cetak PDF, Review, Detail jawaban, dan
   * Pratinjau tetap memakai semua baris terfilter (`peserta`), bukan halaman ini.
   */
  protected readonly pesertaHalaman = computed(() => {
    const awal = (this.halamanTampil() - 1) * BARIS_PER_HALAMAN;
    return this.peserta().slice(awal, awal + BARIS_PER_HALAMAN);
  });

  /** "51-100 dari 312"; kosong bila tidak ada baris. */
  protected readonly rentangHalaman = computed(() => {
    const total = this.peserta().length;
    if (total === 0) return '';
    const awal = (this.halamanTampil() - 1) * BARIS_PER_HALAMAN + 1;
    return `${awal}-${Math.min(total, awal + BARIS_PER_HALAMAN - 1)} dari ${total}`;
  });

  protected keHalaman(n: number): void {
    this.halaman.set(Math.min(Math.max(1, n), this.jumlahHalaman()));
    this.keAtas();
  }

  /**
   * Kartu ringkasan: Peserta per level, Hasil tes per jenis, Perlu perhatian + jumlah catatan per tes.
   * Dihitung dari baris yang lolos filter (sebelum pill), supaya angka pill tidak berubah saat pill dipilih.
   */
  protected readonly ringkasan = computed(() => {
    const daftar = this.pesertaTersaring();
    const perhatian = ringkasPerhatian(daftar, this.ketentuan());
    const grup = (...tes: JenisTes[]) => perhatian.grup.filter((g) => tes.includes(g.tes));
    return {
      peserta: daftar.length,
      perhatian,
      /** Tiga kolom kartu Perlu perhatian; kolom tanpa catatan tidak ikut. */
      kolomPerhatian: [grup('KORAN'), grup('TIU5', 'TIU6'), grup('PAPI', 'SJT')].filter((k) => k.length > 0),
    };
  });

  /** Dua kartu kiri: angka besar dan rinciannya dari daftar yang sama, jadi jumlah rincian selalu sama dengan totalnya. */
  protected readonly kartuAngka = computed(() => {
    const daftar = this.pesertaTersaring();
    const level = rincianLevel(daftar);
    const tes = rincianTes(daftar);
    return [
      { judul: 'Peserta', ket: `${level.length} level jabatan`, ikon: 'users' as const, ubin: '', angka: daftar.length, baris: level },
      { judul: 'Hasil tes', ket: `${tes.length} jenis tes`, ikon: 'file' as const, ubin: 'ubin-hasil-tes', angka: daftar.reduce((n, p) => n + p.tes.length, 0), baris: tes },
    ];
  });

  /** Angka kartu dengan pemisah ribuan Indonesia, contoh "1.002". */
  protected readonly angka = (n: number): string => n.toLocaleString('id-ID');

  /** Panjang bar catatan (persen). Catatan SJT dihitung per kompetensi, bisa melebihi jumlah peserta: paling panjang 100. */
  protected lebarBar(jumlah: number, peserta: number): number {
    return peserta > 0 ? Math.min(100, (jumlah / peserta) * 100) : 0;
  }

  protected tanggalTampil(p: PesertaHasil): string {
    return p.tanggal.map(formatTanggalPendek).join(', ');
  }

  // ----- Tabel final (B-11) -----
  protected readonly labelLevel = labelLevel;

  /** Baris tes peserta untuk satu jenis tes, atau null bila tidak diujikan. */
  protected tesUntuk(p: PesertaHasil, jenis: JenisTes): BarisHasil | null {
    return p.tes.find((t) => t.jenis_tes === jenis) ?? null;
  }

  protected aspek(t: BarisHasil): AspekTampil[] {
    return aspekKraepelin(t);
  }

  protected readonly rinciKoran = rinciKoran;
  protected readonly kecocokan = labelKecocokan;
  protected readonly teksPapi = teksKeadaanPapi;
  /** Nama dimensi Papikostik dari server (prototipe v54); kosong = kode saja. */
  protected readonly namaDimensi = signal<PetaNamaDimensi>(new Map());

  /** "Leadership role (L)", atau "L" bila nama tidak ada. */
  protected namaDim(kode: string): string {
    return namaDenganKode(kode, this.namaDimensi());
  }

  /** "1 dari 9" (skor dari skor maksimal ketentuan server). */
  protected skorPapi(skor: number): string {
    return skorDariMaks(skor, this.ketentuan());
  }

  /** Keadaan Papikostik (valid, tidak valid, belum dihitung, tidak selesai) untuk sel tabel dan panel baris. */
  protected keadaanPapi(t: BarisHasil): KeadaanPapi {
    return keadaanPapi(t, this.ketentuan());
  }

  protected catatanUntukPerhatian(p: PesertaHasil): CatatanPerhatian[] {
    return catatanPerhatian(p, this.ketentuan());
  }

  // ----- SJT (B-10) -----
  protected readonly keadaanSjt = keadaanSjt;
  protected readonly teksSjt = teksKeadaanSjt;
  protected readonly persenSjt = persenSjt;

  /** "Conflict Management", atau kode bila ketentuan server tidak ada. */
  protected namaKomp(kode: string): string {
    return namaKompetensiSjt(kode, this.ketentuan());
  }

  /** Label tab Detail jawaban: "SJT Supervisor" (prototipe v54 HcJawabanSupervisor); tes lain memakai nama tesnya. */
  protected labelTab(t: BarisHasil, p: PesertaHasil): string {
    return t.jenis_tes === 'SJT' ? `${this.label.SJT} ${labelLevel(t.level ?? p.level)}` : this.label[t.jenis_tes];
  }

  /** Teks tooltip dan pembaca layar satu chip aspek. */
  protected uraiAspek(a: AspekTampil): string {
    return a.skor === null ? `${a.nama}: ${a.ket ?? 'belum ada nilai'}` : `${a.nama}: ${a.skor} (${a.kategori ?? '-'})`;
  }

  protected nada(skor: number | null): NadaSkor {
    return nadaSkor(skor);
  }

  /** Baris yang sedang dibuka (chevron). Beberapa baris boleh terbuka bersamaan. */
  private readonly terbuka = signal<ReadonlySet<string>>(new Set());

  protected sedangTerbuka(p: PesertaHasil): boolean {
    return this.terbuka().has(p.kunci);
  }

  protected bukaTutupBaris(p: PesertaHasil): void {
    this.terbuka.update((s) => {
      const baru = new Set(s);
      if (baru.has(p.kunci)) baru.delete(p.kunci);
      else baru.add(p.kunci);
      return baru;
    });
  }

  /** Id panel detail untuk aria-controls (kunci peserta bisa berisi karakter apa pun). */
  protected idDetail(i: number): string {
    return `detail-hasil-${i}`;
  }

  // ----- Review dan cetak -----
  private readonly reviewKunci = signal<string | null>(null);
  protected readonly review = computed(() => this.peserta().find((p) => p.kunci === this.reviewKunci()) ?? null);
  /**
   * Draf catatan HC per peserta yang sedang diketik. Yang tersimpan ada di data hasil (db/13, revisi HC 19 November 2026);
   * draf hilang setelah disimpan atau halaman dimuat ulang.
   */
  private readonly catatan = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly menyimpanCatatan = signal(false);
  protected readonly galatCatatan = signal('');
  /** Laporan yang dirender di area cetak. */
  protected readonly cetakan = signal<PesertaHasil[]>([]);

  /**
   * Tampilan yang sedang terbuka (B-12, B-13): Detail jawaban dan Pratinjau cetak di atas Review, Review di atas tabel.
   * Menutup Detail atau Pratinjau yang dibuka dari Review kembali ke Review; keadaan tabel (filter, pill, baris terbuka)
   * tetap karena hanya disembunyikan.
   */
  protected readonly layar = computed<'tabel' | 'review' | 'jawaban' | 'cetak'>(() =>
    this.detail() ? 'jawaban' : this.pratinjau() ? 'cetak' : this.review() ? 'review' : 'tabel',
  );

  // ----- Pratinjau cetak PDF (B-13) -----
  private readonly pratinjauKunci = signal<string | null>(null);
  protected readonly pratinjau = computed(() => this.peserta().find((p) => p.kunci === this.pratinjauKunci()) ?? null);

  /** Ikon Cetak di baris tabel dan tombol Cetak PDF di Review membuka pratinjau (prototipe v54). */
  protected async bukaPratinjau(p: PesertaHasil): Promise<void> {
    await this.denganNorma([p], () => {
      this.pratinjauKunci.set(p.kunci);
      this.keAtas();
    });
  }

  // ----- Norma Papikostik (B-08 commit 3) dan SJT (B-10 commit 3) untuk Cetak PDF dan Ekspor Excel -----

  /** Norma bank aktif; dimuat sekali saat pertama dibutuhkan. Hanya dirender di PDF/Excel, tidak di layar. */
  protected readonly normaPapi = signal<NormaPapi | null>(null);
  protected readonly normaSjt = signal<NormaSjt | null>(null);
  /** Galat memuat norma: laporan berisi Papikostik/SJT ditolak, bukan dicetak tanpa interpretasi diam-diam. */
  protected readonly galatLaporan = signal('');
  private normaPapiDimuat: Promise<NormaPapi> | null = null;
  private normaSjtDimuat: Promise<NormaSjt> | null = null;

  /**
   * Menjalankan `lanjut` bila laporan boleh dibuat: norma yang dibutuhkan daftar ini (Papikostik valid, SJT valid) sudah
   * ada. Tanpa keduanya tidak ada permintaan ke server (alur Operator tetap sama dan langsung). Bila satu norma gagal,
   * laporan tidak dibuat dan pesannya menyebut tes mana.
   */
  private async denganNorma(daftar: PesertaHasil[], lanjut: () => void): Promise<void> {
    try {
      if (perluNormaPapi(daftar) && !this.normaPapi()) {
        try {
          // Klik ganda saat memuat memakai permintaan yang sama.
          this.normaPapiDimuat ??= this.api.normaPapi();
          this.normaPapi.set(await this.normaPapiDimuat);
        } catch (galat) {
          this.normaPapiDimuat = null;
          throw new GalatNorma('Papikostik', galat);
        }
      }
      if (perluNormaSjt(daftar) && !this.normaSjt()) {
        try {
          this.normaSjtDimuat ??= this.api.normaSjt();
          this.normaSjt.set(await this.normaSjtDimuat);
        } catch (galat) {
          this.normaSjtDimuat = null;
          throw new GalatNorma('SJT', galat);
        }
      }
    } catch (galat) {
      // Hanya galat pemuatan norma yang ditangkap di sini; galat lain dilempar lagi, tidak ditelan.
      if (!(galat instanceof GalatNorma)) throw galat;
      this.galatLaporan.set(
        kodeGalat(galat.asal) === 'NORMA_TIDAK_TERSEDIA'
          ? `Norma ${galat.tes} belum tersedia di server, jadi laporan yang memuat ${galat.tes} belum dapat dicetak atau diekspor. Hubungi pengelola sistem.`
          : `Norma ${galat.tes} gagal dimuat, laporan belum dicetak atau diekspor. ${pesanGalat(galat.asal)}`,
      );
      return;
    }
    this.galatLaporan.set('');
    lanjut();
  }

  /** Kembali ke laporan: ke Review bila dibuka dari Review, selain itu ke tabel. */
  protected tutupPratinjau(): void {
    this.pratinjauKunci.set(null);
    this.keAtas();
  }

  /** Gulir ke awal halaman setelah berganti tampilan (scrollIntoView tidak ada di lingkungan tes). */
  private keAtas(): void {
    afterNextRender({ write: () => this.atas()?.nativeElement.scrollIntoView?.({ block: 'start' }) }, { injector: this.injector });
  }

  // ----- Detail jawaban -----
  private readonly detailKunci = signal<string | null>(null);
  protected readonly detail = computed(() => this.peserta().find((p) => p.kunci === this.detailKunci()) ?? null);
  protected readonly detailTes = signal<BarisHasil | null>(null);
  protected readonly jawaban = signal<JawabanNomor[]>([]);
  protected readonly ringkasJawaban = computed(() => {
    const j = this.jawaban();
    return {
      benar: j.filter((x) => x.benar === true).length,
      salah: j.filter((x) => x.benar === false).length,
      kosong: j.filter((x) => x.benar === null).length,
    };
  });
  /** Papikostik: nomor berjawaban dari jumlah nomor yang dikirim server. */
  protected readonly ringkasPapi = computed(() => {
    const j = this.jawaban();
    return { dijawab: j.filter((x) => x.dimensi).length, total: j.length };
  });
  /** SJT: nomor berjawaban dari jumlah nomor yang dikirim server. */
  protected readonly ringkasSjt = computed(() => {
    const j = this.jawaban();
    return { dijawab: j.filter((x) => x.jawaban !== null).length, total: j.length };
  });
  /** Koran: hanya kotak yang dikerjakan (988 kotak terlalu panjang ditampilkan semua). */
  protected readonly jawabanTampil = computed(() =>
    this.detailTes()?.jenis_tes === 'KORAN' ? this.jawaban().filter((x) => x.jawaban !== null) : this.jawaban(),
  );

  async ngOnInit(): Promise<void> {
    try {
      this.daftarSesi.set((await this.api.daftarSesi()).sesi);
    } catch (galat) {
      this.galatSesi.set(`Daftar sesi gagal dimuat, jadi filter Sesi belum bisa dipakai. ${pesanGalat(galat)}`);
    }
    await this.muat();
  }

  protected nilai(e: Event): string {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected async ubahSesi(nilai: string): Promise<void> {
    this.sesi.set(nilai);
    // Data sesi sebelumnya tidak boleh tampil, dicetak, atau diekspor di bawah nama sesi yang baru dipilih.
    this.hasil.set([]);
    this.terpotong.set(false);
    await this.muat();
  }

  private async muat(): Promise<void> {
    const urut = ++this.urutMuat;
    this.memuat.set(true);
    this.gagalMuat.set(false);
    try {
      const r = await this.api.hasil(this.sesi());
      // Pilihan sesi sudah diganti selama menunggu: jawaban ini milik pilihan lama.
      if (urut !== this.urutMuat) return;
      this.hasil.set(r.hasil);
      this.intervalDetik.set(r.interval_detik);
      this.ketentuan.set(r.ketentuan ?? null);
      this.namaDimensi.set(petaNamaDimensi(r.dimensi_papi));
      this.terpotong.set(r.terpotong);
      this.galat.set('');
    } catch (galat) {
      if (urut !== this.urutMuat) return;
      this.gagalMuat.set(true);
      this.galat.set(pesanGalat(galat));
    } finally {
      if (urut === this.urutMuat) this.memuat.set(false);
    }
  }

  protected bukaReview(p: PesertaHasil): void {
    if (!this.bolehTinggalkanReview()) return;
    this.galatCatatan.set('');
    this.reviewKunci.set(p.kunci);
    this.keAtas();
  }

  protected tutupReview(): void {
    if (!this.bolehTinggalkanReview()) return;
    this.reviewKunci.set(null);
    this.keAtas();
  }

  /** Peringatan bila catatan peserta yang sedang di-Review belum disimpan. Draf yang ditinggalkan dibuang. */
  private bolehTinggalkanReview(): boolean {
    const p = this.review();
    if (!p || !this.belumDisimpan(p)) return true;
    if (!confirm('Catatan HC belum disimpan. Tutup tanpa menyimpan?')) return false;
    this.buangDraf(p);
    return true;
  }

  /** Draf bila ada, selain itu catatan yang tersimpan. Dipakai di Review dan saat mencetak. */
  protected catatanUntuk(p: PesertaHasil): string {
    return this.catatan().get(p.kunci) ?? p.catatan.catatan_hc ?? '';
  }

  protected belumDisimpan(p: PesertaHasil): boolean {
    const draf = this.catatan().get(p.kunci);
    return draf !== undefined && draf.trim() !== (p.catatan.catatan_hc ?? '');
  }

  protected ubahCatatan(p: PesertaHasil, teks: string): void {
    this.catatan.update((c) => new Map(c).set(p.kunci, teks));
  }

  private buangDraf(p: PesertaHasil): void {
    this.catatan.update((c) => {
      const baru = new Map(c);
      baru.delete(p.kunci);
      return baru;
    });
  }

  /** Simpan ke semua tes peserta di laporan ini, lalu perbarui data hasil di halaman tanpa memuat ulang. */
  protected async simpanCatatan(p: PesertaHasil): Promise<void> {
    this.menyimpanCatatan.set(true);
    this.galatCatatan.set('');
    try {
      const id = p.tes.map((t) => t.ujian_id);
      const tersimpan = await this.api.simpanCatatan(id, this.catatanUntuk(p));
      this.hasil.update((daftar) => daftar.map((b) => (id.includes(b.ujian_id) ? { ...b, ...tersimpan } : b)));
      this.buangDraf(p);
    } catch (galat) {
      this.galatCatatan.set(pesanGalat(galat));
    } finally {
      this.menyimpanCatatan.set(false);
    }
  }

  /** Dialog cetak browser setelah laporan dirender; pilih "Simpan sebagai PDF" untuk berkas PDF. Satu peserta per halaman. */
  protected async cetak(daftar: PesertaHasil[]): Promise<void> {
    await this.denganNorma(daftar, () => {
      this.cetakan.set(daftar);
      afterNextRender({ read: () => window.print() }, { injector: this.injector });
    });
  }

  protected async bukaDetail(p: PesertaHasil): Promise<void> {
    this.detailKunci.set(p.kunci);
    this.keAtas();
    // Tab pertama = tes pertama urut baku (Kraepelin dulu).
    await this.pilihTesDetail(p.tes[0]);
  }

  protected tutupDetail(): void {
    this.detailKunci.set(null);
    this.detailTes.set(null);
    this.jawaban.set([]);
    this.galat.set('');
    this.keAtas();
  }

  protected async pilihTesDetail(t: BarisHasil): Promise<void> {
    this.detailTes.set(t);
    this.jawaban.set([]);
    this.statusJawaban.set('siap');
    this.galat.set('');
    // Papikostik TIDAK_SELESAI tidak punya detail di server (hanya ujian selesai); layar menjelaskannya tanpa memanggil API.
    if (t.status === 'TIDAK_SELESAI') return;
    this.statusJawaban.set('memuat');
    try {
      const { jawaban } = await this.api.jawabanUjian(t.ujian_id);
      // Tab lain sudah dibuka atau detail ditutup selama menunggu: jawaban ini milik tes lain.
      if (this.detailTes() !== t) return;
      this.jawaban.set(jawaban);
      this.statusJawaban.set('siap');
    } catch (galat) {
      if (this.detailTes() !== t) return;
      this.statusJawaban.set('gagal');
      this.galat.set(pesanGalat(galat));
    }
  }

  /** Excel .xlsx sesuai filter aktif: rekap per peserta, detail per jenis tes, dan keterangan ekspor. */
  protected eksporExcel(): Promise<void> {
    const sesi = this.daftarSesi().find((s) => String(s.id) === this.sesi());
    return this.unduhExcel(this.peserta(), { sesi: sesi ? `${sesi.nama_sesi} (${sesi.tanggal})` : '', cari: this.cari() });
  }

  /** Tombol Ekspor Excel di Review: satu peserta yang sedang dibuka; lembar Keterangan mencatat nama dan sesinya. */
  protected eksporPeserta(p: PesertaHasil): Promise<void> {
    return this.unduhExcel([p], { sesi: p.nama_sesi, cari: p.nama });
  }

  private async unduhExcel(peserta: PesertaHasil[], saring: { sesi: string; cari: string }): Promise<void> {
    await this.denganNorma(peserta, () => {
      const sekarang = new Date();
      const dua = (n: number): string => String(n).padStart(2, '0');
      const tgl = `${sekarang.getFullYear()}-${dua(sekarang.getMonth() + 1)}-${dua(sekarang.getDate())}`;
      const waktu = `${tgl} ${dua(sekarang.getHours())}:${dua(sekarang.getMinutes())}:${dua(sekarang.getSeconds())}`;
      const lembar = lembarLaporan(
        peserta,
        {
          waktu,
          jenis: this.jenis(),
          tanggal: this.tanggal(),
          ...saring,
        },
        { norma: this.normaPapi(), normaSjt: this.normaSjt(), ketentuan: this.ketentuan() },
      );
      unduhXlsx(`laporan-psikotes-${tgl}.xlsx`, buatXlsx(lembar));
    });
  }
}
