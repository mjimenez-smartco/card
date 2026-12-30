# Calculadora SmartCo (PWA)

Calculadora con historial compartido. Worker de Cloudflare con archivos estáticos y D1, detrás de Cloudflare Access.

- URL: https://calculadora-pwa.smartcoapps.workers.dev
- Acceso: correos `@smartco.mx` con código de un solo uso. La sesión dura 7 días.
- Para cambiar quién entra: Zero Trust → Access → Policies → "SmartCo staff (@smartco.mx)".

## Desarrollo

```bash
npm install
npx cf d1 migrations apply 5b32a7fa-a23e-4ccf-b884-01a09030e408 --local
npx cf dev
npm run check && npm test
```

`cf dev` no pasa por Access: usa `dev@smartco.mx` como usuario.

## Publicar

```bash
npx cf auth login
npx cf d1 migrations apply 5b32a7fa-a23e-4ccf-b884-01a09030e408
npm run deploy
```

En una sesión de Claude en la nube, publica con `/opt/node22/bin/cf` después de `cf auth login --no-browser`. El token guardado en el entorno no sirve para subir archivos estáticos: el proxy reemplaza el token temporal de la carga y Cloudflare responde 401.

## Reglas que no hay que romper

- `public/sw.js` nunca intercepta navegaciones, `/api/` ni `/cdn-cgi/`. Si lo hace, el inicio de sesión de Access se rompe. Por eso la app necesita conexión para abrir.
- El manifest lleva `crossorigin="use-credentials"`; sin eso, Access lo bloquea.
- El Worker valida el token de Access (`ACCESS_AUD` y `TEAM_DOMAIN`). Si se recrea la aplicación de Access, actualiza `ACCESS_AUD` y publica de nuevo.
