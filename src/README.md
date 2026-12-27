# Personal Design Tool
Jalankan: `npm install` lalu `npm run dev`. Data autosave bisa hilang kalau data browser dihapus, jadi pakai "Simpan file" untuk backup.

Pintasan: Ctrl+Z / Ctrl+Shift+Z, Ctrl+D, Ctrl+C/X/V, Ctrl+A, Esc, Shift+H / Shift+V = flip, Ctrl+G / Ctrl+Shift+G = group/ungroup, Alt+drag = tanpa snap, Shift+klik = multi-select, Delete, panah (Shift = 10px), Spasi+drag = geser, scroll = zoom, Shift saat resize/rotasi = proporsional/snap.

## Pustaka Elemen
Gambar yang disimpan di pustaka tetap ada di browser ini dan bisa dipakai di semua desain. Tidak ikut di file "Simpan file" kecuali sudah ditaruh di kanvas.

## Proyek
Tiap desain punya slot sendiri (tombol "Proyek"). "Buka" file dan "Proyek baru" tidak menimpa proyek lain. Jangan buka proyek yang sama di dua tab.

## Struktur kode
`state` (keadaan), `model` (tipe data), `render` (gambar), `view`, `pointer`, `panel`, `edit` (operasi objek), `files` (impor/export), `session` (proyek & autosave), `projects`, `library`, `io`, `export`, `pdf`; `main` hanya menyambungkan tombol dan pintasan.

## Buka di HP
HP dan laptop satu Wi-Fi, jalankan `npm run hp`, buka alamat "Network" di HP. Data HP terpisah dari laptop; pindahkan lewat "Simpan file" dan "Buka". Cubit = zoom/geser, tombol "Menu" = klik kanan.

## Online (GitHub Pages)
Push folder ini ke repo GitHub (branch `main`), lalu Settings > Pages > Source: GitHub Actions. Setiap push otomatis diperbarui.

## Uji
Sekali saja: `npx playwright install chromium`. Lalu `npm test`.

## Status
- Ada: PWA offline, jarak huruf, huruf besar, garis putus, seret layer, panah, gambar bebas, ruler, menu klik kanan, sentuh di HP, filter gambar, blend mode, export WebP + skala 1x–3x + kualitas + semua artboard, text box (word wrap), flip, distribute, drag-and-drop gambar, objek dasar, bentuk, pen tool + edit titik bezier (Shift+klik titik: halus, Alt+klik: hapus), crop/masker gambar, transform, multi-select, group, layer, alignment, snap, grid, guide, satuan px/mm/cm (300 dpi), artboard, teks + import font, efek, version history, export PNG/JPG/SVG/PDF, autosave, backup JSON.
- PDF vektor: blur dan bayangan tidak ikut; font impor hanya TTF.
