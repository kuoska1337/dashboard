import * as XLSX from 'xlsx';

export const METRICS_DEF = {
  'Роботность':   { direction: 'less',    fmt: 'pct' },
  'Bounce rate':  { direction: 'less',    fmt: 'pct' },
  'Average time': { direction: 'greater', fmt: 'time' },
  'Pages':        { direction: 'greater', fmt: 'num' },
  'Fraud':        { direction: 'less',    fmt: 'pct' },
  'Visibility':   { direction: 'greater', fmt: 'pct' },
  'Brand Safety': { direction: 'greater', fmt: 'pct' }
};

export const METRIC_KEYS = Object.keys(METRICS_DEF);

export function dateToStr(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') {
    const parsed = XLSX.SSF.parse_date_code(v);
    if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2,'0')}-${String(parsed.d).padStart(2,'0')}`;
    return null;
  }
  if (typeof v === 'string') {
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const dm = v.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
    if (dm) return `${dm[3]}-${dm[2]}-${dm[1]}`;
    const d = new Date(v);
    if (!isNaN(d)) return dateObjToStr(d);
    return null;
  }
  if (v instanceof Date) return dateObjToStr(v);
  return null;
}

function dateObjToStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

export function formatDateRu(s) {
  if (!s) return '—';
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
}

export function formatUploadTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2,'0')}.${String(d.getMonth()+1).padStart(2,'0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

export function parseRu(s) {
  if (s == null) return null;
  let x = String(s).trim();
  const hasPct = x.includes('%');
  x = x.replace('%', '').replace(',', '.').trim();
  const n = parseFloat(x);
  if (isNaN(n)) return null;
  return hasPct ? n / 100 : n;
}

export function timeStringToSeconds(s) {
  const p = s.split(':').map(Number);
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return p[0] * 60 + p[1];
  return 0;
}

export function num(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  return parseRu(v);
}

export function normalizeBounce(v) {
  if (v == null) return null;
  return v > 1 ? v / 100 : v;
}

export function timeValueToSeconds(v) {
  if (v == null) return null;
  if (v instanceof Date) {
    return v.getUTCHours() * 3600 + v.getUTCMinutes() * 60 + v.getUTCSeconds() + v.getUTCMilliseconds() / 1000;
  }
  if (typeof v === 'number') {
    if (v > 0 && v < 1) return v * 86400;
    return v;
  }
  if (typeof v === 'string') return timeStringToSeconds(v);
  return null;
}

export function fmt(v, metric) {
  if (v == null) return '—';
  const def = METRICS_DEF[metric];
  if (!def) return String(v);
  if (def.fmt === 'pct') return (v * 100).toFixed(2) + '%';
  if (def.fmt === 'time') {
    const s = Math.round(v);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`;
    return `${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`;
  }
  if (def.fmt === 'num') return v.toFixed(2);
  return String(v);
}

export function fmtSigned(v) {
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

export function formatBench(rule, metric) {
  if (!rule) return '—';
  const def = METRICS_DEF[metric];
  const op = rule.op || (def?.direction === 'less' ? '<' : '>');
  return `${op}${fmt(rule.value, metric)}`;
}
