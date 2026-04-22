const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const path = require('path');

const app = express();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

app.use(cors());
app.use(express.json({ limit: '20mb' }));

const clientDist = path.join(__dirname, 'client', 'dist');
app.use(express.static(clientDist));

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS uploads (
      id SERIAL PRIMARY KEY,
      filename TEXT NOT NULL,
      uploaded_at TIMESTAMPTZ DEFAULT NOW(),
      raw_data JSONB NOT NULL
    )
  `);
}

app.get('/api/uploads/latest', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, filename, uploaded_at, raw_data FROM uploads ORDER BY uploaded_at DESC LIMIT 1'
    );
    res.json(result.rows[0] || null);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/uploads', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, filename, uploaded_at FROM uploads ORDER BY uploaded_at DESC LIMIT 20'
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/uploads', async (req, res) => {
  try {
    const { filename, rawData } = req.body;
    if (!filename || !rawData) return res.status(400).json({ error: 'filename and rawData required' });
    const result = await pool.query(
      'INSERT INTO uploads (filename, raw_data) VALUES ($1, $2) RETURNING id, uploaded_at',
      [filename, JSON.stringify(rawData)]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(clientDist, 'index.html'));
});

const PORT = process.env.PORT || 3001;

initDb()
  .then(() => app.listen(PORT, () => console.log(`Server running on :${PORT}`)))
  .catch(err => { console.error('DB init failed:', err); process.exit(1); });
