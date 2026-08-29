import * as THREE from 'three';
import { getLocalUp, getForwardOnSurface, getRightOnSurface } from '../utils/SphericalMovement.js';

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.target = null;
    
    this.distance = 4.6;
    this.height = 1.3;
    
    this.minDistance = 2.2;
    this.maxDistance = 22;
    this.smoothSpeed = 6;
    
    this.currentPosition = new THREE.Vector3();
    this.lookAtTarget = new THREE.Vector3();
    
    this.orbitAngle = Math.PI;
    this.orbitPitch = 0.22;
    
    this.isDragging = false;
    this.previousMousePosition = { x: 0, y: 0 };

    // Sensitivitas geser kamera untuk sentuhan (lebih tinggi dari mouse supaya
    // satu sapuan jempol di layar HP sudah cukup memutar pandangan).
    this.touchSensitivity = 0.0075;

    // Callback tap (dipasang dari main.js) supaya sentuhan singkat di zona
    // kamera kanan tetap bisa memicu interaksi tap ke NPC.
    this.onTap = null;

    this.setupControls();
  }
  
  setTarget(player) { 
    this.target = player; 
    if (this.target) {
      this.currentPosition.copy(this.calculateDesiredPosition());
      this.camera.position.copy(this.currentPosition);
    }
  }
  
  setupControls() {
    const onMouseDown = (event) => {
      if (event.button === 2 || event.button === 1) {
        this.isDragging = true;
        this.previousMousePosition = { x: event.clientX, y: event.clientY };
      }
    };

    const onMouseMove = (event) => {
      if (!this.isDragging) return;
      
      const deltaX = event.clientX - this.previousMousePosition.x;
      const deltaY = event.clientY - this.previousMousePosition.y;
      
      this.orbitAngle -= deltaX * 0.01;
      this.orbitPitch += deltaY * 0.01;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch, 0.08, Math.PI / 2.6);
      
      this.previousMousePosition = { x: event.clientX, y: event.clientY };
    };

    const onMouseUp = (event) => {
      if (event.button === 2 || event.button === 1) {
        this.isDragging = false;
      }
    };
    
    const onMouseWheel = (event) => {
      this.distance += event.deltaY * 0.008;
      this.distance = THREE.MathUtils.clamp(this.distance, this.minDistance, this.maxDistance);
    };
    
    let previousTouch = null;
    let activeTouchId = null;
    let touchStartInfo = null;
    let pinchStartDistance = 0;
    let pinchStartCameraDistance = 0;

    const findTouch = (touchList, identifier) => {
      for (let i = 0; i < touchList.length; i++) {
        if (touchList[i].identifier === identifier) return touchList[i];
      }
      return null;
    };

    const touchDistance = (touches) => Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY
    );

    const onTouchStart = (event) => {
      // Dua jari di zona kamera → mode pinch untuk zoom in/out.
      if (event.touches.length >= 2) {
        event.preventDefault();
        this.isDragging = false;
        activeTouchId = null;
        previousTouch = null;
        touchStartInfo = null;
        pinchStartDistance = touchDistance(event.touches);
        pinchStartCameraDistance = this.distance;
        return;
      }

      const touch = event.changedTouches[0];
      if (!touch) return;
      event.preventDefault();

      this.isDragging = true;
      activeTouchId = touch.identifier;
      previousTouch = { x: touch.clientX, y: touch.clientY };
      touchStartInfo = { x: touch.clientX, y: touch.clientY, time: performance.now() };
    };

    const onTouchMove = (event) => {
      if (event.touches.length >= 2 && pinchStartDistance > 0) {
        event.preventDefault();
        const ratio = pinchStartDistance / Math.max(touchDistance(event.touches), 1);
        this.distance = THREE.MathUtils.clamp(
          pinchStartCameraDistance * ratio,
          this.minDistance,
          this.maxDistance
        );
        return;
      }

      if (!this.isDragging || !previousTouch) return;
      const touch = findTouch(event.changedTouches, activeTouchId);
      if (!touch) return;
      event.preventDefault();

      const deltaX = touch.clientX - previousTouch.x;
      const deltaY = touch.clientY - previousTouch.y;

      this.orbitAngle -= deltaX * this.touchSensitivity;
      this.orbitPitch += deltaY * this.touchSensitivity;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch, 0.08, Math.PI / 2.6);

      previousTouch = { x: touch.clientX, y: touch.clientY };
    };

    const onTouchEnd = (event) => {
      if (event.touches.length < 2) pinchStartDistance = 0;

      const touch = findTouch(event.changedTouches, activeTouchId);
      if (!touch) return;

      // Sentuhan singkat & hampir tanpa geseran dianggap tap → teruskan ke
      // handler tap NPC di main.js.
      if (touchStartInfo && typeof this.onTap === 'function') {
        const dragDistance = Math.hypot(
          touch.clientX - touchStartInfo.x,
          touch.clientY - touchStartInfo.y
        );
        const duration = performance.now() - touchStartInfo.time;
        if (dragDistance <= 12 && duration <= 350) {
          this.onTap(touch.clientX, touch.clientY);
        }
      }

      this.isDragging = false;
      activeTouchId = null;
      previousTouch = null;
      touchStartInfo = null;
    };

    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onMouseWheel);

    // Kontrol kamera sentuh hanya aktif di zona kanan agar tidak bertabrakan
    // dengan analog jalan di kiri maupun tombol interaksi.
    const lookZone = document.getElementById('look-zone');
    const mobileControls = document.getElementById('mobile-controls');
    const touchTarget = lookZone || window;
    touchTarget.addEventListener('touchstart', (event) => {
      if (mobileControls) mobileControls.classList.add('controls-used');
      onTouchStart(event);
    }, { passive: false });
    touchTarget.addEventListener('touchmove', onTouchMove, { passive: false });
    touchTarget.addEventListener('touchend', onTouchEnd);
    touchTarget.addEventListener('touchcancel', onTouchEnd);
  }
  
  calculateDesiredPosition() {
    if (!this.target) return new THREE.Vector3();
    
    const targetPos = this.target.getPosition();
    const upVector = this.target.getUp();
    
    const worldUp = new THREE.Vector3(0, 1, 0);
    let tempForward = new THREE.Vector3().crossVectors(upVector, worldUp);
    
    if (tempForward.lengthSq() < 0.001) {
      tempForward = new THREE.Vector3(0, 0, 1).cross(upVector);
    }
    tempForward.normalize();
    
    const tempRight = new THREE.Vector3().crossVectors(tempForward, upVector).normalize();
    
    const offsetX = Math.cos(this.orbitAngle) * this.distance * Math.cos(this.orbitPitch);
    const offsetZ = Math.sin(this.orbitAngle) * this.distance * Math.cos(this.orbitPitch);
    const offsetY = Math.sin(this.orbitPitch) * this.distance + this.height;
    
    const desiredPos = targetPos.clone();
    desiredPos.add(tempRight.multiplyScalar(offsetX));
    desiredPos.add(tempForward.multiplyScalar(offsetZ));
    desiredPos.add(upVector.multiplyScalar(offsetY));
    
    return desiredPos;
  }
  
  update(deltaTime) {
    if (!this.target) return;
    
    const desiredPosition = this.calculateDesiredPosition();
    this.currentPosition.lerp(desiredPosition, this.smoothSpeed * deltaTime);
    this.camera.position.copy(this.currentPosition);
    
    const targetPos = this.target.getPosition();
    const upVector = this.target.getUp();
    
    // Titik pandang mengikuti tinggi kepala karakter yang baru.
    const lookAtTargetPos = targetPos.clone().add(upVector.multiplyScalar(0.75));
    this.lookAtTarget.lerp(lookAtTargetPos, this.smoothSpeed * deltaTime);
    
    this.camera.up.copy(upVector);
    this.camera.lookAt(this.lookAtTarget);
  }
  
  getForwardDirection() {
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    
    if (this.target) {
      return getForwardOnSurface(this.target.getPosition(), camDir);
    }
    return camDir;
  }
  
  getRightDirection() {
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    
    if (this.target) {
      return getRightOnSurface(this.target.getPosition(), camDir);
    }
    return new THREE.Vector3();
  }
}