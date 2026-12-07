// Seal ids are the raw class indices of the YOLOX model.
const SEALS = {
  0:  { vi: 'Tý',  en: 'Rat',    kanji: '子', key: 'KeyQ' },
  1:  { vi: 'Sửu', en: 'Ox',     kanji: '丑', key: 'KeyW' },
  2:  { vi: 'Dần', en: 'Tiger',  kanji: '寅', key: 'KeyE' },
  3:  { vi: 'Mão', en: 'Hare',   kanji: '卯', key: 'KeyR' },
  4:  { vi: 'Thìn', en: 'Dragon', kanji: '辰', key: 'KeyT' },
  5:  { vi: 'Tỵ',  en: 'Snake',  kanji: '巳', key: 'KeyY' },
  6:  { vi: 'Ngọ', en: 'Horse',  kanji: '午', key: 'KeyU' },
  7:  { vi: 'Mùi', en: 'Ram',    kanji: '未', key: 'KeyI' },
  8:  { vi: 'Thân', en: 'Monkey', kanji: '申', key: 'KeyO' },
  9:  { vi: 'Dậu', en: 'Bird',   kanji: '酉', key: 'KeyP' },
  10: { vi: 'Tuất', en: 'Dog',    kanji: '戌', key: 'BracketLeft' },
  11: { vi: 'Hợi', en: 'Boar',   kanji: '亥', key: 'BracketRight' },
  12: { vi: 'Hợp chưởng', en: 'Clap', kanji: '合', key: 'KeyG' },
  14: { vi: 'Nhâm', en: 'Mizunoe', kanji: '壬', key: 'KeyN' },
};

const JUTSU = [
  { id: 'fire',    name: 'Hỏa Cầu',        seq: [5, 7, 2],     color: '#ff6a1a', desc: 'Cầu lửa nổ lan' },
  { id: 'water',   name: 'Thủy Long',      seq: [4, 1, 3],     color: '#2fb6ff', desc: 'Xuyên thẳng, đẩy lùi' },
  { id: 'thunder', name: 'Lôi Điểu',       seq: [1, 3, 8],     color: '#c8a8ff', desc: 'Sét nảy 4 quái, choáng' },
  { id: 'wind',    name: 'Phong Nhận',     seq: [11, 10, 9],   color: '#7dffc0', desc: '3 lưỡi gió' },
  { id: 'shield',  name: 'Kết Giới',       seq: [12],          color: '#ffe27a', desc: 'Khiên 4s, hồi máu', cooldown: 12 },
  { id: 'ult',     name: 'Thiên Hỏa Long', seq: [0, 6, 5, 4],  color: '#ff2d55', desc: 'Tuyệt kỹ: đầy chakra', ult: true },
];

// Monster archetypes
const MONSTERS = {
  imp:   { name: 'Quỷ Lùn',   hp: 60,  speed: 1.7, dmg: 8,  atkEvery: 1.6, score: 100, scale: 1.0, kind: 'melee' },
  bat:   { name: 'Dơi Lửa',   hp: 34,  speed: 2.8, dmg: 5,  atkEvery: 1.1, score: 80,  scale: 0.9, kind: 'flyer' },
  ghost: { name: 'Hồn Ma',    hp: 55,  speed: 1.4, dmg: 7,  atkEvery: 3.2, score: 150, scale: 1.0, kind: 'ranged', holdAt: 10 },
  brute: { name: 'Giáp Quỷ',  hp: 170, speed: 0.95, dmg: 15, atkEvery: 2.2, score: 300, scale: 1.0, kind: 'melee' },
  boss:  { name: 'Đại Quỷ Vương', hp: 1100, speed: 0.6, dmg: 24, atkEvery: 4.2, score: 3000, scale: 1.0, kind: 'boss' },
};

// Each wave: list of [type, count, interval seconds]
const WAVES = [
  { title: 'Đợt 1', groups: [['imp', 3, 3.2]] },
  { title: 'Đợt 2', groups: [['imp', 4, 2.4], ['bat', 3, 3]] },
  { title: 'Đợt 3', groups: [['imp', 4, 2.2], ['ghost', 2, 5], ['bat', 3, 2.5]] },
  { title: 'Đợt 4', groups: [['brute', 2, 7], ['imp', 5, 1.8], ['bat', 4, 2.2]] },
  { title: 'Đợt 5', groups: [['brute', 3, 5], ['ghost', 3, 4], ['imp', 6, 1.5], ['bat', 5, 1.8]] },
  { title: 'Boss', boss: true, groups: [['boss', 1, 0], ['imp', 3, 4]] },
];
