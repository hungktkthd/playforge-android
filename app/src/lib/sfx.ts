const MUTE_KEY = 'playforge_sfx_muted';
const BGM_KEY = 'playforge_bgm_on';

let audioCtx: AudioContext | null = null;
let bgmTimer: number | null = null;
let bgmStep = 0;

let mutedState: boolean = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

let bgmEnabled: boolean = (() => {
  try {
    return localStorage.getItem(BGM_KEY) === '1';
  } catch {
    return false;
  }
})();

// Gentle ambient synthwave arpeggio notes (Am - F - C - G)
const BGM_SEQUENCE = [
  220, 261.63, 329.63, 440,
  174.61, 220, 261.63, 349.23,
  130.81, 196, 261.63, 329.63,
  196, 246.94, 293.66, 392,
];

function startBgmLoop() {
  if (bgmTimer !== null || typeof window === 'undefined' || mutedState || !bgmEnabled) return;
  bgmTimer = window.setInterval(() => {
    if (mutedState || !bgmEnabled) return;
    const freq = BGM_SEQUENCE[bgmStep % BGM_SEQUENCE.length];
    bgmStep++;
    playTone(freq, 0.42, 'sine', 0.022);
    if (bgmStep % 4 === 1) {
      playTone(freq / 2, 0.9, 'triangle', 0.018);
    }
  }, 480);
}

function stopBgmLoop() {
  if (bgmTimer !== null) {
    window.clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

function getCtx(): AudioContext | null {
  if (mutedState || typeof window === 'undefined') return null;
  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  endFreq?: number,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // ignore audio errors
  }
}

export const sfx = {
  isMuted(): boolean {
    return mutedState;
  },
  isBgmEnabled(): boolean {
    return bgmEnabled && !mutedState;
  },
  toggleBgm(): boolean {
    bgmEnabled = !bgmEnabled;
    if (bgmEnabled && mutedState) {
      mutedState = false;
      try {
        localStorage.setItem(MUTE_KEY, '0');
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem(BGM_KEY, bgmEnabled ? '1' : '0');
    } catch {
      // ignore
    }
    if (bgmEnabled) {
      playTone(440, 0.14, 'triangle', 0.06, 659.25);
      startBgmLoop();
    } else {
      stopBgmLoop();
    }
    return bgmEnabled;
  },
  toggleMute(): boolean {
    mutedState = !mutedState;
    try {
      localStorage.setItem(MUTE_KEY, mutedState ? '1' : '0');
    } catch {
      // ignore
    }
    if (mutedState) {
      stopBgmLoop();
    } else {
      playTone(580, 0.08, 'triangle', 0.08, 760);
      if (bgmEnabled) startBgmLoop();
    }
    return mutedState;
  },
  click() {
    playTone(520, 0.055, 'triangle', 0.06, 680);
  },
  move() {
    playTone(320, 0.06, 'sine', 0.06, 440);
  },
  eat() {
    playTone(480, 0.08, 'triangle', 0.08, 740);
    playTone(760, 0.09, 'sine', 0.07, 980, 0.05);
  },
  score() {
    playTone(620, 0.08, 'triangle', 0.08, 880);
    playTone(880, 0.12, 'triangle', 0.07, 1180, 0.06);
  },
  stack(combo = 1) {
    const base = 300 * Math.pow(1.07, Math.min(combo, 16));
    playTone(base, 0.11, 'triangle', 0.09, base * 1.15);
    if (combo >= 2) {
      playTone(base * 1.5, 0.14, 'sine', 0.06, base * 1.6, 0.04);
    }
  },
  shoot() {
    playTone(920, 0.07, 'sawtooth', 0.04, 240);
  },
  explode() {
    playTone(180, 0.18, 'sawtooth', 0.09, 45);
    playTone(110, 0.22, 'square', 0.05, 38, 0.02);
  },
  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, 0.18, 'triangle', 0.08, n * 1.02, idx * 0.08);
    });
  },
  lose() {
    playTone(320, 0.16, 'sawtooth', 0.07, 220);
    playTone(210, 0.26, 'sawtooth', 0.06, 95, 0.12);
  },
};
