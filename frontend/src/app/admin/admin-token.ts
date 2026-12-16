import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Catatan } from '../bersama/catatan';
import { pesanGalat } from '../core/api.service';
import { Ikon } from '../core/ikon';
import { LABEL_TES, type JenisTes } from '../core/model';
import {
  KUOTA_MAKS,
  formatTanggalPendek,
  jadwalSingkat,
  jamTitik,
  persenKuota,
  samarkanToken,
  uraiEmail,
  uraiKuota,
  uraiPeserta,
} from './admin-alat';
import { ApiAdmin } from './admin-api.service';
import {
  LABEL_KODE_TES,
  LABEL_STATUS,
  LABEL_STATUS_KELOMPOK,
  type DetailSesi,
  type EmailTersimpan,
  type KelompokAdmin,
  type KodeTes,
  type LevelAdmin,
  type ModeSesi,
  type PilihanLevel,
  type PesertaKelompok,
  type SesiRingkas,
  type Template,
  type Undangan,
} from './admin-model';

interface IsianJadwal {
  aktif: boolean;
  tanggal: string;
  buka: string;
  tutup: string;
}

interface BarisUndangan {
  email: string;
  nama: string | null;
  /** Hanya tes yang tokennya masih aktif (belum dipakai), sama dengan isi email undangan. */
  tes: JenisTes[];
  dikirimPada: string | null;
  /** Token mentah tersedia di memori (baru dibuat), jadi bisa dikirim tanpa membuat token baru. */
  siapKirim: boolean;
  /** Masih ada token yang belum dipakai (boleh dibuatkan token baru). */
  adaBelumDipakai: boolean;
}

const hariIni = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Bila pilihan level dari server gagal dimuat: hanya Operator dengan tiga tes yang sudah ada (perilaku sebelum B-05).
 * Server tetap memeriksa level dan paket saat sesi dibuat.
 */
const PILIHAN_CADANGAN: PilihanLevel = {
  urutan: ['KORAN', 'TIU5', 'TIU6'],
  tersedia: ['KORAN', 'TIU5', 'TIU6'],
  level: [{ kode: 'OPERATOR', label: 'Operator', aktif: true, tes: ['KORAN', 'TIU5', 'TIU6'] }],
};

/** Jam bawaan mengikuti urutan baku dan bisa diubah HC per sesi (keputusan pemilik proyek 4 Desember 2026). */
const JAM_BAWAAN: Record<KodeTes, [string, string]> = {
  KORAN: ['08:00', '09:00'],
  TIU5: ['09:30', '10:30'],
  TIU6: ['11:00', '12:00'],
  PAPI: ['09:30', '10:30'],
  SJT: ['11:00', '12:00'],
};

/** Nama tes di tabel Token (prototipe v54): Koran cukup "Tes Koran". */
const LABEL_TABEL: Record<JenisTes, string> = { ...LABEL_TES, KORAN: 'Tes Koran' };

const galatDari = (galat: unknown): string[] => {
  const rincian = (galat as { error?: { galat?: unknown } })?.error?.galat;
  return Array.isArray(rincian) ? rincian.map(String) : [pesanGalat(galat)];
};

/**
 * Token dan jadwal. Dua mode sesi:
 * - Individu: token per peserta per tes, undangan per peserta lewat Outlook (mailto).
 * - Serentak: satu token per tes dengan kuota, email token ke satu penerima (PIC); peserta mengisi nama, email, dan Departemen.
 * Token di tabel tersamar dan ditampilkan per baris lewat ikon mata (keputusan pemilik proyek 15 Desember 2026); tetap bisa
 * dilihat kapan saja untuk audit trail. Email dan pratinjaunya selalu disusun server dari token tersimpan, jadi kirim ulang
 * memakai token yang SAMA. Token baru hanya dibuat bila HC memintanya (token bocor, hilang, atau token lama yang tidak tersimpan).
 */
