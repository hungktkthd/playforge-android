import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { CheckCircle2, Clock, Flame, RotateCcw, Trophy, XCircle } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { PlayerProfile, RoomFull } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface QuizGameProps {
  profile: PlayerProfile;
  socket: Socket;
  room?: RoomFull | null;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { completed?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onRematch?: () => void;
}

const SOLO_QUESTION_BANK = [
  { id: 'sq1', category: 'Game', question: 'Trong cờ Caro chuẩn, bạn cần nối thẳng bao nhiêu quân để chiến thắng?', options: ['3 quân', '4 quân', '5 quân', '6 quân'], answer: 2 },
  { id: 'sq2', category: 'Công nghệ', question: 'Đuôi tệp cài đặt chuẩn của ứng dụng Android là gì?', options: ['.IPA', '.APK', '.MSI', '.DEB'], answer: 1 },
  { id: 'sq3', category: 'Web & Game', question: 'Giao thức nào giúp đồng bộ dữ liệu hai chiều thời gian thực trong game Online?', options: ['WebSocket', 'FTP', 'POP3', 'DNS'], answer: 0 },
  { id: 'sq4', category: 'Khoa học', question: 'Hành tinh nào lớn nhất trong Hệ Mặt Trời?', options: ['Sao Hỏa', 'Sao Kim', 'Sao Mộc', 'Sao Thổ'], answer: 2 },
  { id: 'sq5', category: 'Địa lý', question: 'Nóc nhà Đông Dương — đỉnh núi cao nhất Việt Nam là đỉnh nào?', options: ['Fansipan', 'Langbiang', 'Bà Đen', 'Bạch Mã'], answer: 0 },
  { id: 'sq6', category: 'Game', question: 'Thẻ HTML5 nào dùng để vẽ đồ họa 2D/3D trực tiếp cho mini-game?', options: ['<table>', '<canvas>', '<aside>', '<nav>'], answer: 1 },
  { id: 'sq7', category: 'Công nghệ', question: 'Thư viện JavaScript nào phổ biến nhất để tạo cảnh 3D WebGL?', options: ['Three.js', 'jQuery', 'Moment.js', 'Lodash'], answer: 0 },
  { id: 'sq8', category: 'Vũ trụ', question: 'Hành tinh nào được mệnh danh là "Hành tinh Đỏ"?', options: ['Sao Kim', 'Sao Hỏa', 'Sao Thủy', 'Sao Mộc'], answer: 1 },
  { id: 'sq9', category: 'Thể thao', question: 'Quốc gia nào vô địch World Cup bóng đá nam nhiều lần nhất (5 lần)?', options: ['Đức', 'Argentina', 'Brazil', 'Pháp'], answer: 2 },
  { id: 'sq10', category: 'Lịch sử', question: 'Chiến thắng Điện Biên Phủ diễn ra vào năm nào?', options: ['1945', '1954', '1968', '1975'], answer: 1 },
  { id: 'sq11', category: 'Khoa học', question: 'Trong không gian 3D, ba trục tọa độ vuông góc tiêu chuẩn là gì?', options: ['A, B, C', 'X, Y, Z', 'U, V, W', 'N, S, E'], answer: 1 },
  { id: 'sq12', category: 'Địa lý', question: 'Đại dương nào lớn nhất trên Trái Đất?', options: ['Đại Tây Dương', 'Ấn Độ Dương', 'Thái Bình Dương', 'Bắc Băng Dương'], answer: 2 },
  { id: 'sq13', category: 'Khoa học', question: 'Ký hiệu hóa học "Au" đại diện cho nguyên tố nào?', options: ['Bạc', 'Vàng', 'Nhôm', 'Đồng'], answer: 1 },
  { id: 'sq14', category: 'Game', question: 'Trong game online 4G/Wi-Fi, ping thấp nghĩa là gì?', options: ['Lag nặng', 'Phản hồi nhanh & mượt', 'Mất kết nối', 'Tăng độ sáng'], answer: 1 },
  { id: 'sq15', category: 'Địa lý', question: 'Thủ đô của Nhật Bản là thành phố nào?', options: ['Osaka', 'Kyoto', 'Tokyo', 'Nagoya'], answer: 2 },
  { id: 'sq16', category: 'Game', question: 'Trong 2048, ghép hai ô 512 sẽ tạo ra ô có giá trị bao nhiêu?', options: ['768', '1000', '1024', '2048'], answer: 2 },
  { id: 'sq17', category: 'Thể thao', question: 'Trong bowling chuẩn, một ván đấu đầy đủ gồm bao nhiêu lượt (frame)?', options: ['6 lượt', '8 lượt', '10 lượt', '12 lượt'], answer: 2 },
  { id: 'sq18', category: 'Công nghệ', question: 'Đơn vị cơ bản để đo tần số quét màn hình gaming là gì?', options: ['Watt (W)', 'Hertz (Hz)', 'Volt (V)', 'Lumen (lm)'], answer: 1 },
  { id: 'sq19', category: 'Khoa học', question: 'Nước tinh khiết sôi ở bao nhiêu độ C tại áp suất chuẩn?', options: ['90°C', '100°C', '110°C', '120°C'], answer: 1 },
  { id: 'sq20', category: 'Thể thao', question: 'Một cú ném bóng rổ ngoài vạch 3 điểm thành công được bao nhiêu điểm?', options: ['1 điểm', '2 điểm', '3 điểm', '4 điểm'], answer: 2 },
  { id: 'sq21', category: 'Vũ trụ', question: 'Hành tinh nào nằm gần Mặt Trời nhất?', options: ['Sao Thủy', 'Sao Kim', 'Sao Hỏa', 'Trái Đất'], answer: 0 },
  { id: 'sq22', category: 'Địa lý', question: 'Vịnh nào của Việt Nam nổi tiếng là Di sản Thiên nhiên Thế giới?', options: ['Vịnh Nha Trang', 'Vịnh Hạ Long', 'Vịnh Cam Ranh', 'Vịnh Vân Phong'], answer: 1 },
  { id: 'sq23', category: 'Khoa học', question: 'Công thức hóa học của nước là gì?', options: ['CO2', 'H2O', 'O2', 'NaCl'], answer: 1 },
  { id: 'sq24', category: 'Công nghệ', question: 'Hệ màu chuẩn của màn hình LED/AMOLED là gì?', options: ['RGB', 'CMYK', 'RYB', 'HSV'], answer: 0 },
  { id: 'sq25', category: 'Lịch sử', question: 'Chiến dịch Hồ Chí Minh lịch sử toàn thắng vào ngày nào?', options: ['02/09/1945', '07/05/1954', '30/04/1975', '19/08/1945'], answer: 2 },
];

const QuizStage3D: React.FC<{ mood: 'idle' | 'correct' | 'wrong' | 'win' }> = ({ mood }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const w = container.clientWidth || 360;
    const h = container.clientHeight || 560;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 60);
    camera.position.set(0, 0, 8.5);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const light = new THREE.PointLight(0x00f0ff, 14, 24);
    light.position.set(3, 3, 5);
    scene.add(light);

    const crystalGeo = new THREE.OctahedronGeometry(1.6, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.7,
      metalness: 0.6,
      roughness: 0.2,
      wireframe: false,
      transparent: true,
      opacity: 0.32,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(0, 0.2, -1.2);
    scene.add(crystal);

    const ringGeo1 = new THREE.TorusGeometry(2.5, 0.04, 10, 48);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.45 });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.position.set(0, 0.2, -1.2);
    scene.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(3.3, 0.03, 10, 48);
    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.35 });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.position.set(0, 0.2, -1.2);
    scene.add(ring2);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 360;
      const nh = container.clientHeight || 560;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const clock = new THREE.Clock();
    const targetColor = new THREE.Color(0x00f0ff);

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      if (moodRef.current === 'correct') targetColor.setHex(0x22c55e);
      else if (moodRef.current === 'wrong') targetColor.setHex(0xf43f5e);
      else if (moodRef.current === 'win') targetColor.setHex(0xfacc15);
      else targetColor.setHex(0x00f0ff);

      light.color.lerp(targetColor, 0.1);
      ringMat1.color.lerp(targetColor, 0.1);
      crystalMat.emissive.lerp(targetColor, 0.08);

      const spd = moodRef.current === 'correct' || moodRef.current === 'win' ? 1.8 : 0.7;
      crystal.rotation.y = t * spd;
      crystal.rotation.x = t * 0.4;
      ring1.rotation.x = t * 0.55;
      ring1.rotation.y = t * 0.35;
      ring2.rotation.x = -t * 0.3;
      ring2.rotation.z = t * 0.45;

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      crystalGeo.dispose();
      crystalMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return <div ref={ref} className="absolute inset-0 pointer-events-none opacity-80" />;
};

