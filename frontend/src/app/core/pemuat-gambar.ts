import { signal } from '@angular/core';

export type StatusGambar = 'memuat' | 'siap' | 'gagal';

export interface OpsiPemuatGambar {
  /** Jumlah unduhan bersamaan per peserta. Kecil, supaya jalur jaringan ruang tes tidak penuh. */
  paralel?: number;
  /** Jumlah percobaan per gambar sebelum dinyatakan gagal. */
  percobaan?: number;
  /** Jeda sebelum mencoba lagi (milidetik). */
  jedaUlangMs?: number;
  buatUrl?: (b: Blob) => string;
  lepasUrl?: (url: string) => void;
}

/**
 * Mengunduh semua gambar soal sekali di awal pengerjaan, menyimpannya di memori tab sebagai blob,
 * lalu memberi URL blob supaya pergantian soal tidak perlu mengunduh ulang.
 * Tidak memakai cache disk browser: server tetap mengirim Cache-Control no-store.
 * URL blob dilepas saat tutup() dipanggil (halaman pengerjaan ditinggalkan).
 */
export class PemuatGambar {
  private readonly urlSiap = signal<ReadonlyMap<string, string>>(new Map());
  private readonly daftarGagal = signal<ReadonlySet<string>>(new Set());
  private readonly antrean: string[] = [];
  private readonly dikenal = new Set<string>();
  private aktif = 0;
  private ditutup = false;

  private readonly paralel: number;
  private readonly percobaan: number;
  private readonly jedaUlangMs: number;
  private readonly buatUrl: (b: Blob) => string;
  private readonly lepasUrl: (url: string) => void;

  constructor(
    private readonly ambil: (nama: string) => Promise<Blob>,
    opsi: OpsiPemuatGambar = {},
  ) {
    this.paralel = opsi.paralel ?? 2;
    this.percobaan = opsi.percobaan ?? 3;
    this.jedaUlangMs = opsi.jedaUlangMs ?? 1000;
    this.buatUrl = opsi.buatUrl ?? ((b) => URL.createObjectURL(b));
    this.lepasUrl = opsi.lepasUrl ?? ((u) => URL.revokeObjectURL(u));
  }

  /** Daftarkan gambar sesuai urutan; yang di depan diunduh lebih dulu. Nama yang sudah dikenal diabaikan. */
  muat(nama: readonly string[]): void {
    for (const n of nama) {
      if (!n || this.dikenal.has(n)) continue;
      this.dikenal.add(n);
      this.antrean.push(n);
    }
    this.pompa();
  }

  /** Pindahkan gambar ke depan antrean (soal yang sedang dibuka). */
  dahulukan(nama: string): void {
    if (!nama) return;
    if (!this.dikenal.has(nama)) {
      this.dikenal.add(nama);
      this.antrean.unshift(nama);
    } else {
      const i = this.antrean.indexOf(nama);
      if (i > 0) {
        this.antrean.splice(i, 1);
        this.antrean.unshift(nama);
      }
    }
    this.pompa();
  }

  /** Coba lagi gambar yang gagal. */
  ulangi(nama: string): void {
    if (!this.daftarGagal().has(nama)) return;
    const g = new Set(this.daftarGagal());
    g.delete(nama);
    this.daftarGagal.set(g);
    this.antrean.unshift(nama);
    this.pompa();
  }

  /** URL blob bila sudah siap, null bila belum atau gagal. Reaktif (signal). */
  url(nama: string): string | null {
    return this.urlSiap().get(nama) ?? null;
  }

  status(nama: string): StatusGambar {
    if (this.urlSiap().has(nama)) return 'siap';
    if (this.daftarGagal().has(nama)) return 'gagal';
    return 'memuat';
  }

  /** Lepas semua URL blob dan hentikan antrean. */
  tutup(): void {
    this.ditutup = true;
    this.antrean.length = 0;
    for (const u of this.urlSiap().values()) this.lepasUrl(u);
    this.urlSiap.set(new Map());
  }

  private pompa(): void {
    while (!this.ditutup && this.aktif < this.paralel && this.antrean.length > 0) {
      const nama = this.antrean.shift()!;
      this.aktif++;
      void this.unduh(nama).finally(() => {
        this.aktif--;
        this.pompa();
      });
    }
  }

  private async unduh(nama: string): Promise<void> {
    for (let ke = 1; ke <= this.percobaan; ke++) {
      try {
        const blob = await this.ambil(nama);
        if (this.ditutup) return;
        const m = new Map(this.urlSiap());
        m.set(nama, this.buatUrl(blob));
        this.urlSiap.set(m);
        return;
      } catch {
        if (this.ditutup) return;
        if (ke < this.percobaan) await new Promise((r) => setTimeout(r, this.jedaUlangMs * ke));
      }
    }
    if (this.ditutup) return;
    const g = new Set(this.daftarGagal());
    g.add(nama);
    this.daftarGagal.set(g);
  }
}
