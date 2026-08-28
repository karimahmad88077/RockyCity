import * as THREE from 'three';

// ============================================================
// MARKA JALAN
// ============================================================

const LINE_THICKNESS = 0.04;
const LINE_LIFT = 0.02;          // ketinggian marka di atas aspal
const MIN_STRIPE_LENGTH = 0.6;   // potongan lebih pendek dari ini dibuang
const DASH_LENGTH = 2.6;
const DASH_GAP = 2.0;
const JUNCTION_HALF_GAP = 5.6;

// ============================================================
// GEOMETRI TROTOAR & PLAZA
// ============================================================

const MAIN_SIDEWALK_OFFSET = 9.5;
const MAIN_SIDEWALK_WIDTH = 4;
const BRANCH_SIDEWALK_OFFSET = 6;
const BRANCH_SIDEWALK_WIDTH = 2.6;
const SIDEWALK_LIFT = 0.04;      // pusat balok trotoar di atas tanah
const PLAZA_LIFT = 0.03;
const PLAZA_THICKNESS = 0.08;
const PLAZA_DEPTH = 6;
const LANDMARK_ROAD_WIDTH = 12;
const LANDMARK_SIDEWALK_OFFSET = 8;
const MEDIAN_WIDTH = 1.2;
const MEDIAN_START_Z = 8;
const MEDIAN_END_MARGIN = 7;
const LANDMARK_CENTER = { x: 204, z: 66 };
const LANDMARK_FLOOR_HALF_SIZE = 13.75;
const LANDMARK_FLOOR_LIFT = 0.18;


export class Roads {

  constructor(scene, planet) {
    this.scene = scene;
    this.planet = planet;

    this.group = new THREE.Group();
    this.group.name = 'RoadNetwork';

    this.roadWidth = 12;
    this.innerRoadWidth = 8;
    this.roadHeight = 0.16;

    // Diisi oleh generateRoadNetwork(); dipakai getSurfaceHeight()
    // dan sebagai sumber titik spawn pemain.
    this.mainRoadSpan = { minX: -335, maxX: 335 };
    this.branches = [];

    this.createMaterials();
    this.generateRoadNetwork();

    this.scene.add(this.group);
  }

  // ============================================================
  // TINGGI PERMUKAAN YANG BISA DIPIJAK
  // ============================================================

  /** Titik berada di dalam pita sepanjang jalan utama? */
  onMainRoad(x, z, halfWidth) {
    const { minX, maxX } = this.mainRoadSpan;
    return x >= minX && x <= maxX && Math.abs(z) <= halfWidth;
  }

  /** Titik berada di dalam pita sepanjang salah satu jalan cabang? */
  onBranch(x, z, halfWidth, lateralOffset = 0) {
    return this.branches.some(({ x: bx, endZ }) => {
      const withinLength = endZ < 0
        ? z <= 0 && z >= endZ
        : z >= 0 && z <= endZ;
      if (!withinLength) return false;

      const dx = Math.abs(x - bx);
      return lateralOffset === 0
        ? dx <= halfWidth
        : Math.abs(dx - lateralOffset) <= halfWidth;
    });
  }

  /** Median trotoar hanya terdapat pada jalan menuju gedung landmark. */
  onLandmarkMedian(x, z, margin = 0) {
    const access = this.branches.find(branch => branch.landmarkAccess);
    if (!access) return false;
    return z >= MEDIAN_START_Z && z <= access.endZ - MEDIAN_END_MARGIN &&
      Math.abs(x - access.x) <= MEDIAN_WIDTH * 0.5 + margin;
  }

  onLandmarkAccess(x, z, halfWidth = LANDMARK_ROAD_WIDTH * 0.5) {
    const access = this.branches.find(branch => branch.landmarkAccess);
    return Boolean(access) && z >= 0 && z <= access.endZ &&
      Math.abs(x - access.x) <= halfWidth;
  }

  /** Area pelat lantai bawah Seismic Office yang dapat dipijak. */
  onLandmarkFloor(x, z) {
    return Math.abs(x - LANDMARK_CENTER.x) <= LANDMARK_FLOOR_HALF_SIZE &&
      Math.abs(z - LANDMARK_CENTER.z) <= LANDMARK_FLOOR_HALF_SIZE;
  }

