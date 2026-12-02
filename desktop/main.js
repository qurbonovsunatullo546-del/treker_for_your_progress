// Главный процесс Electron: окно с веб-приложением из web/ (собирается
// командой `npm run build:desktop` в корне проекта из исходников сайта).
'use strict';
const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const isMac = process.platform === 'darwin';
const BG = '#0d0f13';
const INDEX = path.join(__dirname, 'web', 'index.html');

// одно окно на всё приложение: повторный запуск просто показывает его
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;

/* ---------- Размер и положение окна между запусками ---------- */
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');
function loadWindowState() {
  try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return {}; }
}
function saveWindowState() {
  if (!win || win.isDestroyed()) return;
  const s = { ...win.getNormalBounds(), maximized: win.isMaximized() };
  try { fs.writeFileSync(stateFile(), JSON.stringify(s)); } catch { /* не критично */ }
}

function createWindow() {
  const s = loadWindowState();
  win = new BrowserWindow({
    width: s.width || 1280,
    height: s.height || 860,
    x: s.x, y: s.y,
    minWidth: 380,
    minHeight: 560,
    title: 'Progress',
    backgroundColor: BG,
    show: false,
    autoHideMenuBar: !isMac,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  if (s.maximized) win.maximize();

  win.once('ready-to-show', () => win.show());
  win.on('close', saveWindowState);
  win.on('closed', () => { win = null; });

  // внешние ссылки — в системном браузере; уход со страницы приложения запрещён
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.split('#')[0] !== win.webContents.getURL().split('#')[0]) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  win.loadFile(INDEX);
}

/* ---------- Экспорт: диалог «Сохранить как…» в папку «Документы» ---------- */
function setupDownloads() {
  session.defaultSession.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({
      title: 'Сохранить резервную копию',
      defaultPath: path.join(app.getPath('documents'), item.getFilename()),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
  });
}

/* ---------- Меню (на macOS без «Правки» не работают Cmd+C / Cmd+V) ---------- */
function setupMenu() {
  const template = [
    ...(isMac ? [{
      label: 'Progress',
      submenu: [
        { role: 'about', label: 'О программе Progress' },
        { type: 'separator' },
        { role: 'hide', label: 'Скрыть Progress' },
        { role: 'hideOthers', label: 'Скрыть остальные' },
        { role: 'unhide', label: 'Показать все' },
        { type: 'separator' },
        { role: 'quit', label: 'Завершить Progress' },
      ],
    }] : [{
      label: 'Файл',
      submenu: [{ role: 'quit', label: 'Выход' }],
    }]),
    {
      label: 'Правка',
      submenu: [
        { role: 'undo', label: 'Отменить' },
        { role: 'redo', label: 'Повторить' },
        { type: 'separator' },
        { role: 'cut', label: 'Вырезать' },
        { role: 'copy', label: 'Копировать' },
        { role: 'paste', label: 'Вставить' },
        { role: 'selectAll', label: 'Выделить всё' },
      ],
    },
    {
      label: 'Вид',
      submenu: [
        { role: 'reload', label: 'Обновить' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Обычный размер' },
        { role: 'zoomIn', label: 'Увеличить' },
        { role: 'zoomOut', label: 'Уменьшить' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Полный экран' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools', label: 'Инструменты разработчика' }]),
      ],
    },
    {
      label: 'Окно',
      submenu: [
        { role: 'minimize', label: 'Свернуть' },
        ...(isMac ? [{ role: 'zoom', label: 'Изменить масштаб' }, { role: 'front', label: 'Все окна — на передний план' }]
                  : [{ role: 'close', label: 'Закрыть' }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  setupMenu();
  setupDownloads();
  createWindow();
  // macOS: клик по иконке в Dock, когда окно закрыто
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

// на macOS приложение остаётся в Dock после закрытия окна — как принято в системе
app.on('window-all-closed', () => { if (!isMac) app.quit(); });
