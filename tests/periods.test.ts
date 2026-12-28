import moment from 'moment';
import { describe, expect, it } from 'vitest';
import type { PeriodKind } from '../src/periodic';
import { periodPaths, startOfPeriod, stepPeriod } from '../src/periods';
import { fillWeekdayPlaceholders } from '../src/placeholders';
import { dateFromPath } from '../src/season-property';

const weekly = { format: 'YYYY/[Weekly]/gggg-[W]ww', folder: 'Journal' };
const monthly = { format: '[Monthly]/YYYY-MM', folder: 'Journal' };
const yearly = { format: '[Yearly]/YYYY', folder: 'Journal' };

/** The path of the note next to the one a date is in. */
function fromDate(date: string, kind: PeriodKind, step: -1 | 1, location = weekly) {
	const start = startOfPeriod(moment(date), kind, location.format);
	return periodPaths(stepPeriod(start, kind, step), kind, location)[0];
}

/** Follows a command from an open note, several times in a row. */
function follow(path: string, kind: PeriodKind, step: -1 | 1, times: number, location = weekly) {
	const visited: string[] = [];
	for (let i = 0; i < times; i++) {
		const start = dateFromPath(path, location, kind);
		if (!start) throw new Error(`Not recognized: ${path}`);
		path = periodPaths(stepPeriod(start, kind, step), kind, location)[0] ?? '';
		visited.push(path.slice(path.lastIndexOf('/') + 1, -'.md'.length));
	}
	return visited;
}

describe('previous and next notes', () => {
	it('steps from a date', () => {
		expect(fromDate('2026-12-28', 'weekly', -1)).toBe('Journal/2026/Weekly/2026-W52.md');
		expect(fromDate('2026-12-28', 'weekly', 1)).toBe('Journal/2027/Weekly/2027-W02.md');
		expect(fromDate('2026-12-31', 'monthly', 1, monthly)).toBe('Journal/Monthly/2027-01.md');
		expect(fromDate('2027-03-31', 'monthly', -1, monthly)).toBe('Journal/Monthly/2027-02.md');
		expect(fromDate('2026-12-28', 'yearly', 1, yearly)).toBe('Journal/Yearly/2027.md');
		expect(fromDate('2028-02-29', 'yearly', -1, yearly)).toBe('Journal/Yearly/2027.md');
	});

	it('steps from the open note, across New Year', () => {
		expect(follow('Journal/2026/Weekly/2026-W51.md', 'weekly', 1, 4)).toEqual(['2026-W52', '2027-W01', '2027-W02', '2027-W03']);
		expect(follow('Journal/2027/Weekly/2027-W02.md', 'weekly', -1, 3)).toEqual(['2027-W01', '2026-W52', '2026-W51']);
		expect(follow('Journal/2027/Weekly/2027-W01.md', 'weekly', 1, 1)).toEqual(['2027-W02']);
		expect(follow('Journal/Monthly/2026-11.md', 'monthly', 1, 3, monthly)).toEqual(['2026-12', '2027-01', '2027-02']);
		expect(follow('Journal/Yearly/2026.md', 'yearly', -1, 2, yearly)).toEqual(['2025', '2024']);
	});

	it('never skips or repeats an ISO week', () => {
		const iso = { format: 'GGGG-[W]WW', folder: '' };
		// 2026 has 53 ISO weeks. Sunday Jan 3, 2027 is still in the last one.
		expect(fromDate('2027-01-03', 'weekly', 1, iso)).toBe('2027-W01.md');
		expect(fromDate('2027-01-03', 'weekly', -1, iso)).toBe('2026-W52.md');
		expect(follow('2026-W52.md', 'weekly', 1, 3, iso)).toEqual(['2026-W53', '2027-W01', '2027-W02']);
	});

	it('looks for a week that crosses New Year in both folders', () => {
		expect(periodPaths(moment('2026-12-27'), 'weekly', weekly)).toEqual([
			'Journal/2026/Weekly/2027-W01.md',
			'Journal/2027/Weekly/2027-W01.md',
		]);
		expect(periodPaths(moment('2026-12-20'), 'weekly', weekly)).toHaveLength(1);
	});
});

it('fills the weekday placeholders of weekly notes', () => {
	const template = '{{sunday:MMM D}} {{ Monday : MMM D }} {{saturday:MMM D}} {{title}}';
	expect(fillWeekdayPlaceholders(template, moment('2026-12-27'))).toBe('Dec 27 Dec 28 Jan 2 {{title}}');
	expect(fillWeekdayPlaceholders('{{sunday:MMM D}}', moment('2026-12-28'))).toBe('Jan 3');
});
