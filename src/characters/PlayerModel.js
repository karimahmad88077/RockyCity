import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import playerModelUrl from '../assets/characters/golem.glb?url';

export class PlayerModel {
  constructor() {
    // Tetap menggunakan group yang sama
    // supaya Player.js yang sudah ada tidak perlu diubah.
    this.group = new THREE.Group();

    // Skala karakter. Diperkecil supaya kota terasa besar
    // dan gedung-gedung terlihat menjulang.
    this.scale = 0.55;

    this.model = null;
    this.mixer = null;

    this.actions = {};
    this.currentAction = null;

    this.loaded = false;

    this.loadModel();
  }

  loadModel() {
    const loader = new GLTFLoader();

    loader.load(
      playerModelUrl,

      (gltf) => {
        this.model = gltf.scene;

        // --------------------------------------------------
        // MODEL
        // --------------------------------------------------

        this.model.position.set(
          0,
          0,
          0
        );

        this.model.rotation.set(
          0,
          0,
          0
        );

        // Karakter diperkecil agar proporsional
        // dengan gedung-gedung tinggi di kota.
        this.model.scale.setScalar(
          this.scale
        );

        // --------------------------------------------------
        // SHADOW
        // --------------------------------------------------

        this.model.traverse((object) => {
          if (object.isMesh) {
            object.castShadow = true;
            object.receiveShadow = true;
          }
        });

        // --------------------------------------------------
        // ADD TO PLAYER GROUP
        // --------------------------------------------------

        this.group.add(this.model);

        // --------------------------------------------------
        // ANIMATION
        // --------------------------------------------------

        if (gltf.animations.length > 0) {
          this.mixer =
            new THREE.AnimationMixer(
              this.model
            );

          for (const clip of gltf.animations) {
            const action =
              this.mixer.clipAction(clip);

            this.actions[clip.name] =
              action;

            console.log(
              `Animation ditemukan: ${clip.name}`
            );
          }

          // Idle sebagai animasi awal
          this.playAnimation('Idle');
        } else {
          console.warn(
            'golem.glb tidak memiliki animation.'
          );
        }

        this.loaded = true;

        console.log(
          'Golem berhasil dimuat.'
        );
      },

      (progress) => {
        if (progress.total > 0) {
          const percent =
            (progress.loaded /
              progress.total) *
            100;

          console.log(
            `Loading Golem: ${percent.toFixed(0)}%`
          );
        }
      },

      (error) => {
        console.error(
          'Gagal memuat golem.glb:',
          error
        );
      }
    );
  }

  playAnimation(name) {
    const nextAction =
      this.actions[name];

    if (!nextAction) {
      console.warn(
        `Animation "${name}" tidak ditemukan.`
      );

      return;
    }

    if (
      this.currentAction === nextAction
    ) {
      return;
    }

    if (this.currentAction) {
      this.currentAction
        .fadeOut(0.15);
    }

    nextAction
      .reset()
      .fadeIn(0.15)
      .play();

    this.currentAction =
      nextAction;
  }

  playIdleAnimation() {
    this.playAnimation('Idle');
  }

  playWalkAnimation() {
    this.playAnimation('Walk');
  }

  update(deltaTime, isMoving) {
    if (!this.loaded) {
      return;
    }

    if (isMoving) {
      this.playWalkAnimation();
    } else {
      this.playIdleAnimation();
    }

    if (this.mixer) {
      this.mixer.update(
        deltaTime
      );
    }
  }
}