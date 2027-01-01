# Cria (na primeira vez) e inicia um Postgres local para o app, na porta 54330.
# Reaproveita os binarios do Postgres portatil do projeto Minhas-Terapias.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\banco.ps1 [-Parar]
param([switch]$Parar)
$ErrorActionPreference = 'Stop'

$root   = Split-Path -Parent $PSScriptRoot
$pgBin  = if ($env:PG_BIN) { $env:PG_BIN } else { 'C:\IBM Bob\projetos\Minhas-Terapias\portatil\Oleos-Essenciais\pgsql\bin' }
$data   = Join-Path $root 'dados'
$pgData = Join-Path $data 'pg'
$logs   = Join-Path $root 'logs'
$port   = 54330
$dbName = 'festas'

if (-not (Test-Path (Join-Path $pgBin 'initdb.exe'))) { throw "Postgres nao encontrado em $pgBin. Defina PG_BIN." }
New-Item -ItemType Directory -Force $data, $logs | Out-Null

if ($Parar) {
  & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData stop -m fast
  exit 0
}

$pwFile = Join-Path $data 'db_senha.txt'
if (-not (Test-Path $pwFile)) {
  $b = New-Object byte[] 16
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  Set-Content -Path $pwFile -Value (($b | ForEach-Object { $_.ToString('x2') }) -join '') -Encoding ASCII
}
$pw = (Get-Content $pwFile -Raw).Trim()
$env:PGPASSWORD = $pw

if (-not (Test-Path (Join-Path $pgData 'PG_VERSION'))) {
  Write-Host 'Primeiro uso: criando o banco...'
  $pwTmp = Join-Path $data 'pw.tmp'
  Set-Content -Path $pwTmp -Value $pw -Encoding ASCII
  & (Join-Path $pgBin 'initdb.exe') -D $pgData -U postgres --pwfile=$pwTmp -E UTF8 --locale=C -A scram-sha-256 | Out-Null
  Remove-Item $pwTmp -Force
  if ($LASTEXITCODE -ne 0) { throw 'initdb falhou.' }
}

$status = & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData status 2>&1
if ($LASTEXITCODE -ne 0) {
  # Sem -Wait: o Postgres fica como processo filho e o -Wait nunca retornaria.
  $p = Start-Process -FilePath (Join-Path $pgBin 'pg_ctl.exe') -WindowStyle Hidden -PassThru `
    -ArgumentList "-D `"$pgData`" -o `"-p $port -c listen_addresses=127.0.0.1`" -l `"$logs\postgres.log`" start"
  $null = $p.Handle
  $p.WaitForExit()
  Start-Sleep -Seconds 2
}

$exists = & (Join-Path $pgBin 'psql.exe') -h 127.0.0.1 -p $port -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$dbName'"
if (-not $exists) {
  & (Join-Path $pgBin 'createdb.exe') -h 127.0.0.1 -p $port -U postgres $dbName
}

# Gera o .env se ainda nao existir
$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) {
  $b = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  $jwt = ($b | ForEach-Object { $_.ToString('x2') }) -join ''
  @"
DATABASE_URL=postgres://postgres:$pw@127.0.0.1:$port/$dbName
PORT=3100
JWT_SECRET=$jwt
BUSINESS_NAME=Festas Personalizadas
"@ | Set-Content -Path $envFile -Encoding ASCII
  Write-Host '.env criado.'
}
Write-Host "Banco pronto em 127.0.0.1:$port/$dbName"
