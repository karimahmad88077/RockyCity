// Verifikasi kontrol sentuh: analog jalan di zona kiri, geser kamera di zona
// kanan, dan tap singkat yang tetap memicu interaksi NPC.
// InputManager/CameraController hanya bergantung pada three + DOM, jadi cukup
// dijalankan di Node dengan stub DOM minimal (tanpa server Vite).
import * as THREE from 'three';

let failures = 0;
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures++;
    console.log(`  FAIL ${label} ${detail}`);
  }
}

/** Elemen DOM tiruan: cukup untuk listener, classList, style, dan bounds. */
function fakeElement(id, rect = { left: 0, top: 0, width: 400, height: 300 }, size = 0) {
  const listeners = new Map();
  return {
    id,
    style: {},
    offsetWidth: size,
    offsetHeight: size,
    classList: {
      _set: new Set(),
      add(name) { this._set.add(name); },
      remove(name) { this._set.delete(name); },
      contains(name) { return this._set.has(name); }
    },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    removeEventListener() {},
    getBoundingClientRect: () => ({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height
    }),
    dispatch(type, event) {
      (listeners.get(type) || []).forEach(handler => handler(event));
    }
  };
}

/** Objek Touch tiruan sesuai bentuk yang dibaca kode kontrol. */
function touch(identifier, clientX, clientY) {
  return { identifier, clientX, clientY };
}

function touchEvent(changed, all = changed) {
  return {
    changedTouches: changed.slice(),
    touches: all.slice(),
    preventDefault() { this.defaultPrevented = true; },
    defaultPrevented: false
  };
}

const elements = {
  'mobile-controls': fakeElement('mobile-controls'),
  // Zona kiri/kanan masing-masing separuh layar 800x360 (landscape ponsel).
  'move-zone': fakeElement('move-zone', { left: 0, top: 0, width: 400, height: 360 }),
  'look-zone': fakeElement('look-zone', { left: 400, top: 0, width: 400, height: 360 }),
  'joystick-base': fakeElement('joystick-base', undefined, 104),
  'joystick-thumb': fakeElement('joystick-thumb', undefined, 46),
  'interact-btn': fakeElement('interact-btn', undefined, 62)
};

globalThis.window = {
  ontouchstart: null,
  innerWidth: 800,
  innerHeight: 360,
  addEventListener() {},
  removeEventListener() {}
};
Object.defineProperty(globalThis, 'navigator', {
  value: { maxTouchPoints: 5 },
  configurable: true,
  writable: true
});
globalThis.document = { getElementById: (id) => elements[id] || null };
if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => Date.now() };
}

const { InputManager } = await import('../src/utils/InputManager.js');
const { CameraController } = await import('../src/camera/CameraController.js');

const moveZone = elements['move-zone'];
const lookZone = elements['look-zone'];
const joystickBase = elements['joystick-base'];
const joystickThumb = elements['joystick-thumb'];

console.log('\n[Analog jalan: zona kiri]');
const input = new InputManager();
check('perangkat sentuh terdeteksi', input.isMobile === true);
check('kontrol mobile diaktifkan', elements['mobile-controls'].classList.contains('is-active'));

// Sentuh di tengah zona kiri → lingkaran analog muncul di titik jari.
moveZone.dispatch('touchstart', touchEvent([touch(1, 200, 200)]));
check('analog aktif setelah sentuh', input.joystickActive === true);
check('lingkaran analog tampil', joystickBase.classList.contains('is-active'));
check('titik tumpu mengikuti jari',
  joystickBase.style.left === '200px' && joystickBase.style.top === '200px',
  `(left=${joystickBase.style.left}, top=${joystickBase.style.top})`);

input.update();
check('diam saat jari belum digeser', input.moveDirection.lengthSq() === 0);

// Geser penuh ke kanan → moveDirection.x mendekati 1, y nol.
moveZone.dispatch('touchmove', touchEvent([touch(1, 200 + input.maxJoystickDistance * 2, 200)]));
input.update();
check('geser kanan → x positif maksimum', Math.abs(input.moveDirection.x - 1) < 1e-6,
  `(x=${input.moveDirection.x})`);
check('geser kanan → y nol', Math.abs(input.moveDirection.y) < 1e-6, `(y=${input.moveDirection.y})`);

// Geser ke atas → y negatif (dipetakan ke maju di Player.update).
moveZone.dispatch('touchmove', touchEvent([touch(1, 200, 200 - input.maxJoystickDistance * 2)]));
input.update();
check('geser atas → y negatif maksimum', Math.abs(input.moveDirection.y + 1) < 1e-6,
  `(y=${input.moveDirection.y})`);

