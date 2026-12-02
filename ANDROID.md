# Android-версия

Приложение для Android — это тот же сайт (`index.html`, `css/`, `js/`), упакованный в нативную оболочку [Capacitor](https://capacitorjs.com). Правки сайта автоматически попадают в приложение при следующей сборке.

## Что отличается от сайта

- **Работает офлайн**: Chart.js и шрифты лежат внутри приложения, а не грузятся из CDN.
- **Экспорт** открывает системное меню «Поделиться» (Google Диск, Файлы, Telegram, почта).
- **Импорт** — через выбор файла, как на сайте.
- **Кнопка «Назад»** закрывает открытое окно, затем прокручивает страницу наверх, затем сворачивает приложение.
- Окна открываются как нижний лист, области касания увеличены, тёмный статус-бар.
- Данные хранятся на телефоне (LocalStorage внутри приложения).

Файлы только для приложения: `mobile/native.js`, `mobile/mobile.css`. Сборщик `scripts/build-www.mjs` собирает из сайта папку `www/` и подключает их.

## Как получить APK

### Вариант 1: GitHub Actions (ничего ставить не нужно)

1. Отправьте изменения в ветку `main` на GitHub.
2. Откройте вкладку **Actions** → **Android APK** → последний запуск.
3. Скачайте **progress-debug-apk** из раздела Artifacts, распакуйте и установите `app-debug.apk` на телефон (разрешите установку из неизвестных источников).

### Вариант 2: на своём компьютере

Нужны Node.js 22+, JDK 21 и [Android Studio](https://developer.android.com/studio) (Android SDK).

```bash
npm install
npm run android      # собрать www, синхронизировать и открыть проект в Android Studio
npm run apk:debug    # или сразу собрать APK: android/app/build/outputs/apk/debug/
```

## Команды

| Команда | Что делает |
|---|---|
| `npm run build:www` | собирает `www/` из сайта |
| `npm run sync` | `build:www` + копирует в Android-проект |
| `npm run android` | `sync` + открывает Android Studio |
| `npm run apk:debug` | собирает отладочный APK |
| `npm run apk:release` | собирает AAB для Google Play |
| `npm run icons` | перерисовывает иконку и заставку (`assets/`) |

## Публикация в Google Play

1. Создайте ключ: `keytool -genkey -v -keystore my-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias progress`
2. Создайте `android/keystore.properties` (в git не попадает):
   ```
   storeFile=../my-release.jks
   storePassword=…
   keyAlias=progress
   keyPassword=…
   ```
3. `npm run apk:release` → `android/app/build/outputs/bundle/release/app-release.aab`.
4. Перед каждым обновлением увеличивайте `versionCode` и `versionName` в `android/app/build.gradle`.

Храните `.jks` и пароли в надёжном месте: без них нельзя выпустить обновление приложения.
