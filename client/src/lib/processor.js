import { METRIC_KEYS, METRICS_DEF, fmt, fmtSigned, formatDateRu, formatBench } from './formatters';

function matchRule(value, rule) {
  if (!rule || !value) return false;
  const v = String(value).toLowerCase();
  const r = rule.value.toLowerCase();
  if (rule.type === 'equals') return v === r;
  return v.includes(r);
}

function isYandexType(p) {
  return p.metricRule && !p.metricRule.value.toLowerCase().startsWith('product');
}

function initBucket() {
  const b = {};
  METRIC_KEYS.forEach(k => b[k] = []);
  return b;
}

export function checkBench(metric, value, type, benchmarks, cfg) {
  if (value == null) return { status: 'na' };
  const bench = benchmarks[type];
  if (!bench) return { status: 'na' };
  const rule = bench[metric];
  if (!rule || rule.value == null) return { status: 'na' };
  const target = rule.value;
  const def = METRICS_DEF[metric];
  const dir = def?.direction;
  let ok = true;
  if (rule.op === '<' || rule.op === '≤') ok = value < target;
  else if (rule.op === '>' || rule.op === '≥') ok = value > target;
  else if (dir === 'less') ok = value < target;
  else if (dir === 'greater') ok = value > target;
  const margin = cfg.nearMissMargin / 100;
  const nearMiss = Math.abs(value - target) / (target || 1) < margin;
  return { status: ok ? 'ok' : (nearMiss ? 'warn' : 'bad'), rule };
}

