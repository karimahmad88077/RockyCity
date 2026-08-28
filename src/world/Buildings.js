import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Model baru cukup disalin ke folder ini tanpa didaftarkan manual.
const BUILDING_MODEL_URLS = Object.entries(
  import.meta.glob('../assets/buildings/*.glb', {
    eager: true,
    query: '?url',
    import: 'default'
  })
).sort(([a], [b]) => a.localeCompare(b));

const TARGET_FOOTPRINT = 11;
const MIN_COLLIDER_RADIUS = 2;
const BUILDING_ZONE_RADIUS = TARGET_FOOTPRINT * 0.72;
const BUILDING_CLONE_COUNT = 3;
const HOUSE_CLONE_COUNT = 8;
const HOUSE_PAIR_OFFSET = 6.5;
const HOUSE_PAIR_GAP = 6; // setengah lebar jalan utama (12 unit)
const HOUSE_PAIR_CENTER_STEP = HOUSE_PAIR_OFFSET * 2 + TARGET_FOOTPRINT + HOUSE_PAIR_GAP;

const MODEL_TRANSFORMS = {
  'bread.glb': {
    footprint: 18,
    cloneCount: 1,
    slots: [
      // Toko roti utama berada setelah plaza ujung jalan cabang x=-56 dan
      // menghadap kembali ke arah jalan utama (z positif).
      { x: -56, z: -46, rotation: 0 }
    ]
  },
  'polici.glb': {
    footprint: 18,
    cloneCount: 1,
    slots: [
      // Kantor polisi besar berada tepat setelah plaza di ujung cabang kota
      // terpendek (x=22, endZ=-30), menghadap kembali ke jalan utama.
      { x: 22, z: -42, rotation: 0 }
    ]
  },
  'seismicoffice.glb': {
    footprint: TARGET_FOOTPRINT * 2.5,
    cloneCount: 1,
    walkThrough: true,
    slots: [{ x: 204, z: 66, rotation: Math.PI }],
    heightScale: 1.12
  }
};

const COMMERCIAL_X_POSITIONS = [
  -296, -258, -217, -178, -142, -108, -75, -37, 40,
  78, 115, 150, 186, 223, 261, 298, 333
];

const COMMERCIAL_SLOTS = COMMERCIAL_X_POSITIONS.flatMap((x, index) => {
  // Urutan sisi diselang-seling agar distribusi model tetap merata ketika
  // jumlah model tidak memenuhi seluruh slot.
  const firstOnSouth = index % 2 === 0;
  const south = { x, z: -21, rotation: 0 };
  const north = { x, z: 21, rotation: Math.PI };
  return firstOnSouth ? [south, north] : [north, south];
});

const HOUSING_ROWS = [
  { x: -13, startZ: 72, rotation: Math.PI / 2, modelIndex: 0 },
  { x: 13, startZ: 72, rotation: -Math.PI / 2, modelIndex: 1 }
];

const HOUSING_PAIR_CENTERS = HOUSING_ROWS.flatMap(row =>
  Array.from({ length: HOUSE_CLONE_COUNT / 2 }, (_, pairGroupIndex) => ({
    x: row.x,
    z: row.startZ + pairGroupIndex * HOUSE_PAIR_CENTER_STEP,
    rotation: row.rotation,
    modelIndex: row.modelIndex,
    complexIndex: row.modelIndex * (HOUSE_CLONE_COUNT / 2) + pairGroupIndex
  }))
);

export function createBuildingSlots() {
  return COMMERCIAL_SLOTS.map(slot => ({ ...slot, kind: 'building' }));
}

export function createHousingSlots() {
  return HOUSING_PAIR_CENTERS.flatMap(center => [
    {
      x: center.x,
      z: center.z - HOUSE_PAIR_OFFSET,
      rotation: center.rotation,
      kind: 'house',
      modelIndex: center.modelIndex,
      complexIndex: center.complexIndex,
      pairIndex: 0
    },
    {
      x: center.x,
      z: center.z + HOUSE_PAIR_OFFSET,
      rotation: center.rotation,
      kind: 'house',
      modelIndex: center.modelIndex,
      complexIndex: center.complexIndex,
      pairIndex: 1
    }
  ]);
}