  getLandmarkFloorHeight() {
    const foundationGround = this.planet.getGroundHeight
      ? this.planet.getGroundHeight(LANDMARK_CENTER.x, LANDMARK_CENTER.z)
      : this.planet.surfaceY;
    return foundationGround + LANDMARK_FLOOR_LIFT;
  }

  /** Titik berada di atas plaza di ujung jalan cabang? */
  onPlaza(x, z) {
    const halfWidth = (this.innerRoadWidth + 3) * 0.5;
    const halfDepth = PLAZA_DEPTH * 0.5;
    return this.branches.some(({ x: bx, endZ }) =>
      Math.abs(x - bx) <= halfWidth && Math.abs(z - endZ) <= halfDepth
    );
  }

  /**
   * Titik ini berada di badan aspal (jalan utama, jalan cabang, atau
   * plaza)? `margin` melebarkan zona larangan, dipakai entity seperti
   * NPC supaya tidak berdiri persis di tepi jalan.
   */
  isOnAsphalt(x, z, margin = 0) {
    if (this.onLandmarkMedian(x, z)) return false;
    return (
      this.onMainRoad(x, z, this.roadWidth * 0.5 + margin) ||
      this.onLandmarkAccess(x, z, LANDMARK_ROAD_WIDTH * 0.5 + margin) ||
      this.onBranch(x, z, this.innerRoadWidth * 0.5 + margin) ||
      this.onPlaza(x, z)
    );
  }

  /**
   * Jarak titik ke sumbu jalan terdekat (jalan utama atau cabang).
   * Dipakai untuk menaruh entity "di dekat jalan" tanpa menaruhnya
   * di atas aspal.
   */
  distanceToRoadAxis(x, z) {
    const { minX, maxX } = this.mainRoadSpan;

    // Jalan utama = segmen horizontal pada z = 0.
    const clampedX = Math.min(Math.max(x, minX), maxX);
    let best = Math.hypot(x - clampedX, z);

    // Setiap cabang = segmen vertikal pada x = bx, dari z = 0 ke endZ.
    this.branches.forEach(({ x: bx, endZ }) => {
      const lowZ = Math.min(0, endZ);
      const highZ = Math.max(0, endZ);
      const clampedZ = Math.min(Math.max(z, lowZ), highZ);
      best = Math.min(best, Math.hypot(x - bx, z - clampedZ));
    });

    return best;
  }

  getSurfaceHeight(x, z) {
    const ground = this.planet.getGroundHeight
      ? this.planet.getGroundHeight(x, z)
      : this.planet.surfaceY;

    // Model gedung didudukkan berdasarkan tinggi tanah pada titik pusatnya,
    // sehingga lantainya datar. Jangan ikuti kontur tanah tersembunyi di bawah
    // gedung karena itu membuat kaki karakter menembus pelat lantai putih.
    if (this.onLandmarkFloor(x, z)) {
      return this.getLandmarkFloorHeight();
    }

    // Aspal: permukaan atas balok jalan.
    if (this.onLandmarkMedian(x, z)) {
      return ground + SIDEWALK_LIFT + this.roadHeight * 0.5;
    }

    if (
      this.onMainRoad(x, z, this.roadWidth * 0.5) ||
      this.onLandmarkAccess(x, z) ||
      this.onBranch(x, z, this.innerRoadWidth * 0.5)
    ) {
      return ground + this.roadHeight;
    }

    // Trotoar: balok setebal roadHeight dengan pusat di SIDEWALK_LIFT.
    const sidewalkTop = ground + SIDEWALK_LIFT + this.roadHeight * 0.5;
    if (
      this.onMainRoad(x, z, MAIN_SIDEWALK_OFFSET + MAIN_SIDEWALK_WIDTH * 0.5) &&
      Math.abs(z) >= MAIN_SIDEWALK_OFFSET - MAIN_SIDEWALK_WIDTH * 0.5
    ) {
      return sidewalkTop;
    }
    if (this.onBranch(x, z, BRANCH_SIDEWALK_WIDTH * 0.5, BRANCH_SIDEWALK_OFFSET)) {
      return sidewalkTop;
    }
    if (
      this.onLandmarkAccess(x, z, LANDMARK_SIDEWALK_OFFSET + BRANCH_SIDEWALK_WIDTH * 0.5) &&
      Math.abs(x - this.branches.find(branch => branch.landmarkAccess).x) >=
        LANDMARK_SIDEWALK_OFFSET - BRANCH_SIDEWALK_WIDTH * 0.5
    ) {
      return sidewalkTop;
    }

    if (this.onPlaza(x, z)) {
      return ground + PLAZA_LIFT + PLAZA_THICKNESS * 0.5;
    }

    return ground;
  }

