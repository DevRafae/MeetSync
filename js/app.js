const API_URL = 'https://meetsync-rzo7.onrender.com';

class Recurso {
  constructor(id, descricao) {
    this.id = id;
    this.descricao = descricao;
  }
}

class Sala {
  constructor(id, nome, capacidade, ativa, recursos = []) {
    this.id = id;
    this.nome = nome;
    this.capacidade = capacidade;
    this.ativa = ativa;
    this.recursos = recursos;
  }

  consultarRecursos() {
    return this.recursos;
  }

  alterarStatus(ativa) {
    this.ativa = ativa;
  }
}

class Usuario {
  constructor(id, nome, email, senha, tipo) {
    this.id = id;
    this.nome = nome;
    this.email = email;
    this.senha = senha;
    this.tipo = tipo;
  }

  consultarDisponibilidade(data, horario, salasLista, reservasLista) {
    const [horaInicio, horaFim] = horario.split('-');

    return salasLista.filter(
      (sala) =>
        sala.ativa &&
        !reservasLista.some((reserva) => {
          const conflito = new Reserva(
            0,
            data,
            horaInicio,
            horaFim,
            'Ativa',
            this,
            sala
          );
          return conflito.validarConflito([reserva]);
        })
    );
  }

  cancelarReserva(reserva) {
    reserva.cancelar();
  }

  ehAdministrador() {
    return this.tipo === 'Administrador';
  }
}

class Administrador extends Usuario {
  constructor(id, nome, email, senha) {
    super(id, nome, email, senha, 'Administrador');
  }

  ativarSala(sala) {
    sala.alterarStatus(true);
  }

  inativarSala(sala) {
    sala.alterarStatus(false);
  }
}

class Reserva {
  constructor(id, data, horaInicio, horaFim, status, usuario, sala) {
    this.id = id;
    this.data = data;
    this.horaInicio = horaInicio;
    this.horaFim = horaFim;
    this.status = status;
    this.usuario = usuario;
    this.sala = sala;
  }

  cancelar() {
    this.status = 'Cancelada';
  }

  validarConflito(comparacoes) {
    const inicio = minutos(this.horaInicio);
    const fim = minutos(this.horaFim);

    return comparacoes.some(
      (reserva) =>
        reserva.status === 'Ativa' &&
        reserva.sala.id === this.sala.id &&
        reserva.data === this.data &&
        inicio < minutos(reserva.horaFim) &&
        fim > minutos(reserva.horaInicio)
    );
  }
}

let usuarios = [];
let salas = [];
let reservas = [];
let usuarioAtual = null;

function criarInstanciaUsuario(dados) {
  return dados.tipo === 'Administrador'
    ? new Administrador(dados.id, dados.nome, dados.email, '')
    : new Usuario(dados.id, dados.nome, dados.email, '', dados.tipo);
}

function mapearSalas(dadosSalas) {
  return dadosSalas.map(
    (s) =>
      new Sala(
        s.id,
        s.nome,
        s.capacidade,
        Boolean(s.ativa),
        (s.recursos ?? []).map((desc, idx) => new Recurso(idx + 1, desc))
      )
  );
}

function mapearReservas(dadosReservas) {
  return dadosReservas.map((r) => {
    const salaEncontrada =
      salas.find((s) => s.id === r.sala_id) ??
      new Sala(r.sala_id, r.sala_nome, 1, true, []);

    const usuarioEncontrado =
      usuarios.find((u) => u.id === r.usuario_id) ??
      new Usuario(r.usuario_id, r.usuario_nome, '', '', 'Usuário Comum');

    return new Reserva(
      r.id,
      r.data,
      r.hora_inicio,
      r.hora_fim,
      r.status,
      usuarioEncontrado,
      salaEncontrada
    );
  });
}

