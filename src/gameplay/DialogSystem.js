import { audioManager } from '../utils/AudioManager.js';

const ROLE_LABELS = {
  baker: 'Pembuat Roti', teacher: 'Guru', police: 'Polisi', florist: 'Penjual Bunga',
  musician: 'Musisi', grandma: 'Nenek', shopkeeper: 'Penjaga Toko',
  mechanic: 'Montir', city: 'Kota Seismic Rocky',
  chicken: 'Ayam yang Hilang', cat: 'Kucing yang Hilang'
};

const ROLE_EMOJIS = {
  baker: '👨‍🍳', teacher: '👩‍🏫', police: '👮', florist: '👩‍🌾', musician: '🧑‍🎤',
  grandma: '👵', shopkeeper: '🧑‍💼', mechanic: '🔧', city: '🎉',
  chicken: '🐔', cat: '🐈'
};

/** Identitas pemain: dipakai untuk mendeteksi & menandai giliran bicara Rocky. */
const PLAYER_NAME = 'Rocky';
const PLAYER_EMOJI = '🧑‍🚀';

export class DialogSystem {
  constructor() {
    this.overlay = document.getElementById('dialog-overlay');
    this.box = document.getElementById('dialog-box');
    this.speakerEl = document.getElementById('dialog-speaker');
    this.textEl = document.getElementById('dialog-text');
    this.buttonsEl = document.getElementById('dialog-buttons');
    this.eyebrow = document.getElementById('dialog-eyebrow');
    this.stageTitle = document.getElementById('dialog-stage-title');
    this.stageIcon = document.getElementById('dialog-stage-icon');
    this.status = document.getElementById('dialog-status');
    this.npcCharacter = document.getElementById('dialog-npc-character');
    this.playerCharacter = document.getElementById('dialog-player-character');
    this.npcPortrait = document.getElementById('dialog-npc-portrait');
    this.npcEmoji = document.getElementById('dialog-npc-emoji');
    this.npcName = document.getElementById('dialog-npc-name');
    this.npcRole = document.getElementById('dialog-npc-role');
    this.questCard = document.getElementById('dialog-quest-card');
    this.questIcon = document.getElementById('dialog-quest-icon');
    this.questLabel = document.getElementById('dialog-quest-label');
    this.questTitle = document.getElementById('dialog-quest-title');
    this.questObjective = document.getElementById('dialog-quest-objective');
    this.questProgress = document.getElementById('dialog-quest-progress');
    this.speakerAvatar = document.getElementById('dialog-speaker-avatar');
    this.saysEl = document.getElementById('dialog-says');
    this.recap = document.getElementById('dialog-recap');
    this.recapAvatar = document.getElementById('dialog-recap-avatar');
    this.recapName = document.getElementById('dialog-recap-name');
    this.recapText = document.getElementById('dialog-recap-text');

    this.isOpen = false;
    this.typingSpeed = 26;
    this.typeInterval = null;
    this.isTyping = false;
    this.fullText = '';
    this.currentButtons = [];
    // Identitas lawan bicara + baris terakhir, dipakai untuk menandai giliran.
    this.npcIdentity = { name: 'NPC', emoji: '🙂' };
    this.lastLine = null;

    this.overlay?.addEventListener('click', (event) => {
      if (this.isTyping && event.target.tagName !== 'BUTTON') this.skipTyping();
    });
  }

  setupDialog(character, mode = 'talk') {
    this.box.dataset.mode = mode;
    this.npcName.textContent = character.name;
    this.npcRole.textContent = ROLE_LABELS[character.role] || 'Penduduk Kota';
    const emoji = ROLE_EMOJIS[character.role] || '🙂';
    this.npcEmoji.textContent = emoji;
    this.npcIdentity = { name: character.name, emoji };
    const color = character.config?.outfitColor ?? 0x607d8b;
    this.npcPortrait.style.setProperty('--portrait-color', `#${Number(color).toString(16).padStart(6, '0')}`);
    this.setActiveSpeaker(character.name, false);
    this.questCard.classList.add('hidden');
    this.lastLine = null;
    this.recap.classList.add('hidden');
  }

  /** Pindahkan seluruh penanda giliran (gelembung, avatar, sorotan) ke pembicara. */
  setActiveSpeaker(speaker, isPlayer = speaker === PLAYER_NAME) {
    this.speakerEl.textContent = speaker;
    this.speakerAvatar.textContent = isPlayer ? PLAYER_EMOJI : this.npcIdentity.emoji;
    this.saysEl.textContent = isPlayer ? 'menjawab' : 'berkata';
    this.playerCharacter.classList.toggle('is-speaking', isPlayer);
    this.npcCharacter.classList.toggle('is-speaking', !isPlayer);
    this.box.dataset.speaker = isPlayer ? 'player' : 'npc';
  }

  setStage({ eyebrow, title, icon, status }) {
    this.eyebrow.textContent = eyebrow;
    this.stageTitle.textContent = title;
    this.stageIcon.textContent = icon;
    this.status.textContent = status;
  }

