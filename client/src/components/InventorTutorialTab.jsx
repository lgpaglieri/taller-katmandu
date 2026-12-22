import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Check,
  Download,
  Box,
  Layers,
  Wrench,
  FileCode2,
  HelpCircle,
  Play,
  Sparkles,
  AlertTriangle,
  Printer,
} from 'lucide-react';
import { PIECE_ROLES } from '../utils/inventorCadEngine';
import { downloadTextFile } from '../utils/dxfExporter';
import { notify } from '../utils/feedback';

const ILOGIC_RULE_CODE = `' ============================================================================
' Regla iLogic para Autodesk Inventor -> Exportar mueble a Taller Katmandú
' Compatible con Ensamblajes (.iam) y Piezas Multicuerpo (.ipt)
' Genera un archivo .json con coordenadas 3D exactas en milímetros (mm)
' ============================================================================
Imports System.IO
Imports System.Globalization
Imports System.Text

Sub Main()
    Dim doc As Document = ThisDoc.Document
    Dim baseName As String = System.IO.Path.GetFileNameWithoutExtension(doc.FullFileName)
    If String.IsNullOrEmpty(baseName) Then baseName = "Mueble_Inventor"

    Dim dlg As New System.Windows.Forms.SaveFileDialog()
    dlg.Filter = "Archivo Taller Katmandú (*.json)|*.json"
    dlg.FileName = baseName & "_katmandu.json"
    If dlg.ShowDialog() <> System.Windows.Forms.DialogResult.OK Then Return

    Dim sb As New StringBuilder()
    Dim inv As CultureInfo = CultureInfo.InvariantCulture
    sb.AppendLine("{")
    sb.AppendLine("  ""title"": """ & EscapeJson(baseName) & """,")
    sb.AppendLine("  ""unit"": ""mm"",")
    sb.AppendLine("  ""pieces"": [")

    Dim entries As New List(Of String)

    If doc.DocumentType = DocumentTypeEnum.kAssemblyDocumentObject Then
        Dim asmDoc As AssemblyDocument = DirectCast(doc, AssemblyDocument)
        For Each occ As ComponentOccurrence In asmDoc.ComponentDefinition.Occurrences.AllLeafOccurrences
            If occ.Suppressed OrElse Not occ.Visible Then Continue For
            Dim rb As Box = occ.RangeBox
            ' Inventor usa centímetros internamente en la API -> multiplicar por 10 para mm
            Dim minX As Double = rb.MinPoint.X * 10.0
            Dim minY As Double = rb.MinPoint.Y * 10.0
            Dim minZ As Double = rb.MinPoint.Z * 10.0
            Dim maxX As Double = rb.MaxPoint.X * 10.0
            Dim maxY As Double = rb.MaxPoint.Y * 10.0
            Dim maxZ As Double = rb.MaxPoint.Z * 10.0

            Dim matName As String = "Melamina 18mm"
            Try
                Dim pDoc As PartDocument = TryCast(occ.Definition.Document, PartDocument)
                If pDoc IsNot Nothing AndAlso pDoc.ActiveMaterial IsNot Nothing Then
                    matName = pDoc.ActiveMaterial.DisplayName
                End If
            Catch
            End Try

            entries.Add(FormatPiece(occ.Name, matName, minX, minY, minZ, maxX, maxY, maxZ, inv))
        Next
    ElseIf doc.DocumentType = DocumentTypeEnum.kPartDocumentObject Then
        Dim partDoc As PartDocument = DirectCast(doc, PartDocument)
        Dim matName As String = If(partDoc.ActiveMaterial IsNot Nothing, partDoc.ActiveMaterial.DisplayName, "Melamina 18mm")
        For Each body As SurfaceBody In partDoc.ComponentDefinition.SurfaceBodies
            If Not body.Visible Then Continue For
            Dim rb As Box = body.RangeBox
            entries.Add(FormatPiece(body.Name, matName, rb.MinPoint.X * 10.0, rb.MinPoint.Y * 10.0, rb.MinPoint.Z * 10.0, rb.MaxPoint.X * 10.0, rb.MaxPoint.Y * 10.0, rb.MaxPoint.Z * 10.0, inv))
        Next
    Else
        MessageBox.Show("Abrí un ensamblaje (.iam) o una pieza multicuerpo (.ipt).", "Taller Katmandú")
        Return
    End If

    sb.AppendLine(String.Join("," & vbCrLf, entries))
    sb.AppendLine("  ]")
    sb.AppendLine("}")

    File.WriteAllText(dlg.FileName, sb.ToString(), Encoding.UTF8)
    MessageBox.Show("Exportado con éxito (" & entries.Count & " piezas)." & vbCrLf & "Subí este archivo .json en Taller Katmandú -> Inventor 3D.", "Taller Katmandú")
End Sub

Function FormatPiece(pName As String, mat As String, x1 As Double, y1 As Double, z1 As Double, x2 As Double, y2 As Double, z2 As Double, inv As CultureInfo) As String
    Return "    { ""name"": """ & EscapeJson(pName) & """, ""material"": """ & EscapeJson(mat) & """, " & _
           """min"": { ""x"": " & Math.Round(x1, 2).ToString(inv) & ", ""y"": " & Math.Round(y1, 2).ToString(inv) & ", ""z"": " & Math.Round(z1, 2).ToString(inv) & " }, " & _
           """max"": { ""x"": " & Math.Round(x2, 2).ToString(inv) & ", ""y"": " & Math.Round(y2, 2).ToString(inv) & ", ""z"": " & Math.Round(z2, 2).ToString(inv) & " } }"
End Function

Function EscapeJson(s As String) As String
    If String.IsNullOrEmpty(s) Then Return ""
    Return s.Replace("\\", "\\\\").Replace("""", "\\""")
End Function
`;

