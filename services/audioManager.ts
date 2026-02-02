// A silent MP3/WAV data URI (very short) to act as a placeholder
const SILENT_AUDIO_URI = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

class AudioManager {
  private audio: HTMLAudioElement | null = null;
  private isUnlocked: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.audio = new Audio();
      // Crucial for iOS to allow audio playback without entering fullscreen video mode
      (this.audio as any).playsInline = true;
      
      // Setup event listeners for debugging / state management
      this.audio.addEventListener('error', (e) => {
        console.warn("Audio element error:", e);
      });
    }
  }

  /**
   * Must be called on the very first user interaction (touchstart/click) anywhere in the app.
   */
  public unlock() {
    if (this.isUnlocked || !this.audio) return;
    
    // Play silence briefly to "bless" the audio element
    this.audio.src = SILENT_AUDIO_URI;
    this.audio.volume = 0.01;
    this.audio.loop = false;
    
    this.audio.play()
      .then(() => {
        this.isUnlocked = true;
        // Pause immediately after success, we just needed the permission
        if (this.audio) this.audio.pause();
        console.log("Audio unlocked successfully");
      })
      .catch((e) => {
        console.warn("Audio unlock failed (likely no user gesture):", e);
      });
  }

  /**
   * Handles the full "Click -> Keep Alive -> Fetch -> Play" cycle.
   * This preserves the user gesture token across the async fetch gap.
   */
  public async playWithFetch(fetcher: () => Promise<string>): Promise<void> {
    if (!this.audio) return;

    // 1. IMMEDIATE: Play silent loop to seize the audio session
    // This tells iOS "We are playing media"
    const prevSrc = this.audio.src;
    this.audio.src = SILENT_AUDIO_URI;
    this.audio.loop = true;
    this.audio.volume = 0.01; // Silent but "active"

    try {
      await this.audio.play();
    } catch (e) {
      console.warn("Keep-alive play failed:", e);
      // Attempt to continue anyway
    }

    // 2. ASYNC: Fetch the real audio data
    try {
      const realAudioUri = await fetcher();

      // 3. SWAP: Replace source and play real audio
      // The session is already open, so this swap is allowed
      this.audio.pause(); // Stop loop
      this.audio.src = realAudioUri;
      this.audio.loop = false;
      this.audio.volume = 1.0;
      
      await this.audio.play();

    } catch (error) {
      // Cleanup on error
      this.audio.pause();
      this.audio.src = prevSrc; // Restore or clear
      this.audio.loop = false;
      throw error;
    }
  }

  /**
   * Simple play for cached data
   */
  public async playCached(uri: string): Promise<void> {
    if (!this.audio) return;
    this.audio.src = uri;
    this.audio.loop = false;
    this.audio.volume = 1.0;
    await this.audio.play();
  }
}

export const audioManager = new AudioManager();
