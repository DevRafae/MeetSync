import express from 'express';
import cors from 'cors';
import { pool } from './db';

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, banco: 'conectado' });
  } catch (error) {
    res.status(500).json({ ok: false, erro: 'Falha ao conectar no banco de dados.' });
  }
});

app.get('/api/salas', async (_req, res) => {
  try {
    const resultado = await pool.query(
      'SELECT id, nome, capacidade, ativa FROM salas ORDER BY id ASC'
    );
    res.json(resultado.rows);
  } catch (error) {
    res.status(500).json({ erro: 'Erro ao buscar salas no banco.' });
  }
});

app.listen(port, () => {
  console.log(`Servidor MeetSync rodando na porta ${port}`);
});
