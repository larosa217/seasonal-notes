import { expect, it } from 'vitest';
import { createApi } from '../src/api';
import { fillPlaceholders } from '../src/placeholders';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/settings';

const api = createApi(() => DEFAULT_SETTINGS);

it('fills placeholders from the season, not from today', () => {
	const season = api.getSeason('2031 Winter');
	if (!season) throw new Error('Not parsed');
	const template =
		'{{title}}|{{season}}|{{year}}|{{previous}}|{{next}}|{{start:MMMM D}}|{{ end }}|{{date}}|{{months}}|{{other}}';
	expect(fillPlaceholders(template, season, { format: '[Monthly]/YYYY-MM', folder: 'Journal' })).toBe(
		'2031 Winter|Winter|2031|2031 Fall|2032 Spring|December 1|2032-02-29|2031-12-01|' +
			'[[2031-12|Dec 31]] - [[2032-01|Jan 32]] - [[2032-02|Feb 32]]|{{other}}',
	);
});

it('links monthly notes by full path when the name has no year', () => {
	const season = api.getSeason('2026 Fall');
	if (!season) throw new Error('Not parsed');
	const links = fillPlaceholders('{{months}}', season, { format: 'YYYY/MM', folder: 'Journal' });
	expect(links).toContain('[[Journal/2026/09|Sep 26]]');
});

it('answers API questions', () => {
	expect(api.getSeasonForDate('2027-02-10')?.name).toBe('2026 Winter');
	expect(api.getSeason('Shopping list')).toBeNull();
});

it('repairs incomplete or broken settings', () => {
	expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
	const settings = mergeSettings({ nameFormat: '{year}', folder: 'Seasons' });
	expect(settings.nameFormat).toBe('{year} {season}');
	expect(settings.folder).toBe('Seasons');
});
