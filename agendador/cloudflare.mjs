/*
 * Agendador na Cloudflare (Workers, plano grátis): manda o GitHub rodar a rotina de dados na hora certa,
 * porque o agendador do próprio GitHub atrasa ou pula horários. Quem consulta a previsão continua sendo a Action.
 *
 * Instalação: cole este arquivo em um Worker, com o horário "25 * * * *" e o segredo CHAVE_GITHUB.
 * A chave (fine-grained, só este repositório, só "Actions: write") fica apenas na Cloudflare, nunca aqui.
 * Não há "fetch": abrir o endereço do Worker não dispara nada.
 */
const ROTINA = "https://api.github.com/repos/philiperf/BEACH_score/actions/workflows/dados.yml/dispatches";
const HORAS_DE_AVISO = [9, 21]; // UTC; 6h e 18h de Brasília: só nestas uma falha vira e-mail

export default {
  async scheduled(evento, env) {
    if (!env.CHAVE_GITHUB) throw new Error("Falta o segredo CHAVE_GITHUB");
    const avisar = HORAS_DE_AVISO.includes(new Date(evento.scheduledTime).getUTCHours());
    const r = await fetch(ROTINA, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${env.CHAVE_GITHUB.trim()}`,
        "Content-Type": "application/json",
        "User-Agent": "beach-score-agendador", // o GitHub recusa pedidos sem isto
      },
      body: JSON.stringify({ ref: "main", inputs: { avisar: String(avisar) } }),
    });
    if (r.status === 401) throw new Error("GitHub recusou a chave: vencida ou colada errada");
    if (r.status === 403 || r.status === 404) throw new Error(`GitHub respondeu ${r.status}: a chave precisa do repositório BEACH_score e de Actions: write`);
    if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
    console.log("Rotina disparada");
  },
};
