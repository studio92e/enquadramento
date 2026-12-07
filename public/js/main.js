// Interface: barra, lista da cena e os quatro painéis (Seleção, Câmera, Luz, Gerar).
import * as THREE from 'three';
import * as N from './nucleo.js';
import { BIOTIPOS, CORES_BONECO, POSES, JUNTAS } from './manequim.js';
import { CATALOGO } from './elementos.js';
import { TIPOS_LUZ, PRESETS_LUZ, kelvinParaCor, nomeTemperatura } from './luzes.js';
import { SENSORES, PROPORCOES, FOCAIS, DIAFRAGMAS, ANAMORFICAS, SUPORTES, TAMANHOS, DIRECOES, ALTURAS } from './cameras.js';
import { ESTILOS, MODELOS, montarPrompt, api, acesso } from './gerar.js';

const { E, H, rad, grau, clamp } = N;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const TOQUE = window.matchMedia('(pointer: coarse)').matches;
const CELULAR = window.matchMedia('(max-width: 820px)');

function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const f of filhos.flat(3)) if (f != null && f !== false) e.append(f.nodeType ? f : document.createTextNode(String(f)));
  return e;
}

// ---------- controles ----------
function slider(rot, o) {
  const passo = o.passo ?? 1;
  const casas = o.casas ?? (passo >= 1 ? 0 : passo >= 0.1 ? 1 : 2);
  const f = (v) => Number(v).toFixed(casas);
  const fim = o.fim || N.commit;
  let rng;
  if (o.log) {
    const k = Math.log(o.max / o.min);
    const paraV = (p) => o.min * Math.exp((k * p) / 1000), paraP = (v) => (1000 * Math.log(clamp(v, o.min, o.max) / o.min)) / k;
    rng = el('input', { type: 'range', min: 0, max: 1000, step: 1, value: paraP(o.valor), class: o.classe });
    rng.addEventListener('input', () => { const v = +paraV(+rng.value).toFixed(casas); num.value = f(v); o.mudar(v); });
    rng._por = (v) => { rng.value = paraP(v); };
  } else {
    rng = el('input', { type: 'range', min: o.min, max: o.max, step: passo, value: o.valor, class: o.classe });
    rng.addEventListener('input', () => { num.value = f(rng.value); o.mudar(+rng.value); });
    rng._por = (v) => { rng.value = v; };
  }
  const num = el('input', { type: 'number', min: o.min, max: o.max, step: passo, value: f(o.valor) });
  rng.addEventListener('change', () => fim());
  num.addEventListener('change', () => { const v = clamp(parseFloat(num.value.replace(',', '.')) || 0, o.min, o.max); num.value = f(v); rng._por(v); o.mudar(v); fim(); });
  return el('label', { class: 'campo', title: o.dica }, el('span', { class: 'rot' }, rot), rng, el('span', { class: 'numbox' }, num, o.un ? el('i', null, o.un) : null));
}
function seletor(rot, opcoes, valor, mudar) {
  const s = el('select', { onchange: () => mudar(s.value) }, opcoes.map(([v, t]) => el('option', { value: String(v), selected: String(v) === String(valor) }, t)));
  return el('label', { class: 'campo largo' }, el('span', { class: 'rot' }, rot), s);
}
function texto(rot, valor, mudar, dica) {
  const i = el('input', { type: 'text', value: valor || '', placeholder: dica || '', spellcheck: false, oninput: () => mudar(i.value), onchange: () => N.commit() });
  return el('label', { class: 'campo largo' }, el('span', { class: 'rot' }, rot), i);
}
function area(rot, valor, mudar, dica, classe) {
  const t = el('textarea', { value: valor || '', placeholder: dica || '', class: classe, oninput: () => mudar(t.value), onchange: () => N.commit() });
  return el('label', { class: 'campo bloco' }, rot ? el('span', { class: 'rot' }, rot) : null, t);
}
function check(rot, valor, mudar) {
  const c = el('input', { type: 'checkbox', checked: !!valor, onchange: () => mudar(c.checked) });
  return el('label', { class: 'check' }, c, rot);
}
function cor(rot, valor, mudar) {
  const c = el('input', { type: 'color', value: valor, oninput: () => mudar(c.value), onchange: () => N.commit() });
  return el('label', { class: 'campo largo' }, el('span', { class: 'rot' }, rot), c);
}
function chips(opcoes, valor, escolher, classe = '') {
  return el('div', { class: 'chips ' + classe }, opcoes.map(([v, t, dica]) => el('button', { class: v === valor ? 'ativo' : '', title: dica, onclick: () => escolher(v) }, t)));
}
const secao = (titulo, ...f) => el('section', null, el('h3', null, titulo), ...f);
const fila = (...f) => el('div', { class: 'fila' }, ...f);
const botao = (t, onclick, classe, dica) => el('button', { onclick, class: classe, title: dica }, t);
const nota = (t) => el('p', { class: 'nota' }, t);
const por = (p, ...f) => p.replaceChildren(...f.flat().filter((x) => x != null && x !== false));

// ---------- barra superior ----------
function renderBarra() {
  for (const b of $$('#vistas button')) b.classList.toggle('ativo', b.dataset.vista === E.vista);
  for (const b of $$('#modos button')) b.classList.toggle('ativo', b.dataset.modo === E.modo && !E.posar);
  $('#btPosar').classList.toggle('ativo', E.posar);
  for (const b of $$('#guias button')) b.classList.toggle('ativo', !!E.guias[b.dataset.guia]);
  $('#dica').innerHTML = TOQUE
    ? (E.vista === 'camera' ? '<b>Um dedo</b> pan e tilt · <b>Dois dedos</b> pinça aproxima, arrastar desloca' : '<b>Um dedo</b> gira a vista · <b>Dois dedos</b> aproxima e desloca')
    : E.vista === 'camera'
    ? '<b>Arrastar</b> pan e tilt · <b>Shift</b> ou botão direito desloca · <b>Roda</b> dolly · <b>Alt+roda</b> troca a lente · <b>Alt+arrastar</b> orbita'
    : '<b>Arrastar</b> gira a vista · <b>Botão direito</b> desloca · <b>Roda</b> aproxima · clique na câmera laranja para movê-la';
  desenharGuias();
}
function desenharGuias() {
  const g = E.guias, cam = E.vista === 'camera', p = [];
  if (cam && g.tercos) p.push('<path d="M33.333 0V100M66.667 0V100M0 33.333H100M0 66.667H100"/>');
  if (cam && g.seguranca) p.push('<rect class="seg2" x="5" y="5" width="90" height="90"/><rect class="seg2" x="10" y="10" width="80" height="80"/>');
  if (cam && g.centro) p.push('<path class="cruz" d="M48 50H52M50 46.5V53.5"/>');
  $('#guiasSvg').innerHTML = p.join('');
}
$('#vistas').addEventListener('click', (e) => e.target.dataset.vista && N.setVista(e.target.dataset.vista));
$('#modos').addEventListener('click', (e) => { if (!e.target.dataset.modo) return; if (E.posar) N.setPosar(false); N.setModo(e.target.dataset.modo); });
$('#btPosar').addEventListener('click', () => N.setPosar(!E.posar));
$('#guias').addEventListener('click', (e) => { const k = e.target.dataset.guia; if (!k) return; E.guias[k] = !E.guias[k]; renderBarra(); N.commit(); });
$('#pip').addEventListener('click', () => N.setVista(E.vista === 'camera' ? 'cena' : 'camera'));
$('#btDesfazer').addEventListener('click', N.desfazer);
$('#btRefazer').addEventListener('click', N.refazer);
$('#btNova').addEventListener('click', () => { N.cenaInicial(); N.aviso('Cena nova. Ctrl+Z traz a anterior de volta.'); });
$('#btSalvar').addEventListener('click', N.exportarArquivo);
$('#btAbrir').addEventListener('click', () => $('#arqCena').click());
$('#arqCena').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { N.importarArquivo(await f.text()); N.aviso('Cena aberta.'); } catch (err) { N.aviso(err.message, true); }
});

