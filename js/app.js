/* Interface. Todo texto vindo de dados entra por textContent (função h), nunca por innerHTML. */
(function () {
  const BS = globalThis.BeachScore;
  const $ = (id) => document.getElementById(id);
  const FUSO = "America/Sao_Paulo";
  const CHAVE_PREF = "beachscore:preferencias:v1";
  const TOP_RANKING = 10;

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
    el.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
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
  const F_CHAVE = fmt({ year: "numeric", month: "2-digit", day: "2-digit" });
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
    pref: Object.assign({ perfil: "geral", passo: 2, horizonte: 48, regiao: "mar", facil: false }, lerPref()),
    dados: null,
    intervalos: [],
    notas: [], // notas[praia][intervalo]
    sel: 0,
    todas: false,
    aberta: null, // id da praia no diálogo
  };
  function lerPref() {
    try { return JSON.parse(localStorage.getItem(CHAVE_PREF)) || {}; } catch { return {}; }
  }
  function gravarPref() {
    try { localStorage.setItem(CHAVE_PREF, JSON.stringify(estado.pref)); } catch { /* modo privado */ }
  }

  const visiveis = () => BS.PRAIAS.map((praia, i) => ({ praia, i }))
    .filter(({ praia }) => (estado.pref.regiao === "mar" ? !praia.baia : !estado.pref.regiao || praia.regiao === estado.pref.regiao) && (!estado.pref.facil || praia.acesso === "facil"));
  const ordenadas = (s) => visiveis()
    .map(({ praia, i }) => ({ praia, i, r: estado.notas[i][s] }))
    .sort((a, b) => (b.r ? b.r.nota : -1) - (a.r ? a.r.nota : -1) || (b.r ? b.r.base : 0) - (a.r ? a.r.base : 0));

  function calcular() {
    const { dados, pref } = estado;
    const antes = estado.intervalos[estado.sel];
    estado.intervalos = BS.montarIntervalos(dados.horas[0], Date.now() / 1000, pref.passo, pref.horizonte);
    estado.notas = BS.PRAIAS.map((praia, i) =>
      estado.intervalos.map((s) => BS.avaliar(praia, BS.agregar(s.indices.map((k) => dados.horas[i][k])), pref.perfil)));
    // Mantém o horário escolhido quando muda o passo ou os dados.
    const alvo = antes && !antes.agora ? estado.intervalos.findIndex((s) => s.inicio <= antes.inicio && antes.inicio < s.fim) : 0;
    estado.sel = Math.max(0, alvo);
  }

  // ---------- partes reutilizadas ----------
  const classeNota = (r) => (r ? `n-${BS.nivel(r.nota).id}` : "n-sem");
  const textoNota = (r) => (r ? num(r.nota, 1) : "–");
  const ACESSO = { trilha: "por trilha", barco: "de barco" };

  function medidas(v) {
    return [
      typeof v.sensacao === "number" && `sensação ${num(v.sensacao)}°`,
      typeof v.onda === "number" && `ondas ${altura(v.onda)}`,
      typeof v.vento === "number" && `vento ${num(v.vento)} km/h`,
      typeof v.chuvaProb === "number" && `chuva ${num(v.chuvaProb)}%`,
    ].filter(Boolean).join(" · ");
  }

  const ELOGIO = {
    ondas: "mar no ponto", sensacao: "temperatura agradável", chuva: "pouca chance de chuva", vento: "vento fraco",
    nuvens: "céu aberto", agua: "água boa", uv: "sol sem exagero", pressao: "tempo estável",
  };
  const PORÉM = {
    ondas: "as ondas", sensacao: "a temperatura", chuva: "a chance de chuva", vento: "o vento",
    nuvens: "as nuvens", agua: "a temperatura da água", uv: "o UV alto", pressao: "a queda de pressão",
  };
  function porque(r) {
    const com = r.fatores.filter((f) => f.sub !== null);
    const bons = com.filter((f) => f.sub >= 80 && f.id !== "pressao").sort((a, b) => b.peso - a.peso).slice(0, 3).map((f) => ELOGIO[f.id]);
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
            "aria-label": `${rotuloCompleto(s)}: melhor nota ${textoNota(melhor && melhor.r)}`,
            onclick: () => escolher(i),
          }, rotuloHora(s), h("b", { class: classeNota(melhor && melhor.r) }, textoNota(melhor && melhor.r)));
        })))));
    $("faixa").scrollLeft = rolagem;
  }

  function desenharDestaque(lista) {
    const s = estado.intervalos[estado.sel];
    const { praia, r } = lista[0] || {};
    if (!r) { $("destaque").replaceChildren(h("p", {}, "Nenhuma praia com esses filtros.")); return; }
    const outras = lista.slice(1, 3).filter((x) => x.r).map((x) => `${x.praia.nome} (${textoNota(x.r)})`);
    const ruim = r.nota < 5;
    $("destaque").replaceChildren(
      h("div", { class: `nota-grande ${classeNota(r)}` }, textoNota(r), h("small", {}, BS.nivel(r.nota).nome)),
      h("div", {},
        h("p", { class: "quando" }, `${rotuloCompleto(s)}, ${ruim ? "nenhuma praia está boa. A menos ruim:" : "a melhor é"}`),
        h("h2", {}, praia.nome),
        h("p", { class: "resumo" }, porque(r), outras.length ? ` Depois: ${outras.join(" e ")}.` : ""),
        h("button", { type: "button", onclick: () => abrir(praia.id) }, "Ver detalhes")));
  }

  function desenharRanking(lista) {
    const mostrar = estado.todas ? lista : lista.slice(0, TOP_RANKING);
    $("t-ranking").textContent = `Ranking: ${rotuloCompleto(estado.intervalos[estado.sel])}`;
    $("ranking").replaceChildren(...mostrar.map(({ praia, r }, k) =>
      h("li", {}, h("button", { type: "button", onclick: () => abrir(praia.id) },
        h("span", { class: "pos" }, String(k + 1)),
        h("span", { class: `n ${classeNota(r)}` }, textoNota(r)),
        h("span", {},
          h("span", { class: "nome" }, praia.nome, h("span", {}, [praia.regiao, ACESSO[praia.acesso]].filter(Boolean).join(", "))),
          h("br"),
          h("span", { class: "medidas" }, r ? medidas(r.valores) : "Sem dados suficientes"),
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
      estado.notas[i].map((r, s) => h("td", { class: classeNota(r), "data-p": praia.id, "data-s": s }, textoNota(r))))));
    const { scrollLeft, scrollTop } = $("grade");
    $("grade").replaceChildren(h("table", {}, thead, tbody));
    Object.assign($("grade"), { scrollLeft, scrollTop });
  }

  // Mapa: criado uma vez; depois só os pinos mudam.
  let mapa, camada;
  function desenharMapa(lista) {
    if (!mapa) {
      mapa = L.map("mapa", { zoomSnap: 0.25, scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(mapa);
      camada = L.layerGroup().addTo(mapa);
      enquadrar();
    }
    camada.clearLayers();
    lista.forEach(({ praia, r }, k) => {
      const d = k < 5 ? 38 : 30;
      const icone = L.divIcon({ className: "", iconSize: [d, d], html: h("div", {
        class: `pino ${classeNota(r)}`, style: { width: `${d}px`, height: `${d}px` },
      }, textoNota(r)) });
      L.marker([praia.lat, praia.lon], { icon: icone, title: praia.nome, alt: `${praia.nome}: nota ${textoNota(r)}`, zIndexOffset: (lista.length - k) * 1000, riseOnHover: true })
        .on("click", () => abrir(praia.id)).addTo(camada);
    });
  }
  function enquadrar() {
    const v = visiveis();
    if (mapa && v.length) mapa.fitBounds(v.map(({ praia }) => [praia.lat, praia.lon]), { padding: [26, 26] });
  }

  // ---------- diálogo ----------
  function linhasFatores(praia, v) {
    const dir = (g) => (typeof g === "number" ? ` de ${rumo(g)}` : "");
    return {
      ondas: [altura(v.onda), praia.baia ? "Baía: onda formada só pelo vento local" : `Em alto-mar: ${med(v.ondaMar, 1, " m")}${dir(v.ondaDir)}, período ${med(v.ondaPeriodo, 0, " s")}`],
      sensacao: [med(v.sensacao, 0, " °C"), `Ar a ${med(v.temp, 0, " °C")}, umidade ${med(v.umidade, 0, "%")}`],
      chuva: [med(v.chuvaProb, 0, "%"), `Até ${med(v.chuvaMm, 1, " mm")} por hora`],
      vento: [med(v.vento, 0, " km/h"), `Vem${dir(v.ventoDir)}, rajadas de ${med(v.rajada, 0, " km/h")}`],
      nuvens: [med(v.nuvens, 0, "%"), "do céu coberto"],
      agua: [med(v.agua, 0, " °C"), null],
      uv: [med(v.uv, 0, ""), v.uv >= 8 ? "Muito alto: evite o sol direto" : v.uv >= 3 ? "Use protetor solar" : null],
      pressao: [med(v.pressaoDelta, 1, " hPa"), `Variação em 3 h. Pressão: ${med(v.pressao, 0, " hPa")}`],
    };
  }

  function secaoAgua(praia) {
    const q = BS.qualidadeDaAgua(praia);
    const data = (iso) => iso.split("-").reverse().slice(0, 2).join("/");
    return h("section", {},
      h("h2", {}, "Qualidade da água (IMA)"),
      !q ? h("p", {}, praia.ima.length ? "Sem laudo recente para esta praia." : "O IMA não coleta amostras nesta praia, então a nota não considera a qualidade da água.")
        : [h("p", {}, q.ruins.length ? `Imprópria em ${q.ruins.length} de ${q.pontos.length} ${q.pontos.length > 1 ? "pontos" : "ponto"}:` : `Própria para banho em ${q.pontos.length > 1 ? `todos os ${q.pontos.length} pontos` : "seu ponto de coleta"}.`),
          q.ruins.length ? h("ul", { class: "locais" }, q.ruins.map((p) => h("li", {}, p.local))) : null,
          h("p", { class: "apoio", style: { margin: "4px 0 0" } }, `Coleta de ${data(q.pontos.map((p) => p.coleta).sort().pop())}. Depois de chuva forte, a água pode piorar antes do próximo laudo.`)]);
  }

  function desenharDialogo() {
    const i = BS.PRAIAS.findIndex((p) => p.id === estado.aberta);
    const praia = BS.PRAIAS[i];
    const s = estado.intervalos[estado.sel];
    const r = estado.notas[i][estado.sel];
    $("d-nome").textContent = praia.nome;

    const melhorIdx = estado.notas[i].reduce((m, x, k, a) => (x && (!a[m] || x.nota > a[m].nota) ? k : m), 0);
    const melhor = estado.notas[i][melhorIdx];
    const linhas = r && linhasFatores(praia, r.valores);
    const info = [`Região ${praia.regiao}`, ACESSO[praia.acesso] && `acesso ${ACESSO[praia.acesso]}`, `de frente para ${rumo(praia.frente)}`].filter(Boolean).join(", ");

    const rolagem = $("d-corpo").querySelector(".colunas")?.scrollLeft || 0;
    $("d-corpo").replaceChildren(
      h("div", { class: "d-nota" },
        h("div", { class: `n ${classeNota(r)}` }, textoNota(r)),
        h("div", {}, h("strong", {}, r ? BS.nivel(r.nota).nome : "Sem dados suficientes"), h("p", {}, rotuloCompleto(s)), h("p", {}, `${info}.`))),
      ...[praia.nota && h("p", {}, praia.nota),
        r && r.alertas.length && h("ul", { class: "alertas" }, r.alertas.map((a) => h("li", {}, `⚠ ${a.texto} (nota limitada a ${num(a.teto, 1)})`)))].filter(Boolean),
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
            h("i", { style: { height: `${x ? x.nota * 7.5 : 0}px` } }),
            h("span", {}, novoDia ? F_DIA_CURTO.format(it.inicio * 1000).replace(".", "") : hora(it.inicio)));
        }))),
      r ? h("section", {},
        h("h2", {}, "O que formou a nota"),
        h("table", { class: "fatores" },
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Fator"), h("th", { scope: "col" }, "Subnota"), h("th", { scope: "col", class: "num" }, "Peso"))),
          h("tbody", {}, r.fatores.map((f) => h("tr", {},
            h("th", { scope: "row" }, `${f.nome}: ${linhas[f.id][0]}`, linhas[f.id][1] && h("small", {}, linhas[f.id][1])),
            h("td", {}, f.sub === null ? "–" : h("span", { class: "medidor" }, h("i", { "aria-hidden": "true" }, h("b", { style: { width: `${f.sub}%` } })), h("span", {}, num(f.sub / 10, 1)))),
            h("td", { class: "num" }, `${f.peso}%`)))))) : "",
      secaoAgua(praia),
      h("p", { class: "links" },
        h("a", { href: `https://www.google.com/maps/dir/?api=1&destination=${praia.lat},${praia.lon}`, target: "_blank", rel: "noopener" }, "Como chegar"),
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
      dica.replaceChildren(h("b", {}, textoNota(r)), ` ${BS.PRAIAS[i].nome}`, h("br"), rotuloCompleto(estado.intervalos[td.dataset.s]), h("br"), r ? medidas(r.valores) : "");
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
    $("metodo").replaceChildren(
      h("p", {}, "Cada fator recebe uma subnota de 0 a 10. A nota final é 70% a média ponderada pelos pesos abaixo e 30% o pior dos fatores principais (peso de 10% ou mais), para que um problema sério não seja escondido pelos outros."),
      h("div", { class: "rolavel" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Fator"), perfis.map((p) => h("th", { scope: "col" }, p.nome)))),
        h("tbody", {}, Object.entries(BS.FATORES).map(([id, nome]) => h("tr", {}, h("th", { scope: "row" }, nome), perfis.map((p) => h("td", {}, `${p.pesos[id]}%`))))))),
      h("p", {}, "Alguns riscos limitam a nota, por melhor que esteja o resto: trovoada (máximo 1,5), chuva forte ou rajadas acima de 60 km/h (3), mar agitado para o perfil (4) e chuva moderada (5)."),
      h("ul", {},
        h("li", {}, "Ondas: a previsão é de alto-mar. A altura em cada praia é estimada pela direção da ondulação, pela direção para a qual a praia olha e por quão aberta ela é."),
        h("li", {}, "Vento: conta mais quando vem do mar do que quando vem da terra. No surf, o vento de terra melhora a nota."),
        h("li", {}, "Em intervalos de várias horas, conforto usa a média; chuva, vento, ondas e UV usam o pior momento."),
        h("li", {}, "Qualidade da água: vem dos laudos do IMA. Com todos os pontos de coleta impróprios, a nota vai no máximo a 4. Com só parte deles, o limite sobe na proporção. Praias sem coleta não têm esse ajuste.")));
  }

  // ---------- fluxo ----------
  function desenhar() {
    if (!estado.intervalos.length) return;
    const lista = ordenadas(estado.sel);
    desenharFaixa();
    desenharDestaque(lista);
    desenharRanking(lista);
    desenharMapa(lista);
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
      avisar("A previsão salva neste aparelho já venceu. Conecte-se à internet e toque em Atualizar.", true);
      return;
    }
    $("conteudo").hidden = false;
    const avisos = [];
    if (d.velho) avisos.push(`Sem conexão com a previsão. Mostrando os dados salvos às ${F_RELOGIO.format(d.quando)}.`);
    if (d.semMar) avisos.push("A previsão do mar não respondeu. As notas estão sem ondas e sem temperatura da água, use com cautela.");
    if (!estado.intervalos[0].agora) avisos.push(`Agora está escuro na ilha, então a lista começa em: ${rotuloCompleto(estado.intervalos[0]).toLowerCase()}.`);
    avisar(avisos.join(" "), d.velho || d.semMar);
    desenhar();
  }

  let carregando = false;
  async function atualizar(forcar) {
    if (carregando) return;
    carregando = true;
    $("atualizar").disabled = true;
    $("conteudo").setAttribute("aria-busy", "true");
    try {
      estado.dados = await BS.carregar(forcar);
      $("atualizado").textContent = `Atualizado às ${F_RELOGIO.format(estado.dados.quando)}`;
      recalcular();
    } catch (e) {
      console.error(e);
      $("atualizado").textContent = "Sem dados";
      if (!estado.dados) $("conteudo").hidden = true;
      avisar("Não foi possível buscar a previsão na Open-Meteo. Verifique a conexão e toque em Atualizar.", true);
    } finally {
      carregando = false;
      $("atualizar").disabled = false;
      $("conteudo").setAttribute("aria-busy", "false");
    }
  }

  function iniciar() {
    const f = $("controles").elements;
    f.perfil.append(...Object.entries(BS.PERFIS).map(([id, p]) => h("option", { value: id }, p.nome)));
    f.regiao.append(...[...new Set(BS.PRAIAS.map((p) => p.regiao))].map((r) => h("option", { value: r }, r)));
    for (const k of ["perfil", "passo", "horizonte", "regiao"]) f[k].value = estado.pref[k];
    f.facil.checked = estado.pref.facil;

    $("controles").addEventListener("submit", (e) => e.preventDefault());
    $("controles").addEventListener("input", () => {
      if (!f.passo.checkValidity()) return; // campo vazio ou fora de 1 a 12: espera terminar de digitar
      const regiao = estado.pref.regiao, facil = estado.pref.facil;
      estado.pref = { perfil: f.perfil.value, passo: Number(f.passo.value), horizonte: Number(f.horizonte.value), regiao: f.regiao.value, facil: f.facil.checked };
      gravarPref();
      if (!estado.dados) return;
      recalcular();
      if (regiao !== estado.pref.regiao || facil !== estado.pref.facil) enquadrar();
    });
    $("atualizar").addEventListener("click", () => atualizar(true));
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

    $("legenda").replaceChildren(...BS.NIVEIS.map((n, i) =>
      h("span", {}, h("i", { class: `n-${n.id}` }), `${n.nome} ${i === BS.NIVEIS.length - 1 ? "(menos de 3)" : `(${num(n.min, n.min % 1 ? 1 : 0)}+)`}`)));
    desenharMetodo();
    atualizar(false);
    // Aba aberta: confere a cada 5 min; o cache de 15 min decide se vai à rede.
    setInterval(() => { if (!document.hidden) atualizar(false); }, 5 * 60 * 1000);
  }
  iniciar();
})();
