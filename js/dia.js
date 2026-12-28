/*
 * Meu dia: dado um horário livre, junta praia, almoço e pôr do sol com pouco deslocamento.
 * Só escolhe. Os textos ficam em js/app.js.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});
  const H = 3600;
  const FOLGA_VIAGEM = 0.5 * H; // entre a praia e o almoço
  const ALMOCO = { ideal: 12.5 * H, ultimo: 14 * H, dura: 1.5 * H };
  const CUSTO_KM = 0.05; // pontos perdidos por km em linha reta: 20 km custam 1 ponto de nota
  const LONGE_KM = 14; // almoço mais longe que isso da praia não entra
  const NUVENS_DEMAIS = 85, CHUVA_DEMAIS = 60; // %: acima disso não vale ir ver o pôr do sol
  const CANDIDATAS = 12;
  const PRECOS = ["$", "$$", "$$$", "$$$$"];

  /**
   * dia: epoch s da meia-noite na ilha. de, ate: horas (0 a 24). preco: limite ("$$") ou "".
   * horasDe(i): horas previstas da praia i. notaDe(i, horas): avaliação de BS.avaliar. eu: {lat, lon} ou null.
   * Devolve até 3 planos, do melhor para o pior: [{paradas, km, nota}]. Cada um começa em uma praia diferente.
   */
  BS.montarDia = function ({ dia, de, ate, preco = "", agora = 0, horasDe, notaDe, eu = null }) {
    const sol = BS.sol(-27.6, -48.5, dia + 12 * H);
    const inicio = Math.max(dia + de * H, Math.ceil(agora / H) * H, Math.ceil(sol.nasce / H) * H);
    const fim = dia + ate * H;
    if (fim - inicio < H) return [];
    const poentes = sol.poe <= fim && sol.poe - inicio >= H
      ? BS.porDoSol(BS.PRAIAS, horasDe, sol.poe).filter((p) => p.nuvens <= NUVENS_DEMAIS && p.chuva < CHUVA_DEMAIS).slice(0, 6) : [];
    const dezMin = (t) => Math.floor(t / 600) * 600;
    const fimPraia = dezMin(poentes.length ? sol.poe - H : Math.min(fim, sol.poe));
    if (!poentes.length) poentes.push(null);

    const almocoDe = Math.max(dia + ALMOCO.ideal, inicio);
    const comAlmoco = almocoDe <= dia + ALMOCO.ultimo && almocoDe + ALMOCO.dura <= fim;
    const turnos = (comAlmoco ? [[inicio, almocoDe - FOLGA_VIAGEM], [almocoDe + ALMOCO.dura + FOLGA_VIAGEM, fimPraia]] : [[inicio, fimPraia], null])
      .map((x) => (x && x[1] - x[0] >= H ? x : null));

    const candidatas = turnos.map((turno) => {
      if (!turno) return [null];
      const lista = BS.PRAIAS.map((praia, i) => {
        // Trilha ou barco só compensam com tempo de sobra.
        if (praia.acesso !== "facil" && turno[1] - turno[0] < 4 * H) return null;
        const horas = horasDe(i).filter((h) => h.t + H > turno[0] && h.t < turno[1] && h.dia);
        const r = horas.length ? notaDe(i, horas) : null;
        return r && { praia, r };
      }).filter(Boolean).sort((a, b) => b.r.base - a.r.base).slice(0, CANDIDATAS);
      return lista.length ? lista : [null];
    });
    const mesas = comAlmoco ? BS.RESTAURANTES.filter((x) => !["cafe", "noite"].includes(x.cat) && !x.barco
      && (!preco || (x.preco && PRECOS.indexOf(x.preco) <= PRECOS.indexOf(preco))))
      .map((x) => ({ rest: x, lat: BS.BAIRROS[x.bairro][0], lon: BS.BAIRROS[x.bairro][1] })) : [null];

    const horasTurno = turnos.map((x) => (x ? x[1] - x[0] : 0));
    const total = horasTurno[0] + horasTurno[1];
    if (!total) return [];
    const km = (a, b) => (a && b ? BS.distanciaKm(a.lat, a.lon, b.lat, b.lon) : 0);
    const planos = [];
    for (const a of candidatas[0]) for (const b of candidatas[1]) {
      if (!a && !b) continue;
      const media = ((a ? a.r.base * horasTurno[0] : 0) + (b ? b.r.base * horasTurno[1] : 0)) / total;
      const perto = mesas.filter((m) => m && km((a || b).praia, m) <= LONGE_KM);
      for (const m of perto.length ? perto : [null]) for (const p of poentes) {
        const rota = [eu, a && a.praia, m, b && b.praia, p && p.praia].filter(Boolean);
        const dist = rota.slice(1).reduce((s, x, k) => s + km(rota[k], x), 0);
        const pontos = media + (m ? 1.2 * m.rest.valor : 0) + (p ? p.valor / 200 : 0) - CUSTO_KM * dist;
        planos.push({ a, b, m, p, media, dist, pontos });
      }
    }
    planos.sort((x, y) => y.pontos - x.pontos);

    const usadas = new Set(), saida = [];
    for (const x of planos) {
      const primeira = (x.a || x.b).praia.id;
      if (usadas.has(primeira)) continue;
      usadas.add(primeira);
      const paradas = [
        x.a && { tipo: "praia", praia: x.a.praia, r: x.a.r, de: turnos[0][0], ate: turnos[0][1] },
        x.m && { tipo: "almoco", rest: x.m.rest, lat: x.m.lat, lon: x.m.lon, de: almocoDe, ate: almocoDe + ALMOCO.dura },
        x.b && { tipo: "praia", praia: x.b.praia, r: x.b.r, de: turnos[1][0], ate: turnos[1][1] },
        x.p && { tipo: "sol", praia: x.p.praia, de: dezMin(sol.poe - 0.5 * H), poe: x.p.poe, nuvens: x.p.nuvens, chuva: x.p.chuva },
      ].filter(Boolean);
      saida.push({ paradas, km: x.dist, nota: x.media });
      if (saida.length === 3) break;
    }
    return saida;
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
