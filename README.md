# Toastic — Roti Bakar Brioche PO H-1

Website demo produk single-scroll untuk **Toastic** (*Roti Bakar Kekinian & Praktis*) yang menampilkan tiga varian utama (**Egg Beef**, **Keju Melted**, **Choco Melted**) dengan animasi urai lapisan (*exploded view*) mengikuti guliran halaman serta efek sorot *real-shape glow* pada tiap bahan.

## Fitur Utama
- **Single-scroll exploded view** berbasis sprite WebP 16-frame ringan (~185 KB/varian).
- **Sorot glow bentuk asli (*real-shape WebP cutout*)** saat kursor mendekati atau menyentuh lapisan bahan, lengkap dengan garis kalibrasi 1px dan penjelasan resep dapur.
- **100% statis & siap GitHub Pages** (seluruh path relatif, termasuk `.nojekyll`, total ~2,4 MB).

## Cara Mengaktifkan GitHub Pages
1. Buat repository publik baru di GitHub (misalnya `toastic`).
2. Hubungkan dan push branch `main`:
   ```bash
   git remote add origin https://github.com/<USERNAME>/<NAMA-REPO>.git
   git push -u origin main
   ```
3. Buka **Settings → Pages → Build and deployment → Source: Deploy from a branch**, pilih branch **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
