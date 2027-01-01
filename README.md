# Beach Score

Notas de 0 a 10 para as praias e lagoas da Ilha de Florianópolis, agora e nos próximos dias, em intervalos de x em x horas.

**Abrir: <https://philiperf.github.io/BEACH_score/>**

- Ranking e mapa do horário escolhido, com a explicação de cada nota.
- Mapa com relevo e camadas de notas, ondas, vento (direção, velocidade e fluxo animado), temperatura do ar e da água. No site, também com ruas.
- Grade com todas as praias por horário.
- Quatro notas por praia (clima, mar e areia, atrações, acesso e lotação), com pesos ajustáveis.
- Foco de cada praia, atrações bem avaliadas, restaurantes próximos e rota no Waze ou Google Maps.
- Três perfis: banho e areia, família com crianças e surf.
- **Como está o mar:** ondulação, onda de vento, período e de que lado o vento bate, com um desenho da praia vista de cima e o mar hora a hora.
- **Meu dia:** diz quando está livre e recebe praia, almoço e pôr do sol, com rota e texto para o WhatsApp.
- **Comparar:** duas praias lado a lado, fator por fator. Começa fechada e abre com um toque.
- Link de uma praia e horário para mandar no WhatsApp, favoritas, praias perto de você e melhores lugares para o pôr do sol.
- Instala no celular e abre sem sinal, com a última previsão (`manifest.webmanifest` e `sw.js`).

## Como abrir

Não precisa instalar nada nem ter chave de API.

- **No computador:** `npm start` e abra <http://localhost:8080>. Abrir o `index.html` com dois cliques não funciona: o navegador bloqueia a leitura da previsão.
- **Na internet:** o GitHub Pages publica a branch `main` a cada push.
- **Onde a página não pode acessar a internet** (artefatos do Claude, por exemplo): `node scripts/artefato.mjs` gera `dist/`, com a previsão gravada. Ela vale por até 7 dias e não se atualiza sozinha.

## De onde vêm os dados

