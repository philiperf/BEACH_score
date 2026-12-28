/*
 * Acesso e lotação: ESTIMATIVA por temporada, dia da semana, hora e tempo. Não é medição.
 * Trânsito considera quem sai do Centro.
 *
 * Por praia: [procura 0 a 1, vagas (0 difícil, 1 médio, 2 fácil), chegada 0 a 100 (só trilha ou barco)]
 * São avaliação editorial, como em js/atracoes.js.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});

  const E = {
    "daniela": [0.55, 1], "forte": [0.5, 0], "jurere-internacional": [1, 1], "jurere": [0.9, 1], "canajure": [0.4, 0],
    "canasvieiras": [1, 1], "cachoeira": [0.7, 1], "ponta-das-canas": [0.6, 1], "lagoinha": [0.75, 0], "brava": [0.85, 1],
    "ingleses": [1, 1], "santinho": [0.75, 1],
    "mocambique": [0.35, 2], "barra-da-lagoa": [1, 0], "galheta": [0.4, 0, 70], "mole": [0.95, 0], "joaquina": [0.85, 2],
    "campeche": [0.9, 1], "ilha-do-campeche": [0.8, 1, 35], "morro-das-pedras": [0.4, 1], "armacao": [0.75, 0],
    "matadeiro": [0.65, 0, 75], "lagoinha-do-leste": [0.4, 1, 30], "pantano-do-sul": [0.65, 1], "acores": [0.45, 2],
    "solidao": [0.4, 1], "naufragados": [0.35, 1, 30],
    "sambaqui": [0.35, 1], "santo-antonio": [0.5, 1], "cacupe": [0.2, 1], "tapera": [0.3, 1], "garcia": [0.1, 1],
    "ribeirao": [0.4, 1], "costeira-do-ribeirao": [0.15, 1], "caiacanga": [0.2, 1], "tapera-do-ribeirao": [0.15, 1], "caieira": [0.2, 1],
  };
  for (const p of BS.PRAIAS) {
    const [procura, vagas, chegada = 100] = E[p.id];
    Object.assign(p, { procura, vagas, chegada });
  }

  // Quanto cada caminho trava no pior horário (0 a 1).
  const CAMINHO = { Norte: 0.85, Leste: 1, Sul: 0.85, Oeste: 0.6 };
  const VIA = { Norte: "SC-401", Leste: "Lagoa da Conceição", Sul: "SC-405 e SC-406" };
  const via = (p) => VIA[p.regiao] || (p.mar === "norte" ? "SC-401" : "SC-405 e estrada do Ribeirão");

  // [hora, intensidade]
  const PRAIA_CHEIA = [[6, 0.1], [9, 0.45], [11, 0.85], [13, 0.95], [15, 1], [17, 0.8], [19, 0.35], [21, 0.1]];
  const VIA_LAZER = [[6, 0.1], [8, 0.4], [10, 0.9], [12, 0.8], [14, 0.55], [16, 0.85], [18, 1], [20, 0.6], [22, 0.2]];
  const VIA_TRABALHO = [[6, 0.2], [7.5, 0.6], [9.5, 0.5], [10.5, 0.25], [16, 0.3], [17, 0.6], [19.5, 0.6], [21, 0.15]];
  const FERIADOS = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];

  /** Domingo de Páscoa (algoritmo gregoriano anônimo), em dias desde 1970. */
  function pascoa(ano) {
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
    const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1) / 864e5;
  }

  /** Data e hora na ilha (UTC-3 o ano todo) e o quanto a época enche a cidade. */
  function calendario(t) {
    const d = new Date((t - 3 * 3600) * 1000);
    const mes = d.getUTCMonth() + 1, dia = d.getUTCDate(), semana = d.getUTCDay();
    const pascoaEm = pascoa(d.getUTCFullYear()) - Math.floor(d / 864e5); // dias até a Páscoa
    const carnaval = pascoaEm >= 46 && pascoaEm <= 50; // sábado a quarta de cinzas
    const md = `${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    const folga = semana === 0 || semana === 6 || carnaval || pascoaEm === 2 || FERIADOS.includes(md);
    let epoca;
    if (carnaval || md >= "12-26" || md <= "01-05") epoca = 1;
    else if (mes === 1) epoca = 0.9;
    else if (md >= "12-15") epoca = 0.75;
    else if (mes === 2) epoca = 0.7;
    else if (mes === 3 || mes === 11 || mes === 12) epoca = 0.45;
    else epoca = mes === 4 || mes === 10 ? 0.3 : 0.15;
    // Na alta temporada todo dia é dia de praia; fora dela, o fim de semana faz a diferença.
    return { hora: d.getUTCHours() + d.getUTCMinutes() / 60, folga, epoca, dia: folga ? 1 : 0.4 + 0.5 * epoca };
  }

  const MANUAL = { vazia: 0.6, normal: 1, cheia: 1.3 };
  /** Multiplicador do movimento: opção do usuário ou o relato local, que perde efeito com os dias. */
  function fatorMovimento(praia, t, modo) {
    if (MANUAL[modo]) return MANUAL[modo];
    const r = BS.MOVIMENTO;
    if (!r) return 1;
    const idade = (t - Date.parse(`${r.data}T00:00:00-03:00`) / 1000) / 86400;
    if (idade < 0 || idade >= r.dias) return 1;
    return 1 + ((r.praias[praia.id] ?? r.regioes[praia.regiao] ?? 1) - 1) * (1 - idade / r.dias);
  }

  const ate1 = (x) => Math.min(1, Math.max(0, x));
  /**
   * lotacao e transito de 0 (livre) a 1 (no limite), e as subnotas de 0 a 100.
   * climaNota (0 a 10): dia feio esvazia a praia.
   */
  BS.estimarAcesso = function (praia, t, climaNota, modo) {
    const chegada = praia.chegada;
    if (typeof t !== "number") return { subs: { lotacao: null, transito: null, vagas: null, chegada } };
    const c = calendario(t);
    const mov = fatorMovimento(praia, t, modo);
    const tempo = ate1(0.25 + 0.1 * (climaNota ?? 7.5));
    const lotacao = ate1(praia.procura * c.epoca * c.dia * BS.curva(PRAIA_CHEIA, c.hora) * tempo * mov);
    const lazer = c.epoca * c.dia * tempo * mov * BS.curva(VIA_LAZER, c.hora);
    const trabalho = c.folga ? 0 : BS.curva(VIA_TRABALHO, c.hora);
    const transito = ate1(CAMINHO[praia.regiao] * Math.max(lazer, trabalho));
    return {
      lotacao, transito, via: via(praia),
      subs: {
        lotacao: 100 - 90 * lotacao,
        transito: 100 - 90 * transito,
        // Sobra vaga em praia vazia; em praia cheia manda a oferta.
        vagas: 100 - [95, 65, 35][praia.vagas] * Math.sqrt(lotacao),
        chegada,
      },
    };
  };
  Object.assign(BS, { calendario, fatorMovimento });
})(typeof globalThis !== "undefined" ? globalThis : window);
