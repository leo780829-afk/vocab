import { clear } from './core/dom.js';
import { stopSpeech } from './core/speech.js';
import { renderHome } from './screens/home.js';
import { renderSetup } from './screens/setup.js';
import { renderGame } from './screens/game.js';
import { renderResult } from './screens/result.js';
import { renderWordBank } from './screens/wordbank.js';
import { renderLists } from './screens/lists.js';
import { renderClasses } from './screens/classes.js';
import { renderPicker } from './screens/picker.js';
import { renderSettings } from './screens/settings.js';
import { renderMap } from './screens/map.js';
import { renderPixelMap } from './screens/pixelmap.js';

const SCREENS = {
  home: renderHome,
  setup: renderSetup,
  game: renderGame,
  result: renderResult,
  wordbank: renderWordBank,
  lists: renderLists,
  classes: renderClasses,
  picker: renderPicker,
  settings: renderSettings,
  map: renderMap,
  pixelmap: renderPixelMap,
};

let root = null;
let current = null;

export function initRouter(el) {
  root = el;
  // Android back button / browser back: return to the home screen instead of leaving the app.
  window.addEventListener('popstate', () => {
    if (current && current.name !== 'home') {
      if (current.onBack && current.onBack() === false) {
        history.pushState({ app: true }, '');
        return;
      }
      go('home', {}, { replace: true });
    }
  });
}

export function go(name, params = {}, { replace = false } = {}) {
  const render = SCREENS[name];
  if (!render) throw new Error(`Unknown screen ${name}`);
  if (current && current.destroy) {
    try {
      current.destroy();
    } catch (e) {
      console.error(e);
    }
  }
  stopSpeech();
  document.getElementById('overlay-root').innerHTML = '';
  clear(root);
  const view = render(params) || {};
  current = { name, ...view };
  root.appendChild(view.el);
  root.dataset.screen = name;
  if (!replace && name !== 'home') history.pushState({ app: true, name }, '');
  window.scrollTo(0, 0);
  if (view.mounted) view.mounted();
}

export const currentScreen = () => current && current.name;
