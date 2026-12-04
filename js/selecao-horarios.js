export function criarSelecao() {
  const marcados = new Set();
  const caixas = new Map();
  const grupos = [];
  let ouvinte = () => {};

  function sincronizar() {
    caixas.forEach((input, id) => {
      input.checked = marcados.has(id);
    });
    grupos.forEach(({ input, ids }) => {
      const quantidade = ids.filter((id) => marcados.has(id)).length;
      input.checked = quantidade > 0 && quantidade === ids.length;
      input.indeterminate = quantidade > 0 && quantidade < ids.length;
    });
    ouvinte(marcados.size);
  }

  return {
    marcados,
    sincronizar,
    aoMudar(funcao) {
      ouvinte = funcao;
    },
    reiniciarRegistro() {
      caixas.clear();
      grupos.length = 0;
    },
    registrarCaixa(id, input) {
      caixas.set(id, input);
      input.addEventListener('change', () => {
        if (input.checked) marcados.add(id);
        else marcados.delete(id);
        sincronizar();
      });
    },
    registrarGrupo(input, ids) {
      grupos.push({ input, ids });
      input.addEventListener('change', () => {
        ids.forEach((id) => (input.checked ? marcados.add(id) : marcados.delete(id)));
        sincronizar();
      });
    },
    marcarTodos(ids, marcar) {
      ids.forEach((id) => (marcar ? marcados.add(id) : marcados.delete(id)));
      sincronizar();
    },
    manter(idsValidos) {
      marcados.forEach((id) => {
        if (!idsValidos.has(id)) marcados.delete(id);
      });
    },
    limpar() {
      marcados.clear();
      sincronizar();
    },
  };
}

// Liga a barra "Selecionar todos / Excluir selecionados" (ids fixos no HTML de cada página).
export function vincularBarra(selecao, { obterIds, aoExcluir }) {
  const barra = document.getElementById('barra-selecao');
  const todos = document.getElementById('selecionar-todos');
  const contador = document.getElementById('contador-selecao');
  const botao = document.getElementById('btn-excluir-selecionados');

  selecao.aoMudar((quantidade) => {
    const total = obterIds().length;
    barra.hidden = total === 0;
    todos.checked = total > 0 && quantidade === total;
    todos.indeterminate = quantidade > 0 && quantidade < total;
    contador.textContent = quantidade
      ? `${quantidade} de ${total} selecionado(s)`
      : `${total} horário(s) livre(s)`;
    botao.disabled = quantidade === 0;
  });

  todos.addEventListener('change', () => selecao.marcarTodos(obterIds(), todos.checked));
  botao.addEventListener('click', () => aoExcluir([...selecao.marcados]));
}

export function mensagemConfirmacaoExclusao(quantidade) {
  return `Excluir ${quantidade} horário(s) selecionado(s)? Esta ação não pode ser desfeita. Horários já reservados nunca são apagados.`;
}
