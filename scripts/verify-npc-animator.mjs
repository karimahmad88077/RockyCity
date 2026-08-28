// Skrip verifikasi sekali pakai: memastikan NPCAnimator memetakan bone,
// menghasilkan rotasi yang berubah tiap frame, dan tetap dalam batas wajar.
import * as THREE from 'three';
import { NPCAnimator } from '../src/characters/NPCAnimator.js';

/** Rig uji bergaya Quaternius (nama bone sama seperti model NPC asli). */
function buildRig(names) {
  const root = new THREE.Object3D();
  const bones = new Map();
  const make = (name, parent, y = 0.2) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(0, y, 0);
    parent.add(bone);
    bones.set(name, bone);
    return bone;
  };

  const hips = make(names.hips, root, 1);
  const spine = make(names.spine, hips);
  const chest = make(names.chest, spine);
  const neck = make(names.neck, chest);
  make(names.head, neck, 0.15);

  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1;
    const shoulder = make(names[`shoulder${side}`], chest, 0.1);
    shoulder.position.x = 0.15 * sign;
    // A-pose: lengan terentang menyamping supaya relaxRestPose() punya kerja.
    const upper = make(names[`upperArm${side}`], shoulder);
    upper.position.set(0.25 * sign, 0, 0);
    const lower = make(names[`lowerArm${side}`], upper);
    lower.position.set(0.25 * sign, 0, 0);
    const hand = make(names[`hand${side}`], lower);
    hand.position.set(0.2 * sign, 0, 0);

    const leg = make(names[`upperLeg${side}`], hips, -0.1);
    leg.position.x = 0.1 * sign;
    const shin = make(names[`lowerLeg${side}`], leg, -0.4);
    make(names[`foot${side}`], shin, -0.4);
  }

  root.updateMatrixWorld(true);
  return { root, bones };
}

const QUATERNIUS = {
  hips: 'Stomach', spine: 'Torso', chest: 'Chest', neck: 'Neck', head: 'Head',
  shoulderL: 'Shoulder.L', shoulderR: 'Shoulder.R',
  upperArmL: 'UpperArm.L', upperArmR: 'UpperArm.R',
  lowerArmL: 'LowerArm.L', lowerArmR: 'LowerArm.R',
  handL: 'Hand.L', handR: 'Hand.R',
  upperLegL: 'UpperLeg.L', upperLegR: 'UpperLeg.R',
  lowerLegL: 'LowerLeg.L', lowerLegR: 'LowerLeg.R',
  footL: 'Foot.L', footR: 'Foot.R'
};

const POLIS = {
  hips: 'hips', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head',
  shoulderL: 'LeftShoulder', shoulderR: 'RightShoulder',
  upperArmL: 'LeftArm', upperArmR: 'RightArm',
  lowerArmL: 'LeftElbow', lowerArmR: 'RightElbow',
  handL: 'LeftHand', handR: 'RightHand',
  upperLegL: 'LeftLeg', upperLegR: 'RightLeg',
  lowerLegL: 'LeftKnee', lowerLegR: 'RightKnee',
  footL: 'LeftFoot', footR: 'RightFoot'
};

// Nama bone yang SEBENARNYA dilihat runtime. GLTFLoader menjalankan
// PropertyBinding.sanitizeNodeName pada setiap nama node dan fungsi itu membuang
// titik, jadi `UpperArm.L` di Blender menjadi `UpperArmL` di dalam game. Kasus
// ini menjaga agar BONE_ALIASES tidak kembali hanya mengenali varian bertitik.
const QUATERNIUS_SANITIZED = {
  hips: 'Stomach', spine: 'Torso', chest: 'Chest', neck: 'Neck', head: 'Head',
  shoulderL: 'ShoulderL', shoulderR: 'ShoulderR',
  upperArmL: 'UpperArmL', upperArmR: 'UpperArmR',
  lowerArmL: 'LowerArmL', lowerArmR: 'LowerArmR',
  handL: 'HandL', handR: 'HandR',
  upperLegL: 'UpperLegL', upperLegR: 'UpperLegR',
  lowerLegL: 'LowerLegL', lowerLegR: 'LowerLegR',
  footL: 'FootL', footR: 'FootR'
};

