/**
 * The `season` property: which season a note belongs to, and whether its
 * property says so. Pure functions: nothing here touches the vault.
 */
import type { Moment } from 'moment';
import { moment } from './moment';
import { NOTE_KINDS, type DetectedKind, type NoteKind, type NoteLocation } from './periodic';
import { createSeasonParser, getSeasonForDate, type SeasonConfig } from './season';

export const SEASON_PROPERTY = 'season';

export type Frontmatter = Record<string, unknown>;

export type NoteType = NoteKind | 'season';

export interface NoteSeason {
	type: NoteType;
	/** The seasons it touches, in order. A week or month can touch two. */
	names: string[];
}

/**
 * The date of a daily note, or the first day of a longer period's note. Read
 * from the whole path, and null if the path isn't exactly where that note belongs.
 */
export function dateFromPath(
	path: string,
	{ format, folder }: NoteLocation,
	kind: DetectedKind = 'daily',
): Moment | null {
	const prefix = folder ? `${folder}/` : '';
	if (!path.startsWith(prefix) || !path.endsWith('.md')) return null;
	// Without a year, moment would fill in the current one.
	if (!/[YGgLlXx]/.test(format.replace(/\[[^\]]*\]/g, ''))) return null;
	const name = path.slice(prefix.length, -'.md'.length);
	const date = moment(name, format, true);
	// Formatting it again catches paths that disagree, like 2026/11/2026-12-01.
	if (!date.isValid()) return null;
	// A weekly note's folder can depend on the day it was created, in a week that
	// crosses into a new month or year.
	const days = kind === 'weekly' ? 7 : 1;
	for (let day = 0; day < days; day++) {
		if (date.clone().add(day, 'days').format(format) === name) return date;
	}
	return null;
}

/** The last day of the period that starts on this date. */
function lastDay(start: Moment, kind: NoteKind): Moment {
	if (kind === 'monthly') return start.clone().endOf('month');
	return start.clone().add(kind === 'weekly' ? 6 : 0, 'days');
}

export type SeasonFinder = (path: string) => NoteSeason | null;

/**
 * Makes a function that finds the seasons of a note from its path: the title of
 * a season note, or the date of a daily, weekly or monthly note. Never uses
 * today's date.
 */
export function createSeasonFinder(
	config: SeasonConfig,
	locations: Record<NoteKind, NoteLocation>,
): SeasonFinder {
	const parse = createSeasonParser(config);
	return (path) => {
		const title = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
		const own = parse(title);
		if (own) return { type: 'season', names: [own.name] };
		for (const kind of NOTE_KINDS) {
			const start = dateFromPath(path, locations[kind], kind);
			if (!start) continue;
			const names = [start, lastDay(start, kind)]
				.map((date) => getSeasonForDate(date, config)?.name)
				.filter((name) => name !== undefined);
			if (names.length > 0) return { type: kind, names: [...new Set(names)] };
		}
		return null;
	};
}

/** Obsidian ignores case in property names, so `Season` is the same property. */
function findKey(frontmatter: Frontmatter): string | undefined {
	return Object.keys(frontmatter).find((key) => key.toLowerCase() === SEASON_PROPERTY);
}

/** The property's values. Null if it is missing or empty, as in a bare `season:`. */
export function readSeasons(frontmatter: Frontmatter | undefined): string[] | null {
	const key = frontmatter && findKey(frontmatter);
	const value = key === undefined ? undefined : frontmatter?.[key];
	const values = (Array.isArray(value) ? (value as unknown[]) : [value])
		.filter((item) => item !== undefined && item !== null)
		.map((item) => (typeof item === 'string' ? item.trim() : JSON.stringify(item)))
		.filter((text) => text !== '');
	return values.length > 0 ? values : null;
}

/** Whether both hold the same seasons, in any order. */
export function isSameSeasons(a: string[], b: string[]): boolean {
	return a.length === b.length && a.every((name) => b.includes(name));
}

/**
 * Sets the property: text for one season, a list for two. Keeps a different
 * value unless told to replace it.
 */
export function writeSeasons(
	frontmatter: Frontmatter,
	names: string[],
	replace: boolean,
): boolean {
	const current = readSeasons(frontmatter);
	if (current && (!replace || isSameSeasons(current, names))) return false;
	frontmatter[findKey(frontmatter) ?? SEASON_PROPERTY] = names.length === 1 ? names[0] : names;
	return true;
}
