# GetLab для OpenWrt LuCI

[English](README.md) · **Русский**

[![Release](https://img.shields.io/github/v/release/svgetm/luci-app-getlab?color=0d9488)](https://github.com/svgetm/luci-app-getlab/releases/latest)
[![GetLab APK](https://github.com/svgetm/luci-app-getlab/actions/workflows/release.yml/badge.svg)](https://github.com/svgetm/luci-app-getlab/actions/workflows/release.yml)
[![OpenWrt](https://img.shields.io/badge/OpenWrt-25.12%2B-1683b6)](https://openwrt.org/)
![APK](https://img.shields.io/badge/APK-noarch-475569)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

Скорость портов, текущий трафик, нагрузка роутера и уровень оптического сигнала на одной вкладке LuCI. Штатный обзор остается на месте.

[![Панель GetLab с демонстрационными данными](screenshots/Main-ru.png)](screenshots/Main-ru.png)

<details>
<summary>Рассмотреть порты, трафик и датчики крупнее</summary>

[![Состояние семи портов Ethernet, скорость и счётчики ошибок](screenshots/Ports-ru.png)](screenshots/Ports-ru.png)

[![График трафика, показатели оптического модуля и аппаратные датчики](screenshots/Net-ru.png)](screenshots/Net-ru.png)

</details>

## Установка и обновление

Установщик скачивает последний **опубликованный** релиз. До публикации 0.3.0 сохраняется установка предыдущей версии без манифеста. Изучи [установщик](install.sh) перед запуском под root на OpenWrt 25.12+ с APK.

```sh
wget -qO- https://raw.githubusercontent.com/svgetm/luci-app-getlab/master/install.sh | sh -s -- --ru
```

Открой **LuCI → GetLab → Обзор**. После обновления нажми Ctrl+F5. Текущие скорости появятся после второго замера, примерно через пять секунд.

Для локальной копии доступны `sh install.sh --list`, `sh install.sh --modules dashboard --ru`, `sh install.sh --en` и `sh install.sh --all`. Добавь `--check` для проверки без установки. Пока доступен только Dashboard. Без флагов сохраняется установленный перевод. Русский выбирается при русском языке LuCI или автовыборе с установленным русским базовым пакетом. Перед переходом на английский удали русификатор. Настройки языка LuCI сохраняются.

## Пакеты 0.3.0

- **getlab-core** — библиотека ucode и RPC мониторинга. Нужны rpcd-mod-ucode и ucode-mod-fs. Веб-сервер не требуется.
- **luci-lib-getlab** — общее меню, стили и компоненты. Требуется luci-base.
- **luci-app-getlab** — Dashboard, виджеты и ACL чтения. Зависит от двух пакетов выше и rpcd-mod-luci.
- **luci-i18n-getlab-ru** — отдельный перевод для соответствующей версии Dashboard.

Внешние зависимости установи заранее. Требуются wget, jsonfilter, sha256sum и HTTPS. Скрипт проверяет manifest.json и выбранные APK до одной локальной транзакции с `--no-network --allow-untrusted --repositories-file /dev/null`. При переходе с 0.2.0-r7 вручную удалять файлы не требуется. Пакеты не подписаны. Суммы из одного релиза выявляют повреждение, но не подтверждают авторство. Для доверенной суммы манифеста из независимого источника используй `sh scripts/install.sh svgetm/luci-app-getlab 0.3.0-r1 SHA256` из дерева проекта.

## Обзор

Каждые пять секунд обновляются загрузка ЦП, память, хранилище, скорости и счётчики портов, датчики. Нажатие на порт раскрывает статистику. График показывает WAN или выбранный интерфейс, включая PPPoE, за 1, 5 или 15 минут. История хранится в памяти вкладки. Номер PHY не определяет номер LAN. Процент PWM относится к управляющему сигналу.

Оптическую диагностику предоставляет дополнительный пакет `luci-app-sfp-info`. Если объекта RPC нет, раздел скрыт, проверка повторяется раз в минуту. При наличии ethtool доступны дополнительные сведения о разъёмах и порогах. Скриншоты демонстрационные. Предыдущий MVP проверен на VirtualBox и BPI-R4 Pro 8X. Модульная версия требует отдельной проверки на устройствах.

## Удаление

Сначала удали перевод, если он установлен, затем Dashboard. Общие пакеты удаляй только при отсутствии зависимых приложений.

```sh
apk del luci-i18n-getlab-ru
apk del luci-app-getlab
apk del luci-lib-getlab getlab-core
```

## Разработка

Нужны Linux x86_64 или WSL2, Node.js 24, Python 3.9+, Bash, curl, tar, gzip, GNU coreutils, diffutils, findutils, grep, sed и awk. SDK не требуется. Сборка скачивает проверяемую версию apk-tools-static из Alpine. Тесты миграции при отсутствии оригинальных APK r7 скачивают их и проверяют заранее известные хеши.

### APK

```sh
bash scripts/build.sh --list
bash scripts/build.sh getlab-core
bash scripts/build.sh luci-lib-getlab
bash scripts/build.sh luci-app-getlab
bash scripts/build.sh --all
```

```sh
node test.cjs
bash tests/modules.sh
bash tests/installer.sh
bash scripts/repro.sh
bash scripts/test-apk.sh
node preview/server.cjs
```

Без аргументов собираются все модули. Для отдельного модуля собираются его внутренние зависимости и переводы. `--clean` очищает текущую сборку по dist/current.txt. Для воспроизводимости используй одинаковый SOURCE_DATE_EPOCH. По тегу соответствующей версии [CI](.github/workflows/release.yml) публикует APK, manifest.json и контрольные суммы.

[Preview и тесты браузера](preview/README.md) · [Создание модуля](docs/MODULE-DEVELOPMENT.md) · [Релизы](https://github.com/svgetm/luci-app-getlab/releases)

Только для выделенной VirtualBox скопируй scripts/deploy.example.json в scripts/deploy.local.json, задай VmIp и независимо сверь ключ SSH. С Windows OpenSSH используй `./scripts/deploy.ps1 -Build -Modules dashboard -Language ru` либо `-All`.

## Лицензия

Copyright © svgetm. Проект распространяется по [лицензии Apache 2.0](LICENSE). Сведения о сторонних материалах приведены в [NOTICE](NOTICE). Оба файла входят в каждый APK и устанавливаются в `/usr/share/licenses/<пакет>/`.
