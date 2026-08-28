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
    
    const onTouchStart = (event) => {
      if (event.target.id !== 'joystick-zone' && event.target.id !== 'interact-btn') {
        this.isDragging = true;
        previousTouch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      }
    };
    
    const onTouchMove = (event) => {
      if (!this.isDragging || !previousTouch) return;
      
      const touchX = event.touches[0].clientX;
      const touchY = event.touches[0].clientY;
      
      const deltaX = touchX - previousTouch.x;
      const deltaY = touchY - previousTouch.y;
      
      this.orbitAngle -= deltaX * 0.005;
      this.orbitPitch += deltaY * 0.005;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch, 0.08, Math.PI / 2.6);
      
      previousTouch = { x: touchX, y: touchY };
    };
    
    const onTouchEnd = () => {
      this.isDragging = false;
      previousTouch = null;
    };

    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onMouseWheel);
    
    window.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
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