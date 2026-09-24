/**
 * Entrada de uma aba de avaliação do painel: escolher o paciente.
 *
 * O link de cada pessoa abre direto a avaliação da aba, sem passar pelo
 * prontuário completo — que continua disponível pela aba Pacientes.
 */

import { TabelaPessoas } from "../componentes/TabelaPessoas";

export function SelecaoPaciente({ caminho, rotulo }: { caminho: string; rotulo: string }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{rotulo}</h1>
        <p className="text-sm text-slate-500">
          Escolha o paciente para abrir a avaliação.
        </p>
      </div>

      <TabelaPessoas destino={(p) => `/${caminho}/${p.id_pessoa}`} />
    </div>
  );
}
