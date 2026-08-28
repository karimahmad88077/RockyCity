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
    this.joystickActive = false;
    this.joystickCenter = new THREE.Vector2();
    this.joystickCurrent = new THREE.Vector2();
    this.maxJoystickDistance = 50;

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
    const joystickZone = document.getElementById('joystick-zone');
    const interactBtn = document.getElementById('interact-btn');
    
    if (!joystickZone || !interactBtn) return;

    joystickZone.style.display = 'block';
    interactBtn.style.display = 'block';

    this.handleTouchStart = (e) => {
      e.preventDefault();
      const touch = e.changedTouches[0];
      this.joystickActive = true;
      this.joystickCenter.set(touch.clientX, touch.clientY);
      this.joystickCurrent.copy(this.joystickCenter);
    };

    this.handleTouchMove = (e) => {
      e.preventDefault();
      if (!this.joystickActive) return;
      const touch = e.changedTouches[0];
      this.joystickCurrent.set(touch.clientX, touch.clientY);
    };

    this.handleTouchEnd = (e) => {
      e.preventDefault();
      this.joystickActive = false;
      this.moveDirection.set(0, 0);
    };

    joystickZone.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    joystickZone.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    joystickZone.addEventListener('touchend', this.handleTouchEnd);
    joystickZone.addEventListener('touchcancel', this.handleTouchEnd);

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
  }

  hideMobileControls() {
    const joystickZone = document.getElementById('joystick-zone');
    const interactBtn = document.getElementById('interact-btn');
    if (joystickZone) joystickZone.style.display = 'none';
    if (interactBtn) interactBtn.style.display = 'none';
  }

  update() {
    if (this.isMobile && this.joystickActive) {
      const dirX = this.joystickCurrent.x - this.joystickCenter.x;
      const dirY = this.joystickCurrent.y - this.joystickCenter.y;
      const distance = Math.min(Math.sqrt(dirX * dirX + dirY * dirY), this.maxJoystickDistance);
      const angle = Math.atan2(dirY, dirX);
      
      this.moveDirection.set(
        (Math.cos(angle) * distance) / this.maxJoystickDistance,
        (Math.sin(angle) * distance) / this.maxJoystickDistance
      );
    } else if (!this.isMobile) {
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
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }
}