export function getSideClusterLayout() {
  const buildings = createBuildingSlots().map(({ x, z }) => ({
    x,
    z,
    radius: BUILDING_ZONE_RADIUS
  }));
  const customBuildings = Object.values(MODEL_TRANSFORMS).flatMap(transform =>
    (transform.slots ?? []).map(({ x, z }) => ({
      x,
      z,
      radius: Math.max(BUILDING_ZONE_RADIUS, (transform.footprint ?? TARGET_FOOTPRINT) * 0.72)
    }))
  );
  const complexes = HOUSING_PAIR_CENTERS.map(({ x, z }) => ({
    x,
    z,
    radius: HOUSE_PAIR_OFFSET + BUILDING_ZONE_RADIUS + 3
  }));
  return [...buildings, ...customBuildings, ...complexes];
}

export class Buildings {
  constructor(scene, planet) {
    this.planet = planet;
    this.group = new THREE.Group();
    this.group.name = 'GLBBuildings';
    this.colliders = [];
    this.instances = [];
    this.loadedModelNames = [];
    scene.add(this.group);

    this.ready = this.loadBuildings();
  }

  async loadBuildings() {
    if (BUILDING_MODEL_URLS.length === 0) {
      console.info('🏗️ Belum ada gedung GLB. Letakkan file di src/assets/buildings/.');
      return;
    }

    const loader = new GLTFLoader();
    // Setiap file cukup dimuat satu kali. Scene hasil load menjadi prototipe
    // yang kemudian dikloning sesuai aturan jenis modelnya.
    const prototypes = (await Promise.all(BUILDING_MODEL_URLS.map(
      async ([path, url]) => {
        try {
          const gltf = await loader.loadAsync(url);
          return { path, model: gltf.scene };
        } catch (error) {
          console.error(`Gagal memuat gedung "${path}":`, error);
          return null;
        }
      }
    ))).filter(Boolean);

    if (prototypes.length === 0) {
      console.warn('🏗️ Tidak ada model gedung yang berhasil dimuat.');
      return;
    }

    this.loadedModelNames = prototypes.map(({ path }) => path.split('/').pop());

    const houses = prototypes.filter(({ path }) => this.isHouseModel(path));
    const buildings = prototypes.filter(({ path }) => !this.isHouseModel(path));
    this.placeBuildingClones(buildings);
    this.placeHousingComplexes(houses);

    const buildingInstanceCount = buildings.reduce((total, { path }) => {
      const fileName = path.split('/').pop().toLowerCase();
      return total + (MODEL_TRANSFORMS[fileName]?.cloneCount ?? BUILDING_CLONE_COUNT);
    }, 0);
    console.info(
      `🏗️ ${buildingInstanceCount} instance dari ${buildings.length} gedung dan ` +
      `${houses.length} rumah × ${HOUSE_CLONE_COUNT} klon ditempatkan.`
    );
  }

  isHouseModel(path) {
    return path.split('/').pop().toLowerCase().startsWith('rumah');
  }

  placeBuildingClones(prototypes) {
    const slots = createBuildingSlots();
    prototypes.forEach((prototype, modelIndex) => {
      const fileName = prototype.path.split('/').pop().toLowerCase();
      const transform = MODEL_TRANSFORMS[fileName] ?? {};
      const cloneCount = transform.cloneCount ?? BUILDING_CLONE_COUNT;

      for (let cloneIndex = 0; cloneIndex < cloneCount; cloneIndex++) {
        const defaultSlotIndex = modelIndex + cloneIndex * prototypes.length;
        const slot = transform.slots?.[cloneIndex] ?? slots[defaultSlotIndex];
        if (!slot) {
          console.warn(`Tidak ada slot untuk klon ${cloneIndex + 1} dari ${prototype.path}.`);
          continue;
        }
        this.placeModel(
          prototype.model.clone(true),
          { ...slot, kind: slot.kind ?? 'building' },
          prototype.path,
          cloneIndex
        );
      }
    });
  }

