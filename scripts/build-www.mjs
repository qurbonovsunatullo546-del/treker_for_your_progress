// Собирает www/ — веб-часть Android-приложения (Capacitor webDir).
// Берёт исходники сайта (index.html, css/, js/) без изменений и:
//  • заменяет CDN (Google Fonts, jsDelivr) на локальные копии — приложение работает офлайн;
//  • подключает mobile/mobile.css и mobile/native.js.
// Запуск: npm run build:www
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');
const nm = join(root, 'node_modules');

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'vendor', 'fonts'), { recursive: true });

cpSync(join(root, 'css'), join(out, 'css'), { recursive: true });
cpSync(join(root, 'js'), join(out, 'js'), { recursive: true });
copyFileSync(join(root, 'mobile', 'mobile.css'), join(out, 'css', 'mobile.css'));
copyFileSync(join(root, 'mobile', 'native.js'), join(out, 'js', 'native.js'));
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
replace(/(<link rel="stylesheet" href="css\/style\.css">)/,
  '$1\n  <link rel="stylesheet" href="css/mobile.css">', 'css/style.css');
replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]*"><\/script>/,
  '<script src="vendor/chart.umd.js"></script>\n  <script src="js/native.js"></script>', 'Chart.js CDN');
// отключаем масштабирование жестом — в приложении оно только мешает
replace(/content="width=device-width,initial-scale=1,viewport-fit=cover"/,
  'content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"', 'viewport');
writeFileSync(join(out, 'index.html'), html);

console.log('www/ собрана');
