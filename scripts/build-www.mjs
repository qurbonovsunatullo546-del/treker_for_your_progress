// Собирает веб-часть приложений из исходников сайта (index.html, css/, js/):
//  • android → www/          (Capacitor webDir) + mobile/mobile.css и mobile/native.js;
//  • desktop → desktop/web/  (Electron).
// В обоих случаях CDN (Google Fonts, jsDelivr) заменяются на локальные копии — работает офлайн.
// Запуск: npm run build:www  |  npm run build:desktop
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] || 'android';
if (!['android', 'desktop'].includes(target)) throw new Error(`build-www: неизвестная цель ${target}`);
const isAndroid = target === 'android';
const out = isAndroid ? join(root, 'www') : join(root, 'desktop', 'web');
const nm = join(root, 'node_modules');

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'vendor', 'fonts'), { recursive: true });

cpSync(join(root, 'css'), join(out, 'css'), { recursive: true });
cpSync(join(root, 'js'), join(out, 'js'), { recursive: true });
if (isAndroid) {
  copyFileSync(join(root, 'mobile', 'mobile.css'), join(out, 'css', 'mobile.css'));
  copyFileSync(join(root, 'mobile', 'native.js'), join(out, 'js', 'native.js'));
}
copyFileSync(join(nm, 'chart.js', 'dist', 'chart.umd.js'), join(out, 'vendor', 'chart.umd.js'));

// ---------- Шрифты: только нужные начертания и подмножества (латиница + кириллица) ----------
const FONTS = [
  ['unbounded', [500, 600]],
  ['onest', [400, 500, 600]],
  ['jetbrains-mono', [400, 500]],
];
const SUBSETS = /-(latin|latin-ext|cyrillic|cyrillic-ext)-\d+-normal\.woff2/;
let fontCss = '/* Сгенерировано scripts/build-www.mjs из пакетов @fontsource */\n';
for (const [pkg, weights] of FONTS) {
  for (const w of weights) {
    const css = readFileSync(join(nm, '@fontsource', pkg, `${w}.css`), 'utf8');
    for (const block of css.match(/@font-face\s*{[^}]*}/g) || []) {
      const m = block.match(/url\(\.\/files\/([^)]+\.woff2)\)/);
      if (!m || !SUBSETS.test(m[1])) continue;
      copyFileSync(join(nm, '@fontsource', pkg, 'files', m[1]), join(out, 'vendor', 'fonts', m[1]));
      fontCss += block
        .replace(/src:[^;]+;/, `src: url(./${m[1]}) format('woff2');`) + '\n';
    }
  }
}
writeFileSync(join(out, 'vendor', 'fonts', 'fonts.css'), fontCss);

// ---------- index.html ----------
let html = readFileSync(join(root, 'index.html'), 'utf8');
const replace = (re, to, what) => {
  if (!re.test(html)) throw new Error(`build-www: не найдено в index.html — ${what}`);
  html = html.replace(re, to);
};
replace(/[ \t]*<link rel="preconnect"[^>]*>\r?\n/g, '', 'preconnect');
replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/,
  '<link rel="stylesheet" href="vendor/fonts/fonts.css">', 'Google Fonts');
if (isAndroid) {
  replace(/(<link rel="stylesheet" href="css\/style\.css">)/,
    '$1\n  <link rel="stylesheet" href="css/mobile.css">', 'css/style.css');
  replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]*"><\/script>/,
    '<script src="vendor/chart.umd.js"></script>\n  <script src="js/native.js"></script>', 'Chart.js CDN');
  // отключаем масштабирование жестом — в приложении оно только мешает
  replace(/content="width=device-width,initial-scale=1,viewport-fit=cover"/,
    'content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"', 'viewport');
} else {
  replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]*"><\/script>/,
    '<script src="vendor/chart.umd.js"></script>', 'Chart.js CDN');
  replace(/Данные хранятся только в этом браузере \(LocalStorage\)\./,
    'Данные хранятся только на этом компьютере.', 'текст в подвале');
  replace(/<title>[^<]*<\/title>/, '<title>Progress</title>', 'title');
}
writeFileSync(join(out, 'index.html'), html);

console.log(`${isAndroid ? 'www' : 'desktop/web'}/ собрана`);
