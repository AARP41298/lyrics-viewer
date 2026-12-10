# Lyrics Viewer

**Español** · [English](README.en.md)

**Letras sincronizadas de la canción que suena en YouTube Music**, en tu teléfono Android.

Pon una canción en YouTube Music, abre Lyrics Viewer y la letra avanza junto con la música.
Las letras en coreano, japonés, chino y otros alfabetos se muestran con una línea romanizada arriba, para que puedas cantarlas.

También funciona con Spotify y otros reproductores de música que muestran controles en la barra de notificaciones.

**[Descarga la versión más reciente](https://github.com/AARP41298/ytm-lyrics-android/releases/latest)** (el archivo `.apk`)

<p>
  <img src="docs/screenshots/word-synced.png" width="260" alt="Letra sincronizada por palabra con la palabra actual subrayada">
  <img src="docs/screenshots/korean.png" width="260" alt="Canción en coreano con romanización">
  <img src="docs/screenshots/japanese.png" width="260" alt="Canción en japonés con romanización">
</p>

## Funciones

### La letra sigue a la canción

- La línea actual se ilumina y la vista avanza con ella. Toca cualquier línea para saltar ahí.
- Con letras **sincronizadas por palabra**, cada palabra se ilumina al cantarse y la palabra que se está cantando aparece subrayada.
- Los **puntos de cuenta regresiva** bajo cada línea avisan cuándo empieza la siguiente. Después de una parte instrumental
  aparece un punto por segundo (hasta 20), así siempre sabes cuándo vuelve el canto.
- Reproduce, pausa, salta y adelanta desde la barra inferior, sin volver a YouTube Music.
- Las líneas que se cantan al mismo tiempo (duetos, ecos) aparecen juntas en un recuadro y se iluminan a la vez. Una línea toda entre paréntesis (un eco o coro) se ilumina sin mover la vista.

### Romanización para coreano, japonés y más

Las letras en coreano, japonés, chino, tailandés, hindi y bengalí incluyen una línea romanizada
(los sonidos escritos con letras latinas), con el texto original debajo.
Puedes cambiar cuál se ve más grande o desactivar la romanización.

### Elige la letra que quieras

<p>
  <img src="docs/screenshots/picker.png" width="260" alt="Lista para elegir letra">
  <img src="docs/screenshots/preview.png" width="260" alt="Vista previa antes de elegir">
</p>

Si la letra está mal o no aparece, abre **Elegir letra**. Verás todas las versiones encontradas para la canción:
si está sincronizada, cuánto difiere su duración de la canción y sus primeras líneas.
Toca una para verla completa antes de usarla, o busca tú mismo por título y artista.
Tu elección se recuerda.

### Funciona sin internet

<p>
  <img src="docs/screenshots/library.png" width="260" alt="Letras guardadas">
  <img src="docs/screenshots/menu.png" width="260" alt="Menú">
</p>

- Las letras se guardan la primera vez que suena una canción, así las canciones descargadas tienen letra sin internet.
- **Letras guardadas** muestra todas las canciones guardadas. Abre una para leerla o compartirla.
- **Exportar / Importar biblioteca** guarda todas tus letras en un archivo, para pasarlas a un teléfono nuevo.

### Compartir

Envía la letra por WhatsApp o cualquier otra app. En canciones con romanización, elige el formato:
original, romanizada o ambas.

### Ajustes

<img src="docs/screenshots/settings.png" width="260" align="right" alt="Ajustes">

- Romanización activada o no, y cuál línea va arriba
- Fuente y tamaño del texto
- Puntos de cuenta regresiva activados o no
- Estilo del subrayado de la palabra que se canta: ninguno, estático, animado al centro, o animado a la derecha (su largo indica cuánto dura la palabra), con una vista previa animada de cada uno
- Con un estilo animado: mostrar siempre el subrayado de las siguientes líneas, y resaltar con un brillo las palabras cortas que se sostienen mucho tiempo (brillan desde antes de cantarse)
- Desfase, por si la letra va adelantada o atrasada
- Estilo de romanización del coreano
- Idioma de la app: español o inglés
- Cuando sale una versión nueva, aparece un punto amarillo en el menú y **Descargar actualización** te lleva a ella

<br clear="right">

## Instalación

1. Descarga el `.apk` de la [versión más reciente](https://github.com/AARP41298/ytm-lyrics-android/releases/latest) y ábrelo en tu teléfono.
   Android puede pedirte permiso para instalar apps desde tu navegador o administrador de archivos.
2. Abre **Lyrics Viewer** y toca **Abrir ajustes**.
3. Activa el **acceso a notificaciones** para Lyrics Viewer. Así la app sabe qué canción suena y en qué parte va.
   No lee tus notificaciones.
4. Pon algo en YouTube Music (o Spotify, u otro reproductor).

Para actualizar, instala el nuevo `.apk` encima del anterior. Tus letras guardadas se conservan.

## Créditos

Las letras vienen de [LRCLIB](https://lrclib.net), una base de datos de letras gratuita hecha por la comunidad.
La búsqueda de letras y la romanización se basan en el plugin synced-lyrics de
[Pear Desktop](https://github.com/pear-devs/pear-desktop).
La romanización del coreano usa [laotouzi](https://github.com/AARP41298/laotouzi2).

Lyrics Viewer no está afiliada a YouTube ni a Google, y no modifica la app de YouTube Music.

---

¿Quieres compilar la app o contribuir? Consulta [DEV.md](DEV.md) (en inglés).
