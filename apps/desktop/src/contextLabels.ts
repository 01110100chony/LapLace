import { t as tr } from "./locale/index.ts";
import type { OmissionReason } from "@laplace/contracts";

export const omissionLabels: Record<OmissionReason, string> = {
  excluded: tr("Excluído pela política de captura."),
  sensitive_path: tr("Caminho sensível."),
  linked_path: tr("Link ou redirecionamento de caminho."),
  nested_project: tr("Pertence a outro checkout ou aos dados do aplicativo."),
  not_file: tr("O caminho não indica um arquivo regular."),
  missing: tr("O arquivo não estava disponível no início da leitura."),
  unreadable: tr("O arquivo não pôde ser lido."),
  too_large: tr("O arquivo excede o limite individual."),
  total_limit: tr("O arquivo excederia o limite total de bytes."),
  binary: tr("O arquivo é binário ou usa outra codificação."),
  changed: tr("O arquivo mudou ou foi removido durante a leitura."),
  duplicate_path: tr("A seleção já contém esse arquivo."),
  capture_invalidated: tr("Os bytes foram descartados com a captura."),
};
