# F2 · evidências do piloto Codex

## Escopo e reprodução

Windows x64, Node 24.22.3 e helper GNU do próprio projeto. A referência é a integração 949c06b com main, no ramo beta/retomada-verificavel. Execute na raiz após a instalação congelada. O smoke padrão usa os dois bundles de distribuição e não abre uma sessão de IA.

```powershell
$env:RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'
pnpm --filter @laplace/desktop prepare:sidecar
node scripts/pilot-codex.mjs
node --test --test-concurrency=1 apps/local-service/test/f2*.test.ts
```

O teste cria um repositório temporário, grava um código aleatório de 96 bits em uma fonte TypeScript, captura o arquivo, compila a prévia e confere se o manifesto divulgado omite tanto a resposta quanto um segundo código marcado como `db_only`. Compara integralmente o item de ContextPackage com o conteúdo de `laplace_context_read` no processo MCP stdio, revoga a concessão e exige recusa na conexão já aberta e na nova exportação. O teste descarta o catálogo ao terminar.

Para o piloto externo há um comando separado, `node scripts/pilot-codex.mjs --live-chatgpt`. Ele envia duas consultas sintéticas e consome cota da sessão ChatGPT já autenticada. Exige autorização para esse uso e Workspace Dev sem isolamento comprovado. O script verifica o login, prepara um sidecar de desenvolvimento temporário e executa as operações de concessão e consulta pelo IPC JSONL. A versão de distribuição ignora o argumento de desenvolvimento. O teste não habilita a opção no instalador.

## Observações

- A CLI instalada era 0.172.0. O adaptador exige 0.157.0 em Workspace Dev. Para preservar a instalação local, foi utilizado o binário temporário do pacote oficial [@openai/codex 0.157.0-win32-x64](https://registry.npmjs.org/@openai%2fcodex/0.157.0-win32-x64), verificado por SHA-512 contra `dist.integrity` antes da extração. O PATH foi alterado somente para o processo de teste. A versão instalada permaneceu intacta.
- O smoke empacotado passou em 13,4 s. F2-M01, M02 e M03 passaram em execuções individuais com dados sintéticos. M02 incluiu expiração, troca de escopo e destino, revogação entre operações, paginação, omissão de dados locais e reavaliação de handoff adulterado. M03 incluiu revisão persistida e reinício sem modo de desenvolvimento, com resposta simulada.
- Sob carga de compilação, houve falhas intermitentes de cadastro Git (`git_timeout`, cerca de 7 s) e de detecção da CLI (`probe_failed` e `codex_unavailable`). Depois dessas falhas foram repetidos os mesmos testes. O tempo limite da sonda do produto continua sendo 2,5 s por subprocesso.

## Resultado do piloto externo em 16/12/2026

**Aceite em aberto.** Em e755f23, com alterações locais em integração, o helper de desenvolvimento iniciou a CLI autenticada para os dois canais com o mesmo manifesto e a mesma concessão. A sessão de teste foi revogada ao final. Nenhum canal produziu resposta, citação ou contagem de tokens.

| Canal          | Estado              | Duração auditada | Conteúdo da fonte                                               |
| -------------- | ------------------- | ---------------: | --------------------------------------------------------------- |
| ContextPackage | timeout             |       123.562 ms | 55 B preparados para a CLI. Consumo pelo provedor desconhecido. |
| MCP stdio      | timeout, `not_used` |       123.143 ms | 0 B em leituras completas observadas.                           |

A quantidade de bytes exclui o envelope JSON. Dois ensaios anteriores do MCP terminaram por tempo em 121.450 e 159.972 ms, com `not_used`, nenhum conteúdo de fonte lido e nenhuma citação.

Uma execução de diagnóstico com a CLI 0.157.0, os mesmos argumentos de Workspace Dev e um pedido sintético de resposta curta, sem servidor MCP, registrou HTTP 403 no stderr e nenhum evento JSONL em 60 segundos. Controles de 50 segundos com as versões 0.157.0 e 0.172.0 também não emitiram eventos. O controle avulso não atribui uma causa específica ao timeout na aplicação. Nenhuma permissão foi alterada. O piloto recusa uma sessão autenticada por chave de API e repete somente a sondagem ou negação anterior ao lançamento. O teste não aceita o timeout como sucesso.

## Limites de interpretação

Para passar, o teste externo exige que o valor aleatório apareça na resposta, que o identificador e o digest coincidam com a seleção, que não existam citações desconhecidas e que os bytes de fonte coincidam. Em MCP exige um registro permitido da leitura completa daquela referência. O indicador `observed` da aplicação também pode decorrer de uma chamada de resumo ou busca. Os registros são vinculados à concessão. Durante o piloto, nenhuma outra consulta usa a mesma concessão em paralelo. No pacote estático, o teste verifica a resposta e a disponibilidade do conteúdo. Não há telemetria de leitura interna do modelo.

## LPAC

Em 16/12/2026, o helper GNU com `--laplace-codex-boundary-probe` e a CLI 0.157.0 em área de teste leu o controle autorizado e recebeu recusa no controle externo. O erro histórico 0xc0000142 não apareceu nessa execução. A consulta de metadados do CODEX_HOME vazio funcionou, mas a canonicalização e `GetFinalPathNameByHandleW` com flags 0 e 8 retornaram erro 5. As variantes 2 e 10 retornaram sucesso. O login offline da CLI falhou na canonicalização. O controle separado `node scripts/probe-codex-read.mjs <caminho-absoluto-da-cli>` conseguiu ler os dois arquivos fora do sandbox e não comprovou os dois controles dentro dele (saídas 2 e 1). Nenhuma ACL foi relaxada. A modalidade estrita permanece bloqueada.
