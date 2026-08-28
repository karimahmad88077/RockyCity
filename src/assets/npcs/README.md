# Model Karakter NPC (`.glb`)

Letakkan model karakter NPC berformat GLB di folder ini. Model dimuat otomatis
oleh `src/characters/NPC.js`, sehingga tidak perlu diimpor satu per satu.

File yang tersedia sudah dipetakan melalui properti `modelFile` di
`src/characters/NPCData.js`:

```text
Pak Rudi   (baker)          -> BakeryNPC.glb
Ibu Sari   (teacher)        -> npc1-download.glb
Pak Andi   (police)         -> polis.glb
Mbak Bunga (florist)        -> mbak-yeyen.glb
Mas Budi   (musician)       -> npc4-download.glb
Nenek Tini (grandma)        -> nenek.glb
Pak Wali   (mayor)          -> xealist.glb
Kak Dina   (shopkeeper)     -> npc5.glb
Pak Bagas  (police-patrol)  -> polisi1.glb
Bu Mira    (police-traffic) -> polisi2.glb
Mas Toni   (mechanic)       -> npc6-download.glb
```

Karakter prosedural lama sudah dihapus. Jika sebuah GLB belum ada, identitas,
posisi, label nama, ikon, dialog, interaksi, navigasi, dan fungsi quest NPC
tetap aktif agar alur permainan tidak terputus.

## Nama bone dan animasi prosedural

`src/characters/NPCAnimator.js` mencari bone lewat daftar alias. Perlu diingat
bahwa **GLTFLoader membuang titik dari nama node**, jadi bone `UpperArm.L` di
Blender terbaca `UpperArmL` saat runtime. Pencocokan alias sudah menormalkan
nama (huruf kecil, tanpa pemisah) dan mengabaikan sufiks angka Blender
(`ShinL001`), sehingga rig Quaternius, rig `polis.glb`, dan rig `npc5.glb`
semuanya terpetakan tanpa perlu mengubah file GLB.

Kalau NPC baru berdiri kaku, kemungkinan besar nama bone-nya belum ada di
`BONE_ALIASES` — tambahkan satu alias baru di sana, bukan mengekspor ulang model.

## Rekomendasi ekspor

- Gunakan satu file biner `.glb` per karakter.
- Apply transform sebelum ekspor dari Blender.
- Arahkan wajah model ke sumbu `+Z`.
- Ukuran dinormalisasi otomatis menjadi tinggi sekitar 1,8 unit.
- Animasi pertama di file akan dimainkan otomatis jika tersedia.

Penyesuaian opsional di data NPC:

```js
modelFile: 'nama-model.glb',
modelHeight: 1.8,
modelScale: 1,
modelRotationY: Math.PI
```