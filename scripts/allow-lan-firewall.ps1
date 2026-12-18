$ErrorActionPreference = 'Stop'

$profile = @(Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -eq 'Internet' -or $_.IPv4Connectivity -eq 'LocalNetwork' })
if (-not $profile) {
    throw '未检测到已连接的网络。请连接校园或家庭专用 Wi-Fi 后再试。'
}
if (@($profile | Where-Object { $_.NetworkCategory -eq 'Public' }).Count -gt 0) {
    throw '当前网络是公用网络；为保护设备，本脚本不会在公用网络开放服务。请改用可信的家庭或专用网络。'
}
if (@($profile | Where-Object { $_.NetworkCategory -eq 'DomainAuthenticated' }).Count -gt 0) {
    throw '当前网络由组织管理。请联系管理员设置访问规则，不自动更改组织网络防火墙。'
}
if (-not ([Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw '添加 Windows 防火墙规则需要管理员权限。请在受信任的专用网络中以管理员身份打开 PowerShell，再运行此脚本。'
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$existing = Get-NetFirewallRule -DisplayName '掌上校园局域网 (TCP 4173)' -ErrorAction SilentlyContinue
if ($existing) {
    $existing | Remove-NetFirewallRule
}
New-NetFirewallRule `
    -DisplayName '掌上校园局域网 (TCP 4173)' `
    -Description '只允许本地子网通过 Node.js HTTP 访问掌上校园静态网页；仅应用于专用网络。' `
    -Direction Inbound `
    -Action Allow `
    -Program $node `
    -Protocol TCP `
    -LocalPort 4173 `
    -RemoteAddress LocalSubnet `
    -Profile Private `
    -ErrorAction Stop | Out-Null
Write-Output '已为本地子网开放 TCP 4173（仅专用网络、仅 Node.js）。关闭此规则：Remove-NetFirewallRule -DisplayName "掌上校园局域网 (TCP 4173)"'