@Component({
  selector: 'app-admin-token',
  imports: [Catatan, Ikon],
  templateUrl: './admin-token.html',
})
export class AdminToken implements OnInit {
  private readonly api = inject(ApiAdmin);

  protected readonly label = LABEL_TABEL;
  protected readonly labelKode = LABEL_KODE_TES;
  protected readonly labelStatus = LABEL_STATUS;
  protected readonly labelKelompok = LABEL_STATUS_KELOMPOK;
  protected readonly kuotaMaks = KUOTA_MAKS;
  protected readonly persen = persenKuota;
  protected readonly tesLabel = (t: JenisTes): string => LABEL_TABEL[t];
  protected readonly jadwalSingkat = jadwalSingkat;
  protected readonly samar = samarkanToken;
  protected readonly tanggalPendek = formatTanggalPendek;
  /** "2026-11-10 08:02:00" menjadi "08.02". */
  protected readonly jamDari = (w: string): string => jamTitik(w.slice(11, 16));

  // ----- form buat sesi -----
  protected readonly modeBaru = signal<ModeSesi>('INDIVIDU');
  protected readonly namaSesi = signal('');
  /** Level jabatan dan paket tes dari server (B-05). */
  protected readonly pilihan = signal<PilihanLevel>(PILIHAN_CADANGAN);
  protected readonly level = signal('OPERATOR');
  /** Lima baris tes urut baku: Kraepelin, TIU 5, TIU 6, Papikostik, SJT. */
  protected readonly daftarTes = computed(() => this.pilihan().urutan);
  private readonly levelTerpilih = computed<LevelAdmin | undefined>(() => this.pilihan().level.find((l) => l.kode === this.level()));
  /** Memilih level mencentang tes paketnya yang sudah tersedia (prototipe v54); HC tetap bisa menghapus centang. */
  protected readonly jadwal = signal<Record<KodeTes, IsianJadwal>>(
    Object.fromEntries(
      (Object.keys(JAM_BAWAAN) as KodeTes[]).map((t) => [
        t,
        { aktif: PILIHAN_CADANGAN.level[0].tes.includes(t), tanggal: hariIni(), buka: JAM_BAWAAN[t][0], tutup: JAM_BAWAAN[t][1] },
      ]),
    ) as Record<KodeTes, IsianJadwal>,
  );
  protected readonly pesertaTeks = signal('');
  protected readonly kuotaTeks = signal('');
  protected readonly emailPenerima = signal('');
  /** Template bawaan per mode; diubah admin bila "Ubah template" dibuka. */
  private readonly templateMode = signal<Record<ModeSesi, Template>>({
    INDIVIDU: { subjek: '', isi: '' },
    KELOMPOK: { subjek: '', isi: '' },
  });
  protected readonly template = computed(() => this.templateMode()[this.modeBaru()]);
  protected readonly ubahTemplateBaru = signal(false);
  protected readonly membuat = signal(false);
  protected readonly galatBuat = signal<string[]>([]);
  protected readonly pesan = signal('');

  // ----- sesi terpilih -----
  protected readonly daftarSesi = signal<SesiRingkas[]>([]);
  protected readonly sesiId = signal<number | null>(null);
  protected readonly detail = signal<DetailSesi | null>(null);
  protected readonly galat = signal('');
  /** Peserta yang undangannya dipratinjau; null = peserta pertama yang bisa dikirimi. */
  private readonly pratinjauEmail = signal<string | null>(null);
  /** Email dari server untuk sesi terpilih (undangan satu peserta atau email kelompok). */
  protected readonly email = signal<EmailTersimpan | null>(null);
  /** Pratinjau gagal disusun: ditampilkan di kartunya, bukan diganti templat seolah-olah baik-baik saja. */
  protected readonly galatPratinjau = signal('');
  /** Sedang meminta email ke server; tombol kirim dinonaktifkan supaya klik ganda tidak membuka dua email. */
  protected readonly mengirim = signal(false);

