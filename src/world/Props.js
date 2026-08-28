import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getSideClusterLayout } from './Buildings.js';
import sedanModelUrl from '../assets/vehicles/sedan.glb?url';
import taxiModelUrl from '../assets/vehicles/Taxi.glb?url';
import busModelUrl from '../assets/vehicles/Bus.glb?url';
import policeCarModelUrl from '../assets/vehicles/policemobile.glb?url';

const PROP_SCALE = 1.75;

// ============================================================
// KENDARAAN — MODEL EKSTERNAL
// ============================================================
// Semua file .glb di src/assets/vehicles/ didaftarkan di sini.
// `length` = panjang badan kendaraan dalam unit dunia; model akan
// diskalakan otomatis ke ukuran ini, jadi ukuran asli file tidak
// perlu dipikirkan. `radius` = collider (sudah unit dunia).
//
// Menambah kendaraan baru: copy .glb ke src/assets/vehicles/ lalu
// tambahkan satu entri di array ini.
const VEHICLE_TYPES = [
  { name: 'sedan', url: sedanModelUrl, length: 4.4, radius: 2.2 },
  { name: 'taxi', url: taxiModelUrl, length: 4.4, radius: 2.2 },
  { name: 'bus', url: busModelUrl, length: 8.5, radius: 4.2 },
  // policemobile.glb aslinya 1,78 x 1,24 x 3,73 (badan memanjang ke Z, jadi
  // normalizeVehicleModel memutarnya 90°). Diskalakan ke 4,4 unit seperti sedan
  // dan taxi supaya lebarnya jadi ~2,1 — sebanding dengan mobil kota lainnya.
  { name: 'police', url: policeCarModelUrl, length: 4.4, radius: 2.2 }
];

// Slot parkir mana memakai kendaraan apa (indeks ke VEHICLE_TYPES).
// Kalau daftarnya lebih pendek dari jumlah slot, polanya diulang.
// Mobil polisi (indeks 3) dipakai jarang — satu per putaran pola — supaya
// terasa sebagai patroli, bukan konvoi.
const VEHICLE_SLOT_ASSIGNMENT = [0, 1, 0, 2, 3, 1, 0, 1, 2];

// Semua slot parkir berada di badan jalan utama, dan aspal itu sendiri
// adalah balok setinggi Roads.roadHeight di atas permukaan tanah. Tanpa
// kompensasi ini kendaraan didudukkan di tanah sehingga bannya tampak
// tenggelam ke dalam aspal. VEHICLE_CLEARANCE memberi sedikit jarak
// ekstra agar ban terlihat menapak, bukan menyatu dengan jalan.
const ROAD_SURFACE_HEIGHT = 0.16;
const VEHICLE_CLEARANCE = 0.06;
const VEHICLE_Y_OFFSET = ROAD_SURFACE_HEIGHT + VEHICLE_CLEARANCE;


const MAIN_SIDEWALK_OUTER = 11.5;

const MAIN_FURNITURE_Z = 10.5;
const MAIN_X_LIMIT = 326;
const MAIN_SLOT_SPACING = 8;

// Jalan cabang
const BRANCH_FURNITURE_OFFSET = 6.4;
const BRANCH_SLOT_SPACING = 12;

// Sumbu jalan cabang (identik dengan Roads.js & Buildings.js).
const BRANCHES = [
  { x: -314, endZ: -46 },
  { x: -278, endZ: 48 },
  { x: -238, endZ: -42 },
  { x: -196, endZ: 48 },
  { x: -160, endZ: -42 },
  { x: -124, endZ: -46 },
  { x: -92, endZ: 44 },
  { x: -56, endZ: -34 },
  { x: -18, endZ: 34 },
  { x: 0, endZ: 180 },
  { x: 22, endZ: -30 },
  { x: 58, endZ: 32 },
  { x: 98, endZ: -44 },
  { x: 132, endZ: 46 },
  { x: 168, endZ: -44 },
  { x: 204, endZ: 58, landmarkAccess: true },
  { x: 242, endZ: -44 },
  { x: 280, endZ: 46 },
  { x: 316, endZ: -48 }
];

