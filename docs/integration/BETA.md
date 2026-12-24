# Candidato de engenharia · 16/12/2026

**Veredito de uso.** Ensaio em perfil descartável. Não substituir a instalação pessoal. O número 0.1.0 do executável também identifica instaladores anteriores incompatíveis como prova da revisão. Living Systems v1.1 é a referência visual, SQLite v16 é o catálogo, e nenhum deles identifica uma publicação.

## Reconciliação

O checkout inicial em 0fac07d tinha só a revisão do README além da base comum. A integração 949c06b continha 32 commits exclusivos e a RC c5b1d39. Não havia sucessora remota com a integração como ancestral, nem tags ou releases no levantamento. O merge 84baf4b conservou o manual de desenvolvimento da integração. A mudança de código da ponta F4 4c8f9fb (cfg de teste do helper) já estava presente. Branches visuais antigas não foram sobrepostas ao shell integrado. A referência v2.1 local conferiu com o SHA-256 do ROADMAP. [PR 5](https://github.com/01110100chony/LapLace/pull/5).

## O que acontece ao usar o aplicativo

| Fluxo observado no código | Caminho e persistência                                                                                                                           | Limite                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Cadastrar e reabrir       | App → workspace_add_local / project_select → main.ts → git.ts e catalog.ts → SQLite. A seleção volta no carregamento.                            | Observar uma pasta não comprova a identidade de outro clone.                                                           |
| Decisão e fonte           | ResumeCockpit → resume_request → decision-store, evidence-adapter e resume-service → C01/C02. A comparação roda de novo ao reabrir.              | O trecho da interface começa no primeiro bloco quando se vincula pelo formulário. O hash cobre o arquivo inteiro.      |
| Contexto                  | ContextCompilerView → compiler_request → context-compiler-service → f2-store. Aprovação, MCP, pacote e consulta passam por session-grant-store.  | Fontes podem mudar depois da última leitura. O pacote já recebido não pode ser recolhido.                              |
| Memória                   | memory_request → bitemporal-service e pin-purge-service → f3-store e CAS. Projeções por tempo de validade e de conhecimento continuam separadas. | Expurgar uma decisão preserva capturas compartilhadas. Cópias externas e respostas anteriores exigem revisão separada. |
| Supervisão                | planner_request → planner-service e planner-supervisor → worktree, f4-store, diff e aprovação nativa para aplicação.                             | Verificador aprovado não comprova requisitos que seu teste não cobre.                                                  |
| Arena e Replay            | intelligence_request → arena-service e replay-service → f5-store, histórico e resultados das execuções.                                          | O ensaio computacional usa o serviço em fixture. A janela não oferece execução livre de comandos.                      |
| Studio                    | [Comparação de worktrees](STUDIO.md) com Git e planos existentes.                                                                                | Sem editor, terminal embutido ou servidor de agentes residente.                                                        |

A PreviewLab continua sendo uma demonstração e não participa da validação do fluxo operacional. Um registro de atividade Mock não é evidência do uso do Codex. A falta de diálogo e de políticas específicas de processo impede habilitar comandos livres. Não foi instalado daemon.

## Ensaios e limites

- [Validade](VALIDADE.md). A RC entregou uma decisão obsoleta após reinício. O novo fluxo recusa a entrega e preserva a revisão. Alterações fora do trecho, comentários e remoção não autorizam conclusão semântica. A revisão de conflito é uma declaração humana local, com texto e histórico. Não há provador semântico.
- [Supervisão e experimentos](SUPERVISAO.md) e [consulta a agentes](PILOTO-CODEX.md). A execução estrita segue bloqueada. Workspace Dev não tem isolamento demonstrado.
- O primeiro [run MSVC](https://github.com/01110100chony/LapLace/actions/runs/49706660655) encontrou formatação herdada em App.tsx. O [seguinte](https://github.com/01110100chony/LapLace/actions/runs/49707706415) encontrou sete falhas por ausência do commit 9254b50 no checkout raso. A CI agora traz o histórico e executa testes Rust da ponte e do helper.
- `node scripts/pilot-resume.mjs` clona cópias públicas, registra notas sintéticas com fonte README, encerra e reabre o serviço e compara HEAD, índice, refs e status antes e depois. A rede é usada para o clone. As leituras seguintes são locais, sem teste de desconexão física. Na primeira rodada sob carga, catálogo frio 497 ms, LapLace 0fac07d → Quant_AI_Itau_Challenge be3b850 → LapLace em 1.891 / 47.951 / 6.398 ms incluindo comparação. Busca em 19 / 5 / 3 ms. Git HEAD e status em 283 / 5.985 / 131 ms, com menor cobertura. Três decisões e três fontes corretas. Uma rodada não permite concluir ganho humano ou percentis.
- O piloto humano está aberto. Cronometre entre abrir e dizer com precisão qual projeto, decisão, fonte, diferença e próxima ação. Compare com as mesmas pastas e notas, alternando a ordem. Registre tempo e acertos de cinco itens. Abaixo de 60 s com 5/5 é a meta.

## Recuperação e privacidade

Feche a janela e qualquer gateway, aguarde a saída do sidecar e preserve uma cópia consistente da pasta inteira de dados, inclusive objetos, diários e registros de expurgo. Não copie somente o SQLite ativo. Ensaie a restauração em perfil isolado. Conserve os tombstones mais recentes para não restaurar dados removidos. Não entregue catálogos ou logs privados. Uma versão anterior não deve abrir um catálogo mais novo sem prova de compatibilidade. Em caso de dúvida mantenha o original fechado. Nunca reaplique automaticamente uma execução interrompida, confira a worktree, o diff e o estado atual da origem.
