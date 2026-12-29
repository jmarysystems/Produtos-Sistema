// Produtos: cadastro completo com NCM, CEST, marca, tabela nutricional e imagens.
import { sb, listar, listarTudo, contar, criar, atualizar, excluir, traduzErro } from '../api.js?v=20261228a';
import * as ui from '../ui.js?v=20261217a';

const esc = ui.esc;

// Busca por termos separados por espaço ou % (ex.: coca%kuat, acucar%estrela):
// cada termo precisa aparecer, em qualquer ordem e com ou sem acento.
const VARIANTES = { a:'aáàâãä', e:'eéèêë', i:'iíìîï', o:'oóòôõö', u:'uúùûü', c:'cç', n:'nñ' };
const termosBusca = (t) => String(t || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const padraoTermo = (termo) =>
  [...termo].map((ch) => VARIANTES[ch] ? `[${VARIANTES[ch]}]` : ch).join('');

export async function render(raiz, ctx) {
  ctx.setTitulo('Produtos');

  const podeCriar = ctx.pode('produtos', 'cadastrar');
  const podeEditar = ctx.pode('produtos', 'editar');
  const podeExcluir = ctx.pode('produtos', 'excluir');

  const TAMANHO = 100;

  const [categorias, subcategorias, familias, marcas, totalInicial] = await Promise.all([
    listar('arm_categorias', { ordem: 'descricao' }),
    listar('arm_subcategorias', { ordem: 'descricao' }),
    listarTudo('arm_familias', { ordem: 'descricao' }),
    listarTudo('arm_marcas', { ordem: 'descricao' }),
    contar('produtos'),
  ]);
  const listas = { categorias, subcategorias, familias, marcas };

  const porProduto = {};   // imagens carregadas sob demanda
  let carregados = [];
  let total = totalInicial;
  let termoSku = '';
  let termoEan = '';
  let termoDescricao = '';
  let termoMarca = '';
  let situacao = 'ativo';   // ativo | inativo | todos
  let categoriaFiltro = '';
  let subcategoriaFiltro = '';
  let familiaFiltro = ''; // texto digitado ou escolhido

  function linhaDe(p) {
    const fotos = porProduto[p.id] || [];
    return `
    <tr>
      <td class="foto">${fotos.length
        ? `<img src="${esc(fotos[0].url)}" alt="" class="mini"
             data-zoom="${esc(p.id)}" data-i="0">`
        : '—'}</td>
      <td class="mono">${esc(p.sku)}</td>
      <td class="mono">${esc(p.ean || '—')}</td>
      <td>${esc(p.descricao)}</td>
      <td>${esc(p.unidade)}</td>
      <td>${esc(p.arm_categorias?.descricao || '—')}</td>
      <td>${esc(p.arm_marcas?.descricao || p.marca_fabricante || '—')}</td>
      <td>${esc(p.tipo_produto || 'ÚNICO')}</td>
      <td>${p.ativo === false
        ? ui.badge('inativo', 'vermelho')
        : ui.badge('ativo', 'verde')}</td>
      <td class="acoes">
        ${podeEditar ? `<button type="button" class="botao-pequeno" data-editar="${esc(p.id)}">Editar</button>` : ''}
        ${podeExcluir ? `<button type="button" class="botao-pequeno botao-perigo" data-excluir="${esc(p.id)}">Excluir</button>` : ''}
      </td>
    </tr>`;
  }

  const opcoesFiltro = (itens) => '<option value="">Todas</option>'
    + (itens || []).map((i) => `<option value="${esc(i.id)}">${esc(i.descricao)}</option>`).join('');

  raiz.innerHTML = `
    <style>
      .abas-produtos{display:flex;gap:8px;margin-bottom:12px}
      .aba-produtos{border:0;border-radius:8px;padding:8px 18px;background:#e8edf3;color:#17202a;cursor:pointer;font-weight:600}
      .aba-produtos.ativa{background:#1450c8;color:#fff}
      .oculto{display:none}
    </style>
    <div class="abas-produtos" role="tablist">
      <button type="button" class="aba-produtos ativa" data-aba="basicos" role="tab" aria-selected="true">Dados Básicos</button>
      <button type="button" class="aba-produtos" data-aba="categoria" role="tab" aria-selected="false">Categoria</button>
    </div>
    <div id="painel-categoria" class="oculto">
      <div class="cartao" style="margin-bottom:16px">
        <div class="grade grade-3" style="max-width:1200px">
          <label class="campo"><span>Categoria</span>
            <select id="filtro-categoria">${opcoesFiltro(categorias)}</select></label>
          <label class="campo"><span>Subcategoria</span>
            <select id="filtro-subcategoria">${opcoesFiltro(subcategorias)}</select></label>
          <label class="campo"><span>Família</span>
            <input type="search" id="filtro-familia" list="lista-familias" placeholder="digite ou escolha">
            <datalist id="lista-familias">${(familias || []).map((f) => `<option value="${esc(f.descricao)}"></option>`).join('')}</datalist></label>
        </div>
        <p class="sub" style="margin:8px 2px 0">Estes filtros valem para a tabela da aba Dados Básicos.</p>
      </div>
    </div>
    <div id="painel-basicos">
    <div class="cartao">
      <div class="cartao-topo">
        <h2><span id="total">${total}</span> produto(s)</h2>
        ${podeCriar ? '<button type="button" class="botao-primario" id="novo">Novo produto</button>' : ''}
      </div>
      <div class="grade grade-3">
        <label class="campo"><span>SKU</span>
          <input type="search" id="filtro-sku" placeholder="SKU exato"></label>
        <label class="campo"><span>EAN</span>
          <input type="search" id="filtro-ean" placeholder="EAN exato"></label>
        <label class="campo"><span>Descrição do Produto</span>
          <input type="search" id="filtro-descricao" placeholder="Digite a descrição do produto"></label>
        <label class="campo"><span>Marca</span>
          <input type="search" id="filtro-marca" placeholder="Digite a marca"></label>
        <label class="campo"><span>Situação</span>
          <select id="situacao">
            <option value="ativo" selected>Ativos</option>
            <option value="inativo">Inativos</option>
            <option value="todos">Todos</option>
          </select></label>
      </div>
      <div class="tabela-rolagem"><table id="tabela">
        <thead><tr><th>Foto</th><th>SKU</th><th>EAN</th><th>Descrição</th><th>Un.</th>
          <th>Categoria</th><th>Marca</th><th>Tipo</th><th>Ativo</th><th></th></tr></thead>
        <tbody><tr><td colspan="10" class="carregando">Carregando…</td></tr></tbody>
      </table></div>
      <div class="linha-acoes" style="margin-top:12px;justify-content:center">
        <button type="button" class="botao-pequeno" id="mais" hidden>Carregar mais</button>
      </div>
    </div>
    </div>`;

  const corpoTabela = raiz.querySelector('#tabela tbody');
  const rotuloTotal = raiz.querySelector('#total');
  const botaoMais = raiz.querySelector('#mais');
  const filtroSku = raiz.querySelector('#filtro-sku');
  const filtroEan = raiz.querySelector('#filtro-ean');
  const filtroDescricao = raiz.querySelector('#filtro-descricao');
  const filtroMarca = raiz.querySelector('#filtro-marca');
  const selSituacao = raiz.querySelector('#situacao');
  const selCategoria = raiz.querySelector('#filtro-categoria');
  const selSubcategoria = raiz.querySelector('#filtro-subcategoria');
  const campoFamilia = raiz.querySelector('#filtro-familia');
  for (const b of raiz.querySelectorAll('.aba-produtos')) {
    b.addEventListener('click', () => {
      for (const x of raiz.querySelectorAll('.aba-produtos')) {
        x.classList.toggle('ativa', x === b);
        x.setAttribute('aria-selected', x === b ? 'true' : 'false');
      }
      raiz.querySelector('#painel-basicos').classList.toggle('oculto', b.dataset.aba !== 'basicos');
      raiz.querySelector('#painel-categoria').classList.toggle('oculto', b.dataset.aba !== 'categoria');
    });
  }

  async function carregarImagens(itens) {
    const faltando = itens.map((p) => p.id).filter((id) => !(id in porProduto));
    if (!faltando.length) return;

    const imagens = await listar('produto_imagens', {
      in: ['produto_id', faltando], ordem: 'ordem',
    });
    for (const p of itens) {
      if (!(p.id in porProduto)) porProduto[p.id] = [];
    }
    for (const img of imagens) {
      (porProduto[img.produto_id] = porProduto[img.produto_id] || []).push(img);
    }
  }

  async function desenhar(id) {
    await carregarImagens(carregados);
    if (id !== undefined && id !== buscaId) return;

    corpoTabela.innerHTML = carregados.length
      ? carregados.map(linhaDe).join('')
      : `<tr><td colspan="10" class="vazio">${
        (termoSku || termoEan || termoDescricao || termoMarca) ? 'Nenhum produto encontrado para esse filtro.' : 'Nenhum produto cadastrado.'
      }</td></tr>`;

    rotuloTotal.textContent = total;
    botaoMais.hidden = carregados.length >= total;
    botaoMais.textContent = `Carregar mais (${carregados.length} de ${total})`;

    ligarAcoes();
  }

  let buscaId = 0; // ignora respostas de buscas superadas por outra mais recente
  async function buscar(resetar) {
    const id = ++buscaId;
    if (resetar) carregados = [];

    const opcoes = {
      select: '*, arm_categorias(descricao), arm_marcas(descricao)',
      ordem: 'sku',
      limite: TAMANHO,
      offset: carregados.length,
    };
    opcoes.orGrupos = [];
    const limpar = (t) => t.replace(/[%_,()\\]/g, ' ').trim();
    const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // SKU e EAN separados e exatos: digitar 250 não traz EAN contendo 250.
    if (termoEan) {
      let grupo = `ean.eq.${termoEan}`;
      // EANs secundários: acha o produto pelo EAN adicional exato
      try {
        const { data: secundarios } = await sb.from('produto_eans')
          .select('produto_id').eq('ean', termoEan).limit(100);
        const ids = [...new Set((secundarios || []).map((r) => r.produto_id))];
        if (ids.length) grupo += `,id.in.(${ids.join(',')})`;
      } catch (_) { /* sem EANs secundários, busca segue pelo principal */ }
      opcoes.orGrupos.push(grupo);
    }
    if (termoDescricao) {
      const padroes = termosBusca(termoDescricao).map(padraoTermo);
      if (padroes.length) opcoes.imatch = { descricao: padroes };
    }
    if (termoMarca) {
      for (const t of termosBusca(termoMarca)) {
        const ids = (marcas || [])
          .filter((m) => semAcento(m.descricao || '').toLowerCase().includes(t))
          .map((m) => m.id);
        opcoes.orGrupos.push(ids.length
          ? `marca_id.in.(${ids.join(',')}),marca_fabricante.imatch.${padraoTermo(t)}`
          : `marca_fabricante.imatch.${padraoTermo(t)}`);
      }
    }
    opcoes.eq = {};
    if (termoSku) opcoes.eq.sku = termoSku;
    if (situacao !== 'todos') opcoes.eq.ativo = situacao === 'ativo';
    if (categoriaFiltro) opcoes.eq.categoria_id = categoriaFiltro;
    if (subcategoriaFiltro) opcoes.eq.subcategoria_id = subcategoriaFiltro;
    if (familiaFiltro) {
      const ids = (familias || [])
        .filter((f) => (f.descricao || '').toLowerCase().includes(familiaFiltro.toLowerCase()))
        .map((f) => f.id);
      opcoes.in = ['familia_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']];
    }

    try {
      corpoTabela.innerHTML = '<tr><td colspan="10" class="carregando">Carregando…</td></tr>';
      const itens = await listar('produtos', opcoes);
      if (id !== buscaId) return;
      carregados = resetar ? itens : carregados.concat(itens);
      const filtrosContagem = {};
      if (opcoes.orGrupos?.length) filtrosContagem.orGrupos = opcoes.orGrupos;
      if (opcoes.imatch) filtrosContagem.imatch = opcoes.imatch;
      filtrosContagem.eq = { ...opcoes.eq };
      if (opcoes.in) filtrosContagem.in = opcoes.in;
      total = await contar('produtos', filtrosContagem);
      if (id !== buscaId) return;
      await desenhar(id);
    } catch (erro) {
      if (id !== buscaId) return;
      corpoTabela.innerHTML = `<tr><td colspan="10" class="vazio">${esc(erro.message)}</td></tr>`;
    }
  }

  botaoMais.addEventListener('click', () => {
    botaoMais.disabled = true;
    buscar(false).finally(() => { botaoMais.disabled = false; });
  });

  selSituacao.addEventListener('change', () => {
    situacao = selSituacao.value;
    buscar(true);
  });

  selCategoria.addEventListener('change', () => { categoriaFiltro = selCategoria.value; buscar(true); });
  selSubcategoria.addEventListener('change', () => { subcategoriaFiltro = selSubcategoria.value; buscar(true); });
  campoFamilia.addEventListener('change', () => { familiaFiltro = campoFamilia.value.trim(); buscar(true); });

  let temporizador = null;
  const aoDigitar = () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      termoSku = filtroSku.value.trim();
      termoEan = filtroEan.value.trim();
      termoDescricao = filtroDescricao.value.trim();
      termoMarca = filtroMarca.value.trim();
      buscar(true);
    }, 350);
  };
  filtroSku.addEventListener('input', aoDigitar);
  filtroEan.addEventListener('input', aoDigitar);
  filtroDescricao.addEventListener('input', aoDigitar);
  filtroMarca.addEventListener('input', aoDigitar);

  function ligarAcoes() {
    for (const b of corpoTabela.querySelectorAll('[data-editar]')) {
      b.addEventListener('click', () => {
        const produto = carregados.find((p) => p.id === b.dataset.editar);
        if (produto) abrirFormulario(produto);
      });
    }
    for (const b of corpoTabela.querySelectorAll('[data-excluir]')) {
      b.addEventListener('click', async () => {
        if (!window.confirm('Excluir este produto?')) return;
        try {
          await excluir('produtos', b.dataset.excluir);
          ui.toast('Produto excluído.');
          ctx.recarregar();
        } catch (erro) { ui.toast(erro.message, 'erro'); }
      });
    }
    for (const img of corpoTabela.querySelectorAll('[data-zoom]')) {
      img.addEventListener('click', () => {
        const lista = porProduto[img.dataset.zoom] || [];
        const i = Number(img.dataset.i) || 0;
        if (lista[i]) window.open(lista[i].url, '_blank');
      });
    }
  }

  // ------------------------------------------------------------------ form
  function opcoes(itens, valor) {
    return (itens || []).map((i) => `<option value="${esc(i.id)}" ${
      i.id === valor ? 'selected' : ''}>${esc(i.descricao)}</option>`).join('');
  }

  function abrirFormulario(registro) {
    const editando = !!registro.id;

    const subCat = registro.categoria_id || '';
    const subs = subcategorias.filter((s) => s.categoria_id === subCat);
    const subSel = registro.subcategoria_id || '';
    const fams = familias.filter((f) => f.subcategoria_id === subSel);

    const { fechar, corpo } = ui.modal({
      titulo: editando ? 'Editar produto' : 'Novo produto',
      largura: '860px',
      corpo: `
        <form id="form">
          <div class="abas">
            <button type="button" class="aba ativa" data-aba="basico">Dados básicos</button>
            <button type="button" class="aba" data-aba="seguranca">QTD Segurança</button>
            <button type="button" class="aba" data-aba="medidas">Medidas</button>
            <button type="button" class="aba" data-aba="eans">EANS</button>
            <button type="button" class="aba" data-aba="tipo-produto">Tipo de Produto</button>
          </div>

          <section data-painel="basico">
          <div class="grade grade-2">
          ${ui.campoTexto('SKU', 'sku', registro.sku, { obrigatorio: true })}
          ${ui.campoTexto('Descrição', 'descricao', registro.descricao, { obrigatorio: true })}
          ${ui.campoTexto('Unidade', 'unidade', registro.unidade || 'UN', { obrigatorio: true })}

          <label class="campo"><span>Categoria</span>
            <select name="categoria_id" data-cat><option value="">—</option>
              ${opcoes(categorias, subCat)}</select></label>
          <label class="campo"><span>Subcategoria</span>
            <select name="subcategoria_id" data-sub><option value="">—</option>
              ${opcoes(subs, subSel)}</select></label>
          <label class="campo"><span>Família</span>
            <select name="familia_id" data-fam><option value="">—</option>
              ${opcoes(fams, registro.familia_id || '')}</select></label>
          <label class="campo"><span>Marca</span>
            <select name="marca_id"><option value="">—</option>
              ${opcoes(marcas, registro.marca_id || '')}</select></label>
          ${ui.campoTexto('Marca/Fabricante', 'marca_fabricante',
            registro.marca_fabricante ?? '', { placeholder: 'ex.: Coca-Cola, Unilever…' })}

          <label class="campo"><span>NCM</span>
            <div class="linha-acoes" style="flex-wrap:nowrap">
              <input name="ncm_codigo" value="${esc(registro.ncm_codigo || '')}" placeholder="ex.: 2203.00.00">
              <button type="button" class="botao-pequeno" id="ver-ncm">Verificar</button>
            </div>
            <small class="sub" id="ncm-info"></small></label>
          <label class="campo"><span>CEST</span>
            <div class="linha-acoes" style="flex-wrap:nowrap">
              <input name="cest_codigo" value="${esc(registro.cest_codigo || '')}" placeholder="ex.: 0100100">
              <button type="button" class="botao-pequeno" id="ver-cest">Verificar</button>
            </div>
            <small class="sub" id="cest-info"></small></label>

          <label class="campo"><span>Ativo</span>
            <input type="checkbox" name="ativo" ${registro.ativo === false ? '' : 'checked'}></label>

          <label class="campo campo-largo"><span>Tabela nutricional</span>
            <textarea name="tabela_nutricional" rows="4"
              placeholder="algumas linhas de texto">${esc(registro.tabela_nutricional || '')}</textarea></label>

          <div class="campo campo-largo">
            <span>Imagens do produto</span>
            <input type="file" id="arquivos" accept="image/*" multiple>
            <div id="miniaturas" class="linha-acoes" style="margin-top:10px"></div>
          </div>

          </div>
          </section>

          <section data-painel="seguranca" hidden>
            <p class="sub">Quantidades por posição na loja — usadas no cálculo do estoque de segurança.</p>
            <div class="grade grade-2">
              ${ui.campoTexto('Gôndola', 'gondola', registro.gondola ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Ponta de Gôndola', 'ponta_gondola', registro.ponta_gondola ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Ponto Extra', 'ponto_extra', registro.ponto_extra ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Geladeira', 'geladeira', registro.geladeira ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Paredão de Entrada', 'paredao_entrada', registro.paredao_entrada ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Depósito', 'deposito', registro.deposito ?? '', { tipo: 'number' })}
            </div>
            <p class="sub" id="total-seguranca"></p>
          </section>

          <section data-painel="medidas" hidden>
            <p class="sub">Informe as medidas na unidade escolhida — o metro quadrado e o
              metro cúbico são calculados automaticamente.</p>
            <div class="grade grade-2">
              <label class="campo"><span>Unidade de Medida</span>
                <select name="unidade_medida" id="unidade-medida">
                  ${['MILIMETRO', 'CENTIMETRO', 'METRO'].map((u) => `<option value="${u}" ${
                    (registro.unidade_medida || 'METRO') === u ? 'selected' : ''}>${
                    u.charAt(0) + u.slice(1).toLowerCase()}</option>`).join('')}
                </select></label>
              ${ui.campoTexto('Largura', 'largura', registro.largura ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Altura', 'altura', registro.altura ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Comprimento', 'comprimento', registro.comprimento ?? '', { tipo: 'number' })}
              <label class="campo"><span>Metro Quadrado (m²)</span>
                <input name="metro_quadrado" readonly value="${registro.metro_quadrado ?? ''}"></label>
              <label class="campo"><span>Metro Cúbico (m³)</span>
                <input name="metro_cubico" readonly value="${registro.metro_cubico ?? ''}"></label>

              ${ui.campoTexto('Quantidade por embalagem', 'quantidade_por_embalagem',
                registro.quantidade_por_embalagem ?? '', { tipo: 'number' })}
              ${ui.campoTexto('Descrição reduzida', 'descricao_reduzida',
                registro.descricao_reduzida ?? '')}
            </div>
          </section>

          <section data-painel="eans" hidden>
            <p class="sub">Um SKU pode ter mais de um EAN. Marque um como principal —
              é ele que aparece na lista e nos outros sistemas.</p>
            <div id="lista-eans"></div>
            <div class="linha-acoes" style="flex-wrap:nowrap;margin-top:10px">
              <input id="novo-ean" placeholder="Digite o novo EAN" style="flex:1"
                autocomplete="off">
              <button type="button" class="botao-pequeno" id="adicionar-ean">Adicionar EAN</button>
            </div>
          </section>

          <section data-painel="tipo-produto" hidden>
            <div class="grade grade-2">
              <label class="campo"><span>Tipo de Produto</span>
                <select name="tipo_produto" id="tipo-produto">
                  ${['ÚNICO', 'PAI', 'FILHO'].map((t) => `<option value="${t}" ${
                    (registro.tipo_produto || 'ÚNICO') === t ? 'selected' : ''}>${t}</option>`).join('')}
                </select></label>
              <label class="campo" id="campo-sku-pai" ${
                registro.tipo_produto === 'FILHO' ? '' : 'hidden'}><span>SKU do Pai</span>
                <input name="sku_pai" value="${esc(registro.sku_pai || '')}"
                  placeholder="Digite o SKU do pai" autocomplete="off"></label>
            </div>
            <div id="filhos-pai" ${registro.tipo_produto === 'PAI' ? '' : 'hidden'}
              style="margin-top:14px"></div>
          </section>

          <div id="aviso-sku" class="campo-largo" hidden
            style="margin-top:14px;padding:12px;border:1px solid #e0a800;border-radius:8px;background:#fff8e1"></div>

          <div class="linha-acoes campo-largo" style="margin-top:14px">
            <button type="submit" class="botao-primario">${editando ? 'Salvar' : 'Cadastrar'}</button>
            <button type="button" id="cancelar">Cancelar</button>
          </div>
        </form>`,
    });

    corpo.querySelector('#cancelar').addEventListener('click', fechar);

    // ------------------------------------------------------ Tipo de Produto
    // SKU do Pai só aparece (e só grava) quando o tipo é FILHO.
    // Quando o tipo é PAI, mostra acima do botão Salvar a tabela dos filhos
    // (SKU, EAN e descrição) gravados com sku_pai = SKU deste produto.
    const selTipoProduto = corpo.querySelector('#tipo-produto');
    const campoSkuPai = corpo.querySelector('#campo-sku-pai');
    const filhosPaiEl = corpo.querySelector('#filhos-pai');
    const campoSku = corpo.querySelector('[name="sku"]');
    let requisicaoFilhos = 0;

    async function carregarFilhos() {
      const requisicao = ++requisicaoFilhos;
      const skuPai = String(campoSku?.value || registro.sku || '').trim();
      if (!skuPai) {
        filhosPaiEl.innerHTML =
          '<p class="vazio">Informe o SKU do pai para ver os filhos.</p>';
        return;
      }
      filhosPaiEl.innerHTML = '<p class="vazio">Carregando filhos…</p>';
      const { data, error } = await sb.from('produtos')
        .select('sku,ean,descricao')
        .eq('tipo_produto', 'FILHO')
        .eq('sku_pai', skuPai)
        .limit(1000);
      if (requisicao !== requisicaoFilhos) return;
      if (error) {
        filhosPaiEl.innerHTML =
          `<p class="vazio">Não foi possível carregar os filhos: ${esc(error.message)}</p>`;
        return;
      }
      const filhos = (data || []).slice().sort((a, b) =>
        String(a.sku).localeCompare(String(b.sku), 'pt-BR', { numeric: true }));
      filhosPaiEl.innerHTML = filhos.length ? `
        <p class="sub" style="margin:0 0 8px"><strong>Filhos (${filhos.length})</strong></p>
        <div class="tabela-rolagem" style="max-height:320px;overflow-y:auto"><table>
          <thead><tr><th>SKU</th><th>EAN</th><th>Descrição do Filho</th></tr></thead>
          <tbody>${filhos.map((filho) => `
            <tr>
              <td class="mono">${esc(filho.sku)}</td>
              <td class="mono">${esc(filho.ean || '—')}</td>
              <td>${esc(filho.descricao)}</td>
            </tr>`).join('')}
          </tbody></table></div>`
        : '<p class="vazio">Nenhum filho cadastrado para este pai.</p>';
    }

    function atualizarTipoProduto() {
      campoSkuPai.hidden = selTipoProduto.value !== 'FILHO';
      filhosPaiEl.hidden = selTipoProduto.value !== 'PAI';
      if (selTipoProduto.value === 'PAI') carregarFilhos();
      else requisicaoFilhos++;
    }
    selTipoProduto.addEventListener('change', atualizarTipoProduto);
    campoSku?.addEventListener('change', () => {
      if (selTipoProduto.value === 'PAI') carregarFilhos();
    });
    atualizarTipoProduto();

    // ------------------------------------------------------------- EANS
    // estado local da aba EANS; grava em produto_eans ao salvar e mantém
    // produtos.ean = EAN principal.
    let eans = [];
    const listaEansEl = corpo.querySelector('#lista-eans');
    const novoEanEl = corpo.querySelector('#novo-ean');

    function desenharEans() {
      listaEansEl.innerHTML = eans.length ? `
        <div class="tabela-rolagem"><table>
          <thead><tr><th>EAN</th><th>Principal</th><th></th></tr></thead>
          <tbody>${eans.map((item, i) => `
            <tr>
              <td class="mono">${esc(item.ean)}</td>
              <td><label><input type="radio" name="ean-principal" value="${i}"
                ${item.principal ? 'checked' : ''}> principal</label></td>
              <td class="acoes"><button type="button" class="botao-pequeno botao-perigo"
                data-excluir-ean="${i}">Excluir</button></td>
            </tr>`).join('')}
          </tbody></table></div>`
        : '<p class="vazio">Nenhum EAN cadastrado. Adicione abaixo.</p>';
      for (const r of listaEansEl.querySelectorAll('[name="ean-principal"]')) {
        r.addEventListener('change', () => {
          eans.forEach((item, i) => { item.principal = i === Number(r.value); });
          desenharEans();
        });
      }
      for (const b of listaEansEl.querySelectorAll('[data-excluir-ean]')) {
        b.addEventListener('click', () => {
          const i = Number(b.dataset.excluirEan);
          if (eans[i].principal) {
            ui.toast('Marque outro EAN como principal antes de excluir este.', 'erro');
            return;
          }
          eans.splice(i, 1);
          desenharEans();
        });
      }
    }

    function adicionarEan(valor) {
      const ean = String(valor || '').trim();
      if (!ean) { ui.toast('Digite o EAN.', 'erro'); return false; }
      if (eans.some((item) => item.ean.toLowerCase() === ean.toLowerCase())) {
        ui.toast('Este EAN já está na lista.', 'erro');
        return false;
      }
      eans.push({ ean, principal: eans.length === 0 });
      desenharEans();
      return true;
    }

    corpo.querySelector('#adicionar-ean').addEventListener('click', () => {
      if (adicionarEan(novoEanEl.value)) novoEanEl.value = '';
      novoEanEl.focus();
    });
    novoEanEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        if (adicionarEan(novoEanEl.value)) novoEanEl.value = '';
      }
    });

    // carrega os EANs gravados; o produtos.ean atual entra como principal
    const eansProntos = (async () => {
      if (editando) {
        const { data, error } = await sb.from('produto_eans')
          .select('id, ean, principal').eq('produto_id', registro.id)
          .order('principal', { ascending: false }).order('ean');
        if (error) throw new Error(traduzErro(error));
        eans = (data || []).map((r) => ({ id: r.id, ean: r.ean, principal: !!r.principal }));
        const atual = String(registro.ean || '').trim();
        if (atual) {
          const achado = eans.find((item) => item.ean === atual);
          if (achado) {
            eans.forEach((item) => { item.principal = item === achado; });
          } else {
            eans.forEach((item) => { item.principal = false; });
            eans.unshift({ ean: atual, principal: true });
          }
        } else if (eans.length && !eans.some((item) => item.principal)) {
          eans[0].principal = true;
        }
      }
      desenharEans();
    })();
    eansProntos.catch((erro) => ui.toast(`EANs não carregaram: ${erro.message}`, 'erro'));

    async function gravarEans(produtoId) {
      const { data: existentes, error } = await sb.from('produto_eans')
        .select('id, ean, principal').eq('produto_id', produtoId);
      if (error) throw new Error(traduzErro(error));
      const manter = new Set(eans.map((item) => item.ean));
      for (const row of existentes || []) {
        if (!manter.has(row.ean)) {
          const { error: e } = await sb.from('produto_eans').delete().eq('id', row.id);
          if (e) throw new Error(traduzErro(e));
        }
      }
      for (const item of eans) {
        const row = (existentes || []).find((r) => r.ean === item.ean);
        if (row) {
          if (!!row.principal !== !!item.principal) {
            const { error: e } = await sb.from('produto_eans')
              .update({ principal: !!item.principal }).eq('id', row.id);
            if (e) throw new Error(traduzErro(e));
          }
        } else {
          const { error: e } = await sb.from('produto_eans')
            .insert({ produto_id: produtoId, ean: item.ean, principal: !!item.principal });
          if (e) throw new Error(traduzErro(e));
        }
      }
    }

    // ------------------------------------------- SKU já existente (novo)
    const avisoSkuEl = corpo.querySelector('#aviso-sku');
    async function produtoDoSku(sku) {
      const { data, error } = await sb.from('produtos')
        .select('id, sku, ean, descricao').eq('sku', sku).maybeSingle();
      if (error) throw new Error(traduzErro(error));
      return data;
    }

    function mostrarAvisoSku(existente) {
      avisoSkuEl.hidden = false;
      avisoSkuEl.innerHTML = `
        <strong>Este SKU já existe:</strong> ${esc(existente.sku)} — ${esc(existente.descricao)}
        <div class="linha-acoes" style="margin-top:10px">
          <button type="button" class="botao-pequeno" id="ean-no-existente">
            Adicionar o EAN a este SKU</button>
          <button type="button" class="botao-pequeno" id="fechar-aviso-sku">Continuar editando</button>
        </div>
        <p class="sub" style="margin:8px 0 0">O EAN vem da aba EANS. Para cadastrar
          outro produto, troque o SKU.</p>`;
      avisoSkuEl.querySelector('#fechar-aviso-sku')
        .addEventListener('click', () => { avisoSkuEl.hidden = true; });
      avisoSkuEl.querySelector('#ean-no-existente')
        .addEventListener('click', async () => {
          // aceita também o EAN ainda digitado no campo, sem clicar Adicionar
          if (novoEanEl.value.trim()) {
            if (!adicionarEan(novoEanEl.value)) return;
            novoEanEl.value = '';
          }
          if (!eans.length) {
            ui.toast('Digite o EAN na aba EANS primeiro.', 'erro');
            corpo.querySelector('[data-aba="eans"]').click();
            novoEanEl.focus();
            return;
          }
          try {
            const { data: jaTem, error } = await sb.from('produto_eans')
              .select('ean').eq('produto_id', existente.id);
            if (error) throw new Error(traduzErro(error));
            const conhecidos = new Set((jaTem || []).map((r) => r.ean));
            if (existente.ean) conhecidos.add(String(existente.ean));
            const novos = eans.filter((item) => !conhecidos.has(item.ean));
            if (!novos.length) {
              ui.toast('Este EAN já está cadastrado neste SKU.', 'erro');
              return;
            }
            const semPrincipal = !existente.ean
              && !(jaTem || []).length;
            for (const [i, item] of novos.entries()) {
              const principal = semPrincipal && i === 0;
              const { error: e } = await sb.from('produto_eans').insert({
                produto_id: existente.id, ean: item.ean, principal,
              });
              if (e) throw new Error(traduzErro(e));
              if (principal) {
                await atualizar('produtos', existente.id, { ean: item.ean });
              }
            }
            fechar();
            ui.toast(`EAN adicionado ao SKU ${existente.sku} — ${existente.descricao}.`);
            ctx.recarregar();
          } catch (erro) { ui.toast(erro.message, 'erro'); }
        });
    }

    if (!editando) {
      corpo.querySelector('[name="sku"]').addEventListener('change', async (ev) => {
        const sku = ev.target.value.trim();
        if (!sku) { avisoSkuEl.hidden = true; return; }
        try {
          const existente = await produtoDoSku(sku);
          if (existente) mostrarAvisoSku(existente);
          else avisoSkuEl.hidden = true;
        } catch (_) { /* a conferência se repete ao salvar */ }
      });
    }


    // abas
    for (const aba of corpo.querySelectorAll('.aba')) {
      aba.addEventListener('click', () => {
        for (const a of corpo.querySelectorAll('.aba')) a.classList.toggle('ativa', a === aba);
        for (const p of corpo.querySelectorAll('[data-painel]')) {
          p.hidden = p.dataset.painel !== aba.dataset.aba;
        }
      });
    }

    // medidas: converte para metro e calcula m² e m³
    const FATOR = { MILIMETRO: 0.001, CENTIMETRO: 0.01, METRO: 1 };
    function calcularMedidas() {
      const unidade = corpo.querySelector('#unidade-medida')?.value || 'METRO';
      const fator = FATOR[unidade] || 1;
      const valor = (campo) => Number(corpo.querySelector(`[name="${campo}"]`)?.value) || 0;

      const largura = valor('largura') * fator;
      const altura = valor('altura') * fator;
      const comprimento = valor('comprimento') * fator;

      const m2 = largura && comprimento ? largura * comprimento : 0;
      const m3 = largura && altura && comprimento ? largura * altura * comprimento : 0;

      const campoM2 = corpo.querySelector('[name="metro_quadrado"]');
      const campoM3 = corpo.querySelector('[name="metro_cubico"]');
      if (campoM2) campoM2.value = m2 ? m2.toFixed(4) : '';
      if (campoM3) campoM3.value = m3 ? m3.toFixed(4) : '';
    }

    for (const campo of ['largura', 'altura', 'comprimento', 'unidade-medida']) {
      corpo.querySelector(`[name="${campo}"]`)?.addEventListener('input', calcularMedidas);
      corpo.querySelector(`#${campo}`)?.addEventListener('change', calcularMedidas);
    }
    calcularMedidas();

    // total das posições
    const camposPosicao = ['gondola', 'ponta_gondola', 'ponto_extra', 'geladeira',
      'paredao_entrada', 'deposito'];
    const totalEl = corpo.querySelector('#total-seguranca');
    function atualizarTotal() {
      const total = camposPosicao.reduce((s, campo) => {
        const el = corpo.querySelector(`[name="${campo}"]`);
        return s + (Number(el?.value) || 0);
      }, 0);
      if (totalEl) totalEl.textContent = `Total das posições: ${total}`;
    }
    for (const campo of camposPosicao) {
      corpo.querySelector(`[name="${campo}"]`)?.addEventListener('input', atualizarTotal);
    }
    atualizarTotal();

    // cascata categoria -> subcategoria -> família
    const selCat = corpo.querySelector('[data-cat]');
    const selSub = corpo.querySelector('[data-sub]');
    const selFam = corpo.querySelector('[data-fam]');
    const preencher = (sel, itens) => {
      sel.innerHTML = '<option value="">—</option>'
        + opcoes(itens, '');
    };
    selCat.addEventListener('change', () => {
      preencher(selSub, subcategorias.filter((s) => s.categoria_id === selCat.value));
      preencher(selFam, []);
    });
    selSub.addEventListener('change', () => {
      preencher(selFam, familias.filter((f) => f.subcategoria_id === selSub.value));
    });

    // NCM / CEST
    async function verificarNcm() {
      const codigo = corpo.querySelector('[name="ncm_codigo"]').value.trim();
      const info = corpo.querySelector('#ncm-info');
      if (!codigo) { info.textContent = ''; return; }
      const { data } = await sb.from('ncm').select('codigo,descricao')
        .or(`codigo.eq.${codigo},codigo.eq.${codigo.padEnd(8, '0')}`).limit(1);
      info.textContent = data && data.length
        ? `${data[0].codigo} — ${data[0].descricao}`
        : 'NCM não encontrado na tabela.';
      info.style.color = data && data.length ? '' : '#8c1d18';
    }

    async function verificarCest() {
      const codigo = corpo.querySelector('[name="cest_codigo"]').value.trim();
      const info = corpo.querySelector('#cest-info');
      if (!codigo) { info.textContent = ''; return; }
      const { data } = await sb.from('cest').select('cest,descricao')
        .eq('cest', codigo).order('data_inicio', { ascending: false }).limit(1);
      info.textContent = data && data.length
        ? `${data[0].cest} — ${data[0].descricao}`
        : 'CEST não encontrado na tabela.';
      info.style.color = data && data.length ? '' : '#8c1d18';
    }

    corpo.querySelector('#ver-ncm').addEventListener('click', verificarNcm);
    corpo.querySelector('#ver-cest').addEventListener('click', verificarCest);

    // imagens existentes
    const miniaturas = corpo.querySelector('#miniaturas');
    const remover = [];

    async function carregarImagensDoProduto(produtoId) {
      if (!produtoId) return;
      const { data } = await sb.from('produto_imagens')
        .select('*').eq('produto_id', produtoId).order('ordem');
      miniaturas.innerHTML = (data || []).map((img) => `
        <span style="position:relative;display:inline-block">
          <img src="${esc(img.url)}" alt="" class="mini"
               data-z="${esc(img.url)}"
               style="width:84px;height:84px;object-fit:cover;border-radius:8px;border:1px solid #cfd6df">
          <button type="button" data-apagar="${esc(img.id)}" data-caminho="${esc(img.caminho)}"
            style="position:absolute;top:-6px;right:-6px;border:none;background:#c62828;color:#fff;border-radius:50%;width:20px;height:20px;cursor:pointer">×</button>
        </span>`).join('');

      for (const im of miniaturas.querySelectorAll('[data-z]')) {
        im.addEventListener('click', () => {
          const lista = (data || []).map((x) => ({ url: x.url }));
          abrirZoom(lista, lista.findIndex((x) => x.url === im.dataset.z));
        });
      }

      for (const b of miniaturas.querySelectorAll('[data-apagar]')) {
        b.addEventListener('click', () => {
          remover.push({ id: b.dataset.apagar, caminho: b.dataset.caminho });
          b.parentElement.remove();
        });
      }
    }

    if (editando) carregarImagensDoProduto(registro.id);

    corpo.querySelector('#form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try { await eansProntos; } catch (erro) {
        ui.toast(`EANs não carregaram: ${erro.message}`, 'erro');
        return;
      }
      const d = ui.dadosDoForm(ev.target);
      // EAN ainda digitado no campo da aba EANS entra na lista ao salvar
      if (novoEanEl.value.trim()) {
        if (!adicionarEan(novoEanEl.value)) return;
        novoEanEl.value = '';
      }
      const principal = eans.find((item) => item.principal) || eans[0] || null;
      const tipoProduto = d.tipo_produto || 'ÚNICO';
      const skuPai = tipoProduto === 'FILHO' ? String(d.sku_pai || '').trim() : null;
      if (tipoProduto === 'FILHO' && !skuPai) {
        ui.toast('Informe o SKU do Pai.', 'erro');
        corpo.querySelector('[data-aba="tipo-produto"]').click();
        corpo.querySelector('[name="sku_pai"]').focus();
        return;
      }
      if (tipoProduto === 'FILHO' && skuPai === String(d.sku || '').trim()) {
        ui.toast('O SKU do Pai não pode ser o próprio SKU.', 'erro');
        corpo.querySelector('[data-aba="tipo-produto"]').click();
        corpo.querySelector('[name="sku_pai"]').focus();
        return;
      }
      const valores = {
        sku: d.sku,
        ean: principal ? principal.ean : null,
        descricao: d.descricao,
        unidade: d.unidade || 'UN',
        categoria_id: d.categoria_id || null,
        subcategoria_id: d.subcategoria_id || null,
        familia_id: d.familia_id || null,
        marca_id: d.marca_id || null,
        marca_fabricante: d.marca_fabricante || null,
        ncm_codigo: d.ncm_codigo || null,
        cest_codigo: d.cest_codigo || null,
        quantidade_por_embalagem: d.quantidade_por_embalagem ? Number(d.quantidade_por_embalagem) : null,
        tabela_nutricional: d.tabela_nutricional || null,
        ativo: !!corpo.querySelector('[name="ativo"]').checked,
        gondola: d.gondola ? Number(d.gondola) : null,
        ponta_gondola: d.ponta_gondola ? Number(d.ponta_gondola) : null,
        ponto_extra: d.ponto_extra ? Number(d.ponto_extra) : null,
        geladeira: d.geladeira ? Number(d.geladeira) : null,
        paredao_entrada: d.paredao_entrada ? Number(d.paredao_entrada) : null,
        deposito: d.deposito ? Number(d.deposito) : null,
        unidade_medida: d.unidade_medida || 'METRO',
        largura: d.largura ? Number(d.largura) : null,
        altura: d.altura ? Number(d.altura) : null,
        comprimento: d.comprimento ? Number(d.comprimento) : null,
        metro_quadrado: d.metro_quadrado ? Number(d.metro_quadrado) : null,
        metro_cubico: d.metro_cubico ? Number(d.metro_cubico) : null,
        descricao_reduzida: d.descricao_reduzida || null,
        tipo_produto: tipoProduto,
        sku_pai: skuPai,
      };

      const botao = ev.target.querySelector('button[type="submit"]');
      botao.disabled = true;
      botao.textContent = 'Salvando…';

      try {
        if (!editando) {
          const existente = await produtoDoSku(valores.sku);
          if (existente) {
            mostrarAvisoSku(existente);
            avisoSkuEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            botao.disabled = false;
            botao.textContent = 'Cadastrar';
            return;
          }
        }
        let produto;
        if (editando) produto = await atualizar('produtos', registro.id, valores);
        else produto = await criar('produtos', { ...valores, origem: 'cadastro' });
        await gravarEans(produto.id);

        for (const item of remover) {
          await sb.storage.from('produtos').remove([item.caminho]);
          await sb.from('produto_imagens').delete().eq('id', item.id);
        }

        const arquivos = corpo.querySelector('#arquivos').files;
        for (const arquivo of Array.from(arquivos)) {
          const caminho = `${produto.id}/${Date.now()}_${arquivo.name.replace(/[^\w.\-]/g, '_')}`;
          const { error: erroUpload } = await sb.storage.from('produtos').upload(caminho, arquivo);
          if (erroUpload) { ui.toast(traduzErro(erroUpload), 'erro'); continue; }
          const { data: pub } = sb.storage.from('produtos').getPublicUrl(caminho);
          await sb.from('produto_imagens').insert({
            produto_id: produto.id, caminho, url: pub.publicUrl,
          });
        }

        fechar();
        ui.toast(editando ? 'Produto atualizado.' : 'Produto cadastrado.');
        ctx.recarregar();
      } catch (erro) {
        ui.toast(erro.message, 'erro');
        botao.disabled = false;
        botao.textContent = editando ? 'Salvar' : 'Cadastrar';
      }
    });
  }

  for (const img of raiz.querySelectorAll('[data-zoom]')) {
    img.addEventListener('click', () => {
      abrirZoom(porProduto[img.dataset.zoom] || [], Number(img.dataset.i) || 0);
    });
  }

  raiz.querySelector('#novo')?.addEventListener('click', () => abrirFormulario({}));
  buscar(true);
  for (const b of raiz.querySelectorAll('[data-excluir]')) {
    b.addEventListener('click', async () => {
      if (!window.confirm('Excluir este produto?')) return;
      try {
        await excluir('produtos', b.dataset.excluir);
        ui.toast('Produto excluído.');
        ctx.recarregar();
      } catch (erro) { ui.toast(erro.message, 'erro'); }
    });
  }
}

