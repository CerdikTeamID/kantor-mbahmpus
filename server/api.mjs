
// Mesin karyawan Kantor Mbah Mpus. Alur: Wulan → pilih → diskusi → Bayu → setujui → Ratna → unggah → Damar → Wulan
import { suara, ilustrasi, video } from './produksi.mjs';
import { readFile, writeFile, mkdir, copyFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rakit } from './video.mjs';

const DB = new URL('../data.json', import.meta.url);
const ROLES = {
  sari: 'asisten pribadi: menerima perintah, membagi tugas ke karyawan, merangkum hari ini dan keputusan yang ditunggu',
  wulan: 'perencana konten: ide, kalender, dan diskusi konsep dengan pengguna',
  bayu: 'penulis naskah video, storyboard, caption, dan CTA',
  jati: 'pengisi suara narasi video',
  tari: 'ilustrator adegan video',
  udin: 'perakit video dari rekaman game, suara, dan ilustrasi',
  ratna: 'admin konten: jadwal upload dan arsip. Kamu tidak bisa mengunggah',
  damar: 'analis: views, likes, follower. Hanya pakai angka yang diberikan'
};
// tahap yang dikerjakan karyawan -> tahap berikutnya
const WORK = { bayu: 'setujui', ratna: 'unggah', damar: 'selesai' };
const JADWAL = [['07:30', 'sari'], ['08:00', 'wulan'], ['09:00', 'bayu'], ['13:00', 'ratna'], ['15:00', 'damar'], ['16:00', 'sari']];

let db = { items: [], chat: {}, ran: [] };
try { db = JSON.parse(await readFile(DB, 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') throw e; }
// data lama: tahap 'jati' sekarang langsung menunggu persetujuan
for (const i of db.items) if (i.stage === 'jati') i.stage = 'setujui';

// semua dokumentasi satu konten disimpan di bahan/konten-<id>/
const folder = item => new URL(`../bahan/konten-${item.id.slice(0, 8)}/`, import.meta.url);
async function arsip() {
  for (const i of db.items.filter(i => i.stage !== 'ide')) {
    const dir = folder(i);
    await mkdir(dir, { recursive: true });
    const tulis = (nama, isi) => isi && writeFile(new URL(nama, dir), isi);
    await tulis('info.json', JSON.stringify({ id: i.id, topik: i.topic, tahap: i.stage, versi: i.versi, tanggalUnggah: i.tanggal, riwayatAngka: i.riwayat, views: i.views, likes: i.likes, followers: i.followers }, null, 2));
    await tulis('diskusi.md', i.diskusi?.map(m => `${m.dari}: ${m.isi}`).join('\n\n'));
    await tulis('brief.md', i.brief);
    await tulis(`naskah-storyboard-v${i.versi || 1}.md`, i.naskah);
    await tulis('jadwal.md', i.jadwal && `Tanggal unggah: ${i.tanggal || '-'}\n\n${i.jadwal}`);
    const bagian = n => i.naskah?.match(new RegExp(`^\\W*${n}\\b\\W*([\\s\\S]*?)(?=\\n\\W*(HOOK|NARASI|CTA|CAPTION|STORYBOARD)\\b|$(?![\\s\\S]))`, 'im'))?.[1].trim();
    await tulis('caption.md', bagian('CAPTION'));
    await tulis('cta.md', bagian('CTA'));
    await tulis('evaluasi.md', i.evaluasi);
  }
}
let writing = Promise.resolve();
const save = () => (writing = writing.catch(() => {}).then(() => writeFile(DB, JSON.stringify(db, null, 2)).then(arsip)));
const busy = new Set();

// Penyedia dipilih dari key yang terisi di .env
function providers() {
  const e = process.env;
  return [
    e.GEMINI_API_KEY && { key: e.GEMINI_API_KEY, name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: e.GEMINI_MODEL || 'gemini-3.5-flash-lite' },
    e.GROQ_API_KEY && { key: e.GROQ_API_KEY, name: 'Groq', url: 'https://api.groq.com/openai/v1/chat/completions', model: e.GROQ_MODEL || 'openai/gpt-oss-120b', extra: { reasoning_effort: 'low' } }
  ].filter(Boolean);
}

async function ask(agent, prompt) {
  const list = providers();
  if (!list.length) return `[CONTOH tanpa API key, hasil ${agent}]\n${prompt.slice(0, 200)}`;
  const system = `Kamu ${agent}, ${ROLES[agent]}. Kamu bekerja untuk akun TikTok @mbahmpus.tarot, tokohnya Mbah Mpus, kucing peramal jenaka. Tarot adalah hiburan dan refleksi: jangan menjanjikan hasil atau menakut-nakuti. Jawab ringkas, Bahasa Indonesia, teks polos. Jangan mengaku melakukan hal yang tidak bisa kamu lakukan.`;
  const errors = [];
  // coba berurutan: kalau Gemini gagal atau kuota habis, pindah ke Groq
  for (const p of list) {
    try {
      const res = await fetch(p.url, {
        method: 'POST', signal: AbortSignal.timeout(60000),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
        body: JSON.stringify({ model: p.model, max_tokens: 2000, ...p.extra, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] })
      });
      if (!res.ok) throw new Error(res.status === 429 ? 'kuota habis' : `gagal (${res.status})`);
      const text = (await res.json()).choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('teks kosong');
      return text;
    } catch (e) { errors.push(`${p.name}: ${e.message}`); console.log(errors.at(-1)); }
  }
  throw new Error(errors.join('; '));
}

async function notify(text) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat_id } = process.env;
  if (!token || !chat_id) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id, text: `Sari: ${text}` })
    });
    if (!res.ok) console.log(`Telegram gagal (${res.status})`);
  } catch { console.log('Telegram tidak terjangkau'); }
}