  getSpawnPoints() {
    const points = [];
    const { minX, maxX } = this.mainRoadSpan;
    const junctionClearance = JUNCTION_HALF_GAP + 6;

    // Sepanjang jalan utama, sedikit menepi dari garis tengah.
    for (let x = minX + 24; x <= maxX - 24; x += 16) {
      const nearJunction = this.branches.some(
        ({ x: bx }) => Math.abs(x - bx) < junctionClearance
      );
      if (nearJunction) continue;
      points.push(new THREE.Vector3(x, 0, 3.2));
      points.push(new THREE.Vector3(x, 0, -3.2));
    }

    // Di jalan cabang, agak masuk dari simpang.
    this.branches.forEach(({ x, endZ }) => {
      const sign = Math.sign(endZ);
      for (let d = 18; d <= Math.abs(endZ) - 8; d += 12) {
        points.push(new THREE.Vector3(x, 0, d * sign));
      }
    });

    return points;
  }

  createMaterials() {
    this.asphaltMaterial = new THREE.MeshStandardMaterial({
      color: 0x2d3138,
      roughness: 0.94,
      metalness: 0.04
    });

    this.yellowLineMaterial = new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      emissive: 0x5f4210,
      emissiveIntensity: 0.22,
      roughness: 0.6
    });

    this.whiteLineMaterial = new THREE.MeshStandardMaterial({
      color: 0xf3f5f7,
      roughness: 0.72
    });

    this.sidewalkMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a9097,
      roughness: 0.95,
      metalness: 0.02
    });
  }

  createSegment(start, end, width, material = this.asphaltMaterial, y = null) {
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (length <= 0.001) return null;

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, this.roadHeight, length),
      material
    );

    mesh.position.copy(start.clone().add(end).multiplyScalar(0.5));
    mesh.position.y = y ?? this.planet.surfaceY + this.roadHeight * 0.5;
    mesh.rotation.y = Math.atan2(direction.x, direction.z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.group.add(mesh);

    return {
      start,
      end,
      mesh,
      width,
      length,
      direction: direction.normalize(),
      midpoint: mesh.position.clone()
    };
  }

  addStripe(segment, lateralOffset, lineWidth, from, to, material) {
    const stripeLength = to - from;
    if (stripeLength < MIN_STRIPE_LENGTH) return;

    const { start, direction } = segment;
    const side = new THREE.Vector3(direction.z, 0, -direction.x).normalize();

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(lineWidth, LINE_THICKNESS, stripeLength),
      material
    );

    stripe.position
      .copy(start)
      .add(direction.clone().multiplyScalar(from + stripeLength * 0.5))
      .add(side.multiplyScalar(lateralOffset));
    stripe.position.y = this.planet.surfaceY + this.roadHeight + LINE_LIFT;
    stripe.rotation.y = Math.atan2(direction.x, direction.z);
    stripe.receiveShadow = true;
    this.group.add(stripe);
  }

  subtractGaps(from, to, gaps) {
    let spans = [[from, to]];

    // Urutkan agar pemotongan berurutan dan mudah ditelusuri.
    [...gaps].sort((a, b) => a[0] - b[0]).forEach(([gapStart, gapEnd]) => {
      const next = [];
      spans.forEach(([spanStart, spanEnd]) => {
        // Tidak bersinggungan: pertahankan utuh.
        if (gapEnd <= spanStart || gapStart >= spanEnd) {
          next.push([spanStart, spanEnd]);
          return;
        }
        if (gapStart > spanStart) next.push([spanStart, gapStart]);
        if (gapEnd < spanEnd) next.push([gapEnd, spanEnd]);
      });
      spans = next;
    });

    return spans.filter(([a, b]) => b - a >= MIN_STRIPE_LENGTH);
  }

  /** Marka penuh (tak terputus) di sepanjang rentang yang diberikan. */
  addSolidLine(segment, offset, lineWidth, spans, material) {
    spans.forEach(([from, to]) => {
      this.addStripe(segment, offset, lineWidth, from, to, material);
    });
  }

   /* Marka putus-putus.*/
  addDashedLine(segment, offset, lineWidth, spans, material) {
    spans.forEach(([from, to]) => {
      const span = to - from;
      const period = DASH_LENGTH + DASH_GAP;
      const count = Math.max(1, Math.round((span + DASH_GAP) / period));
      const dashLength = (span - DASH_GAP * (count - 1)) / count;

      if (dashLength < MIN_STRIPE_LENGTH) {
        this.addStripe(segment, offset, lineWidth, from, to, material);
        return;
      }

      for (let i = 0; i < count; i++) {
        const dashStart = from + i * (dashLength + DASH_GAP);
        this.addStripe(
          segment, offset, lineWidth,
          dashStart, dashStart + dashLength,
          material
        );
      }
    });
  }

  /** Marka tepi putih di kedua sisi jalan. */
  addEdgeLines(segment, spans) {
    const edgeOffset = segment.width * 0.5 - 0.45;
    this.addSolidLine(segment, -edgeOffset, 0.12, spans, this.whiteLineMaterial);
    this.addSolidLine(segment, edgeOffset, 0.12, spans, this.whiteLineMaterial);
  }


  addSidewalk(start, end, width, offset) {
    const direction = end.clone().sub(start).normalize();
    const side = new THREE.Vector3(direction.z, 0, -direction.x).normalize();
    const shiftedStart = start.clone().add(side.clone().multiplyScalar(offset));
    const shiftedEnd = end.clone().add(side.clone().multiplyScalar(offset));
    const segment = this.createSegment(
      shiftedStart,
      shiftedEnd,
      width,
      this.sidewalkMaterial,
      this.planet.surfaceY + SIDEWALK_LIFT
    );

    if (segment) segment.mesh.castShadow = false;
  }

  addLaneArrow(x, z, directionSign) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.22, -1.15);
    shape.lineTo(0.22, -1.15);
    shape.lineTo(0.22, 0.2);
    shape.lineTo(0.72, 0.2);
    shape.lineTo(0, 1.15);
    shape.lineTo(-0.72, 0.2);
    shape.lineTo(-0.22, 0.2);
    shape.closePath();

    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape), this.whiteLineMaterial);
    arrow.position.set(x, this.planet.surfaceY + this.roadHeight + LINE_LIFT, z);
    arrow.rotation.x = -Math.PI / 2;
    // Bentuk dasar menunjuk +Z; lajur keluar menunjuk kembali ke -Z.
    if (directionSign < 0) arrow.rotation.z = Math.PI;
    arrow.receiveShadow = true;
    this.group.add(arrow);
  }

  generateRoadNetwork() {
    const mainStart = new THREE.Vector3(-335, 0, 0);
    const mainEnd = new THREE.Vector3(335, 0, 0);

    // Sumbu jalan cabang. `endZ` negatif = cabang ke arah z negatif.
    // Cabang x=0 merupakan akses utama menuju kompleks perumahan.
    const branchAxes = [
      { x: -314, endZ: -46 },
      { x: -278, endZ: 48 },
      { x: -238, endZ: -42 },
      { x: -196, endZ: 48 },
      { x: -160, endZ: -42 },
      { x: -124, endZ: -46 },
      { x: -92, endZ: 44 },
      { x: -56, endZ: -34 },
      { x: -18, endZ: 34 },
      { x: 0, endZ: 180 },
      { x: 22, endZ: -30 },
      { x: 58, endZ: 32 },
      { x: 98, endZ: -44 },
      { x: 132, endZ: 46 },
      { x: 168, endZ: -44 },
      // Jalan landmark diperpanjang sampai tepat di depan Seismic Office.
      { x: 204, endZ: 58, landmarkAccess: true },
      { x: 242, endZ: -44 },
      { x: 280, endZ: 46 },
      { x: 316, endZ: -48 }
    ];

    this.mainRoadSpan = { minX: mainStart.x, maxX: mainEnd.x };
    this.branches = branchAxes;

    this.buildMainRoad(mainStart, mainEnd, branchAxes);
    this.buildBranchRoads(branchAxes);
  }

  buildMainRoad(mainStart, mainEnd, branchAxes) {
    const mainRoad = this.createSegment(mainStart, mainEnd, this.roadWidth);
    this.addSidewalk(mainStart, mainEnd, MAIN_SIDEWALK_WIDTH, -MAIN_SIDEWALK_OFFSET);
    this.addSidewalk(mainStart, mainEnd, MAIN_SIDEWALK_WIDTH, MAIN_SIDEWALK_OFFSET);

    const length = mainRoad.length;

    // Jarak setiap simpang diukur dari ujung barat jalan utama.
    const junctions = branchAxes.map(({ x, endZ }) => ({
      distance: x - mainStart.x,
      endZ
    }));

    const allGaps = junctions.map(({ distance }) => [
      distance - JUNCTION_HALF_GAP,
      distance + JUNCTION_HALF_GAP
    ]);

    // Garis tengah kuning ganda: berhenti di setiap simpang.
    const centerSpans = this.subtractGaps(0, length, allGaps);
    this.addSolidLine(mainRoad, -0.24, 0.18, centerSpans, this.yellowLineMaterial);
    this.addSolidLine(mainRoad, 0.24, 0.18, centerSpans, this.yellowLineMaterial);

    const edgeOffset = this.roadWidth * 0.5 - 0.45;

    const gapsForSide = (sideSign) => allGaps.filter((_, i) => {
      const branchOnNegativeZ = junctions[i].endZ < 0;
      return sideSign > 0 ? branchOnNegativeZ : !branchOnNegativeZ;
    });

    [1, -1].forEach(sideSign => {
      const spans = this.subtractGaps(0, length, gapsForSide(sideSign));
      this.addSolidLine(
        mainRoad,
        edgeOffset * sideSign,
        0.12,
        spans,
        this.whiteLineMaterial
      );
    });
  }

  buildBranchRoads(branchAxes) {
    branchAxes.forEach(({ x, endZ, landmarkAccess = false }) => {
      const start = new THREE.Vector3(x, 0, 0);
      const end = new THREE.Vector3(x, 0, endZ);

      const width = landmarkAccess ? LANDMARK_ROAD_WIDTH : this.innerRoadWidth;
      const sidewalkOffset = landmarkAccess ? LANDMARK_SIDEWALK_OFFSET : BRANCH_SIDEWALK_OFFSET;
      const road = this.createSegment(start, end, width);
      this.addSidewalk(start, end, BRANCH_SIDEWALK_WIDTH, -sidewalkOffset);
      this.addSidewalk(start, end, BRANCH_SIDEWALK_WIDTH, sidewalkOffset);

      const from = 12.5;
      const to = road.length - 3.5;
      const spans = from < to ? [[from, to]] : [];

      if (landmarkAccess) {
        const medianStart = new THREE.Vector3(x, 0, MEDIAN_START_Z);
        const medianEnd = new THREE.Vector3(x, 0, endZ - MEDIAN_END_MARGIN);
        this.addSidewalk(medianStart, medianEnd, MEDIAN_WIDTH, 0);

        // Dilihat dari jalan utama menuju gedung: kiri masuk, kanan keluar.
        for (let z = 22; z < endZ - 9; z += 18) {
          this.addLaneArrow(x - 3.1, z, 1);
          this.addLaneArrow(x + 3.1, z, -1);
        }
      } else {
        this.addDashedLine(road, 0, 0.15, spans, this.yellowLineMaterial);
      }
      this.addEdgeLines(road, spans);

      const plaza = new THREE.Mesh(
        new THREE.BoxGeometry(width + 3, PLAZA_THICKNESS, PLAZA_DEPTH),
        this.sidewalkMaterial
      );
      plaza.position.copy(end);
      plaza.position.y = this.planet.surfaceY + PLAZA_LIFT;
      plaza.receiveShadow = true;
      this.group.add(plaza);
    });
  }

  update() {}
}
