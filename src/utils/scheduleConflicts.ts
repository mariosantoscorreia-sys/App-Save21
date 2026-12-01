import {
  ScheduleBlockPeriod,
  SchedulePeriod,
  TechnicianScheduleNote,
} from '../types';
import { formatDatePt } from './formatters';

export function isUnavailabilityNote(note: TechnicianScheduleNote): boolean {
  return note.visibleToManager && note.type !== 'Nota Pessoal';
}

export function periodsOverlap(
  notePeriod: ScheduleBlockPeriod,
  orderPeriod: SchedulePeriod
): boolean {
  if (notePeriod === 'Dia Todo') return true;
  if (notePeriod === 'Manhã/Tarde' || orderPeriod === 'Manhã/Tarde') return true;
  return notePeriod === orderPeriod;
}

export function getTechnicianScheduleConflicts(
  scheduleNotes: TechnicianScheduleNote[],
  technicianId: string,
  scheduledDate: string,
  scheduledPeriod: SchedulePeriod
): TechnicianScheduleNote[] {
  if (!technicianId || !scheduledDate) return [];
  return scheduleNotes.filter(
    (note) =>
      isUnavailabilityNote(note) &&
      note.technicianId === technicianId &&
      note.date === scheduledDate &&
      periodsOverlap(note.period, scheduledPeriod)
  );
}

export function formatConflictSummaryPt(
  techName: string,
  note: TechnicianScheduleNote
): string {
  return `${techName} tem ${note.type} ("${note.title}") em ${formatDatePt(
    note.date
  )} (${note.period}).`;
}
