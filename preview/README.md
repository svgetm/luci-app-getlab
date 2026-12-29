# Локальный Dashboard

Из корня проекта запусти `node preview/server.cjs`. Сервер слушает только 127.0.0.1. Для остановки нажми Ctrl+C.

- [BPI-R4 Pro 8X](http://127.0.0.1:4173/?profile=bpi&lang=ru) показывает семь портов, оптику и датчики.
- [VirtualBox](http://127.0.0.1:4173/?profile=vm&lang=en) показывает два порта без оптики и температур.

Верхняя полоса служит для переключения профилей и языка. Тема следует настройке браузера. Все показания и пороги здесь синтетические. На стенде график заполнен сразу, в LuCI для скорости нужны два измерения. Панель не обращается к устройствам.

## Проверки

В Windows с установленным Edge запусти из корня проекта в PowerShell

```powershell
npm.cmd install --prefix dist/ui-tools --no-save --ignore-scripts playwright-core
$env:NODE_PATH = (Resolve-Path dist/ui-tools/node_modules).Path
node tests/visual.cjs
```

Для другого установленного канала Chromium задай GETLAB_BROWSER. Тест запускает собственный сервер на свободном порту. Снимки сохраняются в dist/screenshots. В репозитории и пакетах их нет.

Для проверки RPC с заглушками ядра на машине с ucode и модулем fs запусти `ucode tests/metrics.uc` и `ucode tests/ports.uc`. При интеграционном тестировании понадобятся реальные ответы network.interface.dump и luci.sfp-info.list, проверка типов разъёмов, данных датчиков и прав ограниченного пользователя.

## Port studio

Run `node preview/server.cjs` and open [Port studio](http://127.0.0.1:4173/icons.html). Compare the same seven connectors in both themes. The 40 px column shows disconnected ports. The speed strip uses Mbps. Click a card for details. With Playwright Core and Edge configured as above, run `node tests/icons.cjs`. Screenshots are saved in `dist/screenshots/`.
