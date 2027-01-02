param([switch]$Build, [switch]$All, [string[]]$Modules=@("dashboard"), [ValidatePattern('^[a-z]{2,3}(-[a-z0-9]+)*\z')][string]$Language)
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
$manifest = Get-Content dist/manifest.json -Raw | ConvertFrom-Json
$v = $manifest.version
$mk = Get-Content Makefile
$version = ($mk -match '^PKG_VERSION:=') -replace '^PKG_VERSION:=',''
$revision = ($mk -match '^PKG_RELEASE:=') -replace '^PKG_RELEASE:=',''
if ($v -notmatch '^\d+\.\d+\.\d+-r\d+\z' -or $v -ne "$($version[0])-r$($revision[0])") { throw 'Invalid version' }
if ((Get-FileHash dist/manifest.json).Hash -ne ((Get-Content dist/manifest.json.sha256) -split ' ')[0]) { throw 'Manifest checksum mismatch' }
$index = @{}
foreach ($item in $manifest.packages) {
    if ($item.name -cnotmatch '^[a-z0-9][a-z0-9.-]*\z' -or $item.file -cne "$($item.name)-$v.apk" -or $item.version -ne $v -or $index.ContainsKey($item.name)) { throw 'Invalid package' }
    $index[$item.name] = $item
}
$selected = @{}
$visiting = @{}
function Select-GetLabPackage([string]$Id) {
    if (!$index.ContainsKey($Id)) { throw "Missing dependency $Id" }
    if ($selected[$Id]) { return }
    if ($visiting[$Id]) { throw "Dependency cycle" }
    $visiting[$Id] = $true
    foreach ($dep in $index[$Id].internal) { Select-GetLabPackage $dep }
    $selected[$Id] = $true
    $visiting.Remove($Id)
}
$apps = @($manifest.packages | Where-Object type -eq 'app')
if ($All) { $Modules = $apps.module }
foreach ($key in $Modules) {
    $match = @($apps | Where-Object module -eq $key)
    if ($match.Count -ne 1) { throw "Unknown module $key" }
    Select-GetLabPackage $match[0].name
}
if ($Language) {
    $translations = @($manifest.packages | Where-Object { $_.language -eq $Language -and $selected[$_.parent] })
    if (!$translations.Count) { throw 'Language unavailable' }
    foreach ($item in $translations) { Select-GetLabPackage $item.name }
}
$items = @($manifest.packages | Where-Object { $selected[$_.name] })
if (!$items.Count) { throw 'No packages selected' }
$names = $items.file
$options = @('-F','none','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no')
$hashes = @{}
foreach ($item in $items) {
    $name = $item.file
    $hashes[$name] = (Get-FileHash "dist/$name" -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hashes[$name] -ne $item.sha256) { throw "Checksum mismatch: $name" }
}
$check = 'set -e; grep -qs VirtualBox /tmp/sysinfo/model /sys/class/dmi/id/product_name; test -f /etc/openwrt_release; '
foreach ($dep in ($items.external | Sort-Object -Unique)) {
    if ($dep -cnotmatch '^[a-z0-9][a-z0-9.-]*\z') { throw 'Invalid dependency' }
    $check += "apk info -e $dep; "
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
$verify = 'set -e; '
$paths = ''
foreach ($name in $names) {
    $remote = "/tmp/$name"
    & scp @options -O "dist/$name" "${vm}:$remote"
    if ($LASTEXITCODE -ne 0) { throw "Transfer failed: $name" }
    $verify += "echo '$($hashes[$name])  $remote' | sha256sum -c -; "
    $paths += " '$remote'"
}
$install = "apk add --no-network --allow-untrusted --repositories-file /dev/null $paths; rm -f $paths; "
& ssh @options $vm ($verify + $install + 'apk info --repositories-file /dev/null -L ' + ($items.name -join ' '))
if ($LASTEXITCODE -ne 0) { throw 'Package verification or installation failed' }
