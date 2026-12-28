/**
 * Stepping between weeks, months and years, and the paths of their notes. Pure
 * functions: nothing here touches the vault.
 */
import type { Moment } from 'moment';
import type { DetectedKind, NoteLocation, PeriodKind } from './periodic';

const UNITS = { weekly: 'week', monthly: 'month', yearly: 'year' } as const;

/** Whether a weekly format names ISO weeks, which don't depend on the locale. */
export function usesIsoWeeks(format: string): boolean {
	return /[GWE]/.test(format.replace(/\[[^\]]*\]/g, ''));
}

/** The first day of the period a date is in. ISO weeks always start on Monday. */
export function startOfPeriod(date: Moment, kind: PeriodKind, format: string): Moment {
	const isIsoWeek = kind === 'weekly' && usesIsoWeeks(format);
	return date.clone().startOf(isIsoWeek ? 'isoWeek' : UNITS[kind]);
}

/** The first day of the period before (-1) or after (1) the one starting on this date. */
export function stepPeriod(start: Moment, kind: PeriodKind, step: -1 | 1): Moment {
	return start.clone().add(step, UNITS[kind]);
}

/**
 * Where the note for a day or a longer period can be. A new note belongs in the first place. A weekly
 * note can have a second one, because its folder can depend on the day it was
 * created, in a week that crosses into a new month or year.
 */
export function periodPaths(
	start: Moment,
	kind: DetectedKind,
	{ format, folder }: NoteLocation,
): string[] {
	const paths = Array.from({ length: kind === 'weekly' ? 7 : 1 }, (_, day) => {
		const name = start.clone().add(day, 'days').format(format);
		return `${folder ? `${folder}/` : ''}${name}.md`;
	});
	return [...new Set(paths)];
}
