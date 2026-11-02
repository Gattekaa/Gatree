# Saturação local: resultado e gargalos

Este documento registra a referência anterior à otimização. A comparação posterior está em [Otimização e paridade de analytics](analytics-optimization-results.md).

Execução local de 1º de novembro de 2026 (America/Sao_Paulo). Código-base da aplicação: `0240686`, sem alteração no código de negócio. **Nenhum tráfego de teste foi enviado à produção nesta execução.** Foram feitos ensaios exploratórios e uma rodada de controle, ambos com banco descartável.

## Conclusão

A faixa de saturação ficou **entre 250 e 300 requisições/s** para um processo Next e o mix exercitado. Em 250/s, todos os critérios passaram, mas o Node já estava perto de consumir um núcleo continuamente. Em 300/s, as páginas públicas continuaram relativamente rápidas e as APIs passaram a acumular espera de vários segundos. O gargalo observado aponta para **processamento e fila na camada Node/cliente**, sem evidência de que locks ou uma consulta SQL isoladamente lenta fossem a causa principal.

Isso é saturação de vazão e latência, não queda completa do processo. Não é uma capacidade garantida para produção, nem uma medida de usuários simultâneos.

## Rodada de controle: hostname local alinhado

Cada patamar tem 45s, mais até 10s para terminar requisições em andamento. Os contadores abaixo excluem o aquecimento. “Descartadas” são iterações que o k6 não conseguiu iniciar por falta de VUs livres; não são respostas HTTP de erro.

| Alvo  | Concluídas | Não iniciadas | Falhas HTTP | Maior p95 por endpoint | Resultado |
| ----- | ---------: | ------------: | ----------: | ---------------------: | --------- |
| 250/s |      11251 |             0 |       0,00% |               309,3 ms | Aprovado  |
| 300/s |      12687 |           813 |       0,00% |              5739,8 ms | Saturado  |
| 50/s  |       2251 |             0 |       0,00% |                45,4 ms | Aprovado  |

A 300/s foram planejadas 13.500 iterações; **813 (6,0%)** não começaram. Nenhuma requisição medida nessa rodada retornou status inesperado, mas as filas e o não cumprimento da taxa reprovaram o patamar. O gerador tinha até 600 VUs disponíveis e CPU baixa em relação aos recursos do Docker; a falta de VUs coincide com as respostas muito mais demoradas.

### Onde a latência cresce primeiro

| Endpoint           | p95 em 250/s | p95 em 300/s |
| ------------------ | -----------: | -----------: |
| landing            |      52,7 ms |      70,4 ms |
| tree               |      80,9 ms |     105,2 ms |
| click              |     136,3 ms |    2854,3 ms |
| trees_api          |     239,5 ms |    3872,2 ms |
| analytics_overview |     293,5 ms |    5739,8 ms |
| analytics_full     |     309,3 ms |    5737,9 ms |

O cenário mistura 20% de landing page, 30% de árvore pública, 10% de clique, 20% de API de árvores, 10% de analytics overview e 10% de analytics completo. É uma composição com bastante tráfego autenticado, não uma estimativa da distribuição real de visitantes.

## Evidências de recursos

| Alvo  | CPU média do Node | Event loop ocupado (média) | Conexões SQL ativas (média) | Máx. esperas por lock | CPU p95 do k6 |
| ----- | ----------------: | -------------------------: | --------------------------: | --------------------: | ------------: |
| 250/s |             97,3% |                      90,5% |                        0,62 |                     0 |         18,7% |
| 300/s |            118,2% |                      98,8% |                        0,86 |                     0 |         34,6% |
| 50/s  |             33,4% |                      78,1% |                        0,23 |                     0 |          9,6% |

Na métrica de CPU, 100% equivale aproximadamente a um núcleo, não a toda a máquina. O Mac tem 10 CPUs lógicas e 16 GiB de memória, e o Docker tem 10 CPUs e cerca de 6,8 GiB disponíveis. O processo Next é único; as rotinas JavaScript compartilham o event loop principal.

Em 300/s, a ocupação média do event loop foi **98,8%** e chegou a 100%. O RSS máximo foi 826,8 MiB. O PostgreSQL teve até 6 conexões executando queries nas amostras, sem esperas por lock. Nos 12 SQLs de maior custo acumulado, o maior tempo médio foi **2,42 ms** e o maior tempo individual registrado foi 20,7 ms. Esses tempos de execução SQL são diferentes da latência HTTP, que inclui espera no cliente, processamento e rede.

Foram observadas até 20 conexões da aplicação; o limite de 10 em `lib/db.ts` vale por Pool, não como limite global do processo. Não instrumentamos diretamente `waitingCount` de cada pool, portanto não atribuímos toda a espera HTTP exclusivamente ao event loop ou exclusivamente ao pool. A combinação de CPU alta, event loop ocupado e SQLs rápidos aponta para a camada da aplicação/cliente.

