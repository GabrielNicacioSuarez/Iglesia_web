# Estado del plan de producción

## Hecho en el código

- Permisos por tabla y operación, autor y ministerio protegidos, funciones revisadas (`neon/005`).
- Subida de archivos: comprueba el contenido real, límites por usuario, CORS, registro (`neon/subirsegura`).
- Contacto: campo trampa, validación y límites en la base.
- Historial sin contenido de los mensajes; restauración de copias en una sola transacción.
- Sesiones: contraseñas nuevas de 12 caracteres, errores genéricos, cierre de sesiones al retirar el acceso.
- Cabeceras HTTP, HSTS, caché.
- TypeScript estricto, pruebas, CI, Dependabot, copia diaria opcional.
- Paginación, imágenes más livianas, SEO básico, accesibilidad.

## Aplicar en producción

- [x] Ejecutar `neon/005_endurecimiento.sql` (hecho el 1 de enero de 2027; respaldo previo en la rama `respaldo-antes-005`).
- [x] Desplegar la función `subirsegura` (1 de enero de 2027).
- [ ] Cuando la web nueva funcione, retirar la función `subir`.
- [ ] Fusionar el Pull Request (ya se puede).

## Depende de la iglesia o del equipo

- [ ] Aprobar la matriz de permisos y los plazos de conservación.
- [ ] Revisión legal del aviso de privacidad y registro del banco de datos (Perú).
- [ ] Correo de contacto en el panel y segundo administrador.
- [ ] En GitHub: proteger `main`, alertas de Dependabot y secret scanning.
- [ ] Secretos de la copia diaria y una restauración de prueba.
- [ ] Doble factor en GitHub, Neon y Render.

## No hecho

- Doble factor en el panel (Neon Auth no lo ofrece aún).
- CAPTCHA (Turnstile necesita cuenta de Cloudflare).
- Pruebas con cuentas reales de cada rol contra la Data API de producción.
- Antivirus de archivos y limpieza de archivos sin uso.
- Medición de Core Web Vitals y pruebas en teléfonos y navegadores reales.
- Aviso automático de errores y caídas.
