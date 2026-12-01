import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { pool } from './db';

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

type TipoUsuario = 'Administrador' | 'Usuário Comum';

function gerarHashSenha(senha: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(senha, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verificarSenha(senha: string, hashArmazenado: string): boolean {
  const partes = hashArmazenado.split(':');
  if (partes.length !== 2) return false;
  const [salt, hashOriginal] = partes;
  const hashTentativa = crypto.scryptSync(senha, salt, 64);
  const bufferOriginal = Buffer.from(hashOriginal, 'hex');
  if (hashTentativa.length !== bufferOriginal.length) return false;
  return crypto.timingSafeEqual(hashTentativa, bufferOriginal);
}

function horaParaMinutos(hora: string): number {
  const partes = hora.split(':').map(Number);
  if (partes.length < 2 || partes.some((n) => Number.isNaN(n))) {
    return -1;
  }
  const [h, m] = partes;
  return h * 60 + m;
}

async function garantirUsuariosIniciais(): Promise<void> {
  const padroes: Array<{
    nome: string;
    email: string;
    senha: string;
    tipo: TipoUsuario;
  }> = [
    {
      nome: 'Administrador MeetSync',
      email: 'admin@meetsync.com',
      senha: process.env.ADMIN_DEMO_PASSWORD || 'admin123',
      tipo: 'Administrador',
    },
    {
      nome: 'Usuário Demonstração',
      email: 'usuario@meetsync.com',
      senha: process.env.USER_DEMO_PASSWORD || 'usuario123',
      tipo: 'Usuário Comum',
    },
  ];

  for (const item of padroes) {
    const existente = await pool.query(
      'SELECT id FROM usuarios WHERE LOWER(email) = LOWER($1)',
      [item.email]
    );
    if (existente.rows.length === 0) {
      await pool.query(
        `INSERT INTO usuarios (nome, email, senha_hash, tipo)
         VALUES ($1, $2, $3, $4)`,
        [item.nome, item.email.toLowerCase(), gerarHashSenha(item.senha), item.tipo]
      );
    }
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, banco: 'conectado' });
  } catch {
    res.status(500).json({ ok: false, erro: 'Falha ao conectar no banco de dados.' });
  }
});

app.get('/api/usuarios', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, nome, email, tipo FROM usuarios ORDER BY id ASC'
    );
    res.json(result.rows);
  } catch {
    res.status(500).json({ erro: 'Erro ao buscar usuários.' });
  }
});

app.post('/api/usuarios', async (req, res) => {
  const nome = String(req.body?.nome ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const senha = String(req.body?.senha ?? '');
  const tipo = req.body?.tipo === 'Administrador' ? 'Administrador' : 'Usuário Comum';

  if (!nome || !email || senha.length < 4) {
    res.status(400).json({ erro: 'Informe nome, e-mail e senha (mínimo 4 caracteres).' });
    return;
  }

  try {
    const senhaHash = gerarHashSenha(senha);
    const result = await pool.query(
      `INSERT INTO usuarios (nome, email, senha_hash, tipo)
       VALUES ($1, $2, $3, $4)
       RETURNING id, nome, email, tipo`,
      [nome, email, senhaHash, tipo]
    );
    res.status(201).json(result.rows[0]);
  } catch (error: unknown) {
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({ erro: 'Já existe um usuário cadastrado com esse e-mail.' });
      return;
    }
    res.status(500).json({ erro: 'Erro ao cadastrar usuário.' });
  }
});

app.delete('/api/usuarios/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ erro: 'ID de usuário inválido.' });
    return;
  }

  try {
    const resultado = await pool.query(
      'DELETE FROM usuarios WHERE id = $1 RETURNING id, nome, email, tipo',
      [id]
    );

    if (resultado.rowCount === 0) {
      res.status(404).json({ erro: 'Usuário não encontrado.' });
      return;
    }

    res.json({ ok: true, removido: resultado.rows[0] });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23503') {
      res.status(409).json({
        erro: 'Não é possível excluir um usuário que possui reservas vinculadas.',
      });
      return;
    }

    console.error('Erro ao excluir usuário:', err);
    res.status(500).json({ erro: 'Erro interno ao excluir usuário.' });
  }
});

