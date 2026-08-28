import * as THREE from 'three';
import { NPC, HOLD_DISTANCE } from './NPC.js';
import { NPC_LIST } from './NPCData.js';
import { alignToSurface } from '../utils/SphericalMovement.js';

// ============================================================
// ATURAN PENEMPATAN NPC ACAK
// ===========================================================

const ROAD_MARGIN = 2.5;        // zona larangan tambahan di tepi aspal
const MIN_ROAD_DISTANCE = 8;    // minimal jarak dari sumbu jalan
const MAX_ROAD_DISTANCE = 26;   // maksimal jarak dari sumbu jalan
const MIN_NPC_SPACING = 10;     // jarak antar NPC
const COLLIDER_PADDING = 1.4;   // jarak aman dari bangunan / prop
const EDGE_MARGIN = 10;         // jarak aman dari tepi peta
const MAX_ATTEMPTS = 400;       // percobaan acak per NPC sebelum menyerah
const CITY_ROAD_MIN_DISTANCE = 8.6;
const CITY_ROAD_MAX_DISTANCE = 12;

// ============================================================
// PERILAKU BERKELIARAN (WANDER)
// ============================================================

const WANDER_RADIUS = 7;          // jarak maksimal dari titik spawn
const WANDER_SPEED = 1.05;        // unit/detik, jauh lebih lambat dari pemain
const WANDER_ARRIVE = 0.45;       // dianggap sampai bila sisa jarak di bawah ini
const WANDER_TURN_RATE = 2.4;     // kecepatan memutar badan saat berjalan
const WANDER_PAUSE_MIN = 3;       // jeda berdiri sebelum melangkah lagi
const WANDER_PAUSE_MAX = 9;
const WANDER_TARGET_TRIES = 12;   // percobaan mencari tujuan yang valid

export class NPCManager {
  /**
   * @param {object} [roads]     Jaringan jalan; dipakai untuk menghindari
   *   aspal dan mendudukkan NPC di atas trotoar dengan tinggi benar.
   * @param {Array}  [colliders] Collider bangunan & prop supaya NPC tidak
   *   muncul di dalam rumah, pohon, atau kendaraan.
   */
  constructor(scene, planet, roads = null, colliders = []) {
    this.scene = scene;
    this.planet = planet;
    this.roads = roads;
    this.colliders = colliders;
    this.npcs = [];
    this.usedPositions = [];

    this.spawnNPCs();
  }

  // ============================================================
  // TINGGI PERMUKAAN
  // ============================================================

  surfaceHeightAt(x, z) {
    if (this.roads?.getSurfaceHeight) {
      return this.roads.getSurfaceHeight(x, z);
    }
    return this.planet.getGroundHeight
      ? this.planet.getGroundHeight(x, z)
      : this.planet.surfaceY;
  }

  // ============================================================
  // VALIDASI TITIK
  // ============================================================

  /** Titik menabrak bangunan, prop, atau kendaraan? */
  hitsCollider(x, z) {
    return this.colliders.some(({ position, radius }) =>
      Math.hypot(x - position.x, z - position.z) < radius + COLLIDER_PADDING
    );
  }


  /**
   * Apakah titik (x, z) layak dipakai sebagai posisi NPC?
   * @param {number} spacing jarak antar NPC yang dipakai saat ini
   * @param {object} distanceRange { min, max } jarak ke jalan yang diizinkan
   */
  isValidSpot(x, z, spacing = MIN_NPC_SPACING, distanceRange = {}) {
    if (!this.roads) return !this.hitsCollider(x, z);

    // 1. Jangan di tengah jalan raya (termasuk margin tepinya).
    if (this.roads.isOnAsphalt(x, z, ROAD_MARGIN)) return false;

    // 2. Tetap di dekat jalan supaya NPC tidak "terbuang" ke hutan.
    const roadDistance = this.roads.distanceToRoadAxis(x, z);
    const minDistance = distanceRange.min ?? MIN_ROAD_DISTANCE;
    const maxDistance = distanceRange.max ?? MAX_ROAD_DISTANCE;
    if (roadDistance < minDistance) return false;
    if (roadDistance > maxDistance) return false;

    // 3. Tidak menimpa bangunan / prop dan tidak menempel NPC lain.
    if (this.hitsCollider(x, z)) return false;
    if (spacing > 0 && this.usedPositions.some(
      position => Math.hypot(x - position.x, z - position.z) < spacing
    )) return false;

    return true;
  }