const NAMING_CHEATSHEET = [
  { role: 'puerta_izq', keywords: 'Puerta_Izq, Pta_Izq, Hoja_I', example: 'Puerta_Izq_1', result: 'Bisagras Ø35 en borde izquierdo + base a 37 mm en lateral' },
  { role: 'puerta_der', keywords: 'Puerta_Der, Pta_Der, Hoja_D', example: 'Puerta_Der_1', result: 'Bisagras Ø35 en borde derecho + detección automática de codo (recta/acodada/interior)' },
  { role: 'puerta_abat', keywords: 'Puerta_Abat, Pta_Piston', example: 'Puerta_Abatible_Sup', result: 'Bisagras en borde superior + pistón a gas 80N/100N' },
  { role: 'frente_cajon', keywords: 'Frente_Cajon, Tapa_Cajon', example: 'Frente_Cajon_1', result: 'Calcula par de correderas según profundidad + tirador + línea de fijación en lateral' },
  { role: 'cajon_lat', keywords: 'Cajon_Lat, Lat_Cajon', example: 'Cajon_1_Lat_Izq', result: 'Armado de caja de cajón con tornillos 3.5×35 mm (sin mezclar con casco)' },
  { role: 'estante_fijo', keywords: 'Estante, Repisa, Balda', example: 'Estante_Fijo_Medio', result: 'Unión estructural (Minifix + tarugo o tornillo) en ambos laterales/divisores' },
  { role: 'estante_movil', keywords: 'Estante_Movil, Estante_Reg', example: 'Estante_Movil_1', result: '4 soportes metálicos + perforaciones Sistema 32 (Ø5 cada 32 mm) en laterales' },
  { role: 'lateral', keywords: 'Lateral, Costado, Lat', example: 'Lateral_Izquierdo', result: 'Placa estructural principal que recibe pernos, bases de bisagra, correderas y ranura' },
  { role: 'divisor', keywords: 'Divisor, Tabique, Parante', example: 'Divisor_Central', result: 'Placa vertical interior; detecta si comparte puertas (bisagra acodada)' },
  { role: 'techo', keywords: 'Techo, Tapa, Sombrero', example: 'Techo', result: 'Placa horizontal superior con uniones a laterales y ranura de fondo' },
  { role: 'piso', keywords: 'Piso, Base, Suelo', example: 'Piso', result: 'Placa horizontal inferior con tambor Minifix en cara interior' },
  { role: 'fondo', keywords: 'Fondo, Trasera, Respaldo', example: 'Fondo_MDF_3mm', result: 'Genera ranura de fondo (ej. 4×8 mm) en casco o calcula tornillos/clavos' },
  { role: 'zocalo', keywords: 'Zocalo, Banquina', example: 'Zocalo_Frontal', result: 'Unión inferior + cálculo de regatones niveladores' },
  { role: 'faja', keywords: 'Faja, Travesano, Amarre', example: 'Faja_Superior_Frontal', result: 'Unión superior de bajo mesada con Minifix/tarugo o tornillos' },
];

