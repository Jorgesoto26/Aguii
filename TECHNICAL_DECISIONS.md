# Registro de Decisiones Técnicas (ADR) — Agüií

Este documento recopila las decisiones arquitectónicas y técnicas acordadas para el desarrollo de **Agüií**, detallando el contexto, las alternativas evaluadas y la justificación técnica de cada elección.

---

## ADR-001: Arquitectura de conexión y streaming directo desde Google Drive (Móvil Nativo + Supabase)

- **Fecha:** 2026-11-06
- **Estado:** Aceptada
- **Módulos afectados:** Autenticación Google, Reproductor multimedia, Seguridad Supabase.

### Contexto
Se requiere conectar la biblioteca de medios del usuario almacenada en Google Drive con la aplicación móvil Agüií (React Native). El documento conceptual previo sugería un servicio intermedio (Drive Gateway en Node.js) para actuar como proxy de streaming y custodio de tokens OAuth. Sin embargo, la filosofía arquitectónica de Zenda exige mantener a Supabase como backend único y evitar la introducción de servicios externos o servidores Node/Express adicionales a menos que sea estrictamente indispensable.

### Alternativas evaluadas
1. **Opción A (Adoptada): Conexión directa móvil nativo con OAuth 2.0 PKCE.**
   - La aplicación React Native gestiona el flujo OAuth nativo (RFC 8252) con Google Drive sin requerir `client_secret` en el código.
   - Los tokens de acceso se almacenan cifrados en el hardware seguro del dispositivo (Android Keystore / iOS Keychain).
   - El streaming de audio y vídeo se realiza directamente desde los servidores de Google hacia los reproductores nativos de React Native mediante peticiones HTTP estándar con cabecera `Authorization: Bearer <token>` y soporte nativo de `Range: bytes=X-Y`.
   - La seguridad y el catálogo se centralizan en Supabase: la app consulta qué reproducir mediante RPCs que validan membresía a la biblioteca.
2. **Opción B: Microservicio Gateway intermedio (Node.js / Cloud Run).**
   - Oculta completamente el ID de Google Drive al cliente, pero introduce un servidor backend adicional, costos de infraestructura por ancho de banda/CPU al canalizar gigabytes de medios, latencia añadida y complejidad operativa ajena a la filosofía Zenda.

### Justificación de la decisión
La **Opción A** cumple estrictamente con el principio de Zenda de mantener la arquitectura limpia con Supabase como único backend, no genera costos por transferencia de streaming en servidores intermedios y aprovecha el rendimiento nativo de streaming de Android e iOS.

---

## ADR-002: Convención de carpetas en Google Drive y estrategia de escaneo estructurado

- **Fecha:** 2026-11-06
- **Estado:** Aceptada
- **Módulos afectados:** Integración Google Drive, Sincronización, Catálogo Supabase.

### Contexto
Para poblar el catálogo en Supabase sin necesidad de mantener un servidor dedicado en la nube ejecutando FFprobe para analizar archivos binarios pesados, se evaluó cómo organizar los archivos en Google Drive y cómo extraer sus metadatos.

### Alternativas evaluadas
1. **Opción A (Adoptada): Convención estructurada estándar tipo Plex/Kodi.**
   - Carpeta raíz del usuario (ej. `Media/` o `Aguii/`) con jerarquía predecible:
     - Música: `Musica / [Nombre Artista] / [Año - Álbum] / [01 - Titulo.mp3]`
     - Películas: `Peliculas / [Titulo Pelicula (Año)] / [Titulo Pelicula.mp4]`
     - Series: `Series / [Nombre Serie] / [Temporada 01] / [S01E01 - Titulo.mp4]`
   - El escáner de la app móvil realiza consultas rápidas y ligeras a la API de Drive (`files.list`) sin descargar bytes de los archivos multimedia.
   - Permite inferir inmediatamente artistas, álbumes, pistas, películas y temporadas, registrándolos en Supabase vía Database Functions (RPC).
2. **Opción B: Estructura libre con lectura de metadatos binarios en el cliente.**
   - Requiere que el móvil descargue cabeceras de cada archivo para parsear tags ID3 y contenedores de video. Ineficiente para bibliotecas de gran tamaño y consume batería/datos de red innecesariamente.