  pickRandomSpot(spawnArea = 'outskirts') {
    const bounds = this.planet.getBounds
      ? this.planet.getBounds()
      : { maxX: 150, maxZ: 60 };

    const maxX = bounds.maxX - EDGE_MARGIN;
    const maxZ = bounds.maxZ - EDGE_MARGIN;

    for (const spacing of [MIN_NPC_SPACING, MIN_NPC_SPACING * 0.6, 0]) {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        let x;
        let z;
        let distanceRange;

        if (spawnArea === 'city') {
          // Pilih sisi luar trotoar jalan utama. Kandidat di persimpangan
          // otomatis ditolak oleh isOnAsphalt(), begitu juga titik yang
          // berimpit dengan gedung, lampu, kendaraan, atau NPC lain.
          const roadMinX = this.roads.mainRoadSpan?.minX ?? -150;
          const roadMaxX = this.roads.mainRoadSpan?.maxX ?? 150;
          x = roadMinX + EDGE_MARGIN + Math.random() * (roadMaxX - roadMinX - EDGE_MARGIN * 2);
          z = (Math.random() < 0.5 ? -1 : 1) * (
            CITY_ROAD_MIN_DISTANCE + Math.random() * (CITY_ROAD_MAX_DISTANCE - CITY_ROAD_MIN_DISTANCE)
          );
          distanceRange = { min: CITY_ROAD_MIN_DISTANCE, max: CITY_ROAD_MAX_DISTANCE };
        } else {
          x = (Math.random() * 2 - 1) * maxX;
          z = (Math.random() * 2 - 1) * maxZ;
          distanceRange = { min: MIN_ROAD_DISTANCE, max: MAX_ROAD_DISTANCE };
        }

        if (this.isValidSpot(x, z, spacing, distanceRange)) {
          return new THREE.Vector3(x, this.surfaceHeightAt(x, z), z);
        }
      }
    }

