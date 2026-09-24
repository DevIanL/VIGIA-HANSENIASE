/**
 * Índice de pessoas — a porta para o prontuário.
 *
 * Lista pacientes e contatos juntos, porque no Master Patient Index eles são a mesma
 * entidade. O filtro por situação é o que separa quem está em tratamento de quem
 * está em monitoramento ou foi descartado.
 */

import { TabelaPessoas } from "../componentes/TabelaPessoas";

export function Pacientes() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pessoas</h1>
        <p className="text-sm text-slate-500">
          Pacientes e contatos no mesmo índice — é o que permite a um contato virar
          paciente sem perder o histórico.
        </p>
      </div>

      <TabelaPessoas destino={(p) => `/pacientes/${p.id_pessoa}`} />
    </div>
  );
}
