import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { JawabanKoran, SoalKoran } from './koran';
import type { DataLatihan, DataSoalPapi, DataSoalSjt, HasilPeriksa, IdentitasTes, InfoUjian, JawabanTersimpan, LandingLevel, SoalPublik } from './model';

const DASAR = '/api/peserta';

/** Satu bagian Informed Consent: judul, pembuka (opsional), butir bernomor, penutup (opsional). */
export interface BagianPersetujuan {
  judul: string;
  pembuka?: string;
  butir: string[];
  penutup?: string;
}

/** Teks persetujuan peserta dari server (config/persetujuan.json, berbagian sejak B-16). */
export interface Persetujuan {
  versi: string;
  judul: string;
  bagian: BagianPersetujuan[];
  /** Kalimat di atas pilihan Saya Setuju / Saya Tidak Setuju, di luar kotak gulir. */
  penutup: string;
  label_setuju: string;
  label_tidak_setuju: string;
  /** Pesan bila peserta memilih Saya Tidak Setuju. */
  teks_tidak_setuju: string;
}

/** Server mewajibkan setuju = true dan versi teks yang ditampilkan. */
interface DataSetuju {
  setuju: true;
  persetujuan_versi: string;
}

/** Akses API peserta. Cookie sesi peserta dikirim otomatis (satu origin lewat proksi /api). */
@Injectable({ providedIn: 'root' })
export class ApiPeserta {
  private readonly http = inject(HttpClient);

  /** Kartu landing satu level (tanpa cookie). */
  landing(level: string): Promise<LandingLevel> {
    return firstValueFrom(this.http.get<LandingLevel>(`${DASAR}/level/${encodeURIComponent(level)}`));
  }

  /**
   * Langkah 1: periksa token tanpa memakainya. tes = slug pilihan peserta ("tes-2"); server mencocokkannya dengan
   * level token. Mode menentukan isian langkah 2; teks persetujuan ikut dikirim.
   */
  cekToken(token: string, tes: string): Promise<{ mode: 'INDIVIDU' | 'KELOMPOK'; persetujuan: Persetujuan }> {
    return firstValueFrom(this.http.post<{ mode: 'INDIVIDU' | 'KELOMPOK'; persetujuan: Persetujuan }>(`${DASAR}/token`, { token, tes }));
  }

  /** Langkah 2 individu: token, email, nama, departemen (B-16), dan persetujuan. */
  masuk(data: { email: string; token: string; tes: string; nama: string; departemen: string } & DataSetuju): Promise<IdentitasTes> {
    return firstValueFrom(this.http.post<IdentitasTes>(`${DASAR}/masuk`, data));
  }

  /** Langkah 2 kelompok: token, nama, email, dan persetujuan (klaim kuota di server). */
  masukKelompok(data: { token: string; tes: string; nama: string; email: string; departemen: string } & DataSetuju): Promise<IdentitasTes> {
    return firstValueFrom(this.http.post<IdentitasTes>(`${DASAR}/masuk-kelompok`, data));
  }

  saya(): Promise<InfoUjian> {
    return firstValueFrom(this.http.get<InfoUjian>(`${DASAR}/saya`));
  }

  mulai(): Promise<InfoUjian> {
    return firstValueFrom(this.http.post<InfoUjian>(`${DASAR}/mulai`, {}));
  }

  latihan(): Promise<DataLatihan> {
    return firstValueFrom(this.http.get<DataLatihan>(`${DASAR}/latihan`));
  }

  periksaLatihan(nomor: number, jawaban: string | string[]): Promise<HasilPeriksa> {
    return firstValueFrom(this.http.post<HasilPeriksa>(`${DASAR}/latihan/periksa`, { nomor, jawaban }));
  }

  soal(): Promise<{ soal: SoalPublik[] }> {
    return firstValueFrom(this.http.get<{ soal: SoalPublik[] }>(`${DASAR}/soal`));
  }

  /** Bentuk dua-pernyataan: instruksi dan pernyataan A/B per nomor, tanpa kode dimensi. */
  soalPapi(): Promise<DataSoalPapi> {
    return firstValueFrom(this.http.get<DataSoalPapi>(`${DASAR}/soal`));
  }

  /** Bentuk situasi: skenario dan pilihan A sampai D per soal, tanpa bobot dan tanpa kompetensi (B-09). */
  soalSjt(): Promise<DataSoalSjt> {
    return firstValueFrom(this.http.get<DataSoalSjt>(`${DASAR}/soal`));
  }

  soalKoran(): Promise<SoalKoran> {
    return firstValueFrom(this.http.get<SoalKoran>(`${DASAR}/soal`));
  }

  /** Koran: kiriman berurutan dengan waktu_ms. */
  simpanKoran(jawaban: JawabanKoran[]): Promise<{ nomor_terakhir: number }> {
    return firstValueFrom(this.http.post<{ nomor_terakhir: number }>(`${DASAR}/koran`, { jawaban }));
  }

  jawaban(): Promise<{ jawaban: JawabanTersimpan[] }> {
    return firstValueFrom(this.http.get<{ jawaban: JawabanTersimpan[] }>(`${DASAR}/jawaban`));
  }

  simpanJawaban(jawaban: JawabanTersimpan[]): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${DASAR}/jawaban`, { jawaban }));
  }

  kirim(): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${DASAR}/kirim`, {}));
  }

  gambarUrl(nama: string): string {
    return `${DASAR}/gambar/${encodeURIComponent(nama)}`;
  }

  /** Gambar soal sebagai blob, untuk diunduh sekali di awal pengerjaan (lihat PemuatGambar). */
  gambarBlob(nama: string): Promise<Blob> {
    return firstValueFrom(this.http.get(this.gambarUrl(nama), { responseType: 'blob' }));
  }
}

/** Kode status HTTP dari galat, 0 bila tidak terhubung ke server. */
export function statusGalat(galat: unknown): number {
  return galat instanceof HttpErrorResponse ? galat.status : 0;
}

/** Kode penolakan dari server (mis. KORAN_SEQUENCE_CONFLICT, B-18), atau null bila tidak ada. */
export function kodeGalat(galat: unknown): string | null {
  if (!(galat instanceof HttpErrorResponse)) return null;
  const kode = (galat.error as { kode?: unknown } | null)?.kode;
  return typeof kode === 'string' ? kode : null;
}

/** Pesan galat yang aman ditampilkan: pesan dari server bila ada, atau pesan umum. */
export function pesanGalat(galat: unknown): string {
  if (galat instanceof HttpErrorResponse) {
    if (galat.status === 0) return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.';
    const pesan = (galat.error as { pesan?: unknown } | null)?.pesan;
    if (typeof pesan === 'string') return pesan;
  }
  return 'Terjadi kendala. Coba lagi, atau hubungi tim HC.';
}
