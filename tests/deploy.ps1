# Exercise the real deploy script without network access or real VM configuration.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$dir = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$null = New-Item -ItemType Directory -Path "$dir/scripts","$dir/dist"
Copy-Item "$root/Makefile" $dir
Copy-Item "$root/scripts/deploy.ps1" "$dir/scripts/"
Copy-Item "$root/dist/manifest.json*" "$dir/dist/"
foreach ($item in (Get-Content "$dir/dist/manifest.json" -Raw | ConvertFrom-Json).packages) {
    Copy-Item "$root/dist/$($item.file)" "$dir/dist/"
}
'{"VmIp":"192.0.2.10"}' | Set-Content "$dir/scripts/deploy.local.json"
function ssh {
    if ($args -notcontains 'StrictHostKeyChecking=yes') { throw 'Missing host verification' }
    $global:commands += $args[-1]
    $global:LASTEXITCODE = 0
}
function scp {
    $global:files += $args[-2]
    $global:LASTEXITCODE = 0
}
try {
    foreach ($options in @(@{},@{Modules='dashboard'},@{All=$true},@{Language='ru'})) {
        $global:files = @()
        $global:commands = @()
        & "$dir/scripts/deploy.ps1" @options
        if ($files.Count -ne (3 + [int]($options.ContainsKey('Language'))) -or $commands.Count -ne 2 -or $commands[0] -notmatch 'VirtualBox' -or $commands[1] -notmatch 'sha256sum.*apk add') { throw "Unexpected plan $files $commands" }
    }
    'Offline deploy checks OK'
} finally {
    Set-Location $root
    if ((Split-Path $dir -Leaf) -match '^[a-f0-9-]{36}$') { Remove-Item -LiteralPath $dir -Recurse -Force }
}
