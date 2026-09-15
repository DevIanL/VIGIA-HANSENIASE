/**
 * Acesso tipado ao paciente que o prontuário já carregou.
 *
 * Fica fora de `Prontuario.tsx` porque o fast refresh do React exige que um módulo
 * de componente exporte só componentes. Evita que cada aba refaça a requisição do
 * paciente que a moldura acabou de buscar.
 */

import { useOutletContext } from "react-router-dom";

import type { IPessoa } from "../types";

export function usePacienteDoProntuario(): IPessoa {
  return useOutletContext<IPessoa>();
}
