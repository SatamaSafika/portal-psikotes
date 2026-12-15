import { Component, input } from '@angular/core';

/** Footer netral, tanpa nama atau logo perusahaan. */
@Component({
  selector: 'app-kaki-portal',
  template: `
    <footer class="kaki">
      <div class="wadah wadah-lebar kaki-isi">
        <span>Portal Psikotes</span>
        <span>{{ keterangan() }}</span>
      </div>
    </footer>
  `,
})
export class KakiPortal {
  /** Teks kanan. Bawaan untuk peserta; dashboard HC memakai "Dashboard HC" (prototipe v54). */
  readonly keterangan = input('Kendala saat tes? Hubungi tim HC.');
}