  setQuestCard(quest, { label, objective, progress }) {
    this.questIcon.textContent = quest.animal === 'chicken' ? '🐔' : quest.animal === 'cat' ? '🐈' : '📦';
    this.questLabel.textContent = label;
    this.questTitle.textContent = quest.item || 'Misi Pengantaran';
    this.questObjective.textContent = objective;
    this.questProgress.textContent = progress;
    this.questCard.classList.remove('hidden');
  }

  /** Tampilkan baris sebelumnya di footer supaya alur bolak-balik tetap terbaca. */
  setRecap(line) {
    if (!line) {
      this.recap.classList.add('hidden');
      return;
    }
    this.recap.dataset.speaker = line.isPlayer ? 'player' : 'npc';
    this.recapAvatar.textContent = line.isPlayer ? PLAYER_EMOJI : this.npcIdentity.emoji;
    this.recapName.textContent = line.speaker;
    this.recapText.textContent = line.text;
    this.recap.classList.remove('hidden');
  }

  clearTyping() {
    if (this.typeInterval) clearInterval(this.typeInterval);
    this.typeInterval = null;
    this.isTyping = false;
  }

  skipTyping() {
    this.clearTyping();
    this.textEl.textContent = this.fullText;
    this.createButtons(this.currentButtons);
  }

  show(speaker, text, buttons = []) {
    if (!this.overlay) return;
    this.clearTyping();
    if (!this.box.dataset.mode) {
      this.setupDialog({ name: speaker, role: 'city', config: { outfitColor: 0xffd700 } });
      this.setStage({ eyebrow: 'PENGUMUMAN KOTA', title: 'Kabar Baik', icon: '🎉', status: 'SELESAI' });
    }
    this.isOpen = true;
    this.fullText = text;
    this.currentButtons = buttons;
    const isPlayer = speaker === PLAYER_NAME;
    this.setActiveSpeaker(speaker, isPlayer);
    this.setRecap(this.lastLine);
    this.lastLine = { speaker, text, isPlayer };
    this.textEl.textContent = '';
    this.buttonsEl.innerHTML = '';
    this.overlay.classList.remove('hidden');
    this.typeText(text, buttons);
  }

  typeText(text, buttons) {
    this.isTyping = true;
    let charIndex = 0;
    this.typeInterval = setInterval(() => {
      const char = text.charAt(charIndex);
      this.textEl.textContent += char;
      charIndex += 1;
      if (char && char !== ' ' && charIndex % 2 === 0) audioManager.playTalk();
      if (charIndex >= text.length) {
        clearInterval(this.typeInterval);
        this.typeInterval = null;
        this.isTyping = false;
        this.createButtons(buttons);
      }
    }, this.typingSpeed);
  }

  createButtons(buttons) {
    if (!buttons?.length) return;
    this.buttonsEl.innerHTML = '';
    buttons.forEach((buttonInfo) => {
      const button = document.createElement('button');
      button.textContent = buttonInfo.label;
      button.className = buttonInfo.type === 'secondary' ? 'btn-secondary' : 'btn-primary';
      button.onclick = (event) => {
        event.stopPropagation();
        audioManager.playClick();
        if (buttonInfo.close !== false) this.hide();
        buttonInfo.action?.();
      };
      this.buttonsEl.appendChild(button);
    });
  }

  showAnnouncement(title, text, buttons = []) {
    const announcer = {
      name: 'Kabar Kota',
      role: 'city',
      config: { outfitColor: 0xffd700 }
    };
    this.setupDialog(announcer, 'announcement');
    this.setStage({ eyebrow: 'PENGUMUMAN KOTA', title, icon: '🎉', status: 'SELESAI' });
    this.show(announcer.name, text, buttons);
  }

  showQuestOffer(npc, quest, onAccept, onDecline) {
    this.setupDialog(npc, 'offer');
    this.setStage({ eyebrow: 'PERMINTAAN BANTUAN', title: 'Quest Tersedia', icon: '❗', status: 'MISI BARU' });
    const requiredCount = quest.requiredCount || 1;
    this.setQuestCard(quest, { label: 'MISI BARU', objective: quest.description, progress: `0/${requiredCount}` });
    const text = quest.type === 'animal_rescue'
      ? `Tolong bantu aku. ${quest.description}`
      : `Halo, Rocky! Bisakah kamu mengantarkan ${quest.item} kepada ${quest.to}?`;
    this.show(npc.name, text, [
      {
        label: 'Terima Quest ✓',
        type: 'primary',
        close: false,
        action: () => this.show(PLAYER_NAME, quest.type === 'animal_rescue'
          ? 'Tentu, aku akan mencarinya dan membawanya pulang dengan selamat!'
          : `Tentu! Aku akan mengantarkan ${quest.item} kepada ${quest.to}.`, [
          {
            label: 'Mulai Quest →',
            type: 'primary',
            action: () => { audioManager.playQuestAccept(); onAccept?.(); }
          }
        ])
      },
      {
        label: 'Nanti Dulu',
        type: 'secondary',
        close: false,
        action: () => this.show(PLAYER_NAME, 'Maaf, aku belum bisa membantu sekarang. Aku akan kembali lagi nanti.', [
          { label: 'Sampai Nanti 👋', type: 'secondary', action: onDecline }
        ])
      }
    ]);
  }