  /** Baris yang tokennya sedang ditampilkan: "u<ujian_id>" atau "k<kelompok_id>". Kosong lagi saat sesi diganti. */
  protected readonly tokenTampil = signal<ReadonlySet<string>>(new Set());

  // ----- sesi serentak terpilih -----
  protected readonly kelompokDipilih = signal<KelompokAdmin | null>(null);
  protected readonly pesertaKelompok = signal<PesertaKelompok[]>([]);
  protected readonly statusPeserta = signal<'memuat' | 'siap' | 'gagal'>('siap');
  /** Nomor permintaan terakhir; jawaban permintaan yang lebih lama diabaikan. */
  private urutDetail = 0;
  private urutPeserta = 0;
  protected readonly ubahNamaId = signal<number | null>(null);
  protected readonly namaBaru = signal('');

  protected readonly barisUndangan = computed<BarisUndangan[]>(() => {
    const d = this.detail();
    if (!d) return [];
    const per = new Map<string, BarisUndangan>();
    for (const u of d.ujian) {
      if (!u.email) continue;
      const b = per.get(u.email) ?? {
        email: u.email,
        nama: u.nama,
        tes: [],
        dikirimPada: null,
        siapKirim: false,
        adaBelumDipakai: false,
      };
      if (u.undangan_dikirim_pada && (!b.dikirimPada || u.undangan_dikirim_pada > b.dikirimPada)) b.dikirimPada = u.undangan_dikirim_pada;
      if (u.status === 'BELUM_DIPAKAI') {
        // Siap kirim hanya bila semua token aktifnya tersimpan; satu saja tidak, emailnya tidak lengkap.
        b.siapKirim = u.token !== null && (b.siapKirim || !b.adaBelumDipakai);
        b.adaBelumDipakai = true;
        b.tes.push(u.jenis_tes);
      }
      per.set(u.email, b);
    }
    return [...per.values()];
  });

  /** Undangan berikutnya yang siap dikirim dan belum dibuka. */
  protected readonly belumTerkirim = computed(() => this.barisUndangan().filter((b) => b.siapKirim && !b.dikirimPada));

  /** Sesi serentak: ada token yang masih berlaku untuk dikirim. */
  protected readonly kelompokBisaDikirim = computed(() => (this.detail()?.kelompok ?? []).some((k) => k.status !== 'DICABUT' && k.status !== 'SELESAI'));

  /** Isi pratinjau. Token disamarkan seperti di tabel sampai ikon mata ditekan; email yang dikirim tetap berisi token asli. */
  protected readonly pratinjau = computed<{ kepada: string; subjek: string; isi: string; templat: boolean } | null>(() => {
    const d = this.detail();
    if (!d) return null;
    const e = this.email();
    if (!e) {
      const kepada = d.mode === 'KELOMPOK' ? (d.email_penerima ?? '[email penerima]') : '[email peserta]';
      return { kepada, subjek: d.template_subjek, isi: d.template_isi, templat: true };
    }
    const tampil = this.tokenTampil().has('pratinjau');
    const isi = tampil ? e.isi : e.token.reduce((teks, t) => teks.replaceAll(t.token, samarkanToken(t.token)), e.isi);
    return { kepada: e.email, subjek: e.subjek, isi, templat: false };
  });

  /** Waktu email token kelompok terakhir dibuka (sama untuk semua token di sesi). */
  protected readonly emailKelompokDikirim = computed(() => {
    const waktu = (this.detail()?.kelompok ?? []).map((k) => k.email_dikirim_pada).filter((w): w is string => !!w);
    return waktu.sort().at(-1) ?? null;
  });

