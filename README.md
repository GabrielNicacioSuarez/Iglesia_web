# Iglesia Bautista Central · Trujillo

Sitio web y panel de administración. React + TypeScript + Vite. Base de datos, cuentas y archivos en Neon; la web se publica en Render.

## Puesta en marcha

1. **Base de datos.** En un proyecto de Neon con Neon Auth y Data API activados, ejecuta `neon/schema.sql` y después `neon/002_panel.sql`, `neon/003_seguridad.sql` y `neon/004_borrado.sql`.
2. **Archivos.** Crea el bucket `archivos` (lectura pública) y despliega `neon/subir/index.mjs` como Neon Function `subir`.
3. **Variables.** Copia `.env.example` como `.env`.
4. **Ejecutar.** `npm install` y `npm run dev` (http://localhost:8080).
5. **Publicar en Render.** New → Blueprint → este repositorio (usa `render.yaml`).
   Luego agrega la dirección de Render en Neon → Auth → dominios de confianza.
6. **Primer administrador.** Entra a `/panel`, usa «Solicitar acceso» y luego ejecuta en el SQL Editor de Neon:
   ```sql
   update public.profiles set role = 'admin' where email = 'TU_CORREO';
   ```
   Los demás usuarios se aprueban desde Panel → Usuarios.

La carpeta `supabase/` es la versión anterior; ya no se usa.

## Copias de seguridad y borrado de datos

- **Copias:** Panel → Copias (solo admin) descarga el contenido del sitio en un archivo y permite restaurarlo. No incluye mensajes, cuentas ni las fotos subidas.
- **Neon:** en el plan gratuito actual la base solo se puede retroceder unas 6 horas, y no hay copias automáticas programadas.
- **Pedidos de eliminación:** en Panel → Mensajes, «Eliminar definitivamente» borra el mensaje y sus copias del historial. Si ya se había borrado, usa «Borrar del todo» en Historial.

## Roles

| Rol | Puede |
|---|---|
| admin | Todo: contenido, usuarios y solicitudes, diseño y deshacer cambios |
| pastor | Ver todo (contenido, mensajes, métricas, historial) sin modificar |
| moderador | Aprobar, devolver u ocultar contenido; mensajes, testimonios, métricas e historial |
| editor | Publicaciones, avisos, eventos, descargas, páginas, historia, etiquetas y diseño |
| secretaria | Avisos, eventos, descargas y mensajes |
| lider | Publicaciones y eventos de su ministerio |
| pendiente / rechazado | Sin acceso |

Con la moderación activada (por defecto), lo que escriben editor, secretaría y líder espera aprobación.

**Métricas:** el sitio registra vistas sin direcciones IP ni datos personales. Las visitas del equipo con sesión iniciada no cuentan.

## Límites

- «Deshacer» recupera datos, no archivos borrados del almacenamiento.
- Deshacer un cambio antiguo también descarta los cambios posteriores sobre el mismo elemento.
