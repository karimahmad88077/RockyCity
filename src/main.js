import * as THREE from 'three';
import { Planet } from './world/Planet.js';
import { Roads } from './world/Roads.js';
import { Buildings } from './world/Buildings.js';
import { Environment } from './world/Environment.js';
import { Props } from './world/Props.js';
import { Player } from './characters/Player.js';
import { NPCManager } from './characters/NPCManager.js';
import { QuestSystem } from './gameplay/QuestSystem.js';
import { DialogSystem } from './gameplay/DialogSystem.js';
import { Inventory } from './gameplay/Inventory.js';
import { QuestPointer } from './gameplay/QuestPointer.js';
import { QuestAnimals } from './gameplay/QuestAnimals.js';
import { CameraController } from './camera/CameraController.js';
import { InputManager } from './utils/InputManager.js';
import { ParticleSystem } from './utils/ParticleSystem.js';
import { Loader } from './utils/Loader.js';
import { audioManager } from './utils/AudioManager.js';

let renderer, scene, camera, clock;
let loader, planet, roads, buildings, environment, props;
let player, npcManager, questSystem, dialogSystem, inventory, questPointer, particleSystem;
let questAnimals;
let cameraController, inputManager;
let isGameReady = false;
let interactCooldown = 0;
let talkingNPC = null;
const npcRaycaster = new THREE.Raycaster();
const pointerPosition = new THREE.Vector2();
let pointerDownPosition = null;

async function init() {
  console.log('🎮 Seismic Rocky — Menginisialisasi dunia cozy 3D...');
  loader = new Loader();
  loader.setProgress(5, 'Mempersiapkan mesin 3D...');

  setupRenderer();
  setupScene();
  setupCamera();
  clock = new THREE.Clock();
  loader.setProgress(15, 'Mesin 3D siap!');

  // 1. Buat Planet & Jalan Setapak Berbatu
  loader.setProgress(20, 'Membentuk planet bulat...');
  planet = new Planet(scene);

  loader.setProgress(30, 'Memasang jalan setapak berbatu...');
  roads = new Roads(scene, planet);

  // 2. Muat seluruh model gedung GLB milik pengguna
  loader.setProgress(40, 'Memuat model gedung...');
  buildings = new Buildings(scene, planet);
  await buildings.ready;

  // 3. Buat Lingkungan & Cuaca Siang
  loader.setProgress(50, 'Menambahkan awan dan cahaya matahari...');
  environment = new Environment(scene);

  // 4. Buat Props Dekorasi (Pohon, Lampu, Bangku, Kotak Surat)
  loader.setProgress(60, 'Menanam pohon dan menempatkan dekorasi...');
  props = new Props(scene, planet);

  // 5. Sistem Partikel & Panah Navigasi Kompas 3D
  loader.setProgress(68, 'Menyiapkan efek visual & kompas...');
  particleSystem = new ParticleSystem(scene);
  questPointer = new QuestPointer(scene);
  questAnimals = new QuestAnimals(scene, planet, roads);

  // 6. Karakter Kurir Pemain
  loader.setProgress(75, 'Menyiapkan kurir pos...');
  player = new Player(scene, planet, particleSystem, roads);

  // Kumpulkan collider tabrakan (Collision Detection)
  const allColliders = [
    ...buildings.getColliders(),
    ...props.getColliders()
  ];
  player.setColliders(allColliders);

  // 7. Penduduk Kota (NPCs)
  loader.setProgress(82, 'Memanggil penduduk kota...');
  npcManager = new NPCManager(scene, planet, roads, allColliders);

  // 8. Kamera & Kontrol
  loader.setProgress(88, 'Mengatur kamera orbital & kontrol...');
  cameraController = new CameraController(camera, renderer.domElement);
  cameraController.setTarget(player);
  inputManager = new InputManager();

  // 9. Sistem Misi & Percakapan
  loader.setProgress(94, 'Menyiapkan sistem pengantaran...');
  dialogSystem = new DialogSystem();
  inventory = new Inventory();
  questSystem = new QuestSystem(npcManager, questPointer, questAnimals);
  questSystem.onQuestUpdate = (quest, isCarrying) => { 
    updateQuestHUD(quest, isCarrying); 
  };

  const firstContact = questSystem.prepareNextQuest();
  updateQuestHUD(firstContact, 'meeting');
  setupNPCClickInteraction();

  loader.setProgress(100, 'Selamat datang di Rocky World!');
  await new Promise(resolve => setTimeout(resolve, 800));
  await loader.hide();

  const hud = document.getElementById('hud');
  if (hud) hud.classList.remove('hidden');

  isGameReady = true;
  console.log('✅ Rocky — Siap dimainkan!');
  animate();
}

