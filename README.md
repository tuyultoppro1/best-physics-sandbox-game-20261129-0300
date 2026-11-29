# 🏗️ Runtuh Yard — Sandbox Fisika 2D

[![make.fun](https://make.fun/badge/competition/best-physics-sandbox-game-20261129-0300)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![make.fun entry](https://make.fun/badge/entry/best-physics-sandbox-game-20261129-0300)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![make.fun bounty $100](https://make.fun/badge/bounty/best-physics-sandbox-game-20261129-0300)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

**Runtuh Yard** adalah sandbox fisika 2D original yang jalan offline di desktop browser
dari file statis — tanpa library, tanpa network request. Engine fisikanya ditulis sendiri:
gravitasi, tabrakan kotak-lingkaran (SAT + impuls + gesekan), sendi tali, dan roda yang
menggelinding.

## Cara main

Buka `game/index.html` lewat server statis apa pun (misal `python3 -m http.server` di
folder `game/`), lalu main dengan **keyboard + mouse**:

- **Toolbar bangun (tombol 1–7):** Balok, Kotak, Bola Baja, Roda, Tali, Pegang, Hapus.
- Klik di halaman untuk meletakkan bagian; **roda mouse / Q E** memutar balok sebelum diletakkan.
- **Tali:** klik dua benda (atau tiang) untuk mengikatnya — bangun jembatan gantung!
- **Pegang:** seret benda dengan mouse, terasa berat karena pegas, bukan teleport.
- **P** jeda · **R** ulang level · **M** suara · **Enter** level berikutnya setelah menang.

## Tujuan di luar free play

Ada 4 halaman, masing-masing dengan target dan skor:

1. **Menara Merah** — robohkan semua bata merah dari panggung. Bangun ketapel, gelindingkan bola baja, atau jatuhkan balok dari atas.
2. **Bendera di Bukit** — antar bola baja ke zona bendera hijau di atas bukit dengan membangun tanjakan.
3. **Jembatan Gantung** — seberangi jurang dengan roda: bentangkan jembatan balok, ikat dengan tali ke tiang, lalu gelindingkan rodanya.
4. **Halaman Bebas** — tanpa target, tanpa batas balok. Bangun apa saja, robohkan, bangun lagi.

Skor: 500 poin dasar + bonus waktu + bonus sisa balok. Bangunan bisa roboh dan dibangun ulang untuk hasil lebih baik.

## Yang ada di dalam

- `game/index.html` + `game/style.css` — halaman dan tampilan.
- `game/src/physics.js` — engine fisika: bodi kotak/lingkaran, SAT, impuls, gesekan, tali, partikel debu.
- `game/src/levels.js` — 4 halaman, target, zona bendera, dan aturan menang.
- `game/src/tools.js` — perkakas toolbar: letak, tali, hapus, pegang (pegas).
- `game/src/render.js` — gambar langit, bukit, tanah, material kayu/baja/karet, tali melengkung, bendera.
- `game/src/audio.js` — suara sintetis WebAudio (dentuman, ketukan, jingle menang), tanpa file audio.
- `game/src/main.js` — loop game, input, HUD, skor, dan scene deterministik `?shot=start|play|end&seed=1` untuk screenshot.
- `main.ts` — program hand-in (Node 22 stdlib-only): menyalin `game/` + `screenshots/` dan menulis `dossier.json`.
- `screenshots/` — 3 tangkapan layar asli dari render game di browser.

## Screenshot deterministik

```
http://localhost:8080/?shot=start&seed=1   # struktur awal yang rapi + toolbar
http://localhost:8080/?shot=play&seed=1    # robohan di tengah jalan, puing beterbangan
http://localhost:8080/?shot=end&seed=1     # target tercapai + skor
```

## Lisensi

MIT — lihat `LICENSE`.

---
Mainkan Runtuh Yard dan bangun menaramu sendiri: [https://make.fun/r/c857atj8](https://make.fun/r/c857atj8)