    return null;
  }

  resolvePosition(config) {
    if (config.position) {
      const { x, z } = config.position;
      return new THREE.Vector3(
        x,
        this.surfaceHeightAt(x, z) + (config.yOffset ?? 0),
        z
      );
    }

    const randomSpot = this.pickRandomSpot(config.spawnArea);
    if (randomSpot) return randomSpot;

    const fallback = this.planet.getPositionOnSurface(
      config.theta ?? 0,
      config.phi ?? 1.2
    );
    fallback.y = this.surfaceHeightAt(fallback.x, fallback.z);
    return fallback;
  }

  spawnNPCs() {
    NPC_LIST.forEach(config => {
      const npc = new NPC(config);
      const position = this.resolvePosition(config);

      npc.group.position.copy(position);
      alignToSurface(npc.group, new THREE.Vector3(0, 0, 0));

      npc.group.rotation.y = config.rotationY ?? this.facingRoadRotation(position);

      // Titik spawn jadi "rumah": NPC yang berkeliaran selalu kembali ke
      // sekitar sini, dan arah hadap awalnya dipakai saat berdiri diam.
      npc.homePosition = position.clone();
      npc.baseRotationY = npc.group.rotation.y;
      npc.wanderTarget = null;
      npc.wanderPause = WANDER_PAUSE_MIN + Math.random() * (WANDER_PAUSE_MAX - WANDER_PAUSE_MIN);

      this.usedPositions.push(position.clone());
      this.npcs.push(npc);
      this.scene.add(npc.group);
    });
  }

  /** Rotasi Y agar NPC memandang ke arah jalan terdekat. */
  facingRoadRotation(position) {
    if (!this.roads?.distanceToRoadAxis) return Math.random() * Math.PI * 2;

    // Turunan numerik sederhana: melangkah ke arah jarak jalan mengecil.
    const step = 1.5;
    const base = this.roads.distanceToRoadAxis(position.x, position.z);
    const dx = this.roads.distanceToRoadAxis(position.x + step, position.z) - base;
    const dz = this.roads.distanceToRoadAxis(position.x, position.z + step) - base;

    if (Math.abs(dx) < 1e-4 && Math.abs(dz) < 1e-4) {
      return Math.random() * Math.PI * 2;
    }

    return Math.atan2(-dx, -dz);
  }

  getNearbyNPC(playerPosition) {
    let closestNPC = null;
    let minDistance = Infinity;

    for (const npc of this.npcs) {
      const distance = npc.group.position.distanceTo(playerPosition);
      if (distance < minDistance) {
        minDistance = distance;
        closestNPC = npc;
      }
    }

    if (closestNPC && closestNPC.isPlayerNearby(playerPosition)) {
      return closestNPC;
    }

    return null;
  }

  getNPCByName(name) {
    return this.npcs.find(npc => npc.name === name) || null;
  }

  /** Cari pemilik NPC dari mesh hasil raycast, termasuk child model/label. */
  getNPCFromObject(object) {
    let current = object;
    while (current) {
      const npc = this.npcs.find(candidate => candidate.group === current);
      if (npc) return npc;
      current = current.parent;
    }
    return null;
  }

  update(deltaTime, playerPosition = null) {
    this.npcs.forEach(npc => {
      this.updateWander(npc, deltaTime, playerPosition);
      npc.update(deltaTime, playerPosition);
    });
  }

  // ============================================================
  // WANDER
  // ============================================================

  pickWanderTarget(npc) {
    const home = npc.homePosition;
    if (!home) return null;

    const bounds = this.planet.getBounds
      ? this.planet.getBounds()
      : { maxX: 150, maxZ: 60 };
    const limitX = bounds.maxX - EDGE_MARGIN;
    const limitZ = bounds.maxZ - EDGE_MARGIN;

    for (let attempt = 0; attempt < WANDER_TARGET_TRIES; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      // sqrt() membuat sebaran titik merata di dalam lingkaran, bukan menumpuk
      // di tengah.
      const radius = WANDER_RADIUS * Math.sqrt(Math.random());
      const x = home.x + Math.cos(angle) * radius;
      const z = home.z + Math.sin(angle) * radius;

      if (Math.abs(x) > limitX || Math.abs(z) > limitZ) continue;
      if (this.roads?.isOnAsphalt?.(x, z, ROAD_MARGIN)) continue;
      if (this.hitsCollider(x, z)) continue;

      return new THREE.Vector3(x, this.surfaceHeightAt(x, z), z);
    }

    return null;
  }

  updateWander(npc, deltaTime, playerPosition) {
    if (!npc.canWander) {
      npc.walkSpeed = 0;
      return;
    }

    const playerClose = playerPosition &&
      npc.group.position.distanceTo(playerPosition) < HOLD_DISTANCE;

    if (npc.isTalking || playerClose) {
      // Lupakan tujuan supaya setelah pemain menjauh NPC memilih rute baru.
      npc.wanderTarget = null;
      npc.walkSpeed = 0;
      npc.wanderPause = Math.max(npc.wanderPause, 1.2);
      return;
    }

    if (!npc.wanderTarget) {
      npc.walkSpeed = 0;
      npc.wanderPause -= deltaTime;
      if (npc.wanderPause > 0) return;

      npc.wanderTarget = this.pickWanderTarget(npc);
      if (!npc.wanderTarget) {
        // Tidak ada ruang kosong: coba lagi sebentar kemudian.
        npc.wanderPause = 2 + Math.random() * 3;
      }
      return;
    }

    const target = npc.wanderTarget;
    const dx = target.x - npc.group.position.x;
    const dz = target.z - npc.group.position.z;
    const distance = Math.hypot(dx, dz);

    if (distance < WANDER_ARRIVE) {
      npc.wanderTarget = null;
      npc.walkSpeed = 0;
      npc.wanderPause = WANDER_PAUSE_MIN + Math.random() * (WANDER_PAUSE_MAX - WANDER_PAUSE_MIN);
      return;
    }

    // Badan berputar ke arah jalan lebih dulu, lalu melangkah. Melangkah hanya
    // setelah arah hampir benar supaya NPC tidak terlihat menyamping.
    const targetRotation = Math.atan2(dx, dz);
    npc.turnTowards(targetRotation, Math.min(1, deltaTime * WANDER_TURN_RATE));

    const heading = npc.group.rotation.y;
    let angleError = targetRotation - heading;
    angleError = Math.atan2(Math.sin(angleError), Math.cos(angleError));
    // 1 saat lurus ke tujuan, 0 saat masih menyamping/membelakangi.
    const alignment = Math.max(0, Math.cos(angleError));

    // Melambat saat mendekat supaya tidak berhenti mendadak.
    const approach = Math.min(1, distance / (WANDER_ARRIVE * 4));
    const speed = WANDER_SPEED * alignment * approach;
    npc.walkSpeed = speed;

    if (speed > 0.01) {
      const step = speed * deltaTime;
      const nextX = npc.group.position.x + Math.sin(heading) * step;
      const nextZ = npc.group.position.z + Math.cos(heading) * step;

      // Pemeriksaan terakhir: kalau langkah berikutnya menabrak aspal atau
      // collider (mis. tujuan lama sudah tidak aman), batalkan tujuan.
      const blocked = this.hitsCollider(nextX, nextZ) ||
        this.roads?.isOnAsphalt?.(nextX, nextZ, ROAD_MARGIN);

      if (blocked) {
        npc.wanderTarget = null;
        npc.walkSpeed = 0;
        npc.wanderPause = 1 + Math.random() * 2;
        return;
      }

      npc.group.position.set(nextX, this.surfaceHeightAt(nextX, nextZ), nextZ);
    }
  }
}
