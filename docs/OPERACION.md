# Operación y recuperación

## Orden de un cambio en producción

1. Crea una rama de respaldo en Neon (Branches → Create branch) desde `production`.
2. Prueba el script SQL en una rama de pruebas.
3. Ejecútalo en `production`.
4. Despliega la función, si cambió.
5. Recién entonces fusiona el Pull Request (Render publica solo al cambiar `main`).
6. Comprueba: portada, iniciar sesión, crear un borrador con imagen, enviar un mensaje de contacto.

## Base de datos

Orden: `schema.sql`, `002_panel.sql`, `003_seguridad.sql`, `004_borrado.sql`, `005_endurecimiento.sql`.
Si vuelves a ejecutar uno anterior, ejecuta `005` otra vez.
Con el SQL Editor: pega el archivo completo y ejecútalo.

## Función de subida (`subirsegura`)

Carpeta `neon/subirsegura`. Desplegar como Neon Function con el nombre `subirsegura`.

| Variable | Valor |
|---|---|
| `NEON_DATA_API_URL` | Dirección de la Data API del proyecto |
| `ALLOWED_ORIGINS` | Opcional. Direcciones del sitio separadas por comas |

Las credenciales del almacenamiento (`AWS_*`) las pone Neon. No se copian al repositorio.

## Render

Variables en `render.yaml` (`VITE_*`): son direcciones públicas, no secretos. Nunca pongas ahí claves ni la cadena de conexión.

## Copia diaria cifrada (GitHub)

En GitHub → Settings → Secrets and variables → Actions crea:

- `DATABASE_URL`: cadena de conexión de Neon (rama `production`).
- `BACKUP_PASSPHRASE`: frase de 20 caracteres o más. Guárdala fuera de GitHub; sin ella la copia no se abre.

Prueba con Actions → Respaldo → Run workflow. El repositorio es público: la copia va cifrada, pero conviene pasarlo a privado o usar una frase larga y aleatoria.

### Restaurar

Siempre en una rama de pruebas primero.

```bash
gpg -d respaldo.tar.gz.gpg | tar -xz
(cd copia && sha256sum -c SHA256SUMS)
pg_restore --clean --if-exists --no-owner -d "$URL_DE_PRUEBA" copia/base.dump
```

La copia no incluye las cuentas de Neon Auth.
Ensaya una restauración cada 3 meses y anota fecha y resultado.

### Copia desde el panel

Panel → Copias (solo admin): contenido del sitio, sin mensajes, cuentas ni archivos. Restaurar pide la contraseña.

## Primer administrador

Registrarse en `/panel` y ejecutar en Neon:

```sql
update public.profiles set role = 'admin' where email = 'TU_CORREO';
```

Conviene tener un segundo administrador de confianza.

## Incidentes

| Situación | Qué hacer |
|---|---|
| Cuenta comprometida | Panel → Usuarios → «rechazado» (cierra sesiones). Cambiar contraseñas. Revisar Historial. |
| Cambio indebido | Historial → Deshacer. |
| Datos borrados o dañados | Neon permite retroceder unas 6 horas en el plan gratuito. Después, usar la copia cifrada. |
| Web caída tras publicar | Render → Deploys → volver al anterior. |
| Spam en contacto | Ya hay límites (3 por correo y 40 en total por hora). Si persiste, añadir Turnstile. |
| Clave o cadena de conexión expuesta | Cambiarla en Neon de inmediato y actualizar los secretos. |

## Cuentas del equipo

Neon Auth todavía no ofrece doble factor (MFA). Actívalo en las cuentas de GitHub, Neon y Render, y usa contraseñas largas y distintas en el panel.

## Conservación de datos (propuesta, falta aprobar)

- Mensajes de contacto: 12 meses.
- Historial: 24 meses.
- Visitas: 13 meses.

No hay borrado automático todavía.
