import * as THREE from 'three';

export class Planet {
  constructor(scene) {
    this.radius = 60;

    // Dunia luas: koridor kota memanjang di sumbu X dan area alam yang
    // lebih lapang tersedia di kedua sisi jalan.
    this.mapWidth = 720;
    this.mapDepth = 480;
    this.surfaceY = 0;

    // Area datar di sekitar jalan utama.
    // Di luar area ini permukaan mulai bergelombang pelan.
    this.flatHalfDepth = 46;
    this.terrainFade = 46;

    this.group = new THREE.Group();
    this.group.name = 'FlatWorld';

    this.createGround();
    this.createRoadShoulders();

    scene.add(this.group);
  }

  // ============================================================
  // TINGGI TANAH (SUMBER TUNGGAL)
  // ============================================================

  /**
   * Seberapa besar gelombang tanah diterapkan pada satu titik.
   * 0 = benar-benar datar, 1 = gelombang penuh.
   */
  getTerrainBlend(x, z) {
    const distance = Math.abs(z);

    // Koridor kompleks perumahan dan jalan akses harus benar-benar datar.
    // Tanpa ini, rumah pada sisi kiri/kanan memperoleh tinggi Y berbeda karena
    // gelombang tanah bergantung pada X dan terlihat tidak simetris.
    const insideHousingCorridor = Math.abs(x) <= 28 && z >= 0 && z <= 188;
    if (insideHousingCorridor) {
      return 0;
    }

    if (distance <= this.flatHalfDepth) {
      return 0;
    }

    return Math.min(
      1,
      (distance - this.flatHalfDepth) / this.terrainFade
    );
  }

  /**
   * Tinggi permukaan tanah pada koordinat dunia (x, z).
   * Semua objek harus memakai ini agar menempel ke tanah.
   */
  getGroundHeight(x, z) {
    const blend = this.getTerrainBlend(x, z);

    if (blend <= 0) {
      return this.surfaceY;
    }

    const hills =
      Math.sin(x * 0.05) * 0.6 +
      Math.cos(z * 0.06) * 0.45 +
      Math.sin(x * 0.18 - z * 0.14) * 0.18;

    return this.surfaceY + hills * blend;
  }

  // ============================================================
  // GROUND MESH
  // ============================================================

  /**
   * Batas area yang boleh ditempati/dijelajahi (setengah ukuran).
   */
  getBounds() {
    return {
      maxX: this.mapWidth * 0.47,
      maxZ: this.mapDepth * 0.47
    };
  }

  createGround() {
    const geometry = new THREE.PlaneGeometry(
      this.mapWidth,
      this.mapDepth,
      180,
      150
    );

    const positions = geometry.attributes.position;
    const vertex = new THREE.Vector3();

    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i);

      // Plane masih di bidang XY. Setelah rotateX(-90°):
      // world x = plane x, world z = -plane y
      const worldX = vertex.x;
      const worldZ = -vertex.y;

      positions.setZ(
        i,
        this.getGroundHeight(worldX, worldZ) - this.surfaceY
      );
    }

    geometry.computeVertexNormals();
    geometry.rotateX(-Math.PI / 2);

    const material = new THREE.MeshStandardMaterial({
      color: 0x7e8b78,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.y = this.surfaceY;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
  }

  // ============================================================
  // TEPI JALAN (RUMPUT PEMBATAS)
  // ============================================================

  createRoadShoulders() {
    const shoulderMaterial = new THREE.MeshStandardMaterial({
      color: 0x6d765f,
      roughness: 1
    });

    // Patch tipis yang duduk pas di permukaan tanah datar,
    // bukan balok tebal yang mengambang.
    const left = new THREE.Mesh(
      new THREE.BoxGeometry(this.mapWidth * 0.94, 0.08, 22),
      shoulderMaterial
    );
    left.position.set(0, this.surfaceY + 0.01, -26);
    left.receiveShadow = true;

    const right = left.clone();
    right.position.z = 26;

    this.group.add(left, right);
  }

  // ============================================================
  // KOMPATIBILITAS KOORDINAT LAMA (theta, phi)
  // ============================================================

  getPositionOnSurface(theta, phi) {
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

    // NPC & entity tetap disebar di sekitar koridor jalan
    // supaya dunia besar tidak membuat mereka terlalu jauh.
    const x = THREE.MathUtils.lerp(-320, 320, thetaRatio);
    const z = THREE.MathUtils.lerp(-26, 26, phiRatio);

    return new THREE.Vector3(
      x,
      this.getGroundHeight(x, z),
      z
    );
  }

  getSurfaceNormal() {
    return new THREE.Vector3(0, 1, 0);
  }

  update() {}
}
