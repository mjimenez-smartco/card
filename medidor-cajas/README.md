# Medidor de cajas

Una o varias fotos de una caja extendida + tarjeta de referencia → DXF a tamaño real (capas CUT, CREASE y DIMENSIONS). Todo corre en el navegador; la foto no sale del dispositivo. Sin build: basta servir esta carpeta (`python3 -m http.server`).

- `js/card.js`: geometría de la tarjeta, 3MF de dos colores, STL y PDF. El detector usa la misma geometría: si cambia, hay que reimprimir las tarjetas. La escala sale del marco negro (dibujado a 80 × 50 mm; impreso en 3D mide 79 × 49, `PRINTED`, que es el valor predeterminado; en papel, 80 × 50). Medir la tarjeta o la caja es opcional (Ajustes de detección). Todas las tarjetas son iguales: el frente da la escala y el reverso trae el peine de flauta (B, C, E). `CODES` conserva los diseños B a D solo para leer tarjetas ya impresas.
- `js/vision.js`: detección de la tarjeta, orillas subpíxel y separación de la caja. `adjust` aprende el color del piso, agrega lo que no es piso y aplica los toques de Incluir/Excluir.
- `js/solve.js`: cámara → milímetros (perspectiva, lente y varias tarjetas) su incertidumbre, y la corrección por el grosor de la tarjeta (usa la distancia focal de `js/exif.js`).
- `js/shape.js`: convierte la orilla en pocas rectas y arcos, con el vocabulario del código FEFCO (orillas a escuadra, cortes a 10, 15, 30, 45 y 60°, esquinas redondas, medias lunas, ranuras) y los suajes en círculos, ranuras redondeadas, rectángulos o trazos libres. Ningún punto queda a menos de 3 mm de otro (tolerancia de fabricación). Un arco es un punto `[x, y, b]`, con `b` = bulge del DXF.
- `js/pipeline.js`: mide una o varias fotos. Con varias, cada una resuelve su cámara, `align` las empalma por el contorno y la tarjeta, `solveTogether` (en `solve.js`) las resuelve juntas y `merge` promedia la orilla. Muestra la foto más confiable y descarta las de otra caja. También deduce los dobleces de las ranuras.
- `js/symmetry.js`: busca simetría izquierda/derecha y arriba/abajo, promedia los lados y los dibuja idénticos. Automática exige que coincida casi todo el contorno.
- Solapas levantadas: con varias fotos, `solveTogether` estima cuánto sube cada lado (`rise`) y lo corrige. Con una sola no se puede saber; el error estimado lo incluye.
- Cámara: `getUserMedia` para varias tomas seguidas (en el artifact requiere la capacidad `camera`); si no está disponible, la cámara del teléfono las va juntando.
- Interfaz (`js/app.js`): 4 pasos (Fotos, Contorno, Descargar, Costo; `data-step`), solo en español. Las explicaciones van en tooltips; los ajustes y la tarjeta, en sus propios menús.
- `js/structures.js`: estructuras conocidas (por ahora 12-6): contorno, cómo sale la base de la lámina y constantes de resistencia. Para agregar otra, basta un elemento más en la lista.
- `js/match.js`: compara el contorno con las estructuras por forma, no por tamaño (traslape y distancia entre orillas, en 8 giros y espejos). Si ninguna pasa los límites, no hay coincidencia.
- `js/ect.js`: peso, estiba y factor de seguridad → BCT → ECT y grado. `js/price.js`: acomodo en P1, cajas por camión (tarimas de 48 × 40 in) para repartir los incrementables, y margen (sobre el precio).
- Tarifas: `precios.json` (privado, USD por tonelada, precio único de "Más barato", proceso y papeles de la caja probada) → `node tools/tarifas.mjs` → `js/tarifas.js` (privado, USD por m² por color, flauta y grado). Ninguno va en git; sin `tarifas.js` la app funciona pero no da precio.
- `js/dxf.js`: DXF R2000 y SVG.

Pruebas (`pip install numpy opencv-python-headless ezdxf trimesh networkx scipy`, Playwright):

    node tests/measure.test.mjs   # fotos sintéticas con medidas conocidas
    node tests/shape.test.mjs     # rectas, arcos, ángulos y suajes
    node tests/photos.test.mjs    # charola suajada, una y varias fotos
    node tests/lift.test.mjs      # solapas levantadas
    node tests/symmetry.test.mjs  # simetría
    node tests/camera-ui.cjs      # varias tomas, simetría y redondeo en la app
    node tests/photos-ui.cjs      # varias fotos y suajes en la app
    node tests/picks.test.mjs     # revisión del piso e Incluir/Excluir
    node tests/picks-ui.cjs       # Incluir/Excluir en la app
    node tests/cost.test.mjs      # estructura, ECT y precio
    node tests/cost-ui.cjs        # paso de costo, claro y oscuro
    node tests/export.test.mjs    # DXF, STL, 3MF
    node tests/e2e.cjs            # la app completa, claro y oscuro
