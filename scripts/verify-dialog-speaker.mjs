// Verifikasi giliran bicara di DialogSystem: gelembung, avatar, sorotan, dan
// rekap harus berpindah antara NPC dan pemain sesuai pembicara saat itu.
// DialogSystem hanya bergantung pada DOM + AudioManager, jadi cukup dijalankan
// di Node dengan stub DOM minimal (tanpa server Vite).

let failures = 0;
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures++;
    console.log(`  FAIL ${label} ${detail}`);
  }
}

/** Elemen DOM tiruan: cukup untuk dataset, classList, textContent, dan anak. */
function fakeElement(id) {
  const listeners = new Map();
  return {
    id,
    tagName: 'DIV',
    dataset: {},
    textContent: '',
    children: [],
    style: { setProperty() {} },
    set innerHTML(value) { if (value === '') this.children.length = 0; },
    get innerHTML() { return ''; },
    classList: {
      _set: new Set(),
      add(name) { this._set.add(name); },
      remove(name) { this._set.delete(name); },
      contains(name) { return this._set.has(name); },
      toggle(name, force) {
        const on = force === undefined ? !this._set.has(name) : force;
        if (on) this._set.add(name); else this._set.delete(name);
        return on;
      }
    },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    dispatch(type, event) {
      (listeners.get(type) || []).forEach(handler => handler(event));
    }
  };
}

const elements = new Map();
function el(id) {
  if (!elements.has(id)) elements.set(id, fakeElement(id));
  return elements.get(id);
}

// AudioManager menyentuh window saat modul dimuat; DialogSystem menyentuh
// document di constructor. Keduanya distub sebelum import dinamis.
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = {
  getElementById: (id) => el(id),
  createElement: (tag) => {
    const node = fakeElement(`created-${tag}`);
    node.tagName = tag.toUpperCase();
    node.className = '';
    node.onclick = null;
    return node;
  }
};

const { DialogSystem } = await import('../src/gameplay/DialogSystem.js');

const dialog = new DialogSystem();

const box = el('dialog-box');
const npcCard = el('dialog-npc-character');
const playerCard = el('dialog-player-character');
const speaker = el('dialog-speaker');
const speakerAvatar = el('dialog-speaker-avatar');
const says = el('dialog-says');
const recap = el('dialog-recap');
const recapName = el('dialog-recap-name');
const recapText = el('dialog-recap-text');
const recapAvatar = el('dialog-recap-avatar');
const buttons = el('dialog-buttons');

const NPC = { name: 'Nenek Tini', role: 'grandma', config: { outfitColor: 0x9c7bd4 } };
const PLAYER_EMOJI = '🧑‍🚀';
const NPC_EMOJI = '👵';

/** Klik tombol ke-index; skipTyping() dipakai agar tombol langsung tersedia. */
function clickButton(index = 0) {
  dialog.skipTyping();
  const button = buttons.children[index];
  if (!button) throw new Error(`tombol index ${index} tidak ada`);
  button.onclick({ stopPropagation() {} });
}

console.log('DialogSystem — giliran bicara NPC ⇄ pemain');

// 1. Sapaan dibuka NPC: seluruh penanda harus berada di sisi NPC.
dialog.showGreeting(NPC, () => {});
check('sapaan NPC ditandai data-speaker="npc"', box.dataset.speaker === 'npc',
  `speaker=${box.dataset.speaker}`);
check('kartu NPC disorot', npcCard.classList.contains('is-speaking'));
check('kartu pemain tidak disorot', !playerCard.classList.contains('is-speaking'));
check('nama pembicara = nama NPC', speaker.textContent === NPC.name, speaker.textContent);
check('avatar baris pembicara memakai emoji NPC', speakerAvatar.textContent === NPC_EMOJI,
  speakerAvatar.textContent);
check('kata kerja "berkata" untuk NPC', says.textContent === 'berkata', says.textContent);
check('rekap tersembunyi di baris pertama', recap.classList.contains('hidden'));

// 2. Pemain membalas: penanda pindah ke sisi pemain, baris NPC turun ke rekap.
const npcGreeting = dialog.lastLine.text;
clickButton();
check('giliran pemain ditandai data-speaker="player"', box.dataset.speaker === 'player',
  `speaker=${box.dataset.speaker}`);
