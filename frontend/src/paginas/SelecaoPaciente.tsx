/**
 * Entrada de uma aba de avaliação do painel: escolher o paciente.
 *
 * O link de cada pessoa abre direto a avaliação da aba, sem passar pelo
 * prontuário completo — que continua disponível pela aba Pacientes.
 */

import { moduloDaAvaliacao, type CaminhoAvaliacao } from "../avaliacoes";
import { CabecalhoModulo } from "../componentes/CabecalhoModulo";
import { ICONE_DA_AVALIACAO } from "../componentes/icones";
import { TabelaPessoas } from "../componentes/TabelaPessoas";

export function SelecaoPaciente({ caminho }: { caminho: CaminhoAvaliacao }) {
  const modulo = moduloDaAvaliacao(caminho);
  return (
    <div className="space-y-6">
      <CabecalhoModulo
        modulo={modulo}
        icone={ICONE_DA_AVALIACAO[caminho]}
        instrucao="Escolha o paciente para abrir a avaliação"
      />

      <TabelaPessoas
        destino={(p) => `/${caminho}/${p.id_pessoa}`}
        statusPadrao={modulo.statusPadrao}
      />
    </div>
  );
}
