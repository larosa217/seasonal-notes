import moment from 'moment';
import { expect, it } from 'vitest';
import { createApi } from '../src/api';
import { NowSections } from '../src/now-sections';
import { monthlyLink } from '../src/periodic';
import { fillDatePlaceholders, fillPlaceholders } from '../src/placeholders';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/settings';

const api = createApi(() => DEFAULT_SETTINGS, new NowSections(() => {}));

it('fills placeholders from the season, not from today', () => {
	const season = api.getSeason('2031 Winter');
	if (!season) throw new Error('Not parsed');
	const template =
		'{{title}}|{{season}}|{{year}}|{{previous}}|{{next}}|{{start:MMMM D}}|{{ end }}|{{date}}|{{months}}|{{other}}';
	expect(fillPlaceholders(template, season)).toBe(
		'2031 Winter|Winter|2031|2031 Fall|2032 Spring|December 1|2032-02-29|2031-12-01|' +
			'[[2031-12|Dec 31]] - [[2032-01|Jan 32]] - [[2032-02|Feb 32]]|{{other}}',
	);
});

it('links monthly notes where they are', () => {
	const linkTo = (format: string) =>
		createApi(
			() => ({
				...DEFAULT_SETTINGS,
				monthLink: (month) => monthlyLink(month, { format, folder: 'Journal' }),
			}),
			new NowSections(() => {}),
		).getSeason('2026 Fall')?.next.previous.monthLinks[0];
	expect(linkTo('[Monthly]/YYYY-MM')).toBe('[[2026-09|Sep 26]]');
	// The name alone would be "09", which is ambiguous.
	expect(linkTo('YYYY/MM')).toBe('[[Journal/2026/09|Sep 26]]');
});

it('fills the placeholders Periodic Notes uses, from the month', () => {
	const fill = (template: string) => fillDatePlaceholders(template, '2027-01', moment([2027, 0, 1]));
	expect(fill('{{title}} {{date}} {{date:MMMM YYYY}} {{ date-1M : YYYY-MM }} {{date+1d:D}}')).toBe(
		'2027-01 2027-01 January 2027 2026-12 2',
	);
	expect(fill('{{other}} <% tp %>')).toBe('{{other}} <% tp %>');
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
	expect(mergeSettings({ panelStyle: 'calm' }).panelStyle).toBe('calm');
	expect(mergeSettings({ panelStyle: 'theme-card' }).panelStyle).toBe('theme-card');
	expect(mergeSettings({ panelStyle: 'neon' as 'calm' }).panelStyle).toBe('colorful');
});