check('kartu pemain disorot', playerCard.classList.contains('is-speaking'));
check('kartu NPC tidak lagi disorot', !npcCard.classList.contains('is-speaking'));
check('nama pembicara = Rocky', speaker.textContent === 'Rocky', speaker.textContent);
check('avatar baris pembicara memakai emoji pemain', speakerAvatar.textContent === PLAYER_EMOJI,
  speakerAvatar.textContent);
check('kata kerja "menjawab" untuk pemain', says.textContent === 'menjawab', says.textContent);
check('rekap menampilkan baris NPC sebelumnya',
  !recap.classList.contains('hidden') && recap.dataset.speaker === 'npc'
  && recapName.textContent === NPC.name && recapText.textContent === npcGreeting,
  `speaker=${recap.dataset.speaker} name=${recapName.textContent}`);
check('avatar rekap memakai emoji NPC', recapAvatar.textContent === NPC_EMOJI,
  recapAvatar.textContent);

// 3. NPC menutup percakapan: penanda kembali ke NPC, rekap memuat ucapan pemain.
const playerReply = dialog.lastLine.text;
clickButton();
check('giliran kembali ke NPC', box.dataset.speaker === 'npc', `speaker=${box.dataset.speaker}`);
check('kartu NPC disorot kembali', npcCard.classList.contains('is-speaking'));
check('kartu pemain tidak disorot', !playerCard.classList.contains('is-speaking'));
check('rekap kini milik pemain', recap.dataset.speaker === 'player'
  && recapName.textContent === 'Rocky', `speaker=${recap.dataset.speaker}`);
check('avatar rekap memakai emoji pemain', recapAvatar.textContent === PLAYER_EMOJI,
  recapAvatar.textContent);
check('teks rekap = ucapan pemain sebelumnya', recapText.textContent === playerReply,
  recapText.textContent);

// 4. Penutupan dialog membersihkan penanda giliran.
dialog.hide();
check('data-speaker dibersihkan saat dialog ditutup', box.dataset.speaker === undefined,
  `speaker=${box.dataset.speaker}`);
check('rekap disembunyikan saat dialog ditutup', recap.classList.contains('hidden'));

// 5. Penawaran quest: NPC bertanya, pemain menjawab.
const quest = { id: 'q1', item: 'Kue Cokelat', to: 'Pak Rudi', description: 'Antar kue.', requiredCount: 1 };
dialog.showQuestOffer(NPC, quest, () => {}, () => {});
check('penawaran quest dimulai dari sisi NPC', box.dataset.speaker === 'npc'
  && npcCard.classList.contains('is-speaking'), `speaker=${box.dataset.speaker}`);
clickButton(0);
check('balasan "terima quest" pindah ke sisi pemain', box.dataset.speaker === 'player'
  && playerCard.classList.contains('is-speaking'), `speaker=${box.dataset.speaker}`);

// 6. Pengantaran selesai: pemain bicara lebih dulu, lalu NPC membalas.
dialog.hide();
dialog.showDeliveryComplete(NPC, quest, () => {});
check('pengantaran dibuka oleh pemain', box.dataset.speaker === 'player'
  && playerCard.classList.contains('is-speaking'), `speaker=${box.dataset.speaker}`);
check('avatar baris pembicara = pemain', speakerAvatar.textContent === PLAYER_EMOJI,
  speakerAvatar.textContent);
clickButton(0);
check('balasan NPC pindah ke sisi NPC', box.dataset.speaker === 'npc'
  && npcCard.classList.contains('is-speaking'), `speaker=${box.dataset.speaker}`);
check('avatar baris pembicara = NPC', speakerAvatar.textContent === NPC_EMOJI,
  speakerAvatar.textContent);
check('rekap memuat ucapan pemain', recap.dataset.speaker === 'player'
  && recapName.textContent === 'Rocky', `speaker=${recap.dataset.speaker}`);

dialog.hide();
console.log(failures === 0 ? '\nSEMUA PEMERIKSAAN LULUS' : `\n${failures} PEMERIKSAAN GAGAL`);
// process.exitCode (bukan process.exit) supaya seluruh output stdout sempat
// tertulis sebelum proses berakhir.
process.exitCode = failures === 0 ? 0 : 1;