// Dead zone: geseran sangat kecil diabaikan.
moveZone.dispatch('touchmove', touchEvent([touch(1, 203, 200)]));
input.update();
check('dead zone menahan getaran jari kecil', input.moveDirection.lengthSq() === 0);

// Sentuhan jari lain di zona kiri tidak boleh membajak analog yang aktif.
const centerBeforeSecondTouch = input.joystickCenter.clone();
moveZone.dispatch('touchstart', touchEvent([touch(2, 60, 60)], [touch(1, 203, 200), touch(2, 60, 60)]));
check('jari kedua tidak memindah titik tumpu', input.joystickCenter.equals(centerBeforeSecondTouch));
check('id jari analog tetap', input.joystickTouchId === 1);

moveZone.dispatch('touchend', touchEvent([touch(1, 203, 200)], []));
input.update();
check('analog lepas → berhenti', input.moveDirection.lengthSq() === 0 && input.joystickActive === false);
check('lingkaran analog disembunyikan', joystickBase.classList.contains('is-active') === false);
check('thumb kembali ke pusat', joystickThumb.style.transform === 'translate(-50%, -50%)');

console.log('\n[Titik tumpu dijaga di dalam zona kiri]');
moveZone.dispatch('touchstart', touchEvent([touch(3, 2, 358)]));
const baseRadius = joystickBase.offsetWidth / 2;
const baseLeft = parseFloat(joystickBase.style.left);
const baseTop = parseFloat(joystickBase.style.top);
check('tidak terpotong tepi kiri', baseLeft >= baseRadius - 1e-6, `(left=${baseLeft})`);
check('tidak terpotong tepi bawah', baseTop <= 360 - baseRadius + 1e-6, `(top=${baseTop})`);
moveZone.dispatch('touchend', touchEvent([touch(3, 2, 358)], []));

console.log('\n[Tap singkat di zona analog tetap memanggil onTap]');
let tapped = null;
input.onTap = (x, y) => { tapped = { x, y }; };
moveZone.dispatch('touchstart', touchEvent([touch(4, 150, 150)]));
moveZone.dispatch('touchend', touchEvent([touch(4, 152, 151)], []));
check('onTap terpanggil pada tap singkat',
  tapped !== null && tapped.x === 152 && tapped.y === 151, JSON.stringify(tapped));

tapped = null;
moveZone.dispatch('touchstart', touchEvent([touch(5, 150, 150)]));
moveZone.dispatch('touchmove', touchEvent([touch(5, 150, 90)]));
moveZone.dispatch('touchend', touchEvent([touch(5, 150, 90)], []));
check('geseran jauh bukan tap', tapped === null);

console.log('\n[Analog dilepas paksa saat dialog terbuka]');
moveZone.dispatch('touchstart', touchEvent([touch(6, 200, 200)]));
moveZone.dispatch('touchmove', touchEvent([touch(6, 200 + input.maxJoystickDistance * 2, 200)]));
input.update();
check('analog sedang aktif sebelum dialog', input.moveDirection.lengthSq() > 0);
input.releaseJoystick();
input.update();
check('releaseJoystick menghentikan gerak', input.moveDirection.lengthSq() === 0);
check('status analog kembali idle', input.joystickActive === false && input.joystickTouchId === null);
check('releaseJoystick aman dipanggil ulang', (() => {
  input.releaseJoystick();
  return input.moveDirection.lengthSq() === 0;
})());

console.log('\n[Geser kamera: zona kanan]');
const camera = new THREE.PerspectiveCamera(60, 800 / 360, 0.1, 1200);
const controller = new CameraController(camera, { style: {} });
const startAngle = controller.orbitAngle;
const startPitch = controller.orbitPitch;

lookZone.dispatch('touchstart', touchEvent([touch(10, 600, 180)]));
check('kamera masuk mode drag', controller.isDragging === true);

lookZone.dispatch('touchmove', touchEvent([touch(10, 700, 180)]));
check('geser kanan memutar orbitAngle', controller.orbitAngle < startAngle,
  `(${startAngle} → ${controller.orbitAngle})`);

const angleAfterYaw = controller.orbitAngle;
lookZone.dispatch('touchmove', touchEvent([touch(10, 700, 230)]));
check('geser vertikal menaikkan pitch', controller.orbitPitch > startPitch,
  `(${startPitch} → ${controller.orbitPitch})`);
