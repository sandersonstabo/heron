param([string]$Version)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$processor = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
if ($processor -ne 'AMD64') { throw "heron: unsupported CPU $processor. Heron requires x86-64." }

$releases = if ($env:HERON_RELEASES) { $env:HERON_RELEASES } else { 'https://github.com/sandersonstabo/heron/releases' }
if (-not $releases.StartsWith('https://')) { throw 'heron: use an HTTPS release mirror or unset HERON_RELEASES' }
$url = "$releases/latest/download"
if ($Version) {
    $number = $Version -replace '^v', ''
    if ($number -notmatch '^(0|[1-9]\d{0,17})(\.(0|[1-9]\d{0,17})){2}$') { throw 'heron: expected a version such as 1.2.3' }
    $url = "$releases/download/v$number"
}

$folder = if ($env:HERON_INSTALL) { $env:HERON_INSTALL } else { Join-Path $env:LOCALAPPDATA 'Programs\heron' }
$folder = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($folder)
$asset = 'heron-windows-x86_64.exe'
$work = Join-Path $folder ('.heron-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $work | Out-Null
try {
    foreach ($name in "$asset.sha256", $asset) {
        try { Invoke-WebRequest -UseBasicParsing "$url/$name" -OutFile (Join-Path $work $name) }
        catch { throw "heron: could not download $name from $url. Check the version, network and free space, then retry. $_" }
    }
    $actual = (Get-FileHash -Algorithm SHA256 (Join-Path $work $asset)).Hash.ToLower()
    $expected = (Get-Content -Raw (Join-Path $work "$asset.sha256")).Trim()
    if ("$actual  $asset" -ne $expected) { throw 'heron: SHA-256 check failed. Retry from a trusted release source.' }
    Move-Item -Force (Join-Path $work $asset) (Join-Path $folder 'heron.exe')
}
finally { Remove-Item -Recurse -Force $work }

Write-Output "Installed $(Join-Path $folder 'heron.exe')"
$path = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($path -split ';') -notcontains $folder) {
    [Environment]::SetEnvironmentVariable('Path', (@($path, $folder) | Where-Object { $_ }) -join ';', 'User')
    Write-Output 'Added it to your Path. Open a new terminal to use it.'
}
