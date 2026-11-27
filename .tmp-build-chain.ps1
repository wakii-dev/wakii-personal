$ErrorActionPreference = 'Continue'
Set-Location 'C:\Users\hoivk\Documents\wakii'

Write-Output '=== STEP 1: install ==='
corepack pnpm@12.14.0 --pm-on-fail=ignore install --frozen-lockfile --ignore-scripts 2>&1 | Select-Object -Last 3
if ($LASTEXITCODE -ne 0) {
  corepack pnpm@12.14.0 --pm-on-fail=ignore install --no-frozen-lockfile --ignore-scripts 2>&1 | Select-Object -Last 3
  if ($LASTEXITCODE -ne 0) { Write-Output 'INSTALL_FAIL'; exit 1 }
}

Write-Output '=== STEP 2: build:desktop:assets ==='
corepack pnpm@12.14.0 --pm-on-fail=ignore run build:desktop:assets 2>&1 | Select-Object -Last 3
if ($LASTEXITCODE -ne 0) { Write-Output 'ASSETS_FAIL'; exit 1 }

Write-Output '=== STEP 3: native prep ==='
python -I "$env:TEMP\wakii-prep-native-2.3.26.py" 2>&1 | Select-Object -Last 4

Write-Output '=== STEP 4: rehash ==='
node config/scripts/rehash-kit.mjs 2>&1 | Select-Object -Last 1

Write-Output '=== STEP 5: electron-builder ==='
$env:ORCA_REUSE_PREPARED_NATIVE_RUNTIME = '1'
corepack pnpm@12.14.0 --pm-on-fail=ignore exec electron-builder --config config/electron-builder.config.cjs --win 2>&1 | Select-Object -Last 3
if ($LASTEXITCODE -ne 0) { Write-Output 'BUILDER_FAIL'; exit 1 }

Write-Output '=== STEP 6: verify ==='
Get-ChildItem dist\orca-windows-setup.exe, dist\latest.yml | ForEach-Object { Write-Output "$($_.Name) $($_.Length) $($_.LastWriteTime)" }
Write-Output 'CHAIN_OK'
