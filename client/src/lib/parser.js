import * as XLSX from 'xlsx';
import { dateToStr, num, normalizeBounce, timeValueToSeconds, parseRu, timeStringToSeconds } from './formatters';

export function parseWorkbook(wb) {
  const dictSheet = findSheet(wb, ['Словарь']);
  if (!dictSheet) throw new Error('Не найден лист "Словарь"');
  const dictRows = XLSX.utils.sheet_to_json(dictSheet, { header: 1, defval: null });

  const header = (dictRows[0] || []).map(c => String(c || '').toLowerCase().trim());
  const productColIdx = header.findIndex(h => h.includes('продукт'));

  const dict = [];
  for (let i = 1; i < dictRows.length; i++) {
    const r = dictRows[i];
    if (!r[0]) continue;
    const product = productColIdx >= 0 ? (r[productColIdx] || 'Без продукта') : 'Без продукта';
    dict.push({
      platform: r[0],
      type: r[1],
      metricRule: parseRule(r[2]),
      adriverRule: parseRule(r[3]),
      product: String(product).trim()
    });
  }

  const benchSheet = findSheet(wb, ['Бенчмарки']);
  if (!benchSheet) throw new Error('Не найден лист "Бенчмарки"');
  const { benchmarks, yearly } = parseBenchmarks(
    XLSX.utils.sheet_to_json(benchSheet, { header: 1, defval: null })
  );

  const adSheet = findSheet(wb, ['Адривер']);
  if (!adSheet) throw new Error('Не найден лист "Адривер"');
  const adriver = XLSX.utils.sheet_to_json(adSheet, { raw: true })
    .map(r => ({
      dateStr: dateToStr(r['Дата']),
      counter: String(r['Счётчик'] || '').trim(),
      Fraud: num(r['Fraud']),
      Visibility: num(r['Visibility']),
      'Brand Safety': num(r['Brand Safety'])
    }))
    .filter(r => r.dateStr && r.counter);

  const ymSheet = findSheet(wb, ['Яндекс Метрика', 'Метрика']);
  if (!ymSheet) throw new Error('Не найден лист "Яндекс Метрика"');
  const { metricsUtm, metricsDirect } = parseMetrics(ymSheet);

  return { dict, benchmarks, yearly, adriver, metricsUtm, metricsDirect };
}

function findSheet(wb, names) {
  for (const n of names) {
    const f = wb.SheetNames.find(s => s.toLowerCase().trim() === n.toLowerCase().trim());
    if (f) return wb.Sheets[f];
  }
  for (const n of names) {
    const f = wb.SheetNames.find(s => s.toLowerCase().includes(n.toLowerCase()));
    if (f) return wb.Sheets[f];
  }
  return null;
}

function parseRule(text) {
  if (!text) return null;
  const s = String(text);
  const quoted = s.match(/["«]([^"»]+)["»]/);
  if (quoted) return { type: 'contains', value: quoted[1].trim() };
  const colon = s.match(/[:：]\s*(.+)$/);
  if (colon) return { type: 'equals', value: colon[1].trim() };
  return { type: 'contains', value: s.trim() };
}

function parseBenchmarks(rows) {
  const benchmarks = {};
  const yearly = {};
  let mode = null;
  let headers = null;

  for (const row of rows) {
    if (!row || row.every(c => c == null || c === '')) continue;
    const first = String(row[0] || '').toLowerCase();
    if (first.includes('бенчмарк')) { mode = 'bench'; headers = null; continue; }
    if (first.includes('2025') || first.includes('обобщ')) { mode = 'yearly'; headers = null; continue; }
    if (mode && !headers) {
      if (first.includes('тип') || first.includes('площадка')) { headers = row; continue; }
    }
    if (mode === 'bench' && headers) {
      const entry = {};
      for (let i = 1; i < headers.length; i++) {
        if (headers[i]) entry[headers[i]] = parseBenchValue(row[i]);
      }
      if (row[0]) benchmarks[row[0]] = entry;
    } else if (mode === 'yearly' && headers) {
      const entry = { type: row[1] };
      for (let i = 2; i < headers.length; i++) {
        if (headers[i]) entry[headers[i]] = toNumberOrTime(row[i]);
      }
      if (row[0]) yearly[row[0]] = entry;
    }
  }
  return { benchmarks, yearly };
}

function parseBenchValue(v) {
  if (v == null) return null;
  if (typeof v === 'number') return { op: null, value: v };
  const s = String(v).trim();
  const m = s.match(/^([<>≤≥])\s*(.+)$/);
  if (!m) {
    const n = parseRu(s);
    return { op: null, value: n != null ? n : s };
  }
  const op = m[1];
  const rest = m[2].trim();
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(rest)) {
    return { op, value: timeStringToSeconds(rest), isTime: true };
  }
  const n = parseRu(rest);
  return { op, value: n != null ? n : rest };
}

function toNumberOrTime(v) {
  if (v == null) return null;
  if (v instanceof Date) return v.getUTCHours() * 3600 + v.getUTCMinutes() * 60 + v.getUTCSeconds();
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^\d{1,2}:\d{2}/.test(v)) return timeStringToSeconds(v);
  return parseRu(v);
}

function parseMetrics(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true });
  if (!rows.length) return { metricsUtm: [], metricsDirect: [] };
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    const r = rows[i].map(c => String(c || '').toLowerCase());
    if (r.some(c => c.includes('дата визита')) && r.some(c => c.includes('utm') || c.includes('кампан'))) {
      headerRowIdx = i; break;
    }
  }
  if (headerRowIdx < 0) return { metricsUtm: [], metricsDirect: [] };

  const headers = rows[headerRowIdx].map(c => c ? String(c).trim() : '');
  const emptyColIdx = headers.findIndex((h, idx) => idx > 0 && !h);
  const leftHeaders = emptyColIdx > 0 ? headers.slice(0, emptyColIdx) : headers;
  const rightHeaders = emptyColIdx > 0 ? headers.slice(emptyColIdx + 1) : [];
  const rightOffset = emptyColIdx + 1;

  const parseTable = (hdrs, offset) => {
    const out = [];
    const idx = {};
    hdrs.forEach((h, i) => {
      const hl = h.toLowerCase();
      if (hl.includes('дата')) idx.date = i + offset;
      else if (hl.includes('utm') || hl.includes('кампан')) idx.key = i + offset;
      else if (hl.includes('роботн')) idx.robot = i + offset;
      else if (hl.includes('bounce') || hl.includes('отказ')) idx.bounce = i + offset;
      else if (hl.includes('time') || hl.includes('время')) idx.time = i + offset;
      else if (hl.includes('pages') || hl.includes('глубина') || hl.includes('страниц')) idx.pages = i + offset;
    });
    for (let i = headerRowIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r[idx.date] || !r[idx.key]) continue;
      out.push({
        dateStr: dateToStr(r[idx.date]),
        key: String(r[idx.key]).trim(),
        'Роботность': num(r[idx.robot]),
        'Bounce rate': normalizeBounce(num(r[idx.bounce])),
        'Average time': timeValueToSeconds(r[idx.time]),
        'Pages': num(r[idx.pages])
      });
    }
    return out;
  };

  return {
    metricsUtm: parseTable(leftHeaders, 0),
    metricsDirect: rightHeaders.length ? parseTable(rightHeaders, rightOffset) : []
  };
}
