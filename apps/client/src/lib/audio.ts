class VttAudioEngine {
  private ambientEl: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private localVolume = 0.8;
  private serverVolume = 0.4;
  private playing = false;

  setLocalVolume(vol: number) {
    this.localVolume = Math.max(0, Math.min(1, vol));
    if (this.ambientEl) {
      this.ambientEl.volume = this.serverVolume * this.localVolume;
    }
  }

  applyAmbient(url: string | null, volume: number, playing: boolean) {
    this.serverVolume = Math.max(0, Math.min(1, volume));
    this.playing = playing;

    if (!url || !playing) {
      this.ambientEl?.pause();
      if (!url) {
        this.currentUrl = null;
        this.ambientEl = null;
      }
      return;
    }

    if (this.currentUrl !== url || !this.ambientEl) {
      this.ambientEl?.pause();
      const el = new Audio(url);
      el.loop = true;
      this.ambientEl = el;
      this.currentUrl = url;
    }

    this.ambientEl.volume = this.serverVolume * this.localVolume;
    void this.ambientEl.play().catch(() => {
      // Browser autoplay policy until first click
    });
  }

  playSfx(url: string, volume: number) {
    if (!url || this.localVolume <= 0) return;
    const el = new Audio(url);
    el.volume = Math.max(0, Math.min(1, volume * this.localVolume));
    void el.play().catch(() => {
      // Ignore autoplay errors
    });
  }

  resumeIfNeeded() {
    if (this.playing && this.ambientEl && this.ambientEl.paused) {
      void this.ambientEl.play().catch(() => {});
    }
  }
}

export const audioEngine = new VttAudioEngine();
