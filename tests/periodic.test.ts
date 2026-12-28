import { describe, expect, it } from 'vitest';
import { detectLocation, resolveLocation } from '../src/periodic';

const periodic = {
	daily: { format: 'YYYY/MM/YYYY-MM-DD', folder: 'Journal/', template: 'T/Day', enabled: true },
	monthly: { format: '', folder: '', enabled: true },
};

describe('detectLocation', () => {
	it('reads Periodic Notes, filling in its default format', () => {
		expect(detectLocation('daily', periodic, undefined)).toEqual({
			format: 'YYYY/MM/YYYY-MM-DD',
			folder: 'Journal',
			template: 'T/Day',
			source: 'Periodic Notes',
		});
		expect(detectLocation('monthly', periodic, undefined)).toEqual({
			format: 'YYYY-MM',
			folder: '',
			template: '',
			source: 'Periodic Notes',
		});
	});

	it('reads the calendar sets of the Periodic Notes 1.0 betas', () => {
		const settings = {
			activeCalendarSet: 'b',
			calendarSets: [
				{ id: 'a', month: { enabled: true, format: 'YYYYMM', folder: 'A' } },
				{ id: 'b', month: { enabled: true, format: 'YYYY.MM', folder: 'B', templatePath: 'T/Month' } },
			],
		};
		expect(detectLocation('monthly', settings, undefined)).toMatchObject({
			format: 'YYYY.MM',
			folder: 'B',
			template: 'T/Month',
		});
	});

	it('reads weekly notes from both layouts', () => {
		const weekly = { enabled: true, format: 'GGGG-[W]WW', folder: 'W' };
		const expected = { format: 'GGGG-[W]WW', folder: 'W' };
		expect(detectLocation('weekly', { weekly }, {})).toMatchObject(expected);
		expect(detectLocation('weekly', { calendarSets: [{ week: weekly }] }, {})).toMatchObject(expected);
		expect(detectLocation('weekly', undefined, {})).toMatchObject({ format: 'gggg-[W]ww', source: null });
	});

	it('reads yearly notes from both layouts', () => {
		const yearly = { enabled: true, format: '[Yearly]/YYYY', folder: 'Y', template: 'T/Year' };
		const expected = { format: '[Yearly]/YYYY', folder: 'Y', template: 'T/Year', source: 'Periodic Notes' };
		expect(detectLocation('yearly', { yearly }, {})).toEqual(expected);
		expect(detectLocation('yearly', { calendarSets: [{ year: yearly }] }, {})).toEqual(expected);
		expect(detectLocation('yearly', undefined, {})).toMatchObject({ format: 'YYYY', source: null });
	});

	it('uses core Daily notes for daily notes only', () => {
		const off = { daily: { ...periodic.daily, enabled: false } };
		const core = { folder: 'Days', format: 'DD-MM-YYYY' };
		expect(detectLocation('daily', off, core)).toEqual({ ...core, template: '', source: 'Daily notes' });
		expect(detectLocation('daily', undefined, {})).toMatchObject({ format: 'YYYY-MM-DD', source: 'Daily notes' });
		expect(detectLocation('monthly', off, core)).toEqual({ format: 'YYYY-MM', folder: '', template: '', source: null });
	});

	it.each([undefined, null, 'text', { daily: null }, { daily: { enabled: true, format: 5 } }, { calendarSets: [] }])(
		'survives unexpected settings: %j',
		(settings) => {
			expect(detectLocation('daily', settings, undefined).format).toBe('YYYY-MM-DD');
		},
	);
});

it('overrides the format and folder separately', () => {
	const detected = { format: 'YYYY-MM', folder: 'Journal' };
	expect(resolveLocation(detected, { format: '', folder: '' })).toEqual(detected);
	expect(resolveLocation(detected, { format: 'MM-YYYY', folder: '' })).toEqual({ format: 'MM-YYYY', folder: 'Journal' });
	expect(resolveLocation(detected, { format: '', folder: '/' })).toEqual({ format: 'YYYY-MM', folder: '' });
});
