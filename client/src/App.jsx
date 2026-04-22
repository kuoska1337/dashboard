import { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { parseWorkbook } from './lib/parser';
import { processData } from './lib/processor';
import { loadLatestUpload, saveUpload } from './lib/api';
import { formatDateRu, formatUploadTime } from './lib/formatters';
import UploadZone from './components/UploadZone';
import ProductTabs from './components/ProductTabs';
import NewPlatformsWarn from './components/NewPlatformsWarn';
import SummarySection from './components/SummarySection';
import TrendsSection from './components/TrendsSection';
import SignalsSection from './components/SignalsSection';
import EmailModal from './components/EmailModal';
import SettingsModal from './components/SettingsModal';

const DEFAULT_CFG = { spikeThreshold: 50, yearlyThreshold: 30, nearMissMargin: 10 };

function loadCfg() {
  try {
    const s = localStorage.getItem('tqd_cfg');
    if (s) return { ...DEFAULT_CFG, ...JSON.parse(s) };
  } catch (_) {}
  return { ...DEFAULT_CFG };
}

export default function App() {
  const [cfg, setCfg] = useState(loadCfg);
  const [rawData, setRawData] = useState(null);
  const [processedData, setProcessedData] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [uploadInfo, setUploadInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [signalModal, setSignalModal] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    loadLatestUpload()
      .then(data => {
        if (data) {
          setRawData(data.raw_data);
          setUploadInfo({ filename: data.filename, uploadedAt: data.uploaded_at });
        }
      })
      .catch(err => console.warn('Could not load from server:', err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!rawData) { setProcessedData(null); return; }
    const result = processData(rawData, cfg);
    setProcessedData(result);
    setSelectedProduct(prev =>
      prev && result.products.find(p => p.name === prev) ? prev : result.products[0]?.name || null
    );
  }, [rawData, cfg]);

  async function handleFile(file) {
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: false });
      const parsed = parseWorkbook(wb);
      setRawData(parsed);
      setSelectedProduct(null);
      const result = await saveUpload(file.name, parsed);
      setUploadInfo({ filename: file.name, uploadedAt: result.uploaded_at });
    } catch (err) {
      console.error(err);
      setError('Не удалось обработать файл: ' + err.message);
    }
  }

  function handleSaveSettings(newCfg) {
    setCfg(newCfg);
    localStorage.setItem('tqd_cfg', JSON.stringify(newCfg));
    setSettingsOpen(false);
  }

  const hasData = !!processedData && processedData.products.length > 0;

  const dateRange = processedData?.allDates.length
    ? `${formatDateRu(processedData.allDates[0])}  →  ${formatDateRu(processedData.allDates[processedData.allDates.length - 1])}`
    : '—';

  if (loading) {
    return (
      <div style={{ padding: 40, color: 'var(--ink-soft)', fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>
        Загрузка…
      </div>
    );
  }

  return (
    <>
      <header>
        <div>
          <h1>Traffic Quality <em>Dashboard</em></h1>
          <div className="subtitle">Ежедневный мониторинг качества трафика · Яндекс Метрика × Адривер</div>
        </div>
        <div className="meta">
          <div>Период данных</div>
          <div className="date-range">{dateRange}</div>
          <div className="header-actions">
            <button onClick={() => setSettingsOpen(true)}>⚙ Настройки сигналов</button>
          </div>
          {uploadInfo && (
            <div className="persistence-indicator">
              <span>Загружено: {uploadInfo.filename} · {formatUploadTime(uploadInfo.uploadedAt)}</span>
            </div>
          )}
        </div>
      </header>

      {error && <div className="error-msg">{error}</div>}

      <UploadZone onFile={handleFile} compact={hasData} uploadInfo={uploadInfo} />

      {hasData && (
        <>
          <ProductTabs
            products={processedData.products}
            selectedProduct={selectedProduct}
            productData={processedData.productData}
            onSelect={setSelectedProduct}
          />

          <NewPlatformsWarn platforms={processedData.newPlatforms} />

          {processedData.products.map(prod =>
            prod.name === selectedProduct ? (
              <div key={prod.name}>
                <SummarySection
                  productData={processedData.productData[prod.name]}
                  benchmarks={processedData.benchmarks}
                  cfg={cfg}
                />
                <TrendsSection
                  productData={processedData.productData[prod.name]}
                  benchmarks={processedData.benchmarks}
                />
                <SignalsSection
                  productData={processedData.productData[prod.name]}
                  onOpenSignalModal={s => setSignalModal({ signal: s, productName: prod.name })}
                />
              </div>
            ) : null
          )}
        </>
      )}

      {signalModal && (
        <EmailModal
          signal={signalModal.signal}
          productName={signalModal.productName}
          productData={processedData.productData[signalModal.productName]}
          onClose={() => setSignalModal(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          cfg={cfg}
          onSave={handleSaveSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </>
  );
}
