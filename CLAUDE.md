# Notas para Claude

## Apps SmartCo para SharePoint (sitio DNP)
Referencias: Calculadora de combinaciones de papel (BCT), Maestra SmartCo (repo mjimenez-smartco/maestra-spfx), Calculadora de margen importación (este repo, carpeta calculadora-importacion/spfx).

Formato y despliegue
- App = solución SPFx (.sppkg), NO un HTML suelto. Copia la base de maestra-spfx o de calculadora-importacion/spfx (SPFx 1.24, heft, Node 22). includeClientSideAssets y skipFeatureDeployment en true. Supported hosts: SharePointWebPart, SharePointFullPage, TeamsTab y TeamsPersonalApp.
- El nombre de la solución en package-solution.json va sin acentos ni caracteres especiales, porque SharePoint rechaza el paquete. Ejemplo: "SmartCo - Calculadora de ...". El título del web part sí puede llevar acentos.
- No cambies los IDs de solución, feature y web part entre versiones. Sube la versión 1.0.x.0 en cada entrega.
- Se publica en el catálogo del sitio: /sites/DNP/AppCatalog. Pasos: Add(overwrite) → Deploy (skipFeatureDeployment) → Install/Upgrade.
- Crea una página de una sola web part (PageLayoutType SingleWebPartAppPage) con nombre Calcular-<algo>.aspx. Agrega un enlace en LearningTeamHome.aspx; el Hero ya tiene 5 tiles, así que los enlaces nuevos van en el web part "Calculadoras" (Quick links) debajo del Hero.
- Graph no puede reemplazar archivos en el AppCatalog ni crear páginas. Procedimiento:
  1. Sube el paquete con el conector de Microsoft 365 a otra biblioteca (por ejemplo Shared Documents/Costeadores), con extensión .bin.
  2. Llama Add(overwrite) desde Safari en la Mac de Mauri (máquina adjunta "air-de-mauri"): osascript con `do JavaScript` en una pestaña de DNP, REST con digest de /_api/contextinfo. Así el ID de producto no queda duplicado. Requiere que Safari tenga activado "Permitir JavaScript desde Apple Events".
  3. Borra los temporales al terminar.

  Si la Mac no está adjunta a la sesión, pide a Mauri que la conecte.

Aspecto (marca SmartCo)
- Colores: naranja #FF6B00 (hover #E85F00) para resultados y acción principal; tinta #1F2123; gris #53575A; fondo mist #ECF2ED; panel #FAFCFA.
- Tipografía: Corporatus para títulos y cifras grandes (fonts/corporatus.otf), Nunito Sans para el cuerpo, Michroma como respaldo.
- Logo: assets/logo-smartco.webp.
- Encabezado: banda clara con el logo SmartCo, título en Corporatus y borde inferior naranja de 3px. Siempre se queda clara, también en modo oscuro.
- Diseño: tarjetas con radio de 14px; entradas a la izquierda y resultado más desglose a la derecha; resultado principal grande en naranja. Responsive con container queries, para que también funcione en Teams y en móvil.
- Logo y fuente van embebidos en base64 dentro del bundle. Todo el CSS va con prefijo de una clase raíz (`.sco-xxx`) inyectada en un <style>, para no tocar el resto de la página.

Funciones obligatorias
- Modo oscuro igual que BCT. Implementación de referencia: calculadora-importacion/spfx/src/shared/calculator.ts.
  - Variables con light-dark() y color-scheme en la raíz.
  - Selector Claro/Oscuro en el encabezado; la elección de cada usuario se guarda en localStorage.
  - Dropdown "Tema predeterminado" en el panel del web part (Automático/Claro/Oscuro). En Automático sigue a prefers-color-scheme y escucha sus cambios.
- Tooltip "i" en cada campo que explique qué capturar y de qué columna o hoja sale. Debe abrir con hover, foco y tap, y cerrarse con Esc.
- La información de referencia, como fórmulas u origen de los datos, va oculta: en <details> cerrado o en un tooltip.
- Las entradas del usuario se guardan en localStorage y se restauran al volver.
- Botones "Copiar resumen" y "Limpiar".
- Textos en español (es-MX) y números con formato es-MX.
- Accesible: foco visible naranja y objetivos táctiles de al menos 40–44px.
- Antes de entregar, valida contra una fila real del Excel de origen y prueba con Playwright en claro y oscuro.