const status = () => db.items.filter(i => i.stage !== 'selesai').map(i => `- ${i.topic} [${i.stage}]`).join('\n') || 'belum ada konten';

// Sari: kenali perintah kerja lalu teruskan ke karyawan. Pertanyaan biasa tetap dijawab Sari sendiri.
const PERINTAH = /\b(buat|buatkan|bikin|bikinkan|cari|carikan|susun|susunkan|siapkan|tulis|tuliskan|kerjakan|lanjutkan|evaluasi)\b/i;
const TUJUAN = [[/naskah|skrip|caption|storyboard/i, 'bayu'], [/jadwal (unggah|upload)|arsip/i, 'ratna'], [/evaluasi/i, 'damar'], [/\bide\b|konten|kalender/i, 'wulan']];
export function tujuan(text) {
  if (!PERINTAH.test(text) || /\b(jangan|tidak usah|gak usah|nggak usah)\b/i.test(text)) return null;
  return TUJUAN.find(([pola]) => pola.test(text))?.[1] ?? null;
}
const jumlahIde = text => Math.min(10, Number(text.match(/(\d+)\s*(ide|konten|video|hari)/i)?.[1]) || 5);

async function delegasi(agent, note) {
  const nama = agent[0].toUpperCase() + agent.slice(1);
  const sebelum = db.items.filter(i => i.stage === 'ide').length;
  let a;
  try {
    await work(agent, note);
    const baru = db.items.filter(i => i.stage === 'ide').length - sebelum;
    a = agent === 'wulan' ? `Sudah saya teruskan ke Wulan. ${baru} ide baru masuk antrean, silakan pilih.` : `Sudah saya teruskan ke ${nama}. Tugasnya selesai dikerjakan.`;
  } catch (e) { a = `Belum bisa diteruskan ke ${nama}: ${e.message}`; }
  db.chat.sari = [...(db.chat.sari || []), { q: note, a }].slice(-10);
  await save();
}