  placeHousingComplexes(prototypes) {
    const slots = createHousingSlots();
    prototypes.forEach((prototype, modelIndex) => {
      const modelSlots = slots.filter(slot => slot.modelIndex === modelIndex);
      modelSlots.forEach((slot, cloneIndex) => {
        if (slot.pairIndex === 0) this.createHousingFoundation(slot.complexIndex);
        this.placeModel(prototype.model.clone(true), slot, prototype.path, cloneIndex);
      });
    });
  }

  createHousingFoundation(complexIndex) {
    const center = HOUSING_PAIR_CENTERS.find(item => item.complexIndex === complexIndex);
    if (!center) return;
    const foundation = new THREE.Mesh(
      // Lebar 11 mengikuti footprint rumah. Tepi bagian dalam fondasi berhenti
      // sebelum trotoar jalan akses sehingga kedua sisi tetap simetris.
      new THREE.BoxGeometry(TARGET_FOOTPRINT, 0.12, 30),
      new THREE.MeshStandardMaterial({ color: 0x9b9488, roughness: 0.96 })
    );
    foundation.name = `HousingComplex:${complexIndex}`;
    foundation.position.set(
      center.x,
      (this.planet.getGroundHeight?.(center.x, center.z) ?? this.planet.surfaceY) + 0.04,
      center.z
    );
    foundation.receiveShadow = true;
    this.group.add(foundation);
  }

  placeModel(model, slot, path, instanceIndex = 0) {
    const wrapper = new THREE.Group();
    const fileName = path.split('/').pop();
    const transform = MODEL_TRANSFORMS[fileName.toLowerCase()] ?? {};
    wrapper.name = `Building:${fileName}:${instanceIndex}`;
    wrapper.userData.buildingFile = fileName;
    wrapper.userData.buildingIndex = instanceIndex;
    wrapper.userData.buildingKind = slot.kind;
    if (slot.kind === 'house') wrapper.userData.complexIndex = slot.complexIndex;
    wrapper.add(model);

    model.traverse(child => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });

    let box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const horizontalSize = Math.max(size.x, size.z);
    if (!Number.isFinite(horizontalSize) || horizontalSize <= 0) {
      console.warn(`Model gedung "${path}" tidak memiliki ukuran yang valid.`);
      return;
    }

    // Seragamkan footprint tanpa mengubah rasio model. Aset dengan proporsi
    // khusus dapat menentukan footprint sendiri melalui MODEL_TRANSFORMS.
    const targetFootprint = transform.footprint ?? TARGET_FOOTPRINT;
    model.scale.setScalar(targetFootprint / horizontalSize);
    model.scale.y *= transform.heightScale ?? 1;
    box = new THREE.Box3().setFromObject(model);

    // Pusatkan pivot X/Z dan dudukkan titik terendah di permukaan tanah.
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);

    const groundY = this.planet.getGroundHeight
      ? this.planet.getGroundHeight(slot.x, slot.z)
      : this.planet.surfaceY;
    wrapper.position.set(slot.x, groundY, slot.z);
    wrapper.rotation.y = slot.rotation;
    this.group.add(wrapper);
    this.instances.push(wrapper);

    const normalizedSize = new THREE.Box3()
      .setFromObject(wrapper)
      .getSize(new THREE.Vector3());

    if (!transform.walkThrough) {
      this.colliders.push({
        position: wrapper.position.clone(),
        radius: Math.max(
          MIN_COLLIDER_RADIUS,
          Math.hypot(normalizedSize.x, normalizedSize.z) * 0.5
        )
      });
    }
  }

  getColliders() {
    return this.colliders;
  }

  getInstances() {
    return this.instances;
  }

  getLoadedModelNames() {
    return [...this.loadedModelNames];
  }

  update() {}
}