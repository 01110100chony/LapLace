# Retomada e validade da fonte

## Decisão registrada antes da mudança de comportamento

Em 15/12, no merge 84baf4b (integração 949c06b + main 0fac07d), o ensaio source-validity.test.ts abriu um catálogo real após alterar centavos para reais. compiler.packageExport devolveu o pacote autorizado antes da mudança. A asserção de recusa falhou (Missing expected rejection). A captura estava íntegra, mas a fonte atual não havia sido consultada. A v2.1, SHA-256 conferido com o ROADMAP, separa esses fatos em INV-04/08/11.

A alternativa mínima seria um alerta na janela. Não cobre o gateway independente. Uma análise de AST com índice persistente e observador permanente precisaria de migração, orçamento de CPU e regras por linguagem, e ainda perderia arquivos removidos fora da sessão. Escolhemos comparar sob demanda, de modo conservador, no serviço. A revisão humana continua soberana. Mesmo um comentário altera a versão aprovada e requer recaptura se a fonte for entregue como atual. O sinal de possível impacto é separado do bloqueio de versão. A projeção temporal também precisa ser reavaliada.

O selo privado fica no JSON local da prévia. Nenhum campo novo no protocolo público ou tabela nova. Prévia antiga sem selo exige recompilação. Reversão por checkout anterior com catálogo restaurado de backup consistente, revogando concessões antes de voltar a um cliente antigo sem esta defesa. A troca de versão não revoga cópias externas. Não há garantia de instantâneo atômico do disco nem isolamento de processo.
