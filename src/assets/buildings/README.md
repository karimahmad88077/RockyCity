# Model Gedung GLB

Letakkan semua file gedung atau bangunan berformat `.glb` di folder ini:

```text
src/assets/buildings/
├── bread.glb
├── gedung-2.glb
├── ...
├── polici.glb
├── rumah.glb
├── rumah1.glb
└── seismicoffice.glb
```

Tidak perlu mendaftarkan nama file di kode. Semua file `.glb` dalam folder ini
akan ditemukan dan dimuat otomatis berdasarkan urutan nama file.

Sistem akan otomatis:

- memuat setiap file satu kali sebagai prototipe;
- memperlakukan file yang namanya diawali `rumah` sebagai model hunian;
- memperlakukan semua file lainnya (termasuk toko, kantor, dan layanan publik)
  sebagai bangunan komersial/layanan dan membuat tiga klon untuk setiap file;
- membuat delapan klon untuk masing-masing `rumah.glb` dan `rumah1.glb`;
- menyusun setiap model rumah menjadi empat pasangan pada baris vertikal;
- memberi jarak 6 unit (setengah lebar jalan utama) setelah setiap pasangan;
- membuat baris `rumah.glb` dan `rumah1.glb` saling berhadapan;
- meratakan koridor kompleks supaya bangunan kiri dan kanan sejajar;
- menyediakan jalan akses bertrotoar dari jalan utama ke tengah kompleks;
- menyeragamkan footprint menjadi sekitar 11 unit dunia;
- memusatkan model dan mendudukkannya di permukaan tanah;
- mengaktifkan bayangan; dan
- membuat collider berdasarkan ukuran setiap instance model.

Tidak ada nama file yang perlu ditambahkan ke `Buildings.js`. Ketika file baru
ditambahkan atau dihapus, distribusi seluruh gedung akan disusun ulang otomatis
pada saat aplikasi dibangun/dijalankan kembali.

## Catatan ekspor

- Gunakan format biner `.glb`, bukan `.gltf` terpisah.
- Sebaiknya apply transform sebelum ekspor dari Blender.
- Arah depan model sebaiknya menghadap sumbu `+Z`.
- Beri nama file dengan jelas karena nama file menjadi nama objek di scene.