// ---------- coluna esquerda ----------
$('#addBonecos').append(...Object.entries(BIOTIPOS).map(([id, b]) => botao(b.nome, () => N.adicionarBoneco(id), '', 'Adicionar ' + b.nome.toLowerCase())));
$('#addElementos').append(...CATALOGO.map((c) => botao(c.nome, () => N.adicionarElemento(c.id), '', 'Adicionar ' + c.nome.toLowerCase())));
$('#addLuzes').append(...Object.entries(TIPOS_LUZ).map(([id, t]) => botao('＋ ' + t.nome, () => N.adicionarLuz(id))));
$('#btImagem').addEventListener('click', () => $('#arqImagem').click());
$('#btModelo').addEventListener('click', () => $('#arqModelo').click());
const lerURL = (f) => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = erro; r.readAsDataURL(f); });
$('#arqImagem').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const img = new Image(); img.src = await lerURL(f); await img.decode();
  const esc = Math.min(1, 2048 / Math.max(img.width, img.height));
  const c = el('canvas', { width: Math.round(img.width * esc), height: Math.round(img.height * esc) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  N.adicionarElemento('imagem', { nome: f.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Imagem', ativo: N.novoAtivo(c.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9)) });
});
$('#arqModelo').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 40e6) return N.aviso('Modelo grande demais (limite de 40 MB).', true);
  N.adicionarElemento('modelo', { nome: f.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Modelo', ativo: N.novoAtivo(await lerURL(f)) });
});

function renderLista() {
  const linhas = [el('div', { class: 'linha' + (E.sel === 'camera' ? ' sel' : ''), onclick: () => N.selecionar('camera') }, el('i', { class: 'tipo cam' }), el('span', { class: 'nome' }, 'Câmera'))];
  for (const it of E.itens) {
    const ponto = el('i', { class: 'tipo ' + (it.tipo === 'luz' ? 'luz' : it.tipo === 'elemento' ? 'elem' : '') });
    if (it.tipo === 'boneco') ponto.style.background = it.cor;
    if (it.tipo === 'elemento' && it.cor) ponto.style.background = it.cor;
    linhas.push(el('div', { class: 'linha' + (E.sel === it.id ? ' sel' : '') + (it.obj.visible ? '' : ' oculto'), onclick: () => N.selecionar(it.id) },
      ponto, el('span', { class: 'nome' }, it.nome),
      el('button', { class: 'olho', title: it.obj.visible ? 'Esconder' : 'Mostrar', onclick: (e) => { e.stopPropagation(); N.alternarVisivel(it.id); } }, it.obj.visible ? '◉' : '○'),
      el('button', { title: 'Excluir', onclick: (e) => { e.stopPropagation(); N.remover(it.id); } }, '✕')));
  }
  $('#lista').replaceChildren(...linhas);
}

// ---------- abas ----------
function renderAbas() {
  if (E.aba === 'add' && !CELULAR.matches) E.aba = 'sel'; // a aba "Cena" só existe no celular (no computador é a coluna da esquerda)
  document.body.classList.toggle('aba-add', E.aba === 'add');
  for (const b of $$('#abas button')) b.classList.toggle('ativo', b.dataset.aba === E.aba);
  for (const p of $$('.painel')) p.classList.toggle('ativo', p.id === 'p-' + E.aba);
}
$('#abas').addEventListener('click', (e) => {
  if (!e.target.dataset.aba) return;
  E.aba = e.target.dataset.aba; renderAbas();
  ({ add: renderLista, sel: renderSel, cam: renderCam, luz: renderLuz, ger: renderGer })[E.aba]();
});
const digitando = (p) => p.contains(document.activeElement) && document.activeElement.matches('input[type=number], input[type=text], textarea, select');

// ---------- painel: seleção ----------
function blocoPosicao(it, comAltura) {
  const o = it.obj;
  return secao('Posição',
    slider('Lado (X)', { min: -15, max: 15, passo: 0.05, valor: clamp(o.position.x, -15, 15), un: 'm', mudar: (v) => { o.position.x = v; } }),
    slider('Fundo (Z)', { min: -15, max: 15, passo: 0.05, valor: clamp(o.position.z, -15, 15), un: 'm', mudar: (v) => { o.position.z = v; } }),
    comAltura ? slider('Altura', { min: 0, max: 15, passo: 0.05, valor: clamp(o.position.y, 0, 15), un: 'm', mudar: (v) => { o.position.y = v; } }) : null,
    it.tipo !== 'luz' ? slider('Direção', { min: -180, max: 180, passo: 1, valor: Math.round(grau(o.rotation.y)), un: '°', mudar: (v) => { o.rotation.y = rad(v); } }) : null);
}
function renderSel() {
  renderAbas();
  const p = $('#p-sel');
  if (digitando(p)) return;
  const it = N.item(E.sel);
  if (E.sel === 'camera') return por(p, el('div', { class: 'vazio' }, 'A câmera está selecionada.', el('br'), 'Os ajustes dela ficam na aba Câmera.', el('br'), el('br'), 'Na vista Cena dá para arrastá-la com as setas.'));
  if (!it) return por(p, el('div', { class: 'vazio' }, 'Nada selecionado.', el('br'), el('br'), 'Clique num personagem, elemento ou luz — no quadro ou na lista à esquerda. Use os botões da esquerda para colocar coisas novas na cena.'));
  const fim = fila(botao('Duplicar', () => N.duplicar(it.id), '', 'Ctrl+D'), botao('Excluir', () => N.remover(it.id), 'perigo', 'Delete'));

  if (it.tipo === 'boneco') {
    const J = it.ctl.juntas, j = E.junta || 'ombroD', esp = j.endsWith('D') ? -1 : 1, r = J[j].rotation;
    const eixo = (nome, k, e) => slider(nome, { min: -180, max: 180, passo: 1, valor: Math.round(grau(r[k]) * e), un: '°', mudar: (v) => { r[k] = rad(v) * e; }, fim: () => { it.ctl.aterrar(); it.poseId = null; N.commit(); } });
    const outros = [['camera', 'Câmera'], ...N.bonecos().filter((b) => b !== it).map((b) => [b.id, b.nome])];
    let olhar = 'camera';
    const ponto = () => (olhar === 'camera' ? N.filmCam.position.clone() : N.cabecaMundo(N.item(olhar)));
    por(p, 
      secao('Personagem',
        texto('Nome', it.nome, (v) => { it.nome = v; renderLista(); }),
        area('Quem é (entra no prompt)', it.descricao, (v) => { it.descricao = v; soltarManual(); }, 'Ex.: mulher de 30 anos, cabelo preso, casaco vermelho'),
        blocoFotos(it),
        seletor('Biotipo', Object.entries(BIOTIPOS).map(([k, b]) => [k, b.nome]), it.biotipo, (v) => { N.reconstruir(it, { biotipo: v, altura: BIOTIPOS[v].altura }); N.selecionar(it.id, E.junta, false); N.commit(); }),
        slider('Altura', { min: 0.8, max: 2.2, passo: 0.01, valor: it.altura, un: 'm', mudar: (v) => { it.altura = v; it.ctl.setAltura(v); } }),
        el('div', { class: 'cores' }, CORES_BONECO.map((c) => el('button', { class: c.hex === it.cor ? 'ativo' : '', title: c.id, style: { background: c.hex }, onclick: () => { it.cor = c.hex; it.ctl.setCor(c.hex); renderSel(); renderLista(); N.commit(); } })))),
      secao('Pose',
        chips(Object.entries(POSES).map(([k, v]) => [k, v.nome]), it.poseId, (k) => { it.poseId = k; it.ctl.setPose(POSES[k].j); renderSel(); N.commit(); }, 'texto'),
        fila(botao('Espelhar', () => espelharPose(it)), botao('Virar p/ câmera', () => N.virarPara(it, N.filmCam.position), '', 'Gira o corpo inteiro na direção da câmera'))),
      secao('Olhar',
        seletor('Olhar para', outros, olhar, (v) => { olhar = v; }),
        fila(botao('Virar a cabeça', () => N.olharPara(it, ponto())), botao('Virar o corpo', () => N.virarPara(it, ponto())))),
      secao('Junta',
        seletor('Junta', JUNTAS, j, (v) => { N.selecionar(it.id, v, false); }),
        eixo('Frente/trás', 'x', 1), eixo('Torção', 'y', esp), eixo('Abrir/fechar', 'z', esp),
        fila(botao('Zerar junta', () => { r.set(0, 0, 0); it.ctl.aterrar(); it.poseId = null; renderSel(); N.commit(); }), botao(E.posar ? 'Sair do modo Posar' : 'Posar no quadro', () => N.setPosar(!E.posar), E.posar ? 'ativo' : '')),
        nota('No modo Posar, clique numa parte do corpo no quadro e gire pelos arcos coloridos.')),
      blocoPosicao(it, true), fim);
    return;
  }

  if (it.tipo === 'elemento') {
    const o = it.obj;
    por(p, 
      secao('Elemento',
        texto('Nome', it.nome, (v) => { it.nome = v; renderLista(); }),
        area('O que é (entra no prompt)', it.descricao, (v) => { it.descricao = v; soltarManual(); }, 'Ex.: mesa de madeira gasta com papéis e um abajur'),
        o.userData.semCor ? null : cor('Cor', it.cor, (v) => { it.cor = v; o.userData.mat.color.set(v); renderLista(); })),
      secao('Tamanho',
        slider('Geral', { min: 0.1, max: 6, passo: 0.01, valor: clamp(o.scale.y, 0.1, 6), un: '×', mudar: (v) => { const k = v / o.scale.y; o.scale.multiplyScalar(k); } , fim: () => { renderSel(); N.commit(); } }),
        slider('Largura', { min: 0.05, max: 10, passo: 0.01, valor: clamp(o.scale.x, 0.05, 10), un: '×', mudar: (v) => { o.scale.x = v; } }),
        slider('Altura', { min: 0.05, max: 10, passo: 0.01, valor: clamp(o.scale.y, 0.05, 10), un: '×', mudar: (v) => { o.scale.y = v; } }),
        slider('Profund.', { min: 0.05, max: 10, passo: 0.01, valor: clamp(o.scale.z, 0.05, 10), un: '×', mudar: (v) => { o.scale.z = v; } })),
      blocoPosicao(it, true), fim);
    return;
  }

  // luz
  const ap = () => it.ctl.aplicar(it);
  const alvos = N.bonecos().concat(E.itens.filter((i) => i.tipo === 'elemento')).map((b) => [b.id, b.nome]);
  let alvo = alvos[0] && alvos[0][0];
  const amostra = el('i', { style: { display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', marginRight: '6px', background: '#' + kelvinParaCor(it.kelvin).getHexString() } });
  const leitK = el('p', { class: 'nota' }, amostra, nomeTemperatura(it.kelvin));
  por(p, 
    secao(TIPOS_LUZ[it.forma].nome,
      texto('Nome', it.nome, (v) => { it.nome = v; renderLista(); }),
      check('Ligada', it.ligada !== false, (v) => { it.ligada = v; ap(); N.commit(); }),
      slider('Intensidade', { min: 0, max: 400, passo: 1, valor: Math.round(it.intensidade * 100), un: '%', mudar: (v) => { it.intensidade = v / 100; ap(); } }),
      slider('Temperatura', { min: 1700, max: 12000, passo: 50, valor: it.kelvin, un: 'K', classe: 'kelvin', mudar: (v) => { it.kelvin = v; ap(); amostra.style.background = '#' + kelvinParaCor(v).getHexString(); leitK.lastChild.textContent = nomeTemperatura(v); } }),
      leitK,
      el('div', { class: 'campo largo' }, el('span', { class: 'rot' }, 'Gelatina'), fila(
        el('input', { type: 'color', value: it.gel || '#ffffff', oninput: (e) => { it.gel = e.target.value; ap(); }, onchange: () => N.commit() }),
        botao('Sem gelatina', () => { it.gel = null; ap(); renderSel(); N.commit(); }))),
      it.forma === 'spot' || it.forma === 'softbox' ? slider('Abertura', { min: 5, max: 160, passo: 1, valor: it.angulo, un: '°', mudar: (v) => { it.angulo = v; ap(); }, dica: 'Ângulo do facho' }) : null,
      slider('Suavidade', { min: 0, max: 1, passo: 0.01, valor: it.suavidade, mudar: (v) => { it.suavidade = v; ap(); }, dica: 'Borda do facho e da sombra' }),
      check('Projeta sombra', it.sombra, (v) => { it.sombra = v; ap(); N.commit(); })),
    alvos.length ? secao('Mira',
      seletor('Apontar para', alvos, alvo, (v) => { alvo = v; }),
      fila(botao('Apontar', () => { N.apontarLuz(it, N.item(alvo)); }))) : null,
    blocoPosicao(it, true),
    nota(it.forma === 'sol' ? 'No sol só a direção importa: a posição define de onde ele vem.' : 'Na vista Cena, arraste a luz pelas setas ou gire com o modo Girar.'),
    fim);
}
function espelharPose(it) {
  const a = it.ctl.getPose(), b = {};
  for (const [k, v] of Object.entries(a)) {
    if (k.endsWith('E')) b[k.slice(0, -1) + 'D'] = v;
    else if (k.endsWith('D')) b[k.slice(0, -1) + 'E'] = v;
    else b[k] = [v[0], -v[1], -v[2]];
  }
  it.ctl.setPose(b); it.poseId = null; renderSel(); N.commit();
}

// ---------- painel: câmera ----------
const m2 = (n) => n.toFixed(2).replace('.', ',');
function renderCam() {
  const p = $('#p-cam');
  if (E.aba !== 'cam' || digitando(p)) return;
  const c = E.cam, o = N.opticaAtual(), topo = p.scrollTop;
  const ap = () => { N.aplicarCamera(); atualizarLeituras(); };
  const leitLente = el('div', { class: 'leitura' }), leitFoco = el('div', { class: 'leitura' }), leitSensor = el('div', { class: 'leitura' });
  function atualizarLeituras() {
    const x = N.opticaAtual();
    leitSensor.innerHTML = `Área usada <b>${x.janela.w.toFixed(1)} × ${x.janela.h.toFixed(1)} mm</b>`;
    leitLente.innerHTML = `Ângulo <b>${x.fovH.toFixed(1)}° × ${x.fovV.toFixed(1)}°</b><br>Equivale a <b>${x.equivFF.toFixed(0)} mm</b> em full frame`;
    leitFoco.innerHTML = `Nítido de <b>${m2(x.perto)} m</b> a <b>${Number.isFinite(x.longe) ? m2(x.longe) + ' m' : 'infinito'}</b><br>Hiperfocal <b>${m2(x.hiperfocal)} m</b>`;
  }
  const alvos = [['', 'Automático'], ...E.itens.filter((i) => i.tipo !== 'luz').map((i) => [i.id, i.nome])];
  por(p, 
    secao('Enquadrar',
      seletor('Em quem', alvos, E.enq.alvo || '', (v) => { E.enq.alvo = v || null; N.enquadrar(); }),
      chips(TAMANHOS.map((t) => [t.id, t.sigla, t.nome]), E.enq.tamanho, (v) => N.enquadrar({ tamanho: v })),
      chips(DIRECOES.map(([t, v]) => [v, t]), E.enq.az, (v) => N.enquadrar({ az: v }), 'texto'),
      chips(ALTURAS.map(([t, v]) => [v, t]), E.enq.el, (v) => N.enquadrar({ el: v }), 'texto'),
      fila(botao('Sobre o ombro', N.sobreOmbro, '', 'Câmera atrás do ombro do outro personagem'), botao('Subjetiva', N.subjetiva, '', 'A câmera vê o que o personagem vê'),
        botao('Holandês', () => { c.roll = Math.abs(c.roll) > 1 ? 0 : 14; N.aplicarCamera(); renderCam(); N.commit(); }, Math.abs(c.roll) > 1 ? 'ativo' : '', 'Inclina o horizonte'))),
    secao('Câmera',
      seletor('Corpo', SENSORES.map((s) => [s.id, s.nome]), c.sensor, (v) => { c.sensor = v; ap(); N.commit(); }),
      seletor('Proporção', PROPORCOES, c.proporcao, (v) => { c.proporcao = +v; N.mudarProporcao(); atualizarLeituras(); N.commit(); }),
      seletor('Suporte', SUPORTES.map((s) => [s[0], s[1]]), c.suporte, (v) => N.aplicarSuporte(v)),
      leitSensor),
    secao('Lente',
      chips(FOCAIS.map((f) => [f, String(f)]), c.focal, (v) => { c.focal = v; N.aplicarCamera(); renderCam(); N.commit(); }),
      slider('Focal', { min: 8, max: 400, log: true, casas: 0, valor: c.focal, un: 'mm', mudar: (v) => { c.focal = v; ap(); }, fim: () => { renderCam(); N.commit(); } }),
      seletor('Tipo', ANAMORFICAS, c.anamorfica, (v) => { c.anamorfica = +v; ap(); N.commit(); }),
      leitLente),
    secao('Foco e abertura',
      chips(DIAFRAGMAS.map((t) => [t, 'T' + t]), c.t, (v) => { c.t = v; N.aplicarCamera(); renderCam(); N.commit(); }),
      slider('Foco', { min: 0.3, max: 100, log: true, casas: 2, passo: 0.01, valor: c.foco, un: 'm', mudar: (v) => { c.foco = v; ap(); } }),
      fila(botao('Focar no selecionado', () => N.focarEm(), '', 'F')),
      check('Mostrar desfoque no quadro', c.pdc, (v) => { c.pdc = v; N.commit(); }),
      leitFoco),
    secao('Posição',
      slider('Altura', { min: 0.05, max: 30, log: true, casas: 2, passo: 0.01, valor: c.pos[1], un: 'm', mudar: (v) => { c.pos[1] = v; c.suporte = 'livre'; ap(); } }),
      slider('Pan', { min: -180, max: 180, passo: 0.5, casas: 1, valor: ((c.pan + 180) % 360 + 360) % 360 - 180, un: '°', mudar: (v) => { c.pan = v; ap(); } }),
      slider('Tilt', { min: -89, max: 89, passo: 0.5, casas: 1, valor: c.tilt, un: '°', mudar: (v) => { c.tilt = v; ap(); } }),
      slider('Horizonte', { min: -45, max: 45, passo: 0.5, casas: 1, valor: c.roll, un: '°', mudar: (v) => { c.roll = v; ap(); } }),
      fila(botao('Nivelar', () => { c.tilt = 0; c.roll = 0; N.aplicarCamera(); renderCam(); N.commit(); }), botao('Salvar plano', N.salvarPlano, '', 'Guarda este enquadramento na tira de planos'))),
    secao('Exposição',
      slider('Compensar', { min: -3, max: 3, passo: 0.1, valor: c.ev, un: 'EV', mudar: (v) => { c.ev = v; ap(); } })));
  atualizarLeituras();
  p.scrollTop = topo;
}

function renderHud() {
  const c = E.cam, o = N.opticaAtual(), T = N.classificarPlano();
  const prop = (PROPORCOES.find((x) => Math.abs(x[0] - c.proporcao) < 0.01) || [0, m2(c.proporcao) + ':1'])[1].split(' ')[0];
  $('#hud').innerHTML =
    `<span><b>${Math.round(c.focal)} mm</b>${c.anamorfica > 1 ? ' anam. ' + c.anamorfica + '×' : ''} · <b>T${c.t}</b></span>` +
    `<span>${o.sensor.nome.split(' · ')[0]} · ${prop}</span>` +
    `<span>ângulo <b>${o.fovH.toFixed(1)}°</b></span>` +
    `<span>foco <b>${m2(c.foco)} m</b> (${m2(o.perto)}–${Number.isFinite(o.longe) ? m2(o.longe) : '∞'})</span>` +
    `<span>altura <b>${m2(c.pos[1])} m</b> · tilt <b>${Math.round(c.tilt)}°</b>${Math.abs(c.roll) >= 1 ? ' · horizonte <b>' + Math.round(c.roll) + '°</b>' : ''}</span>` +
    `<span class="dest">${T.sigla} · ${T.nome}${T.n > 1 ? ' · ' + T.n + ' pessoas' : ''}</span>`;
}

// ---------- painel: luz ----------
function renderLuz() {
  const p = $('#p-luz');
  if (E.aba !== 'luz' || digitando(p)) return;
  const a = E.amb, topo = p.scrollTop;
  const luzes = E.itens.filter((i) => i.tipo === 'luz');
  por(p, 
    secao('Esquemas de luz',
      el('div', { class: 'cartoes' }, PRESETS_LUZ.map((s) => el('button', { class: a.esquema === s.id ? 'ativo' : '', onclick: () => N.aplicarEsquema(s.id) }, s.nome, el('small', null, s.desc)))),
      nota('O esquema troca as luzes da cena e se monta em volta do personagem selecionado, do ponto de vista da câmera.')),
    secao('Luzes na cena',
      luzes.length ? luzes.map((it) => {
        const ap = () => it.ctl.aplicar(it);
        const pt = el('i', { style: { background: it.gel || '#' + kelvinParaCor(it.kelvin).getHexString() } });
        return el('div', { class: 'luzitem' + (E.sel === it.id ? ' sel' : '') },
          el('header', { onclick: () => N.selecionar(it.id, null, false) }, pt, el('span', { class: 'nome' }, it.nome),
            el('button', { class: it.ligada !== false ? 'ativo' : '', onclick: (e) => { e.stopPropagation(); it.ligada = it.ligada === false; ap(); renderLuz(); N.commit(); } }, it.ligada !== false ? 'Ligada' : 'Desligada'),
            el('button', { title: 'Abrir todos os ajustes', onclick: (e) => { e.stopPropagation(); N.selecionar(it.id); } }, '⋯')),
          slider('Intensidade', { min: 0, max: 400, passo: 1, valor: Math.round(it.intensidade * 100), un: '%', mudar: (v) => { it.intensidade = v / 100; ap(); } }),
          slider('Temperatura', { min: 1700, max: 12000, passo: 50, valor: it.kelvin, un: 'K', classe: 'kelvin', mudar: (v) => { it.kelvin = v; ap(); if (!it.gel) pt.style.background = '#' + kelvinParaCor(v).getHexString(); } }));
      }) : el('p', { class: 'nota' }, 'Nenhuma luz. Escolha um esquema acima ou adicione uma abaixo.'),
      el('div', { class: 'grade4 topo6' }, Object.entries(TIPOS_LUZ).map(([id, t]) => botao('＋ ' + t.nome.split(' ')[0], () => N.adicionarLuz(id), '', 'Adicionar ' + t.nome.toLowerCase())))),
    secao('Ambiente',
      slider('Luz geral', { min: 0, max: 2, passo: 0.01, valor: a.intensidade, mudar: (v) => { a.intensidade = v; N.aplicarAmbiente(); }, dica: 'Preenchimento que vem de todos os lados' }),
      slider('Névoa', { min: 0, max: 1, passo: 0.01, valor: a.neblina, mudar: (v) => { a.neblina = v; } }),
      cor('Cor do céu', a.ceu, (v) => { a.ceu = v; N.aplicarAmbiente(); }),
      cor('Rebatida', a.solo, (v) => { a.solo = v; N.aplicarAmbiente(); }),
      cor('Fundo', a.fundo, (v) => { a.fundo = v; N.aplicarAmbiente(); }),
      cor('Chão', a.chao, (v) => { a.chao = v; N.aplicarAmbiente(); })));
  p.scrollTop = topo;
}

// ---------- painel: gerar ----------
let gerando = false, temChave = false, hospedado = false, semServidor = false, historico = [];
const AVISO_ESTATICO = 'Esta versão publicada não gera a imagem sozinha (a ponte com o Magnific só roda no computador do estúdio). O botão abaixo baixa o quadro e copia o prompt para você gerar em outra ferramenta.';
const modeloAtual = () => MODELOS.find((m) => m.id === E.ger.modelo) || MODELOS[0];
function promptAtual(r = N.resumoCena()) {
  if (E.ger.manual != null) return E.ger.manual;
  return montarPrompt(r, { texto: E.ger.texto, estilo: E.ger.estilo, modo: modeloAtual().modo, tecnico: E.ger.tecnico, legivel: E.ger.legivel !== false, refs: referenciasDoQuadro(r).mapa });
}

// ---------- fotos de referência dos personagens ----------
// As fotos ficam no próprio boneco (it.refs = ids em N.ativos), então vão junto no arquivo da cena.
// Na hora de gerar, as fotos de cada pessoa viram uma folha só, com o nome escrito em cima:
// assim cada pedido leva no máximo o quadro e uma imagem por pessoa em quadro.
const MAX_FOTOS = 3, MAX_PESSOAS = 3;
const folhas = new Map(); // assinatura (nome + fotos) -> dataURL da folha
const assinaturaFolha = (it) => (it.nome || '') + '|' + (it.refs || []).join(',');
const carregarImg = (src) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('Não consegui abrir uma das fotos.')); i.src = src; });
async function reduzirFoto(arquivo, lado = 1024) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await carregarImg(url);
    const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  } finally { URL.revokeObjectURL(url); }
}
async function montarFolha(it) {
  const fotos = await Promise.all(it.refs.filter((id) => N.ativos[id]).map((id) => carregarImg(N.ativos[id])));
  if (!fotos.length) return null;
  const faixa = 72, alto = 900, folga = 12;
  let larguras = fotos.map((f) => Math.round(f.naturalWidth * (alto / f.naturalHeight)));
  let total = larguras.reduce((a, b) => a + b, 0) + folga * (fotos.length + 1);
  const k = Math.min(1, 2400 / total);
  const h = Math.round(alto * k);
  larguras = larguras.map((w) => Math.round(w * k)); total = Math.round(total * k);
  const c = document.createElement('canvas');
  c.width = Math.max(total, 480); c.height = h + faixa + folga;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#141118'; x.fillRect(0, 0, c.width, faixa);
  x.fillStyle = '#ffffff'; x.font = 'bold 44px Arial'; x.textBaseline = 'middle';
  x.fillText((it.nome || 'Personagem').toUpperCase(), 24, faixa / 2);
  let px = Math.round(folga * k);
  fotos.forEach((f, i) => { x.drawImage(f, px, faixa, larguras[i], h); px += larguras[i] + Math.round(folga * k); });
  return c.toDataURL('image/jpeg', 0.9);
}
async function prepararFolhas() {
  for (const b of N.bonecos()) {
    if (!b.refs || !b.refs.length) continue;
    const a = assinaturaFolha(b);
    if (!folhas.has(a)) { const f = await montarFolha(b); if (f) folhas.set(a, f); }
  }
}
// Quem vai com folha de fotos neste enquadramento: só quem está em quadro, só nos modelos que editam a partir de imagens.
function referenciasDoQuadro(r) {
  const mapa = {}, imagens = [];
  if (modeloAtual().modo !== 'edicao') return { mapa, imagens };
  for (const p of r.personagens) {
    if (!p.noQuadro || imagens.length >= MAX_PESSOAS) continue;
    const it = N.item(p.id);
    if (!it || !it.refs || !it.refs.some((id) => N.ativos[id])) continue;
    mapa[p.id] = { n: imagens.length + 2, nome: it.nome || 'this person' };
    imagens.push(folhas.get(assinaturaFolha(it)) || null);
  }
  return { mapa, imagens };
}
function mudouFotos() { soltarManual(); renderSel(); if (E.aba === 'ger') renderGer(); atualizarPrompt(); }
function blocoFotos(it) {
  const refs = (it.refs || []).filter((id) => N.ativos[id]);
  const entrada = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, style: { display: 'none' },
    onchange: async (e) => {
      const arquivos = [...e.target.files].slice(0, MAX_FOTOS - refs.length);
      e.target.value = '';
      try {
        const novas = [];
        for (const a of arquivos) novas.push(N.novoAtivo(await reduzirFoto(a)));
        it.refs = [...refs, ...novas];
        N.commit(); mudouFotos();
        N.aviso(`${novas.length === 1 ? 'Foto guardada' : novas.length + ' fotos guardadas'} em ${it.nome}.`);
      } catch (err) { N.aviso(err.message, true); }
    } });
  const tirar = (id) => {
    it.refs = refs.filter((x) => x !== id);
    if (!E.itens.some((o) => o.ativo === id || (o.refs || []).includes(id))) delete N.ativos[id];
    N.commit(); mudouFotos();
  };
  const semUso = modeloAtual().modo !== 'edicao';
  return el('div', { class: 'fotos-ref' },
    el('span', { class: 'rot' }, 'Fotos do rosto (vão para o Magnific)'),
    el('div', { class: 'fotos' },
      refs.map((id) => el('span', { class: 'foto' }, el('img', { src: N.ativos[id], alt: 'Foto de ' + it.nome }),
        el('button', { title: 'Tirar esta foto', 'aria-label': 'Tirar esta foto', onclick: () => tirar(id) }, '×'))),
      refs.length < MAX_FOTOS ? el('button', { class: 'mais', title: 'Escolher fotos do rosto de ' + it.nome, onclick: () => entrada.click() }, '＋ Foto') : null),
    entrada,
    refs.length && semUso ? el('p', { class: 'nota' }, 'O Mystic não usa as fotos. Para o rosto sair igual, gere com Nano Banana ou GPT Image 2.') : null,
    !refs.length ? el('p', { class: 'nota' }, `Até ${MAX_FOTOS} fotos: de frente, com boa luz, o rosto ocupando boa parte da foto.`) : null);
}
function atualizarPrompt() {
  const r = N.resumoCena(), t = $('#promptFinal');
  if (t && E.ger.manual == null && document.activeElement !== t) t.value = promptAtual(r);
  // avisa, ao lado de cada campo, quem ficou fora do quadro (e por isso não entra no prompt)
  for (const lista of [r.personagens, r.elementos]) for (const x of lista) {
    const n = document.getElementById('fora-' + x.id);
    if (n) n.textContent = x.noQuadro ? '' : 'Fora do quadro agora: não entra no prompt.';
  }
}
// Qualquer mudança em cena, personagens ou estilo devolve o prompt ao automático: ele nunca fica preso num texto antigo.
function soltarManual() {
  if (E.ger.manual == null) return;
  E.ger.manual = null;
  const t = $('#promptFinal'), c = $('#chkManual input');
  if (t) { t.readOnly = true; t.classList.remove('travado'); }
  if (c) c.checked = false;
  const a = $('#avisoManual'); if (a) a.textContent = '';
  N.aviso('O prompt voltou ao automático para incluir o que você mudou.');
}
function mudouCena() { soltarManual(); atualizarPrompt(); }
function estado(txt, tipo = '') {
  const e = $('#estadoGer'); if (!e) return;
  e.className = tipo; e.textContent = txt;
}
function renderGer() {
  const p = $('#p-ger');
  if (E.aba !== 'ger' || digitando(p)) return;
  const g = E.ger, M = modeloAtual(), topo = p.scrollTop;
  const opcoes = [];
  if (M.id === 'mystic') opcoes.push(
    slider('Fidelidade', { min: 0, max: 100, passo: 1, valor: g.forca, un: '%', mudar: (v) => { g.forca = v; }, dica: 'Quanto a imagem segue a composição do quadro' }),
    seletor('Variante', [['realism', 'Realismo'], ['super_real', 'Super real'], ['editorial_portraits', 'Retrato editorial'], ['fluid', 'Fluido'], ['zen', 'Zen'], ['flexible', 'Flexível']], g.mystic, (v) => { g.mystic = v; N.commit(); }),
    seletor('Resolução', [['1k', '1K'], ['2k', '2K'], ['4k', '4K']], g.resolucao, (v) => { g.resolucao = v; N.commit(); }));
  if (M.id === 'gpt2') opcoes.push(
    seletor('Qualidade', [['low', 'Rascunho (mais barato)'], ['medium', 'Média'], ['high', 'Alta (custa mais)']], g.qualidade, (v) => { g.qualidade = v; N.commit(); }),
    seletor('Variações', [[1, '1 imagem'], [2, '2 imagens'], [3, '3 imagens'], [4, '4 imagens']], g.quantidade, (v) => { g.quantidade = +v; N.commit(); }));
  const pers = N.bonecos(), elems = E.itens.filter((i) => i.tipo === 'elemento');
  por(p, 
    secao('A cena',
      campoCena(),
      fila(
        el('button', { id: 'btNarrar', onclick: narrar, title: 'Liga o microfone e escreve o que você falar' }, 'Narrar a cena'),
        botao('Limpar', () => { E.ger.texto = ''; E.ger.textoOriginal = null; soltarManual(); renderGer(); N.commit(); }, '', 'Apaga a descrição da cena')),
      el('p', { id: 'narrandoTexto', class: 'nota' }),
      fila(
        el('button', { id: 'btMelhorar', disabled: melhorando, onclick: melhorarTexto, title: 'Reescreve o que você narrou como uma descrição de cena caprichada' }, melhorando ? 'Melhorando…' : 'Melhorar o texto'),
        g.textoOriginal != null ? botao('Voltar ao meu texto', () => { E.ger.texto = E.ger.textoOriginal; E.ger.textoOriginal = null; soltarManual(); renderGer(); N.commit(); }, '', 'Desfaz a melhoria') : null),
      nota('"Melhorar o texto" pega o que você narrou ou escreveu, junta com quem está em quadro, o plano, a lente e a luz, e devolve uma descrição mais rica. Dá para editar depois.'),
      seletor('Estilo', ESTILOS.map((s) => [s.id, s.nome]), g.estilo, (v) => { E.ger.estilo = v; mudouCena(); N.commit(); })),
    pers.length ? secao('Quem é cada boneco',
      pers.map((b) => [el('label', { class: 'pers' }, el('i', { style: { background: b.cor } }),
        el('input', { type: 'text', value: b.descricao || '', placeholder: b.nome + ': quem é, como está vestido', oninput: (e) => { const it = N.item(b.id); if (it) it.descricao = e.target.value; mudouCena(); }, onchange: () => N.commit() })),
        b.biotipo !== 'crianca' || (b.refs && b.refs.length) ? blocoFotos(b) : null,
        el('p', { class: 'nota fora', id: 'fora-' + b.id })])) : null,
    elems.length ? secao('O que é cada elemento do cenário',
      elems.map((x) => [el('label', { class: 'pers' }, el('i', { style: { background: x.cor || '#8d8a84', borderRadius: '2px' } }),
        el('input', { type: 'text', value: x.descricao || '', placeholder: x.nome + ': o que é de verdade', oninput: (e) => { const it = N.item(x.id); if (it) it.descricao = e.target.value; mudouCena(); }, onchange: () => N.commit() })),
        el('p', { class: 'nota fora', id: 'fora-' + x.id })])) : null,
    secao('Magnific',
      seletor('Modelo', MODELOS.map((m) => [m.id, m.nome]), g.modelo, (v) => { g.modelo = v; N.commit(); renderGer(); }),
      nota(M.nota), ...opcoes,
      check('Descrever câmera e luz no prompt', g.tecnico, (v) => { E.ger.tecnico = v; mudouCena(); N.commit(); }),
      check('Clarear as sombras no quadro de referência', g.legivel !== false, (v) => { E.ger.legivel = v; mudouCena(); N.commit(); }),
      nota('Com as sombras clareadas o gerador enxerga a pose e a direção de cada boneco mesmo em luz dura; a luz da cena vai descrita no texto.')),
    secao('Prompt que será enviado',
      el('textarea', { id: 'promptFinal', class: 'prompt' + (g.manual != null ? ' travado' : ''), readOnly: g.manual == null, spellcheck: false, value: promptAtual(), oninput: (e) => { if (E.ger.manual != null) E.ger.manual = e.target.value; } }),
      el('div', { id: 'chkManual' }, check('Editar o prompt à mão', g.manual != null, (v) => { E.ger.manual = v ? promptAtual() : null; renderGer(); })),
      el('p', { class: 'nota', id: 'avisoManual' }, g.manual != null ? 'Você está editando à mão: o prompt para de acompanhar a câmera. Se mudar a cena, os personagens ou o estilo, ele volta ao automático.' : '')),
    el('button', { id: 'btGerar', class: 'primario', style: { width: '100%', padding: '9px' }, disabled: gerando, onclick: gerar }, gerando ? 'Gerando…' : semServidor ? 'Baixar quadro e copiar prompt' : 'Gerar imagem'),
    semServidor ? null : el('button', { id: 'btLote', style: { width: '100%', marginTop: '6px' }, onclick: abrirLote, title: 'Gera de uma vez uma imagem para cada plano salvo' }, rotuloLote()),
    fila(botao('Baixar quadro', baixarQuadro, '', 'PNG do enquadramento, sem grade nem guias'), botao('Copiar prompt', async () => { await navigator.clipboard.writeText(promptAtual()); N.aviso('Prompt copiado.'); })),
    el('div', { id: 'estadoGer' }, semServidor ? AVISO_ESTATICO : temChave ? '' : 'Falta ligar o Magnific: clique em "Magnific" no topo e cole a chave da API.'),
    el('p', { class: 'nota versao' }, 'Versão do app: ' + ((document.querySelector('meta[name=versao]') || {}).content || 'local')),
    historico.length ? secao('Geradas', el('div', { class: 'galeria' }, historico.flatMap((h) => h.imagens.map((src) => el('button', { onclick: () => abrirImagem(h, src) }, el('img', { src, loading: 'lazy', alt: '' })))))) : null);
  p.scrollTop = topo;
  atualizarNarracao(); atualizarPrompt();
}
function baixarQuadro() {
  const a = el('a', { href: N.capturar(2048, 1, 'image/png', E.ger.legivel !== false), download: 'quadro.png' });
  a.click();
}
async function gerar() {
  if (gerando) return;
  pararNarracao();
  if (semServidor) {
    // sem servidor não dá para gerar aqui: entrega o quadro e o prompt do mesmo instante, para usar em outra ferramenta
    pararNarracao();
    const texto = promptAtual();
    baixarQuadro();
    try { await navigator.clipboard.writeText(texto); estado('Quadro baixado e prompt copiado, os dois deste mesmo enquadramento. Cole numa ferramenta de imagem ou mande para o Claude gerar.', 'ok'); }
    catch { estado('Quadro baixado. Não consegui copiar o prompt sozinho: toque em "Copiar prompt".', 'erro'); }
    return;
  }
  if (!temChave) return abrirChave();
  const g = E.ger, prompt = promptAtual();
  if (!g.texto.trim() && g.manual == null) { estado('Escreva como é a cena antes de gerar.', 'erro'); return; }
  gerando = true; renderGer();
  estado('Enviando o quadro para o Magnific…', 'girando');
  try {
    await prepararFolhas();
    const referencias = referenciasDoQuadro(N.resumoCena()).imagens.filter(Boolean);
    if (referencias.length) estado(`Enviando o quadro e as fotos de ${referencias.length === 1 ? 'uma pessoa' : referencias.length + ' pessoas'} para o Magnific…`, 'girando');
    const quadro = N.capturar(1536, 0.92, 'image/jpeg', E.ger.legivel !== false);
    const item = await comAcesso(() => api.gerar({ modelo: g.modelo, prompt, imagem: quadro, referencias, proporcao: E.cam.proporcao, opcoes: { forca: g.forca, mystic: g.mystic, qualidade: g.qualidade, quantidade: g.quantidade, resolucao: g.resolucao } },
      (seg) => estado(`Gerando no Magnific… ${seg}s`, 'girando')));
    if (!historico.length) await carregarHistorico();
    if (!historico.some((h) => h.id === item.id)) historico.unshift(item);
    gerando = false; renderGer();
    estado(hospedado ? 'Pronto. A imagem ficou guardada na galeria abaixo.' : 'Pronto. A imagem também ficou salva na pasta "geracoes".', 'ok');
    abrirImagem(item, item.imagens[0]);
  } catch (e) {
    gerando = false; renderGer();
    if (e.codigo === 'sem_chave' || (e.status === 401 && e.codigo !== 'senha')) { temChave = e.status === 401 ? temChave : false; estado(e.status === 401 ? 'O Magnific recusou a chave. Confira a chave no botão "Magnific".' : e.message, 'erro'); }
    else estado(e.message, 'erro');
  }
}