  async ngOnInit(): Promise<void> {
    try {
      const [individu, kelompok, pilihan] = await Promise.all([
        this.api.templateBawaan('INDIVIDU'),
        this.api.templateBawaan('KELOMPOK'),
        this.api.pilihanLevel(),
        this.muatDaftar(),
      ]);
      this.templateMode.set({ INDIVIDU: individu, KELOMPOK: kelompok });
      this.pilihan.set(pilihan);
      this.pilihLevel(this.level());
      const pertama = this.daftarSesi()[0];
      if (pertama) await this.pilihSesi(pertama.id);
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }

  // ----- form -----

  protected gantiMode(mode: ModeSesi): void {
    this.modeBaru.set(mode);
    this.galatBuat.set([]);
  }

  protected ubahTemplate(kolom: keyof Template, nilai: string): void {
    const mode = this.modeBaru();
    this.templateMode.update((t) => ({ ...t, [mode]: { ...t[mode], [kolom]: nilai } }));
  }

  protected ubahJadwal(tes: KodeTes, kolom: keyof IsianJadwal, nilai: string | boolean): void {
    this.jadwal.update((j) => ({ ...j, [tes]: { ...j[tes], [kolom]: nilai } }));
  }

  /** Mengganti level: centang ulang tes paket yang tersedia; jam dan tanggal yang sudah diisi HC tidak berubah. */
  protected pilihLevel(kode: string): void {
    const l = this.pilihan().level.find((x) => x.kode === kode && x.aktif);
    if (!l) return;
    this.level.set(kode);
    this.jadwal.update((j) => {
      const baru = { ...j };
      for (const t of Object.keys(baru) as KodeTes[]) baru[t] = { ...baru[t], aktif: this.bisaDipilih(t, l) };
      return baru;
    });
  }

  /** Tes bisa dicentang bila termasuk paket level terpilih dan sudah tersedia di aplikasi. */
  protected bisaDipilih(tes: KodeTes, l: LevelAdmin | undefined = this.levelTerpilih()): boolean {
    return !!l && l.tes.includes(tes) && this.pilihan().tersedia.includes(tes);
  }

  /** Label level untuk daftar sesi; sesi tanpa level dibaca Operator. */
  protected labelLevel(kode: string | null | undefined): string {
    const k = kode || 'OPERATOR';
    return this.pilihan().level.find((l) => l.kode === k)?.label ?? k;
  }

  /** Keterangan baris tes yang tidak bisa dicentang. */
  protected alasanTes(tes: KodeTes): string {
    const l = this.levelTerpilih();
    if (l && !l.tes.includes(tes)) return `bukan paket ${l.label}`;
    return this.pilihan().tersedia.includes(tes) ? '' : 'belum tersedia';
  }

  protected nilai(e: Event): string {
    return (e.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected centang(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  /** Bagian Templat email (details) terbuka atau tertutup. */
  protected terbuka(e: Event): boolean {
    return (e.target as HTMLDetailsElement).open;
  }

  protected async buatSesi(e: Event): Promise<void> {
    e.preventDefault();
    this.pesan.set('');
    const galat: string[] = [];
    if (!this.namaSesi().trim()) galat.push('Nama sesi wajib diisi.');
    const jadwal = this.daftarTes()
      .filter((t) => this.jadwal()[t].aktif && this.bisaDipilih(t))
      .map((t) => {
        const j = this.jadwal()[t];
        if (!j.tanggal || !j.buka || !j.tutup) galat.push(`${LABEL_KODE_TES[t]}: tanggal dan jam wajib diisi.`);
        else if (j.tutup <= j.buka) galat.push(`${LABEL_KODE_TES[t]}: waktu tutup harus setelah waktu buka.`);
        return { tes: t, tanggal: j.tanggal, waktu_buka: j.buka, waktu_tutup: j.tutup };
      });
    const level = this.level();
    if (jadwal.length === 0) galat.push('Pilih minimal satu tes.');
    const template = this.ubahTemplateBaru() ? this.template() : null;

    if (this.modeBaru() === 'KELOMPOK') {
      const kuota = uraiKuota(this.kuotaTeks());
      const email = uraiEmail(this.emailPenerima());
      if (kuota === null) galat.push(`Jumlah peserta (kuota) harus bilangan bulat 1 sampai ${KUOTA_MAKS}.`);
      if (email === null) galat.push('Email penerima token tidak valid.');
      this.galatBuat.set(galat);
      if (galat.length > 0) return;
      await this.kirimBuat(async () => {
        const hasil = await this.api.buatSesiKelompok({
          nama_sesi: this.namaSesi().trim(),
          level,
          kuota: kuota!,
          email_penerima: email!,
          jadwal,
          template,
        });
        this.kuotaTeks.set('');
        this.pesan.set(
          `Sesi serentak dibuat: ${hasil.token.length} token, kuota ${kuota} per tes. Kirim email token ke penerima lewat kartu pratinjau.`,
        );
        return hasil.sesi_id;
      });
      return;
    }

    const p = uraiPeserta(this.pesertaTeks());
    galat.push(...p.galat);
    if (p.peserta.length === 0 && p.galat.length === 0) galat.push('Isi minimal satu email peserta.');
    this.galatBuat.set(galat);
    if (galat.length > 0) return;
    await this.kirimBuat(async () => {
      const hasil = await this.api.buatSesi({ nama_sesi: this.namaSesi().trim(), level, jadwal, peserta: p.peserta, template });
      this.pesertaTeks.set('');
      this.pesan.set(
        `Sesi dibuat dengan ${hasil.undangan.length} peserta. Kirim undangan lewat tabel Undangan peserta.`,
      );
      return hasil.sesi_id;
    });
  }

  private async kirimBuat(buat: () => Promise<number>): Promise<void> {
    this.membuat.set(true);
    try {
      let sesiId: number;
      try {
        sesiId = await buat();
      } catch (galat) {
        this.galatBuat.set(galatDari(galat));
        return;
      }
      this.namaSesi.set('');
      try {
        await this.muatDaftar();
      } catch (galat) {
        // Sesi sudah tersimpan: jangan tampil sebagai gagal membuat, supaya HC tidak membuatnya dua kali.
        this.galat.set(`Sesi sudah dibuat, tetapi daftar sesi gagal dimuat. Jangan buat ulang; muat ulang halaman ini. ${pesanGalat(galat)}`);
        return;
      }
      await this.pilihSesi(sesiId);
    } finally {
      this.membuat.set(false);
    }
  }

  // ----- sesi terpilih -----

  private async muatDaftar(): Promise<void> {
    this.daftarSesi.set((await this.api.daftarSesi()).sesi);
  }

  protected async pilihSesi(id: number): Promise<void> {
    this.sesiId.set(id);
    // Tombol di tabel memakai sesi terpilih, jadi isi sesi sebelumnya tidak boleh tersisa di layar.
    if (this.detail()?.id !== id) this.detail.set(null);
    this.galat.set('');
    this.pratinjauEmail.set(null);
    this.email.set(null);
    this.galatPratinjau.set('');
    this.tokenTampil.set(new Set());
    this.kelompokDipilih.set(null);
    this.pesertaKelompok.set([]);
    await this.muatDetail();
  }

  private async muatDetail(): Promise<void> {
    const id = this.sesiId();
    if (id === null) return;
    const urut = ++this.urutDetail;
    try {
      const d = await this.api.detailSesi(id);
      // Sesi sudah diganti atau dimuat lagi selama menunggu: jawaban ini sudah usang.
      if (urut !== this.urutDetail) return;
      this.detail.set(d);
      // Segarkan baris kelompok yang sedang dibuka (kuota, terpakai, status).
      const k = this.kelompokDipilih();
      if (k) this.kelompokDipilih.set(d.kelompok.find((x) => x.kelompok_id === k.kelompok_id) ?? null);
      this.galat.set('');
    } catch (galat) {
      if (urut !== this.urutDetail) return;
      this.galat.set(pesanGalat(galat));
      return;
    }
    await this.muatPratinjau();
  }

  protected alihToken(kunci: string): void {
    this.tokenTampil.update((s) => {
      const baru = new Set(s);
      if (!baru.delete(kunci)) baru.add(kunci);
      return baru;
    });
  }

  /** Menyusun pratinjau dari token tersimpan. Tanpa token yang bisa dikirim, pratinjau menampilkan templat saja. */
  private async muatPratinjau(): Promise<void> {
    const id = this.sesiId();
    const d = this.detail();
    if (id === null || d?.id !== id) return;
    const pilih = this.barisUndangan().find((b) => b.siapKirim && b.email === this.pratinjauEmail()) ?? this.barisUndangan().find((b) => b.siapKirim);
    const kelompok = d.mode === 'KELOMPOK';
    if (kelompok ? !this.kelompokBisaDikirim() : !pilih) {
      this.email.set(null);
      this.galatPratinjau.set('');
      return;
    }
    let email: EmailTersimpan | null = null;
    let galatnya = '';
    try {
      email = kelompok ? (await this.api.emailKelompokTersimpan(id)).email : (await this.api.undanganTersimpan(id, pilih!.email)).undangan;
    } catch (galat) {
      galatnya = pesanGalat(galat);
    }
    // Sesi sudah diganti selama menunggu: jawaban ini milik sesi lain.
    if (this.sesiId() !== id) return;
    this.email.set(email);
    this.galatPratinjau.set(galatnya);
  }

  /** Membuka email di aplikasi email (Outlook). */
  protected bukaEmail(mailto: string): void {
    window.location.href = mailto;
  }

  /** Satu permintaan kirim pada satu waktu; galatnya tampil di halaman. */
  private async saatMengirim(kerja: () => Promise<void>): Promise<void> {
    if (this.mengirim()) return;
    this.mengirim.set(true);
    this.galat.set('');
    try {
      await kerja();
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    } finally {
      this.mengirim.set(false);
    }
  }

  /**
   * Kirim atau kirim ulang undangan dengan token yang sama: server menyusun email dari token tersimpan, email dibuka di
   * Outlook (mailto), lalu ditandai dibuka.
   */
  protected async kirim(b: BarisUndangan): Promise<void> {
    const id = this.sesiId();
    if (id === null) return;
    await this.saatMengirim(async () => this.bukaUndangan(id, (await this.api.undanganTersimpan(id, b.email)).undangan));
  }

  /** Token baru untuk semua tes peserta yang belum dipakai, lalu kirim. Selalu lewat konfirmasi: token lama langsung mati. */
  protected async kirimTokenBaru(b: BarisUndangan): Promise<void> {
    const id = this.sesiId();
    if (id === null) return;
    const ok = confirm(
      `Buat token baru untuk ${b.email}? Token lama yang belum dipakai langsung tidak berlaku, termasuk yang sudah dikirim lewat email.`,
    );
    if (!ok) return;
    await this.saatMengirim(async () => this.bukaUndangan(id, (await this.api.tokenBaru(id, b.email)).undangan));
  }

  private async bukaUndangan(id: number, u: Undangan): Promise<void> {
    if (this.sesiId() === id) this.pratinjauEmail.set(u.email);
    this.bukaEmail(u.mailto);
    await this.api.tandaiDikirim(id, u.email);
    await this.muatDetail();
  }

  /** Browser memblokir banyak mailto sekaligus, jadi undangan dibuka satu per satu per klik. */
  protected async kirimBerikutnya(): Promise<void> {
    const b = this.belumTerkirim()[0];
    if (b) await this.kirim(b);
  }

  protected async cabut(ujianId: number, siapa: string, tes: JenisTes): Promise<void> {
    if (!confirm(`Batalkan token ${LABEL_TES[tes]} untuk ${siapa}? Token tidak bisa dipakai lagi.`)) return;
    try {
      await this.api.cabut(ujianId);
      await this.muatDetail();
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }

  protected bisaDicabut(status: string): boolean {
    return status === 'BELUM_DIPAKAI' || status === 'BERJALAN';
  }

  // ----- sesi serentak -----

  protected async lihatPeserta(k: KelompokAdmin): Promise<void> {
    this.kelompokDipilih.set(k);
    this.pesertaKelompok.set([]);
    this.statusPeserta.set('memuat');
    this.ubahNamaId.set(null);
    await this.muatPeserta();
  }

  private async muatPeserta(): Promise<void> {
    const k = this.kelompokDipilih();
    if (!k) return;
    const urut = ++this.urutPeserta;
    const usang = (): boolean => urut !== this.urutPeserta || this.kelompokDipilih()?.kelompok_id !== k.kelompok_id;
    try {
      const { peserta } = await this.api.pesertaKelompok(k.kelompok_id);
      if (usang()) return;
      this.pesertaKelompok.set(peserta);
      this.statusPeserta.set('siap');
    } catch (galat) {
      if (usang()) return;
      // Daftar yang sudah tampil tetap dipakai; hanya muatan pertama yang gagal berarti tidak ada data.
      if (this.statusPeserta() === 'memuat') this.statusPeserta.set('gagal');
      this.galat.set(pesanGalat(galat));
    }
  }

  protected async tambahKuota(k: KelompokAdmin): Promise<void> {
    this.galat.set('');
    try {
      const { kuota } = await this.api.tambahKuota(k.kelompok_id);
      this.pesan.set(`Kuota ${LABEL_TES[k.tes]} menjadi ${kuota}.`);
      await this.muatDetail();
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }

  protected async tokenBaruKelompok(k: KelompokAdmin): Promise<void> {
    const id = this.sesiId();
    if (id === null) return;
    const ok = confirm(
      `Buat token baru untuk ${LABEL_TES[k.tes]}? Token lama langsung tidak berlaku. Kuota dan peserta yang sudah masuk tidak berubah.`,
    );
    if (!ok) return;
    this.galat.set('');
    try {
      await this.api.tokenBaruKelompok(k.kelompok_id);
      this.pesan.set(`Token baru ${LABEL_TES[k.tes]} dibuat, token lama tidak berlaku. Kirim email token agar penerima mendapat token ini.`);
      await this.muatDetail();
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }

  protected async cabutKelompok(k: KelompokAdmin): Promise<void> {
    const ok = confirm(
      `Batalkan token ${LABEL_TES[k.tes]}? Peserta baru tidak bisa masuk lagi. Peserta yang sudah masuk tetap dapat menyelesaikan tes.`,
    );
    if (!ok) return;
    this.galat.set('');
    try {
      await this.api.cabutKelompok(k.kelompok_id);
      await this.muatDetail();
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }

  /** Buka email berisi semua token yang masih berlaku untuk penerima (token yang sama), lalu tandai dibuka. */
  protected async kirimEmailKelompok(): Promise<void> {
    const id = this.sesiId();
    if (id === null) return;
    await this.saatMengirim(async () => {
      this.bukaEmail((await this.api.emailKelompokTersimpan(id)).email.mailto);
      await this.api.tandaiEmailKelompok(id);
      await this.muatDetail();
    });
  }

  protected mulaiUbahNama(p: PesertaKelompok): void {
    this.ubahNamaId.set(p.ujian_id);
    this.namaBaru.set(p.nama);
  }

  protected async simpanNama(p: PesertaKelompok): Promise<void> {
    const nama = this.namaBaru().trim();
    if (nama.length < 2 || nama.length > 100) {
      this.galat.set('Nama harus 2 sampai 100 karakter.');
      return;
    }
    this.galat.set('');
    try {
      await this.api.ubahNama(p.ujian_id, nama);
      this.ubahNamaId.set(null);
      await this.muatPeserta();
    } catch (galat) {
      this.galat.set(pesanGalat(galat));
    }
  }
}
