export class Loader {
  constructor() {
    this.screen = document.getElementById('loading-screen');
    this.progressBar = document.getElementById('progress-bar');
    this.percentText = document.getElementById('progress-text');
    this.progress = 0;
  }
  
  setProgress(value, label = '') {
    this.progress = Math.min(Math.max(value, 0), 100);
    if (this.progressBar) {
      this.progressBar.style.width = `${this.progress}%`;
    }
    if (this.percentText) {
      this.percentText.textContent = `${Math.floor(this.progress)}% ${label ? '- ' + label : ''}`;
    }
  }
  
  async hide() {
    if (!this.screen) return;
    this.setProgress(100, 'Selesai!');
    return new Promise((resolve) => {
      setTimeout(() => {
        this.screen.style.transition = 'opacity 0.8s ease';
        this.screen.style.opacity = '0';
        setTimeout(() => {
          this.screen.style.display = 'none';
          resolve();
        }, 800);
      }, 500);
    });
  }
}