const TRAFFIC_MIN_X = -328;
const TRAFFIC_MAX_X = 328;
const TRAFFIC_LANE_Z = 3.2;
const TRAFFIC_SPEED = [9, 11.5, 13, 10, 12.5, 8.5, 11, 13.5];

const BRANCH_CLEARANCE = 9;

const MAIN_PROP_CYCLE = ['bench', 'planter', 'mailbox', 'planter', 'sign', 'planter'];

// ============================================================
// BANGKU TEMPAT NENEK TINI DUDUK
// ============================================================
// Bangkunya memakai PROP_SCALE penuh — persis sama dengan seluruh bangku
// trotoar lain — jadi yang menyesuaikan diri adalah posisi duduk Nenek Tini,
// bukan ukuran bangkunya.
//
// GEOMETRI BANGKU (createBench() × PROP_SCALE, dipasang di x=-110, z=10,5
// dengan rotasi π sehingga sandaran berada di z dunia yang lebih besar):
//   permukaan dudukan  y = 0,51  × 1,75 = 0,8925
//   tepi depan dudukan z = 10,5 − 0,275 × 1,75 = 10,01875
//   muka depan sandaran z = 10,5 + 0,15 × 1,75 = 10,7625
//
// MODEL nenek.glb sesudah NPC.normalizeModel() (tinggi dipatok 1,8) dan klip
// animasinya diterapkan — pose bind-nya masih berdiri, jadi pengukuran tanpa
// mixer akan salah. Klipnya statis sepanjang 1,667 detik, jadi angkanya aman:
//   telapak kaki      0,2555 di atas pivot
//   bidang duduk      0,5724 di atas pivot (vertex terendah yang berada di
//                     atas tapak dudukan)
//   tungkai bawah     z lokal 0,1422 … 0,5451 (bagian tubuh di bawah bidang
//                     duduk; dengan rotasi π semuanya di depan pinggul)
//
// TINGGI: pivot = dudukan − bidang duduk = 0,8925 − 0,5724 = 0,3201. Karena
// NPCManager menambahkan yOffset ke tinggi trotoar (0,12), yOffset-nya
// 0,3201 + jarak aman − 0,12 ≈ 0,2051.
//
// KEDALAMAN: makin ke arah sandaran makin bagus, tapi tulang kering yang
// menggantung di bawah bidang duduk akan menembus tepi depan dudukan bila
// npcZ > 10,01875 + 0,1422 = 10,1610. Uji tabrakan vertex-vs-kotak (dudukan,
// sandaran, dua kaki) memastikan npcZ = 10,151 bebas tabrakan; punggungnya
// masih 0,21 unit di depan sandaran karena dudukan bangku ini jauh lebih dalam
// (0,96) daripada tubuh nenek.
//
// CATATAN: bangku sekota memang dibesarkan 1,75× supaya kota terasa besar,
// sehingga dudukan setinggi 0,77 unit di atas trotoar membuat telapak nenek
// menggantung ~0,46 unit. Itu konsekuensi menyeragamkan ukuran bangku; satu-
// satunya cara membuat kakinya menapak adalah mengecilkan bangkunya kembali.
const BENCH_SEAT_LOCAL_TOP = 0.51;      // permukaan dudukan pada createBench()
const BENCH_SEAT_LOCAL_HALF_DEPTH = 0.275; // setengah kedalaman dudukan
const SIDEWALK_SURFACE_HEIGHT = 0.12;   // = Roads: SIDEWALK_LIFT + roadHeight/2
const GRANDMA_SEAT_CONTACT = 0.5724;    // bidang duduk di atas pivot model
const GRANDMA_SHIN_FRONT = 0.1422;      // tungkai bawah terdekat ke pinggul (z lokal)
const GRANDMA_SEAT_CLEARANCE = 0.005;   // jarak aman vertikal ke dudukan
const GRANDMA_SHIN_CLEARANCE = 0.01;    // jarak aman tulang kering ke tepi dudukan

