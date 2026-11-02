# Testes de carga com k6

A suíte mede as respostas HTTP do Gatree. Usa a imagem oficial `grafana/k6:1.5.0`, sem conta Grafana Cloud e sem dependências npm de runtime. Os cenários usam chegada de requisições por segundo, independente da velocidade da aplicação; não simulam execução de JavaScript no navegador nem medem LCP.

## Executar localmente

Pré-requisitos: dependências npm instaladas, Node compatível com o projeto e Docker Desktop em execução no Mac. Na primeira execução, o Docker baixa `postgres:17-alpine` e `grafana/k6:1.5.0`.

```sh
npm run load:local
```

O comando cria um PostgreSQL descartável, aplica o schema Prisma e os mesmos grants do usuário de runtime e a função SQL de rate limit. Cria uma conta fictícia com sessão JWT válida, 3 árvores (uma por formato de produtos), 60 links e 20.000 eventos históricos distribuídos em 14 dias. O seed recusa bancos não locais ou já preenchidos. Não usa contas OAuth, sessões ou bancos de produção.

Depois, executa `next build` e `next start`, aquece as rotas, roda um smoke test de 2 requisições/s por 20s e só inicia a carga se esse smoke passar. A carga dura 170s: sobe de 1 a 5, 10, 25 e 50 requisições/s, mantém o pico por 30s e reduz até zero. São até 60 VUs disponíveis; a quantidade de VUs não é igual a requisições/s nem a usuários ativos do produto.

| Rota                         | Proporção | p95 máximo |
| ---------------------------- | --------: | ---------: |
| Landing page                 |       20% |     800 ms |
| Árvore pública               |       30% |     500 ms |
| Clique e redirecionamento    |       10% |     300 ms |
| API de árvores autenticada   |       20% |     500 ms |
| Analytics: overview          |       10% |   1.000 ms |
| Analytics: resposta completa |       10% |   1.500 ms |

Todas as rotas exigem menos de 1% de erros, mais de 99% de respostas com status **e conteúdo** corretos, p99 abaixo de 2.500 ms e nenhuma iteração descartada. Uma taxa HTTP de erros acima de 10% após 30s aborta a execução. Esses limites são critérios iniciais da suíte, não um SLA contratado. O verificador final local é mais estrito: exige zero falhas HTTP ou de conteúdo, zero erros no log e conciliação exata dos eventos de visualização e clique.

O teste local simula IPs distintos da faixa de benchmark `198.18.0.0/15` para distribuir os visitantes. A função SQL de rate limit continua ligada. Os redirects de clique são conferidos sem seguir o destino externo. O tráfego grava apenas eventos no banco temporário; o fixture usa o papel `gatree_runtime` com grants CRUD, e as sessões autenticadas seguem o callback real de verificação e atualização.

Ao terminar ou falhar, o runner encerra sua instância Next e remove seu contêiner e credenciais temporárias. Os outros serviços Docker não são alterados. Os relatórios ficam em `reports/load/<timestamp>/`, ignorados pelo Git e pelo deploy: JSON com métricas e thresholds, HTML com gráficos, log do servidor e contagem final de eventos no banco. O build local fica configurado para esse ensaio; execute o build normal antes de usar uma implantação `--prebuilt`.

## Descobrir o ponto de saturação local

```sh
npm run load:breakpoint
```

Esse perfil também aceita somente o fixture local. Usa 100 sessões JWT fictícias (para evitar concentrar todas as atualizações em uma única linha de sessão) e patamares independentes de 100, 200, 400, 800, 1.200 e 1.600 requisições/s, cada um por 45s. Cada patamar tem até 1.200 VUs disponíveis; VUs são recursos do gerador, não uma contagem de pessoas.

A execução para de aumentar quando encontra falhas HTTP acima de 1%, mais de 1% de iterações descartadas ou p95 acima de 3s. Cruzar um SLO antes disso indica degradação, mesmo com HTTP 200. O limite superior é 1.600/s; se ele passar, o teste não deve afirmar que encontrou a capacidade máxima.

Ao encontrar degradação, o runner testa um ponto intermediário, repete o primeiro patamar reprovado, faz diagnósticos separados de renderização da landing page e APIs autenticadas e verifica recuperação em 50/s. Antes de cada etapa há uma pausa de 8s, remoção somente dos eventos gerados no banco descartável e restauração dos buckets locais de rate limit. Os 20 mil eventos históricos são mantidos.

