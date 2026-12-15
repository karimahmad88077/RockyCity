/**
 * PUSAT PENGATURAN NPC
 * Ubah nama, peran, warna, atau masukkan model 3D kustom Anda di sini!
 *
 * POSISI TETAP (opsional)
 * ------------------------------------------------------------
 * Secara default NPCManager mengacak posisi NPC di sekitar jalan. Tiga NPC
 * di bawah ini punya "rumah" sendiri sehingga posisinya dipatok:
 *
 *   position   { x, z }  koordinat dunia; melewati seluruh logika acak.
 *   rotationY  radian    arah pandang; 0 = menghadap +Z (ke jalan utama).
 *   yOffset    unit      ditambahkan ke tinggi permukaan, dipakai NPC yang
 *                        modelnya berpose duduk agar menempel pada dudukan.
 *   staticPose boolean   mematikan goyangan idle (untuk NPC yang duduk).
 */
import { GRANDMA_BENCH } from '../world/Props.js';

export const NPC_LIST = [
  {
    id: 'baker',
    name: 'Pak Rudi',
    role: 'baker',


    dialogue: [
      {
        speaker: 'npc',
        text:  'Welcome Rocky!'
      },

      {
        speaker: 'rocky',
        text: 'Hello, woahhh sir, this bakery aroma makes me hungry'
      },

      {
        speaker: 'npc',
        text: 'yeah of course hahaha, if you want to come back after your delivery, I will prepare a warm bread for you'
      },
    ],

    // Berdiri di depan toko roti. bread.glb ada di x=-56, z=-46 dengan
    // footprint 18 sehingga dinding depannya di z=-41,3. Collider gedung
    // melingkupi seluruh footprint (radius 10,16), jadi Rocky paling dekat
    // hanya bisa sampai z=-35,24 (radius + 0,6 radius pemain). Dari sana ke
    // titik ini jaraknya 2,76 — masih di dalam radius interaksi 3,5 — dan NPC
    // tetap 3,3 unit di depan dinding, bukan menempel di dalam gedung.
    position: { x: -56, z: -38 },
    rotationY: 0,
    spawnArea: 'city',
    theta: 0.8,
    phi: 1.2,
    bodyColor: 0xf5e6d3,
    outfitColor: 0xffffff,
    accessory: 'chefHat',
    modelFile: 'BakeryNPC.glb'
  },
  {
    id: 'teacher',
    name: 'Ibu Sari',
    role: 'teacher',

    dialogue: [
      {
        speaker: 'npc',
        text:  'Good morning Rocky!'
      },
      {
        speaker: 'rocky',
        text: 'Good morning Teacher, i hope you have a nice day teacher'
      },
      {
        speaker: 'npc',
        text: 'Thank you Rocky, I hope you have a nice day too'
      },
      {
        speaker: 'rocky',
        text: 'Thanks Teacher, Can i help u?'
      },
      {
        speaker: 'npc',
        text:' No, Rocky, you just need to focus on your delivery, I will handle the class'
      },
    ],

    spawnArea: 'city',
    theta: 1.5,
    phi: 0.9,
    bodyColor: 0xffd5b8,
    outfitColor: 0x8b4513,
    accessory: 'glasses',
    modelFile: 'npc1-download.glb'
  },
  {
    id: 'florist',
    name: 'Mbak Bunga',
    role: 'florist',
    greeting: 'Bunga-bunga di taman sedang mekar indah sekali hari ini!',
    rockyReply: 'Aku melihatnya, Mbak Bunga. Warna-warni bunganya membuat kota terasa lebih ceria.',
    followUp: 'Terima kasih, Rocky! Sapaan ramahmu juga membuat hari ini makin cerah.',
    spawnArea: 'city',
    theta: 3.1,
    phi: 1.1,
    bodyColor: 0xffd5b8,
    outfitColor: 0x4caf50,
    accessory: 'flowerHat',
    modelFile: 'mbak-yeyen.glb'
  },
  {
    id: 'musician',
    name: 'Mas Budi',
    role: 'musician',
    greeting: 'Nada melodi angin di bukit ini selalu memberi inspirasi lagu baru.',
    rockyReply: 'Kalau lagunya sudah jadi, aku ingin mendengarnya saat beristirahat dari mengantar paket.',
    followUp: 'Tentu! Lain kali akan kumainkan lagu perjalanan khusus untukmu.',
    spawnArea: 'outskirts',
    theta: 4.0,
    phi: 1.3,
    bodyColor: 0xd4a76a,
    outfitColor: 0xe91e63,
    accessory: 'headphones',
    modelFile: 'npc4-download.glb'
  },
  {
    id: 'grandma',
    name: 'Nenek Tini',
    role: 'grandma',
    greeting: 'Terima kasih sudah mampir nak. Hati-hati di jalan ya.',
    rockyReply: 'Sama-sama, Nek Tini. Nenek juga jaga kesehatan, ya!',
    followUp: 'Anak baik. Semoga semua kirimanmu sampai dengan selamat.',
    // Duduk di bangku trotoar sisi utara jalan utama (x=-110). Bangkunya kini
    // berukuran sama dengan seluruh bangku kota (PROP_SCALE penuh), jadi
    // posisi & tinggi duduk nenek yang menyesuaikan diri. Seluruh angka
    // diturunkan dari geometri bangku di GRANDMA_BENCH (Props.js) — jangan
    // menuliskannya ulang di sini. `rotationY: Math.PI` menyamakan arah hadap
    // nenek dengan arah dudukan bangku (menghadap -Z, ke arah jalan).
    position: { x: GRANDMA_BENCH.x, z: GRANDMA_BENCH.npcZ },
    rotationY: GRANDMA_BENCH.rotation,
    yOffset: GRANDMA_BENCH.npcYOffset,
    staticPose: true,
    spawnArea: 'outskirts',
    theta: 4.8,
    phi: 0.8,
    bodyColor: 0xffd5b8,
    outfitColor: 0x9c27b0,
    accessory: 'grandmaShawl',
    modelFile: 'nenek.glb'
  },
  {
    id: 'shopkeeper',
    name: 'Kak Dina',
    role: 'shopkeeper',
    greeting: 'Halo! Butuh perlengkapan atau suvenir khas kota?',
    rockyReply: 'Belum sekarang, Kak Dina. Tapi aku akan mampir setelah rute pengantaranku selesai.',
    followUp: 'Baiklah! Tokoku selalu terbuka untuk kurir andalan kota.',
    spawnArea: 'city',
    theta: 0.3,
    phi: 1.5,
    bodyColor: 0xffd5b8,
    outfitColor: 0x795548,
    accessory: 'apron',
    modelFile: 'npc5.glb'
  },
  {
    id: 'police-patrol',
    name: 'Pak Bagas',
    role: 'police',
    greeting: 'Aku sedang patroli keliling kota. Kalau lihat hal mencurigakan, panggil aku ya!',
    rockyReply: 'Siap, Pak Bagas! Aku juga akan hati-hati saat menyeberang jalan.',
    followUp: 'Bagus. Kurir yang tertib itu contoh baik untuk semua warga.',
    spawnArea: 'city',
    theta: 1.1,
    phi: 1.35,
    bodyColor: 0xffd5b8,
    outfitColor: 0x283593,
    accessory: 'policeCap',
    modelFile: 'polisi1.glb'
  },
  {
    id: 'mechanic',
    name: 'Mas Toni',
    role: 'mechanic',
    greeting: 'Mesin kendaraan kota ini semua aku yang rawat, termasuk sepeda kurir!',
    rockyReply: 'Kalau begitu aku tahu harus ke siapa saat rodaku berbunyi aneh.',
    followUp: 'Datang saja kapan pun. Untuk kurir andalan kota, servisnya kuprioritaskan.',
    spawnArea: 'outskirts',
    theta: 3.7,
    phi: 1.15,
    bodyColor: 0xd4a76a,
    outfitColor: 0x546e7a,
    accessory: 'toolBelt',
    modelFile: 'npc6-download.glb'
  }
];