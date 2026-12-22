/* Web Worker para importar archivos STEP/IGES de Autodesk Inventor con OpenCASCADE WASM */
/* global importScripts, occtimportjs */

importScripts('occt-import-js.js');

let occtPromise = null;

function getOcct() {
  if (!occtPromise) {
    occtPromise = occtimportjs({
      locateFile: function (path) {
        return path;
      }
    });
  }
  return occtPromise;
}

self.onmessage = async function (ev) {
  const { id, format, buffer, params } = ev.data || {};
  try {
    const occt = await getOcct();
    let result;
    if (format === 'step') {
      result = occt.ReadStepFile(buffer, params || null);
    } else if (format === 'iges') {
      result = occt.ReadIgesFile(buffer, params || null);
    } else {
      result = occt.ReadFile(format || 'step', buffer, params || null);
    }
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err && err.message ? err.message : 'Error al procesar archivo CAD en OpenCASCADE'
    });
  }
};
