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

## Install or upgrade

The default installer fetches the latest **published** release. Until 0.3.0 is published, the previous release uses the legacy installation path. Review [install.sh](install.sh) before running it as root on OpenWrt 25.12+ with APK.

```sh
wget -qO- https://raw.githubusercontent.com/svgetm/luci-app-getlab/master/install.sh | sh
```

Open **LuCI → GetLab → Dashboard**. Refresh with Ctrl+F5 after upgrading. Traffic rates require two samples, about five seconds apart.

With a local copy, use `sh install.sh --list`, `sh install.sh --modules dashboard --ru`, `sh install.sh --en` or `sh install.sh --all`. Add `--check` to verify downloads without installing. Dashboard is currently the only application. Automatic language selection keeps Russian when installed or when selected by LuCI, including automatic mode with the Russian base package. Remove the translation before switching to English only. LuCI language settings are unchanged.

## Packages in 0.3.0

- **getlab-core** provides read-only hardware RPC and reusable ucode functions. Requires rpcd-mod-ucode and ucode-mod-fs. No web server required.
- **luci-lib-getlab** provides the shared menu and UI resources. Requires luci-base.
- **luci-app-getlab** provides Dashboard, widgets and read ACL. Requires both packages above and rpcd-mod-luci.
- **luci-i18n-getlab-ru** provides the optional Russian catalog for the matching Dashboard.

Install external dependencies first. The installer uses wget, jsonfilter, sha256sum and HTTPS. It verifies manifest.json and selected APKs before one local APK transaction with `--no-network --allow-untrusted --repositories-file /dev/null`. Upgrading from 0.2.0-r7 needs no manual file removal. The APKs are unsigned. Checksums from the same release detect corruption but do not independently authenticate the publisher. For an independently trusted manifest digest use `sh scripts/install.sh svgetm/luci-app-getlab 0.3.0-r1 SHA256` from this checkout.

## Dashboard

System load, memory, persistent storage, Ethernet rates and counters, and hardware sensors update every five seconds. Select a port to inspect statistics. The chart follows the default WAN or a selected interface, including PPPoE, for 1, 5 or 15 minutes. History lives only in the browser tab. PHY numbers are independent of LAN numbering. PWM measures duty, not RPM.

Optional `luci-app-sfp-info` supplies optics. Without its RPC object the section stays hidden and discovery repeats every minute. Optional ethtool supplies connector and module thresholds when available. Screenshots use synthetic data. The previous MVP was tested on VirtualBox and BPI-R4 Pro 8X. The modular release still needs device testing.

## Remove

Remove the translation first if installed, then Dashboard. Remove shared packages only when no other installed application needs them.

```sh
apk del luci-i18n-getlab-ru
apk del luci-app-getlab
apk del luci-lib-getlab getlab-core
```

## Development

Use Linux x86_64 or WSL2, Node.js 24, Python 3.9+, Bash, curl, tar, gzip, GNU coreutils, diffutils, findutils, grep, sed and awk. No SDK required. The build downloads a pinned Alpine apk-tools-static. Migration tests fetch the original r7 APKs if absent and check pinned hashes.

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

Without arguments the build includes all modules. Individual builds include internal dependencies and available translations. `--clean` removes the current build listed in dist/current.txt. Use a fixed SOURCE_DATE_EPOCH for reproducibility. A matching version tag triggers [release CI](.github/workflows/release.yml) for APKs, manifest.json and checksums.

[Preview and browser tests](preview/README.md) · [Add a module](docs/MODULE-DEVELOPMENT.md) · [Releases](https://github.com/svgetm/luci-app-getlab/releases)

For a dedicated test VirtualBox only, copy scripts/deploy.example.json to scripts/deploy.local.json, set VmIp and verify the host key independently. Use `./scripts/deploy.ps1 -Build -Modules dashboard -Language ru` or `-All` with Windows OpenSSH.

## License

Copyright © svgetm. Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for third-party credits. Each APK includes both files under `/usr/share/licenses/<package>/`.
