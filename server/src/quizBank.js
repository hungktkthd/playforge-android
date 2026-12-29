export const QUIZ_BANK = [
  {
    id: 'q1',
    question: 'Trong cờ Caro (Gomoku) chuẩn, cần xếp liên tiếp bao nhiêu quân cùng loại để chiến thắng?',
    options: ['3 quân', '4 quân', '5 quân', '6 quân'],
    answer: 2,
    category: 'Game'
  },
  {
    id: 'q2',
    question: 'Hệ điều hành Android sử dụng nhân (kernel) nào làm nền tảng?',
    options: ['Windows NT', 'Linux', 'Darwin', 'FreeBSD'],
    answer: 1,
    category: 'Công nghệ'
  },
  {
    id: 'q3',
    question: 'Đỉnh núi cao nhất Việt Nam và được mệnh danh là "Nóc nhà Đông Dương" là gì?',
    options: ['Bạch Mộc Lương Tử', 'Fansipan', 'Pu Ta Leng', 'Ngọc Linh'],
    answer: 1,
    category: 'Địa lý'
  },
  {
    id: 'q4',
    question: 'Trong lập trình Web, API nào dùng để vẽ đồ họa 2D/3D trực tiếp cho game HTML5?',
    options: ['Canvas / WebGL', 'LocalStorage', 'Fetch API', 'Clipboard API'],
    answer: 0,
    category: 'Công nghệ'
  },
  {
    id: 'q5',
    question: 'Hành tinh nào lớn nhất trong Hệ Mặt Trời?',
    options: ['Sao Thổ', 'Sao Hỏa', 'Sao Mộc', 'Sao Hải Vương'],
    answer: 2,
    category: 'Khoa học'
  },
  {
    id: 'q6',
    question: 'Trong trò chơi Rắn Săn Mồi kinh điển, điều gì xảy ra mỗi khi rắn ăn được mồi?',
    options: ['Rắn ngắn lại', 'Rắn dài thêm và tăng điểm', 'Rắn đổi sang màu trắng', 'Màn hình xoay ngược'],
    answer: 1,
    category: 'Game'
  },
  {
    id: 'q7',
    question: 'Giao thức nào giúp gửi nhận dữ liệu 2 chiều thời gian thực (Realtime) cho game Online?',
    options: ['SMTP', 'WebSocket', 'FTP', 'IMAP'],
    answer: 1,
    category: 'Công nghệ'
  },
  {
    id: 'q8',
    question: 'Tốc độ khung hình tiêu chuẩn giúp game hành động hiển thị mượt mà trên điện thoại là bao nhiêu?',
    options: ['12 FPS', '24 FPS', '60 FPS', '5 FPS'],
    answer: 2,
    category: 'Game'
  },
  {
    id: 'q9',
    question: 'Thủ đô của Nhật Bản là thành phố nào?',
    options: ['Osaka', 'Kyoto', 'Tokyo', 'Nagoya'],
    answer: 2,
    category: 'Địa lý'
  },
  {
    id: 'q10',
    question: 'Định dạng tệp cài đặt ứng dụng phổ biến nhất trên điện thoại Android là gì?',
    options: ['.EXE', '.DMG', '.APK', '.ISO'],
    answer: 2,
    category: 'Công nghệ'
  },
  {
    id: 'q11',
    question: 'Trong hóa học, ký hiệu "Au" đại diện cho nguyên tố nào?',
    options: ['Bạc', 'Vàng', 'Nhôm', 'Đồng'],
    answer: 1,
    category: 'Khoa học'
  },
  {
    id: 'q12',
    question: 'FPS trong thuật ngữ chơi game có thể mang hai nghĩa phổ biến nào?',
    options: [
      'Khung hình/giây & Bắn súng góc nhìn thứ nhất',
      'File hệ thống & Bộ nhớ nhanh',
      'Độ phân giải & Tần số mạng',
      'Tốc độ mạng & Độ trễ ping'
    ],
    answer: 0,
    category: 'Game'
  }
];

export function pickRandomQuestions(count = 6) {
  const copy = [...QUIZ_BANK];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}
