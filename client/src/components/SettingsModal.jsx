import { useState } from 'react';

const DEFAULT_CFG = { spikeThreshold: 50, yearlyThreshold: 30, nearMissMargin: 10 };

export default function SettingsModal({ cfg, onSave, onClose }) {
  const [spike, setSpike] = useState(cfg.spikeThreshold);
  const [yearly, setYearly] = useState(cfg.yearlyThreshold);
  const [nearMiss, setNearMiss] = useState(cfg.nearMissMargin);

  function handleSave() {
    onSave({
      spikeThreshold: parseFloat(spike) || DEFAULT_CFG.spikeThreshold,
      yearlyThreshold: parseFloat(yearly) || DEFAULT_CFG.yearlyThreshold,
      nearMissMargin: parseFloat(nearMiss) || DEFAULT_CFG.nearMissMargin
    });
  }

  function handleReset() {
    setSpike(DEFAULT_CFG.spikeThreshold);
    setYearly(DEFAULT_CFG.yearlyThreshold);
    setNearMiss(DEFAULT_CFG.nearMissMargin);
  }

  return (
    <div className="modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box">
        <h3>Настройки сигналов</h3>
        <div className="sub">
          Пороги применяются к вашему браузеру и пересчитываются немедленно.
        </div>

        <div className="settings-grid">
          <div className="hint">Пороги срабатывания</div>

          <label>Резкое изменение день-к-дню (% от среднего)</label>
          <input
            type="number" min="1" max="500" step="5"
            value={spike} onChange={e => setSpike(e.target.value)}
          />

          <label>Отклонение средней за период от 2025 (%)</label>
          <input
            type="number" min="1" max="500" step="5"
            value={yearly} onChange={e => setYearly(e.target.value)}
          />

          <label>«Жёлтая зона» около бенчмарка (±%)</label>
          <input
            type="number" min="0" max="50" step="1"
            value={nearMiss} onChange={e => setNearMiss(e.target.value)}
          />
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={handleReset}>Сбросить по умолчанию</button>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn btn-primary" onClick={handleSave}>Сохранить и пересчитать</button>
        </div>
      </div>
    </div>
  );
}
