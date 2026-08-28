import * as THREE from 'three';

export function sphericalToCartesian(theta, phi, radius) {
  const wrappedTheta =
    ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const thetaRatio = wrappedTheta / (Math.PI * 2);
  const phiMin = 0.72;
  const phiMax = 1.58;
  const phiRatio = THREE.MathUtils.clamp(
    (phi - phiMin) / (phiMax - phiMin),
    0,
    1
  );

  const width = radius * 3;
  const depth = radius * 1.7;

  return new THREE.Vector3(
    THREE.MathUtils.lerp(-width * 0.46, width * 0.46, thetaRatio),
    0,
    THREE.MathUtils.lerp(-depth * 0.5, depth * 0.5, phiRatio)
  );
}

export function cartesianToSpherical(position) {
  const radius = position.length();
  if (radius === 0) return { radius: 0, phi: 0, theta: 0 };
  return { 
    radius, 
    phi: Math.acos(THREE.MathUtils.clamp(position.y / radius, -1, 1)), 
    theta: Math.atan2(position.z, position.x) 
  };
}

export function getLocalUp(position, planetCenter = new THREE.Vector3(0,0,0)) {
  return new THREE.Vector3(0, 1, 0);
}

export function getForwardOnSurface(position, cameraDirection, planetCenter = new THREE.Vector3(0,0,0)) {
  const localUp = getLocalUp(position, planetCenter);
  const forward = new THREE.Vector3().copy(cameraDirection);
  forward.sub(localUp.clone().multiplyScalar(forward.dot(localUp)));
  if (forward.lengthSq() < 0.0001) {
    const fallback = new THREE.Vector3(1, 0, 0);
    fallback.sub(localUp.clone().multiplyScalar(fallback.dot(localUp)));
    if (fallback.lengthSq() < 0.0001) {
      fallback.set(0, 0, 1).sub(localUp.clone().multiplyScalar(new THREE.Vector3(0,0,1).dot(localUp)));
    }
    return fallback.normalize();
  }
  return forward.normalize();
}

export function getRightOnSurface(position, cameraDirection, planetCenter = new THREE.Vector3(0,0,0)) {
  const localUp = getLocalUp(position, planetCenter);
  const forward = getForwardOnSurface(position, cameraDirection, planetCenter);
  return new THREE.Vector3().crossVectors(forward, localUp).normalize();
}

export function alignToSurface(object, planetCenter = new THREE.Vector3(0,0,0)) {
  object.quaternion.identity();
}

// SISTEM TABRAKAN DENGAN PROYEKSI BIDANG SINGGUNG PERSISI (ANTI MENEMBUS)
export function moveOnSurface(object, direction, speed, planetRadius, deltaTime, planetCenter = new THREE.Vector3(0,0,0), colliders = [], bounds = null) {
  if (direction.lengthSq() < 0.0001) return;

  const dir = direction.clone().normalize();
  const distance = speed * deltaTime;
  const newPosition = object.position.clone().add(dir.multiplyScalar(distance));
  newPosition.y = 0;

  const playerRadius = 0.6;
  
  for (const collider of colliders) {
    const dist = newPosition.distanceTo(collider.position);
    const minDist = collider.radius + playerRadius;
    
    if (dist < minDist) {
      const v = new THREE.Vector3().subVectors(newPosition, collider.position);
      const tangentPush = new THREE.Vector3(v.x, 0, v.z);
      
      if (tangentPush.lengthSq() < 0.0001) {
        const arbitrary = new THREE.Vector3(1, 0, 0);
        tangentPush.copy(arbitrary);
      } else {
        tangentPush.normalize();
      }

      newPosition.copy(collider.position).add(
        tangentPush.multiplyScalar(minDist + 0.02)
      );
      newPosition.y = 0;
    }
  }

  // Batas dunia. Kalau planet menyediakan bounds, pakai itu
  // supaya area jelajah selalu sesuai ukuran map sebenarnya.
  const worldWidth = bounds?.maxX ?? planetRadius * 3 * 0.46;
  const worldDepth = bounds?.maxZ ?? planetRadius * 1.7 * 0.5;
  newPosition.x = THREE.MathUtils.clamp(newPosition.x, -worldWidth, worldWidth);
  newPosition.z = THREE.MathUtils.clamp(newPosition.z, -worldDepth, worldDepth);

  object.position.copy(newPosition);
  alignToSurface(object, planetCenter);
}