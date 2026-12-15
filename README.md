# Taller Katmandú - Sistema Integral de Gestión para Carpintería

Aplicación de escritorio para Windows diseñada a medida para carpinterías y talleres de muebles, combinando el control técnico de taller (planos, despieces milimétricos y consumo de placas) con la gestión financiera y económica del negocio.

---

## 🚀 Inicio Rápido en Windows

Para abrir la aplicación, simplemente hacé **doble clic** en cualquiera de estos accesos directos incluidos en la carpeta:

1. **`Iniciar Taller Katmandu.bat`**: Inicia la aplicación como programa de escritorio nativo con ventana maximizada.
2. **`Abrir en Navegador Local.bat`**: Inicia el servidor local y abre la aplicación en modo ventana independiente o en tu navegador web habitual (`http://localhost:3001`).

---

## 🪚 Módulos y Funcionalidades

### 1. Sección de Costos y Cotizador Inteligente
* **Cálculo de Placas**: Cálculo automático de placas necesarias (dimensiones estándar 2750 x 1830 mm o maderas macizas) considerando el **desperdicio configurable** (por defecto 12%).
* **Tapacantos**: Metros lineales de tapacanto PVC (0.45mm y 2mm antichoque) multiplicados por su costo unitario.
* **Herrajes y Accesorios**: Correderas telescópicas con cierre suave, bisagras cazoleta 35mm, tiradores gola, pistones a gas, patas regulables.
* **Mano de Obra y Taller**: Horas hombre de trabajo en banco/máquinas ($/h) y horas de colocación/montaje en obra.
* **Margen Comercial (Markup)**: Slider interactivo para fijar el porcentaje de ganancia deseado (ej. 45%). Muestra el costo directo real vs el precio de venta al público y la ganancia neta.
* **Presupuesto Formal Imprimible**: Genera una cotización lista para imprimir o guardar en PDF para el cliente, con membrete de Taller Katmandú, condiciones de pago (50% seña, 50% entrega) y validez de la oferta.
* **Conversión Directa**: Con 1 clic en "Aprobar y Crear Pedido", el presupuesto se convierte en una orden de producción activa.

### 2. Seguimiento de Pedidos (Producción y Taller)
* **Tablero Kanban Dinámico**: 8 estados del flujo real de carpintería:
  1. *Presupuesto*
  2. *Confirmado (Con seña)*
  3. *En Planos y Despiece*
  4. *Materiales en Taller*
  5. *En Corte y Canteado*
  6. *En Armado y Lustre*
  7. *Listo para Entrega*
  8. *Entregado y Cobrado*
* **Vista en Tabla**: Vista de lista con filtros por cliente, fecha prometida de entrega y prioridad (Normal, Alta, Urgente).
* **Ficha Técnica del Pedido**: Datos del cliente (teléfono/WhatsApp, dirección de entrega), importes (total, seña cobrada, saldo pendiente), planos adjuntos y despiece.
* **Registro de Cobros**: Botón para registrar cobros parciales o saldos finales, actualizando el pedido y la caja diaria automáticamente.
* **Hoja de Taller para el Banco de Trabajo**: Vista e impresión de la orden de producción técnica con casillas de verificación de control de calidad para el carpintero.

### 3. Catálogo de Productos con Planos y Despieces
* **Biblioteca de Diseños**: Muebles de catálogo (Bajo mesadas, Alacenas, Mesas en maderas macizas como Petiribí o Paraíso, Racks TV flotantes, Vanitorys, etc.).
* **Subida y Visualización de Planos**: Soporte para subir planos en PDF o imágenes técnicas, visualizables directamente en la aplicación.
* **Editor de Despiece (Cut list)**:
  - Lista de piezas con medidas milimétricas (Largo, Ancho, Espesor).
  - Material y sentido de veta.
  - Indicación de bordes con tapacanto (L1, L2, A1, A2).
* **Clonación a Pedido**: Botón para generar un nuevo pedido para un cliente específico a partir de cualquier modelo del catálogo.

### 4. Movimientos de Dinero (Caja Diaria)
* **Registro Intuitivo**: Botones de 1 clic para registrar **Nuevo Ingreso** y **Nuevo Egreso**.
* **Categorías Reales de Carpintería**:
  - *Ingresos*: Señas de pedidos, Saldos contra entrega, Venta de muebles de stock, Venta de retazos de madera.
  - *Egresos*: Compra de placas y madera en madereras, Herrajes, Insumos de taller (lijas, colas, tornillos), Alquiler del taller, Luz trifásica, Fletes, Mantenimiento de herramientas, Sueldos, Retiro de ganancias.
* **Saldos en Tiempo Real por Medio de Pago**: Efectivo en caja chica de taller, Banco / Transferencias, Mercado Pago / Billeteras Digitales.
* **Filtros Avanzados**: Búsqueda por concepto, filtrado por fecha, tipo de movimiento y medio de pago.

### 5. Posición Económica y Financiera del Negocio
El panel más importante para la salud y rentabilidad del emprendimiento:
* **Posición Financiera (Liquidez y Caja Real - ¿Dónde está la plata hoy?)**:
  - Saldo total disponible inmediato.
  - Total de cuentas a cobrar de clientes (saldos pendientes de pedidos en curso o entregados).
  - Capital de trabajo total disponible.
  - Ratio de cobertura (cuántos meses de costos fijos cubre tu dinero actual).
* **Posición Económica (Rentabilidad y Rendimiento - ¿El negocio es rentable?)**:
  - Ventas totales pactadas / devengadas.
  - Costo directo de mercadería y materiales (COGS).
  - **Margen Bruto de Producción** ($ y %).
  - Gastos operativos fijos del taller (alquiler, luz trifásica, amortizaciones).
  - **Beneficio Operativo Neto Real**.
  - **Punto de Equilibrio Mensual**: Facturación mínima necesaria para cubrir todos los costos fijos.
* **Gráficos Interactivos**:
  - Comparativo mensual de Ingresos vs Egresos vs Ganancia.
  - Distribución de gastos en gráfico de dona (Maderas, Alquiler, Luz, Herrajes, Fletes).

### 6. Copia de Seguridad y Datos Locales
* **Base de Datos SQLite Local**: Todos los datos se almacenan en `data/taller_katmandu.db` dentro de tu equipo, sin suscripciones ni dependencias de internet.
* **Respaldo en 1 Clic**: Botón para descargar un archivo de copia de seguridad `.json` completo o restaurarlo en cualquier momento.

---

## 🛠️ Tecnologías Utilizadas
* **Backend**: Node.js, Express, SQLite3, Multer.
* **Frontend**: React 19, Vite, Tailwind CSS v4, Lucide Icons, Recharts.
* **Desktop**: Electron y lanzadores de ventana nativa de Windows.
