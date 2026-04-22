import { checkBench } from '../lib/processor';
import { fmt, formatDateRu } from '../lib/formatters';

const METRIC_COLS = ['Роботность', 'Bounce rate', 'Average time', 'Pages', 'Fraud', 'Visibility', 'Brand Safety'];

export default function SummarySection({ productData, benchmarks, cfg }) {
  const { aggregated, dates, signals } = productData;
  const platforms = Object.keys(aggregated);
  const totalSignals = signals.length;
  const badSignals = signals.filter(s => s.severity === 'bad').length;
  const platformsWithIssues = new Set(signals.map(s => s.platform)).size;

  const robVals = platforms.map(p => aggregated[p].overall['Роботность']).filter(v => v != null);
  const avgRobot = robVals.length ? robVals.reduce((a, b) => a + b, 0) / robVals.length : null;

  const startD = dates[0] || null;
  const endD = dates[dates.length - 1] || null;

  return (
    <section className="section">
      <div className="section-head">
        <span className="section-num">01 / SUMMARY</span>
        <h2>Сводка по площадкам</h2>
        <span className="section-desc">
          Агрегированные метрики за весь период. Цвет показывает соответствие бенчмарку по типу площадки.
        </span>
      </div>

      <div className="legend-scale">
        <span className="ok">В норме</span>
        <span className="warn">На границе (±{cfg.nearMissMargin}%)</span>
        <span className="bad">Нарушение бенчмарка</span>
      </div>

      <div className="summary-grid">
        <div className="stat-card">
          <div className="label">Площадок</div>
          <div className="value">{platforms.length}</div>
          <div className="sub">в продукте</div>
        </div>
        <div className="stat-card">
          <div className="label">Дней данных</div>
          <div className="value">{dates.length}</div>
          <div className="sub">{formatDateRu(startD)} – {formatDateRu(endD)}</div>
        </div>
        <div className="stat-card">
          <div className="label">Сигналов</div>
          <div className="value" style={{ color: totalSignals ? 'var(--accent)' : 'var(--ok)' }}>
            {totalSignals}
          </div>
          <div className="sub">{badSignals} критичных · {platformsWithIssues} площадок</div>
        </div>
        <div className="stat-card">
          <div className="label">Средняя роботность</div>
          <div className="value">{avgRobot == null ? '—' : (avgRobot * 100).toFixed(2) + '%'}</div>
          <div className="sub">среднее по всем площадкам продукта</div>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Площадка</th>
              <th>Тип</th>
              <th className="num">Роботность</th>
              <th className="num">Bounce rate</th>
              <th className="num">Avg time</th>
              <th className="num">Pages</th>
              <th className="num">Fraud</th>
              <th className="num">Visibility</th>
              <th className="num">Brand Safety</th>
              <th className="num">Дней</th>
            </tr>
          </thead>
          <tbody>
            {platforms.map(p => {
              const a = aggregated[p];
              const daysCount = Object.values(a.daily).filter(
                row => Object.values(row).some(v => v != null)
              ).length;
              return (
                <tr key={p}>
                  <td className="text"><strong>{p}</strong></td>
                  <td className="text"><span className="type-tag">{a.type}</span></td>
                  {METRIC_COLS.map(metric => {
                    const v = a.overall[metric];
                    const check = checkBench(metric, v, a.type, benchmarks, cfg);
                    const cls = v == null ? 'cell-na' : check.status === 'bad' ? 'cell-bad' : check.status === 'warn' ? 'cell-warn' : 'cell-ok';
                    return <td key={metric} className={`num ${cls}`}>{fmt(v, metric)}</td>;
                  })}
                  <td className="num">{daysCount}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