### Perfil de CPU

A rodada de controle usou `--cpu-prof`, com sourcemaps do build para localizar os frames. As proporções são amostras ativas aproximadas da execução inteira, incluindo aquecimento e recuperação; categorias inclusivas se sobrepõem e não devem ser somadas.

- Next/React SSR apareceu em aproximadamente **30,9%** das amostras ativas inclusivas.
- Prisma apareceu em **13,7%**.
- `getTimeSeries`, em `lib/analytics.ts:205`, apareceu em **10,8%**. Ele lê os eventos dos períodos atual e anterior e agrupa cada data em JavaScript.
- O formatador de datas aparece nas chamadas das linhas **235–243**, com `date-fns` em aproximadamente **9,0%** das amostras inclusivas.
- Garbage collection respondeu por aproximadamente **4,3%** das amostras próprias. O teste não é suficiente para concluir sobre vazamento de memória.

## Exploração inicial e controle do ensaio

A primeira rodada passou em 100/s e 200/s. Em 300/s houve filas nas APIs; em 400/s, a repetição teve pior p95 de aproximadamente 9,32s, 2,09% de falhas HTTP e 6.769 iterações não iniciadas. Os diagnósticos de renderização e API isoladas também mostraram o processo Node próximo da saturação.

Essa rodada expôs um overhead do transporte local: o hostname Docker podia fazer o rewrite de locale passar por um proxy HTTP adicional para localhost. O gerador foi ajustado para enviar `Host: localhost:<porta>`, mantendo a conexão física em `host.docker.internal`. A rodada de controle foi executada com esse alinhamento e **sem erros no log do servidor**. Usamos a faixa de 250–300/s da rodada de controle como conclusão principal; os erros do ensaio exploratório não são tratados como uma taxa intrínseca do produto.

## Integridade dos eventos

Na rodada de controle, as contagens agregadas de eventos gerados bateram exatamente com as requisições de visualização e clique executadas, incluindo aquecimento: mixed-250: 4502; mixed-300: 5078; mixed-recovery-50: 902. Não contamos como perdidas as requisições que o gerador não conseguiu iniciar. A comparação é por contagem agregada, não por identificador individual de evento.

## Recuperação

Depois do patamar saturado, o tráfego foi reduzido para 50/s. Todos os thresholds passaram novamente: pior p95 **45,4 ms**, sem falhas nem descartes. O servidor e os contêineres descartáveis foram encerrados após o ensaio.

## Próximos pontos de otimização

1. Agregar a série temporal no SQL, retornando contagens por dia em vez de materializar e formatar cada evento no Node; preservar a semântica de datas e timezone atual.
2. Reduzir consultas e agregações repetidas da resposta completa de analytics; avaliar cache curto por árvore/período e requisições por métrica.
3. Reduzir trabalho repetido de renderização e leitura de dados públicos com invalidação adequada, preservando agendamento dos links e registro de visualizações.
4. Instrumentar filas dos Pools antes de aumentar conexões ou processos. Não há evidência neste teste que justifique simplesmente aumentar o banco.

Esses são candidatos apoiados pelo perfil e pela leitura do código; nenhuma otimização de negócio foi aplicada nesta tarefa. Não há um teste A/B de cada otimização que permita prometer seu ganho.

## Artefatos e reprodução

- Controle: `reports/load/2026-11-02T01-05-52-807Z/` — HTML e JSON por patamar, `breakpoint-analysis.json`, `cpu-analysis.json`, `node.cpuprofile`, SQLs normalizados e amostras de recursos.
- Exploração: `reports/load/2026-11-02T00-57-17-489Z/` — confirmação de 400/s, diagnóstico de renderização e APIs e primeira recuperação.
- [Como executar](load-testing.md).

O banco mantém 3 árvores, 60 links, 20 mil eventos históricos e 100 sessões fictícias disponíveis. Antes de cada patamar, são removidos somente os eventos gerados no banco temporário e os buckets locais de rate limit são reinicializados; a massa histórica permanece. Cada etapa ainda acrescenta eventos enquanto é executada. A máquina é compartilhada entre aplicação, PostgreSQL e gerador. Os patamares são curtos e aquecidos: não medem cold start, endurance, tráfego distribuído, browser/LCP ou capacidade da Vercel.

Referências: [k6: iterações descartadas](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/dropped-iterations/), [Node: métricas de desempenho](https://nodejs.org/api/perf_hooks.html), [PostgreSQL: pg_stat_statements](https://www.postgresql.org/docs/17/pgstatstatements.html).