// ---------- gerar em lote ----------
// Uma imagem por enquadramento marcado (os planos salvos e, se quiser, o atual), todas com a descrição de cena,
// o estilo e o modelo da aba Gerar. Os quadros são capturados de uma vez, antes de o primeiro pedido sair;
// depois os pedidos andam de três em três e a cena fica livre para continuar sendo mexida.
const LOTE_JUNTOS = 3, LOTE_MAXIMO = 40;
const dlgLote = $('#dlgLote');
let lote = null; // { itens: [{ nome, mini, dados, imagens, estado, seg, erro, item }], rodando, parar, aviso }
const escolha = { marcados: new Set(), porPlano: 1, miniAtual: '' };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function contarLote() {
  const c = { total: 0, prontas: 0, falhas: 0, fila: 0 };
  for (const j of lote ? lote.itens : []) {
    c.total += j.imagens;
    if (j.estado === 'pronta') c.prontas += j.imagens;
    else if (j.estado === 'falhou') c.falhas += j.imagens;
    else if (j.estado === 'fila') c.fila += j.imagens;
  }
  return c;
}
function rotuloLote() {
  if (!lote || !lote.rodando) return 'Gerar em lote…';
  const c = contarLote();
  return `Lote em andamento: ${c.prontas} de ${c.total}`;
}
function opcoesLote() {
  return [{ id: 'atual', nome: 'Enquadramento atual', mini: escolha.miniAtual }, ...E.planos.map((p) => ({ id: p.id, nome: p.nome, mini: p.mini }))];
}
function abrirLote() {
  if (semServidor) return N.aviso(AVISO_ESTATICO, false, 9000);
  pararNarracao();
  if (!lote) {
    // entra marcado o que já está salvo na tira de planos; sem plano salvo, entra o enquadramento atual
    const ids = E.planos.map((p) => p.id);
    escolha.marcados = new Set(ids.length ? ids : ['atual']);
    escolha.miniAtual = N.capturar(320, 0.8);
  }
  renderLote();
  if (!dlgLote.open) dlgLote.showModal();
}
function totalLote() {
  const g = E.ger, n = escolha.marcados.size, total = n * escolha.porPlano;
  const semTexto = !g.texto.trim() && g.manual == null;
  const t = $('#loteTotal'), b = $('#btComecarLote');
  if (!t || !b) return;
  const impede = semTexto || !total || total > LOTE_MAXIMO;
  t.className = semTexto || total > LOTE_MAXIMO ? 'erro' : '';
  t.textContent = semTexto ? 'Escreva como é a cena na aba Gerar antes de montar o lote.'
    : !total ? 'Marque pelo menos um enquadramento.'
    : total > LOTE_MAXIMO ? `São ${total} imagens e o lote vai até ${LOTE_MAXIMO} por vez. Desmarque alguns planos ou diminua as imagens por plano.`
    : `${plural(n, 'enquadramento', 'enquadramentos')} × ${escolha.porPlano} = ${plural(total, 'imagem', 'imagens')}. Cada imagem gasta crédito do Magnific.`;
  b.disabled = impede;
  b.textContent = impede ? 'Gerar' : `Gerar ${plural(total, 'imagem', 'imagens')}`;
}
function renderLote() {
  const corpo = $('#loteCorpo');
  if (lote) return renderAndamento(corpo);
  delete corpo.dataset.assinatura;
  const opcoes = opcoesLote();
  for (const id of [...escolha.marcados]) if (!opcoes.some((o) => o.id === id)) escolha.marcados.delete(id);
  const marcar = (todos) => { escolha.marcados = new Set(todos ? opcoes.map((o) => o.id) : []); renderLote(); };
  por(corpo,
    el('p', null, `Gera uma imagem para cada enquadramento marcado, com a descrição de cena, o estilo e o modelo que estão na aba Gerar (${modeloAtual().nome}).`),
    E.planos.length ? null : nota('Para gerar vários enquadramentos de uma vez, guarde cada um em "＋ Salvar plano", na tira abaixo do quadro. Sem plano salvo, o lote serve para tirar várias versões do enquadramento atual.'),
    el('div', { class: 'lote-lista' }, opcoes.map((o) => el('label', { class: 'lote-item' },
      el('input', { type: 'checkbox', checked: escolha.marcados.has(o.id), onchange: (e) => { if (e.target.checked) escolha.marcados.add(o.id); else escolha.marcados.delete(o.id); totalLote(); } }),
      el('img', { src: o.mini, alt: '' }), el('span', { class: 'nome' }, o.nome)))),
    opcoes.length > 2 ? fila(botao('Marcar todos', () => marcar(true)), botao('Desmarcar todos', () => marcar(false))) : null,
    seletor('Por plano', [[1, '1 imagem'], [2, '2 imagens'], [3, '3 imagens'], [4, '4 imagens']], escolha.porPlano, (v) => { escolha.porPlano = +v; totalLote(); }),
    E.ger.manual != null ? nota('O prompt editado à mão vale só para o enquadramento atual. Cada plano salvo vai com o prompt automático do próprio enquadramento.') : null,
    el('p', { id: 'loteTotal' }),
    el('menu', null, botao('Cancelar', () => dlgLote.close()), el('button', { id: 'btComecarLote', class: 'primario', onclick: comecarLote })));
  totalLote();
}
// Captura o quadro e monta o prompt de cada enquadramento, um atrás do outro, e devolve a câmera para onde estava.
// Não passa pelo desfazer: a câmera só visita cada plano dentro desta função.
function montarLote(ids, porPlano) {
  const g = E.ger, M = modeloAtual(), camOriginal = structuredClone(E.cam);
  const opcoes = { forca: g.forca, mystic: g.mystic, qualidade: g.qualidade, resolucao: g.resolucao };
  const itens = [];
  try {
    for (const id of ids) {
      const pl = id === 'atual' ? null : E.planos.find((x) => x.id === id);
      if (id !== 'atual' && !pl) continue;
      E.cam = pl ? { ...structuredClone(camOriginal), ...structuredClone(pl.cam) } : structuredClone(camOriginal);
      N.layout(); N.aplicarCamera();
      const r = N.resumoCena(), R = referenciasDoQuadro(r);
      const prompt = pl ? montarPrompt(r, { texto: g.texto, estilo: g.estilo, modo: M.modo, tecnico: g.tecnico, legivel: g.legivel !== false, refs: R.mapa }) : promptAtual(r);
      const base = { modelo: g.modelo, prompt, imagem: N.capturar(1536, 0.92, 'image/jpeg', g.legivel !== false), referencias: R.imagens.filter(Boolean), proporcao: E.cam.proporcao };
      const nome = pl ? pl.nome : 'Enquadramento atual', mini = pl ? pl.mini : escolha.miniAtual;
      // o GPT Image devolve várias imagens num pedido só; nos outros modelos cada imagem é um pedido
      if (M.id === 'gpt2') itens.push({ nome, mini, imagens: porPlano, estado: 'fila', dados: { ...base, rotulo: nome, opcoes: { ...opcoes, quantidade: porPlano } } });
      else for (let i = 1; i <= porPlano; i++) {
        const rotulo = porPlano > 1 ? `${nome} · ${i} de ${porPlano}` : nome;
        itens.push({ nome: rotulo, mini, imagens: 1, estado: 'fila', dados: { ...base, rotulo, opcoes: { ...opcoes, quantidade: 1 } } });
      }
    }
  } finally {
    E.cam = camOriginal; N.layout(); N.aplicarCamera(); H.cam();
  }
  return itens;
}
// Na versão hospedada, confere a senha de acesso uma vez antes de sair o primeiro pedido (em vez de perguntar três vezes).
async function liberarLote() {
  if (!temChave) { dlgLote.close(); abrirChave(); return false; }
  if (hospedado) await comAcesso(() => api.historico());
  return true;
}
async function comecarLote() {
  const ids = opcoesLote().map((o) => o.id).filter((id) => escolha.marcados.has(id));
  if (!ids.length) return;
  try { if (!(await liberarLote())) return; }
  catch (e) { const t = $('#loteTotal'); if (t) { t.className = 'erro'; t.textContent = e.message; } return; }
  try { await prepararFolhas(); } catch (e) { const t = $('#loteTotal'); if (t) { t.className = 'erro'; t.textContent = e.message; } return; }
  lote = { itens: montarLote(ids, escolha.porPlano), rodando: false, parar: false, aviso: '' };
  renderLote();
  rodarLote();
}
async function retomarLote(incluirFalhas) {
  if (!lote || lote.rodando) return;
  try { if (!(await liberarLote())) return; }
  catch (e) { lote.aviso = e.message; return atualizarLote(); }
  if (incluirFalhas) for (const j of lote.itens) if (j.estado === 'falhou') { j.estado = 'fila'; j.erro = ''; }
  rodarLote();
}
function novoLote() {
  lote = null;
  escolha.miniAtual = N.capturar(320, 0.8);
  atualizarLote();
}
async function rodarLote() {
  const L = lote;
  if (!L || L.rodando) return;
  L.rodando = true; L.parar = false; L.aviso = '';
  let recusas = 0;
  atualizarLote();
  const um = async () => {
    for (;;) {
      const j = L.parar ? null : L.itens.find((x) => x.estado === 'fila');
      if (!j) return;
      j.estado = 'enviando'; j.seg = 0; j.erro = ''; atualizarLote();
      let saiu = false;
      try {
        const id = await api.enviar(j.dados);
        saiu = true; recusas = 0;
        j.estado = 'gerando'; atualizarLote();
        j.item = await api.acompanhar(id, (seg) => { j.seg = seg; atualizarLote(); });
        j.estado = 'pronta';
        if (!historico.some((h) => h.id === j.item.id)) historico.unshift(j.item);
        renderGer();
      } catch (e) {
        const semChave = e.codigo === 'sem_chave', semSenha = e.status === 401 && e.codigo === 'senha', chaveRecusada = e.status === 401 && !semSenha;
        if (!saiu && (semChave || semSenha || chaveRecusada)) {
          // sem chave ou sem senha nenhum pedido passa: este volta para a fila e o lote para, esperando o conserto
          j.estado = 'fila';
          L.parar = true;
          if (semChave) { temChave = false; marcarChave(); }
          L.aviso = semChave ? 'Falta a chave do Magnific. Cole a chave no botão "Magnific" do topo e continue o lote.'
            : chaveRecusada ? 'O Magnific recusou a chave. Confira a chave no botão "Magnific" do topo e continue o lote.'
            : 'A senha de acesso não foi aceita. Continue o lote para informar de novo.';
        } else {
          j.estado = 'falhou'; j.erro = e.message || 'Não deu certo.';
          if (!saiu && ++recusas >= 3 && !L.parar) { L.parar = true; L.aviso = 'Três pedidos seguidos foram recusados, então o lote parou. O motivo está em cada linha.'; }
        }
      }
      atualizarLote();
    }
  };
  await Promise.all(Array.from({ length: LOTE_JUNTOS }, um));
  L.rodando = false;
  if (lote !== L) return;
  atualizarLote(); renderGer();
  const c = contarLote();
  const partes = [`${c.prontas} de ${plural(c.total, 'imagem pronta', 'imagens prontas')}`];
  if (c.falhas) partes.push(plural(c.falhas, 'falhou', 'falharam'));
  if (c.fila) partes.push(plural(c.fila, 'não saiu', 'não saíram'));
  N.aviso(`Lote ${c.fila ? 'parado' : 'terminado'}: ${partes.join(', ')}.`, c.falhas + c.fila > 0, 9000);
}
function textoDoEstado(j) {
  if (j.estado === 'pronta') return j.imagens > 1 ? `${j.item.imagens.length} prontas` : 'pronta';
  if (j.estado === 'falhou') return j.erro;
  if (j.estado === 'gerando') return j.seg ? `gerando… ${j.seg}s` : 'gerando…';
  if (j.estado === 'enviando') return 'enviando…';
  return lote && !lote.rodando ? 'não saiu' : 'na fila';
}
function atualizarLote() {
  const b = $('#btLote'); if (b) b.textContent = rotuloLote();
  if (dlgLote.open) renderLote();
}
function renderAndamento(corpo) {
  const L = lote, c = contarLote();
  // enquanto só os segundos andam, troca o texto de cada linha no lugar; a janela só é refeita quando algum estado muda
  const assinatura = [L.rodando, L.parar, L.aviso, ...L.itens.map((j) => j.estado)].join('|');
  if (corpo.dataset.assinatura === assinatura) {
    $$('.lote-item .est', corpo).forEach((n, i) => { n.textContent = textoDoEstado(L.itens[i]); });
    return;
  }
  const lista = $('.lote-lista', corpo), topo = lista ? lista.scrollTop : 0;
  const resumo = [`${c.prontas} de ${plural(c.total, 'imagem pronta', 'imagens prontas')}`];
  if (c.falhas) resumo.push(plural(c.falhas, 'falhou', 'falharam'));
  if (!L.rodando && c.fila) resumo.push(plural(c.fila, 'não saiu', 'não saíram'));
  const linha = (j) => {
    const dentro = [el('img', { src: j.estado === 'pronta' ? j.item.imagens[0] : j.mini, alt: '' }), el('span', { class: 'nome' }, j.nome), el('span', { class: 'est' }, textoDoEstado(j))];
    return j.estado === 'pronta'
      ? el('button', { class: 'lote-item sem pronta', title: 'Abrir a imagem', onclick: () => abrirImagem(j.item, j.item.imagens[0]) }, dentro)
      : el('div', { class: 'lote-item sem ' + j.estado }, dentro);
  };
  por(corpo,
    el('p', { id: 'loteResumo', class: L.rodando ? 'girando' : '' }, resumo.join(' · ')),
    L.aviso ? el('p', { class: 'erro' }, L.aviso) : null,
    el('div', { class: 'lote-lista' }, L.itens.map(linha)),
    nota(L.rodando ? 'Deixe esta aba do navegador aberta até o lote terminar. Dá para fechar esta janela e continuar mexendo na cena: o lote usa os quadros que já foram capturados.'
      : hospedado ? 'As imagens prontas ficaram na galeria da aba Gerar.' : 'As imagens prontas ficaram na galeria da aba Gerar e na pasta "geracoes".'),
    el('menu', null, L.rodando
      ? [botao('Fechar janela', () => dlgLote.close()),
        el('button', { class: 'perigo', disabled: L.parar, onclick: () => { L.parar = true; atualizarLote(); }, title: 'Não envia mais pedidos. Os que já saíram vão até o fim.' }, L.parar ? 'Parando…' : 'Parar o lote')]
      : [c.fila ? botao('Continuar o lote', () => retomarLote(false)) : null,
        c.falhas ? botao('Tentar de novo as que falharam', () => retomarLote(true)) : null,
        botao('Novo lote', novoLote),
        botao('Fechar', () => dlgLote.close(), 'primario')]));
  corpo.dataset.assinatura = assinatura;
  const nova = $('.lote-lista', corpo); if (nova) nova.scrollTop = topo;
}