const GRANDMA_BENCH_SEAT_TOP = BENCH_SEAT_LOCAL_TOP * PROP_SCALE;
const GRANDMA_BENCH_SEAT_FRONT_Z =
  MAIN_FURNITURE_Z - BENCH_SEAT_LOCAL_HALF_DEPTH * PROP_SCALE;

export const GRANDMA_BENCH = {
  x: -110,
  z: MAIN_FURNITURE_Z,
  // Sama dengan facingRotation(0, -1) yang dipakai slot perabot sisi z positif:
  // sandaran di belakang, dudukan menghadap jalan utama (-Z).
  rotation: Math.PI,

  // ---- dipakai NPCData.js supaya nenek & bangkunya tidak lepas sinkron ----
  // Sedalam mungkin ke arah sandaran tanpa tulang kering menembus tepi depan
  // dudukan.
  npcZ: GRANDMA_BENCH_SEAT_FRONT_Z + GRANDMA_SHIN_FRONT - GRANDMA_SHIN_CLEARANCE,
  // NPCManager menambahkan ini ke tinggi trotoar; positif karena pivot model
  // harus naik dari trotoar ke permukaan dudukan.
  npcYOffset:
    GRANDMA_BENCH_SEAT_TOP + GRANDMA_SEAT_CLEARANCE -
    GRANDMA_SEAT_CONTACT - SIDEWALK_SURFACE_HEIGHT
};



// ============================================================
// PEPOHONAN
// ============================================================
// Pohon hanya ditanam di area hijau, yaitu di luar zona kota.
const TREE_GREEN_ZONE_START = 34;   // |z| minimal supaya keluar dari blok kota
const TREE_GRID_STEP = 15;          // jarak antar kandidat titik tanam
const TREE_GRID_JITTER = 0.8;       // 0..1, seberapa acak posisi dalam sel grid
const TREE_MARGIN = 8;              // jarak aman dari tepi peta
const TREE_BRANCH_CLEARANCE = 11;   // jarak minimal dari sumbu jalan cabang
const TREE_BRANCH_LENGTH = 56;      // panjang jalan cabang yang harus dihindari
const TREE_CLUSTER_PAD = 8;         // jarak aman dari kluster bangunan
const TREE_SEED = 20260821;         // seed tetap agar hutan selalu sama

export class Props {

  static sideClusters = getSideClusterLayout();

  constructor(scene, planet) {
    this.scene = scene;
    this.planet = planet;
    this.colliders = [];
    this.vehicles = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.generateProps();
  }

  placeAt(object, x, z, rotation = 0, colliderRadius = 0) {
    // Selalu ikuti tinggi tanah supaya prop tidak mengambang.
    const groundY = this.planet.getGroundHeight
      ? this.planet.getGroundHeight(x, z)
      : this.planet.surfaceY;

    object.position.set(x, groundY, z);
    object.rotation.y = rotation;

    // Dikalikan (bukan di-set) agar skala acak per pohon tetap terjaga.
    object.scale.multiplyScalar(PROP_SCALE);
    object.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.group.add(object);
    if (colliderRadius > 0) {
      // Collider ikut membesar, kalau tidak pemain bisa menembus prop.
      this.colliders.push({
        position: object.position.clone(),
        radius: colliderRadius * PROP_SCALE
      });
    }
  }

  // ============================================================
  // HELPER ORIENTASI
  // ============================================================

  facingRotation(dx, dz) {
    return Math.atan2(dx, dz);
  }

  lampRotation(dx, dz) {
    return Math.atan2(-dz, dx);
  }

  /** Titik terlalu dekat mulut simpang jalan cabang? */
  nearBranchMouth(x) {
    return BRANCHES.some(({ x: bx }) => Math.abs(x - bx) < BRANCH_CLEARANCE);
  }

  /** Titik bertabrakan dengan bangunan kluster di ujung jalan cabang? */
  nearSideCluster(x, z, pad = 3) {
    return Props.sideClusters.some(
      ({ x: cx, z: cz, radius }) => Math.hypot(x - cx, z - cz) < radius + pad
    );
  }

