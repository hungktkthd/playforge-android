import type {
  AuthConfig,
  BuiltinGame,
  CustomGame,
  LeaderboardEntry,
  PlayerProfile,
  SaveProgressPayload,
  ServerHealth,
  UserProgressStore,
} from '../types';
import { getAuthToken, getServerUrl } from './config';

export const BUILTIN_GAMES: BuiltinGame[] = [
  {
    id: 'racing3d',
    title: 'Đua Xe Neon 3D',
    subtitle: '3D WebGL • 3 Làn Siêu Tốc & Nitro',
    description: 'Lái siêu xe neon qua đường hầm 3D, né xe cản, gom Nitro vàng & Khiên năng lượng. Đua điểm Online 60s!',
    icon: '🏎️',
    gradient: 'from-rose-500/25 via-fuchsia-600/20 to-indigo-900/45',
    accent: '#F43F5E',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Đua 60s'],
    category: 'action',
  },
  {
    id: 'stack3d',
    title: 'Xếp Tháp 3D',
    subtitle: '3D Isometric • Cắt Khối & Combo Perfect',
    description: 'Chạm đúng nhịp để xếp khối 3D cao vút. Xếp khít liên tục nhận Perfect Combo & mở rộng khối tháp!',
    icon: '🧱',
    gradient: 'from-amber-500/25 via-orange-600/20 to-rose-900/45',
    accent: '#F59E0B',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Phản xạ', 'Lưu tầng'],
    category: 'action',
  },
  {
    id: 'shooter3d',
    title: 'Bắn Thiên Thạch 3D',
    subtitle: '3D Space Combat • Siêu Đạn Plasma',
    description: 'Điều khiển phi thuyền 3D bắn tan mưa thiên thạch & drone ngoài hành tinh, tung sóng Siêu Đạn càn quét!',
    icon: '🚀',
    gradient: 'from-indigo-500/25 via-violet-600/20 to-cyan-900/45',
    accent: '#8B5CF6',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Bắn súng', 'Lưu đợt'],
    category: 'action',
  },
  {
    id: 'pong3d',
    title: 'Bóng Bàn Neon 3D',
    subtitle: '3D Cyber Air-Hockey • Đấu AI & Đua Điểm',
    description: 'Điều khiển thanh chắn neon 3D phản công đĩa plasma tốc độ cao. Đỡ bóng +10 đ, ghi bàn +50 đ!',
    icon: '🏓',
    gradient: 'from-sky-500/25 via-cyan-600/20 to-violet-900/45',
    accent: '#38BDF8',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Đối kháng', 'Lưu điểm'],
    category: 'action',
  },
  {
    id: 'penalty3d',
    title: 'Sút Phạt 3D',
    subtitle: '3D Stadium • Khung Thành & Thủ Môn AI',
    description: 'Chạm trực tiếp vào khung thành 3D hoặc chọn góc sút để đánh bại thủ môn AI! Bắn trúng góc chữ A +40đ!',
    icon: '⚽',
    gradient: 'from-emerald-500/25 via-green-600/20 to-teal-900/45',
    accent: '#4ADE80',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Đua 60s'],
    category: 'sports',
  },
  {
    id: 'bowling3d',
    title: 'Bowling Neon 3D',
    subtitle: '3D Cyber Alley • 10 Pin Vật Lý & Strike',
    description: 'Ngắm góc & vuốt ném hạ gục 10 pin 3D phát sáng! Strike +150đ, Spare +60đ, đua điểm Online 60s!',
    icon: '🎳',
    gradient: 'from-sky-500/25 via-indigo-600/20 to-fuchsia-900/45',
    accent: '#38BDF8',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Đua 60s'],
    category: 'sports',
  },
  {
    id: 'whack3d',
    title: 'Đập Robot Neon 3D',
    subtitle: '3D Reflex Arena • Siêu Bot & Combo',
    description: 'Chạm nhanh tiêu diệt Robot xanh & vàng trồi lên từ bệ 3D trong 45 giây. Cẩn thận đừng đập Bom đỏ!',
    icon: '🤖',
    gradient: 'from-fuchsia-500/25 via-pink-600/20 to-cyan-900/45',
    accent: '#F472B6',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Phản xạ', 'Đua 60s'],
    category: 'action',
  },
  {
    id: 'basketball3d',
    title: 'Bóng Rổ Neon 3D',
    subtitle: '3D Cyber Hoop • SWISH & ON FIRE x2',
    description: 'Canh vạch lực vùng xanh ném SWISH +50đ, chuỗi 3 quả bật ON FIRE x2 điểm khi rổ di chuyển!',
    icon: '🏀',
    gradient: 'from-orange-500/25 via-amber-600/20 to-rose-900/45',
    accent: '#FB923C',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Đua 60s'],
    category: 'sports',
  },
  {
    id: 'fruitslice3d',
    title: 'Chém Hoa Quả 3D',
    subtitle: '3D Cyber Dojo • Vuốt Chém & Siêu Sao',
    description: 'Vuốt hoặc chạm thẳng chém đôi trái cây 3D đang bay lên, săn Siêu Sao vàng & né bom đỏ!',
    icon: '⚔️',
    gradient: 'from-emerald-500/25 via-lime-600/20 to-cyan-900/45',
    accent: '#4ADE80',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Phản xạ', 'Đua 60s'],
    category: 'action',
  },
  {
    id: 'flappy3d',
    title: 'Bay Vượt Cổng 3D',
    subtitle: '3D Cyber Flight • Cổng Laser & Vòng Vàng',
    description: 'Vỗ cánh bay lượn qua chuỗi cổng laser neon 3D, săn vòng vàng +30đ & đua điểm Online 60s!',
    icon: '🦅',
    gradient: 'from-sky-500/25 via-blue-600/20 to-fuchsia-900/45',
    accent: '#38BDF8',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Phản xạ', 'Đua 60s'],
    category: 'action',
  },
  {
    id: 'crossy3d',
    title: 'Vượt Đường 3D',
    subtitle: '3D Isometric Hopper • Cao Tốc Neon',
    description: 'Nhảy vượt làn xe neon 3D siêu tốc, gom xu vàng & tiến xa nhất có thể trên bảng xếp hạng!',
    icon: '🐸',
    gradient: 'from-emerald-500/25 via-teal-600/20 to-indigo-900/45',
    accent: '#10B981',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu hàng'],
    category: 'action',
  },
  {
    id: 'mine3d',
    title: 'Dò Mìn 3D Neon',
    subtitle: '3D Cube Grid 8×8 • Cắm Cờ & Logic',
    description: 'Mở hết 54 ô an toàn trên bàn cờ khối 3D phát sáng, tránh 10 quả mìn! Chạm đầu luôn an toàn 100%!',
    icon: '💣',
    gradient: 'from-slate-500/25 via-cyan-600/20 to-violet-900/45',
    accent: '#38BDF8',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Đua 60s'],
    category: 'brain',
  },
  {
    id: 'target3d',
    title: 'Bắn Bia Phản Xạ 3D',
    subtitle: '3D Cyber Range • Tâm Vàng & Độ Chính Xác',
    description: 'Chạm chuẩn tâm vàng trên bia 3D bật bất ngờ để nhận +50đ, giữ combo & đua % chính xác!',
    icon: '🎯',
    gradient: 'from-amber-500/25 via-cyan-600/20 to-indigo-900/45',
    accent: '#FACC15',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Đua 60s'],
    category: 'sports',
  },
  {
    id: 'game2048',
    title: '2048 Neon 3D',
    subtitle: '3D Elevated Blocks • Hoàn Tác & Lưu Bàn',
    description: 'Vuốt ghép khối số 3D phát sáng nhân đôi giá trị từ 2 lên 2048! Tự động lưu bàn cờ & hỗ trợ đi lại.',
    icon: '🔢',
    gradient: 'from-sky-500/25 via-indigo-600/20 to-amber-900/45',
    accent: '#38BDF8',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu bàn'],
    category: 'brain',
  },
  {
    id: 'simon3d',
    title: 'Nhớ Chuỗi Ánh Sáng 3D',
    subtitle: '3D Crystal Pads • Âm Thanh & Trí Nhớ',
    description: 'Quan sát 4 tinh thể 3D phát sáng kèm nốt nhạc riêng và bấm lặp lại chính xác chuỗi càng lúc càng dài!',
    icon: '⚡',
    gradient: 'from-cyan-500/25 via-emerald-600/20 to-rose-900/45',
    accent: '#FACC15',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Đua 60s'],
    category: 'brain',
  },
  {
    id: 'golf3d',
    title: 'Mini Golf Neon 3D',
    subtitle: '3D Cyber Course • 9 Hố & Thanh Lực',
    description: 'Ngắm góc & đánh bóng vượt qua 9 hố neon có chướng ngại di chuyển. Săn Hole-in-One +200đ & đua điểm 60s!',
    icon: '⛳',
    gradient: 'from-emerald-500/25 via-teal-600/20 to-cyan-900/45',
    accent: '#10B981',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Lưu hố'],
    category: 'sports',
  },
  {
    id: 'piano3d',
    title: 'Đàn Phím Neon 3D',
    subtitle: '3D Cyber Rhythm • 4 Phím & Giai Điệu',
    description: 'Bấm chuẩn 4 phím neon theo nhịp điệu âm thanh thực để tạo chuỗi PERFECT & chinh phục bảng xếp hạng!',
    icon: '🎹',
    gradient: 'from-cyan-500/25 via-violet-600/20 to-amber-900/45',
    accent: '#A855F7',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Âm nhạc', 'Đua 60s'],
    category: 'action',
  },
  {
    id: 'brick3d',
    title: 'Đập Gạch Neon 3D',
    subtitle: '3D Cyber Breakout • Gạch Giáp & Vật Phẩm',
    description: 'Đỡ bóng phá vỡ tường gạch 3D phát sáng, gạch giáp 2 máu & nhặt vật phẩm mở rộng thanh đỡ! Đua điểm 60s!',
    icon: '🧱',
    gradient: 'from-rose-500/25 via-amber-600/20 to-cyan-900/45',
    accent: '#F43F5E',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu màn'],
    category: 'action',
  },
  {
    id: 'slide3d',
    title: 'Trượt Số Neon 3D',
    subtitle: '3D Sliding Puzzle • 3×3 / 4×4 Thông Minh',
    description: 'Chạm khối số 3D trượt vào ô trống để xếp đúng thứ tự từ 1 đến hết! 100% có lời giải & tự lưu bàn cờ!',
    icon: '🧩',
    gradient: 'from-cyan-500/25 via-emerald-600/20 to-indigo-900/45',
    accent: '#10B981',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu bàn'],
    category: 'brain',
  },
  {
    id: 'doodle3d',
    title: 'Nhảy Đệm Neon 3D',
    subtitle: '3D Endless Jumper • Đệm Lò Xo & Sao Vàng',
    description: 'Nhảy liên hoàn qua các bệ neon 3D lên cao vô tận! Đệm xanh bật siêu cao +30đ, đua điểm Online 60s!',
    icon: '🦘',
    gradient: 'from-cyan-500/25 via-emerald-600/20 to-violet-900/45',
    accent: '#22C55E',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu độ cao'],
    category: 'action',
  },
  {
    id: 'match3d',
    title: 'Xếp Kim Cương 3D',
    subtitle: '3D Crystal Match-3 • Combo & Gợi Ý',
    description: 'Đổi chỗ 2 viên kim cương 3D tạo hàng 3+ liên hoàn trong 60 giây! Hỗ trợ gợi ý thông minh & lưu ván!',
    icon: '💎',
    gradient: 'from-fuchsia-500/25 via-cyan-600/20 to-indigo-900/45',
    accent: '#A855F7',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Đua 60s'],
    category: 'brain',
  },
  {
    id: 'tank3d',
    title: 'Đấu Trường Xe Tăng 3D',
    subtitle: '3D Cyber Tank Arena • Bắn Đạn & Đợt Địch',
    description: 'Lái xe tăng neon 3D né đạn sau 4 trụ chắn, chạm sân đấu tự ngắm bắn hạ từng đợt xe tăng đỏ!',
    icon: '🛡️',
    gradient: 'from-rose-500/25 via-sky-600/20 to-indigo-900/45',
    accent: '#06B6D4',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu đợt'],
    category: 'action',
  },
  {
    id: 'mazeball3d',
    title: 'Mê Cung Bi Lăn 3D',
    subtitle: '3D Tilt Labyrinth • Mê Cung Ngẫu Nhiên',
    description: 'Nghiêng bàn cờ 3D lăn bi qua mê cung né bẫy đỏ, gom sao vàng & vào cổng xanh ngọc!',
    icon: '🌀',
    gradient: 'from-emerald-500/25 via-cyan-600/20 to-violet-900/45',
    accent: '#34D399',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu màn'],
    category: 'brain',
  },
  {
    id: 'pool3d',
    title: 'Bi-a Neon 3D',
    subtitle: '3D Cyber Billiards • 6 Lỗ & Vật Lý Bi',
    description: 'Ngắm tia vàng, canh lực đánh bi trắng dọn sạch 6 bi màu vào lỗ trong 90 giây! Combo rơi nhiều bi cực đã!',
    icon: '🎱',
    gradient: 'from-emerald-500/25 via-teal-600/20 to-sky-900/45',
    accent: '#10B981',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Lưu bàn'],
    category: 'sports',
  },
  {
    id: 'runner3d',
    title: 'Chạy Vượt Chướng Ngại 3D',
    subtitle: '3D Cyber Runner • 3 Làn & Khiên Năng Lượng',
    description: 'Vuốt trái/phải/nhảy vượt rào laser đỏ & cổng tím vô tận, nhặt xu vàng & Khiên bảo vệ!',
    icon: '🏃',
    gradient: 'from-cyan-500/25 via-indigo-600/20 to-rose-900/45',
    accent: '#00F0FF',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu quãng'],
    category: 'action',
  },
  {
    id: 'archery3d',
    title: 'Bắn Cung Gió 3D',
    subtitle: '3D Cyber Archery • Hướng Gió & Hồng Tâm',
    description: 'Bù hướng gió ngang để bắn trúng hồng tâm vàng (+100đ + 1 tên thưởng)! 10 mũi tên chuẩn xác 3D!',
    icon: '🏹',
    gradient: 'from-amber-500/25 via-rose-600/20 to-indigo-900/45',
    accent: '#F59E0B',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Lưu lượt'],
    category: 'sports',
  },
  {
    id: 'sort3d',
    title: 'Phân Loại Nước Neon 3D',
    subtitle: '3D Water Sort • Ống Nghiệm Phát Sáng',
    description: 'Rót các lớp chất lỏng neon cùng màu vào từng ống nghiệm 3D! Có Hoàn tác & càng lên màn càng thử thách!',
    icon: '🧪',
    gradient: 'from-cyan-500/25 via-violet-600/20 to-emerald-900/45',
    accent: '#00F0FF',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu màn'],
    category: 'brain',
  },
  {
    id: 'defense3d',
    title: 'Phòng Không Laser 3D',
    subtitle: '3D Cyber Defense • 3 Vòm & Sóng Plasma',
    description: 'Chạm bầu trời phóng tia laser plasma đánh chặn mưa thiên thạch bảo vệ 3 vòm năng lượng thành phố!',
    icon: '✈️',
    gradient: 'from-cyan-500/25 via-rose-600/20 to-indigo-900/45',
    accent: '#00F0FF',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu đợt'],
    category: 'action',
  },
  {
    id: 'reversi3d',
    title: 'Cờ Lật Neon 3D',
    subtitle: '3D Othello 8×8 • Bot AI & Gợi Ý',
    description: 'Đấu trí kẹp lật quân cờ 3D phát sáng trên bàn 8×8! Có Bot AI chiến thuật, Hoàn tác & nút Gợi ý!',
    icon: '⚫',
    gradient: 'from-emerald-500/25 via-teal-600/20 to-rose-900/45',
    accent: '#10B981',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu bàn'],
    category: 'brain',
  },
  {
    id: 'hockey3d',
    title: 'Khúc Côn Cầu Neon 3D',
    subtitle: '3D Air Hockey • Vật Lý Đàn Hồi & AI',
    description: 'Kéo tay cầm neon đánh đĩa plasma vào khung thành đối thủ! Ghi 5 bàn thắng Set (+200đ) & đua điểm 60s!',
    icon: '🏒',
    gradient: 'from-cyan-500/25 via-sky-600/20 to-rose-900/45',
    accent: '#00F0FF',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Lưu Set'],
    category: 'sports',
  },
  {
    id: 'connect4_3d',
    title: 'Cờ Nối 4 Neon 3D',
    subtitle: '3D Vertical 7×6 • Bot AI & Gợi Ý',
    description: 'Thả quân neon phát sáng nối 4 hàng ngang, dọc hoặc chéo trước Bot AI! Hỗ trợ Hoàn tác & Gợi ý!',
    icon: '🔴',
    gradient: 'from-rose-500/25 via-amber-600/20 to-cyan-900/45',
    accent: '#F43F5E',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu bàn'],
    category: 'brain',
  },
  {
    id: 'pinball3d',
    title: 'Pinball Neon 3D',
    subtitle: '3D Cyber Pinball • 4 Trụ & 3 Bia Xanh',
    description: 'Hất bi bằng 2 cần gạt neon đánh nổ trụ sáng & dọn 3 bia xanh thưởng +200đ! Đua điểm 60s Online!',
    icon: '🕹️',
    gradient: 'from-amber-500/25 via-fuchsia-600/20 to-cyan-900/45',
    accent: '#FACC15',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu bi'],
    category: 'action',
  },
  {
    id: 'lights3d',
    title: 'Tắt Đèn Ma Trận 3D',
    subtitle: '3D Lights Out • 3×3 → 5×5 Có Lời Giải',
    description: 'Chạm khối tinh thể đảo đèn xung quanh để tắt sạch ma trận 3D! 100% có lời giải & Gợi ý chuẩn xác!',
    icon: '💡',
    gradient: 'from-cyan-500/25 via-indigo-600/20 to-violet-900/45',
    accent: '#22D3EE',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu màn'],
    category: 'brain',
  },
  {
    id: 'blockfit3d',
    title: 'Xếp Khối Neon 3D',
    subtitle: '3D Block Puzzle 8×8 • Combo & Gợi Ý',
    description: 'Chọn khối đặt lên bàn cờ 8×8 phát sáng, lấp đầy hàng ngang/dọc để nổ combo lớn! Có Gợi ý & Hoàn tác!',
    icon: '🔷',
    gradient: 'from-purple-500/25 via-cyan-600/20 to-indigo-900/45',
    accent: '#A855F7',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu bàn'],
    category: 'brain',
  },
  {
    id: 'curling3d',
    title: 'Đẩy Đá Băng 3D',
    subtitle: '3D Cyber Curling • Quét Băng & Va Chạm',
    description: 'Ngắm góc, canh lực & quét băng trượt đá xanh vào tâm vàng (+250đ) hoặc đánh bật đá đỏ đối thủ!',
    icon: '🥌',
    gradient: 'from-sky-500/25 via-cyan-600/20 to-rose-900/45',
    accent: '#38BDF8',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Lưu lượt'],
    category: 'sports',
  },
  {
    id: 'heli3d',
    title: 'Trực Thăng Hầm Neon 3D',
    subtitle: '3D Cyber Tunnel • Nhiên Liệu & Khiên',
    description: 'Giữ bay lượn qua đường hầm cột laser đỏ vô tận, nhặt Nhiên Liệu vàng (+40đ) & Khiên năng lượng!',
    icon: '🚁',
    gradient: 'from-cyan-500/25 via-rose-600/20 to-indigo-900/45',
    accent: '#00F0FF',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu điểm'],
    category: 'action',
  },
  {
    id: 'checkers3d',
    title: 'Cờ Đam Neon 3D',
    subtitle: '3D Checkers 8×8 • Phong Vua & Bot AI',
    description: 'Đấu trí nhảy ăn quân trên bàn cờ 3D phát sáng 8×8! Lên hàng cuối phong Vua, có Gợi ý & Hoàn tác!',
    icon: '♟️',
    gradient: 'from-indigo-500/25 via-cyan-600/20 to-rose-900/45',
    accent: '#38BDF8',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu bàn'],
    category: 'brain',
  },
  {
    id: 'tower3d',
    title: 'Tháp Hà Nội Neon 3D',
    subtitle: '3D Tower of Hanoi • Gợi Ý Tối Ưu',
    description: 'Chuyển toàn bộ đĩa phát sáng sang Cột 3 không đặt lớn lên nhỏ! Tích hợp Gợi ý bước tối ưu & Hoàn tác!',
    icon: '🗼',
    gradient: 'from-emerald-500/25 via-cyan-600/20 to-violet-900/45',
    accent: '#10B981',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu màn'],
    category: 'brain',
  },
  {
    id: 'meteor3d',
    title: 'Né Mưa Thiên Thạch 3D',
    subtitle: '3D Survival Arena • Vòng Đỏ & Sao Vàng',
    description: 'Lướt tàu năng lượng né thiên thạch cảnh báo vòng đỏ, gom Sao vàng (+50đ) & Khiên xanh bảo vệ!',
    icon: '☄️',
    gradient: 'from-rose-500/25 via-orange-600/20 to-indigo-900/45',
    accent: '#F43F5E',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu điểm'],
    category: 'action',
  },
  {
    id: 'knife3d',
    title: 'Phi Dao Neon 3D',
    subtitle: '3D Core Throw • Lõi Xoay & Cầu Vàng',
    description: 'Chạm phóng phi dao xanh vào lõi năng lượng xoay 3D! Né dao đỏ đã ghim & chém cầu vàng (+40đ)!',
    icon: '🗡️',
    gradient: 'from-cyan-500/25 via-violet-600/20 to-rose-900/45',
    accent: '#00F0FF',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu màn'],
    category: 'action',
  },
  {
    id: 'pipes3d',
    title: 'Xoay Ống Năng Lượng 3D',
    subtitle: '3D Circuit Puzzle • 100% Có Lời Giải',
    description: 'Xoay các đoạn ống 90° nối nguồn điện phát sáng xuyên ma trận 3D! Có Gợi ý chuẩn xác & Hoàn tác!',
    icon: '🔧',
    gradient: 'from-sky-500/25 via-emerald-600/20 to-indigo-900/45',
    accent: '#22D3EE',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu màn'],
    category: 'brain',
  },
  {
    id: 'dart3d',
    title: 'Phi Tiêu 501 Neon 3D',
    subtitle: '3D Cyber Darts • Khóa 2 Trục & Hồng Tâm',
    description: 'Canh khóa trục ngang & dọc phi tiêu trúng hồng tâm vàng (+150đ +1 tiêu thưởng)! Vòng Triple +120đ!',
    icon: '🎯',
    gradient: 'from-rose-500/25 via-amber-600/20 to-cyan-900/45',
    accent: '#FACC15',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Thể thao', 'Lưu vòng'],
    category: 'sports',
  },
  {
    id: 'sudoku3d',
    title: 'Sudoku Mini 6×6 3D',
    subtitle: '3D Number Cubes • Gợi Ý & Kiểm Lỗi',
    description: 'Điền số 1–6 không trùng hàng, cột & khối 2×3 trên khối 3D sắc nét! Có Gợi ý & Hoàn tác!',
    icon: '🔢',
    gradient: 'from-cyan-500/25 via-emerald-600/20 to-indigo-900/45',
    accent: '#34D399',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu màn'],
    category: 'brain',
  },
  {
    id: 'flood3d',
    title: 'Lấp Màu Lũy Tiến 3D',
    subtitle: '3D Flood-It • 5 Màu & Gợi Ý Tối Ưu',
    description: 'Chọn màu lan rộng vùng nổi 3D biến cả bảng thành 1 màu duy nhất trong số lượt giới hạn!',
    icon: '🌈',
    gradient: 'from-fuchsia-500/25 via-cyan-600/20 to-amber-900/45',
    accent: '#A855F7',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu màn'],
    category: 'brain',
  },
  {
    id: 'orbit3d',
    title: 'Vòng Quỹ Đạo Neon 3D',
    subtitle: '3D Orbit Runner • 2 Vòng & Khiên',
    description: 'Chạm đổi quỹ đạo vệ tinh né mìn đỏ, gom Sao vàng (+40đ) & Khiên xanh bảo vệ quanh ngôi sao!',
    icon: '🪐',
    gradient: 'from-violet-500/25 via-cyan-600/20 to-amber-900/45',
    accent: '#00F0FF',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Hành động', 'Lưu điểm'],
    category: 'action',
  },
  {
    id: 'tetris3d',
    title: 'Xếp Gạch 3D',
    subtitle: '3D Neon Blocks • Ghost Piece & Combo',
    description: 'Phiên bản 3D WebGL mượt mà của Tetris huyền thoại với bóng mờ hướng dẫn điểm rơi & lưu bàn cờ!',
    icon: '🧩',
    gradient: 'from-fuchsia-500/25 via-purple-600/20 to-indigo-900/45',
    accent: '#E879F9',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', 'Lưu bàn'],
    category: 'brain',
  },
  {
    id: 'memory3d',
    title: 'Lật Thẻ Trí Nhớ 3D',
    subtitle: '3D Flip Tiles • 3 Cấp Độ & Combo',
    description: 'Lật thẻ bài 3D phát sáng tìm cặp biểu tượng giống nhau nhanh nhất. Chuỗi đúng nhân thưởng cực đã!',
    icon: '🧊',
    gradient: 'from-cyan-500/25 via-teal-600/20 to-blue-900/45',
    accent: '#22D3EE',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D WebGL', 'Trí tuệ', '3 Cấp độ'],
    category: 'brain',
  },
  {
    id: 'caro',
    title: 'Cờ Caro 3D',
    subtitle: 'Gomoku 15×15 3D/2D • 2 Người / Bot AI',
    description: 'Đấu trí 5 quân trên bàn cờ 3D phát sáng với hiệu ứng thả quân nổi khối & tia laser chiến thắng.',
    icon: '⭕',
    gradient: 'from-cyan-500/25 via-blue-600/20 to-indigo-900/40',
    accent: '#00F0FF',
    minPlayers: 2,
    maxPlayers: 2,
    tags: ['3D / 2D', 'Online 1v1', 'Có Bot AI'],
    category: 'brain',
  },
  {
    id: 'snake',
    title: 'Đấu Trường Rắn 3D',
    subtitle: 'Multiplayer 2–4 Người • Arena 3D Neon',
    description: 'Điều khiển rắn neon 3D ăn tinh thể năng lượng & cắt đầu đối thủ trong đấu trường trực tuyến.',
    icon: '🐍',
    gradient: 'from-emerald-500/25 via-teal-600/20 to-cyan-900/40',
    accent: '#22C55E',
    minPlayers: 1,
    maxPlayers: 4,
    tags: ['3D / 2D', 'Online 4P', 'Lưu kỷ lục'],
    category: 'action',
  },
  {
    id: 'quiz',
    title: 'Đố Vui Tốc Độ 3D',
    subtitle: 'Quiz Arena 3D • Tối đa 8 Người',
    description: 'Sân khấu 3D đổi màu theo kết quả, 24 câu hỏi đa chủ đề & thưởng chuỗi combo trả lời nhanh!',
    icon: '🧠',
    gradient: 'from-violet-500/25 via-purple-600/20 to-fuchsia-900/40',
    accent: '#A855F7',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['3D Stage', 'Online 8P', 'Combo'],
    category: 'brain',
  },
];

export const HTML5_TEMPLATES = [
  {
    id: 'meteor-dodge',
    name: 'Né Thiên Thạch (Cloud Save SDK)',
    icon: '☄️',
    accent: '#00F0FF',
    description: 'Di chuyển phi thuyền né mưa thiên thạch, tự lưu kỷ lục lên tài khoản Google.',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: #070B16; color: #fff; font-family: system-ui, sans-serif; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
  #hud { position: fixed; top: 12px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-weight: 800; pointer-events: none; font-size: 14px; }
  #ov { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(7,11,22,.82); text-align: center; padding: 20px; }
  button { margin-top: 16px; padding: 14px 30px; border: none; border-radius: 14px; font-weight: 800; font-size: 16px; background: linear-gradient(135deg,#00F0FF,#7C3AED); color: #fff; cursor: pointer; }
</style>
</head>
<body>
<div id="hud"><span>ĐIỂM: <b id="s">0</b></span><span>KỶ LỤC: <b id="best">0</b></span></div>
<div id="ov">
  <h1 style="color:#00F0FF;font-size:26px">☄️ NÉ THIÊN THẠCH</h1>
  <p id="m" style="color:#cbd5e1;margin-top:8px">Chạm & kéo ngang màn hình để né thiên thạch đỏ và ăn sao vàng!</p>
  <button id="b">BẮT ĐẦU</button>
</div>
<canvas id="c"></canvas>
<script>
const c = document.getElementById('c'), ctx = c.getContext('2d');
const sEl = document.getElementById('s'), bestEl = document.getElementById('best'), ov = document.getElementById('ov'), m = document.getElementById('m'), b = document.getElementById('b');
let W = 360, H = 640, px = 180, score = 0, best = 0, alive = false, items = [], t = 0;
function rs() { W = innerWidth; H = innerHeight; c.width = W; c.height = H; px = W / 2; }
addEventListener('resize', rs); rs();
window.PlayForge?.loadProgress().then(saved => {
  if (saved?.best) { best = saved.best; bestEl.textContent = best; }
});
addEventListener('pointermove', e => { if (alive) px = Math.max(24, Math.min(W - 24, e.clientX)); });
addEventListener('pointerdown', e => { if (alive) px = Math.max(24, Math.min(W - 24, e.clientX)); });
b.onclick = () => { score = 0; t = 0; items = []; alive = true; sEl.textContent = 0; ov.style.display = 'none'; };
(function loop() {
  requestAnimationFrame(loop);
  ctx.fillStyle = '#070B16'; ctx.fillRect(0, 0, W, H);
  if (alive) {
    t++;
    const mult = 1 + Math.min(2.5, t / 900);
    if (t % 22 === 0) items.push({ x: 20 + Math.random() * (W - 40), y: -20, vy: (3 + Math.random() * 2.5) * mult, star: Math.random() < 0.3 });
    if (t % 12 === 0) { score += 5; sEl.textContent = score; window.PlayForge?.reportLiveScore(score); }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]; it.y += it.vy;
      if (Math.hypot(it.x - px, it.y - (H - 80)) < 28) {
        if (it.star) { score += 50; sEl.textContent = score; items.splice(i, 1); continue; }
        alive = false;
        if (score > best) { best = score; bestEl.textContent = best; }
        window.PlayForge?.saveProgress({ best }, 'Kỷ lục: ' + best + ' điểm');
        window.PlayForge?.submitScore(score);
        m.textContent = 'Va chạm! Bạn đạt ' + score + ' điểm (Đã lưu tiến trình).';
        b.textContent = 'CHƠI LẠI'; ov.style.display = 'flex';
      }
      if (it.y > H + 30) items.splice(i, 1);
    }
  }
  for (const it of items) {
    ctx.fillStyle = it.star ? '#FACC15' : '#F43F5E';
    ctx.beginPath(); ctx.arc(it.x, it.y, it.star ? 11 : 14, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#00F0FF';
  ctx.beginPath(); ctx.moveTo(px, H - 98); ctx.lineTo(px - 18, H - 64); ctx.lineTo(px + 18, H - 64); ctx.closePath(); ctx.fill();
})();
</script>
</body>
</html>`
  },
  {
    id: 'multiplayer-clicker',
    name: 'Đua Bấm Năng Lượng (Online + Save)',
    icon: '⚡',
    accent: '#22C55E',
    description: 'Tận dụng PlayForge.saveProgress(), loadProgress() và sendEvent() cho phòng Online!',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  body { width: 100vw; height: 100vh; background: radial-gradient(circle,#172554,#090B14); color: #fff; font-family: system-ui,sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 20px; text-align: center; }
  #orb { width: 170px; height: 170px; border-radius: 50%; border: 4px solid #00F0FF; background: radial-gradient(circle at 35% 35%,#38BDF8,#7C3AED); box-shadow: 0 0 45px rgba(0,240,255,.5); font-size: 46px; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .06s; }
  #orb:active { transform: scale(.9); }
  #feed { font-size: 13px; color: #94A3B8; min-height: 22px; }
  #save { padding: 10px 22px; border-radius: 12px; border: 1px solid #22C55E; background: rgba(34,197,94,.2); color: #4ADE80; font-weight: 800; cursor: pointer; }
</style>
</head>
<body>
  <h2 style="color:#00F0FF">⚡ SẠC LÕI NĂNG LƯỢNG</h2>
  <div style="font-size:44px;font-weight:900" id="sc">0</div>
  <div id="orb">⚡</div>
  <div id="feed">Đang tải tiến trình đã lưu...</div>
  <button id="save">💾 LƯU TIẾN TRÌNH & ĐIỂM</button>
<script>
let score = 0;
const sc = document.getElementById('sc');
const feed = document.getElementById('feed');
window.PlayForge?.loadProgress().then(saved => {
  if (saved?.score) {
    score = saved.score;
    sc.textContent = score;
    feed.textContent = '☁️ Đã khôi phục ' + score + ' năng lượng từ tài khoản của bạn!';
  } else {
    feed.textContent = 'Chạm liên tục để tích năng lượng & lưu tự động!';
  }
});
document.getElementById('orb').addEventListener('pointerdown', () => {
  score += 10;
  sc.textContent = score;
  window.PlayForge?.reportLiveScore(score);
  if (score % 100 === 0) {
    window.PlayForge?.saveProgress({ score }, 'Đang có ' + score + ' năng lượng');
    window.PlayForge?.sendEvent({ type: 'burst', score });
  }
});
document.getElementById('save').addEventListener('click', () => {
  if (score > 0) {
    window.PlayForge?.saveProgress({ score }, 'Đang có ' + score + ' năng lượng');
    window.PlayForge?.submitScore(score);
    feed.textContent = '✅ Đã lưu ' + score + ' điểm vào quá trình chơi!';
  }
});
window.PlayForge?.onEvent((ev) => {
  if (ev?.data?.type === 'burst') {
    feed.textContent = '🔥 Một người chơi trong phòng vừa đạt mốc ' + ev.data.score + ' điểm!';
  }
});
</script>
</body>
</html>`
  },
  {
    id: 'cube-world-3d',
    name: 'Vũ Trụ Khối 3D (Three.js SDK)',
    icon: '🧊',
    accent: '#A855F7',
    description: 'Mẫu game 3D WebGL thật dùng Three.js — chạm khối phát sáng để ghi điểm & lưu Cloud!',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: #070B16; font-family: system-ui,sans-serif; color: #fff; }
  #hud { position: fixed; top: 14px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-weight: 800; z-index: 5; pointer-events: none; }
  .pill { background: rgba(15,23,42,.8); border: 1px solid rgba(168,85,247,.45); padding: 7px 14px; border-radius: 999px; font-size: 13px; }
</style>
<script src="https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.min.js"></script>
</head>
<body>
<div id="hud">
  <div class="pill">🧊 ĐIỂM: <span id="sc">0</span></div>
  <div class="pill">KỶ LỤC: <span id="best">0</span></div>
</div>
<script>
let score = 0, best = 0;
const scEl = document.getElementById('sc');
const bestEl = document.getElementById('best');
window.PlayForge?.loadProgress().then(s => { if (s?.best) { best = s.best; bestEl.textContent = best; } });

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 60);
camera.position.set(0, 1.5, 6);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x070b16);
document.body.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const pt = new THREE.PointLight(0x00f0ff, 14, 24);
pt.position.set(4, 4, 5);
scene.add(pt);

const cubes = [];
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.65, 0),
    new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(i / 6, 0.85, 0.55), metalness: 0.4, roughness: 0.25 })
  );
  m.position.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 1.5);
  scene.add(m); cubes.push(m);
}

const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
addEventListener('pointerdown', (e) => {
  ptr.x = (e.clientX / innerWidth) * 2 - 1;
  ptr.y = -(e.clientY / innerHeight) * 2 + 1;
  ray.setFromCamera(ptr, camera);
  const hits = ray.intersectObjects(cubes);
  if (hits.length) {
    const obj = hits[0].object;
    score += 20;
    scEl.textContent = score;
    window.PlayForge?.reportLiveScore(score);
    if (score > best) { best = score; bestEl.textContent = best; window.PlayForge?.saveProgress({ best }, 'Kỷ lục 3D: ' + best); }
    window.PlayForge?.submitScore(score);
    obj.position.set((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 1.5);
  }
});
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
(function anim() {
  requestAnimationFrame(anim);
  cubes.forEach((c, idx) => { c.rotation.x += 0.02; c.rotation.y += 0.025 + idx * 0.002; });
  renderer.render(scene, camera);
})();
</script>
</body>
</html>`
  },
  {
    id: 'bubble-pop',
    name: 'Bắn Bong Bóng Neon (Save SDK)',
    icon: '🎯',
    accent: '#38BDF8',
    description: 'Chạm nhanh các bong bóng năng lượng phát sáng trước khi biến mất & lưu kỷ lục Cloud!',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: #070B16; color: #fff; font-family: system-ui,sans-serif; }
  #hud { position: fixed; top: 12px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-weight: 800; z-index: 5; pointer-events: none; font-size: 14px; }
  .bubble { position: fixed; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-weight: 900; box-shadow: 0 0 24px currentColor; transition: transform .08s; }
  .bubble:active { transform: scale(.8); }
</style>
</head>
<body>
<div id="hud"><span>🎯 ĐIỂM: <b id="s">0</b></span><span>KỶ LỤC: <b id="best">0</b></span><span>⏱ <b id="tm">30</b>s</span></div>
<script>
let score = 0, best = 0, timeLeft = 30;
const sEl = document.getElementById('s'), bestEl = document.getElementById('best'), tmEl = document.getElementById('tm');
window.PlayForge?.loadProgress().then(d => { if (d?.best) { best = d.best; bestEl.textContent = best; } });
function spawn() {
  if (timeLeft <= 0) return;
  const el = document.createElement('div');
  const size = 50 + Math.random() * 28;
  const gold = Math.random() < 0.25;
  el.className = 'bubble';
  el.style.width = el.style.height = size + 'px';
  el.style.left = (16 + Math.random() * (innerWidth - size - 32)) + 'px';
  el.style.top = (64 + Math.random() * (innerHeight - size - 90)) + 'px';
  el.style.color = gold ? '#FACC15' : '#00F0FF';
  el.style.background = gold ? 'rgba(250,204,21,.22)' : 'rgba(0,240,255,.2)';
  el.style.border = '2px solid ' + (gold ? '#FACC15' : '#00F0FF');
  el.textContent = gold ? '+30' : '+10';
  el.onpointerdown = () => {
    score += gold ? 30 : 10;
    sEl.textContent = score;
    window.PlayForge?.reportLiveScore(score);
    if (score > best) { best = score; bestEl.textContent = best; }
    el.remove();
  };
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}
const sp = setInterval(spawn, 520);
const cd = setInterval(() => {
  timeLeft--; tmEl.textContent = timeLeft;
  if (timeLeft <= 0) {
    clearInterval(sp); clearInterval(cd);
    window.PlayForge?.saveProgress({ best }, 'Kỷ lục bóng: ' + best);
    window.PlayForge?.submitScore(score);
    alert('Hết giờ! Bạn đạt ' + score + ' điểm!');
  }
}, 1000);
</script>
</body>
</html>`
  }
];

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getServerUrl();
  const token = getAuthToken();
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi kết nối (${res.status})`);
  }
  return data as T;
}

export async function fetchHealth(customBase?: string): Promise<ServerHealth> {
  const base = (customBase || getServerUrl()).replace(/\/+$/, '');
  const res = await fetch(`${base}/api/health`);
  if (!res.ok) throw new Error('Server không phản hồi');
  return res.json();
}

// ==================== GOOGLE AUTH & CLOUD SAVE API ====================

export async function fetchAuthConfig(): Promise<AuthConfig> {
  return request<AuthConfig>('/api/auth/config');
}

export async function fetchCurrentAccount(): Promise<{
  user: PlayerProfile;
  progress: UserProgressStore;
}> {
  return request('/api/auth/me');
}

export async function quickGoogleSignIn(payload: {
  email: string;
  name?: string;
  avatar?: string;
}): Promise<{ token: string; user: PlayerProfile; progress: UserProgressStore }> {
  return request('/api/auth/google/quick', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCloudProfile(payload: {
  name?: string;
  avatar?: string;
}): Promise<{ user: PlayerProfile }> {
  return request('/api/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function saveCloudProgress(
  gameId: string,
  payload: SaveProgressPayload
): Promise<{ user: PlayerProfile; progress: UserProgressStore }> {
  return request(`/api/progress/${encodeURIComponent(gameId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function clearCloudCheckpoint(
  gameId: string
): Promise<{ ok: boolean; progress: UserProgressStore }> {
  return request(`/api/progress/${encodeURIComponent(gameId)}/checkpoint`, {
    method: 'DELETE',
  });
}

export async function mergeLocalProgressToCloud(
  localStore: UserProgressStore
): Promise<{ user: PlayerProfile; progress: UserProgressStore }> {
  return request('/api/progress/merge', {
    method: 'POST',
    body: JSON.stringify(localStore),
  });
}

// ==================== GAMES & LEADERBOARD ====================

export async function fetchCustomGames(): Promise<CustomGame[]> {
  const data = await request<{ games: CustomGame[] }>('/api/games');
  return data.games || [];
}

export async function publishCustomGame(payload: Partial<CustomGame>): Promise<CustomGame> {
  const data = await request<{ game: CustomGame }>('/api/games', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.game;
}

export async function editCustomGame(id: string, payload: Partial<CustomGame>): Promise<CustomGame> {
  const data = await request<{ game: CustomGame }>(`/api/games/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.game;
}

export async function removeCustomGame(id: string): Promise<void> {
  await request(`/api/games/${id}`, { method: 'DELETE' });
}

export async function recordGamePlay(id: string): Promise<void> {
  await request(`/api/games/${id}/play`, { method: 'POST' }).catch(() => {});
}

export async function likeCustomGame(id: string): Promise<CustomGame> {
  const data = await request<{ game: CustomGame }>(`/api/games/${id}/like`, {
    method: 'POST',
  });
  return data.game;
}

export async function fetchLeaderboard(gameId = 'all'): Promise<LeaderboardEntry[]> {
  const data = await request<{ entries: LeaderboardEntry[] }>(
    `/api/leaderboard?gameId=${encodeURIComponent(gameId)}`
  );
  return data.entries || [];
}

export async function postScore(payload: {
  gameId: string;
  gameName: string;
  playerName: string;
  avatar: string;
  score: number;
}): Promise<LeaderboardEntry> {
  const data = await request<{ entry: LeaderboardEntry }>('/api/leaderboard', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.entry;
}