function setupRenderer() {
  const canvas = document.getElementById('game-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  window.addEventListener('resize', onWindowResize);
}

function setupScene() {
  scene = new THREE.Scene();
  // Kabut lebih tipis supaya dunia yang luas tetap terlihat jauh.
  scene.fog = new THREE.FogExp2(0x9fb4d4, 0.0022);
}

function setupCamera() {
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1200);
  camera.position.set(0, 25, 30);
  camera.lookAt(0, 0, 0);
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function setupNPCClickInteraction() {
  // Listener dipasang di window, bukan canvas, karena zona sentuh mobile
  // menutupi canvas pada perangkat hybrid (laptop layar sentuh).
  window.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') return;
    pointerDownPosition = { x: event.clientX, y: event.clientY };
  });

  window.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') return;
    const pointerStart = pointerDownPosition;
    pointerDownPosition = null;
    if (!pointerStart) return;

    // Klik pada tombol interaksi ditangani InputManager, bukan raycast.
    if (event.target?.closest?.('#interact-btn')) return;

    const dragDistance = Math.hypot(
      event.clientX - pointerStart.x,
      event.clientY - pointerStart.y
    );
    if (dragDistance > 6) return;

    tryTapNPC(event.clientX, event.clientY);
  });

  // Di layar sentuh, zona kontrol menutupi canvas sehingga tap NPC diteruskan
  // dari zona kamera (kanan) maupun zona analog (kiri).
  cameraController.onTap = (clientX, clientY) => tryTapNPC(clientX, clientY);
  inputManager.onTap = (clientX, clientY) => tryTapNPC(clientX, clientY);
}

/** Raycast pada koordinat layar; ajak bicara NPC bila kena & cukup dekat. */
function tryTapNPC(clientX, clientY) {
  if (!isGameReady || dialogSystem.isOpen || interactCooldown > 0) return;

  const canvas = renderer.domElement;
  const bounds = canvas.getBoundingClientRect();
  pointerPosition.set(
    ((clientX - bounds.left) / bounds.width) * 2 - 1,
    -((clientY - bounds.top) / bounds.height) * 2 + 1
  );
  npcRaycaster.setFromCamera(pointerPosition, camera);

  const intersections = npcRaycaster.intersectObjects(
    npcManager.npcs.map(npc => npc.group),
    true
  );
  const clickedNPC = intersections.length
    ? npcManager.getNPCFromObject(intersections[0].object)
    : null;

  if (!clickedNPC || !clickedNPC.isPlayerNearby(player.getPosition())) return;
  interactCooldown = 0.5;
  interactWithNPC(clickedNPC);
}

function animate() {
  requestAnimationFrame(animate);
  if (!isGameReady) return;
  const deltaTime = Math.min(clock.getDelta(), 0.1);

  inputManager.update();
  if (!dialogSystem.isOpen) {
    player.update(deltaTime, inputManager, cameraController);
    handleNPCInteraction(deltaTime);
  } else {
    // Zona sentuh disembunyikan saat dialog terbuka sehingga touchend tidak
    // pernah sampai; lepas analog & jari kamera manual agar karakter tidak
    // jalan terus dan gestur kamera tidak nyangkut di mode cubit.
    inputManager.releaseJoystick();
    cameraController.releaseTouches();
  }
  // Dialog sudah ditutup (lewat tombol apa pun) → NPC kembali ke gerak biasa.
  if (talkingNPC && !dialogSystem.isOpen) {
    talkingNPC.setTalking(false);
    talkingNPC = null;
  }
  cameraController.update(deltaTime);
  planet.update(deltaTime);
  props.update(deltaTime);
  buildings.update(deltaTime);
  environment.update(deltaTime);
  npcManager.update(deltaTime, player.getPosition());
  questAnimals.update(deltaTime);
  particleSystem.update(deltaTime);
  questPointer.update(deltaTime, player.getPosition());

  if (interactCooldown > 0) interactCooldown -= deltaTime;
  renderer.render(scene, camera);
}

function handleNPCInteraction(deltaTime) {
  const playerPos = player.getPosition();
  const nearbyNPC = npcManager.getNearbyNPC(playerPos);
  const nearbyAnimal = questAnimals.getNearbyAnimal(playerPos);
  updateInteractionHint(nearbyNPC || nearbyAnimal);
  renderer.domElement.style.cursor = nearbyNPC ? 'pointer' : 'default';

  if (inputManager.interactPressed && nearbyAnimal && interactCooldown <= 0) {
    interactCooldown = 0.5;
    interactWithAnimal(nearbyAnimal);
    return;
  }

  if (inputManager.interactPressed && nearbyNPC && interactCooldown <= 0) {
    interactCooldown = 0.5;
    interactWithNPC(nearbyNPC);
  }
}

function interactWithAnimal(animal) {
  const activeQuest = questSystem.activeQuest;
  if (!activeQuest || activeQuest.type !== 'animal_rescue' || questSystem.isCarrying) return;
  if (animal.userData.animalType !== activeQuest.animal) return;

  const requiredCount = activeQuest.requiredCount || 1;
  const foundCount = Math.min((questSystem.foundAnimalCount || 0) + 1, requiredCount);
  dialogSystem.showAnimalFound(animal.userData.displayName, activeQuest, foundCount, requiredCount, () => {
    const allFound = questSystem.onAnimalFound(animal);
    if (allFound) {
      inventory.addItem({
        questId: activeQuest.id,
        name: activeQuest.item,
        description: activeQuest.description
      });
    }
  });
}

