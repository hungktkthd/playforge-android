import React, { useMemo, useState } from 'react';
import { RotateCcw, Trophy, Bot, Users } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { PlayerProfile, RoomFull } from '../types';
import { triggerHaptic } from '../lib/config';

interface CaroGameProps {
  profile: PlayerProfile;
  socket: Socket;
  room?: RoomFull | null;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { won?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onRematch?: () => void;
}

const SIZE = 15;

function createEmptyBoard(): (string | null)[][] {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

function checkWin(board: (string | null)[][], r: number, c: number, sym: string): [number, number][] | null {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (const [dr, dc] of dirs) {
    const line: [number, number][] = [[r, c]];
    for (let s = 1; s < 5; s++) {
      const nr = r + dr * s;
      const nc = c + dc * s;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === sym) line.push([nr, nc]);
      else break;
    }
    for (let s = 1; s < 5; s++) {
      const nr = r - dr * s;
      const nc = c - dc * s;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === sym) line.push([nr, nc]);
      else break;
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function evaluateCell(board: (string | null)[][], r: number, c: number, sym: string): number {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  let total = 0;
  for (const [dr, dc] of dirs) {
    let count = 1;
    let openEnds = 0;
    for (let s = 1; s <= 4; s++) {
      const nr = r + dr * s;
      const nc = c + dc * s;
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) break;
      if (board[nr][nc] === sym) count++;
      else {
        if (board[nr][nc] === null) openEnds++;
        break;
      }
    }
    for (let s = 1; s <= 4; s++) {
      const nr = r - dr * s;
      const nc = c - dc * s;
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) break;
      if (board[nr][nc] === sym) count++;
      else {
        if (board[nr][nc] === null) openEnds++;
        break;
      }
    }
    if (count >= 5) total += 100000;
    else if (count === 4) total += openEnds === 2 ? 15000 : openEnds === 1 ? 3000 : 0;
    else if (count === 3) total += openEnds === 2 ? 1800 : openEnds === 1 ? 260 : 0;
    else if (count === 2) total += openEnds === 2 ? 180 : openEnds === 1 ? 35 : 0;
  }
  return total;
}

function pickAiMove(board: (string | null)[][]): [number, number] | null {
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== null) continue;
      // Only consider near existing pieces for fast smart moves
      let hasNeighbor = false;
      for (let dr = -2; dr <= 2 && !hasNeighbor; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] !== null) {
            hasNeighbor = true;
            break;
          }
        }
      }
      if (!hasNeighbor) continue;
      const atk = evaluateCell(board, r, c, 'O');
      const def = evaluateCell(board, r, c, 'X');
      const centerBonus = 14 - (Math.abs(r - 7) + Math.abs(c - 7));
      const score = atk * 1.12 + def + centerBonus;
      if (score > bestScore) {
        bestScore = score;
        best = [r, c];
      }
    }
  }
  return best || [7, 7];
}