### Justificación de la decisión
La **Opción A** garantiza escaneos ultrarrápidos, bajo consumo de datos y una estructura limpia, ordenada y predecible tanto en Drive como en el modelo de datos de Supabase.

---

## ADR-003: Estrategia de entrega modular del MVP (Módulo de Música primero)

- **Fecha:** 2026-11-06
- **Estado:** Aceptada
- **Módulos afectados:** Roadmap del proyecto, Reproductores, Sprints de desarrollo.

### Contexto
Agüií abarca tanto música como películas y series. Ambos dominios presentan requerimientos nativos muy diferenciados (reproducción de audio en segundo plano y lockscreen vs. vídeo a pantalla completa con subtítulos y rotación). Desarrollar ambas áreas en simultáneo aumentaría el riesgo de dispersión y retrasaría contar con una versión funcional en manos del usuario.

### Alternativas evaluadas
1. **Opción A (Adoptada): Enfoque modular progresivo (Música primero).**
   - Construir la fundación Zenda, autenticación, conexión a Drive y el **módulo de música completo** (exploración, búsqueda, playlists, favoritos, reproductor de audio nativo con cola y recomendaciones iniciales).
   - Una vez probado y validado el flujo en el dispositivo móvil, construir el módulo audiovisual (películas y series) reutilizando la infraestructura ya probada.
2. **Opción B: Música y Películas/Series en simultáneo.**
   - Retrasa el primer entregable funcional y duplica la complejidad de depuración inicial.

### Justificación de la decisión
La **Opción A** permite validar tempranamente el flujo crítico de streaming, la sincronización offline/online con SQLite y la integración con Google Drive con menor riesgo y feedback inmediato en el dispositivo.

---

## ADR-004: Acceso seguro a identificadores de Drive mediante RPC (SECURITY DEFINER)

- **Fecha:** 2026-11-06
- **Estado:** Aceptada
- **Módulos afectados:** Seguridad Supabase, Esquema SQL, Capa de Servicios (`mediaService.js`).

### Contexto
Para reproducir una pista mediante streaming HTTP directo desde Google Drive hacia el reproductor nativo en React Native, la aplicación móvil necesita conocer el `drive_file_id` y su tipo MIME. En el esquema SQL inicial, las columnas físicas de Drive en `media_files` fueron revocadas para clientes autenticados para evitar su exposición.

### Alternativas evaluadas
1. **Opción A (Adoptada): Función RPC específica `get_media_playback_info` con `SECURITY DEFINER`.**
   - Mantiene la tabla `media_files` bloqueada contra consultas REST masivas en PostgREST.
   - El cliente invoca `supabase.rpc('get_media_playback_info', { p_media_item_id })` en el momento de dar "Play".
   - La función verifica que el usuario autenticado (`auth.uid()`) sea miembro activo de la biblioteca con rol válido, que el item esté en estado `'ready'`, y retorna de forma atómica y controlada únicamente el `drive_file_id`, `mime_type` y duración del archivo específico.
2. **Opción B: Otorgar `GRANT SELECT (drive_file_id)` directo en la tabla `media_files`.**
   - Simplifica las consultas del cliente pero permite que cualquier usuario miembro de la biblioteca pueda descargar de un solo golpe la lista completa de todos los IDs físicos de Drive de la colección mediante llamadas REST a Supabase.

### Justificación de la decisión
La **Opción A** aplica el principio de mínimo privilegio y sigue estrictamente la directriz de Zenda de encapsular operaciones y accesos sensibles en Database Functions con validación de permisos en el motor de base de datos.

---

## ADR-005: Estrategia de carátulas (Artwork) híbrida con APIs públicas y fallback local

- **Fecha:** 2026-11-06
- **Estado:** Aceptada
- **Módulos afectados:** Ingesta de Metadatos, Almacenamiento Supabase Storage, UI de Catálogo.

### Contexto
Para ofrecer una interfaz atractiva y visual al estilo de plataformas de streaming modernas, el catálogo requiere carátulas de álbumes, imágenes de artistas y pósteres. Se evaluaron los métodos de obtención y persistencia de estos recursos visuales.

