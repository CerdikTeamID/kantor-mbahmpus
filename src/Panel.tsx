// Template oleh Maliki Saputra (@malikisaputra) — https://malikisaputra.biz.id
import { useEffect, useState } from 'react';

type Item = Record<string, string> & { id: string; topic: string; stage: string; diskusi?: { dari: string; isi: string }[] };
type State = { items: Item[]; chat: Record<string, { q: string; a: string }[]>; ai: boolean };
const OWNER: Record<string, string> = { ide: 'wulan', diskusi: 'wulan', bayu: 'bayu', setujui: 'bayu', produksi: 'udin', tonton: 'udin', ratna: 'ratna', unggah: 'ratna', 'menunggu-angka': 'damar', damar: 'damar', selesai: 'damar' };
const field = { width: '100%', boxSizing: 'border-box', font: 'inherit' } as const;

function cover(title: string) {
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 });
  const g = c.getContext('2d')!;
  g.fillStyle = '#231b45';
  g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = '#f2b63d';
  g.textAlign = 'center';
  g.font = 'bold 84px Georgia';
  let line = '';
  let y = 700;
  for (const word of title.split(' ')) {
    if (line && g.measureText(`${line} ${word}`).width > 900) {
      g.fillText(line, 540, y);
      y += 110;
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  g.fillText(line, 540, y);
  g.font = '48px Georgia';
  g.fillText('@mbahmpus.tarot', 540, 1600);
  Object.assign(document.createElement('a'), { href: c.toDataURL('image/png'), download: 'cover.png' }).click();
}

export default function Panel({ agent }: { agent: string }) {
  const [s, setS] = useState<State | null>(null);
  const [text, setText] = useState('');
  const [num, setNum] = useState<Record<string, string>>({});
  const [hapus, setHapus] = useState('');
  const [tgl, setTgl] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const call = async (path: string, body?: object) => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(`/api${path}`, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) setError(j.error);
      else {
        setS(j);
        if (body) setText('');
      }
      if (!r.ok && body) setS(await (await fetch('/api/state')).json());
    } catch {
      setError('Server tidak terjangkau. Jalankan npm run dev.');
    }
    setBusy(false);
  };
  useEffect(() => {
    void call('/state');
    // segarkan otomatis supaya progres karyawan langsung terlihat
    const timer = window.setInterval(() => {
      fetch('/api/state').then((r) => r.json()).then(setS).catch(() => {});
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  const items = s?.items.filter((i) => (agent === 'sari' ? ['ide', 'diskusi', 'setujui', 'produksi', 'tonton', 'unggah', 'menunggu-angka'].includes(i.stage) : agent === 'jati' || agent === 'tari' ? i.stage === 'produksi' : OWNER[i.stage] === agent)) ?? [];
  const btn = (label: string, id: string, action: string, extra: object = {}) => (
    <button type="button" disabled={busy} onClick={() => call('/putuskan', { id, action, text, ...extra })}>
      {label}
    </button>
  );

  return (
    <div>
      {s && !s.ai && <p className="ko-sheet-urgent">Mode contoh: API key belum diisi.</p>}
      <textarea aria-label="Perintah" placeholder="Tulis perintah atau catatan revisi" rows={3} style={field} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" disabled={busy || !text.trim()} onClick={() => call('/tanya', { agent, text })}>
        Tanya
      </button>{' '}
      <button type="button" disabled={busy} onClick={() => call('/kerja', { agent, text })}>
        {busy ? 'Menunggu…' : 'Kerjakan tugas'}
      </button>
      {' '}
      <button type="button" disabled={busy} onClick={() => call('/tanya', { agent, text: 'Usulkan satu ide dari bidangmu untuk kita diskusikan.' })}>
        Minta ide
      </button>
      {agent === 'damar' && (
        <button type="button" disabled={busy} onClick={() => call('/laporan', {})}>
          Buat laporan sekarang
        </button>
      )}
      <p role="alert" className="ko-sheet-urgent">{error}</p>
      <div style={{ whiteSpace: 'pre-wrap' }}>
        {s?.chat[agent]?.slice(-3).reverse().map((m, i) => (
          <p key={i} className="ko-sheet-sum">
            <b>{m.q}</b>
            {'\n'}
            {m.a}
          </p>
        ))}
        {items.slice().reverse().slice(0, 10).map((i) => (
          <div key={i.id} style={{ borderTop: '1px solid #ddd', padding: '8px 0' }}>
            <b>{i.topic}</b> <small>({i.stage})</small>
            {i.stage !== 'ide' && (
              <details>
                <summary>Lihat hasil kerja</summary>
                {[i.brief, i.naskah, i.visual, i.jadwal, i.evaluasi].filter(Boolean).join('\n\n')}
              </details>
            )}
            {i.stage === 'tonton' && (
              <div>
                <video controls playsInline style={{ width: '100%' }} src={`/video/${i.id}.mp4?v=${i.vVideo}`} />
                <p>Untuk revisi, tulis catatan di kotak teks lalu pilih bagiannya.</p>
                {btn('Video sudah sesuai', i.id, 'setuju-video')}{' '}
                {btn('Revisi suara', i.id, 'suara')}{' '}
                {btn('Revisi gambar', i.id, 'gambar')}{' '}
                {btn('Revisi naskah', i.id, 'naskah')}{' '}
                {btn('Rakit ulang', i.id, 'rakit')}
              </div>
            )}
            {Boolean(i.video) && i.stage !== 'tonton' && <a href={`/video/${i.id}.mp4`} download>Unduh video</a>}
            {hapus === i.id ? (
              <p>
                Hapus konten ini? {btn('Ya, hapus', i.id, 'buang')}{' '}
                <button type="button" onClick={() => setHapus('')}>
                  Batal
                </button>
              </p>
            ) : (
              <p>
                <button type="button" onClick={() => setHapus(i.id)}>
                  Hapus konten
                </button>
              </p>
            )}
            {i.stage === 'ide' && <p>{btn('Pilih ide ini', i.id, 'pilih')}</p>}
            {i.stage === 'diskusi' && (
              <div>
                {i.diskusi?.map((m, n) => (
                  <p key={n}>
                    <b>{m.dari}:</b> {m.isi}
                  </p>
                ))}
                <button type="button" disabled={busy || !text.trim()} onClick={() => call('/diskusi', { id: i.id, text })}>
                  Balas ke Wulan
                </button>{' '}
                {btn('Setujui hasil diskusi', i.id, 'brief')}
                {busy && <p role="status">Sedang diproses, mohon tunggu…</p>}
                {error && <p className="ko-sheet-urgent">{error}</p>}
              </div>
            )}
            {i.stage === 'setujui' && (
              <p>
                {btn('Setujui', i.id, 'setuju')} {btn('Minta revisi', i.id, 'revisi')}{' '}
                <button type="button" onClick={() => cover(i.topic)}>Unduh cover</button>
              </p>
            )}
            {i.stage === 'unggah' && (
              <p>
                Jadwal: {i.tanggal?.replace('T', ' ') || '-'} WIB
                <br />
                <input type="datetime-local" aria-label="tanggal unggah" style={field} value={tgl[i.id] ?? i.tanggal ?? ''} onChange={(e) => setTgl({ ...tgl, [i.id]: e.target.value })} />
                {btn('Ubah jadwal', i.id, 'jadwal', { tanggal: tgl[i.id] ?? i.tanggal })}{' '}
                {btn('Sudah saya unggah', i.id, 'unggah')}
              </p>
            )}
            {(i.stage === 'menunggu-angka' || (agent === 'damar' && i.stage === 'selesai')) && (
              <p>
                {(['views', 'likes', 'followers'] as const).map((k) => (
                  <input key={k} type="number" min="0" aria-label={k} placeholder={k} style={field} value={num[i.id + k] ?? ''} onChange={(e) => setNum({ ...num, [i.id + k]: e.target.value })} />
                ))}
                {btn('Kirim ke Damar', i.id, 'angka', { views: num[i.id + 'views'] ?? '', likes: num[i.id + 'likes'] ?? '', followers: num[i.id + 'followers'] ?? '' })}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}