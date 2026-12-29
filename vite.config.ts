import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-ignore modul bawaan Node
import { readFileSync } from 'node:fs';
// @ts-ignore modul bawaan Node
import { parseEnv } from 'node:util';

declare const process: { env: Record<string, string | undefined> };

export default defineConfig(async () => {
  // isi .env mengalahkan variabel yang tersimpan di Windows/terminal
  try {
    Object.assign(process.env, parseEnv(readFileSync('.env', 'utf8')));
  } catch {
    console.log('File .env tidak ditemukan.');
  }
  for (const name of ['GEMINI_API_KEY', 'GROQ_API_KEY']) {
    const key = process.env[name]?.trim();
    process.env[name] = key ?? '';
    console.log(`${name}: ${key ? `terisi, ${key.length} karakter, akhiran ${key.slice(-4)}` : 'kosong'}`);
  }
  // @ts-ignore modul JavaScript biasa
  const { default: kantor } = await import('./server/api.mjs');
  return { plugins: [react(), kantor()], server: { strictPort: true, watch: { ignored: ['**/data.json'] } } };
});