// ---------- narração por voz ----------
// Usa o reconhecimento de fala do próprio navegador (Chrome no computador e no Android). Precisa de internet.
let rec = null, narrando = false, parcial = '';
function campoCena() {
  const c = area('', E.ger.texto, (v) => { E.ger.texto = v; mudouCena(); }, 'Descreva ou narre a cena: lugar, época, hora do dia, clima, figurino, o que está acontecendo, o que cada um sente…');
  const t = c.querySelector('textarea'); t.id = 'textoCena'; t.rows = 6;
  return c;
}
function atualizarNarracao() {
  const b = $('#btNarrar'), l = $('#narrandoTexto');
  if (b) { b.classList.toggle('gravando', narrando); b.textContent = narrando ? 'Parar de narrar' : 'Narrar a cena'; }
  if (l) { l.classList.toggle('ouvindo', narrando); l.textContent = narrando ? (parcial ? '… ' + parcial : 'Ouvindo. Pode falar, eu vou escrevendo.') : ''; }
}
function acrescentarFala(fala) {
  fala = fala.trim(); if (!fala) return;
  fala = fala.charAt(0).toUpperCase() + fala.slice(1);
  const base = E.ger.texto.trim();
  E.ger.texto = base ? base + (/[.!?…:;,]$/.test(base) ? ' ' : '. ') + fala : fala;
  const a = $('#textoCena');
  if (a) { a.value = E.ger.texto; a.scrollTop = a.scrollHeight; }
  mudouCena();
}
function pararNarracao() {
  if (!narrando) return;
  narrando = false;
  try { rec.stop(); } catch {}
  atualizarNarracao(); N.commit();
}
function narrar() {
  if (narrando) return pararNarracao();
  const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Reconhecimento) return N.aviso('Este navegador não tem ditado por voz. Abra no Chrome para narrar a cena.', true);
  rec = new Reconhecimento();
  rec.lang = 'pt-BR'; rec.interimResults = true; rec.maxAlternatives = 1;
  rec.continuous = !TOQUE; // no Android o modo contínuo repete trechos; lá cada frase encerra e o ditado religa sozinho
  rec.onresult = (e) => {
    parcial = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) acrescentarFala(r[0].transcript); else parcial += r[0].transcript;
    }
    atualizarNarracao();
  };
  rec.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return; // silêncio ou parada pedida: segue o fluxo normal
    narrando = false; atualizarNarracao();
    N.aviso(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'O microfone está bloqueado. Libere o microfone para este site nas permissões do navegador.'
      : e.error === 'network' ? 'O ditado por voz precisa de internet.'
      : e.error === 'audio-capture' ? 'Não achei nenhum microfone neste aparelho.' : 'O ditado parou (' + e.error + ').', true, 8000);
  };
  rec.onend = () => {
    parcial = '';
    if (narrando) { try { rec.start(); } catch { narrando = false; } } // pausa longa encerra o ditado: religa enquanto o botão estiver ligado
    atualizarNarracao();
    if (!narrando) N.commit();
  };
  narrando = true; parcial = '';
  try { rec.start(); } catch { narrando = false; N.aviso('Não consegui ligar o microfone.', true); }
  atualizarNarracao();
}

