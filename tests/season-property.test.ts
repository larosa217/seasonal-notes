import { describe, expect, it } from 'vitest';
import type { NoteKind, NoteLocation } from '../src/periodic';
import { DEFAULT_SEASON_CONFIG } from '../src/season';
import { createSeasonFinder, dateFromPath, isSameSeasons, readSeasons, writeSeasons } from '../src/season-property';

const nested = { format: 'YYYY/MM/YYYY-MM-DD', folder: 'Journal' };
const locations: Record<NoteKind, NoteLocation> = {
	daily: nested,
	weekly: { format: 'YYYY/[Weekly]/gggg-[W]ww', folder: 'Journal' },
	monthly: { format: '[Monthly]/YYYY-MM', folder: 'Journal' },
};

describe('dateFromPath', () => {
	const read = (path: string, location = nested) =>
		dateFromPath(path, location)?.format('YYYY-MM-DD') ?? null;

	it('reads formats with folders, escaped text and day names', () => {
		expect(read('Journal/2026/12/2026-12-23.md')).toBe('2026-12-23');
		expect(read('2026-12-23.md', { format: 'YYYY-MM-DD', folder: '' })).toBe('2026-12-23');
		expect(read('Daily/2026-12-23 Wednesday.md', { format: '[Daily]/YYYY-MM-DD dddd', folder: '' })).toBe('2026-12-23');
		expect(read('J/December 23rd, 2026.md', { format: 'MMMM Do, YYYY', folder: 'J' })).toBe('2026-12-23');
		expect(read('Journal/2028/02/2028-02-29.md')).toBe('2028-02-29');
	});

	it.each([
		'2026/12/2026-12-23.md',
		'Journal/2026-12-23.md',
		'Journal/2026/11/2026-12-23.md',
		'Journal/2026/12/2026-12-23 1.md',
		'Journal/2026/12/2026-12-32.md',
		'Journal/2027/02/2027-02-29.md',
		'Journal/2022/Weekly/2022-W25.md',
		'Journal/2026/12/2026-12-23.canvas',
		'Other/Journal/2026/12/2026-12-23.md',
	])('rejects %s', (path) => {
		expect(read(path)).toBeNull();
	});

	it('rejects a format without a year, instead of assuming this year', () => {
		expect(read('12-23.md', { format: 'MM-DD', folder: '' })).toBeNull();
		expect(read('Year/12-23.md', { format: '[Year]/MM-DD', folder: '' })).toBeNull();
	});
});

