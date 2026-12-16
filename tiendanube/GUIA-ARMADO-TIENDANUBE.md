# Guía de Armado Paso a Paso — Tienda Taller Katmandú (KMND) en Tiendanube

Esta guía está diseñada específicamente para tu cuenta de **Tiendanube en plan estándar** (sin acceso FTP), aprovechando todas las herramientas nativas del Administrador + el kit de archivos incluido en esta carpeta (`tiendanube/`).

---

## Archivos incluidos en este kit

| Archivo | Para qué sirve |
| :--- | :--- |
| `tiendanube/kmnd-tiendanube-custom.css` | Hoja de estilos CSS lista para pegar en **Edición avanzada de CSS** (paleta KMND, botones Cedro, header Papel Artesanal, footer Verde Pino). |
| `tiendanube/productos-tiendanube-kmnd.csv` | Catálogo inicial en formato oficial CSV de Tiendanube Argentina (con variantes, medidas, SEO, costos internos y el servicio *Reserva Proyecto a Medida*). |
| `tiendanube/textos-y-politicas-kmnd.md` | Textos listos para copiar y pegar: Topbar, Hero Banners, Quiénes Somos, Muebles a Medida, Preguntas Frecuentes, Políticas (Ley 24.240) y WhatsApp. |
| `tiendanube/exportar-catalogo-csv.js` | Script opcional de Node.js para regenerar el CSV directamente desde tu app `taller-katmandu` (`data/taller_katmandu.db`) cada vez que agregues muebles nuevos. |
| `tiendanube/assets/hero-desktop-kmnd.jpg` | Imagen editorial principal (16:9) con estética KMND lista para usar en el Carrusel de Imágenes de inicio. |
| `client/public/logo-kmnd-mark.png` | Sello KMND en Verde Pino con fondo transparente (ideal para **encabezado claro**). |
| `client/public/logo-kmnd-light.png` | Sello KMND claro con fondo transparente (ideal si usás banner/footer oscuro). |
| `client/public/favicon.png` | Ícono cuadrado para subir como **Favicon** en Tiendanube. |

---

## Paso 1: Elegir la plantilla gratuita recomendada

1. En el Administrador de Tiendanube, entrá a **Mi Tiendanube > Diseño > Elegir otro diseño**.
2. Elegí la plantilla **Amazonas** (gratuita) y hacé clic en **Probar / Publicar**.
   - **¿Por qué Amazonas?** Está pensada para rubros de decoración, hogar y mobiliario: prioriza fotos grandes, ofrece módulos de *Imagen + Texto* (clave para explicar *Muebles a Medida*), banners de categorías por ambiente y tiene clases CSS estables y documentadas.
   - *Alternativas compatibles:* **Patagonia** o **Toluca** (si elegís alguna de estas, los colores nativos funcionan igual y el CSS personalizado se adapta casi en su totalidad).

---

## Paso 2: Configurar Logo, Colores y Tipografías (Panel nativo)

Entrá a **Mi Tiendanube > Diseño > Personalizar tu diseño**:

### 2.1 Logo y Favicon (`Logo de tu tienda`)
- **Logo de la tienda:** subí `client/public/logo-kmnd-mark.png` (fondo transparente en Verde Pino `#3a4537`, se ve impecable sobre el encabezado color Papel Artesanal `#f5f2ec`).
- **Favicon:** subí `client/public/favicon.png`.

### 2.2 Colores de tu marca (`Colores de tu marca`)
Cargá exactamente estos códigos HEX (extraídos de `client/src/index.css` de tu app):

| Campo en Tiendanube | Valor HEX | Rol visual KMND |
| :--- | :---: | :--- |
| **Color principal** (botones, acentos, links) | `#6d4023` | Cedro / Madera |
| **Color secundario / Acento** (etiquetas, detalles) | `#3a4537` | Verde Pino (logo) |
| **Color de fondo** | `#f5f2ec` | Papel Artesanal |
| **Color de textos** | `#1b1712` | Tierra Profunda |
| **Color de encabezado (fondo)** | `#f5f2ec` | Papel Artesanal |
| **Color de encabezado (textos e íconos)** | `#463a2c` | Tierra Oscura |
| **Color de barra de anuncio (fondo)** | `#3a4537` | Verde Pino |
| **Color de barra de anuncio (texto)** | `#f5f2ec` | Papel Artesanal |
| **Color de pie de página (fondo)** | `#3a4537` | Verde Pino |
| **Color de pie de página (textos)** | `#e9e7e3` | Piedra Clara |

