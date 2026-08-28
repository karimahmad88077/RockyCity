import * as THREE from 'three';

const ANIMALS = {
  chicken: {
    name: 'Ayam',
    scale: 0.78,
    positions: [
      { x: -146, z: 92 },
      { x: -139, z: 99 },
      { x: -153, z: 104 },
      { x: -160, z: 95 },
      { x: -148, z: 112 }
    ]
  },
  cat: { name: 'Kucing', positions: [{ x: 38, z: 8.2 }] }
};

/** Membuat dan mengelola target hewan interaktif untuk quest pencarian. */
export class QuestAnimals {
  constructor(scene, planet, roads) {
    this.scene = scene;
    this.planet = planet;
    this.roads = roads;
    this.animals = new Map();
    this.activeAnimal = null;
    this.animationTime = 0;
    this.createAnimals();
  }

  createAnimals() {
    Object.entries(ANIMALS).forEach(([type, config]) => {
      const animalGroups = config.positions.map((position, index) => {
        const group = type === 'chicken' ? this.createChicken() : this.createCat();
        const y = this.roads?.getSurfaceHeight
          ? this.roads.getSurfaceHeight(position.x, position.z)
          : this.planet.getGroundHeight(position.x, position.z);

        group.position.set(position.x, y, position.z);
        group.scale.setScalar(config.scale ?? 1);
        group.visible = false;
        group.userData.animalType = type;
        group.userData.animalIndex = index;
        group.userData.displayName = `${config.name}${config.positions.length > 1 ? ` ${index + 1}` : ''}`;
        group.traverse(child => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        this.scene.add(group);
        return group;
      });
      this.animals.set(type, animalGroups);
    });
  }

  createChicken() {
    const group = new THREE.Group();
    const white = new THREE.MeshToonMaterial({ color: 0xf7f3df });
    const red = new THREE.MeshToonMaterial({ color: 0xd94a3a });
    const orange = new THREE.MeshToonMaterial({ color: 0xf2a33a });
    const dark = new THREE.MeshBasicMaterial({ color: 0x171717 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), white);
    body.scale.set(1, 0.9, 1.2);
    body.position.y = 0.55;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), white);
    head.position.set(0, 1.05, 0.3);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 4), orange);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 1.02, 0.63);
    const comb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), red);
    comb.scale.set(0.75, 1.4, 0.65);
    comb.position.set(0, 1.34, 0.25);

    [-1, 1].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), dark);
      eye.position.set(side * 0.19, 1.12, 0.53);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 5), orange);
      leg.position.set(side * 0.18, 0.18, 0);
      group.add(eye, leg);
    });
    group.add(body, head, beak, comb);
    return group;
  }

  createCat() {
    const group = new THREE.Group();
    const fur = new THREE.MeshToonMaterial({ color: 0xd8904f });
    const light = new THREE.MeshToonMaterial({ color: 0xf3c997 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x18202a });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), fur);
    body.scale.set(0.9, 1.1, 1.3);
    body.position.y = 0.55;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), fur);
    head.position.set(0, 1.05, 0.28);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), light);
    muzzle.scale.set(1.3, 0.7, 0.7);
    muzzle.position.set(0, 0.98, 0.58);

    [-1, 1].forEach(side => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 3), fur);
      ear.position.set(side * 0.2, 1.38, 0.23);
      ear.rotation.z = side * -0.15;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), dark);
      eye.position.set(side * 0.14, 1.1, 0.59);
      group.add(ear, eye);
    });
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.07, 7, 14, Math.PI * 1.35), fur);
    tail.rotation.set(Math.PI / 2, 0.3, 0);
    tail.position.set(0.35, 0.7, -0.4);
    group.add(body, head, muzzle, tail);
    return group;
  }

  show(type) {
    this.hideAll();
    const targets = this.animals.get(type) || [];
    targets.forEach(animal => { animal.visible = true; });
    this.activeAnimal = targets[0] || null;
    return this.activeAnimal;
  }

  collect(type, collectedAnimal = null) {
    const targets = this.animals.get(type) || [];
    const animal = collectedAnimal || targets.find(target => target.visible);
    if (animal) animal.visible = false;
    this.activeAnimal = targets.find(target => target.visible) || null;
    return this.activeAnimal;
  }

  hideAll() {
    this.animals.forEach(targets => {
      targets.forEach(animal => { animal.visible = false; });
    });
    this.activeAnimal = null;
  }

  getNearbyAnimal(playerPosition) {
    let nearbyAnimal = null;
    let nearestDistance = 3.2;
    this.animals.forEach(targets => {
      targets.forEach(animal => {
        if (!animal.visible) return;
        const distance = animal.position.distanceTo(playerPosition);
        if (distance < nearestDistance) {
          nearbyAnimal = animal;
          nearestDistance = distance;
        }
      });
    });
    return nearbyAnimal;
  }

  update(deltaTime) {
    this.animationTime += deltaTime;
    this.animals.forEach(targets => {
      targets.forEach((animal, index) => {
        if (animal.visible) {
          animal.rotation.y = Math.sin(this.animationTime * 0.7 + index * 0.8) * 0.35;
        }
      });
    });
  }
}