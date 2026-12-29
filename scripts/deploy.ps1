param([switch]$Build, [ValidatePattern('^[a-z]{2,3}(-[a-z0-9]+)*\z')][string]$Language)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$configPath = Join-Path $PSScriptRoot 'deploy.local.json'
if (-not (Test-Path -LiteralPath $configPath -PathType Leaf)) {
    throw 'Copy scripts/deploy.example.json to scripts/deploy.local.json and set VmIp.'
}
$address = (Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json).VmIp
if ($address -isnot [string] -or $address -notmatch '^[0-9]{1,3}(\.[0-9]{1,3}){3}\z' -or
    -not ($address -as [ipaddress]) -or ([ipaddress]$address).ToString() -ne $address) {
    throw 'VmIp must be the IPv4 address of the test VirtualBox VM.'
}
$vm = "root@$address"
if ($Build) {
    & node test.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Tests failed' }
    & wsl.exe --exec bash scripts/build.sh
    if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
}
$mk = Get-Content Makefile
$v = ($mk -match '^PKG_VERSION:=') -replace '^PKG_VERSION:=',''
$r = ($mk -match '^PKG_RELEASE:=') -replace '^PKG_RELEASE:=',''
if ($v.Count -ne 1 -or $r.Count -ne 1 -or $v[0] -notmatch '^\d+\.\d+\.\d+$' -or $r[0] -notmatch '^\d+$') { throw 'Invalid version' }
$names = @("luci-app-getlab-${v}-r${r}.apk")
if ($Language) {
    $Language = $Language.ToLowerInvariant()
    $names += "luci-i18n-getlab-${Language}-${v}-r${r}.apk"
}
$options = @('-F','none','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no')
$manifest = @(Get-Content dist/current.txt)
$hashes = @{}
foreach ($name in $names) {
    if ($manifest -cnotcontains $name) { throw "Missing from current build: $name" }
    $hashes[$name] = (Get-FileHash "dist/$name" -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hashes[$name] -ne ((Get-Content "dist/$name.sha256" -Raw) -split '\s+')[0]) { throw "Checksum mismatch: $name" }
}
$check = 'set -e; grep -qs VirtualBox /tmp/sysinfo/model /sys/class/dmi/id/product_name; test -f /etc/openwrt_release; '
$deps = ($mk -match '^LUCI_DEPENDS:=') -replace '^LUCI_DEPENDS:=',''
if ($deps.Count -ne 1 -or $deps[0] -cnotmatch '^\+[a-z0-9._-]+( \+[a-z0-9._-]+)*$') { throw 'Invalid LUCI_DEPENDS' }
foreach ($dep in ($deps[0] -split ' ')) {
    $check += "apk info -e $($dep.Substring(1)); "
}
$legacy = @{
 '/www/luci-static/resources/view/getlab/dashboard.js'='55756568dc27866f74d3daff86c7028980e3fc1ab0270a4d3b739958c5807166'
 '/usr/share/luci/menu.d/luci-app-getlab.json'='5d69aebfec787b68c75f441dde15ed81d924a923dccf07e03bdf503b7fc489c8'
 '/usr/share/rpcd/acl.d/luci-app-getlab.json'='02fc201bad45847b44e0e8b0c0404bbe142f0dbdc97e34b0d5ce884d65503c25'
}
$check += 'if ! apk info -e luci-app-getlab; then '
foreach ($f in $legacy.Keys) {
    $check += "if test -e '$f'; then echo '$($legacy[$f])  $f' | sha256sum -c -; fi; "
}
$check += 'fi'
& ssh @options $vm $check
if ($LASTEXITCODE -ne 0) { throw 'Check VM model, packages or modified legacy files.' }
# Verify every transfer before upgrading r4. Release its LMO before installing a translation.
$verify = 'set -e; '
$install = ''
$paths = ''
foreach ($name in $names) {
    $remote = "/tmp/$name"
    & scp @options -O "dist/$name" "${vm}:$remote"
    if ($LASTEXITCODE -ne 0) { throw "Transfer failed: $name" }
    $verify += "echo '$($hashes[$name])  $remote' | sha256sum -c -; "
    $install += "apk add --no-network --allow-untrusted --repositories-file /dev/null '$remote'; rm -f '$remote'; "
    $paths += " '$remote'"
}
if ($Language) {
    $install = "if apk info -e luci-i18n-getlab-$Language; then apk add --no-network --allow-untrusted --repositories-file /dev/null $paths; rm -f $paths; else $install fi; "
}
& ssh @options $vm ($verify + $install + 'apk info --repositories-file /dev/null -L luci-app-getlab')
if ($LASTEXITCODE -ne 0) { throw 'Package verification or installation failed' }
