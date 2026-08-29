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
    
    // Sentuhan di zona kamera dilacak sendiri per identifier. `event.touches`
    // tidak bisa dipakai karena memuat SEMUA jari di halaman (termasuk jempol
    // yang sedang memegang analog kiri), sehingga sentuhan kedua di zona ini
    // dulu salah dikira cubitan dan geseran kiri/kanan berubah jadi zoom.
    const lookTouches = new Map();
    let dragTouchId = null;
    let previousDrag = null;
    let touchStartInfo = null;
    let pinchIds = null;
    let pinchPreviousDistance = 0;

    const trackedDistance = (idA, idB) => {
      const a = lookTouches.get(idA);
      const b = lookTouches.get(idB);
      if (!a || !b) return 0;
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    /** Mulai mode cubit: butuh dua jari yang sama-sama menyentuh zona kamera. */
    const beginPinch = () => {
      const ids = Array.from(lookTouches.keys()).slice(0, 2);
      if (ids.length < 2) return;

      pinchIds = ids;
      pinchPreviousDistance = trackedDistance(ids[0], ids[1]);

      // Rotasi & kandidat tap dibatalkan selama cubitan berlangsung.
      this.isDragging = false;
      dragTouchId = null;
      previousDrag = null;
      touchStartInfo = null;
    };

    /**
     * Lanjutkan gestur dengan jari yang masih menempel di zona kamera. Titik
     * acuan di-reset ke posisi terkini supaya kamera tidak melompat saat jumlah
     * jari berubah (mis. satu tangan lepas lalu menyentuh lagi).
     */
    const resumeFromRemaining = () => {
      if (lookTouches.size >= 2) {
        beginPinch();
        return;
      }

      const next = lookTouches.keys().next();
      if (next.done) {
        this.isDragging = false;
        dragTouchId = null;
        previousDrag = null;
        touchStartInfo = null;
        return;
      }

      dragTouchId = next.value;
      previousDrag = { ...lookTouches.get(dragTouchId) };
      touchStartInfo = null;
      this.isDragging = true;
    };

    const endPinch = () => {
      pinchIds = null;
      pinchPreviousDistance = 0;
      resumeFromRemaining();
    };

    /**
     * Buang semua jari yang tercatat. Dipakai saat zona kamera disembunyikan
     * (mis. dialog terbuka) karena `touchend` tidak akan pernah terkirim; tanpa
     * ini jari lama tetap tercatat dan sentuhan berikutnya salah dianggap
     * cubitan sehingga geser kiri/kanan malah zoom in/out.
     */
    this.releaseTouches = () => {
      lookTouches.clear();
      pinchIds = null;
      pinchPreviousDistance = 0;
      dragTouchId = null;
      previousDrag = null;
      touchStartInfo = null;
      this.isDragging = false;
    };

    const onTouchStart = (event) => {
      event.preventDefault();

      for (let i = 0; i < event.changedTouches.length; i++) {
        const touch = event.changedTouches[i];
        lookTouches.set(touch.identifier, { x: touch.clientX, y: touch.clientY });
      }

      // Jari kedua di zona kamera → cubit untuk zoom.
      if (lookTouches.size >= 2) {
        beginPinch();
        return;
      }

      const touch = event.changedTouches[0];
      if (!touch) return;

      this.isDragging = true;
      dragTouchId = touch.identifier;
      previousDrag = { x: touch.clientX, y: touch.clientY };
      touchStartInfo = { x: touch.clientX, y: touch.clientY, time: performance.now() };
    };

    const onTouchMove = (event) => {
      let dragTouch = null;
      let tracked = false;

      for (let i = 0; i < event.changedTouches.length; i++) {
        const touch = event.changedTouches[i];
        if (!lookTouches.has(touch.identifier)) continue;
        lookTouches.set(touch.identifier, { x: touch.clientX, y: touch.clientY });
        tracked = true;
        if (touch.identifier === dragTouchId) dragTouch = touch;
      }
      if (!tracked) return;
      event.preventDefault();

      if (pinchIds) {
        const currentDistance = trackedDistance(pinchIds[0], pinchIds[1]);
        // Perubahan diterapkan bertahap (rasio antar-frame) agar penambahan
        // atau pelepasan jari tidak membuat jarak kamera melompat.
        if (currentDistance > 0 && pinchPreviousDistance > 0) {
          this.distance = THREE.MathUtils.clamp(
            this.distance * (pinchPreviousDistance / currentDistance),
            this.minDistance,
            this.maxDistance
          );
        }
        pinchPreviousDistance = currentDistance;
        return;
      }

      if (!this.isDragging || !dragTouch || !previousDrag) return;

      const deltaX = dragTouch.clientX - previousDrag.x;
      const deltaY = dragTouch.clientY - previousDrag.y;

      this.orbitAngle -= deltaX * this.touchSensitivity;
      this.orbitPitch += deltaY * this.touchSensitivity;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch, 0.08, Math.PI / 2.6);

      previousDrag = { x: dragTouch.clientX, y: dragTouch.clientY };
    };

    const onTouchEnd = (event) => {
      let releasedDrag = null;

      for (let i = 0; i < event.changedTouches.length; i++) {
        const touch = event.changedTouches[i];
        if (!lookTouches.delete(touch.identifier)) continue;
        if (touch.identifier === dragTouchId) releasedDrag = touch;
      }

      // Salah satu jari cubitan lepas → kembali ke mode rotasi (bila masih ada
      // jari yang menempel) tanpa dianggap tap.
      if (pinchIds && (!lookTouches.has(pinchIds[0]) || !lookTouches.has(pinchIds[1]))) {
        endPinch();
        return;
      }

      if (!releasedDrag) return;

      // Sentuhan singkat & hampir tanpa geseran dianggap tap → teruskan ke
      // handler tap NPC di main.js.
      if (touchStartInfo && typeof this.onTap === 'function') {
        const dragDistance = Math.hypot(
          releasedDrag.clientX - touchStartInfo.x,
          releasedDrag.clientY - touchStartInfo.y
        );
        const duration = performance.now() - touchStartInfo.time;
        if (dragDistance <= 12 && duration <= 350) {
          this.onTap(releasedDrag.clientX, releasedDrag.clientY);
        }
      }

      dragTouchId = null;
      previousDrag = null;
      touchStartInfo = null;
      resumeFromRemaining();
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