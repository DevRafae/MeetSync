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
  } catch {
    res.status(500).json({ ok: false, erro: 'Falha ao conectar no banco de dados.' });
  }
});

app.get('/api/recursos', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, descricao FROM recursos ORDER BY id ASC'
    );
    res.json(result.rows);
  } catch {
    res.status(500).json({ erro: 'Erro ao buscar recursos.' });
  }
});

app.get('/api/salas', async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        s.id,
        s.nome,
        s.capacidade,
        s.ativa,
        COALESCE(
          ARRAY_AGG(r.descricao ORDER BY r.id) FILTER (WHERE r.descricao IS NOT NULL),
          '{}'
        ) AS recursos
      FROM salas s
      LEFT JOIN sala_recursos sr ON sr.sala_id = s.id
      LEFT JOIN recursos r ON r.id = sr.recurso_id
      GROUP BY s.id
      ORDER BY s.id ASC
    `);
    res.json(result.rows);
  } catch {
    res.status(500).json({ erro: 'Erro ao buscar salas.' });
  }
});

async function salvarRecursosDaSala(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<{ id: number }> }> },
  salaId: number,
  recursos: string[]
): Promise<void> {
  await client.query('DELETE FROM sala_recursos WHERE sala_id = $1', [salaId]);

  const unicos = Array.from(
    new Set(recursos.map((item) => item.trim()).filter(Boolean))
  );

  for (const descricao of unicos) {
    let recursoId: number;
    const existente = await client.query(
      'SELECT id FROM recursos WHERE LOWER(descricao) = LOWER($1)',
      [descricao]
    );

    if (existente.rows.length > 0) {
      recursoId = existente.rows[0].id;
    } else {
      const inserido = await client.query(
        'INSERT INTO recursos (descricao) VALUES ($1) RETURNING id',
        [descricao]
      );
      recursoId = inserido.rows[0].id;
    }

    await client.query(
      'INSERT INTO sala_recursos (sala_id, recurso_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [salaId, recursoId]
    );
  }
}

app.post('/api/salas', async (req, res) => {
  const nome = String(req.body?.nome ?? '').trim();
  const capacidade = Number(req.body?.capacidade);
  const ativa = req.body?.ativa === undefined ? true : Boolean(req.body?.ativa);
  const recursos = Array.isArray(req.body?.recursos) ? req.body.recursos : [];

  if (!nome || !Number.isInteger(capacidade) || capacidade <= 0) {
    res.status(400).json({ erro: 'Informe um nome válido e capacidade maior que zero.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const salaResult = await client.query(
      `INSERT INTO salas (nome, capacidade, ativa)
       VALUES ($1, $2, $3)
       RETURNING id, nome, capacidade, ativa`,
      [nome, capacidade, ativa]
    );

    const sala = salaResult.rows[0];
    await salvarRecursosDaSala(client, sala.id, recursos);

    await client.query('COMMIT');
    res.status(201).json({ ...sala, recursos });
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({ erro: 'Já existe uma sala cadastrada com esse nome.' });
      return;
    }
    res.status(500).json({ erro: 'Erro ao cadastrar sala.' });
  } finally {
    client.release();
  }
});

app.patch('/api/salas/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const ativa = Boolean(req.body?.ativa);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ erro: 'ID de sala inválido.' });
    return;
  }

  try {
    const result = await pool.query(
      'UPDATE salas SET ativa = $1 WHERE id = $2 RETURNING id, nome, capacidade, ativa',
      [ativa, id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ erro: 'Sala não encontrada.' });
      return;
    }

    res.json(result.rows[0]);
  } catch {
    res.status(500).json({ erro: 'Erro ao atualizar status da sala.' });
  }
});

app.put('/api/salas/:id', async (req, res) => {
  const id = Number(req.params.id);
  const nome = String(req.body?.nome ?? '').trim();
  const capacidade = Number(req.body?.capacidade);
  const ativa = req.body?.ativa === undefined ? true : Boolean(req.body?.ativa);
  const recursos = Array.isArray(req.body?.recursos) ? req.body.recursos : [];

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ erro: 'ID de sala inválido.' });
    return;
  }

  if (!nome || !Number.isInteger(capacidade) || capacidade <= 0) {
    res.status(400).json({ erro: 'Informe um nome válido e capacidade maior que zero.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE salas
       SET nome = $1, capacidade = $2, ativa = $3
       WHERE id = $4
       RETURNING id, nome, capacidade, ativa`,
      [nome, capacidade, ativa, id]
    );

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ erro: 'Sala não encontrada.' });
      return;
    }

    await salvarRecursosDaSala(client, id, recursos);
    await client.query('COMMIT');

    res.json({ ...result.rows[0], recursos });
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({ erro: 'Já existe uma sala com esse nome.' });
      return;
    }
    res.status(500).json({ erro: 'Erro ao editar sala.' });
  } finally {
    client.release();
  }
});

app.listen(port, () => {
  console.log(`Servidor MeetSync rodando na porta ${port}`);
});
