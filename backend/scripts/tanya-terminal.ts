// Pertanyaan di terminal untuk skrip. Kata sandi dibaca tanpa ditampilkan dan tidak pernah lewat argumen.
import { createInterface } from 'node:readline/promises';

export async function tanyaTerlihat(pertanyaan: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(pertanyaan)).trim();
  } finally {
    rl.close();
  }
}

/** Membaca satu baris tanpa menampilkan karakter yang diketik. */
export function tanyaTersembunyi(pertanyaan: string): Promise<string> {
  return new Promise((selesai, gagal) => {
    const stdin = process.stdin;
    let isi = '';
    process.stdout.write(pertanyaan);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const akhiri = (): void => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', saatData);
      process.stdout.write('\n');
    };

    const saatData = (data: string): void => {
      // Tombol panah, Home, dan sejenisnya dikirim sebagai urutan escape. Abaikan seluruhnya.
      if (data.startsWith('\u001b')) return;
      for (const ch of data) {
        if (ch === '\r' || ch === '\n') {
          akhiri();
          selesai(isi);
          return;
        }
        if (ch === '\u0003') {
          // Ctrl+C
          akhiri();
          gagal(new Error('Dibatalkan'));
          return;
        }
        if (ch === '\u0008' || ch === '\u007f') {
          isi = isi.slice(0, -1);
        } else if (ch >= ' ') {
          isi += ch;
        }
      }
    };
    stdin.on('data', saatData);
  });
}