export default function InventorTutorialTab({ onLoadDemo }) {
  const [copied, setCopied] = useState(false);

  const handleCopyIlogic = async () => {
    try {
      await navigator.clipboard.writeText(ILOGIC_RULE_CODE);
      setCopied(true);
      notify('Código iLogic copiado al portapapeles', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      notify('No se pudo copiar automáticamente. Podés descargarlo con el botón de al lado.', 'info');
    }
  };

  const handleDownloadIlogic = () => {
    downloadTextFile('Exportar_Taller_Katmandu.iLogicVb', ILOGIC_RULE_CODE, 'text/plain;charset=utf-8');
    notify('Archivo .iLogicVb descargado con éxito', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Cabecera de bienvenida del tutorial */}
      <div className="bg-gradient-to-br from-[#3a4537] via-[#2f392c] to-[#463a2c] text-white rounded-2xl p-6 shadow-md border border-[#5a4b3a]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-[#f2b578]">
              <BookOpen className="w-3.5 h-3.5" />
              Guía Completa de Uso • Autodesk Inventor → Taller Katmandú
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Cómo importar tus muebles de Inventor, calcular herrajes y sacar los planos de mecanizado
            </h2>
            <p className="text-xs sm:text-sm text-[#dedbd5] leading-relaxed">
              Este módulo lee tus modelos 3D directamente en tu computadora (sin subir archivos a la nube ni pagar licencias extra). Detecta cada placa, reconoce contactos entre piezas, calcula herrajes con los precios de tu taller y dibuja los planos acotados listos para imprimir o mandar a CNC.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
            <button
              onClick={() => onLoadDemo && onLoadDemo('bajomesada')}
              className="px-4 py-2.5 rounded-xl bg-[#8c4416] hover:bg-[#a8561e] text-white text-xs font-black flex items-center justify-center gap-2 shadow-md border border-[#e0ae7f]/50 cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4" />
              Probar ahora: Bajo Mesada 3D
            </button>
            <button
              onClick={() => onLoadDemo && onLoadDemo('placard')}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#f4f3f0] text-xs font-bold flex items-center justify-center gap-2 border border-white/20 cursor-pointer transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#f2b578]" />
              Probar ahora: Placard 2 Puertas
            </button>
          </div>
        </div>
      </div>

      {/* Flujo de 5 Pasos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Paso 1 */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#8c4416] text-white font-black text-sm flex items-center justify-center shrink-0">1</span>
            <h3 className="font-black text-sm text-slate-900 dark:text-white">Exportá el mueble desde Inventor</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Abrí tu ensamblaje (<code className="font-mono font-bold">.iam</code>) o pieza multicuerpo (<code className="font-mono font-bold">.ipt</code>) en Autodesk Inventor y seguí esta ruta:
          </p>
          <ol className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5 list-decimal list-inside bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
            <li>Menú <b>Archivo → Exportar → Formato CAD</b></li>
            <li>En tipo de archivo elegí <b>Archivos STEP (*.stp, *.step)</b></li>
            <li>Clic en <b>Opciones</b> y verificá: Protocolo <b>AP214</b> (o AP242) y Unidades en <b>Milímetros</b></li>
            <li>Guardá el archivo y arrastralo a la pestaña <b>Visor 3D & Piezas</b></li>
          </ol>
          <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
            Tip: Si usás un <b>.ipt multicuerpo</b>, asegurate de que cada placa sea un <b>sólido independiente</b> (al extruir elegí "Nuevo sólido", no "Unir").
          </p>
        </div>

        {/* Paso 2 */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#8c4416] text-white font-black text-sm flex items-center justify-center shrink-0">2</span>
            <h3 className="font-black text-sm text-slate-900 dark:text-white">Definí qué es Puerta, Cajón, Lateral...</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            La app combina <b>3 capas inteligentes</b> para clasificar cada tabla automáticamente:
          </p>
          <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-2">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span><b>Por nombre de Inventor:</b> si tu pieza se llama <code>Puerta_Izq</code> o <code>Frente_Cajon_1</code>, la detecta al instante.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span><b>Por geometría 3D:</b> si dejaste nombres tipo <code>Pieza1</code>, deduce laterales, techo, piso, puertas y fondo por posición y espesor.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span><b>Ajuste en 1 clic:</b> tocá cualquier placa en el 3D y cambiale el rol o el tipo de bisagra en el panel derecho.</span>
            </li>
          </ul>
        </div>

        {/* Paso 3 */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#8c4416] text-white font-black text-sm flex items-center justify-center shrink-0">3</span>
            <h3 className="font-black text-sm text-slate-900 dark:text-white">Revisá el 3D, orientá y explotelo</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            En el visor 3D vas a ver el mueble <b>pintado por colores según rol</b> (verde = puertas, naranja = cajones, azul = estantes, gris = casco).
          </p>
          <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
            <li>• Si llegó acostado, cambiá <b>Eje Vertical: Y / Z</b> en la barra superior.</li>
            <li>• Si las puertas quedaron mirando atrás o de costado, usá <b>Rotar Frente (90° / 180°)</b> hasta que el frente mire hacia vos.</li>
            <li>• Mové el deslizador <b>Vista Explosionada</b> o activá <b>Rayos X</b> para revisar uniones internas y puntos de herrajes 3D.</li>
          </ul>
        </div>

        {/* Paso 4 */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#8c4416] text-white font-black text-sm flex items-center justify-center shrink-0">4</span>
            <h3 className="font-black text-sm text-slate-900 dark:text-white">Ajustá tus reglas de Herrajes</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            En la pestaña <b>Herrajes & Reglas</b> definís una sola vez cómo trabaja tu taller (se guarda automáticamente):
          </p>
          <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
            <li>• <b>Sistema de armado:</b> Minifix + tarugo Ø8, solo Minifix, tornillos 4×50 o solo tarugos.</li>
            <li>• <b>Unión individual:</b> podés cambiar una unión específica desde el listado de uniones en la pestaña 3D.</li>
            <li>• <b>Precios automáticos:</b> la app busca cada herraje en tu tabla de <b>Insumos & Config</b> para cotizarlo al instante.</li>
          </ul>
        </div>

        {/* Paso 5 */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs md:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#8c4416] text-white font-black text-sm flex items-center justify-center shrink-0">5</span>
            <h3 className="font-black text-sm text-slate-900 dark:text-white">Sacá los Planos de Mecanizado, DXF y conectá con el Taller</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-1">
              <div className="font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5" /> Legajo Imprimible PDF
              </div>
              <p className="text-slate-700 dark:text-slate-300 text-[11px]">
                Genera hojas A4 con la lista de herrajes + plano acotado 2D y tabla de coordenadas <b>(X, Y, Ø, Prof)</b> para taladro de banco o plantilla.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 space-y-1">
              <div className="font-black text-sky-900 dark:text-sky-300 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" /> Exportación DXF para CNC
              </div>
              <p className="text-slate-700 dark:text-slate-300 text-[11px]">
                Descargá cada pieza o el mueble entero en <b>.DXF</b> con capas separadas por broca y profundidad (listo para Aspire / VCarve).
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 space-y-1">
              <div className="font-black text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Integrado a Katmandú
              </div>
              <p className="text-slate-700 dark:text-slate-300 text-[11px]">
                Mandá las placas al <b>Optimizador de Corte</b>, guardá el diseño en el <b>Catálogo</b> o cargá los herrajes en <b>Programar Compras</b> en 1 clic.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabla de nombres recomendados en Inventor */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center gap-2">
            <Box className="w-4 h-4 text-[#8c4416]" />
            <h3 className="font-black text-sm text-slate-900 dark:text-white">
              Guía de Nombres Recomendados en Autodesk Inventor (Detección 100% Automática)
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
            No distingue mayúsculas ni acentos
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold uppercase text-[10px]">
              <tr>
                <th className="py-2.5 px-4">Rol y Color 3D</th>
                <th className="py-2.5 px-4">Palabras clave detectadas</th>
                <th className="py-2.5 px-4">Ejemplo en Inventor</th>
                <th className="py-2.5 px-4">Qué calcula automáticamente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {NAMING_CHEATSHEET.map((row) => {
                const roleInfo = PIECE_ROLES.find(r => r.id === row.role);
                return (
                  <tr key={row.role} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: roleInfo?.color || '#64748b' }} />
                        {roleInfo?.label || row.role}
                      </span>
                    </td>
                    <td className="py-2 px-4 font-mono text-[11px] text-[#8c4416] dark:text-amber-400 font-semibold">
                      {row.keywords}
                    </td>
                    <td className="py-2 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {row.example}
                    </td>
                    <td className="py-2 px-4 text-slate-600 dark:text-slate-300">
                      {row.result}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bonus PRO: Regla iLogic para Autodesk Inventor */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 flex items-center justify-center">
              <FileCode2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900 dark:text-white">
                Bonus PRO: Regla iLogic para exportar desde Inventor en 1 clic (.json)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Opcional — además de importar .STEP, podés pegar esta regla en Inventor (<i>Administrar → iLogic → Agregar regla</i>) para exportar dimensiones exactas + materiales en 1 segundo.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyIlogic}
              className="px-3 py-1.5 rounded-lg bg-[#8c4416] hover:bg-[#a8561e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar código'}
            </button>
            <button
              onClick={handleDownloadIlogic}
              className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar .iLogicVb
            </button>
          </div>
        </div>

        <pre className="p-4 text-[11px] font-mono bg-slate-950 text-emerald-300 overflow-x-auto max-h-72 leading-relaxed">
          {ILOGIC_RULE_CODE}
        </pre>
      </div>

      {/* Preguntas frecuentes y solución de problemas */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#8c4416]" />
          <h3 className="font-black text-sm text-slate-900 dark:text-white">
            Preguntas Frecuentes y Solución Rápida de Problemas
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              Mi mueble llegó acostado o mirando hacia atrás
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              En la barra superior del <b>Visor 3D</b> cambiá <b>Eje Vertical (Y / Z)</b> y usá los botones <b>Rotar Frente</b> hasta que las puertas miren hacia vos. Al rotarlo, la app recalcula automáticamente todas las bisagras, correderas y planos.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              Las medidas aparecen multiplicadas o divididas por 10
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Algunas plantillas de Inventor exportan en <b>cm</b> o <b>pulgadas</b>. Cambiá el selector <b>Unidades</b> en la barra superior de la pestaña 3D (`mm`, `cm`, `m` o `pulg`) y se ajusta todo al instante.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              En Inventor modelé todo en un solo .ipt y llegó como 1 bloque
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Cuando modelás multicuerpo en un solo <code>.ipt</code>, cada extrusión debe usar la opción <b>Nuevo sólido</b> (no "Unir"). Así Inventor exporta cada placa por separado dentro del mismo `.STEP`.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              ¿Cómo sé qué es Cara A y Cara B en los planos 2D?
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              El punto rojo <b>(0,0)</b> marca la esquina inferior izquierda de la placa. Para puertas, las cazoletas Ø35 siempre van en la <b>Cara B</b> (cara interior trasera). En cada tabla de coordenadas tenés la distancia exacta X e Y en milímetros desde ese origen.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
