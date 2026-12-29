import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Gift, Target } from 'lucide-react';

export interface DailyProgress {
  date: string;
  playsToday: number;
  maxScoreToday: number;
  uniqueGamesToday: string[];
  claimedIds: string[];
  streakDays: number;
  checkedInToday: boolean;
}

const DAILY_KEY = 'playforge_daily_v1';

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function loadDailyProgress(): DailyProgress {
  const today = todayKey();
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.date === today) {
        return {
          date: today,
          playsToday: Number(parsed.playsToday || 0),
          maxScoreToday: Number(parsed.maxScoreToday || 0),
          uniqueGamesToday: Array.isArray(parsed.uniqueGamesToday) ? parsed.uniqueGamesToday : [],
          claimedIds: Array.isArray(parsed.claimedIds) ? parsed.claimedIds : [],
          streakDays: Math.max(1, Number(parsed.streakDays || 1)),
          checkedInToday: Boolean(parsed.checkedInToday),
        };
      }
      if (parsed?.date === yesterdayKey()) {
        return {
          date: today,
          playsToday: 0,
          maxScoreToday: 0,
          uniqueGamesToday: [],
          claimedIds: [],
          streakDays: Math.max(1, Number(parsed.streakDays || 1) + 1),
          checkedInToday: false,
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    date: today,
    playsToday: 0,
    maxScoreToday: 0,
    uniqueGamesToday: [],
    claimedIds: [],
    streakDays: 1,
    checkedInToday: false,
  };
}

export function saveDailyProgress(next: DailyProgress): void {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

interface DailyMissionsCardProps {
  daily: DailyProgress;
  onClaimMission: (missionId: string, xpReward: number, title: string) => void;
  onDailyCheckIn: (streakDays: number, xpReward: number) => void;
}

export const DailyMissionsCard: React.FC<DailyMissionsCardProps> = ({
  daily,
  onClaimMission,
  onDailyCheckIn,
}) => {
  const [expanded, setExpanded] = useState(true);
  const checkInXp = Math.min(180, 60 + (Math.max(1, daily.streakDays) - 1) * 15);

  const missions = [
    {
      id: 'play-1',
      title: 'Khởi động hôm nay',
      desc: 'Chơi 1 game bất kỳ',
      cur: Math.min(1, daily.playsToday),
      goal: 1,
      xp: 50,
    },
    {
      id: 'score-100',
      title: 'Phá mốc 100 điểm',
      desc: 'Đạt từ 100 điểm trở lên trong 1 ván',
      cur: Math.min(100, daily.maxScoreToday),
      goal: 100,
      xp: 80,
    },
    {
      id: 'explore-2',
      title: 'Khám phá đa thể loại',
      desc: 'Trải nghiệm 2 game khác nhau hôm nay',
      cur: Math.min(2, daily.uniqueGamesToday.length),
      goal: 2,
      xp: 100,
    },
  ];

  const completedCount = missions.filter((m) => m.cur >= m.goal).length;
  const readyToClaim = missions.filter(
    (m) => m.cur >= m.goal && !daily.claimedIds.includes(m.id)
  ).length;

  return (
    <section className="glass-panel rounded-2xl p-3.5 border-amber-500/30 space-y-2.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Target className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-white flex items-center gap-1.5">
              Nhiệm Vụ Hôm Nay ({completedCount}/{missions.length})
              {readyToClaim > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 text-[10px] font-black animate-pulse">
                  +{readyToClaim} quà
                </span>
              )}
            </h2>
            <p className="text-[10px] text-slate-400 truncate">Làm mới mỗi ngày • Tích XP lên cấp</p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="space-y-2 pt-1">
          {/* Daily Login Streak Check-In */}
          <div className="rounded-xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-rose-500/15 border border-amber-400/35 px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-black text-amber-200 truncate">
                🔥 Điểm danh Ngày {daily.streakDays}
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                Chuỗi đăng nhập nhận thưởng XP mỗi ngày
              </div>
            </div>
            {daily.checkedInToday ? (
              <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold">
                <CheckCircle2 className="w-3 h-3" /> Đã điểm danh
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onDailyCheckIn(daily.streakDays, checkInXp)}
                className="btn-3d shrink-0 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-black flex items-center gap-1"
              >
                <Gift className="w-3 h-3" /> +{checkInXp} XP
              </button>
            )}
          </div>

          {missions.map((m) => {
            const done = m.cur >= m.goal;
            const claimed = daily.claimedIds.includes(m.id);
            const pct = Math.min(100, Math.round((m.cur / m.goal) * 100));
            return (
              <div
                key={m.id}
                className="rounded-xl bg-slate-950/70 border border-slate-800/90 px-3 py-2 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-100 truncate">{m.title}</span>
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">
                      {m.cur}/{m.goal}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        done ? 'bg-emerald-400' : 'bg-gradient-to-r from-cyan-400 to-amber-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{m.desc}</div>
                </div>

                {claimed ? (
                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-emerald-300 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" /> Đã nhận
                  </span>
                ) : done ? (
                  <button
                    type="button"
                    onClick={() => onClaimMission(m.id, m.xp, m.title)}
                    className="btn-3d shrink-0 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 text-[10px] font-black flex items-center gap-1"
                  >
                    <Gift className="w-3 h-3" /> +{m.xp} XP
                  </button>
                ) : (
                  <span className="shrink-0 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-amber-300 text-[10px] font-bold">
                    +{m.xp} XP
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
