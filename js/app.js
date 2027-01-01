/* Interface. Todo texto vindo de dados entra por textContent (função h), nunca por innerHTML. */
(function () {
  const BS = globalThis.BeachScore;
  const $ = (id) => document.getElementById(id);
  const FUSO = "America/Sao_Paulo";
  const CHAVE_PREF = "beachscore:preferencias:v1";
  const TOP_RANKING = 10;
  const SITE = "https://philiperf.github.io/BEACH_score/";

  // ---------- utilidades ----------
  function h(tag, props, ...filhos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k === "style") Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...filhos.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false));
    return el;
  }
  const num = (v, casas = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const med = (v, casas, unidade) => (typeof v === "number" ? num(v, casas) + unidade.replace(" ", "\u00a0") : "sem dado");
  // A estimativa por praia não tem precisão para dizer "0,0 m".
  const altura = (v) => (typeof v === "number" && v < 0.1 ? "até 0,1\u00a0m" : med(v, 1, " m"));
  const fmt = (opcoes) => new Intl.DateTimeFormat("pt-BR", Object.assign({ timeZone: FUSO }, opcoes));
  const F_HORA = fmt({ hour: "2-digit", hourCycle: "h23" });
  const F_RELOGIO = fmt({ hour: "2-digit", minute: "2-digit" });
  const F_DIA = fmt({ weekday: "long", day: "2-digit", month: "2-digit" });
  const F_DIA_CURTO = fmt({ weekday: "short" });
  const F_CURTA = fmt({ day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const F_CHAVE = fmt({ year: "numeric", month: "2-digit", day: "2-digit" });
  const horario = (t) => F_RELOGIO.format(t * 1000).replace(":", "h");
  const hora = (t) => F_HORA.format(t * 1000).replace(/\D/g, "");
  const chaveDia = (t) => F_CHAVE.format(t * 1000);
  const ROSA = ["norte", "nordeste", "leste", "sudeste", "sul", "sudoeste", "oeste", "noroeste"];
  const rumo = (g) => ROSA[Math.round(g / 45) % 8];

  function nomeDia(t) {
    const agora = Date.now() / 1000;
    if (chaveDia(t) === chaveDia(agora)) return "Hoje";
    if (chaveDia(t) === chaveDia(agora + 86400)) return "Amanhã";
    const s = F_DIA.format(t * 1000);
    return s[0].toUpperCase() + s.slice(1);
  }
  const rotuloHora = (s) => (s.agora ? "Agora" : s.fim - s.inicio <= 3600 ? `${hora(s.inicio)}h` : `${hora(s.inicio)}–${hora(s.fim)}h`);
  const rotuloCompleto = (s) => (s.agora ? "Agora" : `${nomeDia(s.inicio)}, ${rotuloHora(s)}`);

  // ---------- estado ----------
  const estado = {
    pref: Object.assign({
      perfil: "geral", passo: 2, horizonte: 48, regiao: "", facil: false, foco: "", modo: "nota", movimento: "auto",
      camada: "nota", ruas: false, animado: !matchMedia("(prefers-reduced-motion: reduce)").matches, // opções do mapa
      favoritas: [], soFavoritas: false,
      pesos: null, // {clima, mar, atracoes, acesso}; null = pesos do perfil
    }, lerPref()),
    dados: null,
    intervalos: [],
    notas: [], // notas[praia][intervalo]
    sel: 0,
    todas: false,
    aberta: null, // id da praia no diálogo
    eu: null, // {lat, lon} de quem usa; nunca é gravado nem enviado
    raio: 10, // km; 0 = qualquer distância
    comparar: null, // [id, id]; null = as duas melhores
    planos: null, plano: 0, // roteiros de "Meu dia"
    recado: "", // aviso de link compartilhado
  };
  function lerPref() {
    try {
      const p = JSON.parse(localStorage.getItem(CHAVE_PREF)) || {};
      if (p.regiao === "mar" || p.regiao === "Baías") p.regiao = ""; // opções antigas, que escondiam o oeste
      if (p.movimento === "normal") p.movimento = "auto";
      if (!Array.isArray(p.favoritas)) p.favoritas = [];
      // Pesos salvos antes de existir "acesso" entram com o peso do perfil.
      if (p.pesos && p.pesos.acesso === undefined) p.pesos.acesso = BS.PERFIS[p.perfil || "geral"].categorias.acesso;
      return p;
    } catch { return {}; }
  }
  function gravarPref() {
    try { localStorage.setItem(CHAVE_PREF, JSON.stringify(estado.pref)); } catch { /* modo privado */ }
  }

  const visiveis = () => BS.PRAIAS.map((praia, i) => ({ praia, i }))
    .filter(({ praia }) => (estado.pref.regiao === "aberto" ? !praia.baia && !praia.lagoa : !estado.pref.regiao || praia.regiao === estado.pref.regiao) && (!estado.pref.facil || praia.acesso === "facil")
      && (!estado.pref.foco || praia.focos.includes(estado.pref.foco))
      && (!estado.pref.soFavoritas || ehFavorita(praia))
      && (!estado.eu || !estado.raio || distancia(praia) <= estado.raio));
  const ehFavorita = (praia) => estado.pref.favoritas.includes(praia.id);
  const distancia = (praia) => BS.distanciaKm(estado.eu.lat, estado.eu.lon, praia.lat, praia.lon);
  const textoKm = (km) => `${num(km, km < 10 ? 1 : 0)}\u00a0km`;
  const ordem = (r) => (valorDe(r) ? valorDe(r).ordem : -1);
  const ordenadas = (s) => visiveis()
    .map(({ praia, i }) => ({ praia, i, r: estado.notas[i][s] }))
    .sort((a, b) => ordem(b.r) - ordem(a.r) || (b.r ? b.r.base : 0) - (a.r ? a.r.base : 0));

  function calcular() {
    const { dados, pref } = estado;
    const antes = estado.intervalos[estado.sel];
    estado.intervalos = BS.montarIntervalos(dados.horas[0], Date.now() / 1000, pref.passo, pref.horizonte);
    estado.notas = BS.PRAIAS.map((praia, i) =>
      estado.intervalos.map((s) => BS.avaliar(praia, BS.agregar(s.indices.map((k) => dados.horas[i][k])), pref.perfil, pref.pesos, pref.movimento)));
    // Mantém o horário escolhido quando muda o passo ou os dados.
    const alvo = antes && !antes.agora ? estado.intervalos.findIndex((s) => s.inicio <= antes.inicio && antes.inicio < s.fim) : 0;
    estado.sel = Math.max(0, alvo);
  }

  // ---------- partes reutilizadas ----------
  // Escala contínua de vermelho a verde, passando por laranja e amarelo. [nota, r, g, b]
  const ESCALA = [
    [0, 179, 38, 43], [2, 214, 59, 47], [4, 239, 122, 44], [5.5, 246, 181, 46],
    [6.8, 227, 208, 60], [8, 140, 198, 63], [10, 31, 154, 72],
  ];
  const luminancia = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
  /** Estilo {background, color} para uma nota de 0 a 10, com a tinta de maior contraste. */
  function corNota(nota) {
    const k = Math.max(1, ESCALA.findIndex(([n]) => nota <= n));
    const [n0, ...a] = ESCALA[k - 1], [n1, ...b] = ESCALA[k];
    const f = Math.min(1, Math.max(0, (nota - n0) / (n1 - n0)));
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * f));
    return comTinta(c);
  }
  function comTinta(c) {
    const L = luminancia(c);
    return { background: `rgb(${c.join(" ")})`, color: 1.05 / (L + 0.05) > (L + 0.05) / 0.063 ? "#ffffff" : "#0f1d22" };
  }

  /** O que mostrar de uma avaliação no modo escolhido: texto, cor (0 a 10) e valor de ordenação. */
  function valorDe(r, modo = estado.pref.modo) {
    if (!r) return null;
    if (modo === "agua") {
      const agua = r.valores.agua;
      if (typeof agua !== "number") return null;
      return { texto: `${num(agua)}°`, cor: r.fatores.find((f) => f.id === "agua").sub / 10, ordem: agua };
    }
    const n = modo === "nota" ? r.nota : r.categorias[modo].nota;
    return n === null ? null : { texto: num(n, 1), cor: n, ordem: n };
  }
  /** Propriedades e texto de um elemento que mostra um valor sobre a cor da nota. */
  function selo(tag, classe, v, props, ...filhos) {
    return h(tag, Object.assign({ class: v ? classe : `${classe} n-sem`, style: v ? corNota(v.cor) : undefined }, props), v ? v.texto : "–", ...filhos);
  }
  const textoNota = (r) => (r ? num(r.nota, 1) : "–");
  const textoDe = (r) => (valorDe(r) ? valorDe(r).texto : "–");
  const partes = (r) => h("span", { class: "partes" }, Object.values(r.categorias).filter((c) => c.nota !== null).map((c) =>
    h("span", {}, h("i", { style: { background: corNota(c.nota).background } }), `${c.nome.split(" ")[0]} `, h("b", {}, num(c.nota, 1)))));
  const ACESSO = { trilha: "por trilha", barco: "de barco" };

  const nomeVento = (v) => BS.nivelVento(v.vento)?.nome.toLowerCase() || "";
  function medidas(v, praia) {
    return [
      typeof v.sensacao === "number" && `sensação ${num(v.sensacao)}°`,
      typeof v.agua === "number" && `água ${num(v.agua)}°`,
      typeof v.onda === "number" && `ondas ${altura(v.onda)}${praia && /^(muito )?agitada/.test(BS.ventoNaAgua(praia, v)?.superficie) ? `, superfície ${BS.ventoNaAgua(praia, v).superficie}` : ""}`,
      typeof v.vento === "number" && `vento ${nomeVento(v)}, ${num(v.vento)} km/h`,
      typeof v.chuvaProb === "number" && `chuva ${num(v.chuvaProb)}%`,
    ].filter(Boolean).join(" · ");
  }

  const ELOGIO = {
    ondas: "mar no ponto", sensacao: "temperatura agradável", chuva: "pouca chance de chuva", vento: "vento fraco",
    nuvens: "céu aberto", agua: "água boa", uv: "sol sem exagero", limpeza: "água própria para banho",
    areia: "faixa de areia larga",
  };
  const PORÉM = {
    ondas: "as ondas", sensacao: "a temperatura", chuva: "a chance de chuva", vento: "o vento",
    nuvens: "as nuvens", agua: "a temperatura da água", uv: "o UV alto",
    limpeza: "a água imprópria em parte da praia", posChuva: "a chuva dos dias anteriores", mare: "a maré alta",
    areia: "a pouca areia",
  };
  function porque(r) {
    const com = [r.categorias.clima, r.categorias.mar].flatMap((c) =>
      c.fatores.filter((f) => f.sub !== null).map((f) => ({ id: f.id, sub: f.sub, peso: (f.peso * c.peso) / 100 })));
    const bons = com.filter((f) => f.sub >= 80 && ELOGIO[f.id]).sort((a, b) => b.peso - a.peso).slice(0, 3).map((f) => ELOGIO[f.id]);
    const ruim = com.filter((f) => f.sub < 60).sort((a, b) => (100 - b.sub) * b.peso - (100 - a.sub) * a.peso)[0];
    const lista = bons.length > 1 ? `${bons.slice(0, -1).join(", ")} e ${bons[bons.length - 1]}` : bons[0];
    const s = [lista && `${lista[0].toUpperCase()}${lista.slice(1)}.`, ruim && `O que mais pesa contra: ${PORÉM[ruim.id]}.`];
    return s.filter(Boolean).join(" ");
  }

  // ---------- desenho ----------
  function porDia(lista) {
    const grupos = [];
    lista.forEach((s, i) => {
      const k = chaveDia(s.inicio);
      const g = grupos[grupos.length - 1];
      if (g && g.k === k) g.itens.push({ s, i });
      else grupos.push({ k, nome: nomeDia(s.inicio), itens: [{ s, i }] });
    });
    return grupos;
  }

  function desenharFaixa() {
    const rolagem = $("faixa").scrollLeft;
    $("faixa").replaceChildren(...porDia(estado.intervalos).map((g) =>
      h("section", { class: "dia" }, h("h2", {}, g.nome),
        h("div", {}, g.itens.map(({ s, i }) => {
          const melhor = ordenadas(i)[0];
          return h("button", {
            type: "button", class: "hora", "aria-pressed": String(i === estado.sel),
            "aria-label": `${rotuloCompleto(s)}: melhor ${textoDe(melhor && melhor.r)}`,
            onclick: () => escolher(i),
          }, rotuloHora(s), selo("b", "", valorDe(melhor && melhor.r)));
        })))));
    $("faixa").scrollLeft = rolagem;
  }

  function vazio() {
    if (estado.pref.soFavoritas && !estado.pref.favoritas.length) return "Você ainda não tem favoritas. Abra uma praia e toque em ☆ Favoritar.";
    return estado.eu && estado.raio ? "Nenhuma praia com esses filtros nessa distância." : "Nenhuma praia com esses filtros.";
  }

  function desenharDestaque(lista) {
    const s = estado.intervalos[estado.sel];
    const { praia, r } = lista[0] || {};
    if (!r) { $("destaque").replaceChildren(h("p", {}, vazio())); return; }
    const outras = lista.slice(1, 3).filter((x) => x.r).map((x) => `${x.praia.nome} (${textoDe(x.r)})`);
    const v = valorDe(r);
    const MELHOR = { nota: "a melhor é", clima: "o melhor clima é em", mar: "o melhor mar é em", atracoes: "a melhor em atrações é", acesso: "a mais tranquila de chegar é", agua: "a água mais quente é em" };
    const ruim = estado.pref.modo !== "agua" && v && v.cor < 5;
    $("destaque").replaceChildren(
      selo("div", "nota-grande", v, null, h("small", {}, estado.pref.modo === "agua" ? "água" : v ? BS.nivel(v.cor).nome : "sem dado")),
      h("div", {},
        h("p", { class: "quando" }, `${rotuloCompleto(s)}, ${ruim ? "nenhuma praia está boa. A menos ruim:" : MELHOR[estado.pref.modo]}`),
        h("h2", {}, praia.nome),
        h("p", { class: "resumo" }, porque(r), outras.length ? ` Depois: ${outras.join(" e ")}.` : ""),
        partes(r),
        typeof r.valores.agua === "number" ? h("p", { class: "quando", style: { marginTop: "6px" } }, `Água do mar a ${num(r.valores.agua)} °C. Bom para: ${praia.focos.map((f) => BS.FOCOS[f].toLowerCase()).join(", ")}.`) : null,
        h("button", { type: "button", onclick: () => abrir(praia.id) }, "Ver detalhes")));
  }

  function desenharRanking(lista) {
    const mostrar = estado.todas ? lista : lista.slice(0, TOP_RANKING);
    $("t-ranking").textContent = `Ranking: ${rotuloCompleto(estado.intervalos[estado.sel])}`;
    $("ranking").replaceChildren(...mostrar.map(({ praia, r }, k) =>
      h("li", {}, h("button", { type: "button", onclick: () => abrir(praia.id) },
        h("span", { class: "pos" }, String(k + 1)),
        selo("span", "n", valorDe(r)),
        h("span", {},
          h("span", { class: "nome" }, praia.nome, ehFavorita(praia) && h("i", { class: "estrela", role: "img", "aria-label": "favorita" }, "★"),
            h("span", {}, [estado.eu && `a ${textoKm(distancia(praia))}`, praia.regiao, ACESSO[praia.acesso]].filter(Boolean).join(", "))),
          r && partes(r),
          h("span", { class: "medidas" }, r ? medidas(r.valores, praia) : "Sem dados suficientes"),
          r && r.alertas.length ? [h("br"), h("span", { class: "alerta" }, `⚠ ${r.alertas[0].texto}`)] : null)))));
    $("ver-todas").hidden = lista.length <= TOP_RANKING;
    $("ver-todas").textContent = estado.todas ? "Mostrar só as 10 melhores" : `Ver todas as ${lista.length} praias`;
  }

  function desenharGrade(lista) {
    const grupos = porDia(estado.intervalos);
    const thead = h("thead", {},
      h("tr", {}, h("td", { class: "canto", style: { cursor: "default", outline: "none" } }),
        grupos.map((g) => h("th", { colspan: g.itens.length, scope: "colgroup" }, g.nome.slice(0, g.itens.length < 2 ? 6 : undefined)))),
      h("tr", {}, h("th", { class: "canto", scope: "col" }, "Praia"),
        estado.intervalos.map((s, i) => h("th", { class: "h", scope: "col" },
          h("button", { type: "button", "aria-pressed": String(i === estado.sel), onclick: () => escolher(i) }, rotuloHora(s))))));
    const tbody = h("tbody", {}, lista.map(({ praia, i }) => h("tr", {},
      h("th", { scope: "row" }, h("button", { type: "button", onclick: () => abrir(praia.id) }, praia.nome)),
      estado.notas[i].map((r, s) => selo("td", "", valorDe(r), { "data-p": praia.id, "data-s": s })))));
    const { scrollLeft, scrollTop } = $("grade");
    $("grade").replaceChildren(h("table", {}, thead, tbody));
    Object.assign($("grade"), { scrollLeft, scrollTop });
  }

  // Mapa: criado uma vez; depois só mudam os pinos, o vento e a legenda.
  const CAMADAS = {
    // rampa: do menor ao maior valor, um matiz só. No mar a cor é a força e o número é a altura.
    mar: { nome: "Ondas", rampa: ["#dbf3ee", "#98d6ca", "#46a596", "#14705f", "#06403a"], valor: (v) => v.forca, texto: (v) => num(v.onda, 1) },
    vento: { nome: "Vento", unidade: "km/h", rampa: ["#e4defa", "#b3a3ee", "#7b62d6", "#4a2ba6", "#2d1570"], valor: (v) => v.vento },
    ar: { nome: "Temperatura do ar", unidade: "°C", rampa: ["#ffe9cf", "#fdc48a", "#f2913f", "#c75c14", "#7f3107"], valor: (v) => v.temp },
    agua: { nome: "Temperatura da água", unidade: "°C", rampa: ["#d9ebfd", "#9dc8f7", "#519ced", "#1b64be", "#0e3d7e"], valor: (v) => v.agua },
  };
  const temNumero = (v) => typeof v === "number";
  // Régua do vento: de 0 a 50 km/h, repartida nas faixas de BS.NIVEIS_VENTO.
  const VENTO_MAX = 50;
  const FAIXAS_VENTO = BS.NIVEIS_VENTO.map((n, i, t) => {
    const de = i ? t[i - 1].ate : 0, ate = Math.min(n.ate, VENTO_MAX);
    return { ...n, inicio: (100 * de) / VENTO_MAX, largura: (100 * (ate - de)) / VENTO_MAX, meio: (50 * (de + ate)) / VENTO_MAX };
  });
  /** Escala da camada. O vento é fixo; as temperaturas vão do mínimo ao máximo do período todo, para comparar horários. */
  function faixaDe(id) {
    if (id === "vento") return [0, VENTO_MAX];
    if (id === "mar") return [0, 2];
    const todos = estado.notas.flat().filter(Boolean).map((r) => CAMADAS[id].valor(r.valores)).filter(temNumero);
    if (!todos.length) return [0, 1];
    const min = Math.floor(Math.min(...todos)), max = Math.ceil(Math.max(...todos));
    return [min, Math.max(max, min + 4)];
  }
  function corRampa(rampa, f) {
    const x = Math.min(1, Math.max(0, f)) * (rampa.length - 1), k = Math.min(rampa.length - 2, Math.floor(x));
    const canal = (cor, i) => parseInt(cor.slice(1 + 2 * i, 3 + 2 * i), 16);
    return comTinta([0, 1, 2].map((i) => Math.round(canal(rampa[k], i) + (canal(rampa[k + 1], i) - canal(rampa[k], i)) * (x - k))));
  }
  const deOnde = (v, praia) => ({ mar: "vindo do mar", terra: "vindo da terra", lado: "de lado para a praia" })[BS.ventoNaAgua(praia, v)?.lado] || "";

  let mapa;
  function desenharMapa(lista) {
    const { camada, ruas, animado } = estado.pref;
    if (!mapa) {
      mapa = BS.criarMapa($("mapa"));
      mapa.fundo(ruas && !BS.PREVISAO_GRAVADA);
      enquadrar();
    }
    const c = CAMADAS[camada];
    const [min, max] = c ? faixaDe(camada) : [];
    mapa.pinos(lista.map(({ praia, r }, k) => {
      const tamanho = c ? 32 : k < 5 ? 38 : 30;
      const valor = c && r ? c.valor(r.valores) : null;
      const v = c ? (temNumero(valor) ? { texto: c.texto ? c.texto(r.valores) : num(valor) + (camada === "vento" ? "" : "°"), estilo: corRampa(c.rampa, (valor - min) / (max - min)) } : null)
        : valorDe(r) && { texto: valorDe(r).texto, estilo: corNota(valorDe(r).cor) };
      const comSeta = (camada === "vento" || camada === "mar") && v && temNumero(r.valores.ventoDir);
      return {
        praia, tamanho, ordem: lista.length - k, aoClicar: () => abrir(praia.id),
        titulo: `${praia.nome}: ${!v ? "sem dado" : camada === "mar" ? fraseMar(praia, r.valores) : comSeta ? `vento de ${rumo(r.valores.ventoDir)} a ${v.texto} km/h, ${deOnde(r.valores, praia)}` : v.texto}`,
        el: h("div", { class: `pino${v ? "" : " n-sem"}`, style: Object.assign({ width: `${tamanho}px`, height: `${tamanho}px` }, v && v.estilo) },
          comSeta && h("i", { class: "seta", style: { transform: `rotate(${Math.round(r.valores.ventoDir + 180)}deg)` } }),
          v ? v.texto : "–", h("span", { class: "nome-pino" }, praia.nome)),
      };
    }));

    // O fluxo usa todas as praias, mesmo as escondidas pelos filtros.
    const amostras = camada === "vento" ? BS.PRAIAS.map((p, i) => ({ p, r: estado.notas[i][estado.sel] }))
      .filter(({ r }) => r && temNumero(r.valores.vento) && temNumero(r.valores.ventoDir))
      .map(({ p, r }) => Object.assign({ lat: p.lat, lon: p.lon }, BS.componentes(r.valores.vento, r.valores.ventoDir))) : null;
    mapa.vento(amostras, animado);
    $("animar").hidden = !amostras || !amostras.length;
    $("animar").textContent = animado ? "Parar animação" : "Animar o vento";
    $("resumo-mapa").textContent = `${rotuloCompleto(estado.intervalos[estado.sel])}. ${resumoCamada(camada, lista, amostras)}`;
    desenharLegenda(c, min, max);
  }

  const juntar = (nomes) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0]);
  function resumoCamada(camada, lista, amostras) {
    const c = CAMADAS[camada];
    if (!c) return "Toque em uma praia para ver os detalhes.";
    if (camada === "mar") return resumoMar(lista);
    const com = lista.filter(({ r }) => r && temNumero(c.valor(r.valores))).sort((a, b) => c.valor(a.r.valores) - c.valor(b.r.valores));
    if (!com.length) return "Sem dados para esta camada.";
    const a = com[0], b = com[com.length - 1], va = num(c.valor(a.r.valores)), vb = num(c.valor(b.r.valores));
    if (camada !== "vento") {
      return va === vb ? `${c.nome}: ${va} °C em todas as praias do mapa.`
        : `${c.nome}: de ${va} °C (${a.praia.nome}) a ${vb} °C (${b.praia.nome}).`;
    }
    const u = amostras.reduce((s, x) => s + x.u, 0), v = amostras.reduce((s, x) => s + x.v, 0);
    const de = rumo(((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360);
    const abrigadas = [...com].sort((x, y) => x.r.valores.ventoAreia - y.r.valores.ventoAreia).slice(0, 3).map((x) => x.praia.nome);
    return `Vento de ${de}, ${va === vb ? va : `de ${va} a ${vb}`} km/h (${[...new Set([nomeVento(a.r.valores), nomeVento(b.r.valores)])].join(" a ")}). A seta aponta para onde ele sopra. Mais abrigadas, pela estimativa: ${juntar(abrigadas)}.`;
  }

  /** Compara só praias de mar aberto: nas baías e lagoas a onda é sempre pequena. */
  function resumoMar(lista) {
    const com = lista.filter(({ praia, r }) => r && !praia.baia && !praia.lagoa && temNumero(r.valores.forca)).sort((a, b) => a.r.valores.forca - b.r.valores.forca);
    const ajuda = "O número é a altura em metros, a cor é a força e a seta é o vento.";
    if (com.length < 2) return ajuda;
    const nomes = (l) => juntar(l.slice(0, 3).map((x) => x.praia.nome));
    const agitadas = com.filter(({ praia, r }) => /^(muito )?agitada/.test(BS.ventoNaAgua(praia, r.valores)?.superficie))
      .sort((a, b) => BS.ventoNaAgua(b.praia, b.r.valores).deFrente - BS.ventoNaAgua(a.praia, a.r.valores).deFrente);
    return `${ajuda} Mais calmas: ${nomes(com)}. Mais fortes: ${nomes([...com].reverse())}.${agitadas.length ? ` Superfície mais agitada pelo vento: ${nomes(agitadas)}.` : " O vento quase não agita a superfície neste horário."}`;
  }

  function desenharLegenda(c, min, max) {
    const cores = c ? c.rampa.map((cor, i) => `${cor} ${(100 * i) / (c.rampa.length - 1)}%`) : ESCALA.map(([n]) => `${corNota(n).background} ${n * 10}%`);
    const marcas = c === CAMADAS.mar ? [[15, "Fraca"], [40, "Moderada"], [65, "Forte"], [90, "Muito forte"]] : c === CAMADAS.vento ? FAIXAS_VENTO.map((f) => [f.meio, f.nome]) : c ? [0, 0.5, 1].map((f) => [f * 100, `${num(min + (max - min) * f, ((max - min) * f) % 1 ? 1 : 0)}${f === 1 ? ` ${c.unidade}` : ""}`])
      : [[15, "Evite"], [40, "Fraca"], [57.5, "Regular"], [72.5, "Boa"], [90, "Excelente"]];
    $("legenda").replaceChildren(
      h("div", { class: "barra", style: { background: `linear-gradient(to right, ${cores.join(", ")})` } }),
      h("div", { class: "marcas" }, marcas.map(([x, t]) => h("span", { class: x === 0 ? "inicio" : x === 100 ? "fim" : "", style: { left: `${x}%` } }, t))));
  }
  function enquadrar() {
    if (mapa) mapa.enquadrar(visiveis().map(({ praia }) => praia));
  }

  // ---------- diálogo ----------
  function textoMare(v) {
    if (typeof v.mareRel !== "number") return "sem dado";
    const altura = v.mareRel > 0.66 ? "alta" : v.mareRel < 0.34 ? "baixa" : "média";
    return Math.abs(v.mareTend || 0) < 0.04 ? altura : `${altura}, ${v.mareTend > 0 ? "enchendo" : "vazando"}`;
  }
  const VAGAS = ["difícil", "razoável", "fácil"];
  const grau = (x, nomes) => (typeof x === "number" ? nomes[Math.min(nomes.length - 1, Math.floor(x * nomes.length))] : "sem dado");
  const textoLotacao = (a) => grau(a.lotacao, ["vazia", "tranquila", "movimentada", "cheia", "lotada"]);
  const textoTransito = (a) => grau(a.transito, ["livre", "leve", "moderado", "lento", "travado"]);
  const ESTRUTURA = ["nenhuma", "pouca", "boa", "completa"];

  function linhasFatores(praia, v, acesso) {
    const q = BS.qualidadeDaAgua(praia);
    const perto = BS.entorno(praia).perto.length;
    const dir = (g) => (typeof g === "number" ? ` de ${rumo(g)}` : "");
    return {
      ondas: [altura(v.onda), praia.baia || praia.lagoa ? `${praia.lagoa ? "Lagoa" : "Baía"}: onda formada só pelo vento local` : `${BS.nivelMar(v.forca)?.nome || "Sem dado"}, pela altura, período e vento de frente`],
      sensacao: [med(v.sensacao, 0, " °C"), `Ar a ${med(v.temp, 0, " °C")}, umidade ${med(v.umidade, 0, "%")}`],
      chuva: [med(v.chuvaProb, 0, "%"), `Até ${med(v.chuvaMm, 1, " mm")} por hora`],
      vento: [temNumero(v.vento) ? `${nomeVento(v)}, ${num(v.vento)}\u00a0km/h` : "sem dado", `Vem${dir(v.ventoDir)}, rajadas de ${med(v.rajada, 0, " km/h")}`],
      nuvens: [med(v.nuvens, 0, "%"), "do céu coberto"],
      agua: [med(v.agua, 0, " °C"), praia.lagoa ? "Não há medição da lagoa; fica fora da conta" : "Previsão para o mar aberto em frente"],
      limpeza: [q ? `${q.pontos.length - q.ruins.length} de ${q.pontos.length} pontos próprios` : "sem coleta", q ? "Último laudo do IMA" : praia.baia || praia.lagoa ? "Em água abrigada, falta de análise baixa a nota" : null],
      areia: [["quase não tem", "estreita", "média", "larga"][praia.areia], "Avaliação editorial"],
      posChuva: [med(v.chuva24, 0, " mm"), "Nas 24 h anteriores; a de anteontem também conta, com menos peso"],
      mare: [praia.lagoa ? "não se aplica" : textoMare(v), typeof v.mare === "number" ? `${num(v.mare, 1)}\u00a0m em relação ao nível médio. Pesa mais em praia estreita` : null],
      restaurantes: [perto ? `${perto} por perto` : "nenhum da lista por perto", "Até 8 km; quanto mais perto, mais conta"],
      passeios: [String(praia.passeios.length), "Mais as atrações bem avaliadas em até 8 km"],
      estrutura: [ESTRUTURA[praia.estrutura], null],
      lotacao: [textoLotacao(acesso), "Estimada por época, dia, hora e tempo"],
      transito: [textoTransito(acesso), `Estimado para quem sai do Centro (${acesso.via || praia.regiao})`],
      vagas: [VAGAS[praia.vagas], "Piora quando a praia enche"],
      chegada: [praia.acesso === "facil" ? "de carro até perto" : ACESSO[praia.acesso], null],
      uv: [med(v.uv, 0, ""), v.uv >= 8 ? "Muito alto: evite o sol direto" : v.uv >= 3 ? "Use protetor solar" : null],
    };
  }

  // ---------- como está o mar ----------
  const fraseMar = (praia, v) => {
    const n = BS.nivelMar(v.forca), a = BS.ventoNaAgua(praia, v);
    return `${n ? `${n.nome.toLowerCase()}, ${altura(v.onda)}` : "sem dado de ondas"}${a ? `, superfície ${a.superficie} com vento ${deOnde(v, praia)}` : ""}`;
  };
  function efeitoDoVento(praia, v) {
    const a = BS.ventoNaAgua(praia, v);
    if (!a) return "";
    if (a.fraco) return "Vento muito fraco, com pouca influência no mar.";
    const semOndas = praia.baia || praia.lagoa || !(v.forca >= 0.3);
    if (a.lado === "mar") {
      return semOndas ? "O vento vem do mar e forma ondas curtas e baixas."
        : a.forte ? "O vento vem do mar e deixa as ondas irregulares, com espuma e quebrando mais longe da areia."
          : "O vento vem do mar. As ondas tendem a quebrar mais longe da areia.";
    }
    if (a.lado === "terra") {
      return (semOndas ? "O vento sopra da terra e mantém a superfície lisa." : "O vento sopra da terra. As ondas tendem a quebrar mais perto da areia.")
        + (a.forte ? " Atenção: boias e pranchas podem ser levadas para longe da costa." : "");
    }
    return a.forte ? "O vento sopra ao longo da praia e pode arrastar banhistas para o lado." : "O vento sopra ao longo da praia, com efeito moderado no mar.";
  }
  function svg(tag, props, ...filhos) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
    el.append(...filhos.filter(Boolean));
    return el;
  }
  /** A praia vista de cima, com o norte para cima: areia, mar, e de onde chegam a ondulação e o vento. */
  function desenhoMar(praia, v) {
    const comOndulacao = !praia.baia && !praia.lagoa && temNumero(v.swellDir ?? v.ondaDir);
    // Os dois lado a lado (dx) para não se cobrirem quando vêm da mesma direção.
    const flecha = (classe, de, dx) => svg("path", { class: `m-seta ${classe}`, transform: `rotate(${Math.round(de)} 80 80) translate(${dx} 0)`, d: "M80 17V45M72 37l8 9 8-9" });
    const texto = `${praia.nome} vista de cima, de frente para ${rumo(praia.frente)}.${comOndulacao ? ` Ondulação vem de ${rumo(v.swellDir ?? v.ondaDir)}.` : ""}${temNumero(v.ventoDir) ? ` Vento vem de ${rumo(v.ventoDir)}, ${deOnde(v, praia)}.` : ""}`;
    return svg("svg", { class: "desenho-mar", viewBox: "0 0 160 160", role: "img", "aria-label": texto },
      svg("g", { transform: `rotate(${praia.frente} 80 80)` },
        svg("circle", { class: "m-mar", cx: 80, cy: 80, r: 66 }),
        svg("path", { class: "m-terra", d: "M14 80a66 66 0 0 0 132 0z" }),
        svg("path", { class: "m-areia", d: "M14 80H146" })),
      comOndulacao && flecha("m-onda", v.swellDir ?? v.ondaDir, -11),
      temNumero(v.ventoDir) && flecha("m-vento", v.ventoDir, 11),
      Object.assign(svg("text", { x: 80, y: 9, "text-anchor": "middle" }), { textContent: "N" }));
  }
  function secaoMar(praia, v, i) {
    const n = BS.nivelMar(v.forca), a = BS.ventoNaAgua(praia, v);
    if (!n) return h("section", {}, h("h2", {}, "Como está o mar"), h("p", {}, "Sem previsão de ondas para este horário."));
    const fechada = praia.baia || praia.lagoa;
    const de = (g) => (temNumero(g) ? `, de ${rumo(g)}` : "");
    const marca = (classe) => h("i", { class: `m-marca ${classe}`, "aria-hidden": "true" });
    const item = (nome, valor, nota, classe) => h("li", {}, h("span", {}, classe && marca(classe), nome, nota && h("small", {}, nota)), h("b", {}, valor));
    const dia = chaveDia(estado.intervalos[estado.sel].inicio);
    const horas = estado.intervalos.map((s, k) => ({ s, k, x: estado.notas[i][k] })).filter(({ s, x }) => x && chaveDia(s.inicio) === dia && temNumero(x.valores.forca));
    return h("section", {},
      h("h2", {}, "Como está o mar"),
      h("div", { class: "mar" },
        desenhoMar(praia, v),
        h("div", {},
          h("p", {}, h("b", {}, `${n.nome}${a ? ` e superfície ${a.superficie}` : ""}. `), efeitoDoVento(praia, v)))),
      h("ul", { class: "mar-partes" },
        item("Altura na praia", altura(v.onda), "Estimativa; pode variar ao longo da areia"),
        !fechada && item("Ondulação", `${altura(v.ondulacao)}`, `Vem de longe${de(v.swellDir ?? v.ondaDir)}, período de ${med(v.periodo, 0, " s")}. No alto-mar: ${med(v.ondaMar, 1, " m")} no total`, "m-onda"),
        item("Onda do vento", altura(v.ondaVento), "Curta e irregular, formada perto daqui"),
        temNumero(v.vento) && item("Vento", med(v.vento, 0, " km/h"), `${rumo(v.ventoDir)[0].toUpperCase()}${rumo(v.ventoDir).slice(1)}, ${deOnde(v, praia)}`, "m-vento")),
      horas.length > 1 && h("details", {},
        h("summary", {}, `Mar hora a hora: ${nomeDia(estado.intervalos[estado.sel].inicio).toLowerCase()}`),
        h("table", { class: "fatores hora-a-hora" },
          h("thead", {}, h("tr", {}, ["Hora", "Ondas", "Superfície", "Vento"].map((x) => h("th", { scope: "col" }, x)))),
          h("tbody", {}, horas.map(({ s, k, x }) => {
            const w = BS.ventoNaAgua(praia, x.valores);
            return h("tr", { class: k === estado.sel ? "atual" : "" }, h("th", { scope: "row" }, rotuloHora(s)), h("td", {}, altura(x.valores.onda), h("small", {}, BS.nivelMar(x.valores.forca).nome.replace("Ondas ", "").toLowerCase())),
              h("td", {}, w ? w.superficie : "–"),
              h("td", {}, med(x.valores.vento, 0, " km/h"), w && h("small", {}, `${rumo(x.valores.ventoDir)}, ${{ mar: "do mar", terra: "da terra", lado: "de lado" }[w.lado]}`)));
          })))));
  }

  // ---------- como está o vento ----------
  const NA_AREIA = {
    "Muito fraco": "Quase não se sente. Em dia de calor, pouco refresca.",
    Fraco: "Refresca sem incomodar.",
    Moderado: "Já incomoda: leva papel e objetos leves. Firme bem o guarda-sol.",
    Forte: "Desconfortável para ficar na areia. O guarda-sol pode se soltar.",
    "Muito forte": "Não é um bom momento para ficar na areia.",
  };
  const ABRIGADA = "Vem da terra e chega mais fraco na areia, mas as rajadas ainda podem soltar o guarda-sol.";
  const GRAO = { fina: "fina", media: "média", grossa: "grossa" };
  const EFEITO_AREIA = { parada: "não deve levantar", "pode levantar": "pode levantar", voando: "deve voar" };
  function escalaVento(v) {
    const x = (km) => Math.min(100, (100 * km) / VENTO_MAX), n = BS.nivelVento(v.vento), rampa = CAMADAS.vento.rampa;
    const comRajada = temNumero(v.rajada) && v.rajada > v.vento;
    const texto = `Escala de vento de 0 a ${VENTO_MAX} km/h. Vento de ${num(v.vento)} km/h, faixa ${n.nome.toLowerCase()} (${n.faixa} km/h).${comRajada ? ` Rajadas de ${num(v.rajada)} km/h.` : ""}`;
    return h("div", { class: "escala-vento", role: "img", "aria-label": texto },
      h("div", { class: "ev-topo" }, h("b", { class: x(v.vento) < 12 ? "inicio" : x(v.vento) > 88 ? "fim" : "", style: { left: `${x(v.vento)}%` } }, `${num(v.vento)} km/h`)),
      h("div", { class: "ev-barra" },
        FAIXAS_VENTO.map((f, i) => h("i", { style: { width: `${f.largura}%`, background: rampa[i] } })),
        comRajada && h("span", { class: "ev-rajada", style: { left: `${x(v.vento)}%`, width: `${x(v.rajada) - x(v.vento)}%` } }),
        h("span", { class: "ev-agora", style: { left: `${x(v.vento)}%` } })),
      h("div", { class: "ev-nomes" }, FAIXAS_VENTO.map((f) => h("span", { class: f.nome === n.nome ? "atual" : "", style: { width: `${f.largura}%` } }, f.nome, h("small", {}, f.faixa)))));
  }
  function secaoVento(praia, v, i) {
    const n = BS.nivelVento(v.vento), a = BS.areiaNoVento(praia, v), lado = BS.ventoNaAgua(praia, v)?.lado;
    if (!n) return h("section", {}, h("h2", {}, "Como está o vento"), h("p", {}, "Sem previsão de vento para este horário."));
    const item = (nome, valor, nota, classe) => h("li", {}, h("span", {}, classe && h("i", { class: classe, "aria-hidden": "true" }), nome, h("small", {}, nota)), h("b", {}, valor));
    const areia = a && (a.molhada ? "Molhada pela chuva: não deve levantar"
      : `${praia.grao ? "Seca" : "Sem estudo do tipo de areia"}: com este vento, ${EFEITO_AREIA[a.nivel]}${a.nivel === "parada" ? "" : " e atingir quem está sentado"}`);
    const dia = chaveDia(estado.intervalos[estado.sel].inicio);
    const horas = estado.intervalos.map((s, k) => ({ s, k, x: estado.notas[i][k] })).filter(({ s, x }) => x && chaveDia(s.inicio) === dia && temNumero(x.valores.vento));
    return h("section", {},
      h("h2", {}, "Como está o vento"),
      h("p", {}, h("b", {}, `Vento ${n.nome.toLowerCase()}. `), lado === "terra" && ["Moderado", "Forte"].includes(n.nome) ? ABRIGADA : NA_AREIA[n.nome]),
      escalaVento(v),
      h("ul", { class: "mar-partes" },
        temNumero(v.rajada) && item("Rajadas", med(v.rajada, 0, " km/h"), "Picos de poucos segundos", "m-marca ev-traco"),
        lado && item("Direção", rumo(v.ventoDir), { mar: "Vem do mar e chega direto na areia", terra: "Vem da terra: morros e vegetação reduzem a força", lado: "Sopra ao longo da praia" }[lado]),
        a && item("Areia", praia.grao ? GRAO[praia.grao] : "sem dado", areia)),
      horas.length > 1 && h("details", {},
        h("summary", {}, `Vento hora a hora: ${nomeDia(estado.intervalos[estado.sel].inicio).toLowerCase()}`),
        h("table", { class: "fatores hora-a-hora" },
          h("thead", {}, h("tr", {}, ["Hora", "Vento", "Rajadas", "Areia"].map((t) => h("th", { scope: "col" }, t)))),
          h("tbody", {}, horas.map(({ s, k, x }) => {
            const w = BS.areiaNoVento(praia, x.valores);
            return h("tr", { class: k === estado.sel ? "atual" : "" }, h("th", { scope: "row" }, rotuloHora(s)),
              h("td", {}, med(x.valores.vento, 0, " km/h"), h("small", {}, nomeVento(x.valores))),
              h("td", {}, med(x.valores.rajada, 0, " km/h")),
              h("td", {}, w ? (w.molhada ? "molhada" : w.nivel) : "–"));
          })))));
  }

  function secaoAgua(praia) {
    const q = BS.qualidadeDaAgua(praia);
    const data = (iso) => iso.split("-").reverse().slice(0, 2).join("/");
    return h("section", {},
      h("h2", {}, "Qualidade da água (IMA)"),
      !q ? h("p", {}, praia.ima.length ? "Sem laudo recente para esta praia." : `O IMA não coleta amostras nesta praia${praia.baia ? ", por isso a nota do mar é limitada." : ", então a nota não considera a qualidade da água."}`)
        : [h("p", {}, q.ruins.length ? `Imprópria em ${q.ruins.length} de ${q.pontos.length} ${q.pontos.length > 1 ? "pontos" : "ponto"}:` : `Própria para banho em ${q.pontos.length > 1 ? `todos os ${q.pontos.length} pontos` : "seu ponto de coleta"}.`),
          q.ruins.length ? h("ul", { class: "locais" }, q.ruins.map((p) => h("li", {}, p.local))) : null,
          h("p", { class: "apoio", style: { margin: "4px 0 0" } }, `Coleta de ${data(q.pontos.map((p) => p.coleta).sort().pop())}. Depois de chuva forte, a água pode piorar antes do próximo laudo.`)]);
  }

  const dataCurta = (iso) => iso.split("-").reverse().slice(0, 2).join("/");

  // ---------- compartilhar ----------
  function linkDe(praia, s) {
    const base = BS.PREVISAO_GRAVADA || !/^https?:$/.test(location.protocol) ? SITE : location.origin + location.pathname;
    return `${base}#praia=${praia.id}&t=${s.inicio}`;
  }
  function barraCompartilhar(praia, r, s) {
    const link = linkDe(praia, s), perfil = estado.pref.perfil;
    const quando = s.agora ? "agora" : `${F_DIA.format(s.inicio * 1000)}, ${rotuloHora(s)}`;
    const texto = `${praia.nome}: nota ${textoNota(r)} (${BS.nivel(r.nota).nome.toLowerCase()})${perfil === "geral" ? "" : ` para ${BS.PERFIS[perfil].nome.toLowerCase()}`} ${quando}.\n${medidas(r.valores, praia)}`;
    const status = h("span", { class: "apoio", role: "status" });
    const copiar = async () => {
      let ok = true;
      try { await navigator.clipboard.writeText(link); } catch { ok = false; }
      status.textContent = "";
      requestAnimationFrame(() => { status.textContent = ok ? "Link copiado" : `Não deu para copiar. O link é ${link}`; });
      if (ok) setTimeout(() => { status.textContent = ""; }, 2500);
    };
    return h("div", { class: "links compartilhar" },
      h("a", { class: "botao", href: `https://wa.me/?text=${encodeURIComponent(`${texto}\n${link}`)}`, target: "_blank", rel: "noopener" }, "Enviar no WhatsApp"),
      navigator.share
        ? h("button", { type: "button", onclick: () => navigator.share({ title: praia.nome, text: texto, url: link }).catch((e) => { if (e.name !== "AbortError") copiar(); }) }, "Compartilhar")
        : h("button", { type: "button", onclick: copiar }, "Copiar link"),
      h("button", { type: "button", onclick: () => compararCom(praia.id) }, "Comparar"),
      status);
  }
  /** Abre a praia e o horário de um link compartilhado (#praia=mole&t=...). */
  function abrirDoLink() {
    const q = new URLSearchParams(location.hash.slice(1));
    const praia = BS.PRAIAS.find((p) => p.id === q.get("praia"));
    if (!praia) return;
    history.replaceState(null, "", location.pathname + location.search); // recarregar não reabre
    const t = Number(q.get("t"));
    if (t) {
      const horas = (t - Date.now() / 1000) / 3600;
      const opcoes = [...$("controles").elements.horizonte.options].map((o) => Number(o.value));
      if (horas > estado.pref.horizonte - 1) {
        estado.pref.horizonte = opcoes.find((o) => o > horas + 1) || opcoes[opcoes.length - 1];
        $("controles").elements.horizonte.value = estado.pref.horizonte;
        calcular();
      }
      const i = estado.intervalos.findIndex((s) => s.inicio <= t && t < s.fim);
      estado.sel = Math.max(0, i);
      if (i < 0) estado.recado = "O horário deste link já passou ou ainda não tem previsão. Mostrando o mais próximo de agora.";
      recalcular();
    }
    abrir(praia.id);
  }

  // ---------- comparar ----------
  function compararCom(id) {
    const outra = ordenadas(estado.sel).find((x) => x.praia.id !== id);
    estado.comparar = [id, outra ? outra.praia.id : BS.PRAIAS.find((p) => p.id !== id).id];
    $("detalhe").close();
    desenharComparacao(ordenadas(estado.sel));
    $("comparar").open = true;
    $("comparar").scrollIntoView({ block: "start" });
    $("comparacao").querySelectorAll("select")[1].focus({ preventScroll: true });
  }
  function desenharComparacao(lista) {
    const ids = estado.comparar || lista.slice(0, 2).map((x) => x.praia.id);
    if (ids.length < 2) { $("comparar").hidden = true; return; }
    $("comparar").hidden = false;
    const lados = ids.map((id) => {
      const i = BS.PRAIAS.findIndex((p) => p.id === id), praia = BS.PRAIAS[i], r = estado.notas[i][estado.sel];
      const melhor = estado.notas[i].reduce((m, x, k, a) => (x && (!a[m] || x.base > a[m].base) ? k : m), 0);
      return { praia, r, melhor, linhas: r && linhasFatores(praia, r.valores, r.acesso) };
    });
    const nota = (nome, f) => ({ nome, celulas: lados.map(({ r }) => { const n = r && f(r); return { texto: temNumero(n) ? num(n, 1) : "–", vale: temNumero(n) ? n * 10 : null }; }), folga: 0.5 });
    const fator = (id) => ({ nome: BS.FATORES[id], folga: 5, celulas: lados.map(({ r, linhas }) => {
      const f = r && r.fatores.find((x) => x.id === id);
      return { texto: r ? linhas[id][0] : "–", vale: f && f.sub !== null ? f.sub : null };
    }) });
    const doMar = (nome, f) => ({ nome, folga: 0, celulas: lados.map(({ praia, r }) => ({ texto: (r && f(praia, r.valores)) || "–", vale: null })) });
    const linhas = [
      nota("Nota final", (r) => r.nota), ...Object.entries(BS.CATEGORIAS).map(([id, nome]) => nota(nome, (r) => r.categorias[id].nota)),
      fator("ondas"),
      doMar("Força das ondas", (p, v) => BS.nivelMar(v.forca)?.nome.replace("Ondas ", "").toLowerCase()),
      doMar("Superfície do mar", (p, v) => BS.ventoNaAgua(p, v)?.superficie),
      fator("vento"),
      doMar("Areia com o vento", (p, v) => { const a = BS.areiaNoVento(p, v); return a && (a.molhada ? "molhada" : a.nivel); }),
      ...["agua", "limpeza", "areia", "lotacao", "transito", "vagas", "restaurantes"].map(fator),
      { nome: "Melhor horário", folga: 0, celulas: lados.map(({ praia, melhor }) => {
        const x = estado.notas[BS.PRAIAS.indexOf(praia)][melhor];
        return { texto: x ? `${rotuloCompleto(estado.intervalos[melhor])} (${textoNota(x)})` : "–", vale: null };
      }) },
      estado.eu && { nome: "Distância de você", folga: 5, celulas: lados.map(({ praia }) => ({ texto: textoKm(distancia(praia)), vale: -10 * distancia(praia) })) },
    ].filter(Boolean);
    const vence = ({ celulas: [a, b], folga }) => (a.vale === null || b.vale === null || Math.abs(a.vale - b.vale) < folga ? -1 : a.vale > b.vale ? 0 : 1);

    const [a, b] = lados;
    let resumo = "";
    if (a.r && b.r) {
      const [x, y] = a.r.nota >= b.r.nota ? [a, b] : [b, a], dif = x.r.nota - y.r.nota;
      const motivo = Object.values(x.r.categorias).map((c) => ({ nome: c.nome, d: ((c.nota ?? 0) - (y.r.categorias[c.id].nota ?? 0)) * c.peso })).sort((p, q) => q.d - p.d)[0];
      resumo = dif < 0.1 ? "Empate na nota final." : `${x.praia.nome} fica ${num(dif, 1)} à frente${motivo.d > 0 ? `, principalmente por ${motivo.nome.toLowerCase()}` : ""}.`;
    }
    const escolha = (k) => h("select", { "aria-label": k ? "Segunda praia" : "Primeira praia", onchange: (e) => {
      const novo = [...ids];
      if (novo[1 - k] === e.target.value) novo[1 - k] = ids[k]; // escolheu a mesma: troca de lado
      novo[k] = e.target.value;
      estado.comparar = novo;
      desenharComparacao(lista);
      $("comparacao").querySelectorAll("select")[k].focus({ preventScroll: true });
    } }, [...BS.PRAIAS].sort((p, q) => p.nome.localeCompare(q.nome, "pt-BR")).map((p) => h("option", { value: p.id, selected: p.id === ids[k] }, p.nome)));
    $("comparacao").replaceChildren(
      h("p", { style: { marginBottom: "10px" } }, h("b", {}, `${rotuloCompleto(estado.intervalos[estado.sel])}. `), resumo),
      h("table", { class: "comparar" },
        h("thead", {}, h("tr", {}, h("td", {}), [0, 1].map((k) => h("th", { scope: "col" }, h("span", { class: "campo" }, escolha(k)))))),
        h("tbody", {}, linhas.map((l) => {
          const v = vence(l);
          return h("tr", {}, h("th", { scope: "row" }, l.nome), l.celulas.map((c, k) => h("td", { class: k === v ? "ganha" : "" }, k === v ? h("span", { role: "img", "aria-label": "melhor: " }, "✓ ") : null, c.texto)));
        }))));
  }

  // ---------- meu dia ----------
  const meiaNoite = (t) => Math.floor((t - 3 * 3600) / 86400) * 86400 + 3 * 3600; // a ilha é UTC-3 o ano todo
  const mapaDe = (r) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.nome}, ${r.bairro}, Florianópolis`)}`;
  function prepararDia() {
    const f = $("form-dia").elements;
    const horas = estado.dados.horas[0], agora = Date.now() / 1000;
    const dias = [];
    for (let d = meiaNoite(agora); d + 20 * 3600 <= horas[horas.length - 1].t && dias.length < 7; d += 86400) dias.push(d);
    const antes = Number(f.dia.value);
    f.dia.replaceChildren(...dias.map((d) => h("option", { value: d }, nomeDia(d + 43200))));
    // Depois das 15h já não cabe um roteiro inteiro hoje.
    f.dia.value = dias.includes(antes) ? antes : dias[agora > dias[0] + 15 * 3600 ? 1 : 0] || dias[0];
    if (f.de.options.length) return;
    const opcao = (x) => h("option", { value: x }, `${x}h`);
    f.de.append(...Array.from({ length: 13 }, (_, k) => opcao(k + 6)));
    f.ate.append(...Array.from({ length: 14 }, (_, k) => opcao(k + 8)));
    f.de.value = 9;
    f.ate.value = 20;
  }
  function montarDia() {
    const f = $("form-dia").elements, { dados, pref } = estado;
    estado.planos = BS.montarDia({
      dia: Number(f.dia.value), de: Number(f.de.value), ate: Number(f.ate.value), preco: f.preco.value, agora: Date.now() / 1000, eu: estado.eu,
      horasDe: (i) => dados.horas[i],
      notaDe: (i, horas) => BS.avaliar(BS.PRAIAS[i], BS.agregar(horas), pref.perfil, pref.pesos, pref.movimento),
    });
    estado.plano = 0;
    desenharRoteiro();
    desenharCuradoria();
  }
  function desenharRoteiro() {
    const { planos, plano } = estado;
    if (!planos) return;
    if (!planos.length) { $("roteiro").replaceChildren(h("p", { style: { marginTop: "12px" } }, "Não cabe um roteiro nesse horário. Escolha pelo menos uma hora livre com sol, ainda por vir.")); return; }
    const { paradas, km, nota } = planos[plano];
    const f = $("form-dia").elements;
    const semSol = !paradas.some((p) => p.tipo === "sol") && BS.sol(-27.6, -48.5, Number(f.dia.value) + 43200).poe <= Number(f.dia.value) + Number(f.ate.value) * 3600;
    const h2 = (t) => horario(t).replace("h00", "h");
    const linha = {
      praia: (p) => [selo("span", "n", { texto: num(p.r.nota, 1), cor: p.r.nota }), h("span", {}, h("b", {}, p.praia.nome), h("small", {}, `${medidas(p.r.valores, p.praia)}${p.r.alertas.length ? `. ⚠ ${p.r.alertas[0].texto}` : ""}`))],
      almoco: (p) => [h("span", { class: "n", role: "img", "aria-label": "Almoço" }, "🍽"), h("span", {}, h("b", {}, h("a", { href: mapaDe(p.rest), target: "_blank", rel: "noopener" }, p.rest.nome)), h("small", {}, [`Almoço. ${p.rest.tipo}`, p.rest.bairro, p.rest.preco].filter(Boolean).join(" · ")))],
      sol: (p) => [h("span", { class: "n", role: "img", "aria-label": "Pôr do sol" }, "🌅"), h("span", {}, h("b", {}, `Pôr do sol: ${p.praia.nome}`), h("small", {}, `Às ${horario(p.poe)}. ${num(p.nuvens)}% de nuvens`))],
    };
    const quando = (p) => (p.tipo === "sol" ? h2(p.de) : `${h2(p.de)}–${h2(p.ate)}`);
    const pontos = paradas.map((p) => (p.tipo === "almoco" ? `${p.rest.nome}, ${p.rest.bairro}, Florianópolis` : `${p.praia.lat},${p.praia.lon}`)).filter((x, k, a) => x !== a[k - 1]);
    const rota = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(pontos[pontos.length - 1])}${pontos.length > 1 ? `&waypoints=${encodeURIComponent(pontos.slice(0, -1).join("|"))}` : ""}`;
    const dia = nomeDia(paradas[0].de);
    const texto = [`Roteiro de ${F_DIA.format(paradas[0].de * 1000)}:`, ...paradas.map((p) => `${quando(p)} ${p.tipo === "praia" ? `${p.praia.nome} (nota ${num(p.r.nota, 1)})` : p.tipo === "almoco" ? `Almoço: ${p.rest.nome}, ${p.rest.bairro}` : `Pôr do sol: ${p.praia.nome}, às ${horario(p.poe)}`}`), rota].join("\n");
    $("roteiro").replaceChildren(
      h("ol", { class: "roteiro" }, paradas.map((p) => h("li", {}, h("time", {}, quando(p)), linha[p.tipo](p)))),
      h("p", { class: "apoio", style: { margin: "4px 0 0" } }, `${dia}, cerca de ${num(km)} km em linha reta${estado.eu ? " a partir de você" : ""}. ${nota < 5 ? "O tempo ou o mar não ajudam nesse horário. " : ""}${semSol ? "O pôr do sol ficou de fora: o céu deve estar encoberto. " : ""}Confirme se o restaurante abre: o app não sabe os horários.`),
      h("div", { class: "acoes" },
        planos.length > 1 ? h("button", { type: "button", onclick: () => { estado.plano = (plano + 1) % planos.length; desenharRoteiro(); desenharCuradoria(); } }, `Outra opção (${plano + 1} de ${planos.length})`) : null,
        h("a", { class: "botao", href: rota, target: "_blank", rel: "noopener" }, "Rota no Google Maps"),
        h("a", { class: "botao", href: `https://wa.me/?text=${encodeURIComponent(texto)}`, target: "_blank", rel: "noopener" }, "Enviar no WhatsApp")));
  }
  /** Lista completa: perto da primeira praia do roteiro, ou por nome quando não há roteiro. */
  function desenharCuradoria() {
    const tipo = $("tipo-restaurante").value;
    const plano = estado.planos && estado.planos[estado.plano];
    const base = plano ? plano.paradas.find((p) => p.tipo === "praia").praia : null;
    const lista = BS.RESTAURANTES.filter((r) => !tipo || r.cat === tipo)
      .map((r) => ({ r, km: base ? BS.distanciaKm(base.lat, base.lon, ...BS.BAIRROS[r.bairro]) : null }))
      .sort((a, b) => (base ? a.km - b.km : 0) || a.r.nome.localeCompare(b.r.nome, "pt-BR"));
    $("n-curadoria").textContent = BS.RESTAURANTES.length;
    $("lista-curadoria").replaceChildren(...lista.map(({ r, km }) => h("li", {},
      h("span", {}, h("a", { href: mapaDe(r), target: "_blank", rel: "noopener" }, r.nome), h("small", {}, [BS.CATEGORIAS_RESTAURANTE[r.cat], r.tipo, r.barco && "só de barco ou trilha", r.aval].filter(Boolean).join(". "))),
      h("span", {}, r.preco, h("small", {}, km === null ? r.bairro : `${r.bairro}, ~${num(km)} km de ${base.nome}`)))));
  }

  // ---------- pôr do sol ----------
  function desenharSol() {
    const s = estado.intervalos[estado.sel];
    const lista = BS.porDoSol(BS.PRAIAS, (i) => estado.dados.horas[i], s.inicio).slice(0, 3);
    $("por-do-sol").hidden = !lista.length;
    if (!lista.length) return;
    const { nuvens, chuva, poe } = lista[0];
    const ceu = chuva >= 60 ? "Pode chover na hora" : nuvens > 80 ? "O céu deve estar encoberto" : nuvens > 45 ? "Céu com nuvens" : "Céu aberto ou com poucas nuvens";
    $("sol").replaceChildren(
      h("p", {}, h("b", {}, `${nomeDia(s.inicio)}, às ${horario(poe)}.`), ` ${ceu} (${num(nuvens)}% coberto). Onde ele se põe sobre a água:`),
      h("p", { class: "links", style: { marginTop: "10px" } }, lista.map(({ praia }) => h("button", { type: "button", onclick: () => abrir(praia.id) }, praia.nome))),
      h("p", { class: "apoio", style: { margin: "10px 0 0" } }, "Os morros do continente escondem o sol alguns minutos antes. Chegue meia hora mais cedo."));
  }

  function secaoAcesso(praia, r) {
    const a = r.acesso;
    const avisos = BS.AVISOS.filter((x) => {
      const idade = (Date.now() - Date.parse(`${x.data}T00:00:00-03:00`)) / 864e5;
      return x.praias.includes(praia.id) && idade >= 0 && idade < x.dias;
    });
    const link = (href, nome) => h("a", { class: "botao", href, target: "_blank", rel: "noopener" }, nome);
    return h("section", {},
      h("h2", {}, "Acesso e lotação"),
      h("p", {}, `Praia ${textoLotacao(a)}, trânsito ${textoTransito(a)}, estacionamento ${VAGAS[praia.vagas]}.`),
      h("p", { class: "apoio", style: { margin: "4px 0 0" } }, "Para o trânsito de agora, abra a rota:"),
      h("p", { class: "links", style: { marginTop: "8px" } },
        link(`https://waze.com/ul?ll=${praia.lat},${praia.lon}&navigate=yes`, "Rota no Waze"),
        link(`https://www.google.com/maps/dir/?api=1&destination=${praia.lat},${praia.lon}&travelmode=driving`, "Rota no Google Maps")),
      avisos.map((x) => h("p", { style: { marginTop: "8px" } }, `⚠ ${x.texto} `, h("a", { href: x.url, target: "_blank", rel: "noopener" }, `${x.fonte}, ${dataCurta(x.data)}`))),
      h("p", { class: "apoio", style: { margin: "8px 0 0" } }, "Lotação e trânsito são estimativas por época, dia da semana, hora e tempo. A época segue contagens de veículos na SC-401: ",
        BS.REFERENCIAS.map((x, k) => [k ? " e " : "", h("a", { href: x.url, target: "_blank", rel: "noopener" }, x.nome)]), "."));
  }

  const votos = ([nota, n], fonte) => `${num(nota, 1)} no ${fonte} (${num(n)} avaliações)`;
  function secaoAtracoes(praia) {
    const { perto, atracoes } = BS.entorno(praia);
    const publico = BS.VOTOS_PRAIA[praia.id];
    const atracao = (a) => h("li", {},
      h("span", {}, h("a", { href: a.url, target: "_blank", rel: "noopener" }, a.nome), h("small", {}, `${votos(a.google, "Google")}${a.ressalva ? `. ${a.ressalva}` : ""}`)),
      h("span", {}, a.km < 1 ? "bem perto" : `~${num(a.km)} km`));
    const linha = (r) => h("li", {},
      h("span", {}, h("a", { href: mapaDe(r), target: "_blank", rel: "noopener" }, r.nome), h("small", {}, `${r.tipo}${r.vista ? ". Vale mais pela vista" : ""}${r.aval ? `. ${r.aval}` : ""}`)),
      h("span", {}, r.preco, h("small", {}, `${r.bairro}, ${r.km < 1 ? "bem perto" : `~${num(r.km)} km`}`)));
    return h("section", {},
      h("h2", {}, "O que fazer"),
      h("ul", { class: "chips", "aria-label": "Foco da praia" }, praia.focos.map((f) => h("li", {}, BS.FOCOS[f]))),
      praia.passeios.length ? h("p", {}, `${praia.passeios.join(", ")}.`) : null,
      publico ? h("p", { class: "apoio", style: { margin: "4px 0 0" } }, `A praia tem ${votos(publico, publico[2])}. Só para referência, não entra na nota.`) : null,
      atracoes.length ? [h("h3", { style: { marginTop: "12px" } }, "Bem avaliadas por perto"), h("ul", { class: "rest" }, atracoes.slice(0, 4).map(atracao))] : null,
      perto.length ? [h("h3", { style: { marginTop: "12px" } }, "Onde comer"), h("ul", { class: "rest" }, perto.slice(0, 5).map(linha)),
        perto.length > 5 ? h("details", {}, h("summary", {}, `Mais ${perto.length - 5} restaurantes`), h("ul", { class: "rest" }, perto.slice(5).map(linha))) : null]
        : h("p", { class: "apoio", style: { margin: "8px 0 0" } }, "Nenhum restaurante da lista fica a menos de 8 km."));
  }

  function secaoFatores(r, linhas) {
    return h("section", {}, h("h2", {}, "O que formou a nota"),
      r.segurada ? h("p", { class: "apoio", style: { margin: "0" } }, `Limitada pela nota de ${r.segurada.toLowerCase()}: a final não passa de 1,5 ponto acima da pior entre clima e mar.`) : null,
      Object.values(r.categorias).map((c) => [
        h("div", { class: "cat" }, selo("span", "n", c.nota === null ? null : { texto: num(c.nota, 1), cor: c.nota }),
          h("h3", {}, c.nome), h("span", {}, c.nota === null ? "sem dados suficientes" : `${num(c.peso)}% da nota`)),
        h("table", { class: "fatores" },
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Fator"), h("th", { scope: "col" }, "Subnota"), h("th", { scope: "col", class: "num" }, "Peso"))),
          h("tbody", {}, c.fatores.map((f) => h("tr", {},
            h("th", { scope: "row" }, `${f.nome}: ${linhas[f.id][0]}`, linhas[f.id][1] && h("small", {}, linhas[f.id][1])),
            h("td", {}, f.sub === null ? "–" : h("span", { class: "medidor" }, h("i", { "aria-hidden": "true" }, h("b", { style: { width: `${f.sub}%`, background: corNota(f.sub / 10).background } })), h("span", {}, num(f.sub / 10, 1)))),
            h("td", { class: "num" }, `${f.peso}%`)))))]),
      typeof r.valores.pressao === "number" ? h("p", { class: "apoio", style: { margin: "10px 0 0" } }, `Pressão: ${med(r.valores.pressao, 0, " hPa")}, ${r.valores.pressaoDelta < 0 ? "" : "+"}${med(r.valores.pressaoDelta, 1, " hPa")} em 3 h. Não entra na nota; queda rápida vira aviso.`) : null);
  }

  function desenharDialogo() {
    const i = BS.PRAIAS.findIndex((p) => p.id === estado.aberta);
    const praia = BS.PRAIAS[i];
    const s = estado.intervalos[estado.sel];
    const r = estado.notas[i][estado.sel];
    $("d-nome").textContent = praia.nome;
    $("favoritar").textContent = ehFavorita(praia) ? "★ Favorita" : "☆ Favoritar";
    $("favoritar").setAttribute("aria-pressed", String(ehFavorita(praia)));
    const sol = BS.sol(praia.lat, praia.lon, s.inicio);
    const olhaSol = Math.cos(((sol.azimute - praia.frente) * Math.PI) / 180);

    const melhorIdx = estado.notas[i].reduce((m, x, k, a) => (x && (!a[m] || x.nota > a[m].nota) ? k : m), 0);
    const melhor = estado.notas[i][melhorIdx];
    const linhas = r && linhasFatores(praia, r.valores, r.acesso);
    const info = [`Região ${praia.regiao}`, ACESSO[praia.acesso] && `acesso ${ACESSO[praia.acesso]}`, `de frente para ${rumo(praia.frente)}`].filter(Boolean).join(", ");

    const rolagem = $("d-corpo").querySelector(".colunas")?.scrollLeft || 0;
    $("d-corpo").replaceChildren(
      h("div", { class: "d-nota" },
        selo("div", "n", valorDe(r, "nota")),
        h("div", {}, h("strong", {}, r ? BS.nivel(r.nota).nome : "Sem dados suficientes"), h("p", {}, rotuloCompleto(s)), h("p", {}, `${info}${estado.eu ? `, a ${textoKm(distancia(praia))} de você em linha reta` : ""}.`), r && partes(r))),
      r ? barraCompartilhar(praia, r, s) : "",
      ...[praia.nota && h("p", {}, praia.nota),
        r && r.alertas.length && h("ul", { class: "alertas" }, r.alertas.map((a) => h("li", {}, `⚠ ${a.texto}${a.teto < 10 ? ` (nota limitada a ${num(a.teto, 1)})` : ""}`)))].filter(Boolean),
      h("section", {},
        h("h2", {}, "Nota ao longo do tempo"),
        h("p", { class: "apoio", style: { margin: "0 0 8px" } }, melhor ? `Melhor momento: ${rotuloCompleto(estado.intervalos[melhorIdx]).toLowerCase()}, nota ${textoNota(melhor)}` : ""),
        h("div", { class: "colunas" }, estado.notas[i].map((x, k) => {
          const it = estado.intervalos[k];
          const novoDia = k === 0 || chaveDia(it.inicio) !== chaveDia(estado.intervalos[k - 1].inicio);
          return h("button", {
            type: "button", "aria-pressed": String(k === estado.sel),
            "aria-label": `${rotuloCompleto(it)}: nota ${textoNota(x)}`,
            "data-dica": `${textoNota(x)}|${rotuloCompleto(it)}`,
            onclick: () => { escolher(k); $("d-corpo").querySelectorAll(".colunas button")[k].focus({ preventScroll: true }); },
          }, k === estado.sel || k === melhorIdx ? textoNota(x) : "",
            h("i", { style: { height: `${x ? x.nota * 7.5 : 0}px`, background: x ? corNota(x.nota).background : "none" } }),
            h("span", {}, novoDia ? F_DIA_CURTO.format(it.inicio * 1000).replace(".", "") : hora(it.inicio)));
        }))),
      h("p", {}, `Sol: nasce às ${horario(sol.nasce)} e se põe às ${horario(sol.poe)}${olhaSol >= 0.6 ? ", sobre a água, de frente para a praia" : olhaSol < -0.3 ? ", atrás da praia" : ""}.`),
      r ? secaoMar(praia, r.valores, i) : "",
      r ? secaoVento(praia, r.valores, i) : "",
      r ? secaoAcesso(praia, r) : "",
      secaoAtracoes(praia),
      r ? secaoFatores(r, linhas) : "",
      secaoAgua(praia),
      h("p", { class: "links" },
        h("a", { href: "https://balneabilidade.ima.sc.gov.br/", target: "_blank", rel: "noopener" }, "Laudos completos no IMA")));
    $("d-corpo").querySelector(".colunas").scrollLeft = rolagem;
  }

  function abrir(id) {
    esconderDica();
    estado.aberta = id;
    desenharDialogo();
    if (!$("detalhe").open) $("detalhe").showModal();
    $("detalhe").scrollTop = 0;
    $("d-corpo").querySelector('.colunas [aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  // ---------- dica (hover) ----------
  function mostrarDica(e) {
    const td = e.target.closest?.("td[data-p]");
    const col = e.target.closest?.("[data-dica]");
    if (!td && !col) return esconderDica();
    const dica = $("dica");
    if (td) {
      const i = BS.PRAIAS.findIndex((p) => p.id === td.dataset.p);
      const r = estado.notas[i][td.dataset.s];
      dica.replaceChildren(h("b", {}, textoDe(r)), ` ${BS.PRAIAS[i].nome}`, h("br"), rotuloCompleto(estado.intervalos[td.dataset.s]), h("br"), ...(r ? [partes(r), medidas(r.valores, BS.PRAIAS[i])] : []));
    } else {
      const [n, quando] = col.dataset.dica.split("|");
      dica.replaceChildren(h("b", {}, n), ` ${quando}`);
    }
    // Dentro de um diálogo modal a dica precisa estar no próprio diálogo para aparecer por cima.
    (col ? $("detalhe") : document.body).append(dica);
    dica.hidden = false;
    const { width, height } = dica.getBoundingClientRect();
    const x = Math.min(e.clientX + 14, innerWidth - width - 8);
    const y = e.clientY + 18 + height > innerHeight ? e.clientY - height - 12 : e.clientY + 18;
    Object.assign(dica.style, { left: `${Math.max(8, x)}px`, top: `${y}px` });
  }
  const esconderDica = () => { $("dica").hidden = true; };

  // ---------- método ----------
  function desenharMetodo() {
    const perfis = Object.values(BS.PERFIS);
    const linha = (nome, valores, forte) => h("tr", {}, h("th", { scope: "row" }, forte ? h("b", {}, nome) : nome), valores.map((v) => h("td", {}, v === null ? "–" : forte ? h("b", {}, `${v}%`) : `${v}%`)));
    $("metodo").replaceChildren(
      h("p", {}, "Cada praia recebe quatro notas: clima, mar e areia, atrações, e acesso e lotação. A nota final é a média delas com os pesos abaixo, e você pode mudar esses pesos em “Filtros e pesos”."),
      h("p", {}, "Duas regras evitam médias enganosas. Em clima e em mar, 30% da nota vem do pior fator importante. E a nota final nunca passa de 1,5 ponto acima da pior entre clima e mar, porque restaurante bom não compensa mar bravo."),
      h("div", { class: "rolavel" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Categoria e fator"), perfis.map((p) => h("th", { scope: "col" }, p.nome)))),
        h("tbody", {}, Object.entries(BS.CATEGORIAS).flatMap(([cat, nome]) => [
          linha(nome, perfis.map((p) => p.categorias[cat]), true),
          ...[...new Set(perfis.flatMap((p) => Object.keys(p.pesos[cat])))].map((f) => linha(BS.FATORES[f], perfis.map((p) => p.pesos[cat][f] ?? null))),
        ])))),
      h("p", {}, "Alguns riscos limitam a nota, por melhor que esteja o resto: trovoada (máximo 1,5), chuva quase certa (de 4 com garoa a 1,5 com 4 mm por hora), rajadas acima de 60 km/h (3), ondas fortes demais para o perfil ou água imprópria em todos os pontos (4), baía ou lagoa sem análise da água (6,5), mais de 20 mm de chuva nas 24 h anteriores (5), vento forte na areia (de 8 a 4, conforme a força)."),
      h("ul", {},
        h("li", {}, "Chuva: o limite vale inteiro com 70% de chance ou mais e some em 40%. Chuva fraca com o céu aberto é pancada passageira e pesa metade. Na nota de surf, só contam chuva (máximo 5) e chuva forte (3)."),
        h("li", {}, "Ondas: a previsão é de alto-mar. A onda de cada praia soma a ondulação, que vem de longe, e a onda formada pelo vento. As duas dependem da direção para a qual a praia olha e de quão aberta ela é."),
        h("li", {}, "Força da onda: altura corrigida pelo período e pelo vento. Vento do mar soma até 25%, porque a onda quebra mais longe e espalhada. É uma escolha baseada em estudo de laboratório, ainda não conferida com medições na ilha."),
        h("li", {}, "Vento: para banho ele conta no clima, pelo conforto na areia, e pesa mais quando vem do mar. A agitação que ele causa na água entra em “ondas”: praia de frente para o vento fica mais agitada. No surf ele conta no mar, e o vento de terra melhora a nota."),
        h("li", {}, "Escala do vento: faixas da escala Beaufort, pelo vento médio. A nota usa o vento estimado na areia, que soma parte das rajadas e desconta o abrigo dos morros quando ele vem da terra."),
        h("li", {}, "Areia com o vento: areia seca começa a voar perto de 22 km/h na areia se for fina, 26 se média e 34 se grossa. O primeiro valor vem de estudos de campo; a diferença entre os tipos é estimativa. Molhada, não voa. Tira até 25 pontos de 100 do fator vento."),
        h("li", {}, "Areia: largura da faixa e tipo de fundo, por avaliação editorial. É o que separa uma baía calma, mas de lodo, de uma boa praia de banho."),
        h("li", {}, "Maré: a cheia deixa menos areia, por isso baixa um pouco a nota, e mais nas praias estreitas. É uma previsão de modelo, não serve para navegação."),
        h("li", {}, "Atrações: restaurantes de uma lista escolhida a dedo, passeios e estrutura. Não muda com o tempo. Foco e estrutura de cada praia são uma avaliação editorial."),
        h("li", {}, "Atrações bem avaliadas: só contam com 500 votos ou mais no Google e nota alta depois de um ajuste que desconfia de poucos votos."),
        h("li", {}, "Restaurantes de fora da lista só entram com dois sinais independentes, e um deles precisa ser a indicação de um chef."),
        h("li", {}, "Acesso e lotação: estimativa por época do ano, dia da semana, hora, tempo e procura da praia. Não é medição de trânsito nem contagem de pessoas. A curva da época segue contagens de veículos da Polícia Militar Rodoviária na SC-401."),
        h("li", {}, "Pressão: não entra na nota, porque ninguém a sente e a previsão de chuva e vento já a considera. Queda de 3 hPa ou mais em 3 h vira aviso."),
        h("li", {}, "Lagoas: sem maré nem temperatura da água, que ninguém publica. Esses fatores saem da conta."),
        h("li", {}, "Em intervalos de várias horas, conforto usa a média; chuva, vento, ondas e UV usam o pior momento."),
        h("li", {}, "Pólen não entra: não há previsão gratuita para o Brasil.")));
  }

  // ---------- fluxo ----------
  function desenhar() {
    if (!estado.intervalos.length) return;
    const lista = ordenadas(estado.sel);
    desenharFaixa();
    desenharDestaque(lista);
    desenharRanking(lista);
    desenharMapa(lista);
    desenharComparacao(lista);
    desenharSol();
    desenharGrade(lista);
    if ($("detalhe").open) desenharDialogo();
  }
  function escolher(i) {
    const foco = document.activeElement;
    const pai = foco && foco.closest && foco.closest("#faixa, #grade");
    estado.sel = i;
    desenhar();
    // O redesenho troca os botões; devolve o foco para o equivalente.
    if (pai) pai.querySelector('button[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  function avisar(texto, erro) {
    $("aviso").hidden = !texto;
    $("aviso").classList.toggle("erro", !!erro);
    $("aviso").textContent = texto || "";
  }

  function recalcular() {
    calcular();
    const d = estado.dados;
    if (!estado.intervalos.length) {
      $("conteudo").hidden = true;
      avisar(BS.PREVISAO_GRAVADA ? "A previsão desta cópia já venceu. Peça uma versão nova a quem compartilhou." : "A previsão salva neste aparelho já venceu. Conecte-se à internet e abra a página de novo.", true);
      return;
    }
    $("conteudo").hidden = false;
    prepararDia();
    const avisos = estado.recado ? [estado.recado] : [];
    estado.recado = "";
    if (d.velho) avisos.push(`A previsão nova está atrasada. Mostrando a de ${F_CURTA.format(d.quando)}.`);
    if (d.semMar) avisos.push("A previsão do mar não respondeu. As notas estão sem ondas e sem temperatura da água, use com cautela.");
    if (!estado.intervalos[0].agora) avisos.push(`Agora está escuro na ilha, então a lista começa em: ${rotuloCompleto(estado.intervalos[0]).toLowerCase()}.`);
    avisar(avisos.join(" "), d.velho || d.semMar);
    desenhar();
  }

  let carregando = false;
  async function atualizar() {
    if (carregando) return;
    carregando = true;
    if (!estado.dados) $("conteudo").setAttribute("aria-busy", "true");
    try {
      estado.dados = await BS.carregar();
      $("atualizado").textContent = `Previsão de ${F_CURTA.format(estado.dados.quando)}${BS.PREVISAO_GRAVADA ? "" : ". Conferida a cada hora"}`;
      recalcular();
    } catch (e) {
      console.error(e);
      $("atualizado").textContent = "Sem dados";
      if (!estado.dados) $("conteudo").hidden = true;
      avisar("Não foi possível carregar a previsão. Verifique a conexão e abra a página de novo.", true);
    } finally {
      carregando = false;
      $("conteudo").setAttribute("aria-busy", "false");
    }
  }

  function aplicar(pref) {
    const antes = estado.pref;
    estado.pref = pref;
    gravarPref();
    mostrarPesos();
    if (!estado.dados) return;
    recalcular();
    if (["regiao", "facil", "foco", "soFavoritas"].some((k) => antes[k] !== pref[k])) enquadrar();
  }

  function mostrarPesos() {
    const p = estado.pref.pesos || BS.PERFIS[estado.pref.perfil].categorias;
    const total = Object.values(p).reduce((a, b) => a + b) || 1;
    for (const k of Object.keys(BS.CATEGORIAS)) $("controles").elements[`peso-${k}`].value = p[k];
    $("resumo-pesos").textContent = Object.entries(BS.CATEGORIAS).map(([k, nome]) => `${nome.split(" ")[0]} ${num((100 * p[k]) / total)}%`).join(", ").replace(/^(.*)$/, "($1)");
  }

  function iniciar() {
    const f = $("controles").elements;
    const opcoes = (pares) => pares.map(([valor, nome]) => h("option", { value: valor }, nome));
    f.perfil.append(...opcoes(Object.entries(BS.PERFIS).map(([id, p]) => [id, p.nome])));
    f.regiao.append(...opcoes([...new Set(BS.PRAIAS.map((p) => p.regiao))].map((r) => [r, r])));
    f.foco.append(...opcoes(Object.entries(BS.FOCOS)));
    const SIMPLES = ["perfil", "passo", "horizonte", "regiao", "foco", "modo", "movimento"];
    for (const k of SIMPLES) f[k].value = estado.pref[k];
    f.facil.checked = estado.pref.facil;
    mostrarPesos();

    $("controles").addEventListener("submit", (e) => e.preventDefault());
    $("controles").addEventListener("input", (e) => {
      if (!f.passo.checkValidity()) return; // campo vazio ou fora de 1 a 12: espera terminar de digitar
      const antes = estado.pref;
      const pref = Object.assign({}, antes, { facil: f.facil.checked });
      for (const k of SIMPLES) pref[k] = f[k].value;
      pref.passo = Number(pref.passo);
      pref.horizonte = Number(pref.horizonte);
      if (e.target.type === "range") {
        pref.pesos = Object.fromEntries(Object.keys(BS.CATEGORIAS).map((k) => [k, Number(f[`peso-${k}`].value)]));
        // Tudo em zero não define nota nenhuma: volta ao padrão do perfil.
        if (!Object.values(pref.pesos).some(Boolean)) pref.pesos = null;
      } else if (pref.perfil !== antes.perfil) pref.pesos = null;
      aplicar(pref);
    });
    $("pesos-padrao").addEventListener("click", () => aplicar(Object.assign({}, estado.pref, { pesos: null })));
    $("ver-todas").addEventListener("click", () => { estado.todas = !estado.todas; desenharRanking(ordenadas(estado.sel)); });
    $("grade").addEventListener("click", (e) => {
      const td = e.target.closest("td[data-p]");
      if (td) { escolher(Number(td.dataset.s)); abrir(td.dataset.p); }
    });
    document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") mostrarDica(e); });
    document.addEventListener("scroll", esconderDica, true);

    const dialogo = $("detalhe");
    dialogo.addEventListener("close", esconderDica);
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const fora = (e) => {
        const r = dialogo.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let apertou = false;
      dialogo.addEventListener("pointerdown", (e) => { apertou = fora(e); });
      dialogo.addEventListener("pointerup", (e) => { if (apertou && fora(e)) dialogo.close(); });
    }

    // Opções do mapa: não mudam as notas, então só o mapa é redesenhado.
    const opcoesMapa = $("opcoes-mapa").elements;
    opcoesMapa.camada.value = CAMADAS[estado.pref.camada] ? estado.pref.camada : (estado.pref.camada = "nota");
    opcoesMapa.ruas.checked = estado.pref.ruas;
    opcoesMapa.ruas.closest("label").hidden = !!BS.PREVISAO_GRAVADA; // a cópia não acessa a rede
    const mudarMapa = (muda) => {
      estado.pref = Object.assign({}, estado.pref, muda);
      gravarPref();
      if (mapa) desenharMapa(ordenadas(estado.sel));
    };
    $("opcoes-mapa").addEventListener("submit", (e) => e.preventDefault());
    $("opcoes-mapa").addEventListener("change", (e) => {
      if (e.target.name === "ruas" && mapa) mapa.fundo(e.target.checked);
      mudarMapa({ camada: opcoesMapa.camada.value, ruas: opcoesMapa.ruas.checked });
    });
    $("animar").addEventListener("click", () => mudarMapa({ animado: !estado.pref.animado }));

    $("form-dia").addEventListener("submit", (e) => { e.preventDefault(); if (estado.dados) montarDia(); });
    $("tipo-restaurante").append(...opcoes(Object.entries(BS.CATEGORIAS_RESTAURANTE)));
    $("tipo-restaurante").addEventListener("change", desenharCuradoria);
    desenharCuradoria();

    // Atalhos: favoritas, perto de mim e instalação.
    const marcar = (id, ligado) => $(id).setAttribute("aria-pressed", String(ligado));
    marcar("so-favoritas", estado.pref.soFavoritas);
    $("so-favoritas").addEventListener("click", () => {
      aplicar(Object.assign({}, estado.pref, { soFavoritas: !estado.pref.soFavoritas }));
      marcar("so-favoritas", estado.pref.soFavoritas);
    });
    $("favoritar").addEventListener("click", () => {
      const id = estado.aberta, tem = estado.pref.favoritas.includes(id);
      estado.pref = Object.assign({}, estado.pref, { favoritas: tem ? estado.pref.favoritas.filter((x) => x !== id) : [...estado.pref.favoritas, id] });
      gravarPref();
      desenhar();
    });

    const semLocal = !!BS.PREVISAO_GRAVADA || !navigator.geolocation || !isSecureContext;
    $("perto").hidden = $("recado-perto").hidden = semLocal;
    const mudouLocal = () => {
      marcar("perto", !!estado.eu);
      $("campo-raio").hidden = !estado.eu;
      if (!estado.dados) return;
      desenhar();
      enquadrar();
      if (mapa) mapa.eu(estado.eu);
    };
    $("perto").addEventListener("click", () => {
      if (estado.eu) { estado.eu = null; $("recado-perto").textContent = ""; mudouLocal(); return; }
      $("perto").disabled = true;
      $("recado-perto").textContent = "Procurando sua posição…";
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        $("perto").disabled = false;
        estado.eu = { lat: coords.latitude, lon: coords.longitude };
        const maisPerto = BS.PRAIAS.map((p) => ({ p, km: distancia(p) })).sort((a, b) => a.km - b.km)[0];
        estado.raio = maisPerto.km <= 10 ? 10 : 0; // longe da ilha, o filtro esconderia tudo
        $("raio").value = estado.raio;
        $("recado-perto").textContent = `A mais próxima é ${maisPerto.p.nome}, a ${textoKm(maisPerto.km)} em linha reta.`;
        mudouLocal();
      }, (e) => {
        $("perto").disabled = false;
        $("recado-perto").textContent = e.code === 1 ? "Localização bloqueada. Libere nas permissões do navegador para usar." : "Não consegui achar sua posição. Tente de novo.";
      }, { timeout: 15000, maximumAge: 5 * 60 * 1000 });
    });
    $("raio").addEventListener("change", () => { estado.raio = Number($("raio").value); mudouLocal(); });

    const instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    $("como-instalar").hidden = instalado || !!BS.PREVISAO_GRAVADA;
    let convite = null;
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); convite = e; $("instalar").hidden = false; });
    addEventListener("appinstalled", () => { $("instalar").hidden = true; $("como-instalar").hidden = true; });
    $("instalar").addEventListener("click", () => { if (convite) convite.prompt(); convite = null; $("instalar").hidden = true; });
    if (!BS.PREVISAO_GRAVADA && "serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(console.warn);

    // A comparação começa fechada; o atalho do topo já a abre.
    document.querySelector('a[href="#comparar"]').addEventListener("click", () => { $("comparar").open = true; });

    // Versões antigas guardavam aqui a previsão que o próprio aparelho buscava.
    try { for (const k of Object.keys(localStorage)) if (k.startsWith("beachscore:dados:")) localStorage.removeItem(k); } catch { /* modo privado */ }

    desenharMetodo();
    addEventListener("hashchange", () => { if (estado.dados) abrirDoLink(); });
    atualizar().then(() => { if (estado.intervalos.length) abrirDoLink(); });
    // Página aberta ou retomada: "agora" anda com o relógio, e uma previsão nova entra sozinha.
    setInterval(() => { if (!document.hidden) atualizar(); }, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && estado.dados) atualizar(); });
  }
  iniciar();
})();
