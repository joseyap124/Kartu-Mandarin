// Themes of the graded readings, in the order they are listed. Each reading names one by its key
// in the "@" line of scripts/readings/hsk*.txt (field `tg` in web/readings.json).
export const THEMES = [
  ['keluarga', 'Keluarga dan teman'],
  ['harian', 'Kegiatan sehari-hari'],
  ['makanan', 'Makanan dan minuman'],
  ['jalan', 'Perjalanan dan arah'],
  ['sekolah', 'Sekolah dan belajar'],
  ['kerja', 'Pekerjaan'],
  ['tekno', 'Teknologi'],
  ['budaya', 'Budaya dan sejarah'],
  ['alam', 'Alam dan lingkungan'],
  ['renungan', 'Renungan hidup'],
];

/** Readings grouped by theme, easiest first within a theme: [[key, label, [reading, ...]], ...]. */
export const byTheme = (all) => THEMES
  .map(([k, label]) => [k, label, all.filter((p) => p.tg === k).sort((a, b) => a.lv - b.lv || a.id.localeCompare(b.id))])
  .filter(([, , list]) => list.length);
