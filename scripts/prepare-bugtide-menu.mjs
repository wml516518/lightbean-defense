// Pages-only shell. Keep the Cocos release and its resource manifest intact.
import { readFileSync, writeFileSync } from 'node:fs';

const path = 'dist/bugtide-cocos/index.html';
const html = readFileSync(path, 'utf8');
const hudTag = '<script src="./hud.js"></script>';
if (!html.includes(hudTag) || !html.includes('</head>')) {
  throw new Error('Check the new Cocos loading template before publishing');
}

function openCoastMenu() {
  const hud = window.BugTideHud;
  // Preview and diagnostics URLs keep the original Cocos startup sequence.
  if (location.search || !hud?.showStart || !hud.setLoading) return;

  const start = document.getElementById('start-screen');
  const showStart = hud.showStart;
  showStart();
  // This opaque loading layer sits behind the menu and briefing. It becomes
  // visible if the player finishes the briefing before the island is ready.
  hud.setLoading('正在点亮灯塔', 0);
  hud.showStart = () => {
    hud.showStart = showStart;
    // Respect an open briefing or an already requested run. Bootstrap
    // consumes the original input.started flag when the scene is ready.
    if (!start.classList.contains('hidden')) showStart();
  };
}

const hints = ['index.js', 'application.js', 'cocos-js/cc.js']
  .map(src => '<link rel="preload" as="script" href="./' + src + '">')
  .join('\n');
writeFileSync(path, html
  .replace('</head>', hints + '\n</head>')
  .replace(hudTag, hudTag + '\n<script>(' + openCoastMenu.toString() + ')();</script>'));
