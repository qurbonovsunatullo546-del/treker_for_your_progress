// Рисует исходники иконки и заставки (assets/*.png) в стиле логотипа —
// кольцо из пяти цветов категорий — и генерирует из них ресурсы Android.
// Запуск: npm run icons  (нужен уже созданный проект android/)
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'assets');
mkdirSync(dir, { recursive: true });

const BG = '#0d0f13';
const COLORS = ['#4fd1b3', '#f0b44c', '#f08a6c', '#a593f5', '#62b0f2'];

// кольцо: 5 дуг по 72°, начиная сверху по часовой стрелке
function ring(cx, cy, r, width) {
  const pt = (deg) => {
    const a = (deg - 90) * Math.PI / 180;
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  };
  return COLORS.map((c, i) => {
    const from = i * 72, to = from + 72;
    return `<path d="M ${pt(from)} A ${r} ${r} 0 0 1 ${pt(to)}" stroke="${c}" stroke-width="${width}" fill="none"/>`;
  }).join('');
}
const svg = (size, body, bg) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
  (bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : '') + body + '</svg>');

const write = (name, buf) => sharp(buf).png().toFile(join(dir, name));

// десктоп (Windows/macOS): скруглённая плитка с полями по сетке иконок macOS
// (плитка 824 из 1024); electron-builder сам делает из неё .ico и .icns
mkdirSync(join(root, 'desktop', 'build'), { recursive: true });
await sharp(svg(1024,
  `<rect x="100" y="100" width="824" height="824" rx="185" fill="${BG}"/>` + ring(512, 512, 245, 120)))
  .png().toFile(join(root, 'desktop', 'build', 'icon.png'));
if (process.argv[2] === 'desktop') { console.log('desktop/build/icon.png готова'); process.exit(0); }

await Promise.all([
  // обычная иконка: кольцо на тёмном фоне
  write('icon-only.png', svg(1024, ring(512, 512, 300, 150), BG)),
  // адаптивная иконка: передний план в безопасной зоне (~66% по центру) + фон
  write('icon-foreground.png', svg(1024, ring(512, 512, 200, 100))),
  write('icon-background.png', svg(1024, '', BG)),
  // заставка
  write('splash.png', svg(2732, ring(1366, 1366, 220, 110), BG)),
  write('splash-dark.png', svg(2732, ring(1366, 1366, 220, 110), BG)),
]);
console.log('assets/ готовы, генерирую ресурсы Android…');

execSync(
  `npx capacitor-assets generate --android --iconBackgroundColor "${BG}" --iconBackgroundColorDark "${BG}" --splashBackgroundColor "${BG}" --splashBackgroundColorDark "${BG}"`,
  { cwd: root, stdio: 'inherit' },
);
