import type { AcademicCalendar, EvaluationResult, LessonData, RoomData } from '@/domain/scheduling';

export const PAGE_SIZE = 10;

export type Query = {
  schedule?: string;
  q?: string;
  day?: string;
  page?: string;
  lesson?: string;
  error?: string;
  new?: string;
  impact?: string;
  audit?: string;
  findingPage?: string;
  roomPage?: string;
  unresolved?: string;
};

export type Mode = 'home' | 'horarios' | 'regras' | 'alocacao' | 'mudancas' | 'importar';

export type ScheduleOption = {
  id: string;
  name: string;
  isMain: boolean;
  parentId: string | null;
};

export type ScheduleRecord = ScheduleOption & { calendarJson: string | null };

export type RuleRecord = {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  severity: string;
  parameters: string | null;
};

export type ChangeRecord = {
  id: string;
  kind: string;
  detail: string;
  beforeJson: string;
  afterJson: string;
};

export type ComparedSchedule = {
  id: string;
  name: string;
  parentId: string | null;
  evaluation: EvaluationResult;
};

export type ScheduleComparisonView = {
  schedules: ScheduleOption[];
  left: ComparedSchedule | null;
  right: ComparedSchedule | null;
  error?: string;
};

export type WorkspaceView = {
  calendar: AcademicCalendar | null;
  schedule: ScheduleRecord | undefined;
  schedules: ScheduleOption[];
  sid: string;
  count: number;
  total: number;
  page: number;
  lessons: LessonData[];
  rules: RuleRecord[];
  rooms: RoomData[];
  selected: LessonData | null;
  history: ChangeRecord | null;
  roomCount: number;
  neighbors: LessonData[];
  evaluation: EvaluationResult | null;
  range: {
    _min: { startTime: Date | null };
    _max: { startTime: Date | null };
  } | null;
};