O PostgreSQL temporário habilita `pg_stat_statements`. Um preload exclusivo do teste registra CPU do processo Next, utilização e atraso do event loop e memória. Outros observadores coletam conexões, atividade e esperas do PostgreSQL e CPU/memória dos contêineres do banco e do k6. Esses observadores não são importados pela aplicação em uso normal nem incluídos no deploy.

Além dos relatórios por etapa, `breakpoint-index.json` guarda a taxa solicitada, erros, descartes e critérios reprovados; `*-sql.json` guarda os SQLs normalizados por custo. Os arquivos `node-samples.jsonl`, `database-samples.jsonl` e `docker-samples.jsonl` permitem distinguir limite da aplicação, banco ou gerador. Para agregar a telemetria depois:

```sh
node tests/load/summarize-breakpoint.mjs reports/load/<timestamp>
```

O runner alinha o header Host à origem localhost para evitar um salto de proxy adicional nos rewrites de locale. Para uma rodada de controle sem os diagnósticos extras, use `GATREE_BREAKPOINT_DIAGNOSTICS=0`. Para salvar um perfil V8, use `GATREE_K6_CPU_PROFILE=1`; o arquivo `node.cpuprofile` fica junto aos relatórios.

Para repetir somente uma faixa, configure `GATREE_BREAKPOINT_RATES` com uma lista crescente entre 25 e 2.000/s. O runner continua limitado ao banco temporário e ao host local.

## Escopo local

A suíte rejeita destinos remotos, inclusive a URL de produção do Gatree. Os comandos `load:local`, `load:breakpoint` e `test:analytics:local` provisionam banco e dados fictícios descartáveis.

## Verificar paridade de analytics

```sh
npm run test:analytics:local
```

Compara a implementação atual com o código anterior à otimização (`853555e`, que precisa existir no histórico Git), usando PostgreSQL real descartável. Não inicia tráfego no site nem lê variáveis de banco de produção. O relatório `analytics-parity.json` fica em `reports/load/<timestamp>/`.

O verificador transpila cópias temporárias dos dois handlers, substitui somente a sessão de autenticação por usuários fictícios e fixa o relógio. Compara status e JSON completos, sem ordenar ou remover campos para esconder diferenças. Exercita períodos, limites inclusivos e milissegundos adjacentes, fusos/DST, dias vazios, valores nulos, cidades codificadas, rankings, cliques sociais, CTR e insights. Também verifica 401/403/404/400, hash de todos os campos dos eventos antes/depois das leituras e visibilidade imediata de um evento novo. As cópias temporárias são removidas ao terminar. Isso valida regras e isolamento de autorização do handler; o fluxo JWT real continua exercitado pelo k6.

Nos patamares de `load:breakpoint`, `eventAudit` concilia eventos armazenados por árvore e link com contadores das respostas válidas do k6, incluindo aquecimento. Eventos inesperados também reprovam a conciliação. Iterações que não chegaram a iniciar ficam em `dropped_iterations`, separadas de perda de eventos. Essa conferência é por origem e quantidade, sem identidade única por requisição; não é prova formal de entrega exatamente uma vez.

## Interpretar

- `http_req_failed`: falhas de transporte ou status inesperado; um HTTP 200 com conteúdo incorreto também reprova `responses_ok`.
- `http_req_duration`: tempo da requisição HTTP (sem DNS/TCP/TLS); os relatórios também guardam as demais métricas nativas do k6.
- `p(95)`: 95% das respostas medidas ficaram abaixo desse tempo.
- `dropped_iterations`: requisições planejadas que o gerador não conseguiu iniciar. Um valor maior que zero reprova a suíte, para não anunciar uma taxa não entregue.
- O aquecimento é marcado como `phase:warmup`; os thresholds e percentis por endpoint usam somente `phase:traffic`.
- O ambiente local compartilha CPU entre aplicação, banco e gerador, e não representa cold starts, CDN, rede ou escala distribuída da Vercel. Um resultado aprovado demonstra somente a carga e a massa testadas.

Resultados: [carga inicial](load-test-results.md) · [saturação e gargalos](load-test-breakpoint-results.md) · [otimização e paridade de analytics](analytics-optimization-results.md).

Referências: [ramping arrival rate](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-arrival-rate/), [thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/), [relatórios HTML](https://grafana.com/docs/k6/latest/results-output/web-dashboard/).
