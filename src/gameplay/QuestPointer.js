import * as THREE from 'three';
import { getLocalUp } from '../utils/SphericalMovement.js';

export class QuestPointer {
  constructor(scene) {
    this.scene = scene;
    this.targetPosition = null;
    this.visible = false;
    this.animationTime = 0;

    this.group = new THREE.Group();
    this.buildArrow();
    this.scene.add(this.group);
  }

  buildArrow() {
    // Visual pointer (kerucut orange + bola putih) di atas karakter dihapus.
    // Group tetap dipertahankan agar API setTarget/update tidak berubah.
    this.group.visible = false;
  }

  /**
   * @param {THREE.Vector3|null} targetPos Referensi posisi hidup (bukan salinan)
   *   supaya pointer tetap mengikuti NPC yang sekarang berjalan-jalan.
   */
  setTarget(targetPos) {
    this.targetPosition = targetPos || null;
  }

  update(deltaTime, playerPosition) {
    if (!this.targetPosition || !playerPosition) {
      return;
    }

    this.animationTime += deltaTime * 3.5;

    const localUp = getLocalUp(playerPosition);
    const floatHeight = 2.4 + Math.sin(this.animationTime) * 0.15;
    const arrowPos = playerPosition.clone().add(localUp.clone().multiplyScalar(floatHeight));
    this.group.position.copy(arrowPos);

    const toTarget = new THREE.Vector3().subVectors(this.targetPosition, playerPosition);
    const tangentDir = toTarget.clone().sub(localUp.clone().multiplyScalar(toTarget.dot(localUp)));

    if (tangentDir.lengthSq() > 0.001) {
      tangentDir.normalize();
      const right = new THREE.Vector3().crossVectors(tangentDir, localUp).normalize();
      const rotMatrix = new THREE.Matrix4().makeBasis(right, localUp, tangentDir);
      this.group.quaternion.setFromRotationMatrix(rotMatrix);
    }
  }
}