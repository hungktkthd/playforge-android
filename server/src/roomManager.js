import { pickRandomQuestions } from './quizBank.js';
import { submitScore } from './store.js';

const SNAKE_GRID = 20;
const SNAKE_COLORS = ['#00F0FF', '#A855F7', '#22C55E', '#F59E0B'];

function generateCode(existing) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (existing.has(code));
  return code;
}

function checkCaroWin(board, r, c, symbol) {
  const size = board.length;
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];
  for (const [dr, dc] of dirs) {
    const cells = [[r, c]];
    for (let step = 1; step < 5; step++) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === symbol) {
        cells.push([nr, nc]);
      } else break;
    }
    for (let step = 1; step < 5; step++) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === symbol) {
        cells.push([nr, nc]);
      } else break;
    }
    if (cells.length >= 5) return cells;
  }
  return null;
}

export function attachRoomManager(io) {
  const rooms = new Map();
  const socketToRoom = new Map();
  let onlineUsers = 0;
  let lobbyMessages = [
    {
      id: 'lobby-welcome',
      system: true,
      text: '🌐 Chào mừng đến Sảnh Online PlayForge 3D! Nhắn tin rủ bạn bè hoặc bấm Ghép trận nhanh.',
      time: Date.now()
    }
  ];

  // Periodic cleanup for abandoned idle rooms (> 2 hours)
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    let removed = false;
    for (const [code, room] of rooms.entries()) {
      if ((room.lastActivityAt || 0) < cutoff) {
        clearRoomTimers(room);
        for (const p of room.players) {
          socketToRoom.delete(p.id);
        }
        rooms.delete(code);
        removed = true;
      }
    }
    if (removed) broadcastLobby();
  }, 10 * 60 * 1000);
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

  function serializeRoomSummary(room) {
    return {
      code: room.code,
      name: room.name,
      gameId: room.gameId,
      gameTitle: room.gameTitle,
      gameIcon: room.gameIcon,
      isPublic: room.isPublic,
      status: room.status,
      maxPlayers: room.maxPlayers,
      playerCount: room.players.length,
      hostName: room.players.find((p) => p.id === room.hostId)?.name || 'Host'
    };
  }

  function serializeRoomFull(room) {
    return {
      code: room.code,
      name: room.name,
      gameId: room.gameId,
      gameTitle: room.gameTitle,
      gameIcon: room.gameIcon,
      isPublic: room.isPublic,
      status: room.status,
      maxPlayers: room.maxPlayers,
      hostId: room.hostId,
      players: room.players,
      messages: room.messages.slice(-40),
      gameState: sanitizeGameState(room)
    };
  }

  function sanitizeGameState(room) {
    if (!room.gameState) return null;
    if (room.gameId === 'quiz') {
      const q = room.gameState.questions[room.gameState.currentIndex];
      return {
        phase: room.gameState.phase,
        currentIndex: room.gameState.currentIndex,
        totalQuestions: room.gameState.questions.length,
        question: q
          ? {
              id: q.id,
              question: q.question,
              options: q.options,
              category: q.category,
              correctAnswer: room.gameState.phase === 'reveal' ? q.answer : undefined
            }
          : null,
        endsAt: room.gameState.endsAt,
        answeredIds: Object.keys(room.gameState.answers || {}),
        scores: room.gameState.scores,
        winner: room.gameState.winner || null
      };
    }
    return room.gameState;
  }

  function broadcastLobby() {
    const publicRooms = [...rooms.values()]
      .filter((r) => r.isPublic)
      .map(serializeRoomSummary);
    io.emit('lobby:update', {
      onlineUsers,
      rooms: publicRooms
    });
  }

  function emitRoom(room) {
    io.to(room.code).emit('room:update', serializeRoomFull(room));
  }

  function clearRoomTimers(room) {
    if (room._interval) {
      clearInterval(room._interval);
      room._interval = null;
    }
    if (room._timeout) {
      clearTimeout(room._timeout);
      room._timeout = null;
    }
  }

  function startCaro(room) {
    const size = 15;
    const board = Array.from({ length: size }, () => Array(size).fill(null));
    const p1 = room.players[0];
    const p2 = room.players[1] || null;
    room.status = 'playing';
    room.gameState = {
      type: 'caro',
      size,
      board,
      symbols: {
        ...(p1 ? { [p1.id]: 'X' } : {}),
        ...(p2 ? { [p2.id]: 'O' } : {})
      },
      turn: p1?.id || null,
      lastMove: null,
      winnerId: null,
      winCells: [],
      isDraw: false,
      movesCount: 0
    };
    emitRoom(room);
  }

  function startQuiz(room) {
    const questions = pickRandomQuestions(6);
    const scores = {};
    for (const p of room.players) scores[p.id] = 0;

    room.status = 'playing';
    room.gameState = {
      type: 'quiz',
      phase: 'question',
      questions,
      currentIndex: 0,
      answers: {},
      scores,
      endsAt: Date.now() + 14000,
      winner: null
    };
    emitRoom(room);
    scheduleQuizQuestionTimeout(room);
  }

  function scheduleQuizQuestionTimeout(room) {
    clearRoomTimers(room);
    room._timeout = setTimeout(() => {
      revealQuizAnswer(room);
    }, 14000);
  }

  function revealQuizAnswer(room) {
    if (!room.gameState || room.gameState.type !== 'quiz' || room.gameState.phase !== 'question') return;
    clearRoomTimers(room);
    const gs = room.gameState;
    gs.phase = 'reveal';
    gs.endsAt = Date.now() + 3500;
    emitRoom(room);

    room._timeout = setTimeout(() => {
      if (!rooms.has(room.code) || room.status !== 'playing') return;
      if (gs.currentIndex + 1 >= gs.questions.length) {
        gs.phase = 'finished';
        const ranked = room.players
          .map((p) => ({ ...p, score: gs.scores[p.id] || 0 }))
          .sort((a, b) => b.score - a.score);
        gs.winner = ranked[0] || null;
        room.status = 'finished';
        if (gs.winner && gs.winner.score > 0) {
          submitScore({
            gameId: 'quiz',
            gameName: 'Đố Vui Tốc Độ',
            playerName: gs.winner.name,
            avatar: gs.winner.avatar,
            score: gs.winner.score
          });
        }
        emitRoom(room);
        broadcastLobby();
      } else {
        gs.currentIndex += 1;
        gs.phase = 'question';
        gs.answers = {};
        gs.endsAt = Date.now() + 14000;
        emitRoom(room);
        scheduleQuizQuestionTimeout(room);
      }
    }, 3500);
  }

  function spawnSnakeFood(snakes) {
    const occupied = new Set();
    for (const s of Object.values(snakes)) {
      for (const seg of s.body) occupied.add(`${seg.x},${seg.y}`);
    }
    for (let attempt = 0; attempt < 60; attempt++) {
      const x = Math.floor(Math.random() * SNAKE_GRID);
      const y = Math.floor(Math.random() * SNAKE_GRID);
      if (!occupied.has(`${x},${y}`)) {
        return { x, y, value: Math.random() < 0.2 ? 30 : 10, golden: Math.random() < 0.2 };
      }
    }
    return { x: 10, y: 10, value: 10, golden: false };
  }

  function startSnakeArena(room) {
    clearRoomTimers(room);
    const spawns = [
      { x: 3, y: 3, dir: 'R' },
      { x: 16, y: 16, dir: 'L' },
      { x: 16, y: 3, dir: 'D' },
      { x: 3, y: 16, dir: 'U' }
    ];
    const snakes = {};
    room.players.slice(0, 4).forEach((p, idx) => {
      const sp = spawns[idx];
      const dx = sp.dir === 'R' ? -1 : sp.dir === 'L' ? 1 : 0;
      const dy = sp.dir === 'D' ? -1 : sp.dir === 'U' ? 1 : 0;
      snakes[p.id] = {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: SNAKE_COLORS[idx % SNAKE_COLORS.length],
        dir: sp.dir,
        nextDir: sp.dir,
        alive: true,
        score: 0,
        body: [
          { x: sp.x, y: sp.y },
          { x: sp.x + dx, y: sp.y + dy },
          { x: sp.x + dx * 2, y: sp.y + dy * 2 }
        ]
      };
    });

    const foods = [spawnSnakeFood(snakes), spawnSnakeFood(snakes), spawnSnakeFood(snakes)];
    room.status = 'playing';
    room.gameState = {
      type: 'snake',
      grid: SNAKE_GRID,
      snakes,
      foods,
      timeLeft: 60,
      winner: null
    };
    emitRoom(room);

    let tickCount = 0;
    room._interval = setInterval(() => {
      if (!rooms.has(room.code) || room.status !== 'playing') {
        clearRoomTimers(room);
        return;
      }
      const gs = room.gameState;
      tickCount++;
      if (tickCount % 6 === 0) {
        gs.timeLeft = Math.max(0, gs.timeLeft - 1);
      }

      const activeSnakes = Object.values(gs.snakes).filter((s) => s.alive);
      for (const s of activeSnakes) {
        s.dir = s.nextDir;
        const head = s.body[0];
        let nx = head.x + (s.dir === 'R' ? 1 : s.dir === 'L' ? -1 : 0);
        let ny = head.y + (s.dir === 'D' ? 1 : s.dir === 'U' ? -1 : 0);
        // Wrap walls smoothly for fun arena play
        if (nx < 0) nx = SNAKE_GRID - 1;
        if (nx >= SNAKE_GRID) nx = 0;
        if (ny < 0) ny = SNAKE_GRID - 1;
        if (ny >= SNAKE_GRID) ny = 0;

        const newHead = { x: nx, y: ny };
        const foodIdx = gs.foods.findIndex((f) => f.x === nx && f.y === ny);
        s.body.unshift(newHead);
        if (foodIdx !== -1) {
          s.score += gs.foods[foodIdx].value;
          gs.foods.splice(foodIdx, 1);
          gs.foods.push(spawnSnakeFood(gs.snakes));
        } else {
          s.body.pop();
        }
      }

      // Collision detection
      for (const s of activeSnakes) {
        const head = s.body[0];
        for (const other of Object.values(gs.snakes)) {
          if (!other.alive) continue;
          const startIdx = other.id === s.id ? 1 : 0;
          for (let i = startIdx; i < other.body.length; i++) {
            if (other.body[i].x === head.x && other.body[i].y === head.y) {
              s.alive = false;
              if (other.id !== s.id) other.score += 50;
              break;
            }
          }
          if (!s.alive) break;
        }
      }

      const aliveCount = Object.values(gs.snakes).filter((s) => s.alive).length;
      const totalPlayers = Object.keys(gs.snakes).length;
      const shouldEnd = gs.timeLeft <= 0 || (totalPlayers > 1 ? aliveCount <= 1 : aliveCount === 0);

      if (shouldEnd) {
        clearRoomTimers(room);
        const ranked = Object.values(gs.snakes).sort((a, b) => {
          if (a.alive !== b.alive) return a.alive ? -1 : 1;
          return b.score - a.score;
        });
        gs.winner = ranked[0] || null;
        room.status = 'finished';
        if (gs.winner && gs.winner.score > 0) {
          submitScore({
            gameId: 'snake',
            gameName: 'Đấu Trường Rắn Neon',
            playerName: gs.winner.name,
            avatar: gs.winner.avatar,
            score: gs.winner.score
          });
        }
        emitRoom(room);
        broadcastLobby();
      } else {
        io.to(room.code).emit('snake:tick', gs);
      }
    }, 165);
  }

  function startCustomRace(room) {
    clearRoomTimers(room);
    const scores = {};
    for (const p of room.players) scores[p.id] = 0;
    room.status = 'playing';
    room.gameState = {
      type: 'custom-race',
      gameId: room.gameId,
      scores,
      endsAt: Date.now() + 60000,
      winner: null
    };
    emitRoom(room);

    room._timeout = setTimeout(() => {
      if (!rooms.has(room.code) || room.status !== 'playing') return;
      const ranked = room.players
        .map((p) => ({ ...p, score: room.gameState.scores[p.id] || 0 }))
        .sort((a, b) => b.score - a.score);
      room.gameState.winner = ranked[0] || null;
      room.status = 'finished';
      if (room.gameState.winner && room.gameState.winner.score > 0) {
        submitScore({
          gameId: room.gameId,
          gameName: room.gameTitle,
          playerName: room.gameState.winner.name,
          avatar: room.gameState.winner.avatar,
          score: room.gameState.winner.score
        });
      }
      emitRoom(room);
      broadcastLobby();
    }, 60000);
  }

  function leaveCurrentRoom(socket) {
    const code = socketToRoom.get(socket.id);
    if (!code) return;
    socketToRoom.delete(socket.id);
    socket.leave(code);

    const room = rooms.get(code);
    if (!room) return;
    const leaving = room.players.find((p) => p.id === socket.id);
    room.players = room.players.filter((p) => p.id !== socket.id);

    if (room.players.length === 0) {
      clearRoomTimers(room);
      rooms.delete(code);
    } else {
      if (room.hostId === socket.id) {
        room.hostId = room.players[0].id;
      }
      if (leaving) {
        room.messages.push({
          id: Date.now().toString(36),
          system: true,
          text: `${leaving.name} đã rời phòng.`,
          time: Date.now()
        });
      }
      emitRoom(room);
    }
    broadcastLobby();
  }

  io.on('connection', (socket) => {
    onlineUsers++;
    socket.emit('lobby:chat_history', lobbyMessages.slice(-30));
    broadcastLobby();

    socket.on('lobby:get', () => {
      const publicRooms = [...rooms.values()]
        .filter((r) => r.isPublic)
        .map(serializeRoomSummary);
      socket.emit('lobby:update', { onlineUsers, rooms: publicRooms });
      socket.emit('lobby:chat_history', lobbyMessages.slice(-30));
    });

    socket.on('lobby:chat', (payload) => {
      const text = String(payload?.text || '').trim().slice(0, 160);
      if (!text) return;
      const msg = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        senderId: socket.id,
        senderName: String(payload?.senderName || 'Người chơi').trim().slice(0, 24) || 'Người chơi',
        avatar: String(payload?.avatar || '🎮').slice(0, 8),
        text,
        time: Date.now()
      };
      lobbyMessages.push(msg);
      if (lobbyMessages.length > 40) lobbyMessages = lobbyMessages.slice(-40);
      io.emit('lobby:chat_msg', msg);
    });

    socket.on('room:quick_match', (payload, cb) => {
      const gameId = String(payload?.gameId || 'caro');
      const gameTitle = String(payload?.gameTitle || 'Game Online').slice(0, 48);
      const gameIcon = String(payload?.gameIcon || '🎮').slice(0, 8);
      const playerName = String(payload?.playerName || 'Người chơi').slice(0, 24);
      const avatar = String(payload?.avatar || '⚡').slice(0, 8);

      const candidate = [...rooms.values()].find(
        (r) =>
          r.isPublic &&
          r.status === 'waiting' &&
          r.gameId === gameId &&
          r.players.length < r.maxPlayers &&
          !r.players.some((p) => p.id === socket.id)
      );

      if (candidate) {
        leaveCurrentRoom(socket);
        const player = { id: socket.id, name: playerName, avatar, ready: false };
        candidate.players.push(player);
        candidate.lastActivityAt = Date.now();
        candidate.messages.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
          system: true,
          text: `⚡ ${player.avatar} ${player.name} đã ghép trận nhanh vào phòng!`,
          time: Date.now()
        });
        socketToRoom.set(socket.id, candidate.code);
        socket.join(candidate.code);
        emitRoom(candidate);
        broadcastLobby();
        cb?.({ ok: true, matched: true, room: serializeRoomFull(candidate) });
        return;
      }

      leaveCurrentRoom(socket);
      const code = generateCode(rooms);
      const defaultMax = gameId === 'caro' ? 2 : gameId === 'snake' ? 4 : 8;
      const player = { id: socket.id, name: playerName, avatar, ready: true };
      const room = {
        code,
        name: `Phòng ${gameTitle}`.slice(0, 40),
        gameId,
        gameTitle,
        gameIcon,
        isPublic: true,
        maxPlayers: defaultMax,
        hostId: socket.id,
        status: 'waiting',
        players: [player],
        lastActivityAt: Date.now(),
        messages: [
          {
            id: Date.now().toString(36),
            system: true,
            text: `⚡ Phòng ghép nhanh ${code} đã mở! Đang chờ đối thủ hoặc bấm Bắt đầu ngay.`,
            time: Date.now()
          }
        ],
        gameState: null
      };
      rooms.set(code, room);
      socketToRoom.set(socket.id, code);
      socket.join(code);
      emitRoom(room);
      broadcastLobby();
      cb?.({ ok: true, matched: false, room: serializeRoomFull(room) });
    });

    socket.on('room:create', (payload, cb) => {
      leaveCurrentRoom(socket);
      const code = generateCode(rooms);
      const gameId = payload.gameId || 'caro';
      const defaultMax = gameId === 'caro' ? 2 : gameId === 'snake' ? 4 : 8;
      const player = {
        id: socket.id,
        name: String(payload.playerName || 'Người chơi').slice(0, 24),
        avatar: String(payload.avatar || '🎮'),
        ready: true
      };
      const room = {
        code,
        name: String(payload.roomName || `Phòng của ${player.name}`).slice(0, 40),
        gameId,
        gameTitle: String(payload.gameTitle || 'Game Online'),
        gameIcon: String(payload.gameIcon || '🎮'),
        isPublic: payload.isPublic !== false,
        maxPlayers: Math.min(8, Math.max(2, Number(payload.maxPlayers) || defaultMax)),
        hostId: socket.id,
        status: 'waiting',
        players: [player],
        lastActivityAt: Date.now(),
        messages: [
          {
            id: Date.now().toString(36),
            system: true,
            text: `Phòng ${code} đã được tạo! Chia sẻ mã phòng để rủ bạn bè vào chơi.`,
            time: Date.now()
          }
        ],
        gameState: null
      };
      rooms.set(code, room);
      socketToRoom.set(socket.id, code);
      socket.join(code);
      emitRoom(room);
      broadcastLobby();
      cb?.({ ok: true, room: serializeRoomFull(room) });
    });

    socket.on('room:join', (payload, cb) => {
      const code = String(payload.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        cb?.({ ok: false, error: 'Không tìm thấy phòng với mã này.' });
        return;
      }
      if (room.players.length >= room.maxPlayers) {
        cb?.({ ok: false, error: 'Phòng đã đầy người chơi.' });
        return;
      }
      if (room.status === 'playing' && room.gameId !== 'custom-race') {
        cb?.({ ok: false, error: 'Phòng đang trong trận, vui lòng đợi ván mới.' });
        return;
      }
      leaveCurrentRoom(socket);
      const player = {
        id: socket.id,
        name: String(payload.playerName || 'Người chơi').slice(0, 24),
        avatar: String(payload.avatar || '⚡'),
        ready: false
      };
      room.players.push(player);
      room.lastActivityAt = Date.now();
      room.messages.push({
        id: Date.now().toString(36),
        system: true,
        text: `${player.avatar} ${player.name} vừa tham gia phòng!`,
        time: Date.now()
      });
      socketToRoom.set(socket.id, code);
      socket.join(code);
      emitRoom(room);
      broadcastLobby();
      cb?.({ ok: true, room: serializeRoomFull(room) });
    });

    socket.on('room:leave', () => {
      leaveCurrentRoom(socket);
    });

    socket.on('room:ready', () => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room) return;
      const player = room.players.find((p) => p.id === socket.id);
      if (player) {
        player.ready = !player.ready;
        room.lastActivityAt = Date.now();
        emitRoom(room);
      }
    });

    socket.on('room:change_game', (payload, cb) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room) return cb?.({ ok: false, error: 'Không tìm thấy phòng.' });
      if (room.hostId !== socket.id) {
        return cb?.({ ok: false, error: 'Chỉ chủ phòng mới có thể đổi trò chơi.' });
      }
      if (room.status !== 'waiting') {
        return cb?.({ ok: false, error: 'Hãy về sảnh chờ trước khi đổi trò chơi.' });
      }
      const gameId = String(payload?.gameId || 'caro');
      const gameTitle = String(payload?.gameTitle || gameId).slice(0, 48);
      const gameIcon = String(payload?.gameIcon || '🎮').slice(0, 8);
      const defaultMax = gameId === 'caro' ? 2 : gameId === 'snake' ? 4 : 8;

      room.gameId = gameId;
      room.gameTitle = gameTitle;
      room.gameIcon = gameIcon;
      if (room.name.startsWith('Phòng ')) {
        room.name = `Phòng ${gameTitle}`.slice(0, 40);
      }
      room.maxPlayers = Math.max(room.players.length, defaultMax);
      room.lastActivityAt = Date.now();
      room.messages.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
        system: true,
        text: `🎮 Chủ phòng đã đổi trò chơi sang ${gameIcon} ${gameTitle}`,
        time: Date.now()
      });
      if (room.messages.length > 60) room.messages = room.messages.slice(-60);
      emitRoom(room);
      broadcastLobby();
      cb?.({ ok: true });
    });

    socket.on('room:chat', (text) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room) return;
      const clean = String(text || '').trim().slice(0, 180);
      if (!clean) return;
      const player = room.players.find((p) => p.id === socket.id);
      room.lastActivityAt = Date.now();
      room.messages.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
        senderId: socket.id,
        senderName: player?.name || 'Ẩn danh',
        avatar: player?.avatar || '💬',
        text: clean,
        time: Date.now()
      });
      if (room.messages.length > 60) room.messages = room.messages.slice(-60);
      emitRoom(room);
    });

    socket.on('room:react', ({ emoji } = {}) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room) return;
      const cleanEmoji = String(emoji || '').trim().slice(0, 8);
      if (!cleanEmoji) return;
      const player = room.players.find((p) => p.id === socket.id);
      room.lastActivityAt = Date.now();
      io.to(code).emit('room:reaction', {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        senderId: socket.id,
        senderName: player?.name || 'Người chơi',
        avatar: player?.avatar || '🎮',
        emoji: cleanEmoji,
        time: Date.now()
      });
    });

    socket.on('room:start', (cb) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room) return;
      if (room.hostId !== socket.id) {
        cb?.({ ok: false, error: 'Chỉ chủ phòng mới có thể bắt đầu trận.' });
        return;
      }
      if (room.gameId === 'caro' && room.players.length < 2) {
        cb?.({ ok: false, error: 'Cờ Caro Online cần đủ 2 người chơi trong phòng.' });
        return;
      }
      room.lastActivityAt = Date.now();

      if (room.gameId === 'caro') startCaro(room);
      else if (room.gameId === 'quiz') startQuiz(room);
      else if (room.gameId === 'snake') startSnakeArena(room);
      else startCustomRace(room);

      broadcastLobby();
      cb?.({ ok: true });
    });

    socket.on('room:rematch', () => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room || room.hostId !== socket.id) return;
      clearRoomTimers(room);
      room.status = 'waiting';
      room.gameState = null;
      room.players.forEach((p) => {
        p.ready = p.id === room.hostId;
      });
      emitRoom(room);
      broadcastLobby();
    });

    // CARO MOVE
    socket.on('caro:move', ({ r, c }) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room || room.status !== 'playing' || room.gameState?.type !== 'caro') return;
      const gs = room.gameState;
      if (gs.winnerId || gs.isDraw || gs.turn !== socket.id) return;
      if (r < 0 || r >= gs.size || c < 0 || c >= gs.size || gs.board[r][c] !== null) return;

      const symbol = gs.symbols[socket.id];
      if (!symbol) return;
      room.lastActivityAt = Date.now();
      gs.board[r][c] = symbol;
      gs.lastMove = [r, c];
      gs.movesCount += 1;

      const winCells = checkCaroWin(gs.board, r, c, symbol);
      if (winCells) {
        gs.winnerId = socket.id;
        gs.winCells = winCells;
        room.status = 'finished';
        const winner = room.players.find((p) => p.id === socket.id);
        if (winner) {
          submitScore({
            gameId: 'caro',
            gameName: 'Cờ Caro Online',
            playerName: winner.name,
            avatar: winner.avatar,
            score: Math.max(200, 1200 - gs.movesCount * 10)
          });
        }
        broadcastLobby();
      } else if (gs.movesCount >= gs.size * gs.size) {
        gs.isDraw = true;
        room.status = 'finished';
        broadcastLobby();
      } else {
        const nextPlayer = room.players.find((p) => p.id !== socket.id);
        gs.turn = nextPlayer ? nextPlayer.id : socket.id;
      }
      emitRoom(room);
    });

    // QUIZ ANSWER
    socket.on('quiz:answer', ({ optionIndex }) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room || room.status !== 'playing' || room.gameState?.type !== 'quiz') return;
      const gs = room.gameState;
      if (gs.phase !== 'question' || gs.answers[socket.id] !== undefined) return;

      gs.answers[socket.id] = optionIndex;
      const q = gs.questions[gs.currentIndex];
      if (q && optionIndex === q.answer) {
        const remainingRatio = Math.max(0, (gs.endsAt - Date.now()) / 14000);
        const pts = Math.round(500 + remainingRatio * 500);
        gs.scores[socket.id] = (gs.scores[socket.id] || 0) + pts;
      }

      emitRoom(room);
      if (Object.keys(gs.answers).length >= room.players.length) {
        revealQuizAnswer(room);
      }
    });

    // SNAKE DIRECTION
    socket.on('snake:dir', ({ dir }) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room || room.status !== 'playing' || room.gameState?.type !== 'snake') return;
      const snake = room.gameState.snakes[socket.id];
      if (!snake || !snake.alive) return;
      const opposite = { U: 'D', D: 'U', L: 'R', R: 'L' };
      if (['U', 'D', 'L', 'R'].includes(dir) && opposite[snake.dir] !== dir) {
        snake.nextDir = dir;
      }
    });

    // CUSTOM GAME LIVE SCORE & EVENT RELAY
    socket.on('custom:score', ({ score }) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code);
      if (!room || room.status !== 'playing' || room.gameState?.type !== 'custom-race') return;
      const val = Math.max(0, Math.round(Number(score) || 0));
      if (val > (room.gameState.scores[socket.id] || 0)) {
        room.gameState.scores[socket.id] = val;
        emitRoom(room);
      }
    });

    socket.on('custom:event', (data) => {
      const code = socketToRoom.get(socket.id);
      if (!code) return;
      socket.to(code).emit('custom:event', { from: socket.id, data });
    });

    socket.on('disconnect', () => {
      onlineUsers = Math.max(0, onlineUsers - 1);
      leaveCurrentRoom(socket);
      broadcastLobby();
    });
  });

  return {
    getStats: () => ({ onlineUsers, roomCount: rooms.size })
  };
}
