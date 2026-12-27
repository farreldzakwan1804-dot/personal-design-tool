# Personal Design Tool
Jalankan: `npm install` lalu `npm run dev`. Data autosave bisa hilang kalau data browser dihapus, jadi pakai "Simpan file" untuk backup.

Pintasan: Ctrl+Z / Ctrl+Shift+Z, Ctrl+D, Ctrl+C/X/V, Ctrl+A, Esc, Ctrl+G / Ctrl+Shift+G = group/ungroup, Alt+drag = tanpa snap, Shift+klik = multi-select, Delete, panah (Shift = 10px), Spasi+drag = geser, scroll = zoom, Shift saat resize/rotasi = proporsional/snap.

## Pustaka Elemen
Gambar yang disimpan di pustaka tetap ada di browser ini dan bisa dipakai di semua desain. Tidak ikut di file "Simpan file" kecuali sudah ditaruh di kanvas.

## Status
- Ada: objek dasar, bentuk, pen tool + edit titik bezier (Shift+klik titik: halus, Alt+klik: hapus), crop/masker gambar, transform, multi-select, group, layer, alignment, snap, grid, guide, satuan px/mm/cm (300 dpi), artboard, teks + import font, efek, version history, export PNG/JPG/SVG/PDF, autosave, backup JSON.
- PDF vektor: blur dan bayangan tidak ikut; font impor hanya TTF.