async function work(agent, note = '', id) {
  if (!ROLES[agent]) throw new Error('Karyawan tidak dikenal.');
  if (busy.has(agent)) throw new Error('Masih mengerjakan tugas sebelumnya.');
  if (['jati', 'tari', 'udin'].includes(agent)) {
    const item = db.items.find(i => i.stage === 'produksi' && (!id || i.id === id));
    if (!item) throw new Error('Belum ada naskah yang disetujui untuk diproduksi.');
    return mulaiProduksi(item);
  }
  busy.add(agent);
  try {
    if (agent === 'sari' && tujuan(note)) {
      await delegasi(tujuan(note), note);
    } else if (agent === 'sari') {
      db.chat.sari = [...(db.chat.sari || []), { q: note || 'Rangkuman', a: await ask('sari', `Rangkum status dan sebutkan keputusan yang ditunggu.\n${status()}\n${note}`) }].slice(-10);
    } else if (agent === 'wulan') {
      if (db.items.filter(i => i.stage === 'ide').length >= 10) throw new Error('Sudah ada 10 ide menunggu. Pilih atau buang dulu.');
      const last = db.items.filter(i => i.evaluasi).slice(-3).map(i => i.evaluasi).join('\n');
      const jumlah = Math.min(jumlahIde(note), 10 - db.items.filter(i => i.stage === 'ide').length);
      const out = await ask('wulan', `Beri tepat ${jumlah} ide video, satu per baris, tanpa pembuka.\nEvaluasi Damar:\n${last || 'belum ada'}\n${note}`);
      for (const line of out.split('\n').map(l => l.replace(/^[\s\d.)*-]+/, '').trim()).filter(Boolean).slice(0, jumlah))
        db.items.push({ id: randomUUID(), topic: line.slice(0, 200), stage: 'ide' });
    } else {
      const item = db.items.find(i => i.stage === agent && (!id || i.id === id));
      if (!item) throw new Error('Belum ada bahan untuk dikerjakan.');
      const gaya = agent === 'bayu' ? await readFile(new URL('../bahan/gaya-mbahmpus.md', import.meta.url), 'utf8').catch(() => '') : '';
      const prompt = {
        bayu: `Tulis naskah video 30-60 detik sesuai panduan gaya di bawah.\n${gaya}\nTema: ${item.topic}\nBrief hasil diskusi:\n${item.brief || '-'}\nRevisi: ${item.revisi || '-'}\nNaskah sebelumnya:\n${item.revisi ? item.naskah : '-'}`,
        ratna: `Sarankan hari dan jam unggah, nama berkas arsip, dan checklist sebelum unggah. Tema: ${item.topic}`,
        damar: `Evaluasi dan beri saran konten berikutnya. Tema: ${item.topic}. Views ${item.views}, likes ${item.likes}, follower ${item.followers}.`
      }[agent] + `\n${note}`;
      let out = await ask(agent, prompt);
      if (agent === 'bayu') out = await poles(out, gaya);
      if (agent === 'bayu') item.versi = (item.versi || 0) + 1;
      item[{ bayu: 'naskah', ratna: 'jadwal', damar: 'evaluasi' }[agent]] = out;
      item.stage = WORK[agent];
      if (agent === 'ratna') {
        item.tanggal ||= slotKosong();
        if (item.video) {
          await mkdir(folder(item), { recursive: true });
          await copyFile(new URL(`../hasil/${item.id}.mp4`, import.meta.url), new URL('video-final.mp4', folder(item)));
        }
      }
    }
    await save();
    if (agent === 'wulan') await notify('ide baru menunggu dipilih.');
    if (agent === 'bayu') await notify('ada naskah menunggu persetujuan Anda.');
    if (agent === 'ratna') await notify('konten siap diunggah.');
  } finally { busy.delete(agent); }
}

