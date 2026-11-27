# Idolgram

Idolgram incluye cuentas locales, perfiles públicos, publicación de fotos, Me gusta, comentarios y búsqueda de perfiles. El primer arranque carga un perfil ficticio para explorar la galería de tres columnas.

## Uso local

Usa Node.js 24 LTS y npm. Desde la raíz del proyecto:

```bash
npm ci
npm run dev
```

Abre http://localhost:3000 para ver las publicaciones recientes de Idolgram. Las fotos del perfil de muestra se pueden explorar en `/idol/minjae`. Abre una publicación para ver la foto, su descripción y los comentarios. La dirección de un perfil se puede copiar con **Compartir perfil**.

En **Iniciar sesión**, elige **Crear una cuenta** para registrar tu propio perfil. Desde **Editar perfil** puedes elegir una foto y guardarla con **Guardar foto**, además de editar el nombre visible, el grupo, el rol y la biografía. En **Publicar**, puedes seleccionar hasta 10 fotos JPEG, PNG, WebP o HEIC y añadir un pie de foto. Cada archivo puede pesar hasta 10 MB y el conjunto hasta 40 MB por subida. Para añadir fotos a una publicación propia, ábrela y elige **Editar**. La aplicación guarda las imágenes optimizadas en el directorio de datos.

Usa **Buscar** para encontrar perfiles por nombre, usuario o grupo. En el detalle de una foto puedes leer comentarios y ver el total de Me gusta. Con una cuenta puedes comentar, dar y quitar Me gusta y eliminar tus propias publicaciones y comentarios.

Desde cualquier perfil puedes seguir o dejar de seguir a otra cuenta. Los contadores de seguidores y seguidos abren las listas correspondientes. En Inicio también puedes seguir perfiles sugeridos.

Idolgram se puede instalar como aplicación desde el navegador. En iPhone, abre el menú Compartir y elige **Añadir a pantalla de inicio**. En Android, usa **Instalar aplicación** o **Añadir a pantalla de inicio** en el menú del navegador. En el VPS se necesita HTTPS para instalarla. Si se pierde la conexión, la aplicación muestra una página para volver a intentar.

Cuando Web Push está configurado, entra en **Editar perfil → Notificaciones push** y elige **Activar notificaciones**. Recibirás un aviso al publicarse una foto de alguien a quien sigues. Toca el aviso para abrir la foto. Puedes activarlo en cada dispositivo mientras tu sesión esté vigente. En iPhone y iPad, abre la aplicación desde la pantalla de inicio para activarlo.

La aplicación inicializa `data/idolgram.sqlite` y `data/media/` al consultar el perfil por primera vez. Las rutas de la aplicación quedan en `app/pages/`; Nitro sirve las consultas y las imágenes desde `server/`. La galería muestra únicamente publicaciones con fecha de publicación igual o anterior a la hora actual.

## Despliegue con Coolify

El proyecto incluye [docker-compose.yml](docker-compose.yml) y [Dockerfile](Dockerfile). Coolify construye la imagen en el VPS y conserva SQLite y las fotos en el volumen Docker `idolgram-data`, montado en `/app/data`. El contenedor ejecuta Node.js 24 como usuario `node` (UID y GID 1000).

1. Sube el código del proyecto a un repositorio Git accesible desde Coolify. La carpeta `data/` está excluida de Git y del contexto de construcción de Docker.
2. Crea una aplicación desde ese repositorio y selecciona **Docker Compose** como estrategia de construcción. Usa `/` como directorio base y `/docker-compose.yml` como ubicación del archivo.
3. En **Domains**, asigna al servicio `idolgram` un dominio HTTPS que apunte al VPS e indica el puerto interno `3000`. Por ejemplo, `https://idolgram.tudominio.com:3000`. El sufijo indica a Coolify el puerto del contenedor.
4. Revisa las variables de entorno. `NUXT_SEED_DEMO` controla si se crea el perfil de ejemplo en una base nueva y toma `true` por defecto. `NUXT_MODERATOR_PROFILE_ID` puede quedar vacío hasta que designes un moderador.
5. Revisa que el volumen aparezca en **Persistent Storages** y despliega. El contenedor comprueba su estado mediante `/api/health`.

La imagen se construye en el servidor para instalar la versión de Sharp correspondiente a su arquitectura. La configuración usa un único contenedor y un volumen local del VPS. Conserva copias de seguridad de ese volumen, ya que el volumen persistente y sus respaldos cumplen funciones distintas.

### Configurar Web Push

Después de `npm ci`, ejecuta `npm exec -- web-push generate-vapid-keys` una sola vez. Asigna las claves a `NUXT_PUSH_PUBLIC_KEY` y `NUXT_PUSH_PRIVATE_KEY`. Define `NUXT_PUSH_SUBJECT` con un contacto válido, por ejemplo `mailto:admin@tudominio.com`. Mantén las mismas claves entre despliegues y guarda la clave privada como secreto.

En Coolify, configura las tres variables de entorno y vuelve a desplegar con el dominio HTTPS. En local, puedes definirlas en `.env` y abrir `http://localhost:3000`.

