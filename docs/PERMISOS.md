# Matriz de permisos

La aplica la base de datos (`neon/005_endurecimiento.sql`), no solo el panel. Se prueba con `npm run test:db`.

«Publicado» = lo que ve el público. «Propio» = creado por esa cuenta.

| Contenido | admin | pastor | moderador | editor | secretaria | lider |
|---|---|---|---|---|---|---|
| Publicaciones | todo | ver | crear, editar, borrar | crear, editar; borrar propio no publicado | ver publicado | solo su ministerio; borrar propio no publicado |
| Eventos | todo | ver | crear, editar, borrar | crear, editar; borrar propio no publicado | igual que editor | solo su ministerio; borrar propio no publicado |
| Avisos | todo | ver | crear, editar, borrar | crear, editar; borrar propio no publicado | igual que editor | ver publicado |
| Ministerios y grupos | todo | ver | ver publicado | ver publicado | ver publicado | ver (incluido el suyo) |
| Páginas e historia | todo | ver | ver publicado | crear, editar, borrar | ver publicado | ver publicado |
| Descargas | todo | ver | ver | crear, editar, borrar | crear, editar, borrar | ver publicado |
| Testimonios | todo | ver | crear, editar, borrar | ver publicado | ver publicado | ver publicado |
| Etiquetas | todo | ver | ver | crear | ver | ver |
| Diseño y ajustes | todo | ver | ver | editar (no la moderación) | ver | ver |
| Mensajes de contacto | ver, archivar, eliminar definitivamente | ver | ver, marcar, archivar | nada | ver, marcar, archivar | nada |
| Historial | ver y deshacer | ver (sin mensajes ni cuentas) | igual que pastor | nada | nada | nada |
| Cuentas y roles | todo | solo la propia | solo la propia | solo la propia | solo la propia | solo la propia |
| Copias | descargar y restaurar | — | — | — | — | — |

- **pendiente / rechazado:** nada interno; solo lo publicado, como cualquier visitante. Al pasar a estos roles se cierran sus sesiones.
- **Visitante sin cuenta:** leer lo publicado y enviar el formulario de contacto.
- Con la moderación activada, lo que escriben editor, secretaria y lider queda «en revisión».
- Nadie elige el autor ni la fecha de creación (salvo admin), ni puede cambiar su propio rol.
- Siempre debe quedar al menos un administrador.

Pendiente de aprobación por la iglesia: confirmar esta tabla.