| Dado | Fonte | Atualização |
|---|---|---|
| Temperatura, sensação, chuva, nuvens, vento, pressão, UV | [Open-Meteo](https://open-meteo.com/) | GitHub Action, conferida a cada hora, em `data/previsao.json` |
| Ondas, maré e temperatura da água | [Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api) | GitHub Action, conferida a cada hora, em `data/previsao.json` |
| Relevo do mapa | [Copernicus DEM](https://spacedata.copernicus.eu/), [ESA WorldCover](https://esa-worldcover.org/) e [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Imagem pronta em `img/`, refeita com `scripts/relevo.py` |
| Balneabilidade | [IMA/SC](https://balneabilidade.ima.sc.gov.br/) | A mesma Action, em `data/balneabilidade.js` |
| Restaurantes e categorias | Lista escolhida a dedo | À mão, em `data/restaurantes.js` |
| Atrações bem avaliadas | Votos do Google e Tripadvisor, via Wanderlog | À mão, em `data/atracoes.js` |
| Foco, passeios, estrutura e faixa de areia | Avaliação editorial | À mão, em `js/atracoes.js` |
| Procura, vagas e chegada de cada praia | Avaliação editorial | À mão, em `js/acesso.js` |
| Época cheia ou vazia | Contagens da Polícia Militar Rodoviária na SC-401, via imprensa | À mão, em `js/acesso.js` e `data/movimento.js` |
| Avisos de estacionamento | Notícias com data e link; não mudam a nota | À mão, em `data/movimento.js` |
| Nascer e pôr do sol | Fórmula da NOAA | Calculado na página, em `js/sol.js` |

A Action `.github/workflows/dados.yml` confere a previsão a cada hora e só grava quando ela muda. Os modelos soltam previsão nova a cada 6 h (tempo) ou 12 h (ondas). Os laudos do IMA são conferidos na mesma rodada. O GitHub atrasa ou pula parte dos horários; `agendador/cloudflare.mjs` é um agendador grátis na Cloudflare que o manda rodar na hora certa, e as instruções estão no arquivo. Para rodar na hora: aba Actions, "Run workflow". No computador: `npm run previsao` e `npm run balneabilidade`.

O celular de quem visita nunca consulta a Open-Meteo. Se a previsão gravada passar de 12 h, a página avisa e continua mostrando a última. O uso gratuito dela é só para fins não comerciais, até 10.000 consultas por dia; cada conferência gasta cerca de 57 (estimativa), ou 1.480 por dia.

## Segurança e privacidade

- Sem cadastro, cookies, chaves de API, servidor ou estatística de visitas. Favoritas e ajustes ficam só no aparelho.
- A localização é usada só no aparelho e não entra nos links.
- A página só carrega código do próprio site (Content-Security-Policy no `index.html`). O mapa de ruas busca imagens no OpenStreetMap.
- Dados de fora são conferidos antes de gravar e entram na página como texto, nunca como HTML.
- As actions são fixadas pelo commit, e o robô só tem permissão para gravar os dados e publicar o site.

## Como a nota é calculada

1. Cada fator recebe uma subnota de 0 a 100 por uma curva.
2. Os fatores formam quatro notas: **clima**, **mar e areia**, **atrações** e **acesso e lotação**. Em clima e mar, a nota é 70% a média ponderada e 30% o pior fator importante.
3. A **nota final** é a média ponderada das quatro, mas nunca passa de 1,5 ponto acima da pior entre clima e mar.
4. Riscos limitam o máximo: trovoada 1,5; chuva quase certa de 5,5 (sem volume previsto) a 4 (garoa) e 1,5 (4 mm/h ou mais), menos no surf; chuva forte no surf ou rajadas acima de 60 km/h 3; ondas fortes demais para o perfil ou água toda imprópria 4; baía ou lagoa sem coleta do IMA 6,5; chuva moderada no surf ou mais de 20 mm nas 24 h anteriores 5.

| Categoria | Banho e areia | Família | Surf | Fatores |
|---|---|---|---|---|
| Clima | 40 | 37 | 19 | Chuva, sensação térmica, vento (menos no surf), nuvens, UV |
| Mar e areia | 36 | 37 | 70 | Ondas, vento (só no surf), faixa de areia e fundo, temperatura da água, balneabilidade, chuva anterior, maré |
| Atrações | 12 | 13 | 4 | Restaurantes próximos, passeios, estrutura |
| Acesso e lotação | 12 | 13 | 7 | Lotação, trânsito, estacionamento, chegada à areia |

Escolhas que podem parecer estranhas:

- **Vento:** para banho é conforto na areia, então conta no clima. A agitação que ele causa na água entra em "ondas". No surf ele alisa ou estraga a onda, então conta no mar.
- **Escala do vento:** muito fraco (até 11 km/h), fraco (12 a 19), moderado (20 a 28), forte (29 a 38) e muito forte (39 ou mais). São as faixas da [escala Beaufort](https://rmets.org/metmatters/beaufort-wind-scale), pelo vento médio.
- **Vento forte na areia:** acima de 32 km/h estimados na areia (vento médio, parte das rajadas e abrigo dos morros), o clima fica limitado a 8, caindo até 4 em 48 km/h. Não vale no surf. O limite é uma escolha nossa.
- **Areia voando:** areia seca e fina começa a se mover perto de 6 m/s, ou 22 km/h ([estudo](https://www.researchgate.net/publication/229874391_Thresholds_of_aeolian_sand_transport_establishing_suitable_values)). Usamos 26 para a média e 34 para a grossa, por estimativa. Tira até 25 pontos de 100 do fator vento. O tipo de areia (`grao`, em `js/praias.js`) vem de resumos de estudos da ilha ([Gravel 2012](https://www.ufrgs.br/gravel/10/1/Gravel_10_V1_01.pdf), [Horn Filho e Gomes 2021](https://periodicos.ufpe.br/revistas/rbgfe/article/view/249812), [UFSC, Mole e Galheta](https://repositorio.ufsc.br/handle/123456789/257623)). Em algumas praias do norte e do nordeste vale a classe da região, e não uma medição da praia.
- **Força da onda:** altura corrigida pelo período e pelo vento. O vento do mar soma até 25%: ele muda pouco a altura, mas faz a onda quebrar mais longe e espalhada ([Douglass, 1990](https://ascelibrary.com/doi/10.1061/%28ASCE%290733-950X%281990%29116%3A6%28651%29)). O estudo é de laboratório, e os 25% são uma escolha nossa. No surf esse aumento não entra, porque o vento já é um fator à parte.
- **Vento da terra:** a partir de 20 km/h vira aviso, porque leva boia e prancha para longe. Não muda a nota.
- **Pressão:** não tem peso, porque a previsão de chuva e vento já a considera. Queda de 3 hPa ou mais em 3 h vira aviso.
- **Maré:** pesa mais em praia estreita do que em praia larga.
- **Lagoas:** maré e temperatura da água não existem na previsão e saem da conta.

Pesos, curvas e limites ficam no início de `js/score.js`. As praias ficam em `js/praias.js`.

Restaurantes contam pela proximidade (valem metade a cada 2,5 km, até 8 km). A distância usa o centro do bairro, em linha reta.

### Acesso e lotação

É uma estimativa, não uma medição. A curva de época segue a SC-401: a contagem da PMRv ficou uns 60% acima do dia comum no fim de dezembro de 2024 e em janeiro de 2025. Combina a procura da praia com época do ano, feriados, Carnaval, dia da semana, hora e tempo (dia feio esvazia a praia). O acesso nunca fica mais de 1,5 ponto acima da pior entre clima e mar: praia vazia porque chove não é vantagem.

### Filtro de pega-turista

- **Atrações:** 500 votos ou mais no Google, e nota mínima de 4,65 depois de somar 500 votos fictícios de nota 4,6. Assim, poucos votos não bastam.
- **Restaurantes:** entram os da lista original. Os de fora precisam de dois sinais independentes, e um deles tem de ser a indicação de um chef. Nota do público e prêmio, sozinhos, não bastam.

## Limitações

- O modelo de ondas tem células de vários quilômetros. A onda em cada praia soma duas partes, ondulação (vem de longe) e onda de vento (formada perto), cada uma com sua direção contra a frente da praia e um fator de exposição (`exposicao`) definido à mão, ainda não calibrado com observações.
- O tempo também vem de poucas células para a ilha toda, então praias vizinhas costumam ter o mesmo tempo. O que mais as diferencia é onda, vento, qualidade da água e atrações.
- Só há um restaurante no norte da ilha (Rocca, em Jurerê), o que baixa a nota de atrações de lá.
- Não há trânsito em tempo real. A TomTom cobre o Brasil, mas os [termos dela](https://docs.tomtom.com/legal/terms-and-conditions) (cláusula 11.4) proíbem guardar resultados para mostrar a vários visitantes. Para o trânsito do momento, use a rota no Waze ou Google Maps.
- Não há previsão gratuita de pólen para o Brasil.
- Não há dados de correntes de retorno, águas-vivas, nem medição de lotação ou trânsito. Siga as bandeiras dos guarda-vidas.

## Desenvolvimento

`npm test` roda os testes do cálculo. O site é HTML, CSS e JavaScript puros, com o [Leaflet](https://leafletjs.com/) incluído em `vendor/`.
