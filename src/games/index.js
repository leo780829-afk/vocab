import { startBuzzer } from './buzzer.js';
import { startTug } from './tug.js';
import { startRace } from './race.js';
import { startMemory } from './memory.js';
import { startMole } from './mole.js';
import { startBingo } from './bingo.js';
import { startBomb } from './bomb.js';
import { startSpelling } from './spelling.js';
import { startFlashcards } from './flashcards.js';
import { startQuiz } from './quiz.js';

const timerOpt = (def = 20) => ({
  key: 'timer',
  label: '每題秒數',
  choices: [
    { v: 0, label: '不限時' },
    { v: 10, label: '10 秒' },
    { v: 15, label: '15 秒' },
    { v: 20, label: '20 秒' },
    { v: 30, label: '30 秒' },
  ],
  default: def,
});
const roundsOpt = (def = 10, list = [5, 10, 15, 20]) => ({
  key: 'rounds',
  label: '題數',
  choices: list.map((v) => ({ v, label: `${v} 題` })),
  default: def,
});

export const MODES = [
  {
    id: 'buzzer',
    name: '分隊搶答',
    icon: '🔔',
    color: '#FF5A5F',
    desc: '各隊搶按自己的大按鈕，先答對的隊伍得分！',
    teams: { min: 2, max: 4, def: 3 },
    usesTypes: true,
    allowAudio: true,
    options: [
      roundsOpt(10),
      timerOpt(20),
      {
        key: 'answerMode',
        label: '作答方式',
        choices: [
          { v: 'tap', label: '點選答案' },
          { v: 'judge', label: '口頭回答・老師判定' },
        ],
        default: 'tap',
      },
    ],
    start: startBuzzer,
  },
  {
    id: 'tug',
    name: '拔河大賽',
    icon: '🪢',
    color: '#FF7F11',
    desc: '兩隊在左右半邊同時作答，答對就把繩子拉過來！',
    teams: { min: 2, max: 2, def: 2 },
    usesTypes: true,
    allowAudio: false,
    options: [
      {
        key: 'steps',
        label: '拉到底需要',
        choices: [
          { v: 5, label: '5 步' },
          { v: 7, label: '7 步' },
          { v: 10, label: '10 步' },
        ],
        default: 7,
      },
      {
        key: 'time',
        label: '比賽時間',
        choices: [
          { v: 60, label: '1 分鐘' },
          { v: 90, label: '1.5 分鐘' },
          { v: 120, label: '2 分鐘' },
          { v: 180, label: '3 分鐘' },
        ],
        default: 120,
      },
    ],
    start: startTug,
  },
  {
    id: 'race',
    name: '分組競速',
    icon: '🏁',
    color: '#3A86FF',
    desc: '2–4 位同學在各自的區域同時作答，先到終點的贏！',
    teams: { min: 2, max: 4, def: 4, label: '參賽人數' },
    usesTypes: true,
    allowAudio: false,
    options: [
      {
        key: 'target',
        label: '終點題數',
        choices: [
          { v: 5, label: '5 題' },
          { v: 8, label: '8 題' },
          { v: 10, label: '10 題' },
          { v: 15, label: '15 題' },
        ],
        default: 8,
      },
      {
        key: 'time',
        label: '時間上限',
        choices: [
          { v: 60, label: '1 分鐘' },
          { v: 120, label: '2 分鐘' },
          { v: 180, label: '3 分鐘' },
        ],
        default: 120,
      },
    ],
    start: startRace,
  },
  {
    id: 'memory',
    name: '翻牌配對',
    icon: '🃏',
    color: '#8E5CF7',
    desc: '翻兩張牌，把圖片或中文和英文配成一對！',
    teams: { min: 1, max: 4, def: 2 },
    usesTypes: false,
    options: [
      {
        key: 'pairs',
        label: '幾對牌',
        choices: [
          { v: 6, label: '6 對' },
          { v: 8, label: '8 對' },
          { v: 10, label: '10 對' },
          { v: 12, label: '12 對' },
        ],
        default: 8,
      },
      {
        key: 'pairType',
        label: '配對方式',
        choices: [
          { v: 'pic', label: '圖片 ↔ 英文' },
          { v: 'zh', label: '中文 ↔ 英文' },
          { v: 'mix', label: '混合' },
        ],
        default: 'pic',
      },
    ],
    start: startMemory,
  },
  {
    id: 'mole',
    name: '打地鼠',
    icon: '🔨',
    color: '#A0522D',
    desc: '聽單字，打中舉著正確答案的地鼠！',
    teams: { min: 1, max: 2, def: 2 },
    usesTypes: false,
    options: [
      roundsOpt(10),
      {
        key: 'label',
        label: '地鼠舉著',
        choices: [
          { v: 'auto', label: '依年級自動' },
          { v: 'pic', label: '圖片' },
          { v: 'en', label: '英文單字' },
        ],
        default: 'auto',
      },
      {
        key: 'prompt',
        label: '題目',
        choices: [
          { v: 'listen', label: '聽發音' },
          { v: 'zh', label: '看中文' },
        ],
        default: 'listen',
      },
      {
        key: 'speed',
        label: '地鼠速度',
        choices: [
          { v: 'slow', label: '慢' },
          { v: 'normal', label: '中' },
          { v: 'fast', label: '快' },
        ],
        default: 'normal',
      },
    ],
    start: startMole,
  },
  {
    id: 'bingo',
    name: '單字賓果',
    icon: '🎱',
    color: '#22B573',
    desc: '每隊一張賓果卡，聽到單字就蓋章，先連線的贏！',
    teams: { min: 2, max: 4, def: 2 },
    usesTypes: false,
    options: [
      {
        key: 'size',
        label: '賓果卡',
        choices: [
          { v: 3, label: '3 × 3' },
          { v: 4, label: '4 × 4' },
          { v: 5, label: '5 × 5' },
        ],
        default: 4,
      },
      {
        key: 'lines',
        label: '獲勝條件',
        choices: [
          { v: 1, label: '1 條線' },
          { v: 2, label: '2 條線' },
          { v: 3, label: '3 條線' },
        ],
        default: 2,
      },
      {
        key: 'cell',
        label: '格子顯示',
        choices: [
          { v: 'auto', label: '依年級自動' },
          { v: 'pic', label: '圖片' },
          { v: 'en', label: '英文' },
          { v: 'zh', label: '中文' },
        ],
        default: 'auto',
      },
      {
        key: 'auto',
        label: '叫字方式',
        choices: [
          { v: 0, label: '老師按「下一個」' },
          { v: 8, label: '每 8 秒自動' },
          { v: 12, label: '每 12 秒自動' },
        ],
        default: 0,
      },
    ],
    start: startBingo,
  },
  {
    id: 'bomb',
    name: '炸彈傳遞',
    icon: '💣',
    color: '#E63946',
    desc: '答對才能把炸彈傳給下一隊，別讓它在你手上爆炸！',
    teams: { min: 2, max: 4, def: 4 },
    usesTypes: true,
    allowAudio: true,
    options: [
      {
        key: 'bombs',
        label: '炸彈數量（回合）',
        choices: [
          { v: 3, label: '3 顆' },
          { v: 5, label: '5 顆' },
          { v: 8, label: '8 顆' },
        ],
        default: 5,
      },
      {
        key: 'fuse',
        label: '引信長度',
        choices: [
          { v: 'short', label: '短 (15–30 秒)' },
          { v: 'normal', label: '中 (25–45 秒)' },
          { v: 'long', label: '長 (40–70 秒)' },
        ],
        default: 'normal',
      },
    ],
    start: startBomb,
  },
  {
    id: 'spelling',
    name: '拼字挑戰',
    icon: '🔤',
    color: '#00A6A6',
    desc: '用字母方塊拼出單字，拼錯會飛走一顆氣球！（建議三年級以上）',
    teams: { min: 1, max: 4, def: 2 },
    usesTypes: false,
    minGradeHint: 3,
    options: [
      roundsOpt(10, [5, 8, 10, 15]),
      {
        key: 'style',
        label: '玩法',
        choices: [
          { v: 'tiles', label: '字母方塊（照順序）' },
          { v: 'keyboard', label: '猜字母（26 個字母）' },
        ],
        default: 'tiles',
      },
      {
        key: 'lives',
        label: '氣球（生命）',
        choices: [
          { v: 3, label: '3 顆' },
          { v: 5, label: '5 顆' },
          { v: 7, label: '7 顆' },
        ],
        default: 5,
      },
      {
        key: 'hint',
        label: '提示',
        choices: [
          { v: 'none', label: '無' },
          { v: 'first', label: '給第一個字母' },
        ],
        default: 'none',
      },
    ],
    start: startSpelling,
  },
  {
    id: 'flashcards',
    name: '單字閃卡',
    icon: '📇',
    color: '#0D2543',
    desc: '老師上課教單字用：大圖卡、發音、例句，一張一張翻。',
    teams: null,
    usesTypes: false,
    options: [
      {
        key: 'front',
        label: '正面顯示',
        choices: [
          { v: 'pic', label: '圖片' },
          { v: 'en', label: '英文' },
          { v: 'zh', label: '中文' },
        ],
        default: 'pic',
      },
      {
        key: 'autoplay',
        label: '自動播放',
        choices: [
          { v: 0, label: '關閉' },
          { v: 4, label: '每 4 秒' },
          { v: 7, label: '每 7 秒' },
        ],
        default: 0,
      },
    ],
    start: startFlashcards,
  },
  {
    id: 'quiz',
    name: '全班快問快答',
    icon: '⚡',
    color: '#FFB000',
    desc: '全班一起作答的快速測驗，也用來複習上次答錯的字。',
    teams: null,
    usesTypes: true,
    allowAudio: true,
    options: [roundsOpt(10), timerOpt(15)],
    start: startQuiz,
  },
];

export const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m]));