  showAnimalFound(animalName, quest, foundCount, requiredCount, onRescue) {
    const allFound = foundCount >= requiredCount;
    const animalLabel = quest.animal === 'chicken' ? 'ayam' : 'kucing';
    this.setupDialog({
      name: animalName,
      role: quest.animal,
      config: { outfitColor: quest.animal === 'chicken' ? 0xffd166 : 0xf2a65a }
    }, 'found');
    this.setStage({
      eyebrow: 'HEWAN DITEMUKAN',
      title: allFound ? 'Saatnya Kembali' : 'Pencarian Berlanjut',
      icon: '✨',
      status: `${foundCount}/${requiredCount}`
    });
    this.setQuestCard(quest, {
      label: 'TARGET DITEMUKAN',
      objective: allFound
        ? `Bawa ${requiredCount > 1 ? `semua ${animalLabel}` : animalLabel} kembali kepada ${quest.to}.`
        : `Masih ada ${requiredCount - foundCount} ${animalLabel} yang harus ditemukan.`,
      progress: `${foundCount}/${requiredCount}`
    });
    const sound = quest.animal === 'chicken' ? 'Petok-petok!' : 'Meong!';
    const message = allFound
      ? `${sound} Kamu berhasil menemukan ${requiredCount > 1 ? `semua ${requiredCount} ${animalLabel}` : animalLabel}!`
      : `${sound} ${animalLabel.charAt(0).toUpperCase() + animalLabel.slice(1)} ditemukan! (${foundCount}/${requiredCount})`;
    this.show(animalName, message, [
      {
        label: 'Tenangkan Hewan',
        type: 'primary',
        close: false,
        action: () => this.show(PLAYER_NAME, allFound
          ? `Kalian semua sudah aman. Ayo kembali kepada ${quest.to}!`
          : `${animalLabel.charAt(0).toUpperCase() + animalLabel.slice(1)} ini sudah aman. Aku akan mencari yang lainnya!`, [
          { label: allFound ? `Bawa ke ${quest.to} →` : 'Lanjut Cari →', type: 'primary', action: onRescue }
        ])
      }
    ]);
  }

  showDeliveryComplete(npc, quest, onContinue) {
    this.setupDialog(npc, 'complete');
    this.setStage({ eyebrow: 'QUEST SELESAI', title: 'Bantuan Berhasil', icon: '🏆', status: 'BERHASIL' });
    const requiredCount = quest.requiredCount || 1;
    this.setQuestCard(quest, {
      label: 'MISI SELESAI',
      objective: quest.type === 'animal_rescue'
        ? `${quest.item} sudah kembali dengan selamat.`
        : `${quest.item} telah diterima oleh ${quest.to}.`,
      progress: `${requiredCount}/${requiredCount}`
    });
    const rockyText = quest.type === 'animal_rescue'
      ? `Aku sudah menemukan ${quest.item}. Semuanya pulang dengan aman!`
      : `Halo, aku membawa ${quest.item} untukmu. Kirimannya sudah sampai!`;
    const text = quest.type === 'animal_rescue'
      ? `Syukurlah, ${quest.item} sudah kembali! Terima kasih sudah menemukan dan membawanya pulang, Rocky.`
      : `Wah, ${quest.item} sudah sampai dengan selamat! Terima kasih banyak, Rocky.`;
    this.show(PLAYER_NAME, rockyText, [
      {
        label: 'Dengarkan Balasan →',
        type: 'primary',
        close: false,
        action: () => this.show(npc.name, text, [
          { label: 'Selesaikan Quest ✓', type: 'primary', action: () => { audioManager.playDeliveryComplete(); onContinue?.(); } }
        ])
      }
    ]);
  }

  showGreeting(npc, onClose) {
    this.setupDialog(npc, 'talk');
    this.setStage({ eyebrow: 'PERCAKAPAN', title: 'Penduduk Kota', icon: '💬', status: 'BICARA' });
    this.show(npc.name, npc.greeting || 'Halo! Semoga harimu menyenangkan.', [
      {
        label: 'Balas Sapaan →',
        type: 'primary',
        close: false,
        action: () => this.show(PLAYER_NAME, npc.rockyReply || 'Halo juga! Senang bertemu denganmu hari ini.', [
          {
            label: 'Lanjutkan →',
            type: 'primary',
            close: false,
            action: () => this.show(npc.name, npc.followUp || 'Senang berbincang denganmu, Rocky. Semoga perjalananmu menyenangkan!', [
              { label: 'Sampai Jumpa! 👋', type: 'primary', action: onClose }
            ])
          }
        ])
      }
    ]);
  }

  hide() {
    if (!this.overlay) return;
    this.clearTyping();
    this.overlay.classList.add('hidden');
    this.buttonsEl.innerHTML = '';
    this.questCard.classList.add('hidden');
    this.recap.classList.add('hidden');
    this.fullText = '';
    this.currentButtons = [];
    this.lastLine = null;
    delete this.box.dataset.mode;
    delete this.box.dataset.speaker;
    this.isOpen = false;
  }
}
