import { tujuanPintasan } from './pintasan';

function tekan(
  key: string,
  opsi: KeyboardEventInit = {},
  target: HTMLElement = document.body,
): string | null {
  let hasil: string | null = null;
  const dengar = (e: KeyboardEvent) => {
    hasil = tujuanPintasan(e);
  };
  document.addEventListener('keydown', dengar);
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...opsi }));
  document.removeEventListener('keydown', dengar);
  return hasil;
}

describe('pintasan layar awal', () => {
  it('huruf awal level, huruf besar dan kecil sama saja', () => {
    const peta: [string, string][] = [
      ['o', '/operator'],
      ['f', '/foreman'],
      ['s', '/supervisor'],
      ['k', '/koordinator'],
      ['m', '/manager'],
      ['n', '/senior-manager'],
    ];
    for (const [k, tujuan] of peta) {
      expect(tekan(k)).toBe(tujuan);
      expect(tekan(k.toUpperCase(), { shiftKey: true })).toBe(tujuan);
    }
  });

  it('tombol lain diabaikan', () => {
    for (const key of ['p', 'x', '1', 'Enter', ' ', 'Escape', 'Tab', 'PageUp', 'constructor', '']) {
      expect(tekan(key)).toBeNull();
    }
  });

  it('Ctrl, Cmd, Alt, dan tombol ditahan diabaikan', () => {
    for (const opsi of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }]) {
      expect(tekan('f', opsi)).toBeNull();
      expect(tekan('o', opsi)).toBeNull();
    }
  });

  it('fokus di isian diabaikan', () => {
    for (const tag of ['input', 'textarea', 'select', 'div']) {
      const el = document.createElement(tag);
      if (tag === 'div') el.setAttribute('contenteditable', 'true');
      document.body.append(el);
      expect(tekan('f', {}, el)).toBeNull();
      expect(tekan('O', {}, el)).toBeNull();
      el.remove();
    }
  });
});
