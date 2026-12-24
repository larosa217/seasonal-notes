/**
 * Season dates, naming and title parsing. Pure functions: nothing here touches
 * the vault, the UI or today's date.
 */
import type { Moment, MomentInput } from 'moment';
import { equinoxOrSolstice, type SeasonIndex } from './astronomy';
import { moment } from './moment';

export type SeasonStyle = 'meteorological' | 'astronomical';
export type Hemisphere = 'northern' | 'southern';
export type SeasonKey = 'spring' | 'summer' | 'fall' | 'winter';

/** A move to the other hemisphere, for seasons starting in `fromYear` or later. */
export interface HemisphereChange {
	fromYear: number;
	hemisphere: Hemisphere;
}

export interface SeasonConfig {
	style: SeasonStyle;
	/** The hemisphere used for all years before the first change. */
	hemisphere: Hemisphere;
	/**
	 * Applying a move to whole years keeps older titles pointing at the same
	 * dates, and gives every year four different season names.
	 */
	hemisphereChanges: HemisphereChange[];
	/**
	 * Tokens: `{season}` (label), `{year}` (the year the season starts in) and
	 * `{years}` (`2026-27` if the season crosses into a new year, else `2026`).
	 */
	nameFormat: string;
	labels: Record<SeasonKey, string>;
	/** The link target for a month's note. Defaults to `YYYY-MM`. */
	monthLink?: (month: Moment) => string;
}

