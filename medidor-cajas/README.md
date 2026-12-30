# Medidor de cajas

Foto de una caja extendida + tarjeta de referencia → DXF a tamaño real (capas CUT, CREASE y DIMENSIONS). Todo corre en el navegador; la foto no sale del dispositivo. Sin build: basta servir esta carpeta (`python3 -m http.server`).

- `js/card.js`: geometría de la tarjeta, 3MF de dos colores, STL y PDF. El detector usa la misma geometría: si cambia, hay que reimprimir las tarjetas. La escala sale del marco negro (80 × 50 mm), que el usuario mide con vernier. Todas las tarjetas son iguales: el frente da la escala y el reverso trae el peine de flauta (B, C, E). `CODES` conserva los diseños B a D solo para leer tarjetas ya impresas.
- `js/vision.js`: detección de la tarjeta, orillas subpíxel y separación de la caja. `adjust` aprende el color del piso, agrega lo que no es piso y aplica los toques de Incluir/Excluir.
- `js/solve.js`: cámara → milímetros (perspectiva, lente y varias tarjetas) su incertidumbre, y la corrección por el grosor de la tarjeta (usa la distancia focal de `js/exif.js`).
- `js/pipeline.js`: contorno, limpieza y dobleces deducidos de las ranuras.
- `js/dxf.js`: DXF R2000 y SVG.

Pruebas (`pip install numpy opencv-python-headless ezdxf trimesh networkx scipy`, Playwright):

    node tests/measure.test.mjs   # fotos sintéticas con medidas conocidas
    node tests/picks.test.mjs     # revisión del piso e Incluir/Excluir
    node tests/picks-ui.cjs       # Incluir/Excluir en la app
    node tests/export.test.mjs    # DXF, STL, 3MF
    node tests/e2e.cjs            # la app completa, claro y oscuro
