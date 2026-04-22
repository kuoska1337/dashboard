import { useState } from 'react';

const REASON_LABELS = {
  all: 'Все',
  bench: 'Нарушение бенчмарка',
  spike: 'Резкое изменение',
  yearly: 'Отклонение от 2025'
};

export default function SignalsSection({ productData, onOpenSignalModal }) {
  const { signals } = productData;
  const [reasonFilter, setReasonFilter] = useState('all');
  const [platformFilter, setPlatformFilter] = useState('all');

  const allPlatforms = [...new Set(signals.map(s => s.platform))];

  const filtered = signals.filter(s =>
    (reasonFilter === 'all' || s.reason === reasonFilter) &&
    (platformFilter === 'all' || s.platform === platformFilter)
  );

  const byPlatform = {};
  filtered.forEach(s => {
    if (!byPlatform[s.platform]) byPlatform[s.platform] = [];
    byPlatform[s.platform].push(s);
  });

  return (
    <section className="section">
      <div className="section-head">
        <span className="section-num">03 / SIGNALS</span>
        <h2>Сигналы за последний день</h2>
        <span className="section-desc">
          Нарушения бенчмарков и резкие изменения за последний день выгрузки + отклонения средней за период от 2025.
        </span>
      </div>

      <div className="chart-controls">
        <span className="group-label">Тип сигнала:</span>
        {Object.entries(REASON_LABELS).map(([r, label]) => {
          const count = r === 'all' ? signals.length : signals.filter(s => s.reason === r).length;
          return (
            <button
              key={r}
              className={`pill${reasonFilter === r ? ' active' : ''}`}
              onClick={() => setReasonFilter(r)}
            >
              {label} · {count}
            </button>
          );
        })}
      </div>

      <div className="chart-controls">
        <span className="group-label">Площадка:</span>
        {['all', ...allPlatforms].map(p => {
          const count = p === 'all' ? signals.length : signals.filter(s => s.platform === p).length;
          return (
            <button
              key={p}
              className={`pill${platformFilter === p ? ' active' : ''}`}
              onClick={() => setPlatformFilter(p)}
            >
              {p === 'all' ? 'Все' : p} · {count}
            </button>
          );
        })}
      </div>

      {!signals.length ? (
        <div className="no-signals">Сигналов нет — все метрики за последний день в пределах нормы.</div>
      ) : !filtered.length ? (
        <div className="no-signals" style={{ color: 'var(--ink-soft)', background: 'var(--panel)', fontStyle: 'normal' }}>
          Под выбранные фильтры ничего не попало.
        </div>
      ) : (
        Object.keys(byPlatform).map(platform => {
          const arr = byPlatform[platform];
          const typeTag = arr[0].type;
          const badCount = arr.filter(s => s.severity === 'bad').length;
          return (
            <div key={platform} className="platform-group">
              <div className="platform-group-head">
                <div>
                  <strong>{platform}</strong>
                  <span className="type-tag" style={{ marginLeft: 8 }}>{typeTag}</span>
                </div>
                <div className="platform-group-count">
                  {arr.length} сигнал(ов){badCount ? ` · ${badCount} критичн.` : ''}
                </div>
              </div>
              <div className="signals-list">
                {arr.map((s, i) => (
                  <div key={i} className={`signal-item ${s.severity}`}>
                    <div className="badge" />
                    <div className="body">
                      <div className="title">{s.title}</div>
                      <div className="desc" dangerouslySetInnerHTML={{ __html: s.desc }} />
                    </div>
                    <div className="action">
                      <button onClick={() => onOpenSignalModal(s)}>Запрос →</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