// ------------------------------------------------------------------ zoom
function abrirZoom(imagens, indice = 0) {
  const lista = (imagens || []).filter((i) => i && i.url);
  if (!lista.length) return;

  let atual = Math.min(Math.max(indice, 0), lista.length - 1);

  const overlay = document.createElement('div');
  overlay.className = 'zoom-overlay';
  overlay.innerHTML = `
    <button type="button" class="zoom-fechar" aria-label="Fechar">&times;</button>
    ${lista.length > 1 ? '<button type="button" class="zoom-nav zoom-ant" aria-label="Anterior">‹</button>' : ''}
    <img class="zoom-img" src="${esc(lista[atual].url)}" alt="">
    ${lista.length > 1 ? '<button type="button" class="zoom-nav zoom-prox" aria-label="Próxima">›</button>' : ''}
    ${lista.length > 1 ? `<span class="zoom-conta">${atual + 1} / ${lista.length}</span>` : ''}`;

  document.body.appendChild(overlay);

  const img = overlay.querySelector('.zoom-img');
  const conta = overlay.querySelector('.zoom-conta');

  const mostrar = (i) => {
    atual = (i + lista.length) % lista.length;
    img.src = lista[atual].url;
    if (conta) conta.textContent = `${atual + 1} / ${lista.length}`;
  };

  const fechar = () => {
    overlay.remove();
    document.removeEventListener('keydown', teclado);
  };

  const teclado = (ev) => {
    if (ev.key === 'Escape') fechar();
    if (ev.key === 'ArrowLeft' && lista.length > 1) mostrar(atual - 1);
    if (ev.key === 'ArrowRight' && lista.length > 1) mostrar(atual + 1);
  };

  overlay.querySelector('.zoom-fechar').addEventListener('click', fechar);
  overlay.addEventListener('click', (ev) => { if (ev.target === overlay) fechar(); });
  overlay.querySelector('.zoom-ant')?.addEventListener('click', () => mostrar(atual - 1));
  overlay.querySelector('.zoom-prox')?.addEventListener('click', () => mostrar(atual + 1));
  document.addEventListener('keydown', teclado);
}