// ---------- melhorar o texto da cena ----------
let melhorando = false;
// O que vai para o melhorador: a narração e, em seguida, o que a cena 3D já define (para ele não inventar outra câmera).
function contextoDaCena(narracao) {
  const r = N.resumoCena(), T = N.classificarPlano(), c = E.cam;
  const onde = { left: 'à esquerda', 'center-left': 'ao centro, mais à esquerda', center: 'no centro', 'center-right': 'ao centro, mais à direita', right: 'à direita' };
  const linhas = [];
  const pers = r.personagens.filter((p) => p.noQuadro && p.descricao).map((p) => `${onde[p.posicao]}, ${p.descricao}`);
  if (pers.length) linhas.push('Personagens em quadro: ' + pers.join('; ') + '.');
  const angulo = c.tilt < -60 ? 'vista de cima' : c.tilt < -14 ? 'câmera alta olhando para baixo' : c.tilt > 14 ? 'câmera baixa olhando para cima' : 'câmera na altura dos olhos';
  linhas.push(`Enquadramento: ${T.nome.toLowerCase()}, lente ${Math.round(c.focal)} mm, ${angulo}.`);
  const esquema = PRESETS_LUZ.find((p) => p.id === E.amb.esquema);
  if (esquema) linhas.push(`Luz: ${esquema.nome.toLowerCase()} (${esquema.desc.toLowerCase()}).`);
  const contexto = linhas.join(' ');
  return narracao.slice(0, Math.max(200, 2480 - contexto.length)) + '\n\n' + contexto;
}
async function melhorarTexto() {
  if (melhorando) return;
  if (semServidor) return N.aviso('Melhorar o texto usa o Magnific, que só está ligado no computador do estúdio. Aqui dá para narrar e copiar o prompt.', false, 9000);
  pararNarracao();
  const g = E.ger, meu = g.texto.trim();
  if (!meu) return N.aviso('Narre ou escreva a cena primeiro.');
  if (!temChave) return abrirChave();
  melhorando = true; renderGer(); estado('Melhorando o texto no Magnific…', 'girando');
  try {
    const r = await comAcesso(() => api.melhorar(contextoDaCena(meu)));
    E.ger.textoOriginal = meu; E.ger.texto = r.texto; soltarManual();
    melhorando = false; document.activeElement && document.activeElement.blur(); renderGer(); N.commit();
    estado('Texto melhorado. Leia e ajuste o que quiser; "Voltar ao meu texto" desfaz.', 'ok');
  } catch (e) {
    melhorando = false; renderGer(); estado(e.message, 'erro');
  }
}