  /** Prop non-lampu sesuai pola; dikembalikan bersama radius collider. */
  createCycleProp(kind) {
    switch (kind) {
      case 'bench': return { object: this.createBench(), radius: 0.7 };
      case 'mailbox': return { object: this.createMailbox(), radius: 0.35 };
      case 'sign': return { object: this.createStreetSign(), radius: 0.3 };
      default: return { object: this.createPlanter(), radius: 0.55 };
    }
  }

  generateProps() {
    this.decorateMainRoad();
    this.decorateBranchRoads();
    this.createMovingTraffic();
    this.scatterTrees();
  }

  // ============================================================
  // PERABOT JALAN UTAMA (horizontal, sepanjang sumbu X)
  // ============================================================

  decorateMainRoad() {
    let slot = 0;

    for (let x = -MAIN_X_LIMIT; x <= MAIN_X_LIMIT; x += MAIN_SLOT_SPACING) {
      // Jangan menutup simpang / zebra cross di mulut jalan cabang.
      if (this.nearBranchMouth(x)) continue;

      [1, -1].forEach(side => {
        const z = MAIN_FURNITURE_Z * side;
        // Arah "ke dalam" = menuju jalur pejalan kaki di trotoar.
        const inwardZ = -side;

        if (slot % 2 === 0) {
          this.placeAt(
            this.createLampPost(),
            x,
            z,
            this.lampRotation(0, inwardZ),
            0.35
          );
        } else {
          const kind = MAIN_PROP_CYCLE[
            Math.floor(slot / 2) % MAIN_PROP_CYCLE.length
          ];
          const { object, radius } = this.createCycleProp(kind);
          this.placeAt(
            object,
            x,
            z,
            this.facingRotation(0, inwardZ),
            radius
          );
        }
      });

      slot++;
    }
  }

  // ============================================================
  // PERABOT JALAN CABANG (vertikal, sepanjang sumbu Z)
  // ============================================================

  decorateBranchRoads() {
    BRANCHES.forEach(({ x: bx, endZ, landmarkAccess = false }, branchIndex) => {
      const sign = Math.sign(endZ);
      // Mulai setelah trotoar jalan utama, berhenti sebelum plaza.
      const from = MAIN_SIDEWALK_OUTER + 3;
      const to = Math.abs(endZ) - 7;

      let slot = branchIndex;

      for (let d = from; d <= to; d += BRANCH_SLOT_SPACING) {
        const z = d * sign;

        [1, -1].forEach(side => {
          // Jalan landmark lebih lebar dan memiliki trotoar pada offset 8.
          const furnitureOffset = landmarkAccess ? 9.6 : BRANCH_FURNITURE_OFFSET;
          const x = bx + furnitureOffset * side;
          if (this.nearSideCluster(x, z)) return;

          // Arah ke dalam = menuju jalur pejalan kaki
          const inwardX = -side;

          if (slot % 2 === 0) {
            this.placeAt(
              this.createLampPost(),
              x,
              z,
              this.lampRotation(inwardX, 0),
              0.35
            );
          } else {
            const kind = MAIN_PROP_CYCLE[
              (branchIndex + Math.floor(slot / 2)) % MAIN_PROP_CYCLE.length
            ];
            const { object, radius } = this.createCycleProp(kind);
            this.placeAt(object, x, z, this.facingRotation(inwardX, 0), radius);
          }
        });

        slot++;
      }
    });
  }

  // ============================================================
  // LALU LINTAS KENDARAAN
  // ============================================================

  /**
   * Titik awal lalu lintas: [x, z, rotasiY]. Dua lajur bergerak berlawanan
   * dan posisi awalnya disebar agar kendaraan tidak saling bertumpuk.
   */
  getTrafficSlots() {
    return [
      [-310, -TRAFFIC_LANE_Z, 0], [-205, -TRAFFIC_LANE_Z, 0],
      [-95, -TRAFFIC_LANE_Z, 0], [18, -TRAFFIC_LANE_Z, 0],
      [128, -TRAFFIC_LANE_Z, 0], [244, -TRAFFIC_LANE_Z, 0],
      [306, TRAFFIC_LANE_Z, Math.PI], [196, TRAFFIC_LANE_Z, Math.PI],
      [82, TRAFFIC_LANE_Z, Math.PI], [-32, TRAFFIC_LANE_Z, Math.PI],
      [-146, TRAFFIC_LANE_Z, Math.PI], [-264, TRAFFIC_LANE_Z, Math.PI]
    ];
  }

