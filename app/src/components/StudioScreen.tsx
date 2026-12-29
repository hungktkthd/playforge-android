import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Code2,
  Eye,
  Globe,
  Loader2,
  Map,
  Redo2,
  Rocket,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { CustomGame, MapData, PlayerProfile } from '../types';
import { HTML5_TEMPLATES } from '../lib/api';

const MapGamePlayer = lazy(() =>
  import('../games/MapGamePlayer').then((m) => ({ default: m.MapGamePlayer }))
);
const CustomGameRunner = lazy(() =>
  import('../games/CustomGameRunner').then((m) => ({ default: m.CustomGameRunner }))
);

interface StudioScreenProps {
  profile: PlayerProfile;
  socket: Socket;
  editingGame: CustomGame | null;
  onClearEditing: () => void;
  onPublish: (payload: Partial<CustomGame>, editId?: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const COLS = 15;
const ROWS = 11;

const TILE_PALETTE = [
  { id: 0, label: 'Đường đi', color: '#0F172A', icon: '⬛' },
  { id: 1, label: 'Tường', color: '#38BDF8', icon: '🧱' },
  { id: 2, label: 'Xuất phát', color: '#00F0FF', icon: '🔵' },
  { id: 3, label: 'Cổng đích', color: '#A855F7', icon: '🟣' },
  { id: 4, label: 'Xu vàng', color: '#FACC15', icon: '🪙' },
  { id: 5, label: 'Dung nham', color: '#EF4444', icon: '🔥' },
  { id: 6, label: 'Robot', color: '#FB7185', icon: '🤖' },
];

const ICON_CHOICES = ['🎮', '🚀', '🌋', '⚡', '☄️', '💎', '👾', '🧱', '🏆', '🐉'];
const ACCENT_CHOICES = ['#00F0FF', '#A855F7', '#22C55E', '#F59E0B', '#F43F5E'];

function hasValidMapPath(grid: number[][]): boolean {
  let start: [number, number] | null = null;
  let exit: [number, number] | null = null;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (grid[r]?.[c] === 2) start = [r, c];
      if (grid[r]?.[c] === 3) exit = [r, c];
    }
  }
  if (!start || !exit) return false;
  const seen = new Set<string>([`${start[0]}:${start[1]}`]);
  const q: [number, number][] = [start];
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (q.length > 0) {
    const [r, c] = q.shift()!;
    if (r === exit[0] && c === exit[1]) return true;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      const k = `${nr}:${nc}`;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || seen.has(k)) continue;
      const v = grid[nr]?.[nc];
      if (v === 1 || v === 5) continue; // wall or lava blocks path
      seen.add(k);
      q.push([nr, nc]);
    }
  }
  return false;
}

function makeDefaultGrid(): number[][] {
  const g: number[][] = Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) =>
      r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1 ? 1 : 0
    )
  );
  g[1][1] = 2; // Spawn
  g[ROWS - 2][COLS - 2] = 3; // Exit
  g[1][7] = 4;
  g[5][4] = 4;
  g[5][10] = 4;
  g[8][7] = 4;
  g[3][3] = 1;
  g[3][4] = 1;
  g[3][5] = 1;
  g[7][9] = 1;
  g[7][10] = 1;
  g[7][11] = 1;
  g[5][7] = 5;
  g[5][8] = 5;
  g[3][9] = 6;
  return g;
}

