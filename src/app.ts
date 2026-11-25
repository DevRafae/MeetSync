type TipoUsuario = 'Administrador' | 'Usuário Comum';
type StatusReserva = 'Ativa' | 'Cancelada';

class Recurso {
  constructor(
    public id: number,
    public descricao: string
  ) {}
}

class Sala {
  constructor(
    public id: number,
    public nome: string,
    public capacidade: number,
    public ativa: boolean,
    public recursos: Recurso[] = []
  ) {}

  consultarRecursos(): Recurso[] {
    return this.recursos;
  }

  alterarStatus(ativa: boolean): void {
    this.ativa = ativa;
  }
}

class Usuario {
  constructor(
    public id: number,
    public nome: string,
    public email: string,
    public senha: string,
    public tipo: TipoUsuario
  ) {}

  cadastrar(
    id: number,
    nome: string,
    email: string,
    senha: string,
    tipo: TipoUsuario
  ): Usuario {
    return tipo === 'Administrador'
      ? new Administrador(id, nome, email, senha)
      : new Usuario(id, nome, email, senha, tipo);
  }

  consultarDisponibilidade(
    data: string,
    horario: string,
    salas: Sala[],
    reservas: Reserva[]
  ): Sala[] {
    const [horaInicio, horaFim] = horario.split('-');

    return salas.filter((sala) =>
      sala.ativa &&
      !reservas.some((reserva) => {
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

  reservarSala(
    id: number,
    data: string,
    horaInicio: string,
    horaFim: string,
    sala: Sala,
    reservas: Reserva[]
  ): Reserva {
    if (minutos(horaFim) <= minutos(horaInicio)) {
      throw new Error('Informe um horário válido.');
    }

    const reserva = new Reserva(
      id,
      data,
      horaInicio,
      horaFim,
      'Ativa',
      this,
      sala
    ).criar();

    if (reserva.validarConflito(reservas)) {
      throw new Error('Conflito de horário: esta sala já está reservada nesse período.');
    }

    return reserva;
  }

  cancelarReserva(reserva: Reserva): void {
    reserva.cancelar();
  }

  ehAdministrador(): boolean {
    return this.tipo === 'Administrador';
  }
}

class Administrador extends Usuario {
  constructor(
    id: number,
    nome: string,
    email: string,
    senha: string
  ) {
    super(id, nome, email, senha, 'Administrador');
  }

  cadastrarSala(
    id: number,
    nome: string,
    capacidade: number,
    ativa: boolean,
    recursos: Recurso[] = []
  ): Sala {
    return new Sala(id, nome, capacidade, ativa, recursos);
  }

  ativarSala(sala: Sala): void {
    sala.alterarStatus(true);
  }

  inativarSala(sala: Sala): void {
    sala.alterarStatus(false);
  }
}

class Reserva {
  constructor(
    public id: number,
    public data: string,
    public horaInicio: string,
    public horaFim: string,
    public status: StatusReserva,
    public usuario: Usuario,
    public sala: Sala
  ) {}

  criar(): Reserva {
    this.status = 'Ativa';
    return this;
  }

  cancelar(): void {
    this.status = 'Cancelada';
  }

  validarConflito(comparacoes: Reserva[]): boolean {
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

const usuarios: Usuario[] = [
  new Administrador(
    1,
    'Administrador MeetSync',
    'admin@meetsync.com',
    'admin123'
  ),
  new Usuario(
    2,
    'Usuário Demonstração',
    'usuario@meetsync.com',
    'usuario123',
    'Usuário Comum'
  ),
];

const salas: Sala[] = [
  new Sala(1, 'Sala Horizonte', 10, true, [
    new Recurso(1, 'Projetor'),
    new Recurso(2, 'TV'),
  ]),
  new Sala(2, 'Sala Aurora', 6, true, [
    new Recurso(3, 'Ar-condicionado'),
  ]),
];

const reservas: Reserva[] = [];
let usuarioAtual: Usuario | null = null;
let proximoIdSala = 3;
let proximoIdUsuario = 3;
let proximoIdReserva = 1;
let proximoIdRecurso = 4;

function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

function escapar(texto: string): string {
  return texto.replace(/[&<>'"]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  }[c] ?? c));
}

function dataBR(data: string): string {
  return new Date(`${data}T00:00:00`).toLocaleDateString('pt-BR');
}

function mostrar(mensagem: string): void {
  window.alert(mensagem);
}

function obterAdministradorAtual(): Administrador | null {
  return usuarioAtual instanceof Administrador ? usuarioAtual : null;
}

function renderLogin(): void {
  document.querySelector<HTMLDivElement>('#app')!.innerHTML = `<main class="login-shell"><section class="login-card"><div class="eyebrow">Gestão inteligente de espaços</div><h1>MeetSync</h1><p class="login-subtitle">Entre para acessar o sistema de reserva de salas.</p><form id="formLogin"><div class="field"><label for="emailLogin">E-mail</label><input id="emailLogin" type="email" required placeholder="seu@email.com"></div><div class="field"><label for="senhaLogin">Senha</label><input id="senhaLogin" type="password" required placeholder="Sua senha"></div><button class="btn primary full-button" type="submit">Entrar no sistema</button></form><div class="demo-box"><strong>Acessos para demonstração</strong><br>Administrador: admin@meetsync.com / admin123<br>Usuário: usuario@meetsync.com / usuario123</div></section></main>`;

  document.querySelector<HTMLFormElement>('#formLogin')!.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const email = document.querySelector<HTMLInputElement>('#emailLogin')!.value.trim();
    const senha = document.querySelector<HTMLInputElement>('#senhaLogin')!.value;
    const usuario = usuarios.find((item) => item.email === email && item.senha === senha);

    if (!usuario) {
      mostrar('E-mail ou senha inválidos.');
      return;
    }

    usuarioAtual = usuario;
    renderPainel();
  });
}

function renderPainel(): void {
  if (!usuarioAtual) {
    renderLogin();
    return;
  }

  const admin = usuarioAtual.ehAdministrador();

  document.querySelector<HTMLDivElement>('#app')!.innerHTML = `<main class="shell"><header class="hero"><div><div class="eyebrow">${admin ? 'Painel administrativo' : 'Área do usuário'}</div><h1>MeetSync</h1><p>Olá, ${escapar(usuarioAtual.nome)}. ${admin ? 'Gerencie salas, usuários e reservas.' : 'Consulte salas disponíveis e faça suas reservas.'}</p></div><div class="header-actions"><span class="role-label">${usuarioAtual.tipo}</span><button class="btn light small" id="sair">Sair</button></div></header><section class="stats"><div class="stat"><strong>${salas.filter((s) => s.ativa).length}</strong><span>salas disponíveis</span></div><div class="stat"><strong>${reservas.filter((r) => r.status === 'Ativa').length}</strong><span>reservas ativas</span></div><div class="stat"><strong>${reservas.filter((r) => r.usuario.id === usuarioAtual!.id).length}</strong><span>minhas reservas</span></div><div class="stat"><strong>${usuarios.length}</strong><span>usuários cadastrados</span></div></section><section class="layout">${admin ? renderAdmin() : renderUsuario()}</section></main>`;

  document.querySelector('#sair')!.addEventListener('click', () => {
    usuarioAtual = null;
    renderLogin();
  });

  if (admin) {
    bindAdmin();
  } else {
    bindUsuario();
  }
}

function renderAdmin(): string {
  return `<article class="panel"><div class="panel-head"><div><h2>Cadastrar sala</h2><p>Somente administradores podem alterar a estrutura.</p></div></div><form id="formSala"><div class="form-grid"><div class="field"><label for="nomeSala">Nome da sala</label><input id="nomeSala" required placeholder="Ex.: Sala Criativa"></div><div class="field"><label for="capacidade">Capacidade</label><input id="capacidade" type="number" min="1" required placeholder="10"></div><div class="field full"><label class="check"><input id="ativaSala" type="checkbox" checked> Sala ativa para reservas</label></div><div class="field full"><label>Recursos</label><div class="checks"><label class="check"><input type="checkbox" name="recursos" value="Projetor">Projetor</label><label class="check"><input type="checkbox" name="recursos" value="TV">TV</label><label class="check"><input type="checkbox" name="recursos" value="Ar-condicionado">Ar-condicionado</label></div></div></div><div class="actions"><button class="btn primary" type="submit">Cadastrar sala</button></div></form></article><article class="panel"><div class="panel-head"><div><h2>Cadastrar usuário</h2><p>Crie acessos de administradores ou usuários comuns.</p></div></div><form id="formUsuario"><div class="form-grid"><div class="field full"><label for="nomeUsuario">Nome</label><input id="nomeUsuario" required></div><div class="field full"><label for="emailUsuario">E-mail</label><input id="emailUsuario" type="email" required></div><div class="field full"><label for="senhaUsuario">Senha</label><input id="senhaUsuario" required></div><div class="field full"><label for="tipoUsuario">Perfil</label><select id="tipoUsuario"><option>Usuário Comum</option><option>Administrador</option></select></div></div><div class="actions"><button class="btn secondary" type="submit">Cadastrar usuário</button></div></form></article><article class="panel"><div class="panel-head"><div><h2>Salas e permissões</h2><p>Ative ou inative salas para os usuários.</p></div></div><div id="salas" class="room-list"></div></article><article class="panel"><div class="panel-head"><div><h2>Usuários cadastrados</h2></div></div><div id="usuarios" class="user-list"></div></article><article class="panel full"><div class="panel-head"><div><h2>Todas as reservas</h2><p>Visão administrativa do sistema.</p></div></div><div id="reservas" class="reservation-list"></div></article>`;
}

function renderUsuario(): string {
  return `<article class="panel full"><div class="panel-head"><div><h2>Salas disponíveis</h2><p>Você pode reservar somente salas ativas.</p></div></div><div id="salas" class="room-list room-grid"></div></article><article class="panel full"><div class="panel-head"><div><h2>Minhas reservas</h2><p>Consulte ou cancele seus próprios agendamentos.</p></div></div><div id="reservas" class="reservation-list"></div></article>`;
}

function renderSalas(): void {
  const lista = document.querySelector<HTMLDivElement>('#salas');
  if (!lista) return;

  const visiveis = usuarioAtual?.ehAdministrador()
    ? salas
    : salas.filter((sala) => sala.ativa);

  lista.innerHTML = visiveis.map((sala) => `<div class="room-card"><div class="room-top"><div><h3>${escapar(sala.nome)}</h3><p>Capacidade para ${sala.capacidade} pessoas</p></div><span class="badge ${sala.ativa ? 'active' : 'cancelled'}">${sala.ativa ? 'Ativa' : 'Inativa'}</span></div><div class="chips">${sala.consultarRecursos().map((r) => `<span class="chip">${escapar(r.descricao)}</span>`).join('') || '<span class="chip">Sem recursos</span>'}</div><div class="actions">${usuarioAtual?.ehAdministrador() ? `<button class="btn small ${sala.ativa ? 'danger' : 'ghost'}" data-toggle="${sala.id}">${sala.ativa ? 'Inativar' : 'Ativar'} sala</button>` : `<button class="btn small primary" data-reservar="${sala.id}">Reservar</button>`}</div></div>`).join('') || '<div class="empty">Nenhuma sala disponível.</div>';

  document.querySelectorAll<HTMLElement>('[data-toggle]').forEach((botao) => {
    botao.addEventListener('click', () => {
      const sala = salas.find((item) => item.id === Number(botao.dataset.toggle));
      const administrador = obterAdministradorAtual();

      if (!sala || !administrador) return;

      if (sala.ativa) {
        administrador.inativarSala(sala);
      } else {
        administrador.ativarSala(sala);
      }

      renderPainel();
    });
  });

  document.querySelectorAll<HTMLElement>('[data-reservar]').forEach((botao) => {
    botao.addEventListener('click', () => criarReserva(Number(botao.dataset.reservar)));
  });
}

function renderUsuarios(): void {
  const lista = document.querySelector<HTMLDivElement>('#usuarios');

  if (lista) {
    lista.innerHTML = usuarios.map((u) => `<div class="reservation-card"><div class="room-top"><div><strong>${escapar(u.nome)}</strong><p>${escapar(u.email)}</p></div><span class="badge ${u.ehAdministrador() ? 'active' : 'cancelled'}">${u.tipo}</span></div></div>`).join('');
  }
}

function renderReservas(): void {
  const lista = document.querySelector<HTMLDivElement>('#reservas');
  if (!lista || !usuarioAtual) return;

  const visiveis = usuarioAtual.ehAdministrador()
    ? reservas
    : reservas.filter((r) => r.usuario.id === usuarioAtual!.id);

  lista.innerHTML = visiveis.map((r) => `<div class="reservation-card"><div class="reservation-top"><div><strong>${escapar(r.sala.nome)}</strong><p>${dataBR(r.data)} · ${r.horaInicio}–${r.horaFim} · ${escapar(r.usuario.nome)}</p></div><span class="badge ${r.status === 'Ativa' ? 'active' : 'cancelled'}">${r.status}</span></div>${r.status === 'Ativa' ? `<div class="actions"><button class="btn small danger" data-cancelar="${r.id}">Cancelar reserva</button></div>` : ''}</div>`).join('') || '<div class="empty">Nenhuma reserva encontrada.</div>';

  document.querySelectorAll<HTMLElement>('[data-cancelar]').forEach((botao) => {
    botao.addEventListener('click', () => {
      const reserva = reservas.find((item) => item.id === Number(botao.dataset.cancelar));

      if (reserva && usuarioAtual) {
        usuarioAtual.cancelarReserva(reserva);
        renderPainel();
      }
    });
  });
}

function renderTudo(): void {
  renderSalas();
  renderUsuarios();
  renderReservas();
}

function criarReserva(salaId: number): void {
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
    const reserva = usuarioAtual.reservarSala(
      proximoIdReserva++,
      data,
      inicio,
      fim,
      sala,
      reservas
    );
    reservas.push(reserva);
    renderPainel();
  } catch (erro) {
    mostrar(erro instanceof Error ? erro.message : 'Não foi possível criar a reserva.');
  }
}

function bindAdmin(): void {
  const administrador = obterAdministradorAtual();
  if (!administrador) return;

  document.querySelector<HTMLFormElement>('#formSala')?.addEventListener('submit', (e) => {
    e.preventDefault();

    const nome = document.querySelector<HTMLInputElement>('#nomeSala')!.value.trim();
    const capacidade = Number(document.querySelector<HTMLInputElement>('#capacidade')!.value);
    const recursos = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[name="recursos"]:checked')
    ).map((input) => new Recurso(proximoIdRecurso++, input.value));
    const ativa = document.querySelector<HTMLInputElement>('#ativaSala')!.checked;

    const novaSala = administrador.cadastrarSala(
      proximoIdSala++,
      nome,
      capacidade,
      ativa,
      recursos
    );

    salas.push(novaSala);
    renderPainel();
  });

  document.querySelector<HTMLFormElement>('#formUsuario')?.addEventListener('submit', (e) => {
    e.preventDefault();

    const nome = document.querySelector<HTMLInputElement>('#nomeUsuario')!.value.trim();
    const email = document.querySelector<HTMLInputElement>('#emailUsuario')!.value.trim();
    const senha = document.querySelector<HTMLInputElement>('#senhaUsuario')!.value;
    const tipo = document.querySelector<HTMLSelectElement>('#tipoUsuario')!.value as TipoUsuario;

    const novoUsuario = administrador.cadastrar(
      proximoIdUsuario++,
      nome,
      email,
      senha,
      tipo
    );

    usuarios.push(novoUsuario);
    renderPainel();
  });

  renderTudo();
}

function bindUsuario(): void {
  renderTudo();
}

renderLogin();
