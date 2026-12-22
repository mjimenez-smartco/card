# SmartCo · Calculadora de combinaciones de papel (SPFx)

Web part de SharePoint (SPFx 1.24, sin framework) con la calculadora de `../papel-calc/index.html`:
estiba (sencilla / doble, altura de camión) → BCT requerido → búsqueda de combinaciones, ECT/BCT McKee por perímetro,
comparación, y parámetros compartidos en listas de SharePoint.

## Instalar

1. Sube `smartco-calculadora-papel.sppkg` al App Catalog del tenant (o del sitio) y elige **Habilitar esta app y agregarla a todos los sitios** (despliegue en todo el tenant).
2. En una página moderna: **Editar → + → SmartCo → Calculadora de combinaciones de papel**. Se ve mejor en una sección de una columna, ancho completo.
3. Botón **Exportar PDF**: elige secciones (estiba, inverso, búsqueda, combinación, comparación, parámetros) y datos del encabezado; descarga el reporte.
4. Opcional, en el panel de propiedades: **Tema predeterminado** (Automático, Claro u Oscuro; cada usuario puede cambiarlo con el botón Claro/Oscuro de la app) y **Sitio de las listas**, la URL del sitio que guarda las listas. Si se deja vacío, se usa el sitio de la página. Así varias páginas pueden compartir los mismos parámetros.

## Listas

| Lista | Columnas |
|---|---|
| `CalcPapeles` | Title (papel/grado), Clave, Origen, Uso (Liner · Medium · Liner y medium), Blanco, RCT, Pesos (lb/MSF, separados por coma) |
| `CalcParametros` | Title (clave), Valor: `k`, `tu_B`, `tu_C`, `tu_E`, `cal_B`, `cal_C`, `cal_E`, `cal_BC`, `cal_EB` (calibres en pulgadas) |

- Si no existen, el web part las **crea y llena con los valores de fábrica** la primera vez que lo abre alguien con permiso de administrar listas (propietario del sitio).
- Otra forma de crearlas: `provisioning/Crear-Listas.ps1` (PnP.PowerShell).
- Permisos: los usuarios con **lectura** usan los parámetros; con **edición** pueden presionar *Sincronizar cambios* en la pestaña Parámetros.
  Los cambios hechos en esa pestaña aplican al usuario de inmediato y se marcan como pendientes hasta sincronizar.
  *Actualizar desde SharePoint* descarta los pendientes y vuelve a leer las listas.

## Compilar

```bash
npm install
```

```bash
python3 tools/build-from-prototype.py
```

```bash
npm run build
```

El paquete queda en `sharepoint/solution/smartco-calculadora-papel.sppkg`. Requiere Node 22.14+.

`src/webparts/calculadoraPapel/app/calcApp.ts` se **genera** desde el prototipo HTML (`../papel-calc/index.html`):
edita el prototipo, pruébalo en el navegador y vuelve a correr el script. El acceso a SharePoint está en
`app/spDataSource.ts`.
