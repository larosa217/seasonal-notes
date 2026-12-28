import type { Moment } from 'moment';
import { moment } from './moment';
import type { Season } from './season';

const DATE_FORMAT = 'YYYY-MM-DD';

/**
 * The placeholders Periodic Notes supports in every note: `{{title}}`,
 * `{{date}}` and `{{time}}`, with an optional offset and format, such as
 * `{{date+1M:MMMM}}`. As in Periodic Notes, offsets ignore case, so `m` is months.
 */
export function fillDatePlaceholders(template: string, title: string, date: Moment): string {
	const units = { y: 'years', q: 'quarters', m: 'months', w: 'weeks', d: 'days' } as const;
	return template.replace(
		/\{\{\s*(title|date|time)\s*(?:([+-]\d+)([yqmwd]))?\s*(?::([^{}]+))?\}\}/gi,
		(_match, name: string, offset?: string, unit?: string, format?: string) => {
			if (name.toLowerCase() === 'title') return title;
			if (name.toLowerCase() === 'time' && !format) return moment().format('HH:mm');
			if (!offset && !format) return title;
			const key = (unit ?? 'd').toLowerCase() as keyof typeof units;
			const now = moment();
			return date
				.clone()
				.set({ hour: now.hour(), minute: now.minute(), second: now.second() })
				.add(Number(offset ?? 0), units[key])
				.format(format?.trim() ?? DATE_FORMAT);
		},
	);
}

/** The placeholders Periodic Notes only supports in daily notes: `{{yesterday}}` and `{{tomorrow}}`. */
export function fillNeighborPlaceholders(template: string, date: Moment, format: string): string {
	return template.replace(/\{\{\s*(yesterday|tomorrow)\s*\}\}/gi, (_match, name: string) =>
		date
			.clone()
			.add(name.toLowerCase() === 'yesterday' ? -1 : 1, 'days')
			.format(format),
	);
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * The placeholders Periodic Notes only supports in weekly notes, for a day of
 * that week: `{{monday:MMMM D}}`.
 */
export function fillWeekdayPlaceholders(template: string, weekStart: Moment): string {
	return template.replace(
		new RegExp(`\\{\\{\\s*(${WEEKDAYS.join('|')})\\s*:([^{}]*)\\}\\}`, 'gi'),
		(_match, name: string, format: string) => {
			const days = (WEEKDAYS.indexOf(name.toLowerCase()) - weekStart.day() + 7) % 7;
			return weekStart.clone().add(days, 'days').format(format.trim() || DATE_FORMAT);
		},
	);
}

/**
 * Simple template placeholders, used when Templater isn't available. Every date
 * comes from the season, never from today. Unknown placeholders are kept.
 *
 * `{{title}}`, `{{season}}`, `{{year}}`, `{{previous}}`, `{{next}}`, `{{months}}`
 * (links to the monthly notes), and `{{start}}`, `{{end}}` and `{{date}}` (the
 * same as start), which take a moment format: `{{start:MMMM D}}`.
 */
export function fillPlaceholders(template: string, season: Season): string {
	return template.replace(
		/\{\{\s*(\w+)\s*(?::([^{}]*))?\}\}/g,
		(match, name: string, format?: string) => {
			const dateFormat = format?.trim() || DATE_FORMAT;
			switch (name.toLowerCase()) {
				case 'title':
					return season.name;
				case 'season':
					return season.label;
				case 'year':
					return String(season.year);
				case 'previous':
					return season.previous.name;
				case 'next':
					return season.next.name;
				case 'months':
					return season.monthLinks.join(' - ');
				case 'start':
				case 'date':
					return season.start.format(dateFormat);
				case 'end':
					return season.end.format(dateFormat);
				default:
					return match;
			}
		},
	);
}