  /** Tipe kendaraan untuk slot ke-i, berulang kalau daftarnya lebih pendek. */
  vehicleTypeForSlot(index) {
    const typeIndex = VEHICLE_SLOT_ASSIGNMENT[index % VEHICLE_SLOT_ASSIGNMENT.length];
    return VEHICLE_TYPES[typeIndex % VEHICLE_TYPES.length];
  }

  createMovingTraffic() {
    const slots = this.getTrafficSlots();

    // Collider didaftarkan langsung (sinkron) karena main.js membaca
    // getColliders() sekali saat startup, sebelum model selesai dimuat.
    // Radius mengikuti tipe kendaraan (bus lebih besar dari sedan).
    slots.forEach(([x, z, rotation], index) => {
      const collider = {
        position: new THREE.Vector3(x, this.vehicleYAt(x, z), z),
        radius: this.vehicleTypeForSlot(index).radius
      };
      this.colliders.push(collider);
      this.vehicles.push({
        id: index,
        mesh: null,
        collider,
        x,
        z,
        direction: rotation === 0 ? 1 : -1,
        speed: TRAFFIC_SPEED[index % TRAFFIC_SPEED.length]
      });
    });

    this.loadVehicleModels(slots);
  }

  groundHeightAt(x, z) {
    return this.planet.getGroundHeight
      ? this.planet.getGroundHeight(x, z)
      : this.planet.surfaceY;
  }

  /** Tinggi dudukan kendaraan: permukaan aspal + sedikit celah ban. */
  vehicleYAt(x, z) {
    return this.groundHeightAt(x, z) + VEHICLE_Y_OFFSET;
  }


  /**
   * Memuat setiap tipe kendaraan sekali (satu request per file), lalu
   * mengkloningnya ke slot parkir yang ditugaskan ke tipe tersebut.
   * File yang gagal dimuat hanya menghasilkan warning; slot lain tetap
   * terisi sehingga satu file rusak tidak mematikan semua kendaraan.
   */
  loadVehicleModels(slots) {
    const loader = new GLTFLoader();

    // Kelompokkan slot per tipe supaya tiap .glb cukup diunduh sekali.
    const slotsByType = new Map();
    slots.forEach((slot, index) => {
      const type = this.vehicleTypeForSlot(index);
      if (!slotsByType.has(type)) slotsByType.set(type, []);
      slotsByType.get(type).push({ slot, id: index });
    });

    slotsByType.forEach((typeSlots, type) => {
      loader.load(
        type.url,
        (gltf) => {
          const prototype = this.normalizeVehicleModel(gltf.scene, type.length);

          typeSlots.forEach(({ slot: [x, z, rotation], id }) => {
            const vehicle = prototype.clone(true);
            vehicle.position.set(x, this.vehicleYAt(x, z), z);
            vehicle.rotation.y = rotation;
            this.group.add(vehicle);

            const trafficVehicle = this.vehicles.find(item => item.id === id);
            if (trafficVehicle) trafficVehicle.mesh = vehicle;
          });
        },
        undefined,
        (err) => {
          console.warn(
            `Gagal memuat model kendaraan "${type.name}" dari ${type.url}. ` +
            'Pastikan file .glb ada di src/assets/vehicles/.',
            err
          );
        }
      );
    });
  }

