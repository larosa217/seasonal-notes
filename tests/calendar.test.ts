import moment from 'moment';
import { afterEach, describe, expect, it } from 'vitest';
import { countWords, getCalendarWeeks, getNoteStats, getWordDots } from '../src/calendar';
import { DEFAULT_CALENDAR_OPTIONS, mergeCalendarOptions } from '../src/calendar-options';
import { periodPaths } from '../src/periods';
import { fillDatePlaceholders, fillNeighborPlaceholders } from '../src/placeholders';

const WEEKLY = 'YYYY/[Weekly]/gggg-[W]ww';

/** Each row as "number: first day – last day". */
function rows(month: string, format = WEEKLY, weekStart = 0) {
	return getCalendarWeeks(moment(month), format, weekStart).map(
		({ number, days }) => `${number}: ${days[0]?.format('MMM D')} – ${days[6]?.format('MMM D')}`,
	);
}

describe('the calendar’s weeks', () => {
	afterEach(() => {
		moment.updateLocale('en', { week: { dow: 0, doy: 6 } });
	});

	it('shows six weeks, across New Year', () => {
		expect(rows('2026-12-28')).toEqual([
			'49: Nov 29 – Dec 5',
			'50: Dec 6 – Dec 12',
			'51: Dec 13 – Dec 19',
			'52: Dec 20 – Dec 26',
			'1: Dec 27 – Jan 2',
			'2: Jan 3 – Jan 9',
		]);
		expect(rows('2027-01-31')[0]).toBe('1: Dec 27 – Jan 2');
	});

	it('opens the note of the week it shows', () => {
		const names = getCalendarWeeks(moment('2026-12-01'), WEEKLY, 0).map(({ start }) =>
			start.format('gggg-[W]ww'),
		);
		expect(names.slice(3)).toEqual(['2026-W52', '2027-W01', '2027-W02']);
	});

	it('handles months that fill four weeks exactly, and leap days', () => {
		expect(rows('2026-02-01')[0]).toBe('6: Feb 1 – Feb 7');
		expect(rows('2026-02-01')).toHaveLength(6);
		const days = getCalendarWeeks(moment('2028-02-10'), WEEKLY, 0).flatMap((week) => week.days);
		expect(days.map((day) => day.format('MM-DD'))).toContain('02-29');
		expect(new Set(days.map((day) => day.format('YYYY-MM-DD'))).size).toBe(42);
	});

	it('uses the locale’s week numbers', () => {
		moment.updateLocale('en', { week: { dow: 1, doy: 4 } });
		expect(rows('2026-12-01', WEEKLY, 1)[0]).toBe('49: Nov 30 – Dec 6');
		expect(rows('2026-12-01', WEEKLY, 1)[4]).toBe('53: Dec 28 – Jan 3');
	});

	it('can start rows on any day, without changing the weekly notes', () => {
		for (let weekStart = 0; weekStart < 7; weekStart++) {
			for (const month of ['2026-02-01', '2026-12-01', '2027-01-01']) {
				const weeks = getCalendarWeeks(moment(month), WEEKLY, weekStart);
				const days = weeks.flatMap((week) => week.days);
				expect(days[0]?.day()).toBe(weekStart);
				expect(days.slice(0, 7).some((day) => day.format('YYYY-MM-DD') === month)).toBe(true);
				for (const { start, days: row } of weeks) {
					expect(start.day()).toBe(0);
					const shared = row.filter((day) => day.isSame(start, 'week')).length;
					expect(shared).toBeGreaterThanOrEqual(4);
				}
			}
		}
		expect(rows('2026-12-01', WEEKLY, 1)[4]).toBe('1: Dec 28 – Jan 3');
	});

	it('matches ISO weeks to the rows that hold most of their days', () => {
		const iso = 'GGGG-[W]WW';
		const week = getCalendarWeeks(moment('2026-12-01'), iso, 0)[4];
		expect(week?.days[0]?.format('YYYY-MM-DD')).toBe('2026-12-27');
		expect(week?.number).toBe(53);
		expect(week?.start.format(iso)).toBe('2026-W53');
	});

	it('doesn’t change the month it is given', () => {
		const month = moment('2026-12-28');
		getCalendarWeeks(month, WEEKLY, 0);
		expect(month.format('YYYY-MM-DD')).toBe('2026-12-28');
	});
});

describe('dots', () => {
	it('counts words', () => {
		expect(countWords('')).toBe(0);
		expect(countWords('Today’s well-known café had 1,234.5 visitors.')).toBe(7);
		expect(countWords('春が来た now')).toBe(5);
	});

	it('shows one dot per 250 words, from one to five', () => {
		const dots = [0, 1, 250, 499, 500, 1250, 5000].map((words) => getWordDots(words, 250));
		expect(dots).toEqual([1, 1, 1, 1, 2, 5, 5]);
	});

	it('uses the chosen number of words, and none for zero', () => {
		expect(getWordDots(300, 100)).toBe(3);
		expect(getWordDots(300, 0)).toBe(0);
	});

	it('finds open tasks, also in callouts', () => {
		expect(getNoteStats('- [ ] Read').hasOpenTasks).toBe(true);
		expect(getNoteStats('> * [ ] Read').hasOpenTasks).toBe(true);
		expect(getNoteStats('- [x] Read\n- [-] Write').hasOpenTasks).toBe(false);
	});
});

it('repairs incomplete or broken calendar settings', () => {
	expect(mergeCalendarOptions()).toEqual(DEFAULT_CALENDAR_OPTIONS);
	const saved = { colors: 'season', wordsPerDot: 0, weekStart: 'monday' } as const;
	expect(mergeCalendarOptions(saved)).toEqual({ ...DEFAULT_CALENDAR_OPTIONS, ...saved });
	const broken = { colors: 'neon' as 'season', wordsPerDot: -5, weekStart: 'someday' as 'monday' };
	expect(mergeCalendarOptions(broken)).toEqual(DEFAULT_CALENDAR_OPTIONS);
});

describe('daily notes on any date', () => {
	const daily = { format: 'YYYY/MM/YYYY-MM-DD', folder: 'Journal' };

	it('belong in the folder of their own date', () => {
		expect(periodPaths(moment('2025-02-03'), 'daily', daily)).toEqual(['Journal/2025/02/2025-02-03.md']);
		expect(periodPaths(moment('2027-01-01'), 'daily', daily)).toEqual(['Journal/2027/01/2027-01-01.md']);
	});

	it('fill placeholders from their own date', () => {
		const date = moment('2027-01-01');
		expect(fillNeighborPlaceholders('{{yesterday}} {{ Tomorrow }} {{other}}', date, 'YYYY-MM-DD')).toBe(
			'2026-12-31 2027-01-02 {{other}}',
		);
		const [day, time] = fillDatePlaceholders('{{date:YYYY-MM-DD}}|{{time:H}}', '2027-01-01', date).split('|');
		expect(day).toBe('2027-01-01');
		expect([moment().format('H'), moment().subtract(1, 'minute').format('H')]).toContain(time);
	});
});