async function apiRequest(caminho, opcoes) {
  const resposta = await fetch(`${API_URL}${caminho}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(opcoes?.headers ?? {}),
    },
    ...opcoes,
  });

  const corpo = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    throw new Error(
      typeof corpo?.erro === 'string'
        ? corpo.erro
        : 'Não foi possível concluir a solicitação.'
    );
  }

  return corpo;
}

async function carregarDadosPainel() {
  const [dadosSalas, dadosUsuarios, dadosReservas] = await Promise.all([
    apiRequest('/api/salas'),
    apiRequest('/api/usuarios'),
    apiRequest('/api/reservas'),
  ]);

  salas = mapearSalas(dadosSalas);
  usuarios = dadosUsuarios.map(criarInstanciaUsuario);
  reservas = mapearReservas(dadosReservas);

  if (usuarioAtual) {
    const atualizado = usuarios.find((u) => u.id === usuarioAtual.id);
    if (atualizado) {
      usuarioAtual = atualizado;
    }
  }
}

function minutos(hora) {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

function escapar(texto) {
  return String(texto).replace(/[&<>'"]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  }[c] ?? c));
}

function dataBR(data) {
  return new Date(`${data}T00:00:00`).toLocaleDateString('pt-BR');
}

function mostrar(mensagem) {
  window.alert(mensagem);
}

function obterAdministradorAtual() {
  return usuarioAtual instanceof Administrador ? usuarioAtual : null;
}

function renderLogin() {
  document.querySelector('#app').innerHTML = `<main class="login-shell"><section class="login-card"><div class="eyebrow">Gestão inteligente de espaços</div><h1>MeetSync</h1><p class="login-subtitle">Entre para acessar o sistema de reserva de salas.</p><form id="formLogin"><div class="field"><label for="emailLogin">E-mail</label><input id="emailLogin" type="email" required placeholder="seu@email.com"></div><div class="field"><label for="senhaLogin">Senha</label><input id="senhaLogin" type="password" required placeholder="Sua senha"></div><button class="btn primary full-button" type="submit">Entrar no sistema</button></form><div class="demo-box"><strong>Acessos para demonstração</strong><br>Administrador: admin@meetsync.com / admin123<br>Usuário: usuario@meetsync.com / usuario123</div></section></main>`;

  document.querySelector('#formLogin').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const email = document.querySelector('#emailLogin').value.trim();
    const senha = document.querySelector('#senhaLogin').value;
    const submitBtn = evento.currentTarget.querySelector('button[type="submit"]');

    try {
      if (submitBtn) submitBtn.disabled = true;

      const autenticado = await apiRequest('/api/login', {
        method: 'POST',
        body: JSON.stringify({ email, senha }),
      });

      usuarioAtual = criarInstanciaUsuario(autenticado);
      await carregarDadosPainel();
      renderPainel();
    } catch (erro) {
      mostrar(erro instanceof Error ? erro.message : 'E-mail ou senha inválidos.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

function renderPainel() {
  if (!usuarioAtual) {
    renderLogin();
    return;
  }

  const admin = usuarioAtual.ehAdministrador();

  document.querySelector('#app').innerHTML = `<main class="shell"><header class="hero"><div><div class="eyebrow">${admin ? 'Painel administrativo' : 'Área do usuário'}</div><h1>MeetSync</h1><p>Olá, ${escapar(usuarioAtual.nome)}. ${admin ? 'Gerencie salas, usuários e reservas.' : 'Consulte salas disponíveis e faça suas reservas.'}</p></div><div class="header-actions"><span class="role-label">${escapar(usuarioAtual.tipo)}</span><button class="btn light small" id="sair">Sair</button></div></header><section class="stats"><div class="stat"><strong>${salas.filter((s) => s.ativa).length}</strong><span>salas disponíveis</span></div><div class="stat"><strong>${reservas.filter((r) => r.status === 'Ativa').length}</strong><span>reservas ativas</span></div><div class="stat"><strong>${reservas.filter((r) => r.usuario.id === usuarioAtual.id).length}</strong><span>minhas reservas</span></div><div class="stat"><strong>${usuarios.length}</strong><span>usuários cadastrados</span></div></section><section class="layout">${admin ? renderAdmin() : renderUsuario()}</section></main>`;

  document.querySelector('#sair').addEventListener('click', () => {
    usuarioAtual = null;
    renderLogin();
  });

  if (admin) {
    bindAdmin();
  } else {
    bindUsuario();
  }
}

function renderAlterarSenha() {
  return `<article class="panel"><div class="panel-head"><div><h2>Definir / alterar minha senha</h2><p>Atualize sua senha de acesso quando quiser.</p></div></div><form id="formSenha"><div class="form-grid"><div class="field full"><label for="senhaAtual">Senha atual</label><input id="senhaAtual" type="password" required placeholder="Digite sua senha atual"></div><div class="field"><label for="novaSenha">Nova senha</label><input id="novaSenha" type="password" required minlength="4" placeholder="Mínimo 4 caracteres"></div><div class="field"><label for="confirmarSenha">Confirmar nova senha</label><input id="confirmarSenha" type="password" required minlength="4" placeholder="Repita a nova senha"></div></div><div class="actions"><button class="btn secondary" type="submit">Salvar nova senha</button></div></form></article>`;
}

function bindAlterarSenha() {
  document.querySelector('#formSenha')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!usuarioAtual) return;

    const senhaAtualInput = document.querySelector('#senhaAtual');
    const novaSenhaInput = document.querySelector('#novaSenha');
    const confirmarSenhaInput = document.querySelector('#confirmarSenha');

    const senhaAtual = senhaAtualInput.value;
    const novaSenha = novaSenhaInput.value;
    const confirmarSenha = confirmarSenhaInput.value;

    if (novaSenha !== confirmarSenha) {
      mostrar('A nova senha e a confirmação não coincidem.');
      return;
    }

    try {
      const resposta = await apiRequest(`/api/usuarios/${usuarioAtual.id}/senha`, {
        method: 'PATCH',
        body: JSON.stringify({ senhaAtual, novaSenha }),
      });

      senhaAtualInput.value = '';
      novaSenhaInput.value = '';
      confirmarSenhaInput.value = '';
      mostrar(resposta?.mensagem || 'Senha atualizada com sucesso!');
    } catch (erro) {
      mostrar(erro instanceof Error ? erro.message : 'Erro ao atualizar senha.');
    }
  });
}

function renderAdmin() {
  return `<article class="panel"><div class="panel-head"><div><h2>Cadastrar sala</h2><p>Somente administradores podem alterar a estrutura.</p></div></div><form id="formSala"><div class="form-grid"><div class="field"><label for="nomeSala">Nome da sala</label><input id="nomeSala" required placeholder="Ex.: Sala Criativa"></div><div class="field"><label for="capacidade">Capacidade</label><input id="capacidade" type="number" min="1" required placeholder="10"></div><div class="field full"><label class="check"><input id="ativaSala" type="checkbox" checked> Sala ativa para reservas</label></div><div class="field full"><label>Recursos</label><div class="checks"><label class="check"><input type="checkbox" name="recursos" value="Projetor">Projetor</label><label class="check"><input type="checkbox" name="recursos" value="TV">TV</label><label class="check"><input type="checkbox" name="recursos" value="Ar-condicionado">Ar-condicionado</label></div></div></div><div class="actions"><button class="btn primary" type="submit">Cadastrar sala</button></div></form></article><article class="panel"><div class="panel-head"><div><h2>Cadastrar usuário</h2><p>Deixe a senha em branco para gerar uma senha temporária.</p></div></div><form id="formUsuario"><div class="form-grid"><div class="field full"><label for="nomeUsuario">Nome</label><input id="nomeUsuario" required></div><div class="field full"><label for="emailUsuario">E-mail</label><input id="emailUsuario" type="email" required></div><div class="field full"><label for="senhaUsuario">Senha inicial (opcional)</label><input id="senhaUsuario" type="password" placeholder="Vazio = gera senha temporária"></div><div class="field full"><label for="tipoUsuario">Perfil</label><select id="tipoUsuario"><option>Usuário Comum</option><option>Administrador</option></select></div></div><div class="actions"><button class="btn secondary" type="submit">Cadastrar usuário</button></div></form></article>${renderAlterarSenha()}<article class="panel"><div class="panel-head"><div><h2>Salas e permissões</h2><p>Ative ou inative salas para os usuários.</p></div></div><div id="salas" class="room-list"></div></article><article class="panel"><div class="panel-head"><div><h2>Usuários cadastrados</h2></div></div><div id="usuarios" class="user-list"></div></article><article class="panel full"><div class="panel-head"><div><h2>Todas as reservas</h2><p>Visão administrativa do sistema.</p></div></div><div id="reservas" class="reservation-list"></div></article>`;
}

function renderUsuario() {
  return `<article class="panel full"><div class="panel-head"><div><h2>Salas disponíveis</h2><p>Você pode reservar somente salas ativas.</p></div></div><div id="salas" class="room-list room-grid"></div></article><article class="panel full"><div class="panel-head"><div><h2>Minhas reservas</h2><p>Consulte ou cancele seus próprios agendamentos.</p></div></div><div id="reservas" class="reservation-list"></div></article>${renderAlterarSenha()}`;
}

function renderRodapeHorarios(salaId) {
  const ativasDaSala = reservas.filter(
    (r) => r.sala.id === salaId && r.status === 'Ativa'
  );

  if (ativasDaSala.length === 0) {
    return `<div class="room-slots"><small>Horários reservados: nenhum no momento</small></div>`;
  }

  const itens = ativasDaSala
    .map(
      (r) =>
        `<span class="chip">${escapar(dataBR(r.data))} · ${escapar(r.horaInicio)}–${escapar(r.horaFim)}</span>`
    )
    .join('');

  return `<div class="room-slots"><small>Horários já reservados:</small><div class="chips">${itens}</div></div>`;
}

function renderSalas() {
  const lista = document.querySelector('#salas');
  if (!lista) return;

  const visiveis = usuarioAtual?.ehAdministrador()
    ? salas
    : salas.filter((sala) => sala.ativa);

  lista.innerHTML = visiveis.map((sala) => `<div class="room-card"><div class="room-top"><div><h3>${escapar(sala.nome)}</h3><p>Capacidade para ${sala.capacidade} pessoas</p></div><span class="badge ${sala.ativa ? 'active' : 'cancelled'}">${sala.ativa ? 'Ativa' : 'Inativa'}</span></div><div class="chips">${sala.consultarRecursos().map((r) => `<span class="chip">${escapar(r.descricao)}</span>`).join('') || '<span class="chip">Sem recursos</span>'}</div>${renderRodapeHorarios(sala.id)}<div class="actions">${usuarioAtual?.ehAdministrador() ? `<button class="btn small ${sala.ativa ? 'danger' : 'ghost'}" data-toggle="${sala.id}">${sala.ativa ? 'Inativar' : 'Ativar'} sala</button>` : `<button class="btn small primary" data-reservar="${sala.id}">Reservar</button>`}</div></div>`).join('') || '<div class="empty">Nenhuma sala disponível.</div>';

  document.querySelectorAll('[data-toggle]').forEach((botao) => {
    botao.addEventListener('click', async () => {
      const sala = salas.find((item) => item.id === Number(botao.dataset.toggle));
      const administrador = obterAdministradorAtual();

      if (!sala || !administrador) return;

      const novoStatus = !sala.ativa;

      try {
        await apiRequest(`/api/salas/${sala.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ ativa: novoStatus }),
        });

        if (novoStatus) {
          administrador.ativarSala(sala);
        } else {
          administrador.inativarSala(sala);
        }

        await carregarDadosPainel();
        renderPainel();
      } catch (erro) {
        mostrar(erro instanceof Error ? erro.message : 'Erro ao atualizar status da sala.');
      }
    });
  });

  document.querySelectorAll('[data-reservar]').forEach((botao) => {
    botao.addEventListener('click', () => {
      void criarReserva(Number(botao.dataset.reservar));
    });
  });
}

