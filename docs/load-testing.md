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

## Checagem leve da produção

```sh
npm run load:prod
```

O destino desse comando é fixo: `https://gatree.vercel.app`. São 2 requisições/s durante 30s, apenas landing page, `robots.txt` e a resposta 401 esperada da API sem autenticação. Não acessa árvores públicas, links de clique, imagens das lojas ou contas reais, e não cria eventos de analytics do Gatree. Usa verificações de status e conteúdo; o 401 esperado não conta como falha.

Essa checagem confirma disponibilidade e latência do deploy com pouca carga. Não determina a capacidade máxima da Vercel ou do banco de produção. O script rejeita carga completa contra hosts remotos e credenciais no perfil de produção.

## Interpretar

- `http_req_failed`: falhas de transporte ou status inesperado; um HTTP 200 com conteúdo incorreto também reprova `responses_ok`.
- `http_req_duration`: tempo da requisição HTTP (sem DNS/TCP/TLS); os relatórios também guardam as demais métricas nativas do k6.
- `p(95)`: 95% das respostas medidas ficaram abaixo desse tempo.
- `dropped_iterations`: requisições planejadas que o gerador não conseguiu iniciar. Um valor maior que zero reprova a suíte, para não anunciar uma taxa não entregue.
- O aquecimento é marcado como `phase:warmup`; os thresholds e percentis por endpoint usam somente `phase:traffic`.
- O ambiente local compartilha CPU entre aplicação, banco e gerador, e não representa cold starts, CDN, rede ou escala distribuída da Vercel. Um resultado aprovado demonstra somente a carga e a massa testadas.

Resultados da execução inicial: [relatório](load-test-results.md).

Referências: [ramping arrival rate](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-arrival-rate/), [thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/), [relatórios HTML](https://grafana.com/docs/k6/latest/results-output/web-dashboard/).
