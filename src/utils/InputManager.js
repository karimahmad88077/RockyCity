import * as THREE from 'three';

export class InputManager {
  constructor() {
    this.moveDirection = new THREE.Vector2(0, 0);
    this.interactPressed = false;
    
    this.keys = {
      w: false, a: false, s: false, d: false,
      ArrowUp: false, ArrowLeft: false, ArrowDown: false, ArrowRight: false,
      e: false, ' ': false
    };

    this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    // Analog berjalan (zona kiri). Titik tumpu dibuat di tempat jari menyentuh
    // supaya pemain tidak perlu mencari lingkaran joystick di mode landscape.
    this.joystickActive = false;
    this.joystickTouchId = null;
    this.joystickCenter = new THREE.Vector2();
    this.joystickCurrent = new THREE.Vector2();
    this.maxJoystickDistance = 52;
    this.deadZone = 0.14;

    // Callback tap (dipasang dari main.js) agar tap singkat di zona analog
    // tetap bisa mengajak bicara NPC.
    this.onTap = null;
    this.tapCandidate = null;

    this.setupKeyboard();
    if (this.isMobile) {
      this.setupMobileControls();
    } else {
      this.hideMobileControls();
    }
  }

  setupKeyboard() {
    this.handleKeyDown = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (this.keys.hasOwnProperty(key)) {
        this.keys[key] = true;
      }
      if (key === 'e' || key === ' ') {
        this.interactPressed = true;
      }
    };