  /**
   * Menyeragamkan model dari sumber mana pun:
   * - sisi terpanjang (horizontal) diskalakan ke targetLength
   * - dipusatkan pada X/Z dan didudukkan tepat di y = 0 (permukaan tanah)
   * - sumbu panjang badan kendaraan diputar agar sejajar sumbu X (arah jalan)
   */
  normalizeVehicleModel(model, targetLength) {
    const wrapper = new THREE.Group();
    const inner = new THREE.Group();
    wrapper.add(inner);
    inner.add(model);

    let box = new THREE.Box3().setFromObject(model);
    let size = box.getSize(new THREE.Vector3());

    // Kalau model lebih panjang ke arah Z, putar 90° supaya
    // panjang badan kendaraan sejajar sumbu X.
    if (size.z > size.x) {
      model.rotation.y += Math.PI / 2;
      box = new THREE.Box3().setFromObject(model);
      size = box.getSize(new THREE.Vector3());
    }

    const length = Math.max(size.x, size.z) || 1;
    inner.scale.setScalar(targetLength / length);

    // Geser supaya pusat X/Z di origin dan bagian terbawah menyentuh y = 0.
    // Nilai box di sini masih dalam satuan lokal `model`, sama seperti
    // model.position, jadi tidak perlu dikompensasi skala `inner`.
    const center = box.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;

    wrapper.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return wrapper;
  }

  update(deltaTime) {
    this.vehicles.forEach(vehicle => {
      vehicle.x += vehicle.direction * vehicle.speed * deltaTime;

      if (vehicle.x > TRAFFIC_MAX_X) {
        vehicle.x = TRAFFIC_MIN_X;
      } else if (vehicle.x < TRAFFIC_MIN_X) {
        vehicle.x = TRAFFIC_MAX_X;
      }

      const y = this.vehicleYAt(vehicle.x, vehicle.z);
      vehicle.collider.position.set(vehicle.x, y, vehicle.z);
      if (vehicle.mesh) {
        vehicle.mesh.position.set(vehicle.x, y, vehicle.z);
        vehicle.mesh.rotation.y = vehicle.direction > 0 ? 0 : Math.PI;
      }
    });
  }

  // ============================================================
  // PEPOHONAN DI AREA HIJAU
  // ============================================================

  /**
   * Titik ini boleh ditanami pohon?
   * Ditolak kalau masih di dalam kota, di jalur jalan cabang, atau
   * menimpa kluster bangunan di ujung jalan cabang.
   */
  isPlantableSpot(x, z) {
    const absZ = Math.abs(z);

    // Masih di badan jalan utama / trotoar, atau masih di dalam blok kota.
    if (absZ < MAIN_SIDEWALK_OUTER + 1.5) return false;
    if (absZ < TREE_GREEN_ZONE_START) return false;

    // Jangan menutup jalan cabang yang menembus area hijau.
    for (const { x: bx, endZ } of BRANCHES) {
      const branchLength = Math.max(TREE_BRANCH_LENGTH, Math.abs(endZ) + 8);
      const isOnBranchSide = Math.sign(z) === Math.sign(endZ);
      if (
        isOnBranchSide &&
        Math.abs(x - bx) < TREE_BRANCH_CLEARANCE &&
        absZ < branchLength
      ) {
        return false;
      }
    }

    // Jangan menimpa bangunan di ujung jalan cabang.
    if (this.nearSideCluster(x, z, TREE_CLUSTER_PAD)) return false;

    return true;
  }

  /**
   * Menyebar pohon pada grid dengan sedikit keacakan. Memakai PRNG
   * ber-seed (bukan Math.random) supaya susunan hutan konsisten setiap
   * kali game dijalankan.
   */
  scatterTrees() {
    const bounds = this.planet.getBounds
      ? this.planet.getBounds()
      : { maxX: 80, maxZ: 60 };

    let seed = TREE_SEED;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let gx = -bounds.maxX + TREE_MARGIN; gx <= bounds.maxX - TREE_MARGIN; gx += TREE_GRID_STEP) {
      for (let gz = -bounds.maxZ + TREE_MARGIN; gz <= bounds.maxZ - TREE_MARGIN; gz += TREE_GRID_STEP) {
        const x = gx + (random() - 0.5) * TREE_GRID_STEP * TREE_GRID_JITTER;
        const z = gz + (random() - 0.5) * TREE_GRID_STEP * TREE_GRID_JITTER;

        if (!this.isPlantableSpot(x, z)) continue;

        // Makin jauh dari kota, makin rapat pohonnya.
        const density = Math.min(
          0.85,
          0.3 + (Math.abs(z) - TREE_GREEN_ZONE_START) / 90
        );
        if (random() > density) continue;

        const scale = 0.75 + random() * 0.7;
        const tree = this.createTree(random);
        tree.scale.setScalar(scale);
        this.placeAt(tree, x, z, random() * Math.PI * 2, 0.9 * scale);
      }
    }
  }

  /** Pohon low-poly: batang silinder + beberapa lapis dedaunan icosahedron. */
  createTree(rand = Math.random) {
    const g = new THREE.Group();

    const trunkHeight = 1.8 + rand() * 1.2;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.26, trunkHeight, 7),
      new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.95, flatShading: true })
    );
    trunk.position.y = trunkHeight * 0.5;
    g.add(trunk);

    const leafColors = [0x4e7d3a, 0x5c8f42, 0x43703a, 0x6a9b4b];
    const leafMat = new THREE.MeshStandardMaterial({
      color: leafColors[Math.floor(rand() * leafColors.length)],
      roughness: 0.9,
      flatShading: true
    });

    const layers = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < layers; i++) {
      const leaf = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.25 - i * 0.22 + rand() * 0.15, 0),
        leafMat
      );
      leaf.position.set(
        (rand() - 0.5) * 0.5,
        trunkHeight + 0.5 + i * 0.72,
        (rand() - 0.5) * 0.5
      );
      g.add(leaf);
    }

    return g;
  }

  getColliders() {
    return this.colliders;
  }

  createLampPost() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0x4f5359 }));
    pole.position.y = 1.1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0x4f5359 }));
    arm.position.set(0.22, 2.25, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffffcc, emissive: 0xffffaa, emissiveIntensity: 0.7 }));
    bulb.position.set(0.48, 2.14, 0);
    g.add(pole, arm, bulb);
    return g;
  }

  createBench() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x8b6a43 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.8 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.55), mat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.1), mat);
    back.position.set(0, 0.78, -0.2);
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.45), metalMat);
    leg1.position.set(-0.65, 0.22, 0);
    const leg2 = leg1.clone();
    leg2.position.x = 0.65;
    g.add(seat, back, leg1, leg2);
    return g;
  }

  createMailbox() {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1), new THREE.MeshStandardMaterial({ color: 0x444444 }));
    post.position.y = 0.55;
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xd9534f });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.65), boxMat);
    box.position.set(0, 1.2, 0.1);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.65, 8, 1, false, 0, Math.PI), boxMat);
    roof.rotation.z = Math.PI / 2;
    roof.position.set(0, 1.42, 0.1);
    g.add(post, box, roof);
    return g;
  }

  createPlanter() {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 1.0), new THREE.MeshStandardMaterial({ color: 0x6f767f, roughness: 0.9 }));
    box.position.y = 0.22;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.82), new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 1 }));
    soil.position.y = 0.38;
    g.add(box, soil);
    const colors = [0x8bc34a, 0x4caf50, 0x7cb342, 0x66bb6a];
    for (let i = 0; i < 6; i++) {
      const plant = new THREE.Mesh(
        new THREE.ConeGeometry(0.12 + Math.random() * 0.05, 0.32 + Math.random() * 0.1, 6),
        new THREE.MeshStandardMaterial({ color: colors[Math.floor(Math.random() * colors.length)] })
      );
      plant.position.set((Math.random() - 0.5) * 0.5, 0.56, (Math.random() - 0.5) * 0.5);
      g.add(plant);
    }
    return g;
  }

  createStreetSign() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0x4f5359, roughness: 0.8 }));
    pole.position.y = 0.8;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.38, 0.05), new THREE.MeshStandardMaterial({ color: 0x2f80ed, roughness: 0.55 }));
    sign.position.set(0, 1.45, 0);
    g.add(pole, sign);
    return g;
  }

}