export const StudioScreen: React.FC<StudioScreenProps> = ({
  profile,
  socket,
  editingGame,
  onClearEditing,
  onPublish,
  onNotify,
}) => {
  const [mode, setMode] = useState<'map' | 'code' | 'url'>('map');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('🎮');
  const [accent, setAccent] = useState('#00F0FF');

  // Map editor state
  const [grid, setGrid] = useState<number[][]>(makeDefaultGrid);
  const [history, setHistory] = useState<number[][][]>([]);
  const [redoStack, setRedoStack] = useState<number[][][]>([]);
  const [brush, setBrush] = useState<number>(1);
  const [mapTheme, setMapTheme] = useState<'cyber' | 'lava' | 'forest'>('cyber');
  const [painting, setPainting] = useState(false);

  const pushHistorySnapshot = (currentGrid: number[][]) => {
    const snap = currentGrid.map((row) => [...row]);
    setHistory((prev) => [...prev.slice(-24), snap]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prevSnap = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [...r.slice(-24), grid.map((row) => [...row])]);
    setGrid(prevSnap.map((row) => [...row]));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h.slice(-24), grid.map((row) => [...row])]);
    setGrid(nextSnap.map((row) => [...row]));
  };

  // Code editor state
  const [code, setCode] = useState(HTML5_TEMPLATES[0].code);

  // URL embed state
  const [url, setUrl] = useState('');

  // Test Play overlay
  const [showPreview, setShowPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!editingGame) return;
    setMode(editingGame.type);
    setTitle(editingGame.title);
    setDescription(editingGame.description);
    setIcon(editingGame.icon || '🎮');
    setAccent(editingGame.accent || '#00F0FF');
    if (editingGame.type === 'map' && editingGame.mapData?.grid) {
      setGrid(editingGame.mapData.grid.map((row) => [...row]));
      setMapTheme(editingGame.mapData.theme || 'cyber');
    }
    if (editingGame.type === 'code' && editingGame.code) {
      setCode(editingGame.code);
    }
    if (editingGame.type === 'url' && editingGame.url) {
      setUrl(editingGame.url);
    }
  }, [editingGame]);

  const paintCell = (r: number, c: number) => {
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      // Ensure single spawn and single portal
      if (brush === 2 || brush === 3) {
        for (let rr = 0; rr < ROWS; rr++) {
          for (let cc = 0; cc < COLS; cc++) {
            if (next[rr][cc] === brush) next[rr][cc] = 0;
          }
        }
      }
      next[r][c] = brush;
      return next;
    });
  };

  const clearInterior = () => {
    pushHistorySnapshot(grid);
    const g: number[][] = Array.from({ length: ROWS }, (_, r) =>
      Array.from({ length: COLS }, (_, c) =>
        r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1 ? 1 : 0
      )
    );
    g[1][1] = 2;
    g[ROWS - 2][COLS - 2] = 3;
    g[5][7] = 4;
    setGrid(g);
  };

  const buildPreviewGame = (): CustomGame => ({
    id: editingGame?.id || 'preview-game',
    title: title.trim() || 'Bản chạy thử Studio',
    description: description.trim() || 'Game tự tạo trên PlayForge',
    category: mode === 'map' ? 'platformer' : 'arcade',
    type: mode,
    author: profile.name,
    authorId: profile.id,
    icon,
    accent,
    code: mode === 'code' ? code : undefined,
    url: mode === 'url' ? url.trim() : undefined,
    mapData:
      mode === 'map'
        ? { cols: COLS, rows: ROWS, theme: mapTheme, mode: 'topdown', grid }
        : undefined,
    plays: 0,
    likes: 0,
    createdAt: new Date().toISOString(),
  });

  const validateMap = (): boolean => {
    if (mode !== 'map') return true;
    let hasSpawn = false;
    let hasExit = false;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r]?.[c] === 2) hasSpawn = true;
        if (grid[r]?.[c] === 3) hasExit = true;
      }
    }
    if (!hasSpawn) {
      onNotify('Bản đồ cần có ít nhất 1 điểm Xuất phát 🔵!');
      return false;
    }
    if (!hasExit) {
      onNotify('Bản đồ cần có ít nhất 1 Cổng đích 🟣!');
      return false;
    }
    if (!hasValidMapPath(grid)) {
      onNotify('Bản đồ không có lối đi nối từ Xuất phát 🔵 đến Cổng đích 🟣!');
      return false;
    }
    return true;
  };

  const applyPreset = (preset: 'cyber' | 'lava' | 'forest') => {
    pushHistorySnapshot(grid);
    const g = makeDefaultGrid();
    if (preset === 'lava') {
      setMapTheme('lava');
      g[2][5] = 5; g[2][6] = 5; g[2][7] = 5;
      g[6][3] = 5; g[6][4] = 5; g[8][10] = 5;
      g[4][7] = 6; g[7][5] = 6;
      g[1][12] = 4; g[9][2] = 4; g[5][13] = 4;
      onNotify('Đã nạp mẫu: Đảo Dung Nham 3D');
    } else if (preset === 'forest') {
      setMapTheme('forest');
      g[2][3] = 1; g[2][4] = 1; g[2][8] = 1; g[2][9] = 1;
      g[4][2] = 1; g[4][6] = 1; g[4][10] = 1; g[4][11] = 1;
      g[6][4] = 1; g[6][8] = 1; g[8][3] = 1; g[8][4] = 1;
      g[5][7] = 0; g[5][8] = 0;
      g[3][9] = 6; g[7][5] = 6;
      g[1][12] = 4; g[3][2] = 4; g[6][12] = 4; g[8][2] = 4; g[9][9] = 4;
      onNotify('Đã nạp mẫu: Rừng Đêm 3D');
    } else {
      setMapTheme('cyber');
      onNotify('Đã nạp mẫu: Mê Cung Cyber 3D');
    }
    setGrid(g);
  };

  const generateRandomMaze = () => {
    pushHistorySnapshot(grid);
    const g: number[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
    const visited = new Set<string>();
    const dirs: [number, number][] = [
      [0, 2],
      [2, 0],
      [0, -2],
      [-2, 0],
    ];
    const carve = (r: number, c: number) => {
      visited.add(`${r},${c}`);
      g[r][c] = 0;
      const shuffled = [...dirs].sort(() => Math.random() - 0.5);
      for (const [dr, dc] of shuffled) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 1 && nr <= ROWS - 2 && nc >= 1 && nc <= COLS - 2 && !visited.has(`${nr},${nc}`)) {
          g[r + dr / 2][c + dc / 2] = 0;
          carve(nr, nc);
        }
      }
    };
    carve(1, 1);
    // Open a few extra shortcuts so gameplay flows briskly
    for (let i = 0; i < 8; i++) {
      const rr = 1 + Math.floor(Math.random() * (ROWS - 2));
      const cc = 1 + Math.floor(Math.random() * (COLS - 2));
      if (g[rr][cc] === 1) g[rr][cc] = 0;
    }
    g[1][1] = 2; // Spawn
    g[ROWS - 2][COLS - 2] = 3; // Exit

    const openCells: [number, number][] = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (g[r][c] === 0 && (r > 2 || c > 2)) openCells.push([r, c]);
      }
    }
    openCells.sort(() => Math.random() - 0.5);
    for (let i = 0; i < Math.min(5, openCells.length); i++) {
      const [cr, cc] = openCells[i];
      g[cr][cc] = 4; // Coin
    }
    for (let i = 5; i < Math.min(7, openCells.length); i++) {
      const [br, bc] = openCells[i];
      g[br][bc] = 6; // Patrol Bot
    }
    setGrid(g);
    onNotify('🎲 Đã tạo mê cung 3D ngẫu nhiên có lời giải!');
  };

  let coinCount = 0;
  let botCount = 0;
  let spawnOk = false;
  let exitOk = false;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = grid[r]?.[c];
      if (v === 2) spawnOk = true;
      else if (v === 3) exitOk = true;
      else if (v === 4) coinCount++;
      else if (v === 6) botCount++;
    }
  }
  const pathReachable = spawnOk && exitOk ? hasValidMapPath(grid) : false;

  const handlePublish = async () => {
    if (!title.trim()) {
      onNotify('Vui lòng nhập tên cho trò chơi của bạn!');
      return;
    }
    if (!validateMap()) return;
    if (mode === 'url' && !/^https?:\/\//i.test(url.trim())) {
      onNotify('URL game phải bắt đầu bằng http:// hoặc https://');
      return;
    }
    if (mode === 'code' && code.trim().length < 20) {
      onNotify('Mã HTML5 quá ngắn, hãy chọn mẫu hoặc viết thêm code!');
      return;
    }

    setPublishing(true);
    try {
      const mapData: MapData | undefined =
        mode === 'map'
          ? { cols: COLS, rows: ROWS, theme: mapTheme, mode: 'topdown', grid }
          : undefined;
      await onPublish(
        {
          title: title.trim(),
          description:
            description.trim() ||
            (mode === 'map'
              ? 'Màn chơi thiết kế trực tiếp bằng PlayForge Map Studio.'
              : mode === 'url'
              ? 'Trò chơi web nhúng vào PlayForge Hub.'
              : 'Mini-game HTML5 tự lập trình tích hợp PlayForge SDK.'),
          category: mode === 'map' ? 'platformer' : 'arcade',
          type: mode,
          author: profile.name,
          authorId: profile.id,
          icon,
          accent,
          code: mode === 'code' ? code : undefined,
          url: mode === 'url' ? url.trim() : undefined,
          mapData,
        },
        editingGame?.id
      );
      if (!editingGame) {
        setTitle('');
        setDescription('');
      } else {
        onClearEditing();
      }
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div
      className="px-4 pt-3 pb-32 max-w-4xl mx-auto space-y-4"
      onPointerUp={() => setPainting(false)}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-violet-400" />
            {editingGame ? 'Chỉnh Sửa Game' : 'PlayForge Game Studio'}
          </h1>
          <p className="text-xs text-slate-400">
            Tự tạo game bằng kéo-thả Map, viết HTML5/JS hoặc nhúng link & đăng Online
          </p>
        </div>
        {editingGame && (
          <button
            type="button"
            onClick={onClearEditing}
            className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
          >
            Hủy sửa
          </button>
        )}
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { key: 'map', label: 'Map Kéo-Thả', icon: Map },
          { key: 'code', label: 'Code HTML5 / 3D', icon: Code2 },
          { key: 'url', label: 'Nhúng Link', icon: Globe },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            disabled={Boolean(editingGame && editingGame.type !== key)}
            onClick={() => setMode(key as 'map' | 'code' | 'url')}
            className={`py-2.5 px-2 rounded-2xl border text-xs font-extrabold flex flex-col items-center gap-1 transition focus:outline-none ${
              mode === key
                ? 'bg-violet-500/20 border-violet-400 text-white shadow-[0_0_20px_rgba(124,58,237,0.2)]'
                : 'bg-slate-900/80 border-slate-800 text-slate-400 shadow-none disabled:opacity-40'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Basic Info Card */}
      <div className="glass-panel rounded-2xl p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="text-[11px] font-bold text-slate-400">Tên trò chơi *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Thoát Khỏi Mê Cung Neon"
              maxLength={60}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-white outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-400">Mô tả ngắn</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Giới thiệu luật chơi hoặc mục tiêu..."
              maxLength={180}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {ICON_CHOICES.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setIcon(ic)}
                className={`w-8 h-8 rounded-lg text-base flex items-center justify-center border ${
                  icon === ic ? 'bg-cyan-500/25 border-cyan-400' : 'bg-slate-950 border-slate-800'
                }`}
              >
                {ic}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {ACCENT_CHOICES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAccent(c)}
                className={`w-6 h-6 rounded-full border-2 ${
                  accent === c ? 'border-white scale-110' : 'border-transparent opacity-70'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* MODE 1: VISUAL MAP BUILDER */}
      {mode === 'map' && (
        <div className="glass-panel rounded-2xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(['cyber', 'lava', 'forest'] as const).map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => setMapTheme(th)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    mapTheme === th
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {th === 'cyber' ? '🌌 Neon' : th === 'lava' ? '🌋 Dung nham' : '🌲 Rừng đêm'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={history.length === 0}
                onClick={handleUndo}
                className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 disabled:opacity-35 text-[11px] font-bold text-cyan-200 flex items-center gap-1"
              >
                <Undo2 className="w-3 h-3" /> Hoàn tác
              </button>
              <button
                type="button"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 disabled:opacity-35 text-[11px] font-bold text-violet-200 flex items-center gap-1"
              >
                <Redo2 className="w-3 h-3" /> Làm lại
              </button>
              <button
                type="button"
                onClick={clearInterior}
                className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-bold text-slate-300 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Xóa trống
              </button>
            </div>
          </div>

          {/* Tile Brush Palette */}
          <div className="flex flex-wrap gap-1.5">
            {TILE_PALETTE.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBrush(t.id)}
                className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition ${
                  brush === t.id
                    ? 'bg-violet-500/25 border-violet-400 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <span>{t.icon}</span> {t.label}
              </button>
            ))}
          </div>

          {/* Quick Map Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-400">Mẫu nhanh:</span>
            <button
              type="button"
              onClick={() => applyPreset('cyber')}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-cyan-500/30 text-[10px] font-bold text-cyan-200"
            >
              🌌 Mê cung Cyber
            </button>
            <button
              type="button"
              onClick={() => applyPreset('lava')}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-amber-500/30 text-[10px] font-bold text-amber-200"
            >
              🌋 Đảo Dung Nham
            </button>
            <button
              type="button"
              onClick={() => applyPreset('forest')}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-emerald-500/30 text-[10px] font-bold text-emerald-200"
            >
              🌲 Rừng Đêm 3D
            </button>
            <button
              type="button"
              onClick={generateRandomMaze}
              className="px-2.5 py-1 rounded-lg bg-violet-500/20 border border-violet-400/45 text-[10px] font-black text-violet-200"
            >
              🎲 Mê cung ngẫu nhiên
            </button>
          </div>

          {/* Interactive 15x11 Grid (supports Android finger drag-painting via elementFromPoint) */}
          <div
            className="w-full aspect-[15/11] bg-slate-950 rounded-xl p-1 border border-slate-800 select-none touch-none"
            onPointerLeave={() => setPainting(false)}
            onPointerMove={(e) => {
              if (!painting) return;
              const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
              const coord = target?.getAttribute?.('data-map-cell');
              if (coord) {
                const [rr, cc] = coord.split(',').map(Number);
                if (!Number.isNaN(rr) && !Number.isNaN(cc)) paintCell(rr, cc);
              }
            }}
          >
            <div
              className="grid w-full h-full gap-[1px] bg-slate-800/70"
              style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
            >
              {grid.map((row, r) =>
                row.map((val, c) => {
                  const tileInfo = TILE_PALETTE.find((t) => t.id === val);
                  return (
                    <div
                      key={`${r}-${c}`}
                      data-map-cell={`${r},${c}`}
                      onPointerDown={() => {
                        pushHistorySnapshot(grid);
                        setPainting(true);
                        paintCell(r, c);
                      }}
                      className="flex items-center justify-center text-[10px] sm:text-xs cursor-crosshair"
                      style={{
                        backgroundColor:
                          val === 0
                            ? '#0D1323'
                            : val === 1
                            ? '#1E3A5F'
                            : val === 5
                            ? '#7F1D1D'
                            : '#111827',
                      }}
                    >
                      {val !== 0 ? tileInfo?.icon : ''}
                    </div>
                  );
                })
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
            <span className="text-slate-300">
              🪙 {coinCount} xu • 🤖 {botCount} robot
            </span>
            <span
              className={
                !spawnOk || !exitOk
                  ? 'text-rose-400'
                  : pathReachable
                  ? 'text-emerald-300'
                  : 'text-amber-300'
              }
            >
              {!spawnOk || !exitOk
                ? '⚠️ Thiếu điểm Xuất phát / Đích'
                : pathReachable
                ? '✅ Map hợp lệ & có lối đi'
                : '⚠️ Bị chặn lối đi từ 🔵 đến 🟣'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Chạm hoặc giữ-kéo trên lưới để vẽ tường, đặt xu vàng 🪙, robot tuần tra 🤖, điểm xuất phát 🔵 và cổng đích 🟣.
          </p>
        </div>
      )}

      {/* MODE 2: HTML5 CODE STUDIO */}
      {mode === 'code' && (
        <div className="glass-panel rounded-2xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-cyan-300">Mẫu khởi tạo nhanh:</span>
            <div className="flex flex-wrap gap-1.5">
              {HTML5_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setCode(tpl.code);
                    if (!title.trim()) setTitle(tpl.name);
                    if (!description.trim()) setDescription(tpl.description);
                    setIcon(tpl.icon);
                    setAccent(tpl.accent);
                    onNotify(`Đã nạp mẫu: ${tpl.name}`);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-cyan-500/30 text-[11px] font-bold text-cyan-200 hover:bg-slate-800"
                >
                  {tpl.icon} {tpl.name}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            rows={13}
            className="w-full p-3 rounded-xl bg-[#070B14] border border-slate-800 text-[11px] font-mono text-emerald-300 leading-relaxed outline-none focus:border-cyan-500"
          />

          <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-2.5 text-[11px] text-slate-300 space-y-1">
            <div className="font-bold text-cyan-300">PlayForge Online & Cloud Save SDK tự động nhúng sẵn:</div>
            <div className="font-mono text-[10px] text-slate-400">
              • <code>window.PlayForge.saveProgress(data, label)</code> / <code>loadProgress()</code> — Lưu & tải quá trình chơi theo tài khoản Google
              <br />• <code>window.PlayForge.submitScore(score)</code> — Lưu lên Bảng Xếp Hạng Online
              <br />• <code>window.PlayForge.reportLiveScore(score)</code> — Đồng bộ điểm Đua Phòng trực tiếp
              <br />• <code>window.PlayForge.sendEvent(data)</code> / <code>onEvent(cb)</code> — Gửi nhận dữ liệu Realtime trong phòng
              <br />• <code>window.PlayForge.getGameInfo()</code> — Lấy thông tin game & hồ sơ người chơi
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: EXTERNAL URL EMBED */}
      {mode === 'url' && (
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <label className="text-xs font-bold text-slate-300">
            Đường dẫn Web Game HTML5 tự làm (Vercel, GitHub Pages, itch.io, Glitch...)
          </label>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://my-game.vercel.app"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-cyan-300 outline-none focus:border-cyan-500"
          />
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Bất kỳ game web HTML5 nào bạn đã tự build và host đều có thể gom vào 1 app Android PlayForge duy nhất, kèm hệ thống phòng chơi & yêu thích!
          </p>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (!validateMap()) return;
            setShowPreview(true);
          }}
          className="touch-btn flex-1 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
        >
          <Eye className="w-4 h-4 text-cyan-400" /> Chơi thử ngay
        </button>
        <button
          type="button"
          disabled={publishing}
          onClick={handlePublish}
          className="touch-btn flex-1 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-500/25 disabled:opacity-60"
        >
          <Rocket className="w-4 h-4" />
          {publishing ? 'Đang đăng...' : editingGame ? 'Cập nhật Game' : 'Đăng lên Kho Online'}
        </button>
      </div>

      {/* Live Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 bg-[#090B14] flex flex-col">
          <div className="safe-top px-3 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <span className="text-sm font-black text-cyan-300 flex items-center gap-2">
              <Eye className="w-4 h-4" /> Chạy thử Studio: {title || 'Game mới'}
            </span>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-white flex items-center gap-1"
            >
              <X className="w-4 h-4" /> Đóng
            </button>
          </div>
          <div className="flex-1 overflow-hidden">
            <Suspense
              fallback={
                <div className="flex flex-col items-center justify-center h-64 gap-3 text-cyan-300">
                  <Loader2 className="w-7 h-7 animate-spin" />
                  <span className="text-xs font-bold">Đang tải trình chạy thử 3D...</span>
                </div>
              }
            >
              {mode === 'map' ? (
                <MapGamePlayer
                  title={title || 'Bản chạy thử'}
                  mapData={{ cols: COLS, rows: ROWS, theme: mapTheme, mode: 'topdown', grid }}
                />
              ) : (
                <CustomGameRunner
                  game={buildPreviewGame()}
                  profile={profile}
                  socket={socket}
                  onSubmitScore={(sc) => onNotify(`Chạy thử thành công! SDK nhận được điểm: ${sc}`)}
                />
              )}
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );
};