export const CaroGame: React.FC<CaroGameProps> = ({
  profile,
  socket,
  room,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onRematch,
}) => {
  const isOnline = Boolean(room && room.gameState?.type === 'caro');

  // Solo AI state (auto-restored from cloud/local checkpoint if present!)
  const hasValidCheckpoint = Boolean(
    !isOnline &&
      savedCheckpoint &&
      Array.isArray(savedCheckpoint.board) &&
      savedCheckpoint.board.length === SIZE
  );
  const [localBoard, setLocalBoard] = useState<(string | null)[][]>(() =>
    hasValidCheckpoint
      ? savedCheckpoint.board.map((row: (string | null)[]) => [...row])
      : createEmptyBoard()
  );
  const [localTurn, setLocalTurn] = useState<'X' | 'O'>('X');
  const [localLastMove, setLocalLastMove] = useState<[number, number] | null>(() =>
    hasValidCheckpoint ? savedCheckpoint.lastMove || null : null
  );
  const [localWinner, setLocalWinner] = useState<'X' | 'O' | 'DRAW' | null>(null);
  const [localWinCells, setLocalWinCells] = useState<[number, number][]>([]);
  const [localMoves, setLocalMoves] = useState<number>(() =>
    hasValidCheckpoint ? Number(savedCheckpoint.moves || 0) : 0
  );
  const [restoredNotice, setRestoredNotice] = useState(hasValidCheckpoint);

  const onlineState = isOnline ? room!.gameState : null;
  const board: (string | null)[][] = isOnline ? onlineState.board : localBoard;
  const lastMove: [number, number] | null = isOnline ? onlineState.lastMove : localLastMove;
  const winCells: [number, number][] = isOnline ? onlineState.winCells || [] : localWinCells;

  const winSet = useMemo(() => {
    const s = new Set<string>();
    for (const [r, c] of winCells) s.add(`${r},${c}`);
    return s;
  }, [winCells]);

  const mySymbol = isOnline ? onlineState.symbols?.[socket.id || ''] : 'X';
  const isMyTurn = isOnline
    ? onlineState.turn === socket.id && !onlineState.winnerId && !onlineState.isDraw
    : localTurn === 'X' && !localWinner;

  const resetSolo = () => {
    setLocalBoard(createEmptyBoard());
    setLocalTurn('X');
    setLocalLastMove(null);
    setLocalWinner(null);
    setLocalWinCells([]);
    setLocalMoves(0);
    setRestoredNotice(false);
    onSaveCheckpoint?.(null, '');
  };

  const handleCellTap = (r: number, c: number) => {
    if (board[r][c] !== null || !isMyTurn) return;
    triggerHaptic('light');
    setRestoredNotice(false);

    if (isOnline) {
      socket.emit('caro:move', { r, c });
      return;
    }

    const next = localBoard.map((row) => [...row]);
    next[r][c] = 'X';
    const movesNow = localMoves + 1;
    setLocalBoard(next);
    setLocalLastMove([r, c]);
    setLocalMoves(movesNow);

    const win = checkWin(next, r, c, 'X');
    if (win) {
      setLocalWinner('X');
      setLocalWinCells(win);
      triggerHaptic('medium');
      const finalScore = Math.max(300, 1200 - movesNow * 15);
      onSaveCheckpoint?.(null, '', { won: true, score: finalScore });
      onSubmitScore?.(finalScore);
      return;
    }

    setLocalTurn('O');
    setTimeout(() => {
      const aiMove = pickAiMove(next);
      if (!aiMove) {
        setLocalWinner('DRAW');
        onSaveCheckpoint?.(null, '');
        return;
      }
      const [ar, ac] = aiMove;
      const afterAi = next.map((row) => [...row]);
      afterAi[ar][ac] = 'O';
      const totalMoves = movesNow + 1;
      setLocalBoard(afterAi);
      setLocalLastMove([ar, ac]);
      setLocalMoves(totalMoves);
      const aiWin = checkWin(afterAi, ar, ac, 'O');
      if (aiWin) {
        setLocalWinner('O');
        setLocalWinCells(aiWin);
        onSaveCheckpoint?.(null, '', { won: false, score: 0 });
      } else {
        setLocalTurn('X');
        onSaveCheckpoint?.(
          { board: afterAi, lastMove: [ar, ac], moves: totalMoves },
          `Đang đánh ${totalMoves} nước (vs AI)`
        );
      }
    }, 280);
  };

  const onlineWinnerPlayer = isOnline && onlineState.winnerId
    ? room!.players.find((p) => p.id === onlineState.winnerId)
    : null;
  const onlineTurnPlayer = isOnline && onlineState.turn
    ? room!.players.find((p) => p.id === onlineState.turn)
    : null;

  return (
    <div className="flex flex-col h-full w-full items-center justify-between gap-3 px-2 py-2">
      {/* Players Status Bar */}
      <div className="w-full max-w-[460px] glass-panel rounded-2xl p-3 flex items-center justify-between gap-2">
        {isOnline ? (
          <>
            {room!.players.slice(0, 2).map((p) => {
              const sym = onlineState.symbols?.[p.id] || '?';
              const active = onlineState.turn === p.id && !onlineState.winnerId;
              return (
                <div
                  key={p.id}
                  className={`flex-1 flex items-center gap-2 rounded-xl px-2.5 py-2 border transition ${
                    active
                      ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_16px_rgba(0,240,255,0.2)]'
                      : 'bg-slate-900/50 border-slate-800'
                  }`}
                >
                  <span className="text-xl">{p.avatar}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate text-slate-100">{p.name}</div>
                    <div className="text-[11px] font-semibold text-slate-400">
                      Quân{' '}
                      <span className={sym === 'X' ? 'text-cyan-400' : 'text-fuchsia-400'}>{sym}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        ) : (
          <>
            <div
              className={`flex-1 flex items-center gap-2 rounded-xl px-3 py-2 border ${
                localTurn === 'X' && !localWinner
                  ? 'bg-cyan-500/15 border-cyan-400/60'
                  : 'bg-slate-900/50 border-slate-800'
              }`}
            >
              <span className="text-xl">{profile.avatar}</span>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{profile.name}</div>
                <div className="text-[11px] text-cyan-400 font-bold">Quân X (Bạn)</div>
              </div>
            </div>
            <div
              className={`flex-1 flex items-center gap-2 rounded-xl px-3 py-2 border ${
                localTurn === 'O' && !localWinner
                  ? 'bg-fuchsia-500/15 border-fuchsia-400/60'
                  : 'bg-slate-900/50 border-slate-800'
              }`}
            >
              <Bot className="w-5 h-5 text-fuchsia-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">AI Caro Pro</div>
                <div className="text-[11px] text-fuchsia-400 font-bold">Quân O (Bot)</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Turn / Result Banner */}
      <div className="text-center text-xs font-bold">
        {isOnline ? (
          onlineWinnerPlayer ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40">
              <Trophy className="w-3.5 h-3.5" /> {onlineWinnerPlayer.avatar} {onlineWinnerPlayer.name} chiến thắng!
            </span>
          ) : onlineState.isDraw ? (
            <span className="px-3 py-1 rounded-full bg-slate-700 text-slate-200">Hòa cờ!</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/90 text-cyan-300 border border-cyan-500/30">
              <Users className="w-3.5 h-3.5" />
              {isMyTurn ? `Đến lượt của bạn (${mySymbol})` : `Đang chờ ${onlineTurnPlayer?.name || 'đối thủ'}...`}
            </span>
          )
        ) : localWinner ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40">
            <Trophy className="w-3.5 h-3.5" />
            {localWinner === 'X' ? 'Tuyệt vời! Bạn đã đánh bại AI!' : localWinner === 'O' ? 'Bot AI đã thắng ván này!' : 'Hòa cờ!'}
          </span>
        ) : (
          <span className="text-slate-400">
            {restoredNotice
              ? `☁️ Đã khôi phục ván đang đánh (${localMoves} nước) — Tiếp tục lượt của bạn!`
              : localTurn === 'X'
              ? 'Chạm ô trống để đánh quân X (tự động lưu từng nước đi)'
              : 'Bot AI đang suy nghĩ...'}
          </span>
        )}
      </div>

      {/* 15x15 Board */}
      <div className="w-full max-w-[460px] aspect-square bg-[#0D1326] border border-cyan-500/30 rounded-2xl p-1.5 shadow-[0_0_32px_rgba(0,240,255,0.08)]">
        <div
          className="grid w-full h-full gap-[1px] bg-slate-800/80 rounded-xl overflow-hidden"
          style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }}
        >
          {board.map((row, r) =>
            row.map((cell, c) => {
              const isLast = lastMove && lastMove[0] === r && lastMove[1] === c;
              const isWin = winSet.has(`${r},${c}`);
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleCellTap(r, c)}
                  className={`touch-btn relative flex items-center justify-center text-[11px] sm:text-sm font-black transition-colors ${
                    isWin
                      ? 'bg-amber-500/35'
                      : isLast
                      ? 'bg-cyan-500/20'
                      : 'bg-[#0F162C] active:bg-slate-800'
                  }`}
                >
                  {cell === 'X' && (
                    <span className="text-cyan-400 drop-shadow-[0_0_6px_rgba(0,240,255,0.8)] leading-none">
                      ✕
                    </span>
                  )}
                  {cell === 'O' && (
                    <span className="text-fuchsia-400 drop-shadow-[0_0_6px_rgba(232,121,249,0.8)] leading-none">
                      ◯
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="w-full max-w-[460px] flex justify-center">
        {!isOnline ? (
          <button
            type="button"
            onClick={resetSolo}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold text-slate-100 border border-slate-700"
          >
            <RotateCcw className="w-4 h-4" /> Ván mới với Bot AI
          </button>
        ) : (
          (onlineWinnerPlayer || onlineState.isDraw) && room!.hostId === socket.id && (
            <button
              type="button"
              onClick={onRematch}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-sm font-extrabold text-white shadow-lg"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại ván mới
            </button>
          )
        )}
      </div>
    </div>
  );
};