// Rig npc5.glb/xealist.glb: ejaan `Upperarm`, `ForeArm`, `Thigh`, dan sufiks
// angka Blender pada tulang tungkai bawah (`ShinL001`). Bone panggul di rig ini
// bernama `Bone`, bukan `Hips`.
const RIG_MIXAMO_LIKE = {
  hips: 'Bone', spine: 'Spine', chest: 'Chest', neck: 'neck', head: 'head',
  shoulderL: 'ShoulderL', shoulderR: 'ShoulderR',
  upperArmL: 'UpperarmL', upperArmR: 'UpperarmR',
  lowerArmL: 'ForeArmL', lowerArmR: 'ForeArmR',
  handL: 'handL', handR: 'handR',
  upperLegL: 'ThighL', upperLegR: 'ThighR',
  lowerLegL: 'ShinL001', lowerLegR: 'ShinR001',
  footL: 'footL', footR: 'footR'
};

let failures = 0;
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures++;
    console.log(`  FAIL ${label} ${detail}`);
  }
}

function runCase(label, names, options) {
  console.log(`\n[${label}]`);
  const { root, bones } = buildRig(names);
  const animator = new NPCAnimator(root, options);

  check('init() memetakan rig', animator.init() === true);
  const mapped = Object.keys(animator.rig);
  // Rig Quaternius asli (npc5.glb: Stomach → Chest, tanpa bone panggul
  // terpisah) hanya punya 18 slot: slot `spine` mengklaim Stomach sehingga
  // `hips` memang kosong. Rig polis.glb punya hips + spine lengkap (19).
  check(`slot bone terpetakan cukup (${mapped.length})`, mapped.length >= 18,
    `terpetakan: ${mapped.join(',')}`);
  const wajib = ['head', 'neck', 'chest', 'spine', 'upperArmL', 'upperArmR',
    'lowerArmL', 'lowerArmR', 'handL', 'handR', 'upperLegL', 'upperLegR',
    'lowerLegL', 'lowerLegR', 'footL', 'footR'];
  const hilang = wajib.filter(slot => !animator.rig[slot]);
  check('semua slot penting terpetakan', hilang.length === 0, `hilang: ${hilang.join(',')}`);

  // Setiap slot harus memakai bone yang berbeda.
  const unique = new Set(mapped.map(slot => animator.rig[slot].bone.name));
  check('tidak ada bone dipakai dua slot', unique.size === mapped.length);

  // relaxRestPose() harus menurunkan lengan A-pose.
  const armBefore = bones.get(names.upperArmL).quaternion.clone();
  animator.relaxRestPose();
  animator.update(1 / 60, 0);
  root.updateMatrixWorld(true);
  const armAfter = bones.get(names.upperArmL).quaternion.clone();
  check('relaxRestPose() mengubah pose lengan', armBefore.angleTo(armAfter) > 0.15,
    `delta=${armBefore.angleTo(armAfter).toFixed(3)} rad`);

  const handY = new THREE.Vector3().setFromMatrixPosition(bones.get(names.handL).matrixWorld).y;
  const shoulderY = new THREE.Vector3().setFromMatrixPosition(bones.get(names.shoulderL).matrixWorld).y;
  check('tangan turun di bawah bahu', handY < shoulderY,
    `hand=${handY.toFixed(3)} shoulder=${shoulderY.toFixed(3)}`);

  // Idle: pose harus berubah antar frame (bernapas), tapi tetap halus.
  // Rotasi diukur di ruang dunia karena napas/goyangan diterapkan pada
  // chest/spine/neck — quaternion lokal `head` sendiri bisa tetap diam.
  const headBone = bones.get(names.head);
  const idleSamples = [];
  for (let i = 0; i < 240; i++) {
    animator.update(1 / 60, 0);
    root.updateMatrixWorld(true);
    idleSamples.push(new THREE.Quaternion().setFromRotationMatrix(headBone.matrixWorld));
  }
  // Bandingkan rentang maksimum, bukan dua frame tertentu, supaya hasil tidak
  // bergantung pada fase gerakan periodik.
  let idleMoved = 0;
  for (const q of idleSamples) idleMoved = Math.max(idleMoved, idleSamples[0].angleTo(q));
  check('kepala bergerak saat idle', idleMoved > 0.002, `delta=${idleMoved.toFixed(4)} rad`);

  const allFinite = idleSamples.every(q => [q.x, q.y, q.z, q.w].every(Number.isFinite));
  check('semua quaternion finite', allFinite);

  let maxJump = 0;
  for (let i = 1; i < idleSamples.length; i++) {
    maxJump = Math.max(maxJump, idleSamples[i - 1].angleTo(idleSamples[i]));
  }
  check('tidak ada lompatan pose mendadak', maxJump < 0.12, `maxJump=${maxJump.toFixed(4)} rad`);

  // Jalan: kaki harus mengayun (kecuali NPC duduk).
  const legBone = bones.get(names.upperLegL);
  let legMin = Infinity;
  let legMax = -Infinity;
  for (let i = 0; i < 180; i++) {
    animator.update(1 / 60, 1.6);
    const angle = new THREE.Euler().setFromQuaternion(legBone.quaternion, 'YXZ').x;
    legMin = Math.min(legMin, angle);
    legMax = Math.max(legMax, angle);
  }
  const legRange = legMax - legMin;
  if (options.sitting) {
    check('NPC duduk: kaki tidak mengayun', legRange < 0.05, `range=${legRange.toFixed(4)} rad`);
  } else {
    check('siklus jalan mengayunkan kaki', legRange > 0.3, `range=${legRange.toFixed(3)} rad`);
  }

  // lookAt(): kepala menoleh ke target dan kembali saat target null.
  animator.lookAt(new THREE.Vector3(4, 1.4, 0));
  check('lookAt() menghasilkan yaw', Math.abs(animator.headYawTarget) > 10,
    `yaw=${animator.headYawTarget.toFixed(1)}deg`);
  check('yaw dibatasi <= 68 derajat', Math.abs(animator.headYawTarget) <= 68);
  animator.lookAt(null);
  check('lookAt(null) mengembalikan pandangan', animator.headYawTarget === 0);

  // setTalking() mengganti gestur ke pool bicara.
  animator.setTalking(true);
  for (let i = 0; i < 30; i++) animator.update(1 / 60, 0);
  check('setTalking(true) memilih gestur bicara',
    animator.gesture !== null &&
      ['talkOpenHands', 'talkPointing', 'talkNod'].includes(animator.gesture.name),
    `gesture=${animator.gesture?.name}`);
  animator.setTalking(false);
  for (let i = 0; i < 30; i++) animator.update(1 / 60, 0);
  check('talkBlend turun setelah selesai bicara', animator.talkBlend < 0.9,
    `talkBlend=${animator.talkBlend.toFixed(3)}`);
}

