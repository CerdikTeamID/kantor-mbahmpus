/**
 * ✏️ UBAH DI SINI: nama kantor, ruangan, agen, jadwal, dan data contoh.
 * Semua yang tampil di kantor diambil dari file ini. Nama dan angka di bawah fiktif.
 */

import laporanAgen from './laporan.json';
import type { GayaId } from './gaya/daftar';

export const KANTOR = {
  nama: 'Kantor Mbah Mpus',
  /** Baris kecil di bawah nama (mis. nama perusahaan). */
  subjudul: '@mbahmpus.tarot',
};

/**
 * Gaya 3D kantor (lihat README, "Ganti gaya 3D"): 'asli' | 'clay' | 'felt' | 'voxel' | 'vinyl' | 'diorama' | 'kayu' |
 * 'stickman' | 'pulau' | 'toko' | 'menara' | 'taman' | 'gedung30' | 'hologram' | 'angkringan' | 'pecellele' | 'bakso'. Bisa ditimpa lewat ?gaya=<id> atau pemilih di layar.
 */
export const GAYA: GayaId = 'angkringan';
/** Tombol pemilih gaya di pojok kanan bawah. false = sembunyikan (mis. untuk video final). */
export const TAMPIL_PEMILIH_GAYA = true;

/** Tiga ruangan dari kiri ke kanan. Lebarnya ikut `x0`–`x1` (meter), lantainya `warna`, karpetnya `karpet`. */
export const RUANGAN = [
  { key: 'bizdev', label: 'Ruang Rencana', x0: -7, x1: -1.8, warna: '#e9d9c4', karpet: '#e4572e' },
  { key: 'keuangan', label: 'Arsip & Data', x0: -1.8, x1: 2, warna: '#efe3cf', karpet: '#f2b134' },
  { key: 'studio', label: 'Studio', x0: 2, x1: 7, warna: '#e3d6c6', karpet: '#3a86ff' },
] as const;
export type RoomKey = (typeof RUANGAN)[number]['key'];

export interface Agen {
  key: string;
  nama: string;
  /** Tugasnya, satu baris. */
  tugas: string;
  ruang: RoomKey;
  /** Warna baju. */
  warna: string;
  /** Posisi meja (x kiri–kanan −7…7, z belakang–depan −3…3). */
  x: number;
  z: number;
}

/** Karyawan kantor. */
export const AGEN: Agen[] = [
  { key: 'sari', nama: 'Sari', tugas: 'Asisten pribadi', ruang: 'bizdev', warna: '#e4572e', x: -5.2, z: -1.4 },
  { key: 'wulan', nama: 'Wulan', tugas: 'Perencana konten', ruang: 'bizdev', warna: '#2a9d8f', x: -3.2, z: -1.4 },
  { key: 'bayu', nama: 'Bayu', tugas: 'Penulis naskah', ruang: 'studio', warna: '#8e6bd8', x: 3.6, z: -1.2 },
  { key: 'jati', nama: 'Jati', tugas: 'Pengisi suara', ruang: 'studio', warna: '#3a86ff', x: 5.4, z: 0.8 },
  { key: 'tari', nama: 'Tari', tugas: 'Ilustrator', ruang: 'studio', warna: '#06d6a0', x: 5.4, z: -1.4 },
  { key: 'udin', nama: 'Udin', tugas: 'Perakit video', ruang: 'studio', warna: '#fb8500', x: 3.6, z: 1.3 },
  { key: 'ratna', nama: 'Ratna', tugas: 'Admin konten', ruang: 'keuangan', warna: '#f2b134', x: -0.8, z: -0.6 },
  { key: 'damar', nama: 'Damar', tugas: 'Analis hasil', ruang: 'keuangan', warna: '#ff5d8f', x: 1.0, z: 1.1 },
];

export type Aktivitas = 'kerja' | 'laporan' | 'belajar';

/** Jadwal kerja (WIB). `agen: '*'` = semua agen. `hari` 1 = Senin … 7 = Minggu. `menit` = lama tampil. */
export const JADWAL: { agen: string[] | '*'; mulai: string; menit: number; hari: number[]; aktivitas: Aktivitas; label: string }[] = [
  { agen: ['sari'], mulai: '07:30', menit: 30, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'kerja', label: 'menyusun agenda hari ini…' },
  { agen: ['wulan'], mulai: '08:00', menit: 30, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'kerja', label: 'mencari ide dan menyusun kalender…' },
  { agen: ['bayu'], mulai: '09:00', menit: 30, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'kerja', label: 'menulis naskah…' },
  { agen: ['jati'], mulai: '10:30', menit: 30, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'kerja', label: 'menyiapkan suara…' },
  { agen: ['ratna'], mulai: '13:00', menit: 30, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'kerja', label: 'menata jadwal dan arsip…' },
  { agen: ['damar'], mulai: '15:00', menit: 30, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'kerja', label: 'membaca views, likes, follower…' },
  { agen: ['sari'], mulai: '16:00', menit: 15, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'kerja', label: 'merangkum hasil hari ini…' },
  { agen: '*', mulai: '16:15', menit: 20, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'laporan', label: 'menulis laporan harian…' },
  { agen: '*', mulai: '20:00', menit: 60, hari: [1, 2, 3, 4, 5, 6, 7], aktivitas: 'belajar', label: 'belajar malam…' },
];

/** Jam kantor: di luar jadwal, agen "siap menerima perintah" (atau ngopi, lihat papan, ngobrol). */
export const JAM_KANTOR = { buka: '07:30', tutup: '18:00' };

export interface Laporan {
  /** Ringkasan hari ini (gelembung di atas kepala). */
  ringkasan?: string;
  /** Butir yang menunggu keputusanmu (tanda "!" dan Mission Board). */
  menunggu?: string[];
  /** Butir mendesak (mejanya berkedip). */
  mendesak?: string[];
  /** Angka hari ini (Mission Board). Jangan isi nominal uang kalau videonya mau dibagikan. */
  angka?: { label: string; nilai: string }[];
}

/**
 * Laporan hari ini per agen. Ini data contoh; untuk data asli, isi dari API/JSON agenmu (lihat README, "Sambungkan agen
 * asli").
 */
export const LAPORAN: Record<string, Laporan> = laporanAgen;

/** Timelapse: satu hari dalam tiga babak (detik = lama tiap babak di video). */
export const BABAK = [
  { dari: '07:28', sampai: '08:44', detik: 20, judul: 'Pagi · ide & naskah' },
  { dari: '15:55', sampai: '16:35', detik: 20, judul: 'Sore · laporan harian' },
  { dari: '19:52', sampai: '20:26', detik: 20, judul: 'Malam · belajar' },
];