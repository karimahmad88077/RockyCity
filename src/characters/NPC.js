import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NPCAnimator } from './NPCAnimator.js';

export const NOTICE_DISTANCE = 9;
export const HOLD_DISTANCE = 4.5;

const NPC_MODEL_URLS = import.meta.glob('/src/assets/npcs/*.glb', {
  eager: true,
  query: '?url',
  import: 'default'
});

const MODEL_URL_BY_ID = new Map(
  Object.entries(NPC_MODEL_URLS).map(([path, url]) => [
    path.split('/').pop().replace(/\.glb$/i, '').toLowerCase(),
    url
  ])
);

function getModelUrl(config) {
  if (config.modelUrl) return config.modelUrl;
  const fileKey = config.modelFile
    ?.split('/')
    .pop()
    .replace(/\.glb$/i, '')
    .toLowerCase();
  return MODEL_URL_BY_ID.get(fileKey || String(config.id).toLowerCase());
}

export class NPC {
  constructor(config) {
    this.id = config.id || config.name;
    this.name = config.name;
    this.role = config.role;
    this.greeting = config.greeting || 'Halo! Semoga harimu menyenangkan, Rocky.';
    this.rockyReply = config.rockyReply || 'Halo juga! Senang bertemu denganmu hari ini.';
    this.followUp = config.followUp || 'Senang berbincang denganmu, Rocky. Semoga perjalananmu menyenangkan!';
    this.config = config;
    this.group = new THREE.Group();
    this.modelGroup = new THREE.Group();
    this.group.add(this.modelGroup);
    this.interactionRadius = 3.5;
    this.questState = 'none';
    this.questIconGroup = null;
    this.nameSprite = null;
    this.animationTime = Math.random() * 10;
    this.mixer = null;
    this.animator = null;
    this.staticPose = config.staticPose === true;
    this.canWander = !this.staticPose && !config.position && config.canWander !== false;
    this.isTalking = false;
    this.walkSpeed = 0;
    this.baseRotationY = config.rotationY ?? 0;
    this.playerTarget = null;

    this.loadModel();
    this.createNameLabel();
    this.createQuestIcons();
  }

  loadModel() {
    const url = getModelUrl(this.config);
    if (!url) {
      const expectedFile = this.config.modelFile || `${this.id}.glb`;
      console.info(`Model NPC \"${this.id}\" belum tersedia di src/assets/npcs/${expectedFile}.`);
      return;
    }

    new GLTFLoader().load(url, (gltf) => {
      const model = gltf.scene;
      this.normalizeModel(model);
      model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          // Force consistent outfit color for police so Pak Andi and Bu Mira match.
          if (this.config.outfitColor && (this.config.role === 'police' || this.config.forceOutfitColor)) {
            const mat = child.material;
            if (mat) {
              const cloned = mat.clone();
              cloned.color = new THREE.Color(this.config.outfitColor);
              if (cloned.map) cloned.map = null; // drop texture so solid color shows
              child.material = cloned;
            }
          }
        }
      });
      this.modelGroup.add(model);

      if (gltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(model);
        this.mixer.clipAction(gltf.animations[0]).play();
        this.mixer.update(0);
      }

      this.setupAnimator(model);
    }, undefined, (error) => {
      console.warn(`Gagal memuat model NPC \"${this.id}\" dari ${url}.`, error);
    });
  }

  setupAnimator(model) {
    model.updateMatrixWorld(true);

    const animator = new NPCAnimator(model, {
      sitting: this.staticPose,
      energy: this.config.animEnergy ?? (this.role === 'grandma' ? 0.55 : 1),
      rate: this.config.animRate ?? (0.85 + Math.random() * 0.35),
      seed: Math.random() * Math.PI * 2
    });

    if (!animator.init()) {
      console.info(`NPC \"${this.id}\" tidak punya rig yang dikenali; animasi prosedural dilewati.`);
      return;
    }

    if (!this.mixer) animator.relaxRestPose();

    this.animator = animator;
  }

  normalizeModel(model) {
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    if (size.y <= 0) return;

    // Target height ~1.8 unit. Scale uniformly based on height.
    const targetHeight = this.config.modelHeight || 1.8;
    const scale = targetHeight / size.y;
    const finalScale = scale * (this.config.modelScale || 1);
    model.scale.setScalar(finalScale);

    // Recompute after scale and center horizontally, put feet on ground.
    const normalizedBox = new THREE.Box3().setFromObject(model);
    const center = normalizedBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= normalizedBox.min.y;

    // Optional slight proportion correction if model is extremely wide/thin after height scale.
    const newSize = normalizedBox.getSize(new THREE.Vector3());
    const widthRatio = newSize.x / newSize.y;
    if (widthRatio > 0.85) {
      // Too wide (common on some exported models) — slightly compress X
      model.scale.x *= 0.92;
    } else if (widthRatio < 0.28) {
      model.scale.x *= 1.08;
    }

    model.rotation.y = this.config.modelRotationY || 0;
  }

  createNameLabel() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgba(15, 23, 42, 0.75)';
    if (context.roundRect) context.roundRect(10, 8, 236, 48, 16);
    else context.rect(10, 8, 236, 48);
    context.fill();
    context.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    context.lineWidth = 2;
    context.stroke();
    context.font = 'bold 24px Outfit, Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#ffffff';
    context.fillText(this.name, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    this.nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    this.nameSprite.scale.set(1.6, 0.4, 1);
    this.nameSprite.position.y = 2.1;
    this.group.add(this.nameSprite);
  }

  createQuestIcons() {
    this.questIconGroup = new THREE.Group();
    this.questIconGroup.position.y = 2.7;
    this.iconExclamation = new THREE.Group();
    const exclMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff7700, emissiveIntensity: 0.9 });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.35, 6), exclMat);
    bar.position.y = 0.12;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), exclMat);
    dot.position.y = -0.15;
    this.iconExclamation.add(bar, dot);

    this.iconLetter = new THREE.Group();
    const mailMat = new THREE.MeshStandardMaterial({ color: 0x4ecdc4, emissive: 0x1b9c92, emissiveIntensity: 0.8 });
    const envelope = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.06), mailMat);
    const flap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.18, 4), mailMat);
    flap.rotation.y = Math.PI / 4;
    flap.rotation.x = Math.PI;
    flap.scale.set(1.4, 1, 0.5);
    flap.position.y = 0.14;
    this.iconLetter.add(envelope, flap);
    this.questIconGroup.add(this.iconExclamation, this.iconLetter);
    this.iconExclamation.visible = false;
    this.iconLetter.visible = false;
    this.group.add(this.questIconGroup);
  }

  setQuestState(state) {
    this.questState = state;
    if (this.iconExclamation) this.iconExclamation.visible = state === 'quest_giver';
    if (this.iconLetter) this.iconLetter.visible = state === 'delivery_target';
  }

  setHasQuest(hasQuest) {
    this.setQuestState(hasQuest ? 'quest_giver' : 'none');
  }

  isPlayerNearby(playerPosition) {
    return this.group.position.distanceTo(playerPosition) < this.interactionRadius;
  }

  setTalking(isTalking) {
    if (this.isTalking === isTalking) return;
    this.isTalking = isTalking;
    this.animator?.setTalking(isTalking);
  }

  turnTowards(targetY, smoothing) {
    const delta = targetY - this.group.rotation.y;
    this.group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * smoothing;
  }

  update(deltaTime, playerPosition = null) {
    this.animationTime += deltaTime;
    this.mixer?.update(deltaTime);

    const distanceToPlayer = playerPosition
      ? this.group.position.distanceTo(playerPosition)
      : Infinity;
    const noticesPlayer = distanceToPlayer < NOTICE_DISTANCE;

    this.animator?.lookAt(noticesPlayer ? playerPosition : null);

    if (playerPosition && !this.staticPose &&
        (this.isTalking || distanceToPlayer < HOLD_DISTANCE)) {
      const dx = playerPosition.x - this.group.position.x;
      const dz = playerPosition.z - this.group.position.z;
      if (dx * dx + dz * dz > 1e-4) {
        this.turnTowards(Math.atan2(dx, dz), Math.min(1, deltaTime * 3.5));
      }
    }

    const walkSpeed = this.isTalking || distanceToPlayer < HOLD_DISTANCE
      ? 0
      : this.walkSpeed;
    this.animator?.update(deltaTime, walkSpeed);

    if (!this.staticPose && !this.animator) {
      this.modelGroup.rotation.z = Math.sin(this.animationTime * 2.5) * 0.035;
    }

    if (this.questState !== 'none' && this.questIconGroup) {
      this.questIconGroup.position.y = 2.7 + Math.sin(this.animationTime * 3.5) * 0.12;
      this.questIconGroup.rotation.y = this.animationTime * 2;
    }
  }
}