// Themes follow 108 課綱英語文 附錄五「表三 依主題、詞性分類」(37 categories), merged into
// classroom-friendly groups. `cats` lists the official category numbers.
export const THEMES = [
  { key: 'animals', name: '動物', icon: '🐶', cats: [26] },
  { key: 'food', name: '食物飲料', icon: '🍔', cats: [10, 11] },
  { key: 'colors', name: '顏色', icon: '🎨', cats: [13] },
  { key: 'numbers', name: '數字數量', icon: '🔢', cats: [7] },
  { key: 'family', name: '家庭', icon: '👨‍👩‍👧', cats: [6] },
  { key: 'people', name: '人物稱謂', icon: '🧒', cats: [1, 5] },
  { key: 'body', name: '身體部位', icon: '👀', cats: [3] },
  { key: 'health', name: '健康', icon: '🩺', cats: [4] },
  { key: 'looks', name: '外表個性', icon: '😊', cats: [2] },
  { key: 'clothes', name: '衣物配件', icon: '👕', cats: [12] },
  { key: 'school', name: '學校', icon: '🏫', cats: [16] },
  { key: 'home', name: '居家生活', icon: '🏠', cats: [15] },
  { key: 'places', name: '地點方位', icon: '🗺️', cats: [17] },
  { key: 'transport', name: '交通工具', icon: '🚌', cats: [18] },
  { key: 'nature', name: '天氣自然', icon: '⛅', cats: [24, 25] },
  { key: 'time', name: '時間日期', icon: '⏰', cats: [8] },
  { key: 'jobs', name: '職業', icon: '🧑‍🚒', cats: [23] },
  { key: 'sports', name: '運動休閒', icon: '⚽', cats: [14] },
  { key: 'holidays', name: '節慶假日', icon: '🎉', cats: [22] },
  { key: 'money', name: '金錢購物', icon: '💰', cats: [9] },
  { key: 'shapes', name: '形狀大小', icon: '🔺', cats: [19] },
  { key: 'countries', name: '國家語言', icon: '🌏', cats: [20, 21] },
  { key: 'verbs', name: '動作動詞', icon: '🏃', cats: [35] },
  { key: 'adjectives', name: '形容詞', icon: '✨', cats: [36] },
  { key: 'nouns', name: '其他名詞', icon: '📦', cats: [34] },
  { key: 'adverbs', name: '副詞', icon: '➡️', cats: [37] },
  { key: 'grammar', name: '文法功能字', icon: '🔤', cats: [27, 28, 29, 30, 31, 32, 33] },
];

export const THEME_BY_KEY = Object.fromEntries(THEMES.map((t) => [t.key, t]));

export const POS_ZH = {
  'n.': '名詞',
  'v.': '動詞',
  'adj.': '形容詞',
  'adv.': '副詞',
  'prep.': '介系詞',
  'pron.': '代名詞',
  'conj.': '連接詞',
  'interj.': '感嘆詞',
  'art.': '冠詞',
  'num.': '數詞',
  'aux.': '助動詞',
};

export const GRADE_NAMES = ['', '一年級', '二年級', '三年級', '四年級', '五年級', '六年級'];