check('yaw tidak berubah tanpa geser horizontal', controller.orbitAngle === angleAfterYaw);

for (let i = 0; i < 40; i++) {
  lookZone.dispatch('touchmove', touchEvent([touch(10, 700, 230 + (i + 1) * 40)]));
}
check('pitch tetap dalam batas aman', controller.orbitPitch <= Math.PI / 2.6 + 1e-9,
  `(pitch=${controller.orbitPitch})`);

lookZone.dispatch('touchend', touchEvent([touch(10, 700, 230)], []));
check('drag kamera berhenti saat jari lepas', controller.isDragging === false);

console.log('\n[Pinch dua jari mengubah jarak kamera]');
// Perekam tap dipasang lebih awal untuk memastikan gestur cubit/lanjutan tidak
// pernah salah dilaporkan sebagai tap NPC.
let cameraTapProbe = null;
controller.onTap = (x, y) => { cameraTapProbe = { x, y }; };
const distanceBefore = controller.distance;
// Browser mengirim touchstart terpisah untuk setiap jari baru.
lookZone.dispatch('touchstart', touchEvent([touch(20, 500, 180)]));
lookZone.dispatch('touchstart', touchEvent(
  [touch(21, 700, 180)],
  [touch(20, 500, 180), touch(21, 700, 180)]
));
check('dua jari di zona kamera membatalkan mode drag', controller.isDragging === false);
lookZone.dispatch('touchmove', touchEvent(
  [touch(21, 900, 180)],
  [touch(20, 500, 180), touch(21, 900, 180)]
));
check('jari direnggangkan → kamera mendekat', controller.distance < distanceBefore,
  `(${distanceBefore} → ${controller.distance})`);

const distanceAfterSpread = controller.distance;
lookZone.dispatch('touchmove', touchEvent(
  [touch(21, 600, 180)],
  [touch(20, 500, 180), touch(21, 600, 180)]
));
check('jari didekatkan → kamera menjauh', controller.distance > distanceAfterSpread,
  `(${distanceAfterSpread} → ${controller.distance})`);
check('jarak kamera tetap di rentang valid',
  controller.distance >= controller.minDistance && controller.distance <= controller.maxDistance);

console.log('\n[Satu jari lepas saat cubit → lanjut memutar kamera]');
// Regresi: dulu jari sisa masih dianggap cubitan sehingga geseran horizontal
// malah zoom in/out, bukan memutar pandangan.
lookZone.dispatch('touchend', touchEvent([touch(21, 600, 180)], [touch(20, 500, 180)]));
check('jari sisa langsung mengambil alih rotasi', controller.isDragging === true);
const distanceAfterPinch = controller.distance;
const angleBeforeResume = controller.orbitAngle;
lookZone.dispatch('touchmove', touchEvent([touch(20, 620, 180)], [touch(20, 620, 180)]));
check('geser kanan memutar kamera, bukan zoom', controller.orbitAngle < angleBeforeResume,
  `(${angleBeforeResume} → ${controller.orbitAngle})`);
check('jarak kamera tidak berubah saat memutar',
  Math.abs(controller.distance - distanceAfterPinch) < 1e-9,
  `(${distanceAfterPinch} → ${controller.distance})`);
check('pelepasan jari cubitan tidak dianggap tap', cameraTapProbe === null);
lookZone.dispatch('touchend', touchEvent([touch(20, 620, 180)], []));
check('semua jari lepas → drag berhenti', controller.isDragging === false);

console.log('\n[Sentuh ulang setelah semua jari lepas]');
const angleBeforeRetouch = controller.orbitAngle;
const distanceBeforeRetouch = controller.distance;
lookZone.dispatch('touchstart', touchEvent([touch(40, 600, 180)]));
check('sentuhan baru kembali ke mode drag', controller.isDragging === true);
lookZone.dispatch('touchmove', touchEvent([touch(40, 500, 180)]));
check('geser kiri memutar kamera arah sebaliknya', controller.orbitAngle > angleBeforeRetouch,
  `(${angleBeforeRetouch} → ${controller.orbitAngle})`);
check('sentuhan baru tidak mengubah zoom',
  Math.abs(controller.distance - distanceBeforeRetouch) < 1e-9);
lookZone.dispatch('touchend', touchEvent([touch(40, 500, 180)], []));