### 2.3 Tipografías (`Tipo de letra`)
Elegí un par editorial sobrio disponible dentro del selector nativo de Tiendanube:
- **Títulos:** `Playfair Display` o `Lora` (aporta calidez artesanal y contrasta muy bien con la carpintería) — *alternativa más técnica/moderna:* `Plus Jakarta Sans` o `Montserrat`.
- **Textos y botones:** `Inter` o `DM Sans` (máxima legibilidad en precios, medidas y fichas técnicas).

---

## Paso 3: Pegar el CSS Personalizado de KMND

1. Dentro de **Diseño > Personalizar tu diseño**, bajá hasta el final del menú izquierdo y entrá en **Edición avanzada de CSS**.
2. Abrí el archivo `tiendanube/kmnd-tiendanube-custom.css`, copiá todo su contenido y pegalo en el cuadro de CSS.
3. Hacé clic en **Probar CSS** para verificarlo en la vista previa y luego **Publicar cambios**.

> **Tip:** Tiendanube no guarda historial de CSS; guardá siempre los cambios en `tiendanube/kmnd-tiendanube-custom.css` dentro de este repositorio como respaldo.

---

## Paso 4: Armar la Estructura de Categorías y Menús

### 4.1 Árbol de Categorías (*Productos > Categorías*)
Si importás el CSV del Paso 6, estas categorías se crean solas, pero conviene revisarlas y ordenarlas así:
- **Cocinas**
  - Bajo Mesadas
  - Alacenas
- **Comedores**
  - Mesas de Comedor
  - Bancos
- **Livings**
  - Racks TV
- **Baños**
  - Vanitorys
- **Muebles a Medida** *(aquí vive el servicio de Reserva/Relevamiento y puede enlazarse directo desde el menú)*
- **Destacados** *(para alimentar el carrusel de inicio)*

### 4.2 Menú Principal (*Mi Tiendanube > Menús > Navegación principal*)
Orden recomendado (máximo 6 ítems para que no haga doble línea en desktop):
1. `Catálogo` *(submenú con Cocinas, Comedores, Livings, Baños)*
2. `Muebles a Medida` *(apunta a la página `/muebles-a-medida`)*
3. `Quiénes Somos` *(apunta a `/quienes-somos`)*
4. `Preguntas Frecuentes` *(apunta a `/preguntas-frecuentes`)*
5. `Contacto` *(página nativa de contacto de Tiendanube)*

---

## Paso 5: Orden de Secciones en la Página de Inicio (*Diseño > Página de Inicio*)

Orden pensado para maximizar tanto la **venta directa** como las **consultas de muebles a medida**:

1. **Carrusel de imágenes (Hero):** Subir `tiendanube/assets/hero-desktop-kmnd.jpg` con los textos de la sección 2 de `textos-y-politicas-kmnd.md`. *(Medidas recomendadas: Desktop `1920 × 900 px` o `1580 × 700 px`, Mobile `820 × 1000 px`).*
2. **Banners informativos (3 ítems):** Envíos e instalación · Cuotas / 10% OFF transferencia · Fabricación artesanal a pedido.
3. **Banners de categorías (4 bloques):** `Cocinas`, `Comedores`, `Livings`, `Baños` (fotos cuadradas `800 × 800 px` o `4:3`).
4. **Productos destacados (Carrusel / Grilla):** Mostrar los muebles de la categoría `Destacados`.
5. **Módulo de Imagen y Texto — "Muebles a Medida":** Explicación breve + botón directo a WhatsApp con mensaje prellenado (sección 5 de `textos-y-politicas-kmnd.md`).
6. **Mensaje institucional:** Manifiesto de Taller Katmandú (KMND).
7. **Feed de Instagram (opcional):** Conectar tu cuenta `@tallerkatmandu` para mostrar muebles terminados en obra y trabajos reales del banco de carpintería.

---

## Paso 6: Cargar el Catálogo de Productos con el CSV

1. Entrá a **Productos > Lista de productos > Exportar e importar**.
2. Hacé clic en **Importar productos desde CSV** y seleccioná `tiendanube/productos-tiendanube-kmnd.csv`.
   - *Nota importante sobre dimensiones:* Si todavía no activaste un medio de envío integrado (como Zipnova/Andreani), Tiendanube puede ignorar o avisar sobre las columnas `Alto / Ancho / Profundidad`. Si te da aviso, simplemente activá primero un medio de envío en el Paso 7 o descargá la plantilla vacía de tu tienda y pegá las columnas que correspondan.
