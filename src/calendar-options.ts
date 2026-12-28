/*
 * The calendar's settings. Most are adapted from Liam Cain's Calendar, whose
 * copyright and license are in calendar.ts.
 */

/** The days a week can start on, in the order moment numbers them. */
export const WEEK_DAYS = [
	'sunday',
	'monday',
	'tuesday',
	'wednesday',
	'thursday',
	'friday',
	'saturday',
] as const;

export type WeekDay = (typeof WEEK_DAYS)[number];

/** Where the calendar's highlight color comes from, with the names in the settings. */
export const CALENDAR_COLORS = {
	theme: 'Theme',
	season: 'Season',
} as const;

export type CalendarColors = keyof typeof CALENDAR_COLORS;

export interface CalendarOptions {
	colors: CalendarColors;
	/** Zero hides the dots for words. */
	wordsPerDot: number;
	weekStart: WeekDay | 'locale';
	confirmCreate: boolean;
	showWeekNumbers: boolean;
	/** A moment locale for the calendar's text. Empty means Obsidian's own. */
	locale: string;
}

export const DEFAULT_CALENDAR_OPTIONS: CalendarOptions = {
	colors: 'theme',
	wordsPerDot: 250,
	weekStart: 'locale',
	confirmCreate: true,
	showWeekNumbers: true,
	locale: '',
};

/** Reads a number of words from a text field. Returns the default if it isn't one. */
export function parseWordsPerDot(value: string): number {
	const words = Number(value);
	return value.trim() !== '' && Number.isFinite(words) && words >= 0
		? words
		: DEFAULT_CALENDAR_OPTIONS.wordsPerDot;
}

/** Fills in missing values, and replaces those that can't work. */
export function mergeCalendarOptions(saved?: Partial<CalendarOptions>): CalendarOptions {
	const options = { ...DEFAULT_CALENDAR_OPTIONS, ...saved };
	if (!Object.keys(CALENDAR_COLORS).includes(options.colors)) {
		options.colors = DEFAULT_CALENDAR_OPTIONS.colors;
	}
	if (options.weekStart !== 'locale' && !WEEK_DAYS.includes(options.weekStart)) {
		options.weekStart = DEFAULT_CALENDAR_OPTIONS.weekStart;
	}
	options.wordsPerDot = parseWordsPerDot(String(options.wordsPerDot));
	return options;
}