### Llevar tus datos locales al VPS

Para conservar las cuentas y fotos creadas en tu computadora, detén la app local y copia **todo el contenido** de tu carpeta `data/`, incluidos `idolgram.sqlite`, `media/` y los archivos auxiliares de SQLite que existan. En Coolify, detén la aplicación antes de restaurar esa copia en el volumen `idolgram-data`. El nombre real del volumen en Docker puede tener un prefijo de Coolify, consulta **Persistent Storages** o `docker volume ls` en el VPS.

Para una restauración, utiliza la consola del VPS y sustituye `NOMBRE_REAL_DEL_VOLUMEN` por el nombre encontrado. La carpeta `/ruta/al/respaldo` debe contener directamente `idolgram.sqlite` y `media/`, y debe estar disponible en el VPS.

```bash
docker run --rm --user 0 \
  -v NOMBRE_REAL_DEL_VOLUMEN:/destino \
  -v /ruta/al/respaldo:/respaldo:ro \
  node:24-bookworm-slim sh -c 'cp -a /respaldo/. /destino/ && chown -R 1000:1000 /destino'
```

Haz la primera importación en un volumen vacío. Si ya existe información en el VPS, guarda primero una copia completa del volumen y usa una carpeta o volumen vacío para la restauración. Reemplazar la base no fusiona los cambios de ambas instalaciones. Después inicia la aplicación desde Coolify y comprueba que aparecen tus perfiles y fotos.

### Descargar una copia del VPS

Detén la aplicación desde Coolify y usa el nombre real del volumen. En el VPS, crea una carpeta vacía donde guardar la copia y ejecuta:

```bash
docker run --rm --user 0 \
  -v NOMBRE_REAL_DEL_VOLUMEN:/origen:ro \
  -v /ruta/a/carpeta-vacia:/respaldo \
  node:24-bookworm-slim sh -c 'cp -a /origen/. /respaldo/'
```

Descarga esa carpeta completa a tu computadora. Puedes iniciar Idolgram localmente con `NUXT_DATA_DIR` apuntando a la copia, como se indica en la sección de respaldos. Luego vuelve a iniciar la aplicación en Coolify.

## Ejecutar en un VPS sin Docker

Usa una carpeta persistente que el usuario del servicio pueda escribir. Mantén esa carpeta fuera del directorio que reemplaces al desplegar una nueva versión.

```bash
npm ci
npm run build
NUXT_DATA_DIR=/var/lib/idolgram HOST=127.0.0.1 PORT=3000 \
  NODE_ENV=production node .output/server/index.mjs
```

El comando asume un proxy inverso en el VPS para atender el dominio por HTTPS. Pasa `X-Forwarded-Proto` con el protocolo original para que Idolgram configure la cookie de sesión para HTTPS. Si limitas el tamaño de las solicitudes en el proxy, permite al menos 42 MiB para subir hasta 40 MB de fotos en una solicitud. Compila en el equipo de destino porque Sharp utiliza una biblioteca nativa.

Consulta [.env.example](.env.example) para ver las variables disponibles. `NUXT_SEED_DEMO=false` desactiva el perfil de muestra al crear una base desde cero.

Para autorizar una cuenta de moderación, copia el valor `profile.id` de la respuesta de `/api/profiles/USUARIO`, asigna ese valor a `NUXT_MODERATOR_PROFILE_ID` y reinicia la aplicación. Esa cuenta podrá eliminar publicaciones y comentarios de otros perfiles.

La cuenta de moderación también puede identificar o retirar la identificación de un perfil oficial desde el propio perfil. La identificación aparece en el perfil, sus publicaciones y los resultados de búsqueda.

## Respaldar el VPS y abrir los datos en local

1. Antes de que termine el servicio del VPS, detén Idolgram y copia **todo** el directorio configurado en `NUXT_DATA_DIR`. Conserva juntos `idolgram.sqlite`, `media/` y cualquier archivo auxiliar de SQLite que quede en el directorio.
2. Guarda la copia en tu computadora junto con el código de la app. Ejecuta `npm ci` en ese equipo para instalar sus dependencias.
3. Para abrirla con el servidor de desarrollo, usa la ruta absoluta de la copia:

   ```bash
   NUXT_DATA_DIR="/ruta/local/al/respaldo" npm run dev
   ```

4. Abre la URL local que muestra Nuxt. Los perfiles y publicaciones conservan sus rutas. SQLite lee los datos de la copia y la app sirve las fotos desde su subdirectorio `media/`.

## Fotos de muestra

Las imágenes WebP están en [server/assets/demo](server/assets/demo). Se generaron con la herramienta integrada ImageGen a partir de una hoja de seis fotografías de Han Minjae, un cantante ficticio. El prompt pidió una cuadrícula sin márgenes con un primer plano violeta con micrófono, un retrato con chaqueta de cuero, un concierto azul con confeti, un ensayo en un estudio con espejos, un retrato nocturno de perfil y un bodegón de micrófono y monitores de oído.
