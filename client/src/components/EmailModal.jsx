import { useState } from 'react';
import * as XLSX from 'xlsx';
import { fmt, formatDateRu } from '../lib/formatters';

function buildEmail(s) {
  const dateLabel = s.date ? formatDateRu(s.date) : 'за рассматриваемый период';
  const val = fmt(s.value, s.metric);
  if (s.reason === 'bench') {
    return `Показатель «${s.metric}» ${dateLabel} составил ${val}, что выходит за рамки нормы. Пожалуйста, обратите внимание на данный параметр и дайте комментарии относительно причин такой динамики.\nНаправляю детальную выгрузку данных по площадке во вложении.`;
  }
  if (s.reason === 'spike') {
    const base = fmt(s.baseline, s.metric);
    return `Показатель «${s.metric}» ${dateLabel} составил ${val}, что резко отличается от среднего уровня ${base} за предыдущие дни периода. Пожалуйста, обратите внимание на данный параметр и дайте комментарии относительно причин такой динамики.\nНаправляю детальную выгрузку данных по площадке во вложении.`;
  }
  return `Показатель «${s.metric}» в среднем за рассматриваемый период составил ${val}, что значительно отклоняется от среднегодового уровня 2025 года. Пожалуйста, обратите внимание на данный параметр и дайте комментарии относительно причин такой динамики.\nНаправляю детальную выгрузку данных по площадке во вложении.`;
}

function formatExport(metric, value) {
  if (value == null) return null;
  if (metric === 'Average time') return { v: value / 86400, z: '[h]:mm:ss', t: 'n' };
  const pctMetrics = ['Роботность', 'Bounce rate', 'Fraud', 'Visibility', 'Brand Safety'];
  if (pctMetrics.includes(metric)) return { v: value, z: '0.00%', t: 'n' };
  if (metric === 'Pages') return { v: +value.toFixed(4), z: '0.00', t: 'n' };
  return { v: value, z: null, t: 'n' };
}

function aoaWithFormats(aoa, colTypes) {
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const range = XLSX.utils.decode_range(ws['!ref']);
  for (let R = 1; R <= range.e.r; ++R) {
    for (let C = 0; C <= range.e.c; ++C) {
      const metric = colTypes[C];
      if (!metric) continue;
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (!cell || cell.v == null || cell.v === '') continue;
      const f = formatExport(metric, cell.v);
      if (f) { cell.v = f.v; if (f.z) cell.z = f.z; if (f.t) cell.t = f.t; }
    }
  }
  return ws;
}

export default function EmailModal({ signal, productName, productData, onClose }) {
  const [subject, setSubject] = useState(`Качество трафика: ${signal.platform} — ${signal.metric}`);
  const [body, setBody] = useState(buildEmail(signal));
  const [copied, setCopied] = useState(false);

  const agg = productData.aggregated[signal.platform];
  const dates = productData.dates;

  function handleCopy() {
    navigator.clipboard.writeText(`Тема: ${subject}\n\n${body}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  function handleDownload() {
    const wb = XLSX.utils.book_new();

    const dailyHeader = ['Дата', 'Роботность', 'Bounce rate', 'Average time', 'Pages', 'Fraud', 'Visibility', 'Brand Safety'];
    const dailyColTypes = [null, 'Роботность', 'Bounce rate', 'Average time', 'Pages', 'Fraud', 'Visibility', 'Brand Safety'];
    const dailyAoa = [dailyHeader];
    for (const dt of dates) {
      const r = agg.daily[dt] || {};
      dailyAoa.push([formatDateRu(dt), r['Роботность'], r['Bounce rate'], r['Average time'], r['Pages'], r['Fraud'], r['Visibility'], r['Brand Safety']]);
    }
    const ws1 = aoaWithFormats(dailyAoa, dailyColTypes);
    ws1['!cols'] = [{wch:12},{wch:12},{wch:12},{wch:12},{wch:10},{wch:12},{wch:12},{wch:12}];
    XLSX.utils.book_append_sheet(wb, ws1, 'Динамика по дням');

    const mRows = agg.rawRows.filter(r => r.source !== 'Адривер');
    if (mRows.length) {
      const h = ['Дата', 'Источник', 'Ключ', 'Роботность', 'Bounce rate', 'Average time', 'Pages'];
      const ct = [null, null, null, 'Роботность', 'Bounce rate', 'Average time', 'Pages'];
      const aoa = [h];
      mRows.forEach(r => aoa.push([formatDateRu(r.dateStr), r.source, r.key, r['Роботность'], r['Bounce rate'], r['Average time'], r['Pages']]));
      const ws = aoaWithFormats(aoa, ct);
      ws['!cols'] = [{wch:12},{wch:10},{wch:48},{wch:12},{wch:12},{wch:12},{wch:10}];
      XLSX.utils.book_append_sheet(wb, ws, 'Яндекс Метрика');
    }

    const aRows = agg.rawRows.filter(r => r.source === 'Адривер');
    if (aRows.length) {
      const h = ['Дата', 'Счётчик', 'Fraud', 'Visibility', 'Brand Safety'];
      const ct = [null, null, 'Fraud', 'Visibility', 'Brand Safety'];
      const aoa = [h];
      aRows.forEach(r => aoa.push([formatDateRu(r.dateStr), r.key, r.Fraud, r.Visibility, r['Brand Safety']]));
      const ws = aoaWithFormats(aoa, ct);
      ws['!cols'] = [{wch:12},{wch:48},{wch:12},{wch:12},{wch:12}];
      XLSX.utils.book_append_sheet(wb, ws, 'Адривер');
    }

    const sigAoa = [
      ['Продукт', productName],
      ['Площадка', signal.platform],
      ['Тип размещения', signal.type],
      ['Метрика', signal.metric],
      ['Дата сигнала', signal.date ? formatDateRu(signal.date) : 'весь период'],
      ['Значение', fmt(signal.value, signal.metric)],
      ['Тип сигнала', signal.reason === 'bench' ? 'Нарушение бенчмарка' : signal.reason === 'spike' ? 'Резкое изменение' : 'Отклонение от 2025'],
      [],
      ['Тема письма:', subject],
      [],
      ['Текст письма:'],
      ...body.split('\n').map(line => [line])
    ];
    const ws4 = XLSX.utils.aoa_to_sheet(sigAoa);
    ws4['!cols'] = [{wch: 22}, {wch: 80}];
    XLSX.utils.book_append_sheet(wb, ws4, 'Сигнал и письмо');

    const fn = `Запрос_${signal.platform.replace(/[^\wа-яА-Я]/gi, '_')}_${signal.metric.replace(/[^\wа-яА-Я]/gi, '_')}_${(signal.date || 'период').replace(/-/g, '')}.xlsx`;
    XLSX.writeFile(wb, fn);
  }

  return (
    <div className="modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box">
        <h3>Запрос на площадку</h3>
        <div className="sub">
          {productName} · {signal.platform} · {signal.metric} · {signal.date ? formatDateRu(signal.date) : 'период целиком'}
        </div>

        <label>Тема письма</label>
        <input type="text" value={subject} onChange={e => setSubject(e.target.value)} />

        <label>Текст письма</label>
        <textarea value={body} onChange={e => setBody(e.target.value)} />

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>Закрыть</button>
          <button className="btn" onClick={handleCopy}>
            {copied ? '✓ Скопировано' : 'Скопировать текст'}
          </button>
          <button className="btn btn-primary" onClick={handleDownload}>
            Скачать выгрузку + письмо
          </button>
        </div>
      </div>
    </div>
  );
}
