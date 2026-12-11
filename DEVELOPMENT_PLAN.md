# Plan de Desarrollo — Agüií

Este documento detalla las etapas de desarrollo, tareas clave, entregables y criterios de aceptación acordados para la construcción de **Agüií**, siguiendo la arquitectura y filosofía de Zenda.

---

## Estructura de Etapas

### Etapa 0 — Auditoría, Definición y Arquitectura (En progreso)
- [x] Inspeccionar el proyecto React Native existente.
- [x] Leer y contrastar `ARCHITECTURE_BASE.md`, `arquitectura_biblioteca_multimedia_v1_1.docx` y `media_library_schema_v1_1.sql`.
- [x] Identificar contradicciones técnicas (Web vs. Móvil, Gateway vs. Móvil nativo).
- [x] Registrar ADR-001 (Streaming directo OAuth PKCE vs Gateway).
- [x] Registrar ADR-002 (Convención estructurada en Google Drive tipo Plex).
- [x] Registrar ADR-003 (Enfoque modular progresivo: Módulo de Música primero).
- [x] Registrar ADR-004 (Acceso seguro a `drive_file_id` mediante RPC `get_media_playback_info`).
- [x] Registrar ADR-005 (Estrategia híbrida de carátulas: APIs públicas con fallback local).
- [x] Registrar ADR-006 (Modelo de usuario personal directo en UI con BD multiusuario).
- [x] Registrar ADR-007 (Sistema de diseño Dark Glassmorphism con Acento Zenda Escarlata).
- [x] Consolidar y ajustar el esquema SQL con RPCs seguras de Zenda (`get_media_playback_info`).
- [x] Definir estructura de carpetas definitiva para la Etapa 1.

### Etapa 1 — Fundación y Arquitectura Zenda (Completada)
- [x] Limpiar template y migrar a JavaScript (`src/`, `App.js`).
- [x] Configurar estructura modular (`assets`, `components`, `config`, `context`, `database`, `lib`, `screens`, `services`, `theme`, `utils`).
- [x] Configurar `src/lib/supabase.js` con polyfill y `ensureAuthenticatedSession()`.
- [x] Configurar base de datos SQLite local (`react-native-sqlite-storage`) en `src/database/db.js`.
- [x] Implementar `eventBus.js` y `sync.js`.
- [x] Implementar sistema de diseño Zenda (Dark Glassmorphism, `AppBackground`, temas, tokens de color).
- [x] Configurar `AuthContext.js` y navegación base (Tabs / Stacks).
- [x] Verificación de calidad y linting (0 errores, 0 warnings).

### Etapa 2 — Integración con Google Drive e Ingesta (Completada)
- [x] Implementar `driveService.js` para cliente REST v3 y validación de tokens.
- [x] Escaneo recursivo de jerarquía de carpetas en Google Drive (`Musica/[Artista]/[Álbum]/[Pistas]`).
- [x] Enriquecimiento automático de carátulas vía APIs públicas en `metadataService.js` (ADR-005).
- [x] Orquestador de sincronización `mediaSyncService.js` con inserción transaccional atómica vía RPC `upsert_scanned_track` y espejo local en SQLite (ADR-002, Dual Storage Zenda).
- [x] Pantalla de sincronización interactiva `DriveSyncScreen.js` con barra de progreso reactiva.
- [x] Servicio de catálogo musical `musicService.js` con soporte offline-first y búsqueda instantánea.
- [x] Enlace de navegación y vistas de Inicio, Explorar y Biblioteca conectadas al catálogo.
- [x] Verificación de calidad: 0 errores y 0 warnings en ESLint.

### Etapa 3 — Biblioteca Musical (MVP 1) (Completada)
- [x] Catálogo musical: pantallas de Explorar, Artistas, Álbumes y Canciones.
- [x] Búsqueda reactiva de música con soporte offline/online.
- [x] Reproductor de audio nativo con streaming Range directo de Drive (`react-native-track-player`).
- [x] Control de reproducción en segundo plano y notificaciones en lockscreen (`playbackService.js`).
- [x] Componentes de interfaz: `MiniPlayer.js` persistente sobre tabs y `NowPlayingScreen.js` modal con scrubber PanResponder.
- [x] Gestión de cola, favoritos (`user_media_state`), aleatoriedad inteligente (shuffle) y repetición.
- [x] Registro de eventos de reproducción (`playback_events` / `playback_sessions`) y actualización en SQLite local.
- [x] Bypass de autenticación para desarrollo (`DEV_BYPASS_AUTH = true`).
- [x] Parche automatizado para New Architecture y Kotlin 2 en `scripts/patch-sqlite.js`.
- [x] Verificación de calidad: 0 errores y 0 warnings en ESLint, app instalada y ejecutándose en dispositivo físico.

### Etapa 4 — Biblioteca Audiovisual (Películas y Series - MVP 2)
- [ ] Catálogo de Películas: cuadrícula de pósteres, detalles, géneros y sinopsis.
- [ ] Catálogo de Series: estructura Serie -> Temporadas -> Episodios.
- [ ] Reproductor de vídeo nativo a pantalla completa con soporte de Range (`react-native-video`).
- [ ] Persistencia de progreso en tiempo real ("Continuar viendo" con `last_position_ms`).
- [ ] Soporte para pistas de subtítulos (VTT/SRT).

### Etapa 5 — Personalización y Recomendaciones
- [ ] Heurísticas deterministas en PostgreSQL Database Functions (`rpc`).
- [ ] Carrusel "Continuar escuchando" y "Continuar viendo".
- [ ] Recomendaciones por afinidad de artista y género basadas en el historial.
- [ ] Shuffle inteligente (reproducción aleatoria ponderada).

### Etapa 6 — Optimización, Caché y Cierre
- [ ] Optimización de memoria en reproducción multimedia.
- [ ] Caché local en SQLite de metadatos de biblioteca para arranque instantáneo sin conexión.
- [ ] Pruebas y verificación en Android e iOS.
- [ ] Auditoría de seguridad y RLS final.