console.log('\n[Jempol analog menempel + jari kamera menyentuh ulang]');
// Skenario laporan pemain: satu tangan lepas lalu menyentuh layar lagi saat
// jempol kiri masih di analog. `event.touches` memuat kedua jari, sehingga versi
// lama mengira ini cubitan → geser kiri jadi zoom in, geser kanan zoom out.
const thumbOnMoveZone = touch(50, 120, 250);
const angleBeforeMixed = controller.orbitAngle;
const distanceBeforeMixed = controller.distance;
lookZone.dispatch('touchstart', touchEvent(
  [touch(51, 600, 180)],
  [thumbOnMoveZone, touch(51, 600, 180)]
));
check('jari kamera tetap mode drag walau ada jari di zona analog',
  controller.isDragging === true);
lookZone.dispatch('touchmove', touchEvent(
  [touch(51, 520, 180)],
  [thumbOnMoveZone, touch(51, 520, 180)]
));
check('geser kiri memutar kamera (bukan zoom in)', controller.orbitAngle > angleBeforeMixed,
  `(${angleBeforeMixed} → ${controller.orbitAngle})`);
check('zoom tidak tersentuh oleh jari di zona analog',
  Math.abs(controller.distance - distanceBeforeMixed) < 1e-9,
  `(${distanceBeforeMixed} → ${controller.distance})`);

const angleBeforeRightSwipe = controller.orbitAngle;
lookZone.dispatch('touchmove', touchEvent(
  [touch(51, 700, 180)],
  [thumbOnMoveZone, touch(51, 700, 180)]
));
check('geser kanan memutar balik (bukan zoom out)', controller.orbitAngle < angleBeforeRightSwipe,
  `(${angleBeforeRightSwipe} → ${controller.orbitAngle})`);
lookZone.dispatch('touchend', touchEvent([touch(51, 700, 180)], [thumbOnMoveZone]));
check('drag berhenti walau jari analog masih menempel', controller.isDragging === false);

console.log('\n[Tap singkat di zona kamera memanggil onTap]');
let cameraTap = null;
controller.onTap = (x, y) => { cameraTap = { x, y }; };
lookZone.dispatch('touchstart', touchEvent([touch(30, 640, 200)]));
lookZone.dispatch('touchend', touchEvent([touch(30, 643, 202)], []));
check('onTap kamera terpanggil', cameraTap !== null && cameraTap.x === 643, JSON.stringify(cameraTap));

cameraTap = null;
lookZone.dispatch('touchstart', touchEvent([touch(31, 640, 200)]));
lookZone.dispatch('touchmove', touchEvent([touch(31, 740, 200)]));
lookZone.dispatch('touchend', touchEvent([touch(31, 740, 200)], []));
check('geser kamera tidak dianggap tap', cameraTap === null);

console.log('\n[Jari kamera dilepas paksa saat dialog terbuka]');
// Zona kamera disembunyikan saat dialog → touchend tidak pernah datang.
lookZone.dispatch('touchstart', touchEvent([touch(60, 600, 180)]));
lookZone.dispatch('touchstart', touchEvent(
  [touch(61, 700, 180)],
  [touch(60, 600, 180), touch(61, 700, 180)]
));
controller.releaseTouches();
check('releaseTouches mematikan mode drag', controller.isDragging === false);
const distanceAfterRelease = controller.distance;
const angleAfterRelease = controller.orbitAngle;
// Sentuhan tunggal berikutnya harus kembali memutar kamera, bukan zoom.
lookZone.dispatch('touchstart', touchEvent([touch(62, 600, 180)]));
check('sentuhan setelah dialog kembali memutar kamera', controller.isDragging === true);
lookZone.dispatch('touchmove', touchEvent([touch(62, 680, 180)]));
check('yaw berubah setelah releaseTouches', controller.orbitAngle < angleAfterRelease);
check('zoom tidak berubah setelah releaseTouches',
  Math.abs(controller.distance - distanceAfterRelease) < 1e-9);
lookZone.dispatch('touchend', touchEvent([touch(62, 680, 180)], []));

console.log('\n[Keyboard desktop tetap berfungsi]');
input.keys.w = true;
input.update();
check('W → maju (y negatif)', Math.abs(input.moveDirection.y + 1) < 1e-6, `(y=${input.moveDirection.y})`);
input.keys.w = false;
input.keys.d = true;
input.update();
check('D → kanan (x positif)', Math.abs(input.moveDirection.x - 1) < 1e-6, `(x=${input.moveDirection.x})`);
input.keys.d = false;

if (failures > 0) {
  console.log(`\n${failures} PEMERIKSAAN GAGAL`);
  process.exit(1);
}
console.log('\nSEMUA PEMERIKSAAN LULUS');
