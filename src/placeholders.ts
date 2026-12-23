import type { Season } from './season';

const DATE_FORMAT = 'YYYY-MM-DD';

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
					return season.months
						.map((m) => `[[${m.format('YYYY-MM')}|${m.format('MMM YY')}]]`)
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