    this.handleKeyUp = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (this.keys.hasOwnProperty(key)) {
        this.keys[key] = false;
      }
      if (key === 'e' || key === ' ') {
        this.interactPressed = false;
      }
    };

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  setupMobileControls() {
    const mobileControls = document.getElementById('mobile-controls');
    const moveZone = document.getElementById('move-zone');
    const joystickBase = document.getElementById('joystick-base');
    const joystickThumb = document.getElementById('joystick-thumb');
    const interactBtn = document.getElementById('interact-btn');

    if (!moveZone || !joystickBase || !joystickThumb || !interactBtn) return;

    if (mobileControls) mobileControls.classList.add('is-active');
    this.mobileControls = mobileControls;
    this.moveZone = moveZone;
    this.joystickBase = joystickBase;
    this.joystickThumb = joystickThumb;

    this.handleTouchStart = (e) => {
      if (this.joystickTouchId !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      e.preventDefault();

      this.joystickTouchId = touch.identifier;
      this.joystickActive = true;
      if (this.mobileControls) this.mobileControls.classList.add('controls-used');
      this.tapCandidate = { x: touch.clientX, y: touch.clientY, time: performance.now() };
      this.updateJoystickMetrics();
      this.placeJoystick(touch.clientX, touch.clientY);
      this.joystickCurrent.copy(this.joystickCenter);
      this.renderJoystick();
    };

    this.handleTouchMove = (e) => {
      if (!this.joystickActive) return;
      const touch = this.findTouch(e.changedTouches, this.joystickTouchId);
      if (!touch) return;
      e.preventDefault();

      this.joystickCurrent.set(touch.clientX, touch.clientY);
      this.renderJoystick();
    };

    this.handleTouchEnd = (e) => {
      const touch = this.findTouch(e.changedTouches, this.joystickTouchId);
      if (!touch) return;

      // Sentuhan singkat tanpa geseran di zona kiri tetap dihitung sebagai tap
      // ke NPC, jadi zona analog tidak menutup fungsi tap karakter.
      if (this.tapCandidate && typeof this.onTap === 'function') {
        const dragDistance = Math.hypot(
          touch.clientX - this.tapCandidate.x,
          touch.clientY - this.tapCandidate.y
        );
        const duration = performance.now() - this.tapCandidate.time;
        if (dragDistance <= 12 && duration <= 350) {
          this.onTap(touch.clientX, touch.clientY);
        }
      }

      this.tapCandidate = null;
      this.joystickActive = false;
      this.joystickTouchId = null;
      this.moveDirection.set(0, 0);
      this.joystickBase.classList.remove('is-active');
      this.joystickThumb.style.transform = 'translate(-50%, -50%)';
    };

    moveZone.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    moveZone.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    moveZone.addEventListener('touchend', this.handleTouchEnd);
    moveZone.addEventListener('touchcancel', this.handleTouchEnd);

    this.handleInteractStart = (e) => {
      e.preventDefault();
      this.interactPressed = true;
    };
    this.handleInteractEnd = (e) => {
      e.preventDefault();
      this.interactPressed = false;
    };

    interactBtn.addEventListener('touchstart', this.handleInteractStart, { passive: false });
    interactBtn.addEventListener('touchend', this.handleInteractEnd);
    interactBtn.addEventListener('touchcancel', this.handleInteractEnd);
  }

  /** Cari objek Touch dengan identifier tertentu di dalam TouchList. */
  findTouch(touchList, identifier) {
    if (identifier === null) return null;
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === identifier) return touchList[i];
    }
    return null;
  }

  /** Radius maksimum thumb dihitung dari ukuran nyata elemen (responsif). */
  updateJoystickMetrics() {
    const baseRadius = this.joystickBase.offsetWidth / 2;
    const thumbRadius = this.joystickThumb.offsetWidth / 2;
    this.maxJoystickDistance = Math.max(28, baseRadius - thumbRadius * 0.55);
  }

  /**
   * Tempatkan lingkaran analog di titik sentuh, lalu jaga agar tetap berada
   * di dalam zona kiri supaya tidak terpotong tepi layar saat landscape.
   */
  placeJoystick(clientX, clientY) {
    const zoneBounds = this.moveZone.getBoundingClientRect();
    const baseRadius = this.joystickBase.offsetWidth / 2;

    const minX = zoneBounds.left + baseRadius;
    const minY = zoneBounds.top + baseRadius;
    const centerX = THREE.MathUtils.clamp(clientX, minX, Math.max(minX, zoneBounds.right - baseRadius));
    const centerY = THREE.MathUtils.clamp(clientY, minY, Math.max(minY, zoneBounds.bottom - baseRadius));

    this.joystickCenter.set(centerX, centerY);
    this.joystickBase.style.left = `${centerX - zoneBounds.left}px`;
    this.joystickBase.style.top = `${centerY - zoneBounds.top}px`;
    this.joystickBase.classList.add('is-active');
  }

  /** Gambar posisi thumb mengikuti jari, dibatasi radius maksimum. */
  renderJoystick() {
    const dirX = this.joystickCurrent.x - this.joystickCenter.x;
    const dirY = this.joystickCurrent.y - this.joystickCenter.y;
    const distance = Math.min(Math.hypot(dirX, dirY), this.maxJoystickDistance);
    const angle = Math.atan2(dirY, dirX);
    const offsetX = Math.cos(angle) * distance;
    const offsetY = Math.sin(angle) * distance;

    this.joystickThumb.style.transform =
      `translate(calc(-50% + ${offsetX.toFixed(1)}px), calc(-50% + ${offsetY.toFixed(1)}px))`;
  }

  /** Lepas paksa analog (mis. saat dialog terbuka & zona sentuh disembunyikan). */
  releaseJoystick() {
    if (!this.joystickActive && this.joystickTouchId === null) return;
    this.joystickActive = false;
    this.joystickTouchId = null;
    this.tapCandidate = null;
    this.moveDirection.set(0, 0);
    if (this.joystickBase) this.joystickBase.classList.remove('is-active');
    if (this.joystickThumb) this.joystickThumb.style.transform = 'translate(-50%, -50%)';
  }

  hideMobileControls() {
    const mobileControls = document.getElementById('mobile-controls');
    if (mobileControls) mobileControls.style.display = 'none';
  }

  update() {
    if (this.joystickActive) {
      const dirX = this.joystickCurrent.x - this.joystickCenter.x;
      const dirY = this.joystickCurrent.y - this.joystickCenter.y;
      const distance = Math.min(Math.hypot(dirX, dirY), this.maxJoystickDistance);
      let strength = distance / this.maxJoystickDistance;

      // Dead zone kecil supaya karakter tidak bergerak akibat getaran jari.
      if (strength < this.deadZone) {
        this.moveDirection.set(0, 0);
        return;
      }

      strength = (strength - this.deadZone) / (1 - this.deadZone);
      const angle = Math.atan2(dirY, dirX);
      this.moveDirection.set(Math.cos(angle) * strength, Math.sin(angle) * strength);
      return;
    }

    let x = 0;
    let y = 0;

    if (this.keys.a || this.keys.ArrowLeft) x -= 1;
    if (this.keys.d || this.keys.ArrowRight) x += 1;
    if (this.keys.w || this.keys.ArrowUp) y -= 1;
    if (this.keys.s || this.keys.ArrowDown) y += 1;

    this.moveDirection.set(x, y);
    if (this.moveDirection.lengthSq() > 0) {
      this.moveDirection.normalize();
    }
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }
}