# Genera el APK firmado de BizumMe.
# Firma con la clave de android/keystore.properties (o la de depuración si no
# existe) solo si su SHA-1 está registrado en Firebase (google-services.json).
$ErrorActionPreference = 'Continue'
$root = $PSScriptRoot
Set-Location $root
Start-Transcript -Path (Join-Path $root 'generar-apk.log') -Force | Out-Null

function Paso($texto) { Write-Host ""; Write-Host "==== $texto ====" -ForegroundColor Cyan }
# Ejecuta un comando por cmd para que su salida (y errores) quede en el log.
function Run($cmd) { cmd /c "$cmd 2>&1" | Out-Host; return $LASTEXITCODE }
function Fallo($texto) {
  Write-Host ""; Write-Host "RESULTADO: ERROR - $texto" -ForegroundColor Red
  Stop-Transcript | Out-Null; exit 1
}

try {
  # Java para Gradle: tiene que ser 21-24. Capacitor 8 compila con Java 21 y
  # Gradle 8.14 no funciona con Java 25. Se busca en Android Studio, en los
  # JDK que descarga Gradle (~\.gradle\jdks) y en Temurin.
  $candidatos = @(
    "$env:ProgramFiles\Android\Android Studio1\jbr",
    "$env:ProgramFiles\Android\Android Studio\jbr",
    "$env:LOCALAPPDATA\Programs\Android Studio\jbr"
  )
  $gradleJdks = Join-Path $env:USERPROFILE '.gradle\jdks'
  if (Test-Path $gradleJdks) {
    foreach ($d in Get-ChildItem $gradleJdks -Directory) {
      $candidatos += $d.FullName
      $candidatos += Get-ChildItem $d.FullName -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
    }
  }
  foreach ($base in @("$env:ProgramFiles\Eclipse Adoptium", "$env:LOCALAPPDATA\Programs\Eclipse Adoptium", "$env:ProgramFiles\Java")) {
    if (Test-Path $base) {
      $candidatos += Get-ChildItem $base -Directory | ForEach-Object { $_.FullName }
    }
  }
  $env:JAVA_HOME = $null
  foreach ($c in $candidatos) {
    if (-not (Test-Path "$c\bin\java.exe") -or -not (Test-Path "$c\lib\jvm.cfg")) { continue }
    $v = cmd /c "`"$c\bin\java.exe`" -version 2>&1" | Out-String
    if ($LASTEXITCODE -eq 0 -and $v -match 'version "(21|22|23|24)[\."]') {
      $env:JAVA_HOME = $c; break
    }
    Write-Host "Descarto $c ($(($v -split "`n")[0].Trim()))"
  }
  if (-not $env:JAVA_HOME) {
    Fallo 'No encuentro un Java 21 que funcione. Revisa en Android Studio: Settings > Build Tools > Gradle > Gradle JDK.'
  }
  if (-not $env:JAVA_HOME) { Fallo 'No encuentro Java (JAVA_HOME ni el jbr de Android Studio).' }
  $env:Path = "$env:JAVA_HOME\bin;$env:Path"
  Write-Host "JAVA_HOME = $env:JAVA_HOME"

  Paso '1/5 npm install'
  if ((Run 'npm install --no-audit --no-fund') -ne 0) { Fallo 'npm install' }

  Paso '2/5 Compilar la app (ng build)'
  if ((Run 'npx ng build') -ne 0) { Fallo 'ng build' }

  Paso '3/5 Copiar al proyecto Android (cap sync)'
  if ((Run 'npx cap sync android') -ne 0) { Fallo 'cap sync' }

  Paso '4/5 Comprobar la clave de firma'
  $props = Join-Path $root 'android\keystore.properties'
  $cfg = @{}
  if (Test-Path $props) {
    Write-Host 'Uso la clave de android\keystore.properties (no se modifica).'
    foreach ($line in Get-Content $props) {
      if ($line -match '^\s*([^#=]+?)\s*=\s*(.*)$') { $cfg[$matches[1]] = $matches[2].Trim() }
    }
    $keystore = $cfg['storeFile']
    if (-not [System.IO.Path]::IsPathRooted($keystore)) { $keystore = Join-Path $root "android\$keystore" }
  } else {
    Write-Host 'No hay keystore.properties: uso la clave de depuración de Android Studio.'
    $keystore = Join-Path $env:USERPROFILE '.android\debug.keystore'
    $cfg = @{ storePassword = 'android'; keyAlias = 'androiddebugkey'; keyPassword = 'android' }
    @(
      "storeFile=$($keystore.Replace('\', '/'))",
      'storePassword=android',
      'keyAlias=androiddebugkey',
      'keyPassword=android'
    ) | Set-Content -Path $props -Encoding ASCII
  }
  if (-not (Test-Path $keystore)) { Fallo "No existe la clave $keystore" }

  # La contraseña se pasa por variable de entorno para que no salga en el log.
  # El JDK moderno ya no muestra el SHA-1, así que se exporta el certificado
  # y se calcula su huella.
  $cert = Join-Path $env:TEMP 'bizumme-cert.der'
  Remove-Item $cert -ErrorAction SilentlyContinue
  $env:BIZUMME_STOREPASS = $cfg['storePassword']
  $out = cmd /c "keytool -exportcert -keystore ""$keystore"" -alias ""$($cfg['keyAlias'])"" -storepass:env BIZUMME_STOREPASS -file ""$cert"" 2>&1" | Out-String
  Remove-Item Env:BIZUMME_STOREPASS
  if (-not (Test-Path $cert)) { Fallo "No pude leer la clave (¿contraseña o alias incorrectos?). keytool dice: $out" }
  $sha1 = (Get-FileHash -Algorithm SHA1 $cert).Hash.ToLower()
  Remove-Item $cert -ErrorAction SilentlyContinue
  Write-Host "SHA-1 de la clave de firma: $sha1"

  $gs = Get-Content (Join-Path $root 'android\app\google-services.json') -Raw | ConvertFrom-Json
  $registradas = @($gs.client.oauth_client | Where-Object { $_.android_info } |
                   ForEach-Object { $_.android_info.certificate_hash.ToLower() })
  Write-Host "Registradas en Firebase: $($registradas -join ', ')"
  if ($registradas -notcontains $sha1) {
    Fallo "La huella $sha1 NO está en google-services.json. Añádela en Firebase y descarga de nuevo el archivo; sin eso falla el login con Google."
  }
  Write-Host 'Coincide con Firebase: el login con Google funcionará.' -ForegroundColor Green

  Paso '5/5 Generar el APK (gradlew assembleRelease)'
  Set-Location (Join-Path $root 'android')
  if ((Run 'gradlew.bat assembleRelease') -ne 0) { Fallo 'gradlew assembleRelease' }
  Set-Location $root

  $apk = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'
  if (-not (Test-Path $apk)) { Fallo "No aparece $apk" }
  $destino = Join-Path $root 'BizumMe.apk'
  Copy-Item $apk $destino -Force
  $mb = [math]::Round((Get-Item $destino).Length / 1MB, 1)
  Write-Host ""
  Write-Host "RESULTADO: OK - APK en $destino ($mb MB)" -ForegroundColor Green
}
catch {
  Fallo $_.Exception.Message
}
Stop-Transcript | Out-Null
