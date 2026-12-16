# Retomada e validade da fonte

## Decisão registrada antes da mudança de comportamento

Em 15/12, no merge 84baf4b (integração 949c06b + main 0fac07d), o ensaio source-validity.test.ts abriu um catálogo real após alterar centavos para reais. compiler.packageExport devolveu o pacote autorizado antes da mudança. A asserção de recusa falhou (Missing expected rejection). A captura estava íntegra, mas a fonte atual não havia sido consultada. A v2.1, SHA-256 conferido com o ROADMAP, separa esses fatos em INV-04/08/11.

A alternativa mínima seria um alerta na janela. Não cobre o gateway independente. Uma análise de AST com índice persistente e observador permanente precisaria de migração, orçamento de CPU e regras por linguagem, e ainda perderia arquivos removidos fora da sessão. Escolhemos comparar sob demanda, de modo conservador, no serviço. A revisão humana continua soberana. Mesmo um comentário altera a versão aprovada e requer recaptura se a fonte for entregue como atual. O sinal de possível impacto é separado do bloqueio de versão. A projeção temporal também precisa ser reavaliada.

O selo privado fica no JSON local da prévia. Nenhum campo novo no protocolo público ou tabela nova. Prévia antiga sem selo exige recompilação. Reversão por checkout anterior com catálogo restaurado de backup consistente, revogando concessões antes de voltar a um cliente antigo sem esta defesa. A troca de versão não revoga cópias externas. Não há garantia de instantâneo atômico do disco nem isolamento de processo.

## Revisão adversarial da memória temporal · 16/12

Em 8b6b06c, dois testes em `source-validity.test.ts` registraram uma afirmação canônica em Memória e aprovaram um pacote que continha a afirmação sem incluir o arquivo separadamente. Substituir a fonte de um trecho ou corromper os bytes de uma prova fixada no CAS deixou a revisão temporal inalterada. Nos dois ensaios a entrega ocorreu e a asserção de recusa falhou.

Conferir somente a data e o identificador da revisão não cobre esses casos. Em vez de invalidar todo o catálogo a cada alteração ou duplicar os bytes da prova no manifesto, revalidar as referências das afirmações selecionadas no serviço. Um trecho depende da captura, do bloco e do arquivo atual. Uma prova fixada depende do vínculo e dos bytes preservados no CAS, independentemente da pasta de trabalho. Rejeitar também promoção canônica sem decisão humana explícita. Afirmações humanas sem anexo permanecem declarações sem prova de arquivo. O custo adicional é proporcional às provas selecionadas. Sem migração. Na reversão, revogar as concessões e evitar exportar essas afirmações pela versão anterior.
