import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { prisma } from './client';
import { change, snapshot } from './schedule-commands';
import { compareSchedules as compare, view } from './workspace-query';
import { searchCalendarTargets } from './calendar-targets';
import {
  validateBreakTargets,
  classifySemesters,
  obsoleteRule,
  type AcademicCalendar
} from '@/domain/scheduling';
import type { AdsRepository, ChangeScheduleCommand, UpdateRuleCommand } from '@/application/ports/ads-repository';
import type { Mode, Query, ScheduleComparisonView, WorkspaceView } from '@/application/contracts/workspace';
import { importPrepared } from './import-prepared.mjs';

export class PrismaAdsRepository implements AdsRepository {
  getWorkspace(mode: Mode, query: Query): Promise<WorkspaceView> {
    return view(mode, query) as Promise<WorkspaceView>;
  }

  compareSchedules(leftId?: string, rightId?: string): Promise<ScheduleComparisonView> {
    return compare(leftId, rightId);
  }

  changeSchedule(command: ChangeScheduleCommand): Promise<string> {
    return change(
      command.scheduleId,
      command.lessonId,
      command.kind,
      command.value,
      command.extra,
      command.name,
      command.targetCalendar
    );
  }

  async updateRule(command: UpdateRuleCommand): Promise<void> {
    const rule = await prisma.rule.findUniqueOrThrow({ where: { id: command.id } });
    if (obsoleteRule(rule.code)) throw new Error('Esta regra já não está disponível.');
    let parameters = rule.parameters;

    if (rule.code === 'MAX_3H_CONSECUTIVAS') {
      if (command.minutes === undefined) throw new Error('Indique o limite de duração.');
      parameters = JSON.stringify({ maxDurationMinutes: command.minutes });
    }

    await prisma.rule.update({
      where: { id: command.id },
      data: { isActive: command.active, severity: command.severity, parameters }
    });
  }

  async configureCalendar(scheduleId: string, calendar: AcademicCalendar): Promise<void> {
    await prisma.$transaction(async transaction => {
      const schedule = await transaction.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
      if (schedule.calendarJson && schedule.parentId) {
        throw new Error('Crie outro horário para alterar o calendário de uma versão gerada.');
      }

      const original = await snapshot(scheduleId, transaction);
      if (!original.length) throw new Error('Horário sem aulas.');
      validateBreakTargets(calendar, original);

      const classified = classifySemesters(original, calendar, true);
      for (const firstSemester of [0, 1]) {
        const ids = classified
          .filter(lesson => lesson.firstSemester === firstSemester)
          .map(lesson => lesson.id);

        for (let index = 0; index < ids.length; index += 400) {
          await transaction.lesson.updateMany({
            where: { scheduleId, id: { in: ids.slice(index, index + 400) } },
            data: { firstSemester }
          });
        }
      }

      await transaction.schedule.update({
        where: { id: scheduleId },
        data: { calendarJson: JSON.stringify(calendar) }
      });
    }, { timeout: 180000 });
  }

  async importPrepared(calendar: AcademicCalendar): Promise<string> {
    const data = JSON.parse(await readFile(join(process.cwd(), 'data', 'prepared.json'), 'utf8'));
    const result = await importPrepared(prisma, data, calendar);
    return result.id;
  }

  searchCalendarTargets(scheduleId: string, scope: string | null, query: string): Promise<string[]> {
    return searchCalendarTargets(scheduleId, scope, query);
  }
}