export const DEFAULT_SEASON_CONFIG: SeasonConfig = {
	style: 'meteorological',
	hemisphere: 'northern',
	hemisphereChanges: [],
	nameFormat: '{year} {season}',
	labels: { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' },
};

export interface Season {
	/** The note title, e.g. `2026 Winter`. */
	readonly name: string;
	/** The season's display name, e.g. `Winter`. */
	readonly label: string;
	readonly key: SeasonKey;
	/** The year the season starts in. */
	readonly year: number;
	/** Start of the first day. */
	readonly start: Moment;
	/** End of the last day. */
	readonly end: Moment;
	readonly previous: Season;
	readonly next: Season;
	/** The first day of each month the season covers. */
	readonly months: Moment[];
	/** A link to each month's note, e.g. `[[2026-12|Dec 26]]`. */
	readonly monthLinks: string[];
}

/** Season names in calendar order: those starting around Mar, Jun, Sep, Dec. */
const KEYS: Record<Hemisphere, readonly [SeasonKey, SeasonKey, SeasonKey, SeasonKey]> = {
	northern: ['spring', 'summer', 'fall', 'winter'],
	southern: ['fall', 'winter', 'spring', 'summer'],
};

export const SEASON_KEYS = KEYS.northern;

const INDEXES: readonly SeasonIndex[] = [0, 1, 2, 3];

/** English names that are always understood, whatever the labels are set to. */
const ALIASES: Record<string, SeasonKey> = {
	spring: 'spring',
	summer: 'summer',
	fall: 'fall',
	autumn: 'fall',
	winter: 'winter',
};

export function hemisphereIn(year: number, config: SeasonConfig): Hemisphere {
	let latest: HemisphereChange | undefined;
	for (const change of config.hemisphereChanges) {
		if (change.fromYear <= year && (!latest || change.fromYear >= latest.fromYear)) {
			latest = change;
		}
	}
	return latest?.hemisphere ?? config.hemisphere;
}

/**
 * Changes the hemisphere for seasons starting in `fromYear` or later, or for all
 * years if it is null. Later changes are replaced.
 */
export function changeHemisphere(
	config: SeasonConfig,
	hemisphere: Hemisphere,
	fromYear: number | null,
): Pick<SeasonConfig, 'hemisphere' | 'hemisphereChanges'> {
	if (fromYear === null) return { hemisphere, hemisphereChanges: [] };
	const earlier = config.hemisphereChanges
		.filter((change) => change.fromYear < fromYear)
		.sort((a, b) => a.fromYear - b.fromYear);
	const isChange = hemisphereIn(fromYear - 1, config) !== hemisphere;
	return {
		hemisphere: config.hemisphere,
		hemisphereChanges: isChange ? [...earlier, { fromYear, hemisphere }] : earlier,
	};
}

/** For example "Northern", or "Northern, then Southern from 2028". */
export function describeHemispheres(config: SeasonConfig): string {
	const names = { northern: 'Northern', southern: 'Southern' };
	const changes = [...config.hemisphereChanges].sort((a, b) => a.fromYear - b.fromYear);
	return [
		names[config.hemisphere],
		...changes.map((change) => `then ${names[change.hemisphere]} from ${change.fromYear}`),
	].join(', ');
}

function seasonStart(year: number, index: SeasonIndex, style: SeasonStyle): Moment {
	if (style === 'meteorological') {
		return moment({ year, month: 2 + index * 3, date: 1 });
	}
	// The local day of the equinox or solstice belongs to the new season.
	return moment(equinoxOrSolstice(year, index)).startOf('day');
}

/** `2026-27` for a season that crosses into a new year, otherwise `2026`. */
function formatYears(season: Season): string {
	const endYear = season.end.year();
	if (endYear === season.year) return String(season.year);
	return `${season.year}-${String(endYear % 100).padStart(2, '0')}`;
}

/** Getters return fresh moments, because moments are mutable. */
class CalendarSeason implements Season {
	constructor(
		readonly year: number,
		private readonly index: SeasonIndex,
		private readonly config: SeasonConfig,
	) {}

	get key(): SeasonKey {
		return KEYS[hemisphereIn(this.year, this.config)][this.index];
	}

	get label(): string {
		return this.config.labels[this.key];
	}

	get name(): string {
		return this.config.nameFormat.replace(
			/\{(year|years|season)\}/g,
			(_match, token: string) => {
				if (token === 'season') return this.label;
				return token === 'years' ? formatYears(this) : String(this.year);
			},
		);
	}

	get start(): Moment {
		return seasonStart(this.year, this.index, this.config.style);
	}

	get end(): Moment {
		return this.next.start.subtract(1, 'day').endOf('day');
	}

	get previous(): Season {
		return this.index === 0
			? new CalendarSeason(this.year - 1, 3, this.config)
			: new CalendarSeason(this.year, (this.index - 1) as SeasonIndex, this.config);
	}

	get next(): Season {
		return this.index === 3
			? new CalendarSeason(this.year + 1, 0, this.config)
			: new CalendarSeason(this.year, (this.index + 1) as SeasonIndex, this.config);
	}

	// An astronomical season includes every month it touches, so winter is Dec,
	// Jan, Feb and Mar, and March is also in spring. This overlap is intended.
	// Meteorological seasons always have exactly three months.
	get months(): Moment[] {
		const months: Moment[] = [];
		const last = this.end;
		for (
			let month = this.start.startOf('month');
			month.isSameOrBefore(last);
			month = month.clone().add(1, 'month')
		) {
			months.push(month);
		}
		return months;
	}

	get monthLinks(): string[] {
		const target = this.config.monthLink ?? ((month: Moment) => month.format('YYYY-MM'));
		return this.months.map((month) => `[[${target(month)}|${month.format('MMM YY')}]]`);
	}
}

/** The season a date falls in, or null if the date is invalid. */
export function getSeasonForDate(date: MomentInput, config: SeasonConfig): Season | null {
	const parsed = moment(date);
	if (!parsed.isValid()) return null;
	// Keep the calendar day as written, even for a moment in another time zone.
	const day = moment({
		year: parsed.year(),
		month: parsed.month(),
		date: parsed.date(),
	});
	const year = day.year();
	for (const index of [3, 2, 1, 0] as const) {
		if (day.isSameOrAfter(seasonStart(year, index, config.style))) {
			return new CalendarSeason(year, index, config);
		}
	}
	return new CalendarSeason(year - 1, 3, config);
}

export interface SeasonProgress {
	/** 1 on the season's first day. */
	day: number;
	totalDays: number;
	/** The season's part of each month, and how many of those days have come. */
	months: { month: Moment; days: number; elapsed: number }[];
}

/** How far a season has come on a date. Today counts as elapsed. */
export function getSeasonProgress(season: Season, date: Moment): SeasonProgress {
	const { start, end } = season;
	const countDays = (from: Moment, to: Moment) =>
		Math.max(0, to.clone().startOf('day').diff(from.clone().startOf('day'), 'days') + 1);
	return {
		day: countDays(start, date),
		totalDays: countDays(start, end),
		months: season.months.map((month) => {
			const first = moment.max(month, start);
			const last = moment.min(month.clone().endOf('month'), end);
			return {
				month,
				days: countDays(first, last),
				elapsed: countDays(first, moment.min(date, last)),
			};
		}),
	};
}

function normalize(text: string): string {
	return text.normalize('NFC').trim().toLowerCase();
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Every spelling that can stand for a season. Configured labels win over aliases. */
function seasonSpellings(labels: SeasonConfig['labels']): Map<string, SeasonKey> {
	const spellings = new Map(Object.entries(ALIASES));
	for (const key of KEYS.northern) spellings.set(normalize(labels[key]), key);
	return spellings;
}

export type SeasonParser = (title: string) => Season | null;

/**
 * Makes a function that reads a note title back into its season, using the
 * configured name format. It ignores case, accepts both "Fall" and "Autumn",
 * and returns null for titles that are not season names.
 */
export function createSeasonParser(config: SeasonConfig): SeasonParser {
	if (getNameFormatError(config.nameFormat) || getLabelsError(config.labels)) {
		return () => null;
	}
	const spellings = seasonSpellings(config.labels);
	const labelPattern = [...spellings.keys()]
		.sort((a, b) => b.length - a.length)
		.map(escapeRegExp)
		.join('|');

	const tokens: string[] = [];
	const source = normalize(config.nameFormat)
		.split(/(\{(?:year|years|season)\})/)
		.map((part) => {
			if (part === '{season}') {
				tokens.push('season');
				return `(${labelPattern})`;
			}
			if (part === '{year}' || part === '{years}') {
				tokens.push(part.slice(1, -1));
				return part === '{year}' ? '(\\d{4})' : '(\\d{4}(?:-\\d{2})?)';
			}
			return escapeRegExp(part);
		})
		.join('');
	const pattern = new RegExp(`^${source}$`, 'u');

	return (title) => {
		const match = pattern.exec(normalize(title));
		if (!match) return null;
		const valueOf = (token: string) => match[tokens.indexOf(token) + 1] ?? '';

		const key = spellings.get(valueOf('season'));
		const yearText = tokens.includes('year') ? valueOf('year') : valueOf('years');
		const year = Number(yearText.slice(0, 4));
		const names = KEYS[hemisphereIn(year, config)];
		const index = INDEXES.find((i) => names[i] === key);
		if (index === undefined) return null;
		const season = new CalendarSeason(year, index, config);

		// A two-year title has to match the season exactly: not "Winter 2026-29".
		if (tokens.includes('years') && valueOf('years') !== formatYears(season)) {
			return null;
		}
		return season;
	};
}

/** Reads one title. To read many, make a parser once with {@link createSeasonParser}. */
export function parseSeason(title: string, config: SeasonConfig): Season | null {
	return createSeasonParser(config)(title);
}

/**
 * Reads what someone types in the picker: the configured format, or a year and
 * season in either order.
 */
export function parseTypedSeason(text: string, config: SeasonConfig): Season | null {
	const exact = parseSeason(text, config);
	if (exact) return exact;
	const squeezed = text.trim().replace(/\s+/g, ' ');
	for (const nameFormat of ['{year} {season}', '{season} {year}', '{season} {years}']) {
		const typed = parseSeason(squeezed, { ...config, nameFormat });
		if (typed) return getSeasonForDate(typed.start, config);
	}
	return null;
}

/** Why a name format can't be used, or null if it is fine. */
export function getNameFormatError(format: string): string | null {
	const tokens: string[] = format.match(/\{[^{}]*\}/g) ?? [];
	const unknown = tokens.find((t) => !['{year}', '{years}', '{season}'].includes(t));
	if (unknown) return `Unknown token: ${unknown}`;
	if (new Set(tokens).size !== tokens.length) return 'Use each token only once.';
	if (!tokens.includes('{season}')) return 'The name format needs {season}.';
	if (!tokens.includes('{year}') && !tokens.includes('{years}')) {
		return 'The name format needs {year} or {years}.';
	}
	return getFileNameError(format);
}

/** Why a set of season labels can't be used, or null if it is fine. */
export function getLabelsError(labels: SeasonConfig['labels']): string | null {
	const values = KEYS.northern.map((key) => normalize(labels[key]));
	if (values.includes('')) return 'Season labels can’t be empty.';
	if (new Set(values).size !== values.length) return 'Season labels must be different.';
	return getFileNameError(values.join(''));
}

/** Rejects characters that break file names or links on any platform. */
function getFileNameError(text: string): string | null {
	const bad = /[\\/:*?"<>|#^[\]]/.exec(text);
	return bad ? `Note titles can’t contain ${bad[0]}` : null;
}