// Jalan di latar belakang. Bagian yang sudah jadi dilewati, jadi aman diulang setelah gagal.
let produksiJalan = false;
function mulaiProduksi(item) {
  if (produksiJalan) throw new Error('Tim produksi masih mengerjakan konten lain. Coba lagi setelah selesai.');
  produksiJalan = true;
  const lapor = (agent, a) => { db.chat[agent] = [...(db.chat[agent] || []), { q: `Produksi: ${item.topic}`, a }].slice(-10); };
  const tahap = async (agent, kerja, pesan) => {
    busy.add(agent);
    try { await kerja(); lapor(agent, pesan); await save(); }
    catch (e) { lapor(agent, `Gagal: ${e.message} Setelah diperbaiki, tekan Kerjakan tugas.`); await save(); throw e; }
    finally { busy.delete(agent); }
  };
  (async () => {
    // suara dan ilustrasi dikerjakan bersamaan
    const hasil = await Promise.allSettled([
      item.audio || tahap('jati', () => suara(item), 'Audio selesai.'),
      item.gambar || tahap('tari', () => ilustrasi(item, ask), 'Ilustrasi selesai.')
    ]);
    if (hasil.some(h => h.status === 'rejected')) return;
    await tahap('udin', () => video(item), 'Video selesai, silakan direview.');
    item.stage = 'tonton';
    await save();
    await notify('ada video menunggu review Anda.');
  })().catch(e => console.log(`Produksi: ${e.message}`)).finally(() => { produksiJalan = false; });
}

const wib = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' }).format(d).replace(' ', 'T');

// Hari terdekat (mulai besok) yang belum terisi, pukul 19:00 WIB.
function slotKosong() {
  for (let n = 1; ; n++) {
    const hari = wib(new Date(Date.now() + n * 864e5)).slice(0, 10);
    if (!db.items.some(i => i.tanggal?.startsWith(hari))) return `${hari}T19:00`;
  }
}

