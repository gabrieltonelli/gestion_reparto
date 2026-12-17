import writeXlsxFile from 'write-excel-file/browser';

function normalizeExcelFilename(filename) {
  const base = String(filename || 'exportacion').trim() || 'exportacion';
  if (/\.xlsx$/i.test(base)) return base;
  if (/\.csv$/i.test(base)) return base.replace(/\.csv$/i, '.xlsx');
  return `${base}.xlsx`;
}

function sanitizeSheetName(sheetName) {
  const cleaned = String(sheetName || 'Datos')
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || 'Datos';
}

function toExcelCell(val) {
  if (val === null || val === undefined) {
    return { type: String, value: '' };
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? { type: Number, value: val } : { type: String, value: '' };
  }
  if (typeof val === 'boolean') {
    return { type: Boolean, value: val };
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime())
      ? { type: String, value: '' }
      : { type: Date, value: val, format: 'dd/mm/yyyy' };
  }
  return { type: String, value: String(val) };
}

/**
 * Genera y descarga un archivo Excel nativo (.xlsx) con encabezados con estilo y ancho de columnas ajustado.
 */
export async function downloadExcel(filename, headers, rows, options = {}) {
  const safeHeaders = (headers || []).map((h) => String(h ?? ''));
  const safeRows = rows || [];

  const headerRow = safeHeaders.map((h) => ({
    type: String,
    value: h,
    fontWeight: 'bold',
    backgroundColor: '#e2e8f0',
    color: '#0f172a',
  }));

  const dataRows = safeRows.map((row) =>
    safeHeaders.map((_, idx) => toExcelCell(Array.isArray(row) ? row[idx] : ''))
  );

  const columns = safeHeaders.map((h, idx) => {
    let maxLen = h.length;
    for (const row of safeRows) {
      const raw = Array.isArray(row) ? row[idx] : '';
      const text = raw === null || raw === undefined ? '' : String(raw);
      if (text.length > maxLen) maxLen = text.length;
    }
    return { width: Math.min(Math.max(maxLen + 3, 12), 48) };
  });

  await writeXlsxFile([headerRow, ...dataRows], {
    sheet: sanitizeSheetName(options.sheetName),
    columns,
    stickyRowsCount: 1,
  }).toFile(normalizeExcelFilename(filename));
}