// ---------- senha de acesso (só na versão hospedada) ----------
const dlgAcesso = $('#dlgAcesso');
let resolverAcesso = null;
function pedirSenha(msg = '') {
  $('#inAcesso').value = ''; $('#acessoEstado').textContent = msg;
  dlgAcesso.showModal();
  return new Promise((ok) => { resolverAcesso = ok; });
}
$('#btEntrar').addEventListener('click', () => { const v = $('#inAcesso').value.trim(); if (!v) return; acesso.guardar(v); dlgAcesso.close('entrar'); });
$('#inAcesso').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#btEntrar').click(); } });
dlgAcesso.addEventListener('close', () => { const f = resolverAcesso; resolverAcesso = null; if (f) f(dlgAcesso.returnValue === 'entrar'); });
// Roda uma chamada ao servidor; se ele pedir a senha de acesso, pergunta e tenta de novo.
async function comAcesso(chamada) {
  for (let tentativa = 0; ; tentativa++) {
    try { return await chamada(); }
    catch (e) {
      if (e.status !== 401 || e.codigo !== 'senha' || tentativa >= 2) throw e;
      if (!(await pedirSenha(tentativa ? 'Senha incorreta. Tente de novo.' : ''))) throw new Error('Geração cancelada: faltou a senha de acesso.');
    }
  }
}
async function carregarHistorico() { try { historico = await api.historico(); renderGer(); } catch {} }