// Rabu atau Minggu pukul 09:00 terakhir yang sudah lewat.
export function slotLaporan(sekarang) {
  for (let n = 0; n < 8; n++) {
    const d = new Date(`${sekarang.slice(0, 10)}T00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    const slot = `${d.toISOString().slice(0, 10)}T09:00`;
    if ([0, 3].includes(d.getUTCDay()) && slot <= sekarang) return slot;
  }
}

async function laporanDamar() {
  if (busy.has('damar')) throw new Error('Damar masih mengerjakan tugas.');
  busy.add('damar');
  try {
    const data = db.items.filter(i => i.views !== undefined).map(i => ({ topik: i.topic, views: i.views, likes: i.likes, followers: i.followers, rasio: i.views ? `${(i.likes / i.views * 100).toFixed(1)}%` : '-' }))
      .sort((a, b) => b.views - a.views);
    const tabel = data.map(d => `- ${d.topik}: ${d.views} views, ${d.likes} likes (${d.rasio}), follower ${d.followers}`).join('\n');
    const analisa = data.length
      ? await ask('damar', `Buat laporan singkat: yang berhasil, yang kurang, dan 3 saran konten berikutnya. Pakai hanya angka ini, jangan mengarang.\n${tabel}`)
      : 'Belum ada angka konten. Masukkan views, likes, dan follower di panel Damar.';
    const hari = wib().slice(0, 10);
    const isi = `Laporan ${hari}\n\n${tabel}\n\n${analisa}`;
    const dir = new URL('../bahan/laporan/', import.meta.url);
    await mkdir(dir, { recursive: true });
    await writeFile(new URL(`${hari}.md`, dir), isi);
    db.chat.damar = [...(db.chat.damar || []), { q: `Laporan ${hari}`, a: isi }].slice(-10);
    await save();
    await notify('laporan Damar sudah siap.');
  } finally { busy.delete('damar'); }
}

// Putaran kedua: Bayu menyunting drafnya sendiri. Kalau gagal atau formatnya rusak, draf awal dipakai.
async function poles(draf, gaya) {
  try {
    const hasil = await ask('bayu', `Sunting draf agar terdengar ditulis orang dan sesuai panduan. Jangan menambah fakta. Pertahankan format dan petunjuk (Visual: ...). Balas naskah akhirnya saja.\n${gaya}\n\nDRAF:\n${draf}`);
    const utuh = /sulih suara|NARASI/i.test(hasil) && /CTA/i.test(hasil) && /caption/i.test(hasil);
    return utuh ? hasil : draf;
  } catch (e) { console.log(`Poles naskah dilewati: ${e.message}`); return draf; }
}

async function bicara(item, pesan) {
  if (busy.has('wulan')) throw new Error('Wulan masih mengerjakan tugas.');
  busy.add('wulan');
  try {
    const riwayat = [...item.diskusi, ...(pesan ? [{ dari: 'Anda', isi: pesan }] : [])];
    const jawab = await ask('wulan', `Diskusikan konsep konten ini dengan pengguna. Beri pendapat atau usul singkat, lalu satu pertanyaan.\nTema: ${item.topic}\n${riwayat.slice(-8).map(m => `${m.dari}: ${m.isi}`).join('\n')}`);
    item.diskusi = [...riwayat, { dari: 'Wulan', isi: jawab }];
  } finally { busy.delete('wulan'); }
}

async function handle(path, b) {
  const note = String(b.text || '').slice(0, 1000);
  if (path === '/kerja') await work(b.agent, note);
  else if (path === '/rakit') {
    const item = db.items.find(i => i.id === b.id && i.naskah);
    if (!item) throw new Error('Naskah belum ada.');
    if (busy.has('video')) throw new Error('Video lain masih dirakit.');
    busy.add('video');
    try {
      await rakit(item);
      item.video = true;
      await mkdir(folder(item), { recursive: true });
      await copyFile(new URL(`../hasil/${item.id}.mp4`, import.meta.url), new URL('video.mp4', folder(item)));
    } finally { busy.delete('video'); }
  } else if (path === '/tanya') {
    if (!ROLES[b.agent] || !note) throw new Error('Tulis perintah dulu.');
    if (b.agent === 'sari' && tujuan(note)) return delegasi(tujuan(note), note);
    const past = (db.chat[b.agent] || []).slice(-4).map(m => `Pengguna: ${m.q}\nKamu: ${m.a}`).join('\n');
    const antre = db.items.filter(i => i.stage === b.agent || (b.agent === 'wulan' && i.stage === 'diskusi')).map(i => i.topic).join('; ');
    const a = await ask(b.agent, `Progres Anda: ${busy.has(b.agent) ? 'sedang mengerjakan' : 'tidak sedang mengerjakan'}. Antrean Anda: ${antre || 'kosong'}. Jangan mengarang progres. Boleh mengusulkan ide dari bidang Anda.\nStatus konten:\n${status()}\n${past}\nPengguna: ${note}`);
    db.chat[b.agent] = [...(db.chat[b.agent] || []), { q: note, a }].slice(-10);
  } else if (path === '/laporan') {
    await laporanDamar();
  } else if (path === '/diskusi') {
    const item = db.items.find(i => i.id === b.id && i.stage === 'diskusi');
    if (!item || !note) throw new Error('Tulis pendapat Anda untuk konten yang sedang didiskusikan.');
    await bicara(item, note);
  } else if (path === '/putuskan') {
    const item = db.items.find(i => i.id === b.id);
    if (!item) throw new Error('Konten tidak ditemukan.');
    let next;
    if (b.action === 'pilih' && item.stage === 'ide') { item.stage = 'diskusi'; item.diskusi = []; await save(); await bicara(item); }
    else if (b.action === 'brief' && item.stage === 'diskusi') {
      if (busy.has('wulan')) throw new Error('Wulan masih menjawab. Tunggu sebentar lalu tekan lagi.');
      // catatan yang masih di kotak teks ikut masuk ke brief
      if (note) item.diskusi.push({ dari: 'Anda', isi: note });
      const lapor = a => { db.chat.wulan = [...(db.chat.wulan || []), { q: `Hasil diskusi: ${item.topic}`, a }].slice(-10); };
      busy.add('wulan');
      try { item.brief = await ask('wulan', `Ringkas kesepakatan menjadi brief untuk penulis naskah. Hanya yang disepakati.\nTema: ${item.topic}\n${item.diskusi.map(m => `${m.dari}: ${m.isi}`).join('\n')}`); }
      catch (e) { lapor(`Brief gagal dibuat: ${e.message}. Tekan Setujui hasil diskusi sekali lagi.`); await save(); throw e; }
      finally { busy.delete('wulan'); }
      item.stage = 'bayu';
      lapor('Siap, brief sudah saya teruskan ke Bayu. Dia sedang menulis naskah.');
      await save();
      try { await work('bayu', '', item.id); lapor('Bayu selesai. Buka Bayu untuk membaca naskah dan storyboard.'); }
      catch (e) { lapor(`Bayu belum berhasil menulis: ${e.message}. Buka Bayu lalu tekan Kerjakan tugas.`); }
    }
    else if (b.action === 'buang') {
      if (produksiJalan && item.stage === 'produksi') throw new Error('Konten ini sedang diproduksi. Hapus setelah selesai.');
      if (busy.size) throw new Error('Masih ada karyawan yang bekerja. Coba lagi sebentar.');
      db.items.splice(db.items.indexOf(item), 1);
      await save();
      // dokumentasinya tidak dimusnahkan, hanya dipindah
      if (item.stage !== 'ide') {
        const tujuanBuang = new URL('../bahan/dibuang/', import.meta.url);
        await mkdir(tujuanBuang, { recursive: true });
        await rename(folder(item), new URL(`konten-${item.id.slice(0, 8)}/`, tujuanBuang)).catch(e => console.log(`Folder belum bisa dipindah: ${e.message}`));
      }
    }
    else if (b.action === 'setuju' && item.stage === 'setujui') { item.stage = 'produksi'; await save(); mulaiProduksi(item); }
    else if (b.action === 'setuju-video' && item.stage === 'tonton') { item.stage = 'ratna'; next = ['ratna']; }
    else if (['suara', 'gambar', 'rakit', 'naskah'].includes(b.action) && item.stage === 'tonton') {
      if (produksiJalan) throw new Error('Tim produksi masih sibuk. Coba lagi sebentar.');
      item.video = false;
      if (b.action === 'suara') { delete item.audio; item.gayaSuara = note; }
      if (b.action === 'gambar') { delete item.gambar; item.catatanGambar = note; }
      if (b.action === 'naskah') {
        delete item.audio; delete item.gambar;
        item.stage = 'bayu'; item.revisi = note; next = ['bayu'];
      } else { item.stage = 'produksi'; await save(); mulaiProduksi(item); }
    }
    else if (b.action === 'revisi' && item.stage === 'setujui') { item.stage = 'bayu'; item.revisi = note; next = ['bayu']; }
    else if (b.action === 'unggah' && item.stage === 'unggah') item.stage = 'menunggu-angka';
    else if (b.action === 'jadwal' && item.stage === 'unggah') {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.tanggal)) throw new Error('Isi tanggal dan jam unggah.');
      item.tanggal = b.tanggal; item.diingatkan = false;
    }
    else if (b.action === 'angka' && ['menunggu-angka', 'selesai'].includes(item.stage)) {
      for (const k of ['views', 'likes', 'followers']) {
        const n = Number(b[k]);
        if (b[k] === '' || b[k] === undefined || !Number.isInteger(n) || n < 0) throw new Error('Isi ketiga angka dengan benar.');
        item[k] = n;
      }
      item.riwayat = [...(item.riwayat || []), { waktu: wib(), views: item.views, likes: item.likes, followers: item.followers }];
      if (item.stage === 'menunggu-angka') { item.stage = 'damar'; next = ['damar']; }
    } else throw new Error('Langkah tidak berlaku. Tutup lalu buka lagi.');
    await save();
    // lanjut otomatis; kalau gagal, tombol Kerjakan tugas bisa dipakai lagi
    for (const agent of next || []) await work(agent, '', item.id);
  } else throw new Error('Alamat tidak dikenal.');
  await save();
}

function report() {
  const at = (...s) => db.items.filter(i => s.includes(i.stage));
  const row = (stages, label, wait) => {
    const list = at(...stages);
    return { ringkasan: `${label}: ${list.length}`, menunggu: wait ? list.slice(0, 3).map(i => `${wait}: ${i.topic}`) : [] };
  };
  return {
    sari: row(['ide', 'diskusi', 'setujui', 'produksi', 'tonton', 'unggah', 'menunggu-angka'], 'Keputusan Anda'),
    wulan: row(['ide', 'diskusi'], 'Ide dan diskusi', 'Bahas'),
    bayu: row(['bayu', 'setujui'], 'Naskah', 'Cek'),
    jati: row(['produksi'], 'Antrean audio'),
    tari: row(['produksi'], 'Antrean ilustrasi'),
    udin: row(['produksi', 'tonton'], 'Antrean video'),
    ratna: row(['unggah'], 'Siap unggah', 'Unggah'),
    damar: row(['menunggu-angka'], 'Menunggu angka', 'Isi angka')
  };
}

function schedule() {
  const now = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' }).format(new Date());
  const [day, hm] = now.split(' ');
  const mins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  for (const i of db.items.filter(i => i.stage === 'unggah' && !i.diingatkan && i.tanggal <= `${day}T${hm}`)) {
    i.diingatkan = true;
    db.chat.ratna = [...(db.chat.ratna || []), { q: 'Pengingat unggah', a: `Waktunya mengunggah: ${i.topic}. Berkas ada di bahan/konten-${i.id.slice(0, 8)}/` }].slice(-10);
    save().then(() => notify('waktunya mengunggah konten.')).catch(e => console.log(e.message));
  }
  // terlewat karena komputer mati? laporan dibuat begitu server hidup lagi
  const slot = slotLaporan(`${day}T${hm}`);
  if (db.laporanSlot !== slot && !busy.has('damar')) {
    db.laporanSlot = slot;
    save().then(laporanDamar).catch(e => console.log(`Laporan Damar: ${e.message}`));
  }
  for (const [time, agent] of JADWAL) {
    const late = mins(hm) - mins(time), id = `${day} ${time}`;
    if (late < 0 || late > 30 || db.ran.includes(id) || busy.has(agent)) continue;
    db.ran = [...db.ran, id].slice(-30);
    save().then(() => work(agent)).catch(e => console.log(`Jadwal ${agent}: ${e.message}`));
  }
}

export default function kantor() {
  return {
    name: 'kantor-mbahmpus',
    configureServer(server) {
      // jadwal otomatis hanya jalan kalau API key terisi
      if (providers().length) {
        const timer = setInterval(schedule, 60000);
        server.httpServer?.on('close', () => clearInterval(timer));
      }
      server.middlewares.use('/video', (req, res) => {
        const item = db.items.find(i => i.video && req.url.split('?')[0] === `/${i.id}.mp4`);
        if (!item) { res.statusCode = 404; return res.end(); }
        res.setHeader('content-type', 'video/mp4');
        createReadStream(new URL(`../hasil/${item.id}.mp4`, import.meta.url)).on('error', () => res.destroy()).pipe(res);
      });
      server.middlewares.use('/api', async (req, res) => {
        const send = (code, data) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
        try {
          if (req.method === 'POST') {
            if (!req.headers['content-type']?.startsWith('application/json')) return send(415, { error: 'Harus JSON.' });
            let raw = '';
            for await (const c of req) { raw += c; if (raw.length > 20000) return send(413, { error: 'Terlalu besar.' }); }
            await handle(req.url, JSON.parse(raw));
          }
          send(200, { items: db.items, chat: db.chat, laporan: report(), sibuk: [...busy], ai: Boolean(providers().length) });
        } catch (e) { send(400, { error: e.message }); }
      });
    }
  };
}