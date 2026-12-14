// Landing level peserta (B-04, B-19b O-2/O-3). Data DUMMY.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiPeserta } from '../core/api.service';
import type { LandingLevel } from '../core/model';
import { PilihTes } from './pilih-tes';

const LANDING = {
  aktif: true,
  kartu: [
    { tes: 'tes-1', label: 'Tes 1', ikon: 'calculator' },
    { tes: 'tes-2', label: 'Tes 2', ikon: 'shapes' },
    { tes: 'tes-3', label: 'Tes 3', ikon: 'layers' },
  ],
} as LandingLevel;

describe('PilihTes: landing level', () => {
  // Penanda "Selesai" disimpan di sessionStorage; kosongkan supaya spec lain tidak memengaruhi kartu.
  beforeEach(() => sessionStorage.clear());

  function buka(level: string, landing: LandingLevel | null): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiPeserta, useValue: {} }] });
    const fixture = TestBed.createComponent(PilihTes);
    fixture.componentRef.setInput('level', level);
    fixture.componentRef.setInput('landing', landing);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const teks = (el: Element | null | undefined): string => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('stepper langkah 1, tiga chip info sesuai perilaku, ikon chip dekoratif', () => {
    const akar = buka('operator', LANDING);
    expect(akar.querySelector('ol.stepper li.aktif')?.getAttribute('aria-current')).toBe('step');
    expect(teks(akar.querySelector('ol.stepper li.aktif .label'))).toBe('Pilih tes');
    const chip = [...akar.querySelectorAll('ul.chip-info li')];
    expect(chip.map(teks)).toEqual(['Satu token per tes', 'Waktu terukur', 'Jawaban tersimpan otomatis']);
    expect(chip.map((c) => c.querySelector('app-ikon')?.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
  });

  it('kartu "Tes n" menuju verifikasi level itu; tanpa label level dan tanpa nama alat tes (D-36 no. 1)', () => {
    const akar = buka('foreman', LANDING);
    const kartu = [...akar.querySelectorAll<HTMLAnchorElement>('a.ubin-tes')];
    expect(kartu.map((k) => teks(k.querySelector('h2')))).toEqual(['Tes 1', 'Tes 2', 'Tes 3']);
    expect(kartu.map((k) => k.getAttribute('href'))).toEqual(['/foreman/tes-1', '/foreman/tes-2', '/foreman/tes-3']);
    expect(kartu.map((k) => teks(k.querySelector('.tautan-ubin')))).toEqual(['Pilih tes', 'Pilih tes', 'Pilih tes']);
    expect(teks(akar)).not.toMatch(/foreman|operator|kraepelin|papi|sjt|tiu/i);
  });
});
