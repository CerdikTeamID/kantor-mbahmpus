// Produksi konten: Jati (suara), Tari (ilustrasi), Udin (video).
import { access, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
export const nama = item => `bahan/konten-${item.id.slice(0, 8)}`;
const ada = path => access(`${root}/${path}`).then(() => true, () => false);

// Yang dibacakan Jati: HOOK, NARASI, dan CTA, tanpa petunjuk gambar.
export const narasi = naskah => {
  // format per adegan: baca hanya teks di bawah "Sulih suara"
  const adegan = [...naskah.matchAll(/Sulih suara[^:\n]*(?:\([^)]*\))?\W*?:([\s\S]*?)(?=\n\W*(\[|\(Visual|Caption\b|CTA\b)|$)/gi)];
  if (adegan.length) return adegan.map(m => m[1].replace(/\([^)]*\)|[*#_>"“”]/g, '').trim()).join('\n');
  const bagian = n => naskah.match(new RegExp(`(?:^|\\n)\\W*${n}\\b\\W*?:([\\s\\S]*?)(?=\\n\\W*(HOOK|NARASI|CTA|CAPTION|STORYBOARD)\\b|$)`, 'i'))?.[1] || '';
  return (['HOOK', 'NARASI', 'CTA'].map(bagian).join('\n').trim() || naskah)
    .replace(/\([^)]*\)|\[[^\]]*\]|[*#_>]/g, '').replace(/\bPOV:\s*/gi, '').replace(/\n\s*\n+/g, '\n').trim();
};

async function panggil(url, headers, body, siapa) {
  const res = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(180000), headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(res.status === 429 ? `${siapa}: kuota habis, coba lagi nanti.` : `${siapa} gagal (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// Subtitle per frasa (maks. 5 kata), lamanya sebanding dengan panjang teks.
export function subtitle(teks, durasi) {
  const frasa = teks.replace(/["“”]/g, '').split(/(?<=[.!?,…])\s+|\n+/).flatMap(f => {
    const kata = f.trim().split(/\s+/).filter(Boolean), n = Math.ceil(kata.length / 5), per = Math.ceil(kata.length / n);
    return Array.from({ length: n }, (_, k) => kata.slice(k * per, (k + 1) * per).join(' '));
  });
  const total = frasa.reduce((a, f) => a + f.length, 0);
  const jam = d => new Date(Math.round(d * 1000)).toISOString().slice(11, 23).replace('.', ',');
  let t = 0;
  return frasa.map((f, k) => { const mulai = t; t += durasi * f.length / total; return `${k + 1}\n${jam(mulai)} --> ${jam(t)}\n${f}\n`; }).join('\n');
}

export async function suara(item) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error('Isi GEMINI_API_KEY di .env untuk membuat suara.');
  const model = process.env.TTS_MODEL || 'gemini-3.8-flash-tts';
  const part = { text: narasi(item.naskah) };
  const gayaSuara = item.gayaSuara || item.naskah.match(/\(Suara ([^)]*)\)/i)?.[1];
  if (gayaSuara) part.speech_metadata = { style: gayaSuara };
  const data = await panggil(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': key }, {
    contents: [{ role: 'user', parts: [part] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: process.env.TTS_SUARA || 'Puck' } } }
  }, 'Suara Gemini');
  const audio = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!audio) throw new Error('Gemini tidak mengirim audio.');
  await mkdir(`${root}/${nama(item)}`, { recursive: true });
  item.vAudio = (item.vAudio || 0) + 1;
  const file = `${nama(item)}/audio-v${item.vAudio}.wav`;
  await writeFile(`${root}/${file}`, Buffer.from(audio, 'base64'));
  item.audio = file;
}

export async function ilustrasi(item, ask) {
  const { CLOUDFLARE_ACCOUNT_ID: akun, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!akun || !token) throw new Error('Isi CLOUDFLARE_ACCOUNT_ID dan CLOUDFLARE_API_TOKEN di .env.');
  const jumlah = Math.min(6, Math.max(3, item.naskah.match(/\(Visual/gi)?.length || 3));
  // Ada rekaman game? Mbah Mpus tampil dari rekaman, gambar AI hanya untuk situasinya (tanpa kucing).
  const aturan = await ada('bahan/rekaman.mp4')
    ? 'Gambarkan SITUASI atau benda yang diceritakan (misalnya kopi tumpah, jalan macet, kartu tarot). DILARANG menggambar kucing atau hewan.'
    : 'Tokoh utama selalu sama: chubby orange tabby cat, green eyes, 3D cartoon render. Tulis ciri itu lengkap di tiap prompt.';
  const daftar = await ask('tari', `Tulis tepat ${jumlah} prompt gambar dalam bahasa Inggris untuk adegan video ini, satu per baris, tanpa nomor. ${aturan} Gaya 3D cartoon hangat, vertikal, tanpa tulisan di gambar.\n${item.naskah}\nCatatan revisi: ${item.catatanGambar || '-'}`);
  const prompts = daftar.split('\n').map(s => s.replace(/^[\s\d.)*-]+/, '').trim()).filter(Boolean).slice(0, jumlah);
  await mkdir(`${root}/${nama(item)}`, { recursive: true });
  const v = (item.vGambar || 0) + 1, files = [];
  for (const [k, prompt] of prompts.entries()) {
    const data = await panggil(`https://api.cloudflare.com/client/v4/accounts/${akun}/ai/run/@cf/black-forest-labs/flux-1-schnell`, { authorization: `Bearer ${token}` }, { prompt: prompt.slice(0, 2000), steps: 4 }, 'Gambar Cloudflare');
    if (!data.result?.image) throw new Error('Cloudflare tidak mengirim gambar.');
    files.push(`${nama(item)}/gambar-v${v}-${k + 1}.jpg`);
    await writeFile(`${root}/${files[k]}`, Buffer.from(data.result.image, 'base64'));
  }
  if (!files.length) throw new Error('Tari tidak mendapat prompt gambar.');
  await writeFile(`${root}/${nama(item)}/prompt-gambar-v${v}.txt`, prompts.join('\n'));
  item.vGambar = v;
  item.gambar = files;
}

async function ffmpeg(args) {
  try { await promisify(execFile)(process.env.FFMPEG || 'ffmpeg', ['-y', ...args], { cwd: root, timeout: 600000, maxBuffer: 20e6 }); }
  catch (e) {
    if (e.code === 'ENOENT') throw new Error('FFmpeg belum terpasang.');
    throw new Error(`FFmpeg gagal: ${String(e.stderr || e.message).trim().split('\n').slice(-2).join(' ')}`);
  }
}

export async function video(item) {
  const wav = await readFile(`${root}/${item.audio}`);
  const durasi = (wav.length - 44) / 48000; // WAV 24 kHz mono 16-bit
  const game = await ada('bahan/rekaman.mp4');
  // Rekaman game jadi tampilan utama (porsi 2), ilustrasi jadi selingan (porsi 1).
  const adegan = game ? [null, ...item.gambar.flatMap(g => [g, null])] : item.gambar;
  const porsi = adegan.map(g => (g ? 1 : 2));
  const satuan = durasi / porsi.reduce((a, b) => a + b, 0);
  const tmp = `hasil/tmp-${item.id}`;
  await mkdir(`${root}/${tmp}`, { recursive: true });
  const pas = 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280';
  const enc = ['-r', '30', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
  const daftar = [];
  let posisi = 0; // rekaman diputar berurutan, tidak mengulang dari awal tiap potongan
  for (const [k, gambar] of adegan.entries()) {
    const lama = porsi[k] * satuan + 0.1;
    const out = `${tmp}/${k}.mp4`;
    if (gambar) await ffmpeg(['-loop', '1', '-framerate', '30', '-i', gambar, '-t', String(lama), '-vf', `${pas},zoompan=z='min(1+0.0006*on,1.15)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=720x1280:fps=30`, ...enc, out]);
    else await ffmpeg(['-stream_loop', '-1', '-ss', String(posisi), '-i', 'bahan/rekaman.mp4', '-t', String(lama), '-vf', pas, ...enc, out]);
    if (!gambar) posisi += lama;
    daftar.push(`file '${k}.mp4'`);
  }
  await writeFile(`${root}/${tmp}/daftar.txt`, daftar.join('\n'));
  await writeFile(`${root}/hasil/${item.id}.srt`, subtitle(narasi(item.naskah), durasi));
  const sub = `subtitles=hasil/${item.id}.srt:force_style='FontSize=13,MarginV=60,Outline=2'`;
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', `${tmp}/daftar.txt`, '-i', item.audio,
    '-vf', sub, '-af', 'loudnorm=I=-14:TP=-1.5', '-ar', '48000', '-map', '0:v', '-map', '1:a', '-t', String(durasi), '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', `hasil/${item.id}.mp4`]);
  item.vVideo = (item.vVideo || 0) + 1;
  await copyFile(`${root}/hasil/${item.id}.mp4`, `${root}/${nama(item)}/video-v${item.vVideo}.mp4`);
  await rm(`${root}/${tmp}`, { recursive: true, force: true });
  item.video = true;
}