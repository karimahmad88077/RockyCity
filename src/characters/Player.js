import * as THREE from 'three';
import { PlayerModel } from './PlayerModel.js';
import { alignToSurface, moveOnSurface, getLocalUp, sphericalToCartesian } from '../utils/SphericalMovement.js';
import { audioManager } from '../utils/AudioManager.js';

const FOOT_CLEARANCE = 0.02;

export class Player {
  /**
   * @param {object} [roads] Jaringan jalan. Dipakai untuk mencari tinggi
   *   permukaan (aspal/trotoar lebih tinggi dari tanah) dan titik spawn.
   *   Opsional supaya Player tetap bisa dipakai tanpa jalan.
   */
  constructor(scene, planet, particleSystem, roads = null) {
    this.model = new PlayerModel();
    this.group = this.model.group;
    this.planet = planet;
    this.roads = roads;
    this.planetRadius = planet.radius || 36;
    this.particleSystem = particleSystem;
    this.speed = 10.5;
    this.isMoving = false;
    this.colliders = [];
    this.stepTimer = 0;

    this.playerWrapper = new THREE.Group();
    this.playerWrapper.add(this.group);
    
    this.setInitialPosition();
    scene.add(this.playerWrapper);
    this.targetRotation = 0;
  }

  surfaceHeightAt(x, z) {
    if (this.roads?.getSurfaceHeight) {
      return this.roads.getSurfaceHeight(x, z);
    }
    return this.planet.getGroundHeight
      ? this.planet.getGroundHeight(x, z)
      : this.planet.surfaceY;
  }

  /** Dudukkan karakter tepat di atas permukaan pada posisi sekarang. */
  snapToSurface() {
    const { x, z } = this.playerWrapper.position;
    this.playerWrapper.position.y = this.surfaceHeightAt(x, z) + FOOT_CLEARANCE;
  }

  pickSpawnPosition() {
    const points = this.roads?.getSpawnPoints?.() ?? [];

    if (points.length === 0) {
      return sphericalToCartesian(0, Math.PI / 2, this.planetRadius);
    }

    const spawn = points[Math.floor(Math.random() * points.length)].clone();

    // Sedikit acak di sekitar titik agar tidak selalu persis sama,
    // tapi tetap di dalam badan jalan.
    spawn.x += (Math.random() - 0.5) * 3;
    spawn.z += (Math.random() - 0.5) * 2;

    return spawn;
  }

  setInitialPosition() {
    this.playerWrapper.position.copy(this.pickSpawnPosition());
    alignToSurface(this.playerWrapper, new THREE.Vector3(0, 0, 0));
    this.snapToSurface();
  }

  setColliders(colliders) {
    this.colliders = colliders;
  }

  update(deltaTime, inputManager, cameraController) {
    const moveInput = inputManager.moveDirection;
    this.isMoving = moveInput.lengthSq() > 0.01;

    if (this.isMoving) {
      const camForward = cameraController.getForwardDirection();
      const camRight = cameraController.getRightDirection();
      const moveDirection = new THREE.Vector3(0, 0, 0);
      
      moveDirection.addScaledVector(camForward, -moveInput.y);
      moveDirection.addScaledVector(camRight, moveInput.x);

      if (moveDirection.lengthSq() > 0.001) {
        moveDirection.normalize();
        const moveDirCopy = moveDirection.clone();

        moveOnSurface(this.playerWrapper, moveDirection, this.speed, this.planetRadius, deltaTime,
          new THREE.Vector3(0, 0, 0), this.colliders,
          this.planet.getBounds ? this.planet.getBounds() : null);

        const invQ = this.playerWrapper.quaternion.clone().invert();
        const localDirection = moveDirCopy.applyQuaternion(invQ);
        this.targetRotation = Math.atan2(localDirection.x, localDirection.z);

        if (this.particleSystem) {
          this.particleSystem.emit(this.playerWrapper.position, moveDirection);
        }

        this.stepTimer -= deltaTime;
        if (this.stepTimer <= 0) {
          audioManager.playStep();
          this.stepTimer = 0.24;
        }
      }
    } else {
      this.stepTimer = 0.05;
    }

    this.snapToSurface();

    let diff = this.targetRotation - this.group.rotation.y;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    this.group.rotation.y += diff * 12 * deltaTime;
    
    this.model.update(deltaTime, this.isMoving);
  }

  getPosition() {
    return this.playerWrapper.position.clone();
  }

  getUp() {
    return getLocalUp(this.playerWrapper.position);
  }
}