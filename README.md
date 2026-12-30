# Iglesia Bautista Central · Trujillo

Sitio web y panel de administración. React + TypeScript + Vite + Supabase.

## Puesta en marcha

1. **Base de datos.** En Supabase → SQL Editor, ejecuta `supabase/migrations/20261230000000_sistema_completo.sql`.
   En un proyecto nuevo y vacío, ejecuta antes `20260227222015_*.sql`. Haz una copia de seguridad primero:
   la migración reemplaza las políticas de seguridad anteriores.
2. **Variables.** Copia `.env.example` como `.env` con la URL y la clave pública (nunca la `service_role`).
3. **Ejecutar.** `npm install` y `npm run dev` (http://localhost:8080). Para publicar: `npm run build`.
4. **Primer administrador.** Entra a `/panel`, usa «Solicitar acceso» y luego ejecuta en el SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'TU_CORREO';
   ```
   Los demás usuarios se aprueban desde Panel → Usuarios.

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
- Revisa en Supabase → Storage que no queden políticas antiguas que permitan subir archivos a cualquiera.
