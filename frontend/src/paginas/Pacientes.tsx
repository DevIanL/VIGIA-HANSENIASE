/**
 * Índice de pessoas — a porta para o prontuário.
 *
 * Lista pacientes e contatos juntos, porque no Master Patient Index eles são a mesma
 * entidade. O filtro por situação é o que separa quem está em tratamento de quem
 * está em monitoramento ou foi descartado.
 */

import { MODULO_PACIENTES } from "../avaliacoes";
import { CabecalhoModulo } from "../componentes/CabecalhoModulo";
import { IconePacientes } from "../componentes/icones";
import { TabelaPessoas } from "../componentes/TabelaPessoas";

export function Pacientes() {
  return (
    <div className="space-y-6">
      <CabecalhoModulo
        modulo={MODULO_PACIENTES}
        icone={IconePacientes}
        instrucao="Escolha a pessoa para abrir o prontuário completo"
      />

      <TabelaPessoas destino={(p) => `/pacientes/${p.id_pessoa}`} somentePacientes />
    </div>
  );
}