function renderUsuarios() {
  const lista = document.querySelector('#usuarios');

  if (lista) {
    lista.innerHTML = usuarios.map((u) => `<div class="reservation-card"><div class="room-top"><div><strong>${escapar(u.nome)}</strong><p>${escapar(u.email)}</p></div><span class="badge ${u.ehAdministrador() ? 'active' : 'cancelled'}">${escapar(u.tipo)}</span></div></div>`).join('');
  }
}

function renderReservas() {
  const lista = document.querySelector('#reservas');
  if (!lista || !usuarioAtual) return;

  const visiveis = usuarioAtual.ehAdministrador()
    ? reservas
    : reservas.filter((r) => r.usuario.id === usuarioAtual.id);

  lista.innerHTML = visiveis.map((r) => `<div class="reservation-card"><div class="reservation-top"><div><strong>${escapar(r.sala.nome)}</strong><p>${dataBR(r.data)} · ${escapar(r.horaInicio)}–${escapar(r.horaFim)} · ${escapar(r.usuario.nome)}</p></div><span class="badge ${r.status === 'Ativa' ? 'active' : 'cancelled'}">${escapar(r.status)}</span></div>${r.status === 'Ativa' ? `<div class="actions"><button class="btn small danger" data-cancelar="${r.id}">Cancelar reserva</button></div>` : ''}</div>`).join('') || '<div class="empty">Nenhuma reserva encontrada.</div>';

  document.querySelectorAll('[data-cancelar]').forEach((botao) => {
    botao.addEventListener('click', async () => {
      const reserva = reservas.find((item) => item.id === Number(botao.dataset.cancelar));

      if (!reserva || !usuarioAtual) return;

      try {
        await apiRequest(`/api/reservas/${reserva.id}/cancelar`, {
          method: 'PATCH',
        });

        usuarioAtual.cancelarReserva(reserva);
        await carregarDadosPainel();
        renderPainel();
      } catch (erro) {
        mostrar(erro instanceof Error ? erro.message : 'Erro ao cancelar reserva.');
      }
    });
  });
}

