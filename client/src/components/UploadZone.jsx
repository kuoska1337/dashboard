import { useRef, useState } from 'react';
import { formatUploadTime } from '../lib/formatters';

export default function UploadZone({ onFile, compact, uploadInfo }) {
  const inputRef = useRef(null);
  const [dragover, setDragover] = useState(false);
  const [currentFile, setCurrentFile] = useState(null);

  function handleDrop(e) {
    e.preventDefault();
    setDragover(false);
    const file = e.dataTransfer.files[0];
    if (file) { setCurrentFile(file.name); onFile(file); }
  }

  function handleChange(e) {
    const file = e.target.files[0];
    if (file) { setCurrentFile(file.name); onFile(file); }
  }

  const fileName = currentFile || uploadInfo?.filename;

  return (
    <div
      className={`upload-zone${compact ? ' compact' : ''}${dragover ? ' dragover' : ''}`}
      onClick={() => inputRef.current?.click()}
      onDragOver={e => { e.preventDefault(); setDragover(true); }}
      onDragLeave={() => setDragover(false)}
      onDrop={handleDrop}
      style={{ cursor: 'pointer' }}
    >
      <div className="upload-main">
        <h2>Загрузите выгрузку</h2>
        <p className="upload-hint">Перетащите файл сюда или кликните для выбора</p>
        {fileName && (
          <div className="file-name">→ {fileName}</div>
        )}
      </div>
      {compact && uploadInfo && (
        <div className="persistence-indicator" onClick={e => e.stopPropagation()}>
          <span>Общая загрузка: {uploadInfo.filename} · {formatUploadTime(uploadInfo.uploadedAt)}</span>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        style={{ display: 'none' }}
        onChange={handleChange}
      />
    </div>
  );
}
