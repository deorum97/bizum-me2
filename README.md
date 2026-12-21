<div align="center">

# BizumMe

**Apunta lo que te deben tus amigos y recuérdaselo con un toque.**

App Android para llevar la cuenta de los gastos compartidos: quién ha pagado,
quién falta y cuánto te debe cada uno. Funciona sin internet.

[![Última versión](https://img.shields.io/github/v/release/deorum97/bizum-me2?style=for-the-badge&label=versi%C3%B3n&color=020631)](https://github.com/deorum97/bizum-me2/releases/latest)

[![Descargar APK](https://img.shields.io/badge/Descargar_APK-%C3%BAltima_versi%C3%B3n-2ea44f?style=for-the-badge&logo=android&logoColor=white)](https://github.com/deorum97/bizum-me2/releases/latest/download/BizumMe.apk)
&nbsp;
[![Versiones anteriores](https://img.shields.io/badge/Versiones_anteriores-todas_las_releases-555555?style=for-the-badge&logo=github)](https://github.com/deorum97/bizum-me2/releases)

</div>

---

## Qué hace

- **Gastos compartidos.** Crea un gasto (cena, viaje, regalo…), elige con
  quién lo compartes y la app lo reparte a partes iguales (o pon lo que debe
  cada uno). Marca quién ha pagado con un toque.
- **Fotos del ticket.** Haz una foto o elígela de la galería y queda guardada
  con el gasto.
- **Amigos.** Ve de un vistazo cuánto te debe cada amigo en total.
- **Recordar pago.** Un botón abre WhatsApp (o la app que elijas) con un
  mensaje que ya incluye el importe y el detalle de lo pendiente.
- **Sin internet.** Puedes ver, crear y editar gastos sin conexión; todo se
  sincroniza solo cuando vuelve la red. Las fotos hechas sin conexión se suben
  después automáticamente.
- **Sesión guardada.** Inicias sesión una vez (con Google o con correo) y la
  app abre directamente en tus gastos.
- **Modo oscuro.** En Perfil › Apariencia: Automático (sigue al móvil), Claro
  u Oscuro.

## Instalar en el móvil

1. En el móvil Android, pulsa **Descargar APK** (arriba).
2. Abre el archivo descargado `BizumMe.apk`.
3. Si Android lo pide, permite **«Instalar apps desconocidas»** para el
   navegador o la app desde la que lo abres.
4. Pulsa **Instalar** y abre BizumMe.

Requisitos: Android 7.0 o superior.

### Actualizar

Descarga el APK de la nueva versión e instálalo encima: se conservan la sesión
y los datos.

### Volver a una versión anterior

Si una versión nueva funciona mal:

1. Abre la app con internet un momento para que se sincronice todo lo
   pendiente (sobre todo fotos hechas sin conexión).
2. Desinstala BizumMe. Android no permite instalar una versión más antigua
   encima de una más nueva. Tus gastos y amigos están en la nube, no se pierden.
3. Entra en [**Versiones anteriores**](https://github.com/deorum97/bizum-me2/releases),
   abre la versión que quieras y descarga su `BizumMe.apk` en *Assets*.
4. Instálala e inicia sesión de nuevo.

---

## Para desarrolladores

Hecha con **Ionic 8 + Angular 20 + Capacitor 8** y **Firebase**
(Authentication, Firestore con caché offline y Storage).

### Requisitos

- Node.js y npm
- Android Studio (Gradle descarga solo el JDK 21 que necesita)
- GitHub CLI (`gh`) con sesión iniciada, para publicar releases

### Desarrollo

```bash
npm install
npm start            # versión web en el navegador
npm run build        # compila y copia al proyecto Android (cap sync)
```

### Generar el APK

Haz doble clic en **`generar-apk.bat`**. Instala dependencias, compila, comprueba
que la huella de la clave de firma está registrada en Firebase (si no, el login
con Google fallaría) y deja el resultado en `BizumMe.apk`. El detalle queda en
`generar-apk.log`.

La firma usa `android/keystore.properties` y la clave `android/bizumme-release.jks`.
**Ninguno de los dos se sube a git**: guarda una copia de seguridad, porque sin
esa clave no se pueden publicar actualizaciones que se instalen encima.
Más detalles en [INSTALAR_APK.md](INSTALAR_APK.md).

### Publicar una nueva versión

1. Sube `versionCode` (+1) y `versionName` en `android/app/build.gradle`.
2. Escribe las novedades en `RELEASE_NOTES.md`.
3. Ejecuta `generar-apk.bat`.
4. Ejecuta `publicar-release.bat`: sincroniza con GitHub, hace commit y push de
   los cambios y crea la release `v<versionName>` con `BizumMe.apk` adjunto.

El botón **Descargar APK** de este README apunta siempre a la última release,
y las anteriores siguen disponibles en la página de releases.
