// Dark colors provide readable white text; accents guide future illustrations.
const definitions = [
  ['deer', 'Deer', '小鹿', '🦌', '#9A602E', '#70411D', 'flower crown, pink and cream'],
  ['fox', 'Fox', '狐狸', '🦊', '#506E96', '#394F70', 'blue-grey beret'],
  ['squirrel', 'Squirrel', '松鼠', '🐿️', '#A63E67', '#782A49', 'pink neckerchief'],
  ['rabbit', 'Rabbit', '兔子', '🐰', '#806000', '#594200', 'yellow collar'],
  ['bird', 'Bird', '山雀', '🐦', '#176CA3', '#104D76', 'blue plumage'],
];
export const CHARACTERS = definitions.map(([id, name, zh, emoji, color, colorDark, description]) => ({
  id, name, zh, teamName: `Team ${name}`, emoji, color, colorDark, description,
  art: Object.fromEntries(['portrait', 'badge', 'happy', 'sad'].map(pose => [pose, `art/characters/${id}_${pose}.png`])),
}));
export const characterById = id => CHARACTERS.find(c => c.id === id);
export const characterTeam = c => ({ ...c, name: c.teamName });
