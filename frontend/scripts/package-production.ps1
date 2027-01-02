$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$envFile = '.env.production'
if (-not (Test-Path $envFile)) { throw 'Missing .env.production.' }
$line = Get-Content $envFile | Where-Object { $_ -match '^\s*VITE_API_BASE_URL\s*=' } | Select-Object -First 1
$value = if ($line) { ($line -split '=', 2)[1].Trim().Trim('"') } else { '' }
$uri = $null
if (-not [Uri]::TryCreate($value, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -ne 'https' -or $uri.Host -ne 'api.salonsys.isywarecloud.com') { throw 'VITE_API_BASE_URL must be https://api.salonsys.isywarecloud.com.' }
if (Test-Path 'dist') { Remove-Item 'dist' -Recurse -Force }
npm run build
$js = Get-ChildItem 'dist/assets/*.js'
if (-not ($js | Select-String -Pattern 'https://api\.salonsys\.isywarecloud\.com' -Quiet)) { throw 'Compiled build is missing the Platform API origin.' }
if ($js | Select-String -Pattern 'http://api\.salonsys\.isywarecloud\.com|http://salonapi\.isywarecloud\.com' -Quiet) { throw 'Compiled build contains a stale HTTP API origin.' }
if (Test-Path 'dist/dist') { throw 'Nested dist/dist detected.' }
$html = Get-Content 'dist/index.html' -Raw
foreach ($asset in [regex]::Matches($html, '(?:src|href)="([^"]+\.(?:js|css))"')) {
  $relative = $asset.Groups[1].Value.TrimStart('/') -replace '/', '\\'
  if (-not (Test-Path (Join-Path 'dist' $relative))) { throw "Missing referenced asset: $($asset.Groups[1].Value)" }
}
Write-Host 'Platform production build verified.'
