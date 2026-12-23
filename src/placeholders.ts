import type { Moment } from 'moment';
import type { NoteLocation } from './periodic';
import type { Season } from './season';

const DATE_FORMAT = 'YYYY-MM-DD';

/** The note's name, or its full path if the name alone has no year in it. */
function monthlyLink(month: Moment, { format, folder }: NoteLocation): string {
	const path = month.format(format);
	const name = path.split('/').pop() ?? path;
	if (name.includes(month.format('YYYY'))) return name;
	return folder ? `${folder}/${path}` : path;
}

/**
 * Simple template placeholders, used when Templater isn't available. Every date
 * comes from the season, never from today. Unknown placeholders are kept.
 *
 * `{{title}}`, `{{season}}`, `{{year}}`, `{{previous}}`, `{{next}}`, `{{months}}`
 * (links to the monthly notes), and `{{start}}`, `{{end}}` and `{{date}}` (the
 * same as start), which take a moment format: `{{start:MMMM D}}`.
 */
export function fillPlaceholders(
	template: string,
	season: Season,
	monthly: NoteLocation,
): string {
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
					return season.months
						.map((m) => `[[${monthlyLink(m, monthly)}|${m.format('MMM YY')}]]`)
						.join(' - ');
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
