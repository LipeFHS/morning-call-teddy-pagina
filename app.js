/*
 * Página do Morning Call Teddy e desenho do card.
 *
 * Na página: lê ultimo.json (gerado por scripts/montar-pagina.js), mostra a
 * última abertura e o último fechamento, copia o texto, desenha o card em um
 * canvas (1080 x 1350) e usa o compartilhamento do celular quando existe.
 * Confere se há texto novo a cada 5 minutos e quando a aba volta a ficar visível.
 *
 * No modo card (window.CARD_EDICAO definido por scripts/gerar-card.js): só
 * desenha o card e escreve o PNG em <pre id="png"> para o Chrome sem janela.
 *
 * As funções puras do início também rodam no Node (tests/pagina.test.js).
 */
(function () {
  'use strict';

  const FUSO = 'America/Sao_Paulo';
  const INTERVALO_MS = 5 * 60 * 1000;
  const CORES = {
    laranja: '#EB6625',
    preto: '#0A0A0C',
    creme: '#F3EFE9',
    branco: '#FFFFFF',
    apagado: '#A39C94',
    linha: '#2B2826',
    cartao: '#18161A',
    alta: '#41D18A',
    queda: '#FF6E61',
  };

  // ------------------------------------------------------- funções puras

  function escaparHtml(s) {
    const mapa = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s).replace(/[&<>"']/g, (c) => mapa[c]);
  }

  /** Mostra o *negrito* do WhatsApp como negrito, depois de escapar o HTML. */
  function whatsappParaHtml(texto) {
    return escaparHtml(texto).replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');
  }

  function hojeSP(agora) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(agora || new Date());
  }

  /** "01/12 às 08:12" no fuso de São Paulo. */
  function quandoSP(iso) {
    const d = new Date(iso);
    const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' }).format(d);
    const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    return `${dia} às ${hora}`;
  }

  function nomeArquivo(edicao) {
    return `morning-call-${edicao.modo}-${edicao.data}.png`;
  }

  /** Quebra o texto em linhas que cabem em `largura`, usando a medida do canvas. */
  function quebrarLinhas(texto, largura, medir) {
    const linhas = [];
    let atual = '';
    for (const p of String(texto).split(/\s+/).filter(Boolean)) {
      const tentativa = atual ? `${atual} ${p}` : p;
      if (!atual || medir(tentativa) <= largura) atual = tentativa;
      else {
        linhas.push(atual);
        atual = p;
      }
    }
    if (atual) linhas.push(atual);
    return linhas;
  }

  /**
   * Até `max` linhas; se sobrar texto, a última termina em reticências
   * cortando palavras até caber. Nunca devolve linha mais larga que `largura`.
   */
  function linhasComLimite(texto, largura, medir, max) {
    const linhas = quebrarLinhas(texto, largura, medir);
    if (linhas.length <= max) return linhas;
    const visiveis = linhas.slice(0, max);
    visiveis[max - 1] = reticencias(visiveis[max - 1], largura, medir);
    return visiveis;
  }

  const CONECTIVO_FINAL = /\s+(?:e|ou|de|do|da|dos|das|no|na|nos|nas|em|o|a|os|as|ao|com|para)$/i;

  /** Corta palavras até caber com "…", sem terminar em conectivo nem pontuação. */
  function reticencias(linha, largura, medir) {
    let u = linha;
    while (u.includes(' ') && medir(`${u}…`) > largura) u = u.slice(0, u.lastIndexOf(' '));
    while (u.includes(' ') && CONECTIVO_FINAL.test(u)) u = u.replace(CONECTIVO_FINAL, '');
    return `${u.replace(/[,;:.]$/, '')}…`;
  }

  /**
   * Como linhasComLimite, mas a primeira linha tem largura `larg1` (depois de um
   * rótulo) e as seguintes `larg2`.
   */
  function quebrarComRecuo(texto, larg1, larg2, medir, max) {
    const linhas = [];
    let atual = '';
    for (const p of String(texto).split(/\s+/).filter(Boolean)) {
      const limite = linhas.length === 0 ? larg1 : larg2;
      const tentativa = atual ? `${atual} ${p}` : p;
      if (!atual || medir(tentativa) <= limite) atual = tentativa;
      else {
        linhas.push(atual);
        atual = p;
      }
    }
    if (atual) linhas.push(atual);
    if (linhas.length <= max) return linhas;
    const visiveis = linhas.slice(0, max);
    visiveis[max - 1] = reticencias(visiveis[max - 1], max === 1 ? larg1 : larg2, medir);
    return visiveis;
  }

  /** Edições em ordem: a publicada por último primeiro. */
  function ordenarEdicoes(ultimo) {
    return ['abertura', 'fechamento']
      .map((m) => ultimo && ultimo[m])
      .filter(Boolean)
      .sort((a, b) => (b.data + b.publicado_em).localeCompare(a.data + a.publicado_em));
  }

  /** Aviso para quem vai enviar quando o texto não é de hoje. */
  function alertaDeData(edicao, hoje) {
    if (edicao.data === hoje) return '';
    const resto = edicao.modo === 'fechamento'
      ? 'O fechamento de hoje sai no fim do dia.'
      : 'A abertura de hoje ainda não foi publicada.';
    return `Atenção: este texto é de ${edicao.data_br}. ${resto}`;
  }

  /** Primeira letra maiúscula, sem mexer no resto (subtítulo do card). */
  function capitalizar(texto) {
    const t = String(texto || '');
    return t ? t[0].toLocaleUpperCase('pt-BR') + t.slice(1) : t;
  }

  /** Cor da variação: bolsa em verde ou vermelho; câmbio e referência neutros. */
  function corDaVariacao(item) {
    if (item.tipo === 'cambio' || item.tipo === 'referencia') return 'neutra';
    return item.sinal > 0 ? 'alta' : item.sinal < 0 ? 'queda' : 'neutra';
  }

  const puras = {
    escaparHtml, whatsappParaHtml, hojeSP, quandoSP, nomeArquivo, quebrarLinhas,
    linhasComLimite, quebrarComRecuo, ordenarEdicoes, alertaDeData, corDaVariacao, capitalizar,
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = puras;
    return;
  }

  // ------------------------------------------------------------- imagem

  const L = 1080;
  const A = 1350;
  const M = 80;
  const LARGURA = L - 2 * M;
  const TOPO_RODAPE = A - 170;

  function fonte(peso, px) {
    return `${peso} ${px}px Montserrat, Arial, sans-serif`;
  }

  async function carregarFontes() {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await Promise.all([400, 500, 600, 700, 800].map((p) => document.fonts.load(fonte(p, 40))));
    } catch (e) { /* segue com a fonte reserva */ }
  }

  function espacamento(ctx, px) {
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
  }

  function medidor(ctx) {
    return (t) => ctx.measureText(t).width;
  }

  function triangulo(ctx, x, y, tam, sinal) {
    ctx.beginPath();
    if (sinal > 0) {
      ctx.moveTo(x, y); ctx.lineTo(x + tam, y); ctx.lineTo(x + tam / 2, y - tam * 0.9);
    } else {
      ctx.moveTo(x, y - tam * 0.9); ctx.lineTo(x + tam, y - tam * 0.9); ctx.lineTo(x + tam / 2, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Variação alinhada à direita em `xDireita`, com triângulo de alta ou queda. */
  function variacao(ctx, item, xDireita, y, px) {
    const cor = { alta: CORES.alta, queda: CORES.queda, neutra: CORES.creme }[corDaVariacao(item)];
    ctx.font = fonte(700, px);
    ctx.fillStyle = cor;
    ctx.textAlign = 'right';
    ctx.fillText(item.variacao, xDireita, y);
    const larg = ctx.measureText(item.variacao).width;
    ctx.textAlign = 'left';
    if (item.sinal !== 0) {
      ctx.fillStyle = corDaVariacao(item) === 'neutra' ? CORES.laranja : cor;
      triangulo(ctx, xDireita - larg - px * 0.75, y - px * 0.12, px * 0.5, item.sinal);
    }
  }

  /** Cabeçalho comum; devolve o y logo abaixo da data. */
  function base(ctx, edicao, palavra, resto, px) {
    ctx.fillStyle = CORES.preto;
    ctx.fillRect(0, 0, L, A);
    const luz = ctx.createRadialGradient(L, 0, 0, L, 0, 820);
    luz.addColorStop(0, 'rgba(235, 102, 37, 0.38)');
    luz.addColorStop(1, 'rgba(235, 102, 37, 0)');
    ctx.fillStyle = luz;
    ctx.fillRect(0, 0, L, A);

    ctx.fillStyle = CORES.laranja;
    for (let k = 0; k < 3; k++) ctx.fillRect(M + k * 22, 84, 14, 14);
    ctx.font = fonte(600, 24);
    ctx.fillStyle = CORES.creme;
    espacamento(ctx, 4);
    ctx.fillText('MORNING CALL TEDDY', M + 82, 99);
    espacamento(ctx, 0);

    const y1 = 120 + px;
    const y2 = 120 + px * 2.05;
    ctx.font = fonte(800, px);
    ctx.fillStyle = CORES.branco;
    ctx.fillText(palavra, M, y1);
    ctx.font = fonte(400, px);
    ctx.fillStyle = CORES.creme;
    ctx.fillText(resto, M, y2);
    ctx.font = fonte(700, 30);
    ctx.fillStyle = CORES.laranja;
    ctx.fillText(edicao.data_br, M, y2 + 52);
    return y2 + 52;
  }

  function rodape(ctx, edicao) {
    ctx.fillStyle = CORES.linha;
    ctx.fillRect(M, TOPO_RODAPE, LARGURA, 2);
    ctx.font = fonte(400, 20);
    ctx.fillStyle = CORES.apagado;
    let y = TOPO_RODAPE + 38;
    for (const l of linhasComLimite(edicao.rodape, LARGURA, medidor(ctx), 3)) {
      ctx.fillText(l, M, y);
      y += 28;
    }
    ctx.font = fonte(800, 28);
    ctx.fillStyle = CORES.laranja;
    ctx.fillText('Teddy Open Finance', M, A - 42);
  }

  function rotuloSecao(ctx, texto, y) {
    ctx.font = fonte(700, 22);
    ctx.fillStyle = CORES.laranja;
    espacamento(ctx, 3);
    ctx.fillText(texto.toUpperCase(), M, y);
    espacamento(ctx, 0);
  }

  /** Linha de número. "referencia" (PTAX) é menor, apagada e sem variação. */
  function linhaNumero(ctx, item, y, px, altura) {
    ctx.fillStyle = CORES.linha;
    ctx.fillRect(M, y, LARGURA, 2);
    const ref = item.tipo === 'referencia';
    const tam = ref ? Math.round(px * 0.75) : px;
    const yTexto = y + altura / 2 + tam * 0.36;
    ctx.font = fonte(600, tam);
    ctx.fillStyle = ref ? CORES.apagado : CORES.creme;
    ctx.fillText(ref ? `${item.rotulo}, referência do BC` : item.rotulo, M, yTexto);
    if (item.valor) {
      ctx.font = fonte(ref ? 600 : 700, tam);
      ctx.fillStyle = ref ? CORES.apagado : CORES.branco;
      ctx.textAlign = 'right';
      ctx.fillText(item.valor, L - M - 230, yTexto);
      ctx.textAlign = 'left';
    }
    if (item.variacao) variacao(ctx, item, L - M, yTexto, tam);
  }

  function linhasDeNumeros(ctx, itens, y, px, altura) {
    for (const item of itens) {
      const h = item.tipo === 'referencia' ? Math.round(altura * 0.66) : altura;
      linhaNumero(ctx, item, y, px, h);
      y += h;
    }
    ctx.fillStyle = CORES.linha;
    ctx.fillRect(M, y, LARGURA, 2);
    return y;
  }

  function marcaDagua(ctx, faixa) {
    ctx.save();
    ctx.translate(L / 2, A / 2);
    ctx.rotate(-Math.PI / 7);
    ctx.textAlign = 'center';
    ctx.font = fonte(800, 170);
    ctx.fillStyle = 'rgba(235, 102, 37, 0.30)';
    ctx.fillText(String(faixa).startsWith('TESTE') ? 'TESTE' : 'RASCUNHO', 0, 60);
    ctx.restore();
    ctx.fillStyle = CORES.laranja;
    ctx.fillRect(0, 0, L, 56);
    ctx.font = fonte(800, 26);
    ctx.fillStyle = CORES.preto;
    ctx.textAlign = 'center';
    ctx.fillText(typeof faixa === 'string' ? faixa : 'RASCUNHO: NÃO ENVIAR', L / 2, 38);
    ctx.textAlign = 'left';
  }

  function desenharFechamento(ctx, edicao) {
    const p = edicao.painel;
    let y = base(ctx, edicao, 'Fechamento', 'do mercado', 92);
    // Temas no subtítulo, como na abertura (a agenda de amanhã fica só no texto)
    if (p.temas) y = temas(ctx, capitalizar(p.temas), y + 8);
    y = linhasDeNumeros(ctx, p.linhas, y + 40, 38, p.temas ? 100 : 110);
    if (y > TOPO_RODAPE - 10) console.warn(`card do fechamento passou do espaço: y = ${Math.round(y)}`);
    rodape(ctx, edicao);
  }

  /** Temas em uma linha; se não couber, fonte menor e até 2 linhas com reticências. */
  function temas(ctx, texto, y) {
    let px = 30;
    let linhas;
    for (;;) {
      ctx.font = fonte(500, px);
      linhas = quebrarLinhas(texto, LARGURA, medidor(ctx));
      if (linhas.length === 1 || px <= 22) break;
      px -= 2;
    }
    if (linhas.length > 1) linhas = linhasComLimite(texto, LARGURA, medidor(ctx), 2);
    ctx.fillStyle = CORES.creme;
    for (const l of linhas) {
      y += px * 1.3;
      ctx.fillText(l, M, y);
    }
    return y;
  }

  function cartoesJuros(ctx, juros, y) {
    const gap = 12;
    const largura = (LARGURA - gap * (juros.length - 1)) / juros.length;
    const altura = 104;
    juros.forEach((j, i) => {
      const x = M + i * (largura + gap);
      ctx.fillStyle = CORES.cartao;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, largura, altura, 12);
      else ctx.rect(x, y, largura, altura);
      ctx.fill();
      ctx.font = fonte(600, 17);
      ctx.fillStyle = CORES.apagado;
      ctx.fillText(j.rotulo, x + 16, y + 28);
      ctx.font = fonte(800, 34);
      ctx.fillStyle = CORES.branco;
      ctx.fillText(j.valor, x + 16, y + 70);
      ctx.font = fonte(500, 15);
      ctx.fillStyle = CORES.laranja;
      ctx.fillText(j.nota, x + 16, y + 92);
    });
    return y + altura;
  }

  /** Agenda: "Rótulo:" em negrito e o texto em até 2 linhas (a primeira começa depois do rótulo). */
  function agenda(ctx, itens, y) {
    const px = 24;
    const lh = 32;
    for (const item of itens) {
      ctx.font = fonte(700, px);
      const rotulo = `${item.rotulo}: `;
      const recuo = ctx.measureText(rotulo).width;
      y += lh;
      ctx.fillStyle = CORES.creme;
      ctx.fillText(rotulo, M, y);
      ctx.font = fonte(400, px);
      const linhas = quebrarComRecuo(item.texto, LARGURA - recuo, LARGURA, medidor(ctx), 2);
      linhas.forEach((l, i) => {
        if (i > 0) y += lh;
        ctx.fillText(l, i === 0 ? M + recuo : M, y);
      });
    }
    return y;
  }

  function desenharAbertura(ctx, edicao) {
    const p = edicao.painel;
    let y = base(ctx, edicao, 'Abertura', 'do mercado', 64);
    y = temas(ctx, capitalizar(p.temas), y + 8) + 52;
    rotuloSecao(ctx, 'Mercado', y);
    y = linhasDeNumeros(ctx, p.mercado, y + 12, 31, 58);
    if (p.juros.length) {
      y += 42;
      rotuloSecao(ctx, 'Juros e crédito', y);
      y = cartoesJuros(ctx, p.juros, y + 14);
    }
    if (p.agenda) {
      y += 42;
      rotuloSecao(ctx, 'Agenda do dia', y);
      y = agenda(ctx, p.agenda, y + 2);
    }
    if (y > TOPO_RODAPE - 10) console.warn(`card da abertura passou do espaço: y = ${Math.round(y)}`);
    rodape(ctx, edicao);
  }

  async function desenhar(edicao) {
    await carregarFontes();
    const canvas = document.createElement('canvas');
    canvas.width = L;
    canvas.height = A;
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';
    if (edicao.modo === 'abertura') desenharAbertura(ctx, edicao);
    else desenharFechamento(ctx, edicao);
    if (edicao.painel.rascunho) marcaDagua(ctx, edicao.painel.rascunho);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
    return { canvas, blob, url: URL.createObjectURL(blob) };
  }

  /** A Montserrat declarada em @font-face carregou (e não caiu na fonte reserva)? */
  function montserratCarregada() {
    if (!document.fonts) return false;
    for (const f of document.fonts) {
      if (f.family.replace(/['"]/g, '') === 'Montserrat' && f.status === 'loaded') return true;
    }
    return false;
  }

  // Modo card: só desenha e entrega o PNG ao Chrome sem janela.
  if (window.CARD_EDICAO) {
    desenhar(window.CARD_EDICAO).then(({ canvas }) => {
      const fonte = document.createElement('pre');
      fonte.id = 'fonte';
      fonte.textContent = montserratCarregada() ? 'ok' : 'falhou';
      document.body.appendChild(fonte);
      const pre = document.createElement('pre');
      pre.id = 'png';
      pre.textContent = canvas.toDataURL('image/png');
      document.body.appendChild(pre);
      document.title = 'card-pronto';
    });
    return;
  }

  // ------------------------------------------------------------- página

  const conteudo = document.getElementById('conteudo');
  const rodapePagina = document.getElementById('rodape');
  const toastEl = document.getElementById('toast');
  const estado = { carimbo: null, edicoes: {}, imagens: {} };
  let toastTimer = null;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('visivel');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visivel'), 3200);
  }

  async function copiarTexto(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (e) { /* tenta o método antigo */ }
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function podeCompartilharArquivo() {
    try {
      const teste = new File([new Blob(['x'], { type: 'image/png' })], 'teste.png', { type: 'image/png' });
      return Boolean(navigator.canShare && navigator.canShare({ files: [teste] }));
    } catch (e) {
      return false;
    }
  }

  function htmlEdicao(edicao, hoje, compartilhar) {
    const titulo = edicao.modo === 'abertura' ? '<strong>Abertura</strong> do mercado' : '<strong>Fechamento</strong> do mercado';
    const alerta = alertaDeData(edicao, hoje);
    return `
      <section class="edicao" aria-labelledby="t-${edicao.modo}">
        <h2 id="t-${edicao.modo}">${titulo}</h2>
        <p class="data">${escaparHtml(edicao.data_br)}, publicado em ${escaparHtml(quandoSP(edicao.publicado_em))}</p>
        ${alerta ? `<p class="alerta">${escaparHtml(alerta)}</p>` : ''}
        <div class="botoes">
          <button type="button" class="principal" data-acao="copiar" data-modo="${edicao.modo}">Copiar texto</button>
          <button type="button" data-acao="baixar" data-modo="${edicao.modo}">Baixar imagem</button>
          <button type="button" data-acao="enviar" data-modo="${edicao.modo}" ${compartilhar ? '' : 'hidden'}>Enviar imagem</button>
        </div>
        <div class="previa">
          <div>
            <p class="rotulo-previa">Texto</p>
            <div class="texto">${whatsappParaHtml(edicao.mensagem)}</div>
          </div>
          <div class="imagem">
            <p class="rotulo-previa">Imagem</p>
            <img id="img-${edicao.modo}" alt="Imagem do ${edicao.modo === 'abertura' ? 'morning call de abertura' : 'fechamento do mercado'} de ${escaparHtml(edicao.data_br)}">
          </div>
        </div>
      </section>`;
  }

  async function renderizar(ultimo) {
    const edicoes = ordenarEdicoes(ultimo);
    if (!edicoes.length) {
      conteudo.innerHTML = '<p class="vazio">Ainda não há morning call publicado.</p>';
      return;
    }
    const hoje = hojeSP();
    const compartilhar = podeCompartilharArquivo();
    for (const m of Object.keys(estado.imagens)) URL.revokeObjectURL(estado.imagens[m].url);
    estado.edicoes = {};
    estado.imagens = {};
    conteudo.innerHTML = edicoes.map((e) => htmlEdicao(e, hoje, compartilhar)).join('');
    for (const e of edicoes) {
      estado.edicoes[e.modo] = e;
      const img = await desenhar(e);
      estado.imagens[e.modo] = img;
      document.getElementById(`img-${e.modo}`).src = img.url;
    }
    rodapePagina.textContent =
      `Atualizado em ${quandoSP(ultimo.atualizado_em)}. A página confere se há texto novo a cada 5 minutos. ` +
      'Conteúdo informativo, não é recomendação de investimento.';
  }

  async function carregar() {
    let ultimo;
    try {
      const r = await fetch(`ultimo.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      ultimo = await r.json();
    } catch (e) {
      if (estado.carimbo === null) {
        conteudo.innerHTML = '<p class="vazio">Não foi possível carregar o morning call agora. Tente de novo em alguns minutos.</p>';
      }
      return;
    }
    if (ultimo.atualizado_em === estado.carimbo) return;
    const primeira = estado.carimbo === null;
    estado.carimbo = ultimo.atualizado_em;
    await renderizar(ultimo);
    if (!primeira) toast('Chegou um morning call novo.');
  }

  conteudo.addEventListener('click', async (ev) => {
    const botao = ev.target.closest('button[data-acao]');
    if (!botao) return;
    const edicao = estado.edicoes[botao.dataset.modo];
    const imagem = estado.imagens[botao.dataset.modo];
    if (!edicao) return;

    if (botao.dataset.acao === 'copiar') {
      const ok = await copiarTexto(edicao.mensagem);
      toast(ok ? 'Texto copiado. Agora é só colar no WhatsApp.' : 'Não deu para copiar. Toque e segure no texto para copiar.');
    } else if (botao.dataset.acao === 'baixar' && imagem) {
      const a = document.createElement('a');
      a.href = imagem.url;
      a.download = nomeArquivo(edicao);
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Imagem baixada.');
    } else if (botao.dataset.acao === 'enviar' && imagem) {
      const arquivo = new File([imagem.blob], nomeArquivo(edicao), { type: 'image/png' });
      try {
        await navigator.share({ files: [arquivo], title: 'Morning Call Teddy' });
      } catch (e) {
        if (e && e.name !== 'AbortError') toast('Não deu para enviar. Use Baixar imagem.');
      }
    }
  });

  carregar();
  setInterval(carregar, INTERVALO_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) carregar();
  });
})();