// ---------- diálogos ----------
const dlgImg = $('#dlgImg');
let imgAtual = null;
function abrirImagem(h, src) {
  imgAtual = { h, src, ver: 'gerada' };
  $('#imgPrompt').textContent = h.prompt;
  $('#imgMeta').textContent = `${h.rotulo ? h.rotulo + ' · ' : ''}${(MODELOS.find((m) => m.id === h.modelo) || { nome: h.modelo }).nome} · ${new Date(h.quando).toLocaleString('pt-BR')}`;
  $('#imgBaixar').href = src;
  mostrarVer();
  if (!dlgImg.open) dlgImg.showModal();
}
function mostrarVer() {
  $('#imgGrande').src = imgAtual.ver === 'gerada' ? imgAtual.src : imgAtual.h.quadro;
  for (const b of $$('#imgAlterna button')) b.classList.toggle('ativo', b.dataset.ver === imgAtual.ver);
}
$('#imgAlterna').addEventListener('click', (e) => { if (e.target.dataset.ver) { imgAtual.ver = e.target.dataset.ver; mostrarVer(); } });
$('#imgFechar').addEventListener('click', () => dlgImg.close());
dlgImg.addEventListener('click', (e) => { if (e.target === dlgImg) dlgImg.close(); });

const dlgChave = $('#dlgChave');
function abrirChave() {
  if (semServidor) return N.aviso(AVISO_ESTATICO, false, 9000);
  $('#inChave').value = '';
  if (hospedado) $('#chaveOnde').textContent = 'Cole aqui a chave da API. Ela fica guardada no servidor do estúdio, protegida pela senha de acesso, e nunca aparece na página.';
  $('#chaveEstado').textContent = temChave ? 'Já existe uma chave salva neste computador. Colar outra substitui a atual.' : 'Nenhuma chave salva ainda.';
  dlgChave.showModal();
}
function marcarChave() { $('#btMagnific .led').className = 'led ' + (semServidor ? '' : temChave ? 'ok' : 'falta'); }
$('#btMagnific').addEventListener('click', abrirChave);
$('#btSalvarChave').addEventListener('click', async () => {
  const v = $('#inChave').value.trim();
  if (!v) { $('#chaveEstado').textContent = 'Cole a chave antes de salvar.'; return; }
  try { await comAcesso(() => api.salvarChave(v)); temChave = true; marcarChave(); dlgChave.close(); N.aviso(hospedado ? 'Chave do Magnific salva no servidor do estúdio.' : 'Chave do Magnific salva neste computador.'); renderGer(); }
  catch (e) { $('#chaveEstado').textContent = e.message; }
});

