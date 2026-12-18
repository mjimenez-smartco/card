# Calculadora de margen importación (SPFx web part)

Calcula costo puesto, margen y precio de venta de productos de importación con IGI, flete e incrementables por contenedor (hoja COSTEO-INT de Costeo 2026). Se instala en el sitio DNP (Apps for SharePoint).

- Solution ID `7c7252e5-df42-4ff0-9ffe-17920696afd5`, web part ID `0f219171-0f72-4480-8b6b-575f3491819f`: no cambiar, o SharePoint lo instalará como app nueva.
- Toda la interfaz y la lógica están en `src/shared/calculator.ts` (CSS con prefijo `.sco-imp`). Logo y tipografía Corporatus embebidos en `src/vendor`.

## Compilar
```bash
npm ci
npm run build   # genera sharepoint/solution/smartco-calculadora-importacion.sppkg
```
Antes de cada versión, sube `version` en `config/package-solution.json` y `package.json`.
