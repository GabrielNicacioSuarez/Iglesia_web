# Iglesia Bautista Central · Trujillo

Sitio web y panel de administración. React + TypeScript + Vite. Base de datos, cuentas y archivos en Neon; la web se publica en Render.

## Puesta en marcha

1. **Base de datos.** En un proyecto de Neon con Neon Auth y Data API activados, ejecuta `neon/schema.sql`.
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

## Roles

| Rol | Puede |
|---|---|
| admin | Todo: contenido, ministerios, grupos, etiquetas, usuarios, diseño y deshacer cambios |
| moderador | Aprobar, devolver u ocultar publicaciones, avisos y eventos; mensajes, testimonios; ver historial |
| editor | Publicaciones, avisos, eventos, descargas, páginas, historia, etiquetas nuevas, diseño y contenido |
| pendiente | Nada (cuenta sin aprobar) |

Con la moderación activada (por defecto), las publicaciones, avisos y eventos del editor esperan aprobación.
Diseño, páginas, historia y descargas se publican al instante. Todo queda en el historial.

## Límites

- «Deshacer» recupera datos, no archivos borrados del almacenamiento.
- Deshacer un cambio antiguo también descarta los cambios posteriores sobre el mismo elemento.
