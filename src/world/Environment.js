import * as THREE from 'three';

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.clouds = [];
    this.createSky();
    this.createLighting();
    this.createClouds();
    this.createAtmosphereGlow();
  }

  createSky() {
    const vs = `
      varying vec3 vWorldPosition; 
      void main() { 
        vec4 wp = modelMatrix * vec4(position, 1.0); 
        vWorldPosition = wp.xyz; 
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); 
      }`;
    const fs = `
      uniform vec3 topColor; 
      uniform vec3 bottomColor; 
      uniform float offset; 
      uniform float exponent; 
      varying vec3 vWorldPosition; 
      void main() { 
        float h = normalize(vWorldPosition + offset).y; 
        gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0); 
      }`;
    const uniforms = { 
      topColor: { value: new THREE.Color(0x6a86b8) }, 
      bottomColor: { value: new THREE.Color(0xc9d4e6) }, 
      offset: { value: 0 }, 
      exponent: { value: 0.55 } 
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(650, 32, 15), 
      new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, side: THREE.BackSide })
    );
    this.scene.add(sky);
  }

  createLighting() {
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    this.scene.add(new THREE.HemisphereLight(0xaebed6, 0x646a73, 0.55));
    
    const sun = new THREE.DirectionalLight(0xfffde8, 2.0);
    sun.position.set(50, 65, 35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5; 
    sun.shadow.camera.far = 420;
    sun.shadow.camera.left = -360; 
    sun.shadow.camera.right = 360;
    sun.shadow.camera.top = 240; 
    sun.shadow.camera.bottom = -240;
    sun.shadow.bias = -0.001;
    this.scene.add(sun);
    
    const fill = new THREE.DirectionalLight(0xd5e4ff, 0.45);
    fill.position.set(-35, 20, -25);
    this.scene.add(fill);
  }

  createClouds() {
    this.cloudGroup = new THREE.Group();
    this.scene.add(this.cloudGroup);
    
    // Awan disebar melintang di atas dunia yang lebih luas.
    const cloudCount = 22;
    for (let i = 0; i < cloudCount; i++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < Math.floor(Math.random() * 3) + 3; j++) {
        const s = new THREE.Mesh(
          new THREE.SphereGeometry(Math.random() * 3.2 + 2.4, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xf5f7fb, roughness: 1, flatShading: true, transparent: true, opacity: 0.75 })
        );
        s.position.set((Math.random()-0.5)*7.0, (Math.random()-0.5)*1.4, (Math.random()-0.5)*4.2);
        cloud.add(s);
      }
      const radius = 90 + Math.random() * 110;
      const angle = (Math.PI * 2 / cloudCount) * i + Math.random() * 0.3;
      cloud.position.set(
        Math.cos(angle) * radius,
        42 + Math.random() * 22,
        Math.sin(angle) * radius * 0.8
      );
      this.clouds.push(cloud);
      this.cloudGroup.add(cloud);
    }
  }

  createAtmosphereGlow() {
    // Kubah cahaya atmosfer harus melingkupi seluruh map,
    // kalau tidak pemain akan berjalan keluar dari kubahnya.
    const vs = `
      varying vec3 vNormal; 
      varying vec3 vPosition; 
      void main() { 
        vNormal = normalize(normalMatrix * normal); 
        vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz; 
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); 
      }`;
    const fs = `
      varying vec3 vNormal; 
      varying vec3 vPosition; 
      void main() { 
        vec3 viewDir = normalize(-vPosition); 
        float intensity = pow(1.0 - abs(dot(vNormal, viewDir)), 3.0); 
        gl_FragColor = vec4(0.67, 0.74, 0.86, 1.0) * intensity * 0.42; 
      }`;
    const atm = new THREE.Mesh(
      new THREE.SphereGeometry(620, 48, 48),
      new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, blending: THREE.AdditiveBlending, side: THREE.BackSide, transparent: true, depthWrite: false })
    );
    this.scene.add(atm);
  }

  update(deltaTime) { 
    if (this.cloudGroup) this.cloudGroup.rotation.y += 0.0004; 
  }
}