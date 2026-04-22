export default function NewPlatformsWarn({ platforms }) {
  if (!platforms.length) return null;
  const shown = platforms.slice(0, 20);
  const more = platforms.length - shown.length;
  return (
    <div className="new-platforms-warn">
      <h3>⚠ Обнаружены площадки, которых нет в словаре ({platforms.length})</h3>
      <p style={{ fontSize: 11, color: 'var(--ink-soft)', marginBottom: 8 }}>
        Их данные не попадут в отчёты по продуктам. Добавьте соответствующие строки в лист «Словарь».
      </p>
      <ul>
        {shown.map((p, i) => (
          <li key={i}><span className="src">{p.source}</span>{p.key}</li>
        ))}
        {more > 0 && <li style={{ marginTop: 4, fontStyle: 'italic' }}>…и ещё {more}</li>}
      </ul>
    </div>
  );
}