runCase('Rig Quaternius (npc1/npc4/npc5/BakeryNPC)', QUATERNIUS, { energy: 1, rate: 1, seed: 0.4 });
runCase('Rig Quaternius pasca-sanitasi GLTFLoader (tanpa titik)', QUATERNIUS_SANITIZED,
  { energy: 1, rate: 1, seed: 0.4 });
runCase('Rig npc5/xealist (Upperarm, ForeArm, ShinL001)', RIG_MIXAMO_LIKE,
  { energy: 1, rate: 1, seed: 0.7 });
runCase('Rig polis.glb', POLIS, { energy: 1, rate: 1, seed: 1.1 });
runCase('NPC duduk (Nenek Tini)', QUATERNIUS, { sitting: true, energy: 0.55, rate: 0.9, seed: 2 });

// Model tanpa bone harus ditolak dengan rapi, bukan melempar error.
console.log('\n[Model tanpa rig]');
const plain = new THREE.Object3D();
plain.add(new THREE.Object3D());
const noRig = new NPCAnimator(plain);
check('init() mengembalikan false', noRig.init() === false);
noRig.update(0.016, 1);
check('update() aman dipanggil tanpa rig', true);

console.log(failures === 0 ? '\nSEMUA PEMERIKSAAN LULUS' : `\n${failures} PEMERIKSAAN GAGAL`);
// process.exitCode (bukan process.exit) supaya seluruh output stdout sempat
// tertulis sebelum proses berakhir.
process.exitCode = failures === 0 ? 0 : 1;

