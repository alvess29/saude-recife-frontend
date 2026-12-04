import { protegerPagina, mostrarAlerta, ocultarAlerta, formatarDataHora, formatarData, agruparPorDia, partesDaData, renderizarGruposPorDia, textoContagem } from './auth-guard.js';
import { api } from './api.js';
import { criarSelecao, vincularBarra, mensagemConfirmacaoExclusao } from './selecao-horarios.js';

let clinicas = [];
let profissionais = [];
let especialidades = [];
let pacientes = [];
let agendamentos = [];
let horarios = [];
let idsLivresVisiveis = [];
const diasAbertosHorarios = new Set();
const selecao = criarSelecao();
const FILTRO_PROFISSIONAIS_REMOVIDOS = '__removidos__';
const DIAS_VISIVEIS_APOS_CONSULTA = 7;
let pacienteEmEdicaoId = null;
let profissionalEmEdicaoId = null;

iniciar();

function semAcento(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function filtrarPorTexto(lista, idBusca, textoDe) {
  const termo = semAcento(document.getElementById(idBusca).value.trim());
  return termo ? lista.filter((item) => semAcento(textoDe(item)).includes(termo)) : lista;
}

async function iniciar() {
  await protegerPagina(['administrador']);
  configurarAbas();

  document.getElementById('form-clinica').addEventListener('submit', criarClinica);
  document.getElementById('form-profissional').addEventListener('submit', salvarProfissional);
  document.getElementById('botao-cancelar-edicao-profissional').addEventListener('click', cancelarEdicaoProfissional);
  document.getElementById('form-especialidade').addEventListener('submit', criarEspecialidade);
  document.getElementById('form-paciente').addEventListener('submit', salvarPaciente);
  document.getElementById('botao-cancelar-edicao-paciente').addEventListener('click', cancelarEdicaoPaciente);
  document.getElementById('form-administrador').addEventListener('submit', criarAdministrador);
  document.getElementById('busca-clinicas').addEventListener('input', renderizarClinicas);
  document.getElementById('busca-profissionais').addEventListener('input', renderizarProfissionais);
  document.getElementById('busca-especialidades').addEventListener('input', renderizarEspecialidades);
  document.getElementById('busca-pacientes').addEventListener('input', renderizarPacientes);
  document.getElementById('busca-agendamentos').addEventListener('input', renderizarAgendamentos);
  document.getElementById('mostrar-agendamentos-antigos').addEventListener('change', renderizarAgendamentos);

  document.getElementById('filtro-horarios-profissional').addEventListener('change', () => {
    selecao.limpar();
    renderizarHorarios();
  });
  vincularBarra(selecao, { obterIds: () => idsLivresVisiveis, aoExcluir: excluirHorariosSelecionados });

  await carregarEspecialidades();
  await carregarClinicas();
  await carregarProfissionais();
  await carregarAgendamentos();
  await carregarPacientes();
  await carregarHorarios();
}

function configurarAbas() {
  const botoes = document.querySelectorAll('.aba-btn');
  botoes.forEach((botao) => {
    botao.addEventListener('click', () => {
      botoes.forEach((b) => b.classList.remove('ativa'));
      document.querySelectorAll('.painel-aba').forEach((p) => p.classList.remove('ativa'));
      botao.classList.add('ativa');
      document.getElementById(`painel-${botao.dataset.aba}`).classList.add('ativa');
      if (botao.dataset.aba === 'horarios') carregarHorarios();
    });
  });
}

async function carregarClinicas() {
  clinicas = await api.listarClinicas();
  renderizarClinicas();
  atualizarSelectMultiplo('p-clinicas', clinicas);
}

function renderizarClinicas() {
  const container = document.getElementById('lista-clinicas');
  if (!clinicas.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhuma clinica cadastrada</strong>Use o formulario acima para comecar.</div>';
    return;
  }
  const exibidas = filtrarPorTexto(clinicas, 'busca-clinicas', (c) => c.nome);
  if (!exibidas.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhuma clinica encontrada</strong>Tente outro nome.</div>';
    return;
  }
  const modelo = document.getElementById('modelo-clinica');
  container.innerHTML = '';
  exibidas.forEach((c) => {
    const item = modelo.content.cloneNode(true);
    const nomesEspecialidades = (c.especialidadeIds || [])
      .map((id) => especialidades.find((e) => e.id === id)?.nome)
      .filter(Boolean)
      .join(', ');
    item.querySelector('[data-campo="nome"]').textContent = c.nome;
    item.querySelector('[data-campo="detalhes"]').textContent =
      `${c.endereco} \u2022 ${c.telefone}${nomesEspecialidades ? ' \u2022 ' + nomesEspecialidades : ''}`;
    const selo = item.querySelector('[data-campo="selo"]');
    selo.textContent = c.ativo === false ? 'Inativa' : 'Ativa';
    selo.classList.add(c.ativo === false ? 'selo-cancelado' : 'selo-disponivel');

    configurarBotaoStatus(item, c.ativo, {
      onDesativar: () => remover(api.removerClinica, c.id, carregarClinicas, 'Desativar esta clinica? Ela deixa de aparecer nas buscas, mas o historico e mantido.'),
      onAtivar: () => ativar(api.ativarClinica, c.id, carregarClinicas),
    });

    item.querySelector('[data-acao="excluir"]').addEventListener('click', () =>
      remover(api.removerClinicaDefinitivo, c.id, carregarClinicas, 'Excluir esta clinica PERMANENTEMENTE? Essa acao nao pode ser desfeita.')
    );

    container.appendChild(item);
  });
}

async function criarClinica(evento) {
  evento.preventDefault();
  const alerta = document.getElementById('alerta-clinica');
  try {
    await api.criarClinica({
      nome: valor('c-nome'),
      cnpj: valor('c-cnpj'),
      telefone: valor('c-telefone'),
      email: valor('c-email'),
      endereco: valor('c-endereco'),
      horarioFuncionamento: valor('c-horario'),
      especialidadeIds: selecionados('c-especialidades'),
    });
    mostrarAlerta(alerta, 'Clinica cadastrada com sucesso.', 'sucesso');
    document.getElementById('form-clinica').reset();
    await carregarClinicas();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

async function carregarEspecialidades() {
  especialidades = await api.listarEspecialidades();
  renderizarEspecialidades();
  atualizarSelectMultiplo('p-especialidades', especialidades);
  atualizarSelectMultiplo('c-especialidades', especialidades);
}

function renderizarEspecialidades() {
  const container = document.getElementById('lista-especialidades');
  if (!especialidades.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhuma especialidade cadastrada</strong></div>';
    return;
  }
  const exibidas = filtrarPorTexto(especialidades, 'busca-especialidades', (e) => e.nome);
  if (!exibidas.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhuma especialidade encontrada</strong>Tente outro nome.</div>';
    return;
  }
  const modelo = document.getElementById('modelo-especialidade');
  container.innerHTML = '';
  exibidas.forEach((e) => {
    const item = modelo.content.cloneNode(true);
    item.querySelector('[data-campo="nome"]').textContent = e.nome;
    item.querySelector('[data-campo="detalhes"]').textContent = e.descricao || '';
    const selo = item.querySelector('[data-campo="selo"]');
    selo.textContent = e.ativo === false ? 'Inativa' : 'Ativa';
    selo.classList.add(e.ativo === false ? 'selo-cancelado' : 'selo-disponivel');

    configurarBotaoStatus(item, e.ativo, {
      onDesativar: () => remover(api.removerEspecialidade, e.id, carregarEspecialidades, 'Desativar esta especialidade? Ela deixa de aparecer nas buscas, mas o historico e mantido.'),
      onAtivar: () => ativar(api.ativarEspecialidade, e.id, carregarEspecialidades),
    });

    item.querySelector('[data-acao="excluir"]').addEventListener('click', () =>
      remover(api.removerEspecialidadeDefinitivo, e.id, carregarEspecialidades, 'Excluir esta especialidade PERMANENTEMENTE? Essa acao nao pode ser desfeita.')
    );

    container.appendChild(item);
  });
}

async function criarEspecialidade(evento) {
  evento.preventDefault();
  const alerta = document.getElementById('alerta-especialidade');
  try {
    await api.criarEspecialidade({ nome: valor('e-nome'), descricao: valor('e-descricao') });
    mostrarAlerta(alerta, 'Especialidade cadastrada com sucesso.', 'sucesso');
    document.getElementById('form-especialidade').reset();
    await carregarEspecialidades();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

async function carregarProfissionais() {
  profissionais = await api.listarProfissionais();
  renderizarProfissionais();
}

function renderizarProfissionais() {
  const container = document.getElementById('lista-profissionais');
  if (!profissionais.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhum profissional cadastrado</strong></div>';
    return;
  }
  const exibidas = filtrarPorTexto(profissionais, 'busca-profissionais', (p) => p.nome);
  if (!exibidas.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhum profissional encontrado</strong>Tente outro nome.</div>';
    return;
  }
  const modelo = document.getElementById('modelo-profissional');
  container.innerHTML = '';
  exibidas.forEach((p) => {
    const item = modelo.content.cloneNode(true);
    const nomesEspecialidades = (p.especialidadeIds || [])
      .map((id) => especialidades.find((e) => e.id === id)?.nome)
      .filter(Boolean)
      .join(', ');
    item.querySelector('[data-campo="nome"]').textContent = p.nome;
    const semLogin = p.uid ? '' : ' \u2022 sem login de acesso';
    item.querySelector('[data-campo="detalhes"]').textContent = `${p.conselho} ${p.registroProfissional} \u2022 ${nomesEspecialidades || 'sem especialidade definida'}${semLogin}`;
    item.querySelector('[data-acao="editar"]').addEventListener('click', () => editarProfissional(p.id));
    const selo = item.querySelector('[data-campo="selo"]');
    selo.textContent = p.ativo === false ? 'Inativo' : 'Ativo';
    selo.classList.add(p.ativo === false ? 'selo-cancelado' : 'selo-disponivel');

    configurarBotaoStatus(item, p.ativo, {
      onDesativar: () => remover(api.removerProfissional, p.id, carregarProfissionais, 'Desativar este profissional? Ele deixa de aparecer nas buscas, mas o historico e mantido.'),
      onAtivar: () => ativar(api.ativarProfissional, p.id, carregarProfissionais),
    });

    item.querySelector('[data-acao="excluir"]').addEventListener('click', () =>
      remover(api.removerProfissionalDefinitivo, p.id, carregarProfissionais, 'Excluir este profissional PERMANENTEMENTE? Essa acao nao pode ser desfeita.')
    );

    container.appendChild(item);
  });
}

function salvarProfissional(evento) {
  return profissionalEmEdicaoId ? atualizarProfissional(evento) : criarProfissional(evento);
}

function definirSelect(id, valorSelecionado) {
  const select = document.getElementById(id);
  if (valorSelecionado && !Array.from(select.options).some((o) => o.value === valorSelecionado)) {
    select.append(new Option(valorSelecionado, valorSelecionado));
  }
  select.value = valorSelecionado || '';
}

function marcarOpcoes(id, valoresMarcados) {
  Array.from(document.getElementById(id).options).forEach((o) => {
    o.selected = valoresMarcados.includes(o.value);
  });
}

function editarProfissional(id) {
  const profissional = profissionais.find((p) => p.id === id);
  if (!profissional) return;

  profissionalEmEdicaoId = id;
  document.getElementById('p-nome').value = profissional.nome || '';
  document.getElementById('p-cpf').value = formatarCpf(profissional.cpf || '');
  document.getElementById('p-registro').value = profissional.registroProfissional || '';
  definirSelect('p-conselho', profissional.conselho);
  definirSelect('p-uf', profissional.ufRegistro || 'PE');
  document.getElementById('p-telefone').value = profissional.telefone || '';
  document.getElementById('p-email').value = profissional.email || '';
  document.getElementById('p-senha').value = '';
  marcarOpcoes('p-especialidades', profissional.especialidadeIds || []);
  marcarOpcoes('p-clinicas', profissional.clinicaIds || []);

  const ajuda = document.getElementById('ajuda-p-senha');
  const temLogin = Boolean(profissional.uid);
  document.getElementById('p-cpf').disabled = true;
  document.getElementById('p-email').disabled = temLogin;
  document.getElementById('grupo-p-senha').style.display = temLogin ? 'none' : 'block';
  document.querySelector('label[for="p-senha"]').textContent = 'Senha de acesso (cria o login)';
  ajuda.style.display = temLogin ? 'none' : 'block';
  ajuda.textContent = 'Este profissional ainda nao tem login. Informe o e-mail e uma senha para criar o acesso.';

  document.getElementById('titulo-form-profissional').textContent = `Editando: ${profissional.nome}`;
  document.getElementById('botao-form-profissional').textContent = 'Salvar alterações';
  document.getElementById('botao-cancelar-edicao-profissional').style.display = 'inline-flex';
  document.getElementById('form-profissional').scrollIntoView({ behavior: 'smooth' });
}

function cancelarEdicaoProfissional() {
  profissionalEmEdicaoId = null;
  document.getElementById('form-profissional').reset();
  document.getElementById('p-cpf').disabled = false;
  document.getElementById('p-email').disabled = false;
  document.getElementById('grupo-p-senha').style.display = 'block';
  document.querySelector('label[for="p-senha"]').textContent = 'Senha de acesso (opcional)';
  document.getElementById('ajuda-p-senha').style.display = 'none';
  document.getElementById('titulo-form-profissional').textContent = 'Novo profissional de saúde';
  document.getElementById('botao-form-profissional').textContent = 'Cadastrar profissional';
  document.getElementById('botao-cancelar-edicao-profissional').style.display = 'none';
  ocultarAlerta(document.getElementById('alerta-profissional'));
}

async function atualizarProfissional(evento) {
  evento.preventDefault();
  const alerta = document.getElementById('alerta-profissional');
  const profissional = profissionais.find((p) => p.id === profissionalEmEdicaoId);
  const criarLogin = !profissional.uid && document.getElementById('p-senha').value !== '';
  const senha = document.getElementById('p-senha').value;
  const email = valor('p-email');

  if (criarLogin && !email) {
    mostrarAlerta(alerta, 'Informe o e-mail do profissional para criar o login.', 'erro');
    return;
  }

  const dados = {
    nome: valor('p-nome'),
    registroProfissional: valor('p-registro'),
    conselho: valor('p-conselho'),
    ufRegistro: valor('p-uf'),
    telefone: valor('p-telefone'),
    especialidadeIds: selecionados('p-especialidades'),
    clinicaIds: selecionados('p-clinicas'),
  };
  if (!profissional.uid) dados.email = email;

  try {
    await api.atualizarProfissional(profissionalEmEdicaoId, dados);

    if (criarLogin) {
      try {
        await api.registrarEquipe({ nome: dados.nome, email, senha, tipoUsuario: 'profissional', profissionalId: profissionalEmEdicaoId });
      } catch (erroLogin) {
        mostrarAlerta(alerta, `Dados salvos, mas o login nao foi criado: ${erroLogin.message}`, 'erro');
        await carregarProfissionais();
        return;
      }
    }

    cancelarEdicaoProfissional();
    mostrarAlerta(alerta, criarLogin ? 'Profissional atualizado e login criado com sucesso.' : 'Profissional atualizado com sucesso.', 'sucesso');
    await carregarProfissionais();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

async function criarProfissional(evento) {
  evento.preventDefault();
  const alerta = document.getElementById('alerta-profissional');
  const senha = document.getElementById('p-senha').value;
  const email = valor('p-email');

  if (senha && !email) {
    mostrarAlerta(alerta, 'Informe o e-mail do profissional para criar o login.', 'erro');
    return;
  }

  try {
    const profissional = await api.criarProfissional({
      nome: valor('p-nome'),
      cpf: valor('p-cpf').replace(/\D/g, ''),
      registroProfissional: valor('p-registro'),
      conselho: valor('p-conselho'),
      ufRegistro: valor('p-uf'),
      telefone: valor('p-telefone'),
      email,
      especialidadeIds: selecionados('p-especialidades'),
      clinicaIds: selecionados('p-clinicas'),
    });

    if (senha) {
      try {
        await api.registrarEquipe({
          nome: valor('p-nome'),
          email,
          senha,
          tipoUsuario: 'profissional',
          profissionalId: profissional.id,
        });
      } catch (erroLogin) {
        mostrarAlerta(alerta, `Profissional cadastrado, mas o login nao foi criado: ${erroLogin.message}`, 'erro');
        document.getElementById('form-profissional').reset();
        await carregarProfissionais();
        return;
      }
    }

    mostrarAlerta(alerta, senha ? 'Profissional e login criados com sucesso.' : 'Profissional cadastrado com sucesso.', 'sucesso');
    document.getElementById('form-profissional').reset();
    await carregarProfissionais();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

async function carregarPacientes() {
  const alerta = document.getElementById('alerta-pacientes');
  ocultarAlerta(alerta);
  const container = document.getElementById('lista-pacientes');

  try {
    pacientes = await api.listarPacientes();
    renderizarPacientes();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

async function excluirPaciente(paciente) {
  const alerta = document.getElementById('alerta-pacientes');
  const aviso = `Excluir ${paciente.nome}? A conta de acesso e o cadastro serao removidos, e as consultas confirmadas futuras serao canceladas. Esta acao nao pode ser desfeita.`;
  if (!confirm(aviso)) return;

  try {
    const resposta = await api.excluirPaciente(paciente.uid);
    if (pacienteEmEdicaoId === paciente.uid) cancelarEdicaoPaciente();
    await Promise.all([carregarPacientes(), carregarAgendamentos()]);
    const cancelados = resposta.agendamentosCancelados
      ? ` ${resposta.agendamentosCancelados} consulta(s) futura(s) cancelada(s).`
      : '';
    mostrarAlerta(alerta, `Paciente excluido com sucesso.${cancelados}`, 'sucesso');
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

function renderizarPacientes() {
  const container = document.getElementById('lista-pacientes');
  if (!pacientes.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhum paciente cadastrado ainda</strong></div>';
    return;
  }
  const exibidos = filtrarPorTexto(pacientes, 'busca-pacientes', (p) => `${p.nome} ${p.email} ${p.cpf}`);
  if (!exibidos.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhum paciente encontrado</strong>Tente outro nome, e-mail ou CPF.</div>';
    return;
  }
  const modelo = document.getElementById('modelo-paciente');
  container.innerHTML = '';
  exibidos.forEach((p) => {
    const item = modelo.content.cloneNode(true);
    item.querySelector('[data-campo="nome"]').textContent = p.nome;
    item.querySelector('[data-campo="detalhes"]').textContent =
      `${p.email} \u2022 ${p.telefone || 'sem telefone'} \u2022 CPF ${formatarCpf(p.cpf)}`;
    item.querySelector('[data-acao="editar"]').addEventListener('click', () => editarPaciente(p.uid));
    item.querySelector('[data-acao="excluir"]').addEventListener('click', () => excluirPaciente(p));
    container.appendChild(item);
  });
}

function editarPaciente(uid) {
  const paciente = pacientes.find((p) => p.uid === uid);
  if (!paciente) return;

  pacienteEmEdicaoId = uid;
  document.getElementById('pa-nome').value = paciente.nome || '';
  document.getElementById('pa-cpf').value = formatarCpf(paciente.cpf);
  document.getElementById('pa-email').value = paciente.email || '';
  document.getElementById('pa-telefone').value = paciente.telefone || '';
  document.getElementById('pa-nascimento').value = paciente.dataNascimento || '';
  document.getElementById('pa-sexo').value = paciente.sexo || '';
  document.getElementById('pa-observacoes').value = paciente.observacoes || '';

  document.getElementById('pa-cpf').disabled = true;
  document.getElementById('pa-email').disabled = true;
  document.getElementById('grupo-pa-senha').style.display = 'none';

  document.getElementById('titulo-form-paciente').textContent = `Editando: ${paciente.nome}`;
  document.getElementById('botao-form-paciente').textContent = 'Salvar alterações';
  document.getElementById('botao-cancelar-edicao-paciente').style.display = 'inline-flex';
  document.getElementById('form-paciente').scrollIntoView({ behavior: 'smooth' });
}

function cancelarEdicaoPaciente() {
  pacienteEmEdicaoId = null;
  document.getElementById('form-paciente').reset();
  document.getElementById('pa-cpf').disabled = false;
  document.getElementById('pa-email').disabled = false;
  document.getElementById('grupo-pa-senha').style.display = 'block';
  document.getElementById('titulo-form-paciente').textContent = 'Novo paciente';
  document.getElementById('botao-form-paciente').textContent = 'Cadastrar paciente';
  document.getElementById('botao-cancelar-edicao-paciente').style.display = 'none';
  ocultarAlerta(document.getElementById('alerta-paciente'));
}

async function salvarPaciente(evento) {
  evento.preventDefault();
  const alerta = document.getElementById('alerta-paciente');

  try {
    if (pacienteEmEdicaoId) {
      await api.atualizarPaciente(pacienteEmEdicaoId, {
        nome: valor('pa-nome'),
        telefone: valor('pa-telefone'),
        dataNascimento: valor('pa-nascimento'),
        sexo: document.getElementById('pa-sexo').value,
        observacoes: valor('pa-observacoes'),
      });
      cancelarEdicaoPaciente();
      mostrarAlerta(alerta, 'Paciente atualizado com sucesso.', 'sucesso');
    } else {
      const senha = document.getElementById('pa-senha').value;
      if (!senha) {
        mostrarAlerta(alerta, 'Informe uma senha provisoria para o paciente.', 'erro');
        return;
      }
      await api.registrarPaciente({
        nome: valor('pa-nome'),
        cpf: valor('pa-cpf').replace(/\D/g, ''),
        email: valor('pa-email'),
        senha,
        telefone: valor('pa-telefone'),
        dataNascimento: valor('pa-nascimento'),
        sexo: document.getElementById('pa-sexo').value,
        observacoes: valor('pa-observacoes'),
      });
      mostrarAlerta(alerta, 'Paciente cadastrado com sucesso.', 'sucesso');
      document.getElementById('form-paciente').reset();
    }
    await carregarPacientes();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

function formatarCpf(cpf) {
  if (!cpf || cpf.length !== 11) return cpf || '-';
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

async function criarAdministrador(evento) {
  evento.preventDefault();
  const alerta = document.getElementById('alerta-administradores');

  try {
    await api.registrarEquipe({
      nome: valor('ad-nome'),
      email: valor('ad-email'),
      senha: document.getElementById('ad-senha').value,
      tipoUsuario: 'administrador',
    });
    mostrarAlerta(alerta, 'Conta de administrador criada com sucesso.', 'sucesso');
    document.getElementById('form-administrador').reset();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

async function carregarAgendamentos() {
  const alerta = document.getElementById('alerta-agendamentos');
  ocultarAlerta(alerta);
  const container = document.getElementById('lista-agendamentos-admin');

  try {
    agendamentos = await api.listarAgendamentos();
    agendamentos.sort((a, b) => b.dataHora.localeCompare(a.dataHora));
    renderizarAgendamentos();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

function descreverAgendamento(a) {
  const profissional = profissionais.find((p) => p.id === a.profissionalId);
  const clinica = clinicas.find((c) => c.id === a.clinicaId);
  const especialidade = especialidades.find((e) => e.id === a.especialidadeId);
  return {
    paciente: a.pacienteNome || 'Paciente',
    detalhes: [
      profissional ? profissional.nome : 'Profissional',
      especialidade ? especialidade.nome : null,
      clinica ? clinica.nome : 'Clinica',
      formatarDataHora(a.dataHora),
    ].filter(Boolean).join(' \u2022 '),
  };
}

function renderizarAgendamentos() {
  const container = document.getElementById('lista-agendamentos-admin');
  if (!agendamentos.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhum agendamento ainda</strong></div>';
    return;
  }
  const mostrarAntigos = document.getElementById('mostrar-agendamentos-antigos').checked;
  const limite = new Date(Date.now() - DIAS_VISIVEIS_APOS_CONSULTA * 24 * 60 * 60 * 1000);
  const recentes = mostrarAntigos ? agendamentos : agendamentos.filter((a) => new Date(a.dataHora) >= limite);
  const ocultos = agendamentos.length - recentes.length;
  document.getElementById('aviso-agendamentos-ocultos').textContent = ocultos
    ? `${ocultos} agendamento(s) com mais de ${DIAS_VISIVEIS_APOS_CONSULTA} dias desde a consulta estao ocultos. Marque "Mostrar agendamentos antigos" para ve-los.`
    : '';

  const exibidos = filtrarPorTexto(recentes, 'busca-agendamentos', (a) => {
    const { paciente, detalhes } = descreverAgendamento(a);
    return `${paciente} ${detalhes}`;
  });
  if (!exibidos.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhum agendamento encontrado</strong>Tente outro termo de busca ou marque "Mostrar agendamentos antigos".</div>';
    return;
  }
  const modelo = document.getElementById('modelo-agendamento-admin');
  container.innerHTML = '';
  exibidos.forEach((a) => {
    const item = modelo.content.cloneNode(true);
    const { paciente, detalhes } = descreverAgendamento(a);
    item.querySelector('[data-campo="paciente"]').textContent = paciente;
    item.querySelector('[data-campo="detalhes"]').textContent = detalhes;
    const selo = item.querySelector('[data-campo="selo"]');
    selo.textContent = a.status === 'confirmado' ? 'Confirmado' : 'Cancelado';
    selo.classList.add(a.status === 'confirmado' ? 'selo-confirmado' : 'selo-cancelado');
    const botao = item.querySelector('[data-acao="cancelar"]');
    if (a.podeCancelar) botao.addEventListener('click', () => cancelarAgendamentoAdmin(a.id));
    else botao.remove();
    container.appendChild(item);
  });
}

async function cancelarAgendamentoAdmin(id) {
  const alerta = document.getElementById('alerta-agendamentos');
  if (!confirm('Cancelar este agendamento? O horario volta a ficar disponivel.')) return;
  try {
    await api.cancelarAgendamento(id);
    await carregarAgendamentos();
    mostrarAlerta(alerta, 'Agendamento cancelado.', 'sucesso');
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

function valor(id) {
  return document.getElementById(id).value.trim();
}

function selecionados(id) {
  return Array.from(document.getElementById(id).selectedOptions).map((o) => o.value);
}

function atualizarSelectMultiplo(id, itens) {
  const select = document.getElementById(id);
  select.innerHTML = '';
  itens.filter((i) => i.ativo !== false).forEach((i) => select.append(new Option(i.nome, i.id)));
}

async function remover(funcaoApi, id, recarregar, mensagemConfirmacao = 'Confirma esta acao?') {
  if (!confirm(mensagemConfirmacao)) return;
  try {
    await funcaoApi(id);
    await recarregar();
  } catch (erro) {
    alert(erro.message);
  }
}

async function ativar(funcaoApi, id, recarregar) {
  try {
    await funcaoApi(id);
    await recarregar();
  } catch (erro) {
    alert(erro.message);
  }
}

function configurarBotaoStatus(item, ativo, { onDesativar, onAtivar }) {
  const botao = item.querySelector('[data-acao="alternar-status"]');
  if (ativo === false) {
    botao.textContent = 'Ativar';
    botao.classList.remove('btn-secundario');
    botao.classList.add('btn-primario');
    botao.addEventListener('click', onAtivar);
  } else {
    botao.textContent = 'Desativar';
    botao.addEventListener('click', onDesativar);
  }
}

function nomeDoProfissional(id) {
  return profissionais.find((p) => p.id === id)?.nome || 'Profissional removido';
}

async function carregarHorarios() {
  const alerta = document.getElementById('alerta-horarios');
  try {
    const [disponiveis, reservados] = await Promise.all([
      api.listarDisponibilidades({ status: 'disponivel' }),
      api.listarDisponibilidades({ status: 'reservado' }),
    ]);
    horarios = [...disponiveis, ...reservados].sort((a, b) => `${a.data}${a.horaInicio}`.localeCompare(`${b.data}${b.horaInicio}`));
    atualizarFiltroProfissionaisDosHorarios();
    renderizarHorarios();
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}

function atualizarFiltroProfissionaisDosHorarios() {
  const select = document.getElementById('filtro-horarios-profissional');
  const valorAtual = select.value;
  const idsComHorario = new Set(horarios.map((h) => h.profissionalId));

  select.length = 2;
  profissionais
    .filter((p) => idsComHorario.has(p.id))
    .forEach((p) => select.append(new Option(p.nome, p.id)));
  select.value = Array.from(select.options).some((o) => o.value === valorAtual) ? valorAtual : '';
}

function horariosFiltrados() {
  const filtro = document.getElementById('filtro-horarios-profissional').value;
  if (!filtro) return horarios;
  if (filtro === FILTRO_PROFISSIONAIS_REMOVIDOS) {
    const idsExistentes = new Set(profissionais.map((p) => p.id));
    return horarios.filter((h) => !idsExistentes.has(h.profissionalId));
  }
  return horarios.filter((h) => h.profissionalId === filtro);
}

function renderizarHorarios() {
  const container = document.getElementById('lista-horarios-admin');
  const exibidos = horariosFiltrados();
  idsLivresVisiveis = exibidos.filter((h) => h.status === 'disponivel').map((h) => h.id);
  selecao.reiniciarRegistro();
  selecao.manter(new Set(idsLivresVisiveis));

  if (!exibidos.length) {
    container.innerHTML = '<div class="vazio"><strong>Nenhum horário encontrado</strong>Troque o filtro de profissional para ver outros horários.</div>';
    selecao.sincronizar();
    return;
  }

  container.innerHTML = '';
  renderizarGruposPorDia(container, agruparPorDia(exibidos), criarGrupoDiaAdmin);
  selecao.sincronizar();
}

function criarGrupoDiaAdmin(horariosDoDia, data) {
  const grupo = document.getElementById('modelo-dia-horarios').content.cloneNode(true);
  const detalhes = grupo.querySelector('details');
  const partes = partesDaData(data);
  const disponiveis = horariosDoDia.filter((h) => h.status === 'disponivel');
  const reservados = horariosDoDia.length - disponiveis.length;
  const nomes = [...new Set(horariosDoDia.map((h) => nomeDoProfissional(h.profissionalId)))];

  grupo.querySelector('[data-campo="numero"]').textContent = partes.dia;
  grupo.querySelector('[data-campo="mes"]').textContent = partes.mesAbreviado;
  grupo.querySelector('[data-campo="semana"]').textContent = partes.semana;
  grupo.querySelector('[data-campo="dia"]').textContent = formatarData(data);
  grupo.querySelector('[data-campo="detalhes"]').textContent = nomes.join(', ');

  const seloDisponiveis = grupo.querySelector('[data-campo="disponiveis"]');
  const seloReservados = grupo.querySelector('[data-campo="reservados"]');
  if (disponiveis.length) seloDisponiveis.textContent = textoContagem(disponiveis.length, 'disponível', 'disponíveis');
  else seloDisponiveis.remove();
  if (reservados) seloReservados.textContent = textoContagem(reservados, 'reservado', 'reservados');
  else seloReservados.remove();

  const lista = grupo.querySelector('[data-campo="horarios"]');
  horariosDoDia.forEach((horario) => lista.appendChild(criarChipHorarioAdmin(horario)));

  const caixaDia = grupo.querySelector('[data-acao="selecionar-dia"]');
  if (disponiveis.length) selecao.registrarGrupo(caixaDia, disponiveis.map((h) => h.id));
  else caixaDia.closest('label').remove();

  detalhes.open = diasAbertosHorarios.has(data);
  detalhes.addEventListener('toggle', () => {
    if (detalhes.open) diasAbertosHorarios.add(data);
    else diasAbertosHorarios.delete(data);
  });
  return grupo;
}

function criarChipHorarioAdmin(horario) {
  const chip = document.getElementById('modelo-horario-chip').content.cloneNode(true);
  const elemento = chip.querySelector('.horario-chip');
  const caixa = chip.querySelector('[data-acao="selecionar"]');
  const texto = chip.querySelector('[data-campo="hora"]');

  texto.textContent = `${horario.horaInicio} - ${horario.horaFim}`;
  const nome = document.createElement('span');
  nome.className = 'horario-chip-profissional';
  nome.textContent = `· ${nomeDoProfissional(horario.profissionalId)}`;
  texto.after(nome);

  if (horario.status === 'reservado') {
    elemento.classList.add('horario-chip-reservado');
    elemento.title = 'Reservado por um paciente';
    caixa.remove();
  } else {
    selecao.registrarCaixa(horario.id, caixa);
  }
  return chip;
}

async function excluirHorariosSelecionados(ids) {
  const alerta = document.getElementById('alerta-horarios');
  ocultarAlerta(alerta);
  if (!ids.length || !confirm(mensagemConfirmacaoExclusao(ids.length))) return;

  try {
    const resposta = await api.removerDisponibilidadesEmLote({ ids });
    selecao.limpar();
    await carregarHorarios();
    mostrarAlerta(alerta, resposta.mensagem, 'sucesso');
  } catch (erro) {
    mostrarAlerta(alerta, erro.message, 'erro');
  }
}
