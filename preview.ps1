# Preview only. This script cannot switch the public launcher or port.
[CmdletBinding()]
param(
    [ValidatePattern('^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$')]
    [string]$ClientId,
    [ValidatePattern('^[0-9]{6,64}$')]
    [string]$OwnerId
)
$ErrorActionPreference = 'Stop'
$folder = Join-Path $PSScriptRoot 'instance'
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) { throw 'Install the preview environment per README.md first.' }
[void][IO.Directory]::CreateDirectory($folder)
$clientFile = Join-Path $folder 'preview-client.txt'
$ownerFile = Join-Path $folder 'preview-owner.txt'
$adminsFile = Join-Path $folder 'preview-admins.txt'
if ($ClientId) { [IO.File]::WriteAllText($clientFile, $ClientId) }
if ($OwnerId) { [IO.File]::WriteAllText($ownerFile, $OwnerId) }

$save = @{}
foreach ($key in 'LOTL_TUNNEL','LOTL_DATABASE','LOTL_GOOGLE_ID','LOTL_OWNER_SUB','LOTL_PREVIEW_ADMINS') {
    $save[$key] = [Environment]::GetEnvironmentVariable($key)
}
try {
    $env:LOTL_TUNNEL = '0'
    $env:LOTL_DATABASE = Join-Path $folder 'preview.sqlite3'
    $env:LOTL_GOOGLE_ID = if (Test-Path -LiteralPath $clientFile) { [IO.File]::ReadAllText($clientFile).Trim() }
    $env:LOTL_OWNER_SUB = if (Test-Path -LiteralPath $ownerFile) { [IO.File]::ReadAllText($ownerFile).Trim() }
    $env:LOTL_PREVIEW_ADMINS = if (Test-Path -LiteralPath $adminsFile) { [IO.File]::ReadAllText($adminsFile).Trim() }
    $probe = [Net.Sockets.TcpClient]::new()
    try {
        try { $probe.Connect('127.0.0.1',5057) } catch [Net.Sockets.SocketException] {}
        if ($probe.Connected) { throw 'A preview already uses port 5057. Stop it in its own terminal before starting another.' }
    } finally { $probe.Dispose() }
    Write-Output 'Preview: http://localhost:5057/account  (Ctrl+C to stop)'
    & $python (Join-Path $PSScriptRoot 'serve.py')
    if ($LASTEXITCODE -ne 0) { throw 'Preview failed to start or exited unexpectedly.' }
} finally {
    foreach ($key in $save.Keys) { [Environment]::SetEnvironmentVariable($key, $save[$key]) }
}
