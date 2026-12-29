import { parseISO } from 'date-fns';
import type { FormatDate } from '@/i18n/format';
import type { Cycle } from '@/services/cycles.service';

export function formatCycleDateRange(
   cycle: Pick<Cycle, 'startDate' | 'endDate'>,
   formatDate: FormatDate
): string {
   return `${formatDate(parseISO(cycle.startDate), 'MMM d')} – ${formatDate(parseISO(cycle.endDate), 'MMM d, yyyy')}`;
}
