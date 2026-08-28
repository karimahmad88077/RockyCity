// Verifikasi state machine wander di NPCManager tanpa perlu browser.
// NPCManager → NPCData → Props.js mengimpor aset .glb dan NPC.js memakai
// import.meta.glob, keduanya khusus Vite. Karena itu modul dimuat lewat server
// Vite (ssrLoadModule) alih-alih `import` biasa dari Node.
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error'
});
const { NPCManager } = await server.ssrLoadModule('/src/characters/NPCManager.js');
const { HOLD_DISTANCE } = await server.ssrLoadModule('/src/characters/NPC.js');

let failures = 0;
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures++;
    console.log(`  FAIL ${label} ${detail}`);
  }
}

/** Jalan lurus di sepanjang sumbu Z pada -6 < x < 6. */
const roads = {
  isOnAsphalt: (x, _z, margin = 0) => Math.abs(x) < 6 + margin,
  getSurfaceHeight: () => 0.1
};

const planet = {
  getBounds: () => ({ maxX: 150, maxZ: 60 }),
  getGroundHeight: () => 0,
  surfaceY: 0
};

/** NPC tiruan: hanya field yang dibaca updateWander(). */
function fakeNPC(x, z, extra = {}) {
  const npc = {
    group: new THREE.Group(),
    canWander: true,
    isTalking: false,
    walkSpeed: 0,
    wanderTarget: null,
    wanderPause: 0,
    homePosition: new THREE.Vector3(x, 0, z),
    turnTowards(targetY, smoothing) {
      const delta = targetY - this.group.rotation.y;
      this.group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * smoothing;
    },
    ...extra
  };
  npc.group.position.set(x, 0, z);
  return npc;
}

/**
 * NPCManager tidak diinstansiasi lewat `new` karena constructor-nya langsung
 * memanggil spawnNPCs() → NPC → document (tidak ada di Node). Prototype dipakai
 * langsung dengan dependensi tiruan di atas.
 */
function makeManager(colliders = []) {
  const manager = Object.create(NPCManager.prototype);
  manager.planet = planet;
  manager.roads = roads;
  manager.colliders = colliders;
  manager.npcs = [];
  manager.usedPositions = [];
  return manager;
}

const DT = 1 / 60;
const MINUTES = 3;
const FRAMES = Math.round(60 * 60 * MINUTES);

console.log('\n[Wander: NPC tetap di area aman selama 3 menit simulasi]');
{
  const colliders = [{ position: new THREE.Vector3(30, 0, -22), radius: 3 }];
  const manager = makeManager(colliders);
  // NPC dimulai di sisi kanan jalan, di luar aspal.
  const npc = fakeNPC(30, -30);
  manager.npcs = [npc];

  let maxDrift = 0;
  let onAsphalt = 0;
  let inCollider = 0;
  let framesWalking = 0;
  let maxSpeed = 0;

  for (let i = 0; i < FRAMES; i++) {
    manager.updateWander(npc, DT, null);
    const p = npc.group.position;
    maxDrift = Math.max(maxDrift, Math.hypot(p.x - 30, p.z + 30));
    if (roads.isOnAsphalt(p.x, p.z)) onAsphalt++;
    if (manager.hitsCollider(p.x, p.z)) inCollider++;
    if (npc.walkSpeed > 0.01) framesWalking++;
    maxSpeed = Math.max(maxSpeed, npc.walkSpeed);
  }

  // WANDER_RADIUS = 7; toleransi kecil untuk langkah terakhir sebelum tiba.
  check('tidak keluar radius wander', maxDrift <= 7.6, `maxDrift=${maxDrift.toFixed(2)}`);
  check('tidak pernah menginjak aspal', onAsphalt === 0, `frame di aspal=${onAsphalt}`);
  check('tidak pernah masuk collider', inCollider === 0, `frame di collider=${inCollider}`);
  check('NPC benar-benar berjalan', framesWalking > 60, `frame jalan=${framesWalking}`);
  check('kecepatan wajar (< kecepatan pemain)', maxSpeed <= 1.06, `maxSpeed=${maxSpeed.toFixed(3)}`);
  check('posisi Y mengikuti permukaan', Math.abs(npc.group.position.y - 0.1) < 1e-6,
    `y=${npc.group.position.y}`);
  check('ada jeda berdiri di antara langkah', framesWalking < FRAMES * 0.95,
    `frame jalan=${framesWalking}/${FRAMES}`);
}

console.log('\n[Wander berhenti saat pemain dekat atau sedang mengobrol]');
{
  const manager = makeManager();
  const npc = fakeNPC(30, -30);
  const player = new THREE.Vector3(31, 0, -30);   // ~1 unit, jauh di dalam HOLD

  for (let i = 0; i < 300; i++) manager.updateWander(npc, DT, player);
  const held = npc.group.position.clone();
  check('berhenti melangkah saat pemain dekat', npc.walkSpeed === 0);
  check('tidak bergeser saat pemain dekat',
    held.distanceTo(new THREE.Vector3(30, held.y, -30)) < 1e-9,
    `pos=${held.x.toFixed(3)},${held.z.toFixed(3)}`);
  check('tujuan lama dilupakan', npc.wanderTarget === null);

  // Pemain menjauh → NPC kembali berkeliaran setelah jeda.
  const far = new THREE.Vector3(80, 0, -30);
  let resumed = false;
  for (let i = 0; i < 1800 && !resumed; i++) {
    manager.updateWander(npc, DT, far);
    if (npc.walkSpeed > 0.01) resumed = true;
  }
  check('kembali berjalan setelah pemain menjauh', resumed);

  npc.isTalking = true;
  for (let i = 0; i < 120; i++) manager.updateWander(npc, DT, far);
  check('berhenti melangkah saat mengobrol', npc.walkSpeed === 0);
  npc.isTalking = false;
}

console.log('\n[NPC berpose tetap tidak berkeliaran]');
{
  const manager = makeManager();
  const npc = fakeNPC(30, -30, { canWander: false });
  const start = npc.group.position.clone();
  for (let i = 0; i < 600; i++) manager.updateWander(npc, DT, null);
  check('posisi tidak berubah', npc.group.position.distanceTo(start) < 1e-9);
  check('walkSpeed tetap 0', npc.walkSpeed === 0);
}

console.log('\n[Area tertutup: NPC tidak macet atau melempar error]');
{
  // Home berada di tengah aspal → tidak ada tujuan valid sama sekali.
  const manager = makeManager();
  const npc = fakeNPC(0, 0);
  for (let i = 0; i < 600; i++) manager.updateWander(npc, DT, null);
  check('tetap diam tanpa tujuan valid', npc.walkSpeed === 0);
  check('tujuan tetap null', npc.wanderTarget === null);
  check('jeda diperbarui, bukan minus tak terbatas', npc.wanderPause > -1,
    `pause=${npc.wanderPause.toFixed(2)}`);
}

console.log('\n[Konstanta jarak interaksi]');
check('HOLD_DISTANCE diekspor sebagai angka', typeof HOLD_DISTANCE === 'number' && HOLD_DISTANCE > 0,
  `HOLD_DISTANCE=${HOLD_DISTANCE}`);

console.log(failures === 0 ? '\nSEMUA PEMERIKSAAN LULUS' : `\n${failures} PEMERIKSAAN GAGAL`);
await server.close();
process.exitCode = failures === 0 ? 0 : 1;