3. Una vez importados los productos, entrá a cada uno y **subí 3 a 5 fotos reales** (formato `1080 × 1080 px` o `4:5`, luz natural, mostrando veta, herrajes cierre suave y una foto de contexto en ambiente).
4. En **Detalle de producto > Configuración**, activá:
   - Mostrar cuotas / precio con descuento por transferencia.
   - Botón o enlace de consulta por WhatsApp en cada ficha de producto.

### Cómo actualizar el CSV desde tu app `taller-katmandu` en el futuro
Cada vez que agregues muebles nuevos en el Catálogo de tu app, podés generar un CSV actualizado ejecutando en la carpeta del proyecto:
```bash
node tiendanube/exportar-catalogo-csv.js
```
Eso leerá tu base `data/taller_katmandu.db` y creará `tiendanube/productos-tiendanube-export.csv` listo para importar en Tiendanube.

---

## Paso 7: Medios de Pago y Envíos para Carpintería (Argentina)

### 7.1 Medios de Pago (*Configuraciones > Medios de pago*)
1. **Pago Nube / Mercado Pago:** Para tarjetas de crédito (3 o 6 cuotas sin interés según tu margen comercial) y débito.
2. **Transferencia bancaria (Medio de pago personalizado):**
   - Configurá un **10% de descuento automático** (muy efectivo en ticket alto de muebles).
   - Instrucciones post-compra: alias/CBU + pedir envío de comprobante por WhatsApp con el número de orden.
3. **Opción Seña 50% (para proyectos a medida):**
   - Los proyectos a medida se cotizan por WhatsApp y se cargan como presupuesto/pedido en tu app `taller-katmandu` (donde ya gestionás la seña del 50%, saldo pendiente y Kanban de taller).
   - Si un cliente quiere pagar la seña online con tarjeta, podés enviarle un link de pago o que compre el producto de servicio **Reserva y Relevamiento para Mueble a Medida** (`SRV-MED-001`).

### 7.2 Medios de Envío (*Configuraciones > Medios de envío*)
Los muebles son voluminosos y no entran en paquetería chica estándar. Te conviene activar estas 3 opciones en **Envíos personalizados** y **Locales**:
1. **Retiro por nuestro taller:** Gratis — aclarar *"Disponible una vez finalizado el plazo de fabricación (12 a 25 días hábiles). Coordinamos turno por WhatsApp."*
2. **Flete propio / Entrega CABA y GBA:** Configurar tarifas fijas por rango de códigos postales o un envío personalizado *"A coordinar según zona (CABA/GBA)"*.
3. **Envío al interior por Expreso / Zipnova:** Si despachás muebles grandes al interior, podés integrar **Zipnova** (soporta bultos de gran tamaño) o crear una opción personalizada *"Despacho por Expreso al Interior (el flete del transporte se abona al recibir)"*.

---

## Paso 8: Activar WhatsApp y Botón de Arrepentimiento

1. **Botón de WhatsApp (*Configuraciones > Comunicación > WhatsApp*):**
   - Cargá tu número en formato internacional (`54911...`) y el mensaje de bienvenida de `textos-y-politicas-kmnd.md`.
   - Activá la opción para que aparezca visible en toda la tienda (el CSS personalizado ya lo estiliza en **Verde Pino `#3a4537`** con hover en **Cedro `#6d4023`**).
2. **Botón de Arrepentimiento (obligatorio en Argentina):**
   - Entrá a **Diseño > Pie de página** y verificá que el enlace nativo de **Botón de Arrepentimiento** de Tiendanube esté activo, junto con el link a tu página `/envios-cambios-garantia`.
3. **Cómo conectar tus ventas con la app `taller-katmandu`:**
   - Cuando ingrese una venta de catálogo o una consulta a medida desde la tienda, registrá el pedido en tu app seleccionando el canal de contacto `web` (o `whatsapp`) para mantener exactos tus indicadores de **CAC, ROAS, Posición Financiera y Kanban de Producción**.

---

## Checklist Rápido antes de Lanzar

- [ ] Plantilla **Amazonas** activa
- [ ] Logo transparente `logo-kmnd-mark.png` y `favicon.png` subidos
- [ ] Paleta HEX KMND cargada en Colores de marca + CSS pegado en Edición avanzada
- [ ] 4 páginas institucionales creadas (`Quiénes Somos`, `Muebles a Medida`, `Preguntas Frecuentes`, `Envíos, Cambios y Garantía`)
- [ ] Menú principal y menú de pie de página vinculados
- [ ] CSV de productos importado + fotos reales subidas en cada mueble
- [ ] Medios de pago (cuotas + 10% transferencia) y envíos (retiro + flete + interior) probados con una compra de prueba
- [ ] Botón de WhatsApp probado desde celular
