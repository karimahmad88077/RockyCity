import * as THREE from 'three';

/**
 * ANIMATOR PROSEDURAL UNTUK NPC
 * ============================================================
 * Seluruh model NPC di src/assets/npcs hanya berisi pose statis (klip yang ada
 * cuma 2 keyframe STEP), sehingga tanpa animator ini semua NPC berdiri kaku.
 * Kelas ini menambahkan gerakan manusiawi di atas pose model: bernapas,
 * memindahkan berat badan, menoleh, gestur bicara, dan siklus jalan.
 *
 * CARA KERJA
 * ------------------------------------------------------------
 * Sumbu lokal setiap bone pada model-model ini tidak seragam (mis. bind pose
 * Shoulder.L = [180, -63, 63] derajat), jadi memutar bone langsung di ruang
 * lokalnya akan menghasilkan arah yang tidak terduga. Karena itu semua gerakan
 * di sini ditulis dalam RUANG MODEL yang konsisten:
 *
 *    +Y = atas        +Z = arah pandang NPC       +X = sisi kiri NPC
 *
 * lalu dikonversi ke ruang bone dengan rumus:
 *
 *    localQuat = inv(parentModel) * offsetModel * (parentModel * restLocal)
 *
 * `parentModel` adalah rotasi parent bone relatif root model dan `restLocal`
 * adalah rotasi lokal bone pada pose awal. Keduanya dibaca sekali lewat init()
 * SETELAH AnimationMixer diperbarui, sehingga pose asli model (mis. pose duduk
 * Nenek Tini) tetap menjadi dasar gerakan.
 *
 * Konvensi arah putaran (offset kecil, derajat):
 *   sumbu X positif  → menunduk / lengan & kaki mengayun ke belakang
 *   sumbu Y positif  → menoleh & memutar badan ke kiri NPC
 *   sumbu Z positif  → miring/terangkat ke arah +X (sisi kiri NPC)
 */

const DEG = Math.PI / 180;
const BONE_ALIASES = {
  hips: ['Hips', 'hips', 'Hip', 'Stomach', 'Pelvis', 'Bone'],
  spine: ['Spine', 'spine', 'Stomach', 'Torso'],
  chest: ['Chest', 'chest', 'UpperChest', 'Spine', 'spine', 'Torso'],

  neck: ['Neck', 'neck'],
  head: ['Head', 'head'],
  shoulderL: ['Shoulder.L', 'LeftShoulder', 'shoulder.L'],
  shoulderR: ['Shoulder.R', 'RightShoulder', 'shoulder.R'],
  upperArmL: ['UpperArm.L', 'Upperarm.L', 'LeftArm', 'Arm.L'],
  upperArmR: ['UpperArm.R', 'Upperarm.R', 'RightArm', 'Arm.R'],
  lowerArmL: ['LowerArm.L', 'ForeArm.L', 'LeftElbow', 'Forearm.L'],
  lowerArmR: ['LowerArm.R', 'ForeArm.R', 'RightElbow', 'Forearm.R'],
  handL: ['Hand.L', 'LeftHand'],
  handR: ['Hand.R', 'RightHand'],
  upperLegL: ['UpperLeg.L', 'Thight.L', 'Thigh.L', 'LeftLeg', 'Hip.L', 'Hips.L'],
  upperLegR: ['UpperLeg.R', 'Thight.R', 'Thigh.R', 'RightLeg', 'Hip.R', 'Hips.R'],
  lowerLegL: ['LowerLeg.L', 'Shin.L', 'LeftKnee'],
  lowerLegR: ['LowerLeg.R', 'Shin.R', 'RightKnee'],
  footL: ['Foot.L', 'LeftFoot'],
  footR: ['Foot.R', 'RightFoot']
};

function normalizeBoneName(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function stripNumericSuffix(normalized) {
  return normalized.replace(/[0-9]+$/, '');
}


function pickBone(exact, stripped, aliases, taken) {
  for (const alias of aliases) {
    const bone = exact.get(normalizeBoneName(alias));
    if (bone && !taken.has(bone)) return bone;
  }
  for (const alias of aliases) {
    const bone = stripped.get(normalizeBoneName(alias));
    if (bone && !taken.has(bone)) return bone;
  }
  return null;
}

/** Satu bone yang dianimasikan beserta cache konversi ruang model → lokal. */
class Joint {
  constructor(bone, parentModelQuat) {
    this.bone = bone;
    this.invParent = parentModelQuat.clone().invert();
    this.preRest = parentModelQuat.clone().multiply(bone.quaternion.clone());
    // Koreksi pose dasar (mis. menurunkan lengan model yang masih T-pose).
    // Selalu menjadi nilai awal setiap frame.
    this.restOffset = new THREE.Euler(0, 0, 0, 'YXZ');
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._quat = new THREE.Quaternion();
  }

  /** Kembalikan ke pose dasar di awal frame. */
  reset() {
    this.euler.set(this.restOffset.x, this.restOffset.y, this.restOffset.z);
  }

  /** Tambah rotasi (derajat) pada sumbu ruang model. */
  add(x = 0, y = 0, z = 0) {
    this.euler.x += x * DEG;
    this.euler.y += y * DEG;
    this.euler.z += z * DEG;
  }

  /** Tulis hasil akhir ke bone. */
  apply() {
    this._quat.setFromEuler(this.euler);
    this.bone.quaternion
      .copy(this.invParent)
      .multiply(this._quat)
      .multiply(this.preRest);
  }
}

// ============================================================
// GESTUR IDLE
// ============================================================

const IDLE_GESTURES = [
  {
    name: 'lookAround',
    duration: 3.4,
    weight: 1,
    apply(rig, t, w) {
      const yaw = Math.sin(t * Math.PI * 2) * 34;
      rig.head?.add(Math.sin(t * Math.PI) * -4 * w, yaw * w, 0);
      rig.chest?.add(0, yaw * 0.25 * w, 0);
    }
  },
  {
    name: 'nodThinking',
    duration: 2.6,
    weight: 1,
    apply(rig, t, w) {
      const nod = Math.sin(t * Math.PI * 4) * 7 + 5;
      rig.head?.add(nod * w, 8 * w, 3 * w);
      rig.chest?.add(2 * w, 0, 0);
    }
  },
  {
    name: 'scratchHead',
    duration: 3.2,
    weight: 0.85,
    apply(rig, t, w) {
      // Lengan kanan naik ke kepala, telapak menggosok kecil.
      const reach = Math.sin(t * Math.PI);
      const rub = Math.sin(t * Math.PI * 8) * 6 * reach;
      rig.upperArmR?.add(-96 * reach * w, -18 * reach * w, -34 * reach * w);
      rig.lowerArmR?.add(-72 * reach * w, 0, -18 * reach * w);
      rig.handR?.add(rub * w, 0, -12 * reach * w);
      rig.head?.add(-6 * reach * w, -8 * reach * w, 4 * reach * w);
      rig.chest?.add(0, -5 * reach * w, 0);
    }
  },
  {
    name: 'stretch',
    duration: 3.8,
    weight: 0.9,
    apply(rig, t, w) {
      // Dua lengan terangkat ke samping-atas, badan menegang sebentar.
      const reach = Math.sin(t * Math.PI) ** 0.8;
      rig.upperArmL?.add(-58 * reach * w, 0, 38 * reach * w);
      rig.upperArmR?.add(-58 * reach * w, 0, -38 * reach * w);
      rig.lowerArmL?.add(-38 * reach * w, 0, 0);
      rig.lowerArmR?.add(-38 * reach * w, 0, 0);
      rig.chest?.add(-9 * reach * w, 0, 0);
      rig.head?.add(-11 * reach * w, 0, 0);
      rig.spine?.add(-4 * reach * w, 0, 0);
    }
  },
  {
    name: 'checkTime',
    duration: 3,
    weight: 0.9,
    apply(rig, t, w) {
      // Mengangkat pergelangan kiri lalu melihatnya.
      const reach = Math.min(1, Math.sin(t * Math.PI) * 1.4);
      rig.upperArmL?.add(-34 * reach * w, -12 * reach * w, 14 * reach * w);
      rig.lowerArmL?.add(-78 * reach * w, -26 * reach * w, 0);
      rig.handL?.add(-14 * reach * w, 0, 10 * reach * w);
      rig.head?.add(18 * reach * w, 14 * reach * w, 0);
      rig.chest?.add(4 * reach * w, 6 * reach * w, 0);
    }
  },
  {
    name: 'handsBehindBack',
    duration: 5,
    weight: 0.8,
    apply(rig, t, w) {
      // Pose santai: kedua tangan di belakang badan, sedikit bergoyang.
      const hold = Math.sin(t * Math.PI) ** 0.5;
      const sway = Math.sin(t * Math.PI * 3) * 3;
      rig.upperArmL?.add(26 * hold * w, 0, -8 * hold * w);
      rig.upperArmR?.add(26 * hold * w, 0, 8 * hold * w);
      rig.lowerArmL?.add(-24 * hold * w, 0, -26 * hold * w);
      rig.lowerArmR?.add(-24 * hold * w, 0, 26 * hold * w);
      rig.chest?.add(-3 * hold * w, sway * hold * w, 0);
      rig.head?.add(0, sway * hold * w, 0);
    }
  },
  {
    name: 'shiftWeight',
    duration: 2.8,
    weight: 1,
    apply(rig, t, w) {
      // Memindahkan berat badan ke kaki kiri lalu kembali.
      const shift = Math.sin(t * Math.PI);
      rig.hips?.add(0, 0, 6 * shift * w);
      rig.spine?.add(0, 0, -3 * shift * w);
      rig.head?.add(0, 6 * shift * w, -3 * shift * w);
      rig.upperLegR?.add(0, 0, -5 * shift * w);
    }
  }
];

// Gestur saat NPC sedang mengobrol dengan pemain.
const TALK_GESTURES = [
  {
    name: 'talkOpenHands',
    duration: 2.2,
    weight: 1,
    apply(rig, t, w) {
      const beat = Math.sin(t * Math.PI) * Math.abs(Math.sin(t * Math.PI * 3));
      rig.upperArmL?.add(-30 * beat * w, -14 * beat * w, 16 * beat * w);
      rig.upperArmR?.add(-30 * beat * w, 14 * beat * w, -16 * beat * w);
      rig.lowerArmL?.add(-52 * beat * w, 0, -10 * beat * w);
      rig.lowerArmR?.add(-52 * beat * w, 0, 10 * beat * w);
      rig.chest?.add(-3 * beat * w, 0, 0);
      rig.head?.add(-4 * beat * w, 0, 0);
    }
  },
  {
    name: 'talkPointing',
    duration: 1.9,
    weight: 1,
    apply(rig, t, w) {
      const beat = Math.sin(t * Math.PI) * (0.6 + 0.4 * Math.sin(t * Math.PI * 5));
      rig.upperArmR?.add(-46 * beat * w, 16 * beat * w, -12 * beat * w);
      rig.lowerArmR?.add(-40 * beat * w, -12 * beat * w, 0);
      rig.handR?.add(-10 * beat * w, 0, 0);
      rig.chest?.add(0, 6 * beat * w, 0);
      rig.head?.add(3 * beat * w, 4 * beat * w, 0);
    }
  },
  {
    name: 'talkNod',
    duration: 1.6,
    weight: 1,
    apply(rig, t, w) {
      const nod = Math.sin(t * Math.PI * 3) * 9;
      rig.head?.add(nod * w, 0, 2 * w);
      rig.chest?.add(nod * 0.2 * w, 0, 0);
      rig.upperArmL?.add(-12 * Math.sin(t * Math.PI) * w, 0, 6 * w);
    }
  }
];

// Envelope 0→1→0 dengan tepi halus (smoothstep di 18% awal & akhir).
function envelope(t) {
  const edge = 0.18;
  const ramp = (v) => {
    const c = THREE.MathUtils.clamp(v, 0, 1);
    return c * c * (3 - 2 * c);
  };
  if (t < edge) return ramp(t / edge);
  if (t > 1 - edge) return ramp((1 - t) / edge);
  return 1;
}

export class NPCAnimator {
  /**
   * @param {THREE.Object3D} model  Root GLTF scene milik NPC.
   * @param {object}  [options]
   * @param {boolean} [options.sitting=false]  NPC berpose duduk: tungkai dan
   *   pinggul tidak digerakkan supaya tidak menembus bangku.
   * @param {number}  [options.energy=1]  Pengali amplitudo (nenek lebih lembut).
   * @param {number}  [options.seed=0]    Menggeser fase supaya NPC tidak seragam.
   */
  constructor(model, options = {}) {
    this.model = model;
    this.sitting = options.sitting === true;
    this.energy = options.energy ?? 1;
    this.rate = options.rate ?? 1;
    this.seed = options.seed ?? Math.random() * 100;

    this.rig = {};
    this.joints = [];
    this.ready = false;

    // ---- state gestur ----
    this.gesture = null;
    this.gestureTime = 0;
    this.gestureCooldown = 1.2 + Math.random() * 2.6;
    this.lastGestureName = null;

    // ---- state lokomosi & interaksi ----
    this.time = this.seed;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.walkBlend = 0;       // 0 = berdiri, 1 = jalan penuh
    this.talkBlend = 0;       // 0 = biasa, 1 = sedang mengobrol
    this.isTalking = false;
    this.headYawTarget = 0;   // derajat, hasil menoleh ke pemain
    this.headPitchTarget = 0;
    this.headYaw = 0;
    this.headPitch = 0;

    this._localUp = new THREE.Vector3();
    this._localForward = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();
    this._worldQuat = new THREE.Quaternion();
    this._worldPos = new THREE.Vector3();
  }

  init() {
    // Dua indeks: nama ternormalisasi apa adanya, dan nama tanpa sufiks angka
    // Blender. Entri pertama menang supaya `ShinL` mengalahkan `ShinL001`.
    const exact = new Map();
    const stripped = new Map();
    this.model.traverse((child) => {
      if (!child.isBone) return;
      const key = normalizeBoneName(child.name);
      if (!exact.has(key)) exact.set(key, child);
      const bare = stripNumericSuffix(key);
      if (bare && !stripped.has(bare)) stripped.set(bare, child);
    });
    if (exact.size === 0) return false;

    const taken = new Set();
    const bones = {};
    const order = [
      'head', 'neck', 'chest', 'spine', 'hips',
      'shoulderL', 'shoulderR', 'upperArmL', 'upperArmR',
      'lowerArmL', 'lowerArmR', 'handL', 'handR',
      'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR'
    ];
    for (const slot of order) {
      const bone = pickBone(exact, stripped, BONE_ALIASES[slot], taken);
      if (bone) {
        bones[slot] = bone;
        taken.add(bone);
      }
    }
    if (!bones.chest && !bones.head) return false;

    // Rotasi model-space setiap bone pada pose awal; dipakai Joint untuk
    // mengonversi offset ruang model ke ruang lokal bone.
    this.model.updateMatrixWorld(true);
    const modelQuatInv = new THREE.Quaternion();
    this.model.getWorldQuaternion(modelQuatInv);
    modelQuatInv.invert();

    const restModelQuat = new Map();
    const modelQuatOf = (object) => {
      if (!object) return new THREE.Quaternion();
      if (restModelQuat.has(object)) return restModelQuat.get(object);
      const quat = new THREE.Quaternion();
      object.getWorldQuaternion(quat);
      quat.premultiply(modelQuatInv);
      restModelQuat.set(object, quat);
      return quat;
    };

    for (const [slot, bone] of Object.entries(bones)) {
      const joint = new Joint(bone, modelQuatOf(bone.parent));
      this.rig[slot] = joint;
      this.joints.push(joint);
    }

    this.ready = true;
    return true;
  }

  /** Dipanggil DialogSystem/NPC saat percakapan dibuka atau ditutup. */
  setTalking(isTalking) {
    this.isTalking = isTalking;
    // Ganti gestur segera supaya reaksinya terasa langsung.
    this.gesture = null;
    this.gestureCooldown = 0.05;
  }

  lookAt(worldPosition) {
    if (!worldPosition || !this.ready) {
      this.headYawTarget = 0;
      this.headPitchTarget = 0;
      return;
    }

    this.model.getWorldQuaternion(this._worldQuat);
    this.model.getWorldPosition(this._worldPos);
    this._localUp.set(0, 1, 0).applyQuaternion(this._worldQuat);
    this._localForward.set(0, 0, 1).applyQuaternion(this._worldQuat);
    this._toTarget.subVectors(worldPosition, this._worldPos);

    const height = this._toTarget.dot(this._localUp);
    const flat = this._toTarget.clone().addScaledVector(this._localUp, -height);
    const distance = flat.length();
    if (distance < 0.001) {
      this.headYawTarget = 0;
      this.headPitchTarget = 0;
      return;
    }
    flat.divideScalar(distance);

    const right = new THREE.Vector3().crossVectors(this._localUp, this._localForward);
    const yaw = Math.atan2(flat.dot(right), flat.dot(this._localForward)) / DEG;
    // Batasi agar kepala tidak berputar tidak wajar; kalau pemain di belakang,
    // NPC cukup menoleh sejauh yang manusiawi.
    this.headYawTarget = THREE.MathUtils.clamp(yaw, -68, 68);
  
    const eyeHeight = 1.45;
    this.headPitchTarget = THREE.MathUtils.clamp(
      Math.atan2(eyeHeight - height, distance) / DEG - 6,
      -22, 26
    );
  }

  relaxRestPose() {
    if (!this.ready) return;

    const targetElevation = -78;   // lebih rendah supaya lengan turun lebih jauh dari T-pose
    const sides = [
      { arm: 'upperArmL', fore: 'lowerArmL', hand: 'handL', sign: 1 },
      { arm: 'upperArmR', fore: 'lowerArmR', hand: 'handR', sign: -1 }
    ];

    const modelInverse = new THREE.Matrix4().copy(this.model.matrixWorld).invert();
    const localPosition = (bone) => new THREE.Vector3()
      .setFromMatrixPosition(bone.matrixWorld)
      .applyMatrix4(modelInverse);

    for (const { arm, fore, hand, sign } of sides) {
      const shoulderJoint = this.rig[arm];
      const tipJoint = this.rig[hand] || this.rig[fore];
      if (!shoulderJoint || !tipJoint) continue;

      const from = localPosition(shoulderJoint.bone);
      const to = localPosition(tipJoint.bone);
      const direction = to.sub(from);
      const horizontal = Math.hypot(direction.x, direction.z);
      if (horizontal < 1e-4 && Math.abs(direction.y) < 1e-4) continue;

      const elevation = Math.atan2(direction.y, horizontal) / DEG;
      if (elevation <= targetElevation) continue;   // sudah santai

      const drop = (elevation - targetElevation) * sign * -1;
      shoulderJoint.restOffset.z += drop * DEG * 1.35; // drop arms more aggressively
      // Sedikit ke depan + siku menekuk supaya tidak terlihat seperti papan.
      shoulderJoint.restOffset.x += -12 * DEG;
      shoulderJoint.restOffset.y += -12 * sign * DEG;
      if (this.rig[fore]) {
        this.rig[fore].restOffset.x += -32 * DEG;
        this.rig[fore].restOffset.z += -10 * sign * DEG;
      }
    }
  }

  /** Pilih gestur berikutnya dari daftar yang sesuai keadaan. */
  pickGesture() {
    const pool = this.isTalking ? TALK_GESTURES : IDLE_GESTURES;
    const allowed = pool.filter((gesture) => {
      if (gesture.name === this.lastGestureName && pool.length > 1) return false;
      // NPC duduk tidak boleh memakai gestur yang menggerakkan kaki/pinggul.
      if (this.sitting && (gesture.name === 'shiftWeight' || gesture.name === 'stretch')) {
        return false;
      }
      return true;
    });
    const list = allowed.length > 0 ? allowed : pool;
    this.gesture = list[Math.floor(Math.random() * list.length)];
    this.gestureTime = 0;
    this.lastGestureName = this.gesture.name;
  }

  /**
   * @param {number} deltaTime
   * @param {number} [walkSpeed=0] Kecepatan jalan NPC (unit/detik). > 0 memicu
   *   siklus jalan; 0 mengembalikan NPC ke gerak idle berdiri.
   */
  update(deltaTime, walkSpeed = 0) {
    if (!this.ready) return;

    this.time += deltaTime * this.rate;

    // ---- blending keadaan ----
    const walkTarget = THREE.MathUtils.clamp(walkSpeed / 2.2, 0, 1);
    this.walkBlend += (walkTarget - this.walkBlend) * Math.min(1, deltaTime * 6);
    const talkTarget = this.isTalking ? 1 : 0;
    this.talkBlend += (talkTarget - this.talkBlend) * Math.min(1, deltaTime * 5);

    // Kepala mengejar arah pandang secara halus (tidak menyentak).
    this.headYaw += (this.headYawTarget - this.headYaw) * Math.min(1, deltaTime * 4.5);
    this.headPitch += (this.headPitchTarget - this.headPitch) * Math.min(1, deltaTime * 4.5);

    for (const joint of this.joints) joint.reset();

    const rig = this.rig;
    const energy = this.energy;

    // ------------------------------------------------------------
    // 1. NAPAS & GOYANGAN DASAR (selalu aktif)
    // ------------------------------------------------------------
    const breath = Math.sin(this.time * 1.15 + this.seed);
    const sway = Math.sin(this.time * 0.62 + this.seed * 0.7);
    const standWeight = (1 - this.walkBlend) * energy;

    rig.chest?.add(
      (-1.6 - breath * 1.5) * energy,
      sway * 2.4 * standWeight,
      sway * 1.2 * standWeight
    );
    rig.spine?.add(breath * 0.7 * energy, sway * 1.2 * standWeight, sway * 0.6 * standWeight);
    rig.neck?.add(breath * 0.8 * energy, 0, 0);

    if (!this.sitting) {
      rig.hips?.add(0, sway * -1.4 * standWeight, sway * 1.8 * standWeight);
    }

    // Lengan menggantung ikut ayunan badan supaya tidak seperti manekin.
    rig.upperArmL?.add(breath * 1.2 * energy, 0, (2.2 + sway * 2.6) * standWeight);
    rig.upperArmR?.add(breath * 1.2 * energy, 0, (-2.2 - sway * 2.6) * standWeight);
    rig.lowerArmL?.add((-4 + breath * 2) * standWeight, 0, 0);
    rig.lowerArmR?.add((-4 + breath * 2) * standWeight, 0, 0);

    // ------------------------------------------------------------
    // 2. SIKLUS JALAN
    // ------------------------------------------------------------
    if (this.walkBlend > 0.002 && !this.sitting) {
      // Frekuensi langkah mengikuti kecepatan: makin cepat makin rapat.
      this.walkPhase += deltaTime * (2.8 + Math.max(walkSpeed, 0.3) * 1.5);
      const phase = this.walkPhase;
      const w = this.walkBlend * energy;
      const swing = Math.sin(phase);
      const lift = Math.max(0, Math.cos(phase)); // only positive for foot lift
      const opposite = Math.sin(phase + Math.PI);

      // Tungkai lebih natural: hip swing + knee bend saat mengangkat kaki.
      rig.upperLegL?.add(swing * 32 * w, 0, swing * 4 * w);
      rig.upperLegR?.add(opposite * 32 * w, 0, opposite * -4 * w);
      // Lutut menekuk lebih banyak saat kaki di belakang (mengangkat).
      rig.lowerLegL?.add(Math.max(0, -swing) * 48 * w + lift * 8 * w, 0, 0);
      rig.lowerLegR?.add(Math.max(0, -opposite) * 48 * w + (1 - lift) * 8 * w, 0, 0);
      rig.footL?.add((-swing * 10 + lift * 14) * w, 0, 0);
      rig.footR?.add((-opposite * 10 + (1 - lift) * 14) * w, 0, 0);

      // Lengan mengayun berlawanan, sedikit lebih lebar dan dengan elbow bend.
      rig.upperArmL?.add(-swing * 28 * w, 0, 8 * w);
      rig.upperArmR?.add(-opposite * 28 * w, 0, -8 * w);
      rig.lowerArmL?.add((-22 - Math.max(0, -swing) * 20) * w, 0, 0);
      rig.lowerArmR?.add((-22 - Math.max(0, -opposite) * 20) * w, 0, 0);

      // Badan: hip counter-rotation, chest opposite, slight bob.
      rig.hips?.add(lift * 2 * w, swing * 7 * w, lift * 3 * w);
      rig.chest?.add(-4 * w, -swing * 9 * w, -lift * 2 * w);
      rig.head?.add(lift * 2.2 * w, swing * 3 * w, 0);
      // Shoulder follow for more natural gait.
      rig.shoulderL?.add(0, swing * 4 * w, 0);
      rig.shoulderR?.add(0, -swing * 4 * w, 0);
    }

    // ------------------------------------------------------------
    // 3. GESTUR (idle atau saat mengobrol)
    // ------------------------------------------------------------
    if (this.gesture) {
      this.gestureTime += deltaTime;
      const t = this.gestureTime / this.gesture.duration;
      if (t >= 1) {
        this.gesture = null;
        // Saat mengobrol gestur menyambung cepat; saat idle diberi jeda.
        this.gestureCooldown = this.isTalking
          ? 0.15 + Math.random() * 0.4
          : 2 + Math.random() * 4.5;
      } else {
        // Gestur tangan diredam saat berjalan supaya tidak bentrok dengan
        // ayunan lengan.
        const weight = this.gesture.weight * energy *
          envelope(t) * (1 - this.walkBlend * 0.75);
        this.gesture.apply(rig, t, weight);
      }
    } else {
      this.gestureCooldown -= deltaTime;
      if (this.gestureCooldown <= 0) this.pickGesture();
    }

    // ------------------------------------------------------------
    // 4. ARAH PANDANG (menoleh ke pemain)
    // ------------------------------------------------------------
   
    rig.head?.add(this.headPitch, this.headYaw * 0.72, this.headYaw * -0.06);
    rig.neck?.add(this.headPitch * 0.25, this.headYaw * 0.14, 0);
    rig.chest?.add(0, this.headYaw * 0.14 * (this.sitting ? 0.5 : 1), 0);

    // Saat mengobrol badan sedikit mencondong ke pemain.
    if (this.talkBlend > 0.01) {
      rig.chest?.add(-2.5 * this.talkBlend, 0, 0);
      rig.spine?.add(-1.5 * this.talkBlend, 0, 0);
    }

    for (const joint of this.joints) joint.apply();
  }
}