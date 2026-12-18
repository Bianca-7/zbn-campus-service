$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$processes = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object {
    $_.CommandLine -and $_.CommandLine -match '(?i)scripts[\\/]serve-lan\.mjs'
})
if (-not $processes.Count) {
    Write-Output '未找到掌上校园的 Node 局域网服务进程。'
    exit 0
}
$stopped = 0
foreach ($process in $processes) {
    Stop-Process -Id $process.ProcessId -ErrorAction Stop
    $stopped++
}
Write-Output "已停止 $stopped 个掌上校园局域网服务进程。"