### Alternativas evaluadas
1. **Opción A (Adoptada): Enriquecimiento automático vía APIs públicas con fallback local.**
   - Durante la indexación, el sistema consulta servicios públicos abiertos y gratuitos (MusicBrainz / Cover Art Archive / Last.fm para música y TheMovieDB para películas).
   - Si no se encuentra carátula oficial en internet o se trata de grabaciones/archivos propios, se recurre al archivo de imagen presente en la carpeta de Google Drive (`cover.jpg` o `folder.jpg`) y se sincroniza al bucket `media-artwork` de Supabase Storage.
   - Las rutas optimizadas se registran en las columnas `artwork_path` / `cover_path` de las entidades del catálogo.
2. **Opción B: Exclusivamente URLs públicas sin almacenamiento en Supabase.**
   - No cubre música independiente, grabaciones personales o archivos sin coincidencias exactas.
3. **Opción C: Dependencia exclusiva de archivos locales en Drive.**
   - Provocaría una interfaz con listas vacías en todas las carpetas que no cuenten con un archivo `cover.jpg` descargado previamente.

### Justificación de la decisión
La **Opción A** proporciona la mejor experiencia de usuario desde el primer escaneo, garantizando portadas de alta resolución automáticas y ofreciendo soporte completo para colecciones personalizadas.

---

## ADR-006: Modelo de usuario y flujo de acceso inicial en cliente móvil

- **Fecha:** 2026-11-06
- **Estado:** Aceptada
- **Módulos afectados:** Onboarding, Autenticación Supabase, Navegación Principal.

### Contexto
El esquema de base de datos (`media_library_schema_v1_1.sql`) cuenta con un modelo multiusuario completo (roles `owner`, `editor`, `viewer`, bibliotecas múltiples y membresías). Se evaluó el nivel de exposición de esta complejidad en la interfaz de usuario de la primera entrega.

### Alternativas evaluadas
1. **Opción A (Adoptada): Experiencia personal directa con arquitectura multiusuario en base de datos.**
   - Al iniciar sesión con Supabase Auth, el sistema asocia o inicializa automáticamente la biblioteca principal del usuario ("Mi Biblioteca"), enlaza su Google Drive y accede directo al contenido.
   - No se sobrecarga la UI del MVP con selectores de biblioteca, pantallas de invitar miembros ni flujos de asignación de roles.
   - La base de datos conserva íntegro el soporte multiusuario y RLS, permitiendo habilitar funciones colaborativas más adelante sin cambios de esquema.
2. **Opción B: Gestión multiusuario completa en la UI desde el primer sprint.**
   - Añade pantallas de administración e invitaciones que desvían el foco del reproductor y la experiencia musical.

### Justificación de la decisión
La **Opción A** garantiza un producto enfocado, ágil y sin fricción de entrada para el usuario, manteniendo intacta la escalabilidad en la base de datos.

---

## ADR-007: Sistema de diseño Dark Glassmorphism con Acento Zenda Escarlata

- **Fecha:** 2026-11-06
- **Estado:** Aceptada
- **Módulos afectados:** `src/theme/`, Componentes UI, `AppBackground.js`, `Skeleton.js`.

### Contexto
Las interfaces multimedia exigen alto contraste, baja fatiga visual y foco en las imágenes de carátulas y pósteres. La arquitectura de Zenda prescribe el uso de Glassmorphism con el componente unificado `<AppBackground>`.

### Alternativas evaluadas
1. **Opción A (Adoptada): Dark Glassmorphism con Acento Zenda Escarlata.**
   - Fondo base oscuro profundo (`#0D0E12` / `#16171B`) con degradados institucionales sutiles en `AppBackground`.
   - Tarjetas y paneles con vidrio translúcido oscuro (`rgba(255, 255, 255, 0.08)` con bordes `rgba(255, 255, 255, 0.12)`).
   - Acento primario en **Rojo Escarlata Zenda** (`#EE272D` / `#FF333A`) para botones de reproducción, sliders de tiempo, indicadores activos y favoritos.
   - Textos primarios en blanco puro (`#FFFFFF`) y secundarios en gris plata (`#A1A1AA`).
2. **Opción B: Dark Glassmorphism con Acento Neón Streaming (Verde Spotify o Violeta).**
   - Rompería la identidad visual corporativa de Zenda.
3. **Opción C: Zenda Dual Light/Dark estándar.**
   - Los fondos claros reducen el impacto visual del catálogo multimedia y generan fatiga visual en entornos nocturnos.

### Justificación de la decisión
La **Opción A** combina perfectamente la identidad corporativa de Zenda con los más altos estándares visuales de las aplicaciones modernas de streaming multimedia.

