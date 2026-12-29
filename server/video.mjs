// Jati merakit video vertikal 30 detik: rekaman game + teks narasi.
import { access, mkdir, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const stamp = s => `${new Date(s * 1000).toISOString().slice(11, 19)},${String(Math.round((s % 1) * 1000) % 1000).padStart(3, '0')}`;

export function srt(script, durasi = 30) {
  const part = script.match(/NARASI\W*([\s\S]*?)(?=\n\W*(CTA|CAPTION)\b|$)/i)?.[1] || script;
  const words = part.replace(/[*#<>{}\\]/g, '').split(/\s+/).filter(Boolean);
  const step = durasi / Math.ceil(words.length / 6);
  let out = '';
  for (let i = 0, n = 0; i < words.length; i += 6, n++)
    out += `${n + 1}\n${stamp(n * step)} --> ${stamp((n + 1) * step)}\n${words.slice(i, i + 6).join(' ')}\n\n`;
  return out;
}

export async function rakit(item) {
  try { await access(`${root}/bahan/rekaman.mp4`); }
  catch { throw new Error('Taruh rekaman game di bahan/rekaman.mp4 dulu.'); }
  await mkdir(`${root}/hasil`, { recursive: true });
  await writeFile(`${root}/hasil/${item.id}.srt`, srt(item.naskah));
  const filter = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,subtitles=hasil/${item.id}.srt:force_style='FontSize=13,MarginV=60,Outline=2'`;
  try {
    await promisify(execFile)(process.env.FFMPEG || 'ffmpeg', ['-y', '-stream_loop', '-1', '-i', 'bahan/rekaman.mp4', '-t', '30', '-vf', filter,
      '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', `hasil/${item.id}.mp4`],
      { cwd: root, timeout: 240000, maxBuffer: 20e6 });
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error('FFmpeg belum terpasang.');
    throw new Error(`FFmpeg gagal: ${String(e.stderr || e.message).trim().split('\n').slice(-2).join(' ')}`);
  }
}
