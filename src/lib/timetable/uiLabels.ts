/** Textos apresentados na interface. Os identificadores internos nunca são mostrados ao utilizador. */
const RULE_PRESENTATION: Record<string, { label: string; description: string }> = {
  VALID_INTERVAL: {
    label: 'Hora de fim inválida',
    description: 'Cada aula deve terminar depois da hora a que começa.',
  },
  SCHEDULE_WINDOW: {
    label: 'Fora do horário de funcionamento',
    description: 'As aulas devem decorrer nos dias e no período horário definidos para o funcionamento.',
  },
  MAX_3H_CONSECUTIVAS: {
    label: 'Mais de 3 horas seguidas',
    description: 'A mesma unidade curricular não deve ter mais de 3 horas seguidas para a mesma turma.',
  },
  PROFESSOR_OVERLAP: {
    label: 'Docente com aulas sobrepostas',
    description: 'Um docente não pode dar duas aulas ao mesmo tempo.',
  },
  SHIFT_OVERLAP: {
    label: 'Aulas sobrepostas no mesmo turno',
    description: 'As aulas de um mesmo turno não podem decorrer ao mesmo tempo.',
  },
  TURMA_OVERLAP: {
    label: 'Aulas sobrepostas na mesma turma',
    description: 'Os alunos da mesma turma não devem ter duas aulas ao mesmo tempo.',
  },
  ROOM_OVERLAP: {
    label: 'Sala ocupada em simultâneo',
    description: 'Uma sala não pode ser utilizada por duas aulas ao mesmo tempo.',
  },
  ROOM_CAPACITY: {
    label: 'Sala sem lugares suficientes',
    description: 'A sala deve ter lugares suficientes para todos os alunos inscritos.',
  },
  ROOM_TYPE: {
    label: 'Sala sem as características necessárias',
    description: 'A sala deve ter as características necessárias para a aula, como laboratório ou anfiteatro.',
  },
  MISSING_ROOM: {
    label: 'Sala por atribuir',
    description: 'Todas as aulas que precisam de sala devem ter uma sala atribuída.',
  },
};

export function getRuleLabel(code: string | null | undefined): string {
  if (!code) return 'Situação a verificar';
  return RULE_PRESENTATION[code]?.label ?? 'Situação a verificar';
}

export function getRuleDescription(code: string | null | undefined): string {
  if (!code) return 'Verifique os detalhes desta situação.';
  return RULE_PRESENTATION[code]?.description ?? 'Verifique os detalhes desta regra.';
}

export function getSeverityLabel(severity: string): string {
  return severity === 'ERRO' ? 'A corrigir' : 'Atenção';
}

export function getRuleTypeLabel(severity: string): string {
  return severity === 'ERRO' ? 'Obrigatória' : 'Recomendável';
}