function renderTudo() {
  renderSalas();
  renderUsuarios();
  renderReservas();
}

async function criarReserva(salaId) {
  const sala = salas.find((s) => s.id === salaId);
  if (!sala || !usuarioAtual) return;

  const data = window.prompt('Data da reserva (AAAA-MM-DD):', new Date().toISOString().slice(0, 10));
  const inicio = window.prompt('Horário inicial (HH:MM):', '14:00');
  const fim = window.prompt('Horário final (HH:MM):', '15:00');

  if (!data || !inicio || !fim || minutos(fim) <= minutos(inicio)) {
    mostrar('Informe uma data e um horário válido.');
    return;
  }

  const disponiveis = usuarioAtual.consultarDisponibilidade(
    data,
    `${inicio}-${fim}`,
    salas,
    reservas
  );

  if (!disponiveis.some((item) => item.id === sala.id)) {
    mostrar('Conflito de horário: esta sala já está reservada nesse período.');
    return;
  }

  try {
    await apiRequest('/api/reservas', {
      method: 'POST',
      body: JSON.stringify({
        salaId: sala.id,
        usuarioId: usuarioAtual.id,
        data,
        horaInicio: inicio,
        horaFim: fim,
      }),
    });

    await carregarDadosPainel();
    renderPainel();
  } catch (erro) {
    mostrar(erro instanceof Error ? erro.message : 'Não foi possível criar a reserva.');
  }
}

