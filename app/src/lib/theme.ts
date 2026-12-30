export type AppTheme = 'cyber' | 'sunset' | 'emerald';
export type GraphicsQuality = 'eco' | 'standard' | 'ultra';

const THEME_KEY = 'playforge_theme_v1';
const GFX_KEY = 'playforge_gfx_v1';

export interface ThemeOption {
  id: AppTheme;
  name: string;
  desc: string;
  swatches: [string, string, string];
}

export interface GraphicsOption {
  id: GraphicsQuality;
  name: string;
  desc: string;
  ratioLabel: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'cyber',
    name: 'Cyber Neon',
    desc: 'Xanh băng & tím không gian',
    swatches: ['#090b14', '#00f0ff', '#a855f7'],
  },
  {
    id: 'sunset',
    name: 'Sunset Arcade',
    desc: 'Hoàng hôn cam hồng rực rỡ',
    swatches: ['#1a0c1d', '#fb923c', '#f43f5e'],
  },
  {
    id: 'emerald',
    name: 'Emerald Matrix',
    desc: 'Xanh ngọc lục bảo tương lai',
    swatches: ['#051412', '#10b981', '#2dd4bf'],
  },
];

export const GRAPHICS_OPTIONS: GraphicsOption[] = [
  {
    id: 'eco',
    name: 'Tiết kiệm pin',
    desc: 'Nhẹ máy, mượt cho điện thoại cũ',
    ratioLabel: '1.0x',
  },
  {
    id: 'standard',
    name: 'Cân bằng',
    desc: 'Rõ nét vừa phải, mát máy',
    ratioLabel: '1.5x',
  },
  {
    id: 'ultra',
    name: 'Siêu nét',
    desc: 'Độ phân giải 3D tối đa',
    ratioLabel: '2.0x',
  },
];

export function getTheme(): AppTheme {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'sunset' || val === 'emerald' || val === 'cyber') return val;
  } catch {
    // ignore
  }
  return 'cyber';
}

export function setTheme(theme: AppTheme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
}

export function getGraphicsQuality(): GraphicsQuality {
  try {
    const val = localStorage.getItem(GFX_KEY);
    if (val === 'eco' || val === 'standard' || val === 'ultra') return val;
  } catch {
    // ignore
  }
  return 'ultra';
}

export function setGraphicsQuality(quality: GraphicsQuality): void {
  try {
    localStorage.setItem(GFX_KEY, quality);
  } catch {
    // ignore
  }
}

export function get3DPixelRatio(): number {
  const q = getGraphicsQuality();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (q === 'eco') return 1;
  if (q === 'standard') return Math.min(dpr, 1.5);
  return Math.min(dpr, 2);
}

export function initAppearance(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = getTheme();
  }
}

export function disposeRendererSafely(
  renderer: { getContext?: () => WebGLRenderingContext | WebGL2RenderingContext | null; domElement?: HTMLCanvasElement; dispose: () => void } | null | undefined
): void {
  if (!renderer) return;
  try {
    const gl = renderer.getContext?.();
    if (gl) {
      gl.clearColor(7 / 255, 11 / 255, 24 / 255, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  } catch {
    // ignore
  }
  const el = renderer.domElement;
  if (el) {
    el.style.backgroundColor = '#070b18';
    el.style.opacity = '0';
    el.style.visibility = 'hidden';
    el.style.display = 'none';
    el.remove();
  }
  window.setTimeout(() => {
    try {
      renderer.dispose();
    } catch {
      // ignore
    }
  }, 160);
}
