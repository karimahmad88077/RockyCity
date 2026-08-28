export class Inventory {
  constructor() {
    this.items = [];
    this.maxItems = 3;
    this.hudElement = document.getElementById('letter-count');
    this.updateHUD();
  }
  
  addItem(item) {
    if (this.items.length < this.maxItems) {
      this.items.push(item);
      this.updateHUD();
      return true;
    }
    console.warn("Tas penuh! Tidak bisa membawa lebih banyak barang.");
    return false;
  }
  
  removeItem(questId) {
    this.items = this.items.filter(item => item.questId !== questId);
    this.updateHUD();
  }
  
  hasItemForQuest(questId) {
    return this.items.some(item => item.questId === questId);
  }
  
  updateHUD() {
    if (!this.hudElement) return;
    const count = this.items.length;
    this.hudElement.textContent = count;
  }
}