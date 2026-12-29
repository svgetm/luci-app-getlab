# GetLab for OpenWrt LuCI

**English** · [Русский](README.ru.md)

[![Release](https://img.shields.io/github/v/release/svgetm/luci-app-getlab?color=0d9488)](https://github.com/svgetm/luci-app-getlab/releases/latest)
[![GetLab APK](https://github.com/svgetm/luci-app-getlab/actions/workflows/release.yml/badge.svg)](https://github.com/svgetm/luci-app-getlab/actions/workflows/release.yml)
[![OpenWrt](https://img.shields.io/badge/OpenWrt-25.12%2B-1683b6)](https://openwrt.org/)
![APK](https://img.shields.io/badge/APK-noarch-475569)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

Check Ethernet link speeds, live traffic, system load and SFP optical levels in one LuCI tab. GetLab keeps the default Overview intact.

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

- **Development version 0.2.0-r5** adds CPU and memory histories, persistent storage, hardware sensors, expandable port statistics and an interface traffic chart. History covers up to 15 minutes in browser memory. A page reload clears the samples.
- For a local preview, run `node preview/server.cjs` and open [localhost](http://127.0.0.1:4173/). Both profiles use synthetic data outside the APK. See [test instructions](preview/README.md).
- **System** · uptime, load averages and memory.
- **Ethernet** · link status, speed, RX/TX rates, errors and port descriptions when available. Cards follow the built-in LuCI port list. The sysfs fallback excludes confirmed DSA conduits. The traffic chart also lists other interfaces, including PPPoE.
- **SFP** · optional diagnostics via `luci-app-sfp-info`. If its RPC object is absent, the section stays hidden. GetLab checks again every minute.

## Compatibility and trust

Targets OpenWrt 25.12+ with APK and LuCI. Version r6 was tested in VirtualBox on OpenWrt 25.12.2 x86_64. The packages are `noarch`. Other targets, SNAPSHOT, DSA and physical optics still need hardware testing.

Requirements include `luci-base`, `rpcd-mod-luci`, `rpcd-mod-ucode`, `ucode-mod-fs`, `wget`, `jsonfilter`, `sha256sum` and HTTPS access to GitHub. Missing dependencies must be installed first.

The command runs code from `master` as root. Release APKs are unsigned. The installer checks SHA-256 against files from the same release before running `apk add --no-network --allow-untrusted --repositories-file /dev/null`. Checksums detect corruption but do not independently authenticate the publisher. For an independently trusted checksum, use [the pinned installer](scripts/install.sh):

```sh
sh scripts/install.sh svgetm/luci-app-getlab 0.1.0-r6 SHA256
```

Replace `SHA256` with the trusted digest. When migrating from r4, the base package is installed first. If installing the translation then fails, the base package remains installed.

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

[GitHub Actions](.github/workflows/release.yml) tests pull requests and manual runs and uploads the current packages and checksums. Pushing a matching version tag such as `v0.1.0-r6` also publishes a GitHub release.

</details>
