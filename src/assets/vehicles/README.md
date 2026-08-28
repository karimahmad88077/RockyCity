# Model Kendaraan Eksternal

Semua file di folder ini didaftarkan di `VEHICLE_TYPES` pada bagian atas
`src/world/Props.js`:

```
sedan.glb        -> 'sedan'  (panjang 4.4, collider 2.2)
Taxi.glb         -> 'taxi'   (panjang 4.4, collider 2.2)
Bus.glb          -> 'bus'    (panjang 8.5, collider 4.2)
policemobile.glb -> 'police' (panjang 4.4, collider 2.2)
```

Format yang didukung: `.glb` (disarankan, satu file) atau `.gltf`
(kalau `.gltf`, file `.bin` dan tekstur pendukungnya harus ikut
diletakkan di folder ini juga).

Ukuran, posisi pivot, dan orientasi tidak perlu disesuaikan manual —
`src/world/Props.js` otomatis:

- menskalakan model sehingga panjangnya sama dengan `length` di entri
  `VEHICLE_TYPES`,
- memusatkannya pada sumbu X/Z lalu mendudukkannya di atas permukaan aspal,
- memutar 90° bila badan mobil menghadap sumbu Z, supaya sejajar jalan.

## Menambah kendaraan baru

1. Salin file `.glb` ke folder ini.
2. Tambahkan `import` URL di bagian atas `src/world/Props.js`.
3. Tambahkan satu entri `{ name, url, length, radius }` ke `VEHICLE_TYPES`.
4. Kalau kendaraan itu ingin muncul di jalan, masukkan indeksnya ke
   `VEHICLE_SLOT_ASSIGNMENT` — array itu menentukan slot parkir mana memakai
   tipe apa dan polanya diulang sepanjang jalan.
