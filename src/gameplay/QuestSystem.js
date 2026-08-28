export class QuestSystem {
  constructor(npcManager, questPointer, questAnimals = null) {
    this.npcManager = npcManager;
    this.questPointer = questPointer;
    this.questAnimals = questAnimals;
    this.quests = this.generateQuests();
    this.activeQuest = null;
    this.pendingQuest = null;
    this.completedQuests = [];
    this.isCarrying = false;
    
    this.onQuestUpdate = null; 
  }
  
  generateQuests() {
    return [
      { 
        id: 'q1', 
        type: 'animal_rescue',
        from: 'Nenek Tini',
        to: 'Nenek Tini',
        animal: 'chicken',
        item: 'Ayam Nenek Tini',
        requiredCount: 5,
        searchArea: 'hutan',
        description: 'Lima ayamku lepas dan berlari ke dalam hutan. Tolong temukan semuanya lalu bawa kembali kepadaku, ya!'
      },
      { 
        id: 'q2', 
        type: 'animal_rescue',
        from: 'Ibu Sari',
        to: 'Ibu Sari',
        animal: 'cat',
        item: 'Kucing Ibu Sari',
        searchArea: 'tepi jalan',
        description: 'Kucingku menghilang saat berjalan-jalan. Tolong cari dia di sekitar jalan dan bawa pulang dengan selamat!'
      },
      { 
        id: 'q3', 
        from: 'Mbak Bunga', 
        to: 'Mas Budi', 
        item: 'Bunga Mawar', 
        description: 'Tolong berikan bunga mawar ini untuk Mas Budi ya, katanya dia butuh inspirasi lagu baru.' 
      },
      { 
        id: 'q4', 
        from: 'Kak Dina', 
        to: 'Pak Andi', 
        item: 'Paket Seragam', 
        description: 'Ini ada paket seragam baru untuk polisi Andi. Antarkan ya.' 
      },
      { 
        id: 'q5', 
        from: 'Mas Budi', 
        to: 'Kak Dina', 
        item: 'Pita Kaset', 
        description: 'Tolong antarkan kaset rekaman lagu baru saya ke toko Kak Dina.' 
      },
      {
        id: 'q6',
        from: 'Pak Bagas',
        to: 'Mas Toni',
        item: 'Kunci Mobil Patroli',
        description: 'Mobil patroliku perlu diservis. Tolong bawa kuncinya ke Mas Toni si montir, ya.'
      },
      {
        id: 'q7',
        from: 'Bu Mira',
        to: 'Pak Wali',
        item: 'Laporan Lalu Lintas',
        description: 'Ini laporan lalu lintas bulan ini. Tolong serahkan langsung kepada Pak Wali.'
      }
    ];
  }
  
  getNextQuest() {
    return this.quests.find(
      q => !this.completedQuests.some(completed => completed.id === q.id) &&
           (!this.activeQuest || this.activeQuest.id !== q.id)
    ) || null;
  }

  /**
   * Menandai NPC yang perlu ditemui tanpa mengaktifkan quest.
   * Quest baru benar-benar aktif setelah pemain berbicara dan menerimanya.
   */
  prepareNextQuest() {
    if (this.activeQuest) return null;

    this.pendingQuest = this.getNextQuest();
    this.isCarrying = false;
    this.questAnimals?.hideAll();

    if (!this.pendingQuest) {
      if (this.questPointer) this.questPointer.setTarget(null);
      return null;
    }

    const senderNPC = this.npcManager.getNPCByName(this.pendingQuest.from);
    if (senderNPC) {
      senderNPC.setQuestState('quest_giver');
      if (this.questPointer) this.questPointer.setTarget(senderNPC.group.position);
    }

    return this.pendingQuest;
  }

  getQuestOfferForNPC(npc) {
    if (this.activeQuest || !this.pendingQuest || npc?.name !== this.pendingQuest.from) return null;
    return this.pendingQuest;
  }
  
  startQuest(quest) {
    if (!quest) return;
    this.activeQuest = quest;
    this.pendingQuest = null;
    this.isCarrying = false;
    this.foundAnimalCount = 0;
    this.questAnimals?.hideAll();
    
    const senderNPC = this.npcManager.getNPCByName(quest.from);
    if (senderNPC) senderNPC.setQuestState('quest_giver');
    
    const receiverNPC = this.npcManager.getNPCByName(quest.to);
    if (receiverNPC && receiverNPC !== senderNPC) receiverNPC.setQuestState('none');
    
    if (this.questPointer && senderNPC) {
      this.questPointer.setTarget(senderNPC.group.position);
    }

    if (typeof this.onQuestUpdate === 'function') {
      this.onQuestUpdate(this.activeQuest, false);
    }
  }

  acceptQuest() {
    if (!this.activeQuest) return;
    const senderNPC = this.npcManager.getNPCByName(this.activeQuest.from);
    if (senderNPC) senderNPC.setQuestState('none');

    if (this.activeQuest.type === 'animal_rescue') {
      const animal = this.questAnimals?.show(this.activeQuest.animal);
      if (this.questPointer && animal) this.questPointer.setTarget(animal.position);
      if (typeof this.onQuestUpdate === 'function') {
        this.onQuestUpdate(this.activeQuest, 'searching');
      }
    }
  }

  onPackagePickedUp() {
    this.isCarrying = true;
    const senderNPC = this.npcManager.getNPCByName(this.activeQuest.from);
    if (senderNPC) senderNPC.setQuestState('none');
    const receiverNPC = this.npcManager.getNPCByName(this.activeQuest.to);
    if (receiverNPC) receiverNPC.setQuestState('delivery_target');
    if (this.questPointer && receiverNPC) {
      this.questPointer.setTarget(receiverNPC.group.position);
    }
  }

  onAnimalFound(animal) {
    if (!this.activeQuest || this.activeQuest.type !== 'animal_rescue') return;
    const requiredCount = this.activeQuest.requiredCount || 1;
    this.foundAnimalCount = Math.min((this.foundAnimalCount || 0) + 1, requiredCount);
    const nextAnimal = this.questAnimals?.collect(this.activeQuest.animal, animal);

    if (this.foundAnimalCount < requiredCount) {
      if (this.questPointer && nextAnimal) this.questPointer.setTarget(nextAnimal.position);
      if (typeof this.onQuestUpdate === 'function') {
        this.onQuestUpdate(this.activeQuest, 'searching');
      }
      return false;
    }

    this.isCarrying = true;
    const ownerNPC = this.npcManager.getNPCByName(this.activeQuest.to);
    if (ownerNPC) ownerNPC.setQuestState('delivery_target');
    if (this.questPointer && ownerNPC) {
      this.questPointer.setTarget(ownerNPC.group.position);
    }
    if (typeof this.onQuestUpdate === 'function') {
      this.onQuestUpdate(this.activeQuest, true);
    }
    return true;
  }
  
  completeQuest() {
    if (!this.activeQuest) return;
    
    const receiverNPC = this.npcManager.getNPCByName(this.activeQuest.to);
    if (receiverNPC) receiverNPC.setQuestState('none');

    this.completedQuests.push(this.activeQuest);
    const completedInfo = this.activeQuest;
    this.activeQuest = null;
    this.isCarrying = false;
    this.questAnimals?.hideAll();
    
    if (this.questPointer) {
      this.questPointer.setTarget(null);
    }

    if (typeof this.onQuestUpdate === 'function') {
      this.onQuestUpdate(completedInfo, 'completed');
    }
    
  }
  
  getProgress() {
    return { 
      completed: this.completedQuests.length, 
      total: this.quests.length 
    };
  }
}