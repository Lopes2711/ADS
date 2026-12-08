import type { AcademicCalendar } from '@/domain/scheduling';
import type { Mode, Query, ScheduleComparisonView, WorkspaceView } from '@/application/contracts/workspace';

export type ChangeScheduleCommand = {
  scheduleId: string;
  lessonId: string;
  kind: string;
  value: string;
  extra: string;
  name?: string;
  targetCalendar?: AcademicCalendar;
};

export type UpdateRuleCommand = {
  id: string;
  active: boolean;
  severity: string;
  minutes?: number;
};

export interface AdsRepository {
  getWorkspace(mode: Mode, query: Query): Promise<WorkspaceView>;
  compareSchedules(leftId?: string, rightId?: string): Promise<ScheduleComparisonView>;
  changeSchedule(command: ChangeScheduleCommand): Promise<string>;
  updateRule(command: UpdateRuleCommand): Promise<void>;
  configureCalendar(scheduleId: string, calendar: AcademicCalendar): Promise<void>;
  importPrepared(calendar: AcademicCalendar): Promise<string>;
  searchCalendarTargets(scheduleId: string, scope: string | null, query: string): Promise<string[]>;
}
