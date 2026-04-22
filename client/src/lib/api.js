export async function loadLatestUpload() {
  const res = await fetch('/api/uploads/latest');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function saveUpload(filename, rawData) {
  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, rawData })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function listUploads() {
  const res = await fetch('/api/uploads');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