app.post('/api/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const senha = String(req.body?.senha ?? '');

  if (!email || !senha) {
    res.status(400).json({ erro: 'Informe e-mail e senha.' });
    return;
  }

  try {
    const result = await pool.query(
      'SELECT id, nome, email, senha_hash, tipo FROM usuarios WHERE LOWER(email) = LOWER($1)',
      [email]
    );

    if (result.rows.length === 0) {
      res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
      return;
    }

    const usuario = result.rows[0];
    if (!verificarSenha(senha, usuario.senha_hash)) {
      res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
      return;
    }

    res.json({
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      tipo: usuario.tipo,
    });
  } catch {
    res.status(500).json({ erro: 'Erro ao realizar login.' });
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

app.get('/api/reservas', async (req, res) => {
  const salaId = req.query.salaId ? Number(req.query.salaId) : null;
  const data = req.query.data ? String(req.query.data).trim() : null;

  try {
    const filtros: string[] = [];
    const params: unknown[] = [];

    if (salaId && Number.isInteger(salaId) && salaId > 0) {
      params.push(salaId);
      filtros.push(`r.sala_id = $${params.length}`);
    }

    if (data) {
      params.push(data);
      filtros.push(`r.data_reserva = $${params.length}`);
    }

    const whereClause = filtros.length > 0 ? `WHERE ${filtros.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT
         r.id,
         r.sala_id,
         s.nome AS sala_nome,
         r.usuario_id,
         u.nome AS usuario_nome,
         TO_CHAR(r.data_reserva, 'YYYY-MM-DD') AS data,
         TO_CHAR(r.hora_inicio, 'HH24:MI') AS hora_inicio,
         TO_CHAR(r.hora_fim, 'HH24:MI') AS hora_fim,
         r.status
       FROM reservas r
       JOIN salas s ON s.id = r.sala_id
       JOIN usuarios u ON u.id = r.usuario_id
       ${whereClause}
       ORDER BY r.data_reserva DESC, r.hora_inicio ASC, r.id DESC`,
      params
    );

    res.json(result.rows);
  } catch {
    res.status(500).json({ erro: 'Erro ao buscar reservas.' });
  }
});

app.post('/api/reservas', async (req, res) => {
  const salaId = Number(req.body?.salaId);
  const usuarioId = Number(req.body?.usuarioId);
  const data = String(req.body?.data ?? '').trim();
  const horaInicio = String(req.body?.horaInicio ?? '').trim();
  const horaFim = String(req.body?.horaFim ?? '').trim();

  if (!Number.isInteger(salaId) || salaId <= 0 || !Number.isInteger(usuarioId) || usuarioId <= 0) {
    res.status(400).json({ erro: 'Sala e usuário são obrigatórios.' });
    return;
  }

  const inicioMin = horaParaMinutos(horaInicio);
  const fimMin = horaParaMinutos(horaFim);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || inicioMin < 0 || fimMin < 0 || fimMin <= inicioMin) {
    res.status(400).json({ erro: 'Informe uma data válida e um horário de início menor que o de fim.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const salaRes = await client.query(
      'SELECT id, nome, ativa FROM salas WHERE id = $1',
      [salaId]
    );
    if (salaRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ erro: 'Sala não encontrada.' });
      return;
    }
    if (!salaRes.rows[0].ativa) {
      await client.query('ROLLBACK');
      res.status(400).json({ erro: 'Esta sala está inativa e não pode ser reservada.' });
      return;
    }

    const usuarioRes = await client.query(
      'SELECT id, nome FROM usuarios WHERE id = $1',
      [usuarioId]
    );
    if (usuarioRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ erro: 'Usuário não encontrado.' });
      return;
    }

    const conflitoRes = await client.query(
      `SELECT id, hora_inicio, hora_fim
       FROM reservas
       WHERE sala_id = $1
         AND data_reserva = $2
         AND status = 'Ativa'
         AND hora_inicio < $4::time
         AND hora_fim > $3::time`,
      [salaId, data, horaInicio, horaFim]
    );

    if (conflitoRes.rows.length > 0) {
      await client.query('ROLLBACK');
      res.status(409).json({
        erro: 'Conflito de horário: esta sala já está reservada nesse período.',
      });
      return;
    }

    const inserida = await client.query(
      `INSERT INTO reservas (sala_id, usuario_id, data_reserva, hora_inicio, hora_fim, status)
       VALUES ($1, $2, $3, $4::time, $5::time, 'Ativa')
       RETURNING
         id,
         sala_id,
         usuario_id,
         TO_CHAR(data_reserva, 'YYYY-MM-DD') AS data,
         TO_CHAR(hora_inicio, 'HH24:MI') AS hora_inicio,
         TO_CHAR(hora_fim, 'HH24:MI') AS hora_fim,
         status`,
      [salaId, usuarioId, data, horaInicio, horaFim]
    );

    await client.query('COMMIT');
    res.status(201).json({
      ...inserida.rows[0],
      sala_nome: salaRes.rows[0].nome,
      usuario_nome: usuarioRes.rows[0].nome,
    });
  } catch {
    await client.query('ROLLBACK');
    res.status(500).json({ erro: 'Erro ao criar reserva.' });
  } finally {
    client.release();
  }
});

app.patch('/api/reservas/:id/cancelar', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ erro: 'ID de reserva inválido.' });
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE reservas
       SET status = 'Cancelada'
       WHERE id = $1
       RETURNING
         id,
         sala_id,
         usuario_id,
         TO_CHAR(data_reserva, 'YYYY-MM-DD') AS data,
         TO_CHAR(hora_inicio, 'HH24:MI') AS hora_inicio,
         TO_CHAR(hora_fim, 'HH24:MI') AS hora_fim,
         status`,
      [id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ erro: 'Reserva não encontrada.' });
      return;
    }

    res.json(result.rows[0]);
  } catch {
    res.status(500).json({ erro: 'Erro ao cancelar reserva.' });
  }
});

async function iniciarServidor(): Promise<void> {
  await garantirUsuariosIniciais();
  app.listen(port, () => {
    console.log(`Servidor MeetSync rodando na porta ${port}`);
  });
}

void iniciarServidor();
