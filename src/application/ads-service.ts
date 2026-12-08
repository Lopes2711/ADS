import type { AdsRepository, ChangeScheduleCommand, UpdateRuleCommand } from './ports/ads-repository';
import type { Mode, Query, ScheduleComparisonView, WorkspaceView } from './contracts/workspace';
import type { AcademicCalendar } from '@/domain/scheduling';

export class AdsService {
  constructor(private readonly repository: AdsRepository) {}

  workspace(mode: Mode, query: Query): Promise<WorkspaceView> {
    return this.repository.getWorkspace(mode, query);
  }

  compareSchedules(leftId?: string, rightId?: string): Promise<ScheduleComparisonView> {
    return this.repository.compareSchedules(leftId, rightId);
  }

  change(command: ChangeScheduleCommand): Promise<string> {
    return this.repository.changeSchedule(command);
  }

  updateRule(command: UpdateRuleCommand): Promise<void> {
    if (!command.id.trim()) throw new Error('Regra inválida.');
    if (!['ERRO', 'AVISO'].includes(command.severity)) throw new Error('Gravidade inválida.');
    if (command.minutes !== undefined &&
      (!Number.isInteger(command.minutes) || command.minutes < 1 || command.minutes > 1440)) {
      throw new Error('O limite da regra tem de estar entre 1 e 1440 minutos.');
    }
    return this.repository.updateRule(command);
  }

  configureCalendar(scheduleId: string, calendar: AcademicCalendar): Promise<void> {
    return this.repository.configureCalendar(scheduleId, calendar);
  }

  importPrepared(calendar: AcademicCalendar): Promise<string> {
    return this.repository.importPrepared(calendar);
  }

  searchCalendarTargets(scheduleId: string, scope: string | null, query: string): Promise<string[]> {
    return this.repository.searchCalendarTargets(scheduleId, scope, query);
  }
}
