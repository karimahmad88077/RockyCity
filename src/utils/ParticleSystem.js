import * as THREE from 'three';
import { getLocalUp } from './SphericalMovement.js';

export class ParticleSystem {
  constructor(scene, maxParticles = 40) {
    this.scene = scene;
    this.maxParticles = maxParticles;
    this.particles = [];

    const geo = new THREE.DodecahedronGeometry(0.18, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xefdfcf,
      roughness: 0.9,
      flatShading: true,
      transparent: true,
      opacity: 0.7
    });

    for (let i = 0; i < maxParticles; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        alive: false,
        life: 0,
        maxLife: 0.5,
        velocity: new THREE.Vector3(),
        scale: 1
      });
    }

    this.spawnTimer = 0;
  }

  emit(position, moveDirection) {
    this.spawnTimer -= 0.016;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = 0.08;

    const p = this.particles.find(item => !item.alive);
    if (!p) return;

    p.alive = true;
    p.life = 0;
    p.maxLife = 0.35 + Math.random() * 0.2;
    p.scale = 0.8 + Math.random() * 0.5;

    const localUp = getLocalUp(position);
    const offset = moveDirection.clone().negate().multiplyScalar(0.4);
    p.mesh.position.copy(position).add(offset).add(localUp.clone().multiplyScalar(0.1));
    p.mesh.scale.setScalar(p.scale);
    p.mesh.material.opacity = 0.7;
    p.mesh.visible = true;

    p.velocity.copy(localUp).multiplyScalar(1.2 + Math.random() * 0.8);
    p.velocity.add(new THREE.Vector3(
      (Math.random() - 0.5) * 0.8,
      (Math.random() - 0.5) * 0.8,
      (Math.random() - 0.5) * 0.8
    ));
  }

  update(deltaTime) {
    for (const p of this.particles) {
      if (!p.alive) continue;

      p.life += deltaTime;
      const progress = p.life / p.maxLife;

      if (progress >= 1.0) {
        p.alive = false;
        p.mesh.visible = false;
        continue;
      }

      p.mesh.position.addScaledVector(p.velocity, deltaTime);
      const currentScale = p.scale * (1.0 - progress * 0.7);
      p.mesh.scale.setScalar(currentScale);
      p.mesh.material.opacity = (1.0 - progress) * 0.7;
    }
  }
}