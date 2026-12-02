/* =========================================================
   native.js — мост между веб-приложением и Android (Capacitor).
   Подключается только в сборке приложения (www/), на сайте не грузится.
   Плагины берутся из window.Capacitor.Plugins — бандлер не нужен.
   ========================================================= */
(function () {
  'use strict';
  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;

  const P = Cap.Plugins || {};
  const root = document.documentElement;
  root.classList.add('is-native', 'is-' + Cap.getPlatform());

  /* ---------- API для app.js ---------- */
  window.PTNative = {
    /** Сохраняет резервную копию во временный файл и открывает системное меню «Поделиться»
        (Google Диск, Файлы, Telegram, почта…). Отмена пользователем — не ошибка. */
    async saveBackup(fileName, text) {
      const { Filesystem, Share } = P;
      if (!Filesystem || !Share) throw new Error('Плагины Filesystem/Share недоступны');
      const res = await Filesystem.writeFile({
        path: fileName, data: text, directory: 'CACHE', encoding: 'utf8',
      });
      try {
        await Share.share({ title: fileName, files: [res.uri], dialogTitle: 'Сохранить резервную копию' });
      } catch (e) {
        if (/cancel/i.test((e && e.message) || '')) return false;
        throw e;
      }
      return true;
    },
  };

  /* ---------- Статус-бар ---------- */
  if (P.StatusBar) {
    P.StatusBar.setStyle({ style: 'DARK' }).catch(() => {});
    P.StatusBar.setBackgroundColor({ color: '#0d0f13' }).catch(() => {});
  }

  /* ---------- Аппаратная кнопка «Назад» ---------- */
  const modalOpen = () => { const m = document.getElementById('modal'); return m && !m.hidden; };
  if (P.App) {
    P.App.addListener('backButton', () => {
      if (modalOpen()) {
        // app.js закрывает модальное окно по Escape
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      } else if (window.scrollY > 200) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        // сворачиваем, а не закрываем — так приложение быстрее открывается снова
        P.App.minimizeApp().catch(() => P.App.exitApp());
      }
    });
  }

  /* ---------- Тексты, относящиеся к браузеру ---------- */
  const fixTexts = () => {
    const foot = document.querySelector('.foot p');
    if (foot) foot.textContent = 'Данные хранятся только на этом телефоне. Делайте экспорт, чтобы перенести их на другое устройство или сохранить копию.';
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fixTexts);
  else fixTexts();
})();