function updateInteractionHint(nearbyNPC) {
  const interactBtn = document.getElementById('interact-btn');
  if (interactBtn) {
    if (nearbyNPC) interactBtn.classList.add('near-npc');
    else interactBtn.classList.remove('near-npc');
  }
}

function interactWithNPC(npc) {
  const activeQuest = questSystem.activeQuest;

  if (talkingNPC && talkingNPC !== npc) talkingNPC.setTalking(false);
  talkingNPC = npc;
  npc.setTalking(true);

// belum ada quest
  const offeredQuest = questSystem.getQuestOfferForNPC(npc);
  if (offeredQuest) {
    dialogSystem.showQuestOffer(npc, offeredQuest,
      () => {
        questSystem.startQuest(offeredQuest);
        questSystem.acceptQuest();
        if (offeredQuest.type !== 'animal_rescue') {
          inventory.addItem({
            questId: offeredQuest.id,
            name: offeredQuest.item,
            description: offeredQuest.description
          });
          questSystem.onPackagePickedUp();
          updateQuestHUD(offeredQuest, true);
        }
      },
      () => {}
    );
    return;
  }

  // Kasus 1: Mengambil paket dari pengirim
  if (activeQuest && activeQuest.from === npc.name &&
      !inventory.hasItemForQuest(activeQuest.id) &&
      (activeQuest.type !== 'animal_rescue' || !questAnimals.activeAnimal)) {
    dialogSystem.showQuestOffer(npc, activeQuest,
      () => {
        questSystem.acceptQuest();
        if (activeQuest.type !== 'animal_rescue') {
          inventory.addItem({ questId: activeQuest.id, name: activeQuest.item, description: activeQuest.description });
          questSystem.onPackagePickedUp();
          updateQuestHUD(activeQuest, true);
        }
      },
      () => {}
    );
    return;
  }

  // Kasus 2: Menyerahkan paket ke penerima
  if (activeQuest && activeQuest.to === npc.name && inventory.hasItemForQuest(activeQuest.id)) {
    dialogSystem.showDeliveryComplete(npc, activeQuest, () => {
      inventory.removeItem(activeQuest.id);
      questSystem.completeQuest();
      setTimeout(() => {
        const nextQuest = questSystem.prepareNextQuest();
        if (nextQuest) updateQuestHUD(nextQuest, 'meeting');
        else showAllQuestsComplete();
      }, 1200);
    });
    return;
  }

  // Kasus 3: Percakapan santai sehari-hari
  dialogSystem.showGreeting(npc, () => {});
}

function updateQuestHUD(quest, carrying = false) {
  const questTitle = document.querySelector('.quest-title');
  const questDesc = document.querySelector('.quest-desc');
  if (!questTitle || !questDesc) return;

  questDesc.hidden = false;

  if (!quest) { 
    questTitle.textContent = '✨ Semua Misi Selesai!'; 
    questDesc.textContent = 'Kamu telah mengantarkan semua paket di kota!'; 
    return; 
  }
  if (carrying === 'meeting') {
    questTitle.textContent = `Temui ${quest.from}`;
    questDesc.textContent = '';
    questDesc.hidden = true;
  } else if (quest.type === 'animal_rescue' && carrying === 'searching') {
    const requiredCount = quest.requiredCount || 1;
    const foundCount = questSystem.foundAnimalCount || 0;
    questTitle.textContent = `🔎 Cari ${quest.item} (${foundCount}/${requiredCount})`;
    questDesc.textContent = `Cari di sekitar ${quest.searchArea}. Masih ada ${requiredCount - foundCount} yang belum ditemukan.`;
  } else if (carrying) {
    questTitle.textContent = quest.type === 'animal_rescue'
      ? `🐾 Kembalikan ke ${quest.to}`
      : `📦 Antarkan ke ${quest.to}`;
    questDesc.textContent = quest.type === 'animal_rescue'
      ? `Bawa ${quest.item} kembali kepada ${quest.to}. Ikuti navigasi!`
      : `Bawa ${quest.item} menuju ${quest.to}. Ikuti panah navigasi!`;
  } else { 
    questTitle.textContent = quest.type === 'animal_rescue'
      ? `❗ Temui ${quest.from}`
      : `📬 Ambil Paket di ${quest.from}`;
    questDesc.textContent = quest.description; 
  }
  if (carrying !== 'meeting') {
    const progress = questSystem.getProgress();
    questTitle.textContent += ` (${progress.completed}/${progress.total})`;
  }
}

function showAllQuestsComplete() {
  updateQuestHUD(null);
  audioManager.playDeliveryComplete();
  dialogSystem.showAnnouncement(
    'Luar Biasa!',
    'Semua misi hari ini telah tuntas! Hewan-hewan yang hilang sudah pulang dan seluruh penduduk kota Seismic Rocky berterima kasih kepadamu!',
    [{ label: 'Hore! 🎊', type: 'primary' }]
  );
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();