// Dark colors provide readable white text; accents guide future illustrations.
const definitions = [
  ['deer', 'Deer', '小鹿', '🦌', '#9A602E', '#70411D', 'flower crown, pink and cream'],
  ['fox', 'Fox', '狐狸', '🦊', '#506E96', '#394F70', 'blue-grey beret'],
  ['squirrel', 'Squirrel', '松鼠', '🐿️', '#A63E67', '#782A49', 'pink neckerchief'],
  ['rabbit', 'Rabbit', '兔子', '🐰', '#806000', '#594200', 'yellow collar'],
  ['bird', 'Bird', '山雀', '🐦', '#176CA3', '#104D76', 'blue plumage'],
];
// sad = crying loser pose (end screens of the seesaw + race); its webp replaces the old sad.png portrait.
export const SPRITE_POSES = ['idle', 'run', 'cheer', 'sad'];
export const CHARACTERS = definitions.map(([id, name, zh, emoji, color, colorDark, description]) => ({
  id, name, zh, teamName: `Team ${name}`, emoji, color, colorDark, description,
  art: {
    ...Object.fromEntries(['portrait', 'badge', 'happy', 'sad'].map(pose => [pose, `art/characters/${id}_${pose}.png`])),
    // Full-body watercolor sprites (512x512 webp with alpha, facing right) for the race scene + map.
    ...Object.fromEntries(SPRITE_POSES.map(pose => [pose, `art/characters/${id}_${pose}.webp`])),
  },
}));
export const characterById = id => CHARACTERS.find(c => c.id === id);
export const characterTeam = c => ({ ...c, name: c.teamName });
// The character behind a team: by id (preset/selected character), else by its emoji.
// Custom emoji teams have none and keep their emoji.
// A team whose emoji was swapped for a custom one has no character art.
export const characterForTeam = team => (team && team.emoji && CHARACTERS.find(c => c.emoji === team.emoji && (!team.id || !characterById(team.id) || c.id === team.id))) || null;
