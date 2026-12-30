# Animal Math Race - Netlify multiplayer

## Deploy
1. Upload SELURUH isi folder proyek ke root repository GitHub, bukan hanya folder `public`.
2. Di Netlify pilih Add new project > Import existing project > GitHub, lalu pilih repository.
3. Build command: `npm install`; Publish directory: `public` (diatur di netlify.toml).
4. Setelah deploy, buka URL Netlify dari HP/laptop berbeda. Buat Room, salin kode, lalu Gabung Room.
5. Host menekan Mulai Balapan.

Backend tersedia di `netlify/functions/game.mjs`; URL `/api/game` diteruskan melalui `netlify.toml`.

**Penting:** Ini prototipe. Netlify Blobs bukan database transaksional; jawaban bersamaan dapat saling menimpa. Untuk multiplayer produksi gunakan database transaksional (mis. Netlify DB). Belum diuji langsung pada deployment Netlify. Jangan membagikan token sesi.
