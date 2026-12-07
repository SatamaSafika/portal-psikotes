import { TestBed } from '@angular/core/testing';
import { TesSelesai, uraiTesSelesai } from './tes-selesai';

describe('penanda tes selesai (sessionStorage)', () => {
  beforeEach(() => sessionStorage.clear());

  it('hanya penanda level/tes-n yang sah, tanpa duplikat; penanda lama berkode tes dan isi rusak diabaikan', () => {
    expect(uraiTesSelesai('["operator/tes-1","operator/tes-1","foreman/tes-2","KORAN","TIU5","x/tes-0","operator/tes-2/x"]')).toEqual([
      'operator/tes-1',
      'foreman/tes-2',
    ]);
    expect(uraiTesSelesai('bukan json')).toEqual([]);
    expect(uraiTesSelesai('{"operator/tes-1":true}')).toEqual([]);
    expect(uraiTesSelesai(null)).toEqual([]);
  });

  it('catat per level, lalu lupakan (peserta lain di komputer yang sama)', () => {
    const s = TestBed.inject(TesSelesai);
    s.catat('operator', 'tes-3');
    s.catat('operator', 'tes-2');
    s.catat('operator', 'tes-2');
    expect(s.sudah('operator', 'tes-2')).toBe(true);
    // Tes 2 Operator dan Tes 2 Foreman adalah tes berbeda.
    expect(s.sudah('foreman', 'tes-2')).toBe(false);
    expect(s.adaDi('operator')).toBe(true);
    expect(s.adaDi('foreman')).toBe(false);
    expect(uraiTesSelesai(sessionStorage.getItem('psikotes_tes_selesai'))).toEqual(['operator/tes-3', 'operator/tes-2']);
    s.lupakan();
    expect(s.daftar()).toEqual([]);
    expect(sessionStorage.getItem('psikotes_tes_selesai')).toBeNull();
  });

  it('nilai yang bukan slug tidak dicatat', () => {
    const s = TestBed.inject(TesSelesai);
    s.catat('Operator', 'tes-1');
    s.catat('operator', 'TIU5');
    expect(s.daftar()).toEqual([]);
  });
});