function bindAdmin() {
  const administrador = obterAdministradorAtual();
  if (!administrador) return;

  document.querySelector('#formSala')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nome = document.querySelector('#nomeSala').value.trim();
    const capacidade = Number(document.querySelector('#capacidade').value);
    const recursosSelecionados = Array.from(
      document.querySelectorAll('input[name="recursos"]:checked')
    ).map((input) => input.value);
    const ativa = document.querySelector('#ativaSala').checked;

    try {
      await apiRequest('/api/salas', {
        method: 'POST',
        body: JSON.stringify({
          nome,
          capacidade,
          ativa,
          recursos: recursosSelecionados,
        }),
      });

      await carregarDadosPainel();
      renderPainel();
    } catch (erro) {
      mostrar(erro instanceof Error ? erro.message : 'Erro ao cadastrar sala.');
    }
  });

  document.querySelector('#formUsuario')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nome = document.querySelector('#nomeUsuario').value.trim();
    const email = document.querySelector('#emailUsuario').value.trim();
    const senha = document.querySelector('#senhaUsuario').value;
    const tipo = document.querySelector('#tipoUsuario').value;

    try {
      const criado = await apiRequest('/api/usuarios', {
        method: 'POST',
        body: JSON.stringify({
          nome,
          email,
          senha,
          tipo,
        }),
      });

      await carregarDadosPainel();
      renderPainel();

      if (criado?.senhaTemporaria) {
        mostrar(
          `Usuário criado! Senha temporária de ${criado.nome}: ${criado.senhaTemporaria}\nRepasse para o usuário definir a senha dele no primeiro acesso.`
        );
      }
    } catch (erro) {
      mostrar(erro instanceof Error ? erro.message : 'Erro ao cadastrar usuário.');
    }
  });

  bindAlterarSenha();
  renderTudo();
}

function bindUsuario() {
  bindAlterarSenha();
  renderTudo();
}

renderLogin();