export function buildSignals(aggregated, dates, benchmarks, yearly, cfg) {
  const signals = [];
  if (!dates.length) return signals;
  const lastDay = dates[dates.length - 1];
  const baseDays = dates.slice(0, -1);
  const spikeThresh = cfg.spikeThreshold / 100;
  const yearlyThresh = cfg.yearlyThreshold / 100;

  for (const platform in aggregated) {
    const agg = aggregated[platform];
    const type = agg.type;
    const row = agg.daily[lastDay];

    if (row) {
      for (const metric of METRIC_KEYS) {
        const v = row[metric];
        if (v == null) continue;
        const check = checkBench(metric, v, type, benchmarks, cfg);
        if (check.status === 'bad') {
          const benchStr = formatBench(check.rule, metric);
          signals.push({
            platform, type, metric, date: lastDay,
            value: v, severity: 'bad',
            title: `${platform} — ${metric} нарушает бенчмарк`,
            desc: `${formatDateRu(lastDay)}: <span class="mono-val">${fmt(v, metric)}</span> при бенчмарке ${benchStr}`,
            reason: 'bench'
          });
        }

        const baseVals = baseDays.map(d => agg.daily[d]?.[metric]).filter(x => x != null);
        if (baseVals.length >= 1) {
          const baseMean = baseVals.reduce((a, b) => a + b, 0) / baseVals.length;
          if (baseMean > 0) {
            const ratio = Math.abs(v - baseMean) / Math.abs(baseMean);
            if (ratio >= spikeThresh) {
              signals.push({
                platform, type, metric, date: lastDay,
                value: v, baseline: baseMean, severity: 'warn',
                title: `${platform} — резкое изменение ${metric}`,
                desc: `${formatDateRu(lastDay)}: <span class="mono-val">${fmt(v, metric)}</span> vs среднее ранее <span class="mono-val">${fmt(baseMean, metric)}</span> (изменение ${fmtSigned(ratio * 100)}%)`,
                reason: 'spike'
              });
            }
          }
        }
      }
    }

    for (const metric of METRIC_KEYS) {
      const v = agg.overall[metric];
      const y = yearly[platform];
      if (!y || y[metric] == null || v == null) continue;
      const ref = y[metric];
      if (!ref) continue;
      const delta = (v - ref) / ref;
      if (Math.abs(delta) >= yearlyThresh) {
        signals.push({
          platform, type, metric, date: null,
          value: v, severity: 'warn',
          title: `${platform} — ${metric} отклонение от 2025`,
          desc: `Средняя за период <span class="mono-val">${fmt(v, metric)}</span> vs 2025 <span class="mono-val">${fmt(ref, metric)}</span> (${fmtSigned(delta * 100)}%)`,
          reason: 'yearly'
        });
      }
    }
  }

  const seen = new Set();
  const dedup = signals.filter(s => {
    const k = `${s.platform}|${s.metric}|${s.date}|${s.reason}`;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
  dedup.sort((a, b) => a.severity === 'bad' && b.severity !== 'bad' ? -1 : a.severity !== 'bad' && b.severity === 'bad' ? 1 : 0);
  return dedup;
}

export function processData(rawData, cfg) {
  const { dict, benchmarks, yearly, adriver, metricsUtm, metricsDirect } = rawData;

  const byProduct = {};
  for (const p of dict) {
    if (!byProduct[p.product]) byProduct[p.product] = [];
    byProduct[p.product].push(p);
  }
  const products = Object.keys(byProduct).map(name => ({ name, platforms: byProduct[name] }));

  const allDatesGlobal = new Set();
  adriver.forEach(r => r.dateStr && allDatesGlobal.add(r.dateStr));
  metricsUtm.forEach(r => r.dateStr && allDatesGlobal.add(r.dateStr));
  metricsDirect.forEach(r => r.dateStr && allDatesGlobal.add(r.dateStr));
  const allDates = [...allDatesGlobal].sort();

  const productData = {};
  const matchedMetricKeys = new Set();
  const matchedAdriverKeys = new Set();

  for (const prod of products) {
    const aggregated = {};
    const dates = new Set();

    for (const p of prod.platforms) {
      const useDirect = isYandexType(p);
      const metricRows = useDirect ? metricsDirect : metricsUtm;
      const mRows = metricRows.filter(r => matchRule(r.key, p.metricRule));
      const aRows = adriver.filter(r => matchRule(r.counter, p.adriverRule));

      mRows.forEach(r => { matchedMetricKeys.add((useDirect ? 'D|' : 'U|') + r.key); dates.add(r.dateStr); });
      aRows.forEach(r => { matchedAdriverKeys.add(r.counter); dates.add(r.dateStr); });

      const perDay = {};
      for (const r of mRows) {
        if (!perDay[r.dateStr]) perDay[r.dateStr] = initBucket();
        ['Роботность', 'Bounce rate', 'Average time', 'Pages'].forEach(k => {
          if (r[k] != null) perDay[r.dateStr][k].push(r[k]);
        });
      }
      for (const r of aRows) {
        if (!perDay[r.dateStr]) perDay[r.dateStr] = initBucket();
        ['Fraud', 'Visibility', 'Brand Safety'].forEach(k => {
          if (r[k] != null) perDay[r.dateStr][k].push(r[k]);
        });
      }

      const daily = {};
      Object.keys(perDay).forEach(d => {
        daily[d] = {};
        METRIC_KEYS.forEach(k => {
          const arr = perDay[d][k];
          daily[d][k] = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
        });
      });

      const overall = {};
      METRIC_KEYS.forEach(k => {
        const vals = Object.values(daily).map(d => d[k]).filter(v => v != null);
        overall[k] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      });

      const rawRows = [];
      for (const r of mRows) rawRows.push({
        dateStr: r.dateStr, source: useDirect ? 'Директ' : 'UTM', key: r.key,
        'Роботность': r['Роботность'], 'Bounce rate': r['Bounce rate'],
        'Average time': r['Average time'], 'Pages': r['Pages']
      });
      for (const r of aRows) rawRows.push({
        dateStr: r.dateStr, source: 'Адривер', key: r.counter,
        Fraud: r.Fraud, Visibility: r.Visibility, 'Brand Safety': r['Brand Safety']
      });

      aggregated[p.platform] = { ...p, daily, overall, rawRows };
    }

    const productDates = [...dates].sort();
    const signals = buildSignals(aggregated, productDates, benchmarks, yearly, cfg);
    productData[prod.name] = { aggregated, dates: productDates, signals };
  }

  const newPlatforms = [];
  const seenUnmatched = new Set();
  adriver.forEach(r => {
    const k = 'adriver|' + r.counter;
    if (!matchedAdriverKeys.has(r.counter) && !seenUnmatched.has(k)) {
      seenUnmatched.add(k);
      newPlatforms.push({ source: 'Адривер', key: r.counter });
    }
  });
  metricsUtm.forEach(r => {
    const k = 'U|' + r.key;
    if (!matchedMetricKeys.has(k) && !seenUnmatched.has(k)) {
      seenUnmatched.add(k);
      newPlatforms.push({ source: 'Метрика (UTM)', key: r.key });
    }
  });
  metricsDirect.forEach(r => {
    const k = 'D|' + r.key;
    if (!matchedMetricKeys.has(k) && !seenUnmatched.has(k)) {
      seenUnmatched.add(k);
      newPlatforms.push({ source: 'Метрика (Директ)', key: r.key });
    }
  });

  return { products, productData, allDates, newPlatforms, benchmarks, yearly };
}
