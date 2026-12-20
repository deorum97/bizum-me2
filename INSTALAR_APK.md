# Generar el APK de BizumMe

Comandos para la terminal de Android Studio (View → Tool Windows → Terminal)
o PowerShell, desde la carpeta raíz del proyecto.

## 1. Preparar el proyecto (cada vez que cambie el código)

```powershell
npm install
npm run build        # ng build + npx cap sync
```

## 2. Crear la clave de firma (solo la primera vez)

Esta clave firma todas las versiones del APK. **Guárdala con copia de
seguridad**: si se pierde, los móviles que ya tienen la app no podrán
actualizarla y habrá que desinstalarla (perdiendo las fotos aún sin subir).

```powershell
cd android
keytool -genkeypair -v -keystore bizumme-release.jks -alias bizumme -keyalg RSA -keysize 2048 -validity 10000
```

(`keytool` viene con Android Studio, en `C:\Program Files\Android\Android Studio\jbr\bin`.)

Crea `android/keystore.properties` (no se sube a git) con:

```properties
storeFile=bizumme-release.jks
storePassword=LA_CONTRASEÑA_QUE_ELEGISTE
keyAlias=bizumme
keyPassword=LA_CONTRASEÑA_QUE_ELEGISTE
```

## 3. Registrar la huella en Firebase (solo la primera vez)

Sin esto, «Iniciar sesión con Google» falla en el APK firmado.

```powershell
keytool -list -v -keystore bizumme-release.jks -alias bizumme
```

Copia la línea `SHA1:` y añádela en Firebase Console → Configuración del
proyecto → Tus apps → app Android `com.deorum.bizumme` → «Agregar huella
digital». Añade también la `SHA-256`. Después descarga el nuevo
`google-services.json` y reemplaza `android/app/google-services.json`.

## 4. Generar el APK

```powershell
cd android
.\gradlew.bat assembleRelease
```

El APK queda en `android/app/build/outputs/apk/release/app-release.apk`.

Para sacar una nueva versión, sube `versionCode` (y `versionName`) en
`android/app/build.gradle` antes de compilar: así se instala encima de la
anterior sin perder datos.

## 5. Instalarlo en un móvil

Pasa el `.apk` al móvil (WhatsApp, Drive, cable…), ábrelo y permite
«Instalar apps desconocidas» cuando Android lo pida.
