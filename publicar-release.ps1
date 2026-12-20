# Sube los cambios a GitHub y publica BizumMe.apk como release v<versionName>.
$ErrorActionPreference = 'Continue'
$root = $PSScriptRoot
Set-Location $root
Start-Transcript -Path (Join-Path $root 'publicar-release.log') -Force | Out-Null

function Run($cmd) { cmd /c "$cmd 2>&1" | Out-Host; return $LASTEXITCODE }
function Fallo($texto) {
  Write-Host ""; Write-Host "RESULTADO: ERROR - $texto" -ForegroundColor Red
  Stop-Transcript | Out-Null; exit 1
}

$apk = Join-Path $root 'BizumMe.apk'
if (-not (Test-Path $apk)) { Fallo 'No existe BizumMe.apk. Ejecuta antes generar-apk.bat.' }

$gradle = Get-Content (Join-Path $root 'android\app\build.gradle') -Raw
$version = [regex]::Match($gradle, 'versionName\s+"([^"]+)"').Groups[1].Value
$code = [regex]::Match($gradle, 'versionCode\s+(\d+)').Groups[1].Value
if (-not $version) { Fallo 'No encuentro versionName en android/app/build.gradle' }
$tag = "v$version"
Write-Host "Versión: $version (versionCode $code) -> release $tag"

Write-Host ""; Write-Host '==== 1/4 Comprobar GitHub CLI ====' -ForegroundColor Cyan
if ((Run 'gh auth status') -ne 0) {
  Fallo 'GitHub CLI no tiene sesión. Abre una terminal, ejecuta "gh auth login" y vuelve a lanzar este script.'
}
cmd /c "gh release view $tag >nul 2>&1"
if ($LASTEXITCODE -eq 0) {
  Fallo "La release $tag ya existe. Sube versionCode y versionName en android/app/build.gradle, genera el APK y vuelve a publicar."
}

Write-Host ""; Write-Host '==== 2/4 Comprobar que la clave de firma no se sube ====' -ForegroundColor Cyan
foreach ($secreto in @('android/keystore.properties', 'android/bizumme-release.jks')) {
  cmd /c "git check-ignore -q $secreto"
  if ($LASTEXITCODE -ne 0) { Fallo "$secreto no está en .gitignore: no publico para no subir la clave." }
}
Write-Host 'OK: keystore.properties y la clave .jks están ignorados.'

Write-Host ""; Write-Host '==== 3/4 Sincronizar, commit y push ====' -ForegroundColor Cyan
# Trae lo que haya en GitHub. Si tu rama local no tiene commits propios sin subir,
# se mueve a origin/master SIN tocar tus archivos (reset --mixed).
if ((Run 'git fetch origin') -ne 0) { Fallo 'git fetch' }
$propios = (cmd /c "git rev-list --count origin/master..HEAD").Trim()
if ($propios -eq '0') {
  Run 'git reset -q origin/master' | Out-Null
  Write-Host 'Copia local sincronizada con GitHub (tus archivos no se han tocado).'
} else {
  if ((Run 'git pull --rebase origin master') -ne 0) { Fallo 'git pull --rebase: resuelve los conflictos y vuelve a lanzar el script.' }
}
$archivos = @(
  'README.md', 'INSTALAR_APK.md', 'RELEASE_NOTES.md', '.gitignore', '.gitattributes',
  'generar-apk.bat', 'generar-apk.ps1', 'publicar-release.bat', 'publicar-release.ps1',
  'package.json', 'package-lock.json', 'capacitor.config.ts',
  'android/.gitignore', 'android/app/build.gradle', 'android/app/google-services.json',
  'android/app/capacitor.build.gradle', 'android/capacitor.settings.gradle', 'android/gradle.properties', 'android/settings.gradle',
  'src'
)
$lista = ($archivos | ForEach-Object { "`"$_`"" }) -join ' '
if ((Run "git -c core.autocrlf=true add -- $lista") -ne 0) { Fallo 'git add' }
cmd /c "git diff --cached --quiet"
if ($LASTEXITCODE -ne 0) {
  if ((Run "git commit -m ""BizumMe $version""") -ne 0) { Fallo 'git commit' }
} else {
  Write-Host 'No hay cambios nuevos que subir.'
}
if ((Run 'git push origin HEAD') -ne 0) { Fallo 'git push (¿hay cambios en GitHub que no tienes? prueba "git pull" primero)' }

Write-Host ""; Write-Host "==== 4/4 Crear release $tag ====" -ForegroundColor Cyan
# Notas de la release: RELEASE_NOTES.md (edítalo antes de cada versión).
$notas = Join-Path $root 'RELEASE_NOTES.md'
if (-not (Test-Path $notas)) {
  $notas = Join-Path $env:TEMP 'bizumme-notas.md'
  "## BizumMe $version`n`n**[Descargar BizumMe.apk](https://github.com/deorum97/bizum-me2/releases/download/$tag/BizumMe.apk)**" |
    Set-Content -Path $notas -Encoding UTF8
}

if ((Run "gh release create $tag ""$apk#BizumMe.apk"" --title ""BizumMe $version"" --notes-file ""$notas"" --target master") -ne 0) {
  Fallo 'gh release create'
}
Write-Host ""
Write-Host "RESULTADO: OK - release $tag publicada: https://github.com/deorum97/bizum-me2/releases/tag/$tag" -ForegroundColor Green
Stop-Transcript | Out-Null
