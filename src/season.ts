/**
 * Season dates, naming and title parsing. Pure functions: nothing here touches
 * the vault, the UI or today's date.
 */
import { moment } from 'obsidian';
import type { Moment, MomentInput } from 'moment';
import { equinoxOrSolstice, type SeasonIndex } from './astronomy';

export type SeasonStyle = 'meteorological' | 'astronomical';
export type Hemisphere = 'northern' | 'southern';
export type SeasonKey = 'spring' | 'summer' | 'fall' | 'winter';

export interface SeasonConfig {
	style: SeasonStyle;
	hemisphere: Hemisphere;
	/**
	 * Tokens: `{season}` (label), `{year}` (the year the season starts in) and
	 * `{years}` (`2026-27` if the season crosses into a new year, else `2026`).
	 */
	nameFormat: string;
	labels: Record<SeasonKey, string>;
}

export const DEFAULT_SEASON_CONFIG: SeasonConfig = {
	style: 'meteorological',
	hemisphere: 'northern',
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
}

/** Season names in calendar order: those starting around Mar, Jun, Sep, Dec. */
const KEYS: Record<Hemisphere, readonly [SeasonKey, SeasonKey, SeasonKey, SeasonKey]> = {
	northern: ['spring', 'summer', 'fall', 'winter'],
	southern: ['fall', 'winter', 'spring', 'summer'],
};

const INDEXES: readonly SeasonIndex[] = [0, 1, 2, 3];

/** English names that are always understood, whatever the labels are set to. */
const ALIASES: Record<string, SeasonKey> = {
	spring: 'spring',
	summer: 'summer',
	fall: 'fall',
	autumn: 'fall',
	winter: 'winter',
};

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
		return KEYS[this.config.hemisphere][this.index];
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

	// DECISION PENDING: an astronomical season includes every month it touches,
	// so winter is Dec, Jan, Feb and Mar, and March is also in spring.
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

/**
 * Reads a note title back into its season, using the configured name format.
 * Ignores case and accepts both "Fall" and "Autumn". Returns null if the title
 * is not a season name.
 */
export function parseSeason(title: string, config: SeasonConfig): Season | null {
	if (getNameFormatError(config.nameFormat) || getLabelsError(config.labels)) {
		return null;
	}
	const spellings = seasonSpellings(config.labels);
	const labelPattern = [...spellings.keys()]
		.sort((a, b) => b.length - a.length)
		.map(escapeRegExp)
		.join('|');

	const tokens: string[] = [];
	const pattern = normalize(config.nameFormat)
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

	const match = new RegExp(`^${pattern}$`, 'u').exec(normalize(title));
	if (!match) return null;
	const valueOf = (token: string) => match[tokens.indexOf(token) + 1] ?? '';

	const key = spellings.get(valueOf('season'));
	const yearText = tokens.includes('year') ? valueOf('year') : valueOf('years');
	const index = INDEXES.find((i) => KEYS[config.hemisphere][i] === key);
	if (index === undefined) return null;
	const season = new CalendarSeason(Number(yearText.slice(0, 4)), index, config);

	// A two-year title has to match the season exactly: not "Winter 2026-29".
	if (tokens.includes('years')) {
		if (valueOf('years') !== formatYears(season)) return null;
	}
	return season;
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