// ---------- planos salvos ----------
function renderPlanos() {
  $('#planos').replaceChildren(
    el('button', { class: 'novo', onclick: N.salvarPlano, title: 'Guardar o enquadramento atual' }, '＋ Salvar plano'),
    ...E.planos.map((pl) => el('div', { class: 'plano', title: 'Voltar a este enquadramento', onclick: () => N.aplicarPlano(pl.id) },
      el('img', { src: pl.mini, alt: '' }), el('span', { class: 'rot' }, pl.nome),
      el('button', { class: 'x', title: 'Remover', onclick: (e) => { e.stopPropagation(); N.removerPlano(pl.id); } }, '✕'))));
}

// ---------- teclado ----------
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select') || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? N.refazer() : N.desfazer(); }
  else if (ctrl && k === 'y') { e.preventDefault(); N.refazer(); }
  else if (ctrl && k === 'd') { e.preventDefault(); N.duplicar(); }
  else if (ctrl) return;
  else if (k === 'w') { N.setPosar(false); N.setModo('translate'); }
  else if (k === 'e') { N.setPosar(false); N.setModo('rotate'); }
  else if (k === 'r') { N.setPosar(false); N.setModo('scale'); }
  else if (k === 'p') N.setPosar(!E.posar);
  else if (k === 'f') N.focarEm();
  else if (k === 'g') { E.guias.grade = !E.guias.grade; renderBarra(); }
  else if (k === 'tab') { e.preventDefault(); N.setVista(E.vista === 'camera' ? 'cena' : 'camera'); }
  else if (k === 'delete' || k === 'backspace') { if (E.sel && E.sel !== 'camera') N.remover(); }
  else if (k === 'escape') N.selecionar(null);
});

// ---------- ligação com o núcleo ----------
H.barra = renderBarra;
H.lista = renderLista;
H.sel = () => { renderSel(); if (E.aba === 'luz') renderLuz(); };
H.cam = () => { renderCam(); if (E.aba === 'ger') atualizarPrompt(); };
H.luz = renderLuz;
H.ger = renderGer;
H.planos = renderPlanos;
H.hud = renderHud;
H.tudo = () => { renderBarra(); renderLista(); renderAbas(); renderSel(); renderCam(); renderLuz(); renderGer(); renderPlanos(); renderHud(); };

N.iniciar();
api.config().then((c) => { temChave = !!c.temChave; hospedado = !!c.hospedado; marcarChave(); renderGer(); }).catch(() => { semServidor = true; marcarChave(); renderGer(); });
carregarHistorico();
CELULAR.addEventListener('change', () => { renderAbas(); N.layout(); });
window.enq = N;