function pickSoloSet() {
  const copy = [...SOLO_QUESTION_BANK];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 8);
}

export const QuizGame: React.FC<QuizGameProps> = ({
  profile,
  socket,
  room,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onRematch,
}) => {
  const isOnline = Boolean(room && room.gameState?.type === 'quiz');
  const gs = isOnline ? room!.gameState : null;

  const [selectedOnline, setSelectedOnline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  const soloQuestions = useMemo(() => pickSoloSet(), []);
  const hasSaved = Boolean(
    !isOnline &&
      savedCheckpoint &&
      typeof savedCheckpoint.idx === 'number' &&
      savedCheckpoint.idx > 0 &&
      savedCheckpoint.idx < soloQuestions.length
  );

  const [soloIdx, setSoloIdx] = useState<number>(() => (hasSaved ? savedCheckpoint.idx : 0));
  const [soloScore, setSoloScore] = useState<number>(() =>
    hasSaved ? Number(savedCheckpoint.score || 0) : 0
  );
  const [streak, setStreak] = useState(0);
  const [soloPick, setSoloPick] = useState<number | null>(null);
  const [soloDone, setSoloDone] = useState(false);
  const [soloTimeLeft, setSoloTimeLeft] = useState(12);

  useEffect(() => {
    setSelectedOnline(null);
  }, [gs?.currentIndex]);

  useEffect(() => {
    if (!isOnline) return;
    const t = setInterval(() => setNow(Date.now()), 120);
    return () => clearInterval(t);
  }, [isOnline]);

  useEffect(() => {
    if (isOnline || soloDone || soloPick !== null) return;
    if (soloTimeLeft <= 0) {
      setSoloPick(-1);
      setStreak(0);
      sfx.lose();
      setTimeout(() => advanceSolo(soloScore), 1100);
      return;
    }
    const id = setTimeout(() => setSoloTimeLeft((t) => Math.max(0, +(t - 0.1).toFixed(1))), 100);
    return () => clearTimeout(id);
  }, [isOnline, soloDone, soloPick, soloTimeLeft, soloScore]);

  const advanceSolo = (latestScore: number) => {
    if (soloIdx + 1 >= soloQuestions.length) {
      setSoloDone(true);
      sfx.win();
      onSaveCheckpoint?.(null, '', { completed: true, score: latestScore });
      if (latestScore > 0) onSubmitScore?.(latestScore);
    } else {
      const nextIdx = soloIdx + 1;
      setSoloIdx(nextIdx);
      setSoloPick(null);
      setSoloTimeLeft(12);
      onSaveCheckpoint?.(
        { idx: nextIdx, score: latestScore },
        `Đang ở Câu ${nextIdx + 1}/${soloQuestions.length} • ${latestScore} đ`
      );
    }
  };

  const pickSoloOption = (idx: number) => {
    if (soloPick !== null) return;
    triggerHaptic('light');
    setSoloPick(idx);
    const q = soloQuestions[soloIdx];
    let nextScore = soloScore;
    if (idx === q.answer) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      const gained = Math.round(500 + (soloTimeLeft / 12) * 500 + Math.min(300, (nextStreak - 1) * 100));
      nextScore = soloScore + gained;
      setSoloScore(nextScore);
      sfx.score();
      triggerHaptic('medium');
    } else {
      setStreak(0);
      sfx.lose();
    }
    setTimeout(() => advanceSolo(nextScore), 1050);
  };

  const resetSolo = () => {
    sfx.click();
    setSoloIdx(0);
    setSoloScore(0);
    setStreak(0);
    setSoloPick(null);
    setSoloDone(false);
    setSoloTimeLeft(12);
    onSaveCheckpoint?.(null, '');
  };

  if (isOnline) {
    const ranked = room!.players
      .map((p) => ({ ...p, score: gs.scores?.[p.id] || 0 }))
      .sort((a, b) => b.score - a.score);

    if (gs.phase === 'finished') {
      return (
        <div className="relative flex flex-col items-center justify-center h-full px-4 py-6 gap-5 overflow-hidden">
          <QuizStage3D mood="win" />
          <div className="relative z-10 w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center">
            <Trophy className="w-9 h-9 text-amber-400" />
          </div>
          <div className="relative z-10 text-center">
            <h2 className="text-2xl font-black text-white glow-text-3d">KẾT QUẢ QUIZ ARENA 3D</h2>
            {gs.winner && (
              <p className="text-cyan-300 font-bold mt-1">
                Quán quân: {gs.winner.avatar} {gs.winner.name} ({gs.winner.score} điểm)
              </p>
            )}
          </div>
          <div className="relative z-10 w-full max-w-md space-y-2">
            {ranked.map((p, i) => (
              <div
                key={p.id}
                className="glass-panel card-3d rounded-xl px-4 py-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="text-sm font-black text-amber-400 w-5">#{i + 1}</span>
                  <span className="text-xl">{p.avatar}</span>
                  <span className="font-bold text-sm">{p.name}</span>
                </div>
                <span className="font-black text-cyan-400">{p.score} đ</span>
              </div>
            ))}
          </div>
          {room!.hostId === socket.id && (
            <button
              type="button"
              onClick={onRematch}
              className="relative z-10 btn-3d px-6 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 font-extrabold text-white flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Chơi ván mới
            </button>
          )}
        </div>
      );
    }

    const q = gs.question;
    const totalMs = gs.phase === 'reveal' ? 3500 : 14000;
    const leftMs = Math.max(0, (gs.endsAt || now) - now);
    const pct = Math.min(100, (leftMs / totalMs) * 100);
    const hasAnswered = (gs.answeredIds || []).includes(socket.id);
    const onlineMood =
      gs.phase === 'reveal'
        ? selectedOnline === q?.correctAnswer
          ? 'correct'
          : 'wrong'
        : 'idle';

    return (
      <div className="relative flex flex-col h-full w-full max-w-md mx-auto px-3 pt-3 pb-5 justify-between gap-3 overflow-hidden">
        <QuizStage3D mood={onlineMood} />

        <div className="relative z-10 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="px-2.5 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
              Câu {(gs.currentIndex || 0) + 1}/{gs.totalQuestions} • {q?.category}
            </span>
            <span className="flex items-center gap-1 text-cyan-300">
              <Clock className="w-3.5 h-3.5" /> {(leftMs / 1000).toFixed(1)}s
            </span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-100"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
            {ranked.map((p) => (
              <div
                key={p.id}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-xs flex items-center gap-1.5"
              >
                <span>{p.avatar}</span>
                <span className="font-semibold max-w-[70px] truncate">{p.name}</span>
                <span className="font-black text-cyan-400">{p.score}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 glass-panel card-3d rounded-2xl p-5 text-center border-violet-500/40">
          <h3 className="text-base sm:text-lg font-extrabold leading-snug text-white">
            {q?.question}
          </h3>
          <p className="text-xs text-slate-300 mt-2">
            {gs.phase === 'reveal'
              ? 'Đáp án chính xác đã lộ diện!'
              : hasAnswered
              ? `Đã khóa đáp án! (${gs.answeredIds?.length || 0}/${room!.players.length} đã trả lời)`
              : 'Chọn càng nhanh điểm càng cao (tối đa 1000 điểm)!'}
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-1 gap-2.5">
          {(q?.options || []).map((opt: string, idx: number) => {
            const isPicked = selectedOnline === idx;
            const isCorrect = gs.phase === 'reveal' && q.correctAnswer === idx;
            const isWrong = gs.phase === 'reveal' && isPicked && q.correctAnswer !== idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={hasAnswered || gs.phase === 'reveal'}
                onClick={() => {
                  triggerHaptic('light');
                  sfx.click();
                  setSelectedOnline(idx);
                  socket.emit('quiz:answer', { optionIndex: idx });
                }}
                className={`touch-btn btn-3d w-full text-left px-4 py-3.5 rounded-2xl border font-bold text-sm flex items-center justify-between transition ${
                  isCorrect
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                    : isWrong
                    ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                    : isPicked
                    ? 'bg-cyan-500/25 border-cyan-400 text-white'
                    : 'bg-slate-900/85 border-slate-700/80 text-slate-100'
                }`}
              >
                <span>
                  <span className="text-cyan-400 mr-2 font-black">{String.fromCharCode(65 + idx)}.</span>
                  {opt}
                </span>
                {isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
                {isWrong && <XCircle className="w-5 h-5 text-rose-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // SOLO MODE
  if (soloDone) {
    return (
      <div className="relative flex flex-col items-center justify-center h-full px-4 gap-4 text-center overflow-hidden">
        <QuizStage3D mood="win" />
        <div className="relative z-10 w-16 h-16 rounded-2xl bg-violet-500/20 border border-violet-400/50 flex items-center justify-center">
          <Trophy className="w-9 h-9 text-amber-400" />
        </div>
        <h2 className="relative z-10 text-2xl font-black glow-text-3d">HOÀN THÀNH QUIZ 3D!</h2>
        <p className="relative z-10 text-slate-300 text-sm">
          {profile.avatar} {profile.name} đạt tổng điểm:
        </p>
        <div className="relative z-10 text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-violet-400">
          {soloScore} ĐIỂM
        </div>
        <p className="relative z-10 text-xs text-emerald-400">
          Điểm đã tự động lưu vào quá trình chơi & bảng xếp hạng!
        </p>
        <button
          type="button"
          onClick={resetSolo}
          className="relative z-10 btn-3d mt-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 font-extrabold text-white flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> Chơi lại ngay
        </button>
      </div>
    );
  }

  const sq = soloQuestions[soloIdx];
  const soloMood =
    soloPick === null ? 'idle' : soloPick === sq.answer ? 'correct' : 'wrong';

  return (
    <div className="relative flex flex-col h-full w-full max-w-md mx-auto px-3 pt-3 pb-5 justify-between gap-3 overflow-hidden">
      <QuizStage3D mood={soloMood} />

      <div className="relative z-10 space-y-2">
        <div className="flex items-center justify-between text-xs font-bold gap-2">
          <span className="px-2.5 py-1 rounded-full bg-violet-500/20 text-violet-300">
            Câu {soloIdx + 1}/{soloQuestions.length} • {sq.category}
          </span>
          {streak >= 2 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 flex items-center gap-0.5 font-black">
              <Flame className="w-3 h-3" /> x{streak}
            </span>
          )}
          <span className="text-amber-400 font-black">{soloScore} đ</span>
          <span className="text-cyan-300 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> {soloTimeLeft.toFixed(1)}s
          </span>
        </div>
        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-violet-500"
            style={{ width: `${(soloTimeLeft / 12) * 100}%` }}
          />
        </div>
      </div>

      <div className="relative z-10 glass-panel card-3d rounded-2xl p-5 text-center border-violet-500/40">
        <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug">{sq.question}</h3>
      </div>

      <div className="relative z-10 grid grid-cols-1 gap-2.5">
        {sq.options.map((opt, idx) => {
          const revealed = soloPick !== null;
          const isCorrect = revealed && idx === sq.answer;
          const isWrong = revealed && soloPick === idx && idx !== sq.answer;
          return (
            <button
              key={idx}
              type="button"
              disabled={revealed}
              onClick={() => pickSoloOption(idx)}
              className={`touch-btn btn-3d w-full text-left px-4 py-3.5 rounded-2xl border font-bold text-sm flex items-center justify-between transition ${
                isCorrect
                  ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                  : isWrong
                  ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                  : 'bg-slate-900/85 border-slate-700/80 text-slate-100'
              }`}
            >
              <span>
                <span className="text-cyan-400 mr-2 font-black">{String.fromCharCode(65 + idx)}.</span>
                {opt}
              </span>
              {isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {isWrong && <XCircle className="w-5 h-5 text-rose-400" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
