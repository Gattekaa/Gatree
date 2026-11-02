# Regressão de validação dos DTOs

As ações de aparência da árvore e create/update de links validam o objeto inteiro antes de construir a escrita no Prisma. Chaves extras são rejeitadas, incluindo propriedades aninhadas de aparência. Backgrounds têm formatos distintos para sólido, gradiente, imagem e animação; estilos validam enums e cores, e a base da animação precisa ser uma string válida. Apenas os valores retornados pela validação são usados na escrita.

Enabled, thumbnail e agendamento também são validados. Objetos como `{ enabled: { set: false } }` ou `{ thumbnail: { set: "..." } }` retornam `errors.invalidData`. Os toggles de enabled e prioridade exigem booleanos reais; a validação acontece antes de qualquer gravação, inclusive do `updateMany` de prioridade. As verificações de usuário e proprietário permanecem ativas.

Não houve alteração de schema, dados legados, credenciais ou produção. JSONs nulos de background/linkStyle/socialIcons mantêm a semântica anterior de não alterar o campo; avatar, cores individuais e agendamento mantêm seus resets existentes.

## Executar

```sh
npm test
npm run test:dto:local
```

O primeiro comando inclui os testes de schemas em `lib/dto-validation.test.ts`. Verifica campos extras, tipos inválidos, objetos de operação do ORM, corpo inválido, datas, imagens e compatibilidade com todos os temas existentes.

O segundo exige Docker Desktop e cria PostgreSQL 17 descartável, com conta e dados sintéticos e grants reais de runtime. O harness `tests/security/dto-regression.mjs` chama as ações e handlers reais, substituindo somente a identidade autenticada e os adapters de cache/headers do Next. Não faz requisições ao site publicado nem utiliza o banco configurado no ambiente normal. O runner sobrescreve as URLs de banco com o endereço do contêiner local.

Além de verificar a resposta de erro, calcula um fingerprint das tabelas de árvores, links, short links, rascunhos e sessões para assegurar que os payloads rejeitados não provocaram gravações ou efeitos parciais. Testa duas contas distintas, requisições sem identidade e fluxos válidos de aparência, link parcial, produtos, Instagram, miniaturas, agendamento e prioridade.

Para compilar no mesmo ambiente isolado após os testes:

```sh
GATREE_DTO_BUILD=1 npm run test:dto:local
```

É uma opção somente do runner local; não configura nem implanta a aplicação. Não é um teste HTTP/OAuth end-to-end. O relatório `dto-regression.json` fica em `reports/load/<timestamp>/`, ignorado pelo Git e pelo deploy. O banco descartável é removido ao terminar, inclusive em caso de falha. O build produzido usa configuração de teste local e não deve ser promovido como artefato de produção.

## Resultado desta correção

- 106 testes automatizados passaram, incluindo 8 novos grupos de testes de DTO.
- 102 cenários locais com PostgreSQL real passaram; payloads indevidos foram rejeitados sem alterar as tabelas verificadas.
- Todos os temas atuais passaram na validação; os dados válidos de produtos, Instagram e agendamento continuaram aceitos.
- Build Next em modo de produção, executado localmente contra o banco descartável, passou.
- ESLint e verificação de tipos passaram.

Evidência desta execução: `reports/load/2026-11-02T02-10-42-500Z/dto-regression.json`. Nenhum push ou deploy foi realizado.