describe('createSeasonFinder', () => {
	const find = createSeasonFinder(DEFAULT_SEASON_CONFIG, locations);

	it('uses the date of a daily note, with the year the season starts in', () => {
		expect(find('Journal/2027/02/2027-02-10.md')).toEqual({ type: 'daily', names: ['2026 Winter'] });
		expect(find('Journal/2027/03/2027-03-01.md')).toEqual({ type: 'daily', names: ['2027 Spring'] });
	});

	it('uses the title of a season note, in its standard spelling', () => {
		expect(find('Anywhere/2026 Winter.md')).toEqual({ type: 'season', names: ['2026 Winter'] });
		expect(find('2026 autumn.md')).toEqual({ type: 'season', names: ['2026 Fall'] });
	});

	const two = ['2026 Fall', '2026 Winter'];

	it('gives a week that touches two seasons both of them', () => {
		// Weeks start on Sunday here: Nov 29 to Dec 5, 2026, then Dec 6 to 12.
		expect(find('Journal/2026/Weekly/2026-W49.md')).toEqual({ type: 'weekly', names: two });
		expect(find('Journal/2026/Weekly/2026-W50.md')).toEqual({ type: 'weekly', names: ['2026 Winter'] });
		// Feb 22 to 28, 2026, ends on the last day of winter. Mar 1 to 7 is all spring.
		expect(find('Journal/2026/Weekly/2026-W09.md')?.names).toEqual(['2025 Winter']);
		expect(find('Journal/2026/Weekly/2026-W10.md')?.names).toEqual(['2026 Spring']);
	});

	it('finds the week that crosses New Year in either year’s folder', () => {
		const winter = { type: 'weekly', names: ['2026 Winter'] };
		expect(find('Journal/2026/Weekly/2027-W01.md')).toEqual(winter);
		expect(find('Journal/2027/Weekly/2027-W01.md')).toEqual(winter);
	});

	it('reads ISO weeks, and weeks named by their first day', () => {
		const weekly = (format: string) =>
			createSeasonFinder(DEFAULT_SEASON_CONFIG, { ...locations, weekly: { format, folder: 'W' } });
		// Monday Nov 30 to Sunday Dec 6, 2026.
		expect(weekly('GGGG-[W]WW')('W/2026-W49.md')?.names).toEqual(two);
		expect(weekly('YYYY-MM-DD')('W/2026-11-30.md')?.names).toEqual(two);
	});

	it('gives a month both seasons only if it touches two', () => {
		expect(find('Journal/Monthly/2026-12.md')).toEqual({ type: 'monthly', names: ['2026 Winter'] });
		expect(find('Journal/Monthly/2027-02.md')?.names).toEqual(['2026 Winter']);
		const astronomical = createSeasonFinder(
			{ ...DEFAULT_SEASON_CONFIG, style: 'astronomical' },
			locations,
		);
		expect(astronomical('Journal/Monthly/2026-12.md')?.names).toEqual(two);
		expect(astronomical('Journal/Monthly/2027-01.md')?.names).toEqual(['2026 Winter']);
	});

	it('ignores other notes', () => {
		expect(find('Elsewhere/Monthly/2026-12.md')).toBeNull();
		expect(find('Journal/Yearly/2026.md')).toBeNull();
		expect(find('Journal/2026/Weekly/2025-W30.md')).toBeNull();
		expect(find('2025 Seasonal Planning - Winter.md')).toBeNull();
	});
});

describe('the season property', () => {
	it.each([undefined, {}, { season: null }, { season: '' }, { season: ' ' }, { season: [] }, { season: [null] }, { tags: 'season' }])(
		'is missing from %j',
		(frontmatter) => {
			expect(readSeasons(frontmatter)).toBeNull();
		},
	);

	it('is read as text, whatever its type or case', () => {
		expect(readSeasons({ season: ' 2026 Winter ' })).toEqual(['2026 Winter']);
		expect(readSeasons({ Season: '2026 Winter' })).toEqual(['2026 Winter']);
		expect(readSeasons({ season: 2026 })).toEqual(['2026']);
		expect(readSeasons({ season: ['2026 Fall', null, ' 2026 Winter '] })).toEqual(['2026 Fall', '2026 Winter']);
	});

	it('is added next to other properties, or fills in an empty one', () => {
		const added = { tags: ['a'] };
		expect(writeSeasons(added, ['2026 Winter'], false)).toBe(true);
		expect(added).toEqual({ tags: ['a'], season: '2026 Winter' });
		const empty = { Season: null };
		expect(writeSeasons(empty, ['2026 Winter'], false)).toBe(true);
		expect(empty).toEqual({ Season: '2026 Winter' });
	});

	it('only replaces a different value when asked', () => {
		const note = { season: 'Winter 2026' };
		expect(writeSeasons(note, ['2026 Winter'], false)).toBe(false);
		expect(note.season).toBe('Winter 2026');
		expect(writeSeasons(note, ['2026 Winter'], true)).toBe(true);
		expect(note.season).toBe('2026 Winter');
		expect(writeSeasons(note, ['2026 Winter'], true)).toBe(false);
	});

	it('holds two seasons as a list, and one as text', () => {
		const both = ['2026 Fall', '2026 Winter'];
		const note = {};
		expect(writeSeasons(note, both, false)).toBe(true);
		expect(note).toEqual({ season: both });
		expect(writeSeasons(note, [...both].reverse(), true)).toBe(false);
		expect(writeSeasons(note, ['2026 Winter'], true)).toBe(true);
		expect(note).toEqual({ season: '2026 Winter' });
	});

	it('leaves a list of one season alone, because it means the same', () => {
		expect(writeSeasons({ season: ['2026 Winter'] }, ['2026 Winter'], true)).toBe(false);
		expect(isSameSeasons(['2026 Winter'], ['2026 Fall', '2026 Winter'])).toBe(false);
	});
});
