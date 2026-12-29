# GetLab for OpenWrt LuCI

**English** · [Русский](README.ru.md)

[![Release](https://img.shields.io/github/v/release/svgetm/luci-app-getlab?color=0d9488)](https://github.com/svgetm/luci-app-getlab/releases/latest)
[![GetLab APK](https://github.com/svgetm/luci-app-getlab/actions/workflows/release.yml/badge.svg)](https://github.com/svgetm/luci-app-getlab/actions/workflows/release.yml)
[![OpenWrt](https://img.shields.io/badge/OpenWrt-25.12%2B-1683b6)](https://openwrt.org/)
![APK](https://img.shields.io/badge/APK-noarch-475569)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

Check Ethernet link speeds, live traffic, system load and SFP optical levels in one LuCI tab. GetLab keeps the default Overview intact.

[![GetLab dashboard with simulated data](screenshots/Main-en.png)](screenshots/Main-en.png)

<details>
<summary>View ports, traffic and sensors in detail</summary>

[![Seven Ethernet ports with link speeds and error counters](screenshots/Ports-en.png)](screenshots/Ports-en.png)

[![Traffic chart, optical module diagnostics and hardware sensors](screenshots/Net-en.png)](screenshots/Net-en.png)

</details>

## Install or update

Connect to OpenWrt over SSH as root. Review [install.sh](install.sh) before running the command.

```sh
wget -qO- https://raw.githubusercontent.com/svgetm/luci-app-getlab/master/install.sh | sh
```

Open **LuCI → GetLab → Dashboard**. Refresh with **Ctrl+F5** after an upgrade. Traffic rates appear after the second sample, about five seconds later.

The installer fetches the [latest release](https://github.com/svgetm/luci-app-getlab/releases/latest). English is built in. It keeps an installed Russian translation and selects Russian when LuCI uses Russian or its language is automatic and the Russian base package is installed. It leaves the LuCI language setting unchanged.

| Option | Behavior |
| --- | --- |
| `--ru` | Include the Russian language package |
| `--en` | Install the base package only. Remove any existing Russian package first |
| `--check` | Download and verify the selected packages without installing |

To check both packages before installation:

```sh
wget -qO- https://raw.githubusercontent.com/svgetm/luci-app-getlab/master/install.sh | sh -s -- --check --ru
```

Both installers try each release file through the GitHub API first, then fall back to its direct release URL. Each route gets two attempts with a 15-second wget timeout. If the latest release cannot be queried, use the pinned installer with a known version and trusted checksums.

## Dashboard

**GetLab 0.2.0-r7** runs in a separate LuCI tab. The screenshots use simulated data from the [local preview](preview/README.md).

- **System** shows CPU usage, load averages, memory, persistent storage and available temperatures.
- **Ethernet** shows link speed, RX/TX rates, totals, errors and drops. Select a port for details. Highlights indicate increases since the previous sample.
- **Traffic** plots one interface over 1, 5 or 15 minutes. The default route selects the initial WAN, including PPPoE. History stays in browser memory until reload.
- **Optics** uses `luci-app-sfp-info`. If its RPC object is absent, the section stays hidden and checks again every minute. Optional `ethtool` provides connector information and available optical thresholds.
- **Sensors** number PHYs independently of LAN ports. PWM shows fan control duty. RPM requires a tachometer.

## Compatibility and trust

Targets OpenWrt 25.12+ with APK and LuCI. Both packages are `noarch`. Testing included OpenWrt 25.12.2 x86_64 in VirtualBox and a Banana Pi BPI-R4 Pro 8X running SNAPSHOT with DSA and SFP.

Requirements include `luci-base`, `rpcd-mod-luci`, `rpcd-mod-ucode`, `ucode-mod-fs`, `wget`, `jsonfilter`, `sha256sum` and HTTPS access to GitHub. Missing dependencies must be installed first.

The command runs code from `master` as root. Release APKs are unsigned. The installer checks SHA-256 against files from the same release before running `apk add --no-network --allow-untrusted --repositories-file /dev/null`. Checksums detect corruption but do not independently authenticate the publisher. For an independently trusted checksum, use [the pinned installer](scripts/install.sh):

```sh
sh scripts/install.sh svgetm/luci-app-getlab 0.2.0-r7 SHA256
```

Replace `SHA256` with the trusted digest. When migrating from 0.1.0-r4, the base package is installed first. If installing the translation then fails, the base package remains installed.

## Uninstall

Remove only the translation with `apk del luci-i18n-getlab-ru`. To remove both:

```sh
if apk info -e luci-i18n-getlab-ru >/dev/null 2>&1; then apk del luci-i18n-getlab-ru; fi
apk del luci-app-getlab
```

[Report an issue](https://github.com/svgetm/luci-app-getlab/issues) · [Releases](https://github.com/svgetm/luci-app-getlab/releases)

## License

Copyright © svgetm. Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for third-party credits. Each APK includes both files under `/usr/share/licenses/<package>/`.

<details>
<summary>Development · build, tests, translations and VM deployment</summary>

## Build and test

Run from the repository root on x86_64 Linux or WSL2. Use Node.js 24, Python 3.9+, Bash, curl, tar, gzip, GNU coreutils, findutils, grep, sed, diffutils and awk. No OpenWrt SDK is required.

```sh
node test.cjs
bash tests/installer.sh
bash scripts/build.sh
bash scripts/repro.sh
bash scripts/test-apk.sh
```

The first build downloads and verifies apk-tools-static 3.0.15 from Alpine. Only the build tool requires x86_64. Each APK and its checksum are written to `dist/`. See `dist/current.txt` for the latest build.

The reproducibility test compares independent builds with different source timestamps. Keep `SOURCE_DATE_EPOCH` identical across runs (default 1704067200). Package tests use a temporary apk database and simulated dependencies. When historical APKs are unavailable, fixtures reproduce their ownership and dependency rules.

## Test VM deployment

For a dedicated VirtualBox VM only. Take a snapshot, configure root access and verify the host key independently before adding it to OpenSSH known hosts. Windows OpenSSH must support `scp -O`.

Copy [scripts/deploy.example.json](scripts/deploy.example.json) to `scripts/deploy.local.json` and set `VmIp` to the test VM's IPv4 address. Keep credentials out of this ignored file. Local settings are unnecessary for builds and CI.

After building, choose one PowerShell command. Add `-Build` to test and rebuild before deployment.

```powershell
.\scripts\deploy.ps1
.\scripts\deploy.ps1 -Language ru
```

## Translations and CI

Use `_('Text', 'getlab')` in LuCI JS. Add `po/<language>/getlab.po` following the [Russian catalog](po/ru/getlab.po). The SDK-free compiler supports single-line entries with `msgctxt "getlab"`, `msgid` and `msgstr`. Plural forms are unsupported. Each language directory produces a separate APK.

For additional tests, run `ucode tests/ports.uc` with the fs module. With luci.core available, run `ucode /path/to/project/tests/catalog.uc /path/to/project/po/ru/getlab.po` from the extracted Russian package root.

[GitHub Actions](.github/workflows/release.yml) tests pull requests and manual runs and uploads the current packages and checksums. Pushing a matching version tag such as `v0.2.0-r7` also publishes a GitHub release.

</details>
