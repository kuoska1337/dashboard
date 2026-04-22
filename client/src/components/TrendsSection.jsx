import { useEffect, useRef, useState } from 'react';
import { Chart, registerables } from 'chart.js';
import { METRIC_KEYS, fmt, formatDateRu } from '../lib/formatters';

Chart.register(...registerables);

const PALETTE = ['#c8441f', '#2d6a4f', '#1d3557', '#b8860b', '#6a4c93', '#e07a5f', '#3d5a80', '#81b29a'];

export default function TrendsSection({ productData, benchmarks }) {
  const { aggregated, dates } = productData;
  const platforms = Object.keys(aggregated);

  const [selectedMetric, setSelectedMetric] = useState('Fraud');
  const [enabledPlatforms, setEnabledPlatforms] = useState(() => new Set(platforms));

  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  const enabledKey = [...enabledPlatforms].sort().join(',');

  useEffect(() => {
    return () => { if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; } };
  }, []);

  useEffect(() => {
    if (!canvasRef.current || !dates.length) return;
    if (chartRef.current) chartRef.current.destroy();

    const visiblePlatforms = platforms.filter(p => enabledPlatforms.has(p));

    const datasets = visiblePlatforms.map((p, i) => ({
      label: p,
      data: dates.map(dt => aggregated[p].daily[dt]?.[selectedMetric] ?? null),
      borderColor: PALETTE[i % PALETTE.length],
      backgroundColor: PALETTE[i % PALETTE.length] + '20',
      tension: 0.25,
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 6,
      spanGaps: true
    }));

    const types = new Set(visiblePlatforms.map(p => aggregated[p].type));
    types.forEach(t => {
      const bench = benchmarks[t];
      if (!bench || !bench[selectedMetric] || bench[selectedMetric].value == null) return;
      datasets.push({
        label: `Бенчмарк ${t}`,
        data: dates.map(() => bench[selectedMetric].value),
        borderColor: '#9a9a9a',
        borderDash: [5, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
        tension: 0
      });
    });

    chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: { labels: dates.map(formatDateRu), datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { font: { family: 'JetBrains Mono, monospace', size: 11 }, padding: 14, boxWidth: 12, usePointStyle: true }
          },
          tooltip: {
            backgroundColor: '#1a1a1a',
            titleFont: { family: 'JetBrains Mono, monospace', size: 11 },
            bodyFont: { family: 'JetBrains Mono, monospace', size: 11 },
            padding: 10,
            callbacks: { label: c => `${c.dataset.label}: ${fmt(c.parsed.y, selectedMetric)}` }
          }
        },
        scales: {
          x: { grid: { color: '#efece5' }, ticks: { font: { family: 'JetBrains Mono, monospace', size: 10 } } },
          y: {
            grid: { color: '#efece5' },
            ticks: { font: { family: 'JetBrains Mono, monospace', size: 10 }, callback: v => fmt(v, selectedMetric) }
          }
        }
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMetric, enabledKey, dates.join(',')]);

  function togglePlatform(p) {
    setEnabledPlatforms(prev => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p); else next.add(p);
      return next;
    });
  }

  return (
    <section className="section">
      <div className="section-head">
        <span className="section-num">02 / TRENDS</span>
        <h2>Динамика по дням</h2>
        <span className="section-desc">
          Выберите метрику и площадки для сравнения. Пунктирная линия — бенчмарк для выбранных типов.
        </span>
      </div>

      <div className="chart-controls">
        <span className="group-label">Метрика:</span>
        {METRIC_KEYS.map(m => (
          <button
            key={m}
            className={`pill${selectedMetric === m ? ' active' : ''}`}
            onClick={() => setSelectedMetric(m)}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="chart-controls">
        <span className="group-label">Площадки:</span>
        {platforms.map(p => (
          <button
            key={p}
            className={`pill${enabledPlatforms.has(p) ? ' active' : ''}`}
            onClick={() => togglePlatform(p)}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="chart-card">
        <canvas ref={canvasRef} />
      </div>
    </section>
  );
}
