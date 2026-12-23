import moment from 'moment';
import { afterEach, describe, expect, it } from 'vitest';
import {
	changeHemisphere,
	DEFAULT_SEASON_CONFIG,
	describeHemispheres,
	getLabelsError,
	getNameFormatError,
	getSeasonForDate,
	getSeasonProgress,
	parseSeason,
	parseTypedSeason,
	type Season,
	type SeasonConfig,
} from '../src/season';

const north = DEFAULT_SEASON_CONFIG;
const south: SeasonConfig = { ...north, hemisphere: 'southern' };
const astro: SeasonConfig = { ...north, style: 'astronomical' };
const astroSouth: SeasonConfig = { ...astro, hemisphere: 'southern' };
const withFormat = (nameFormat: string): SeasonConfig => ({ ...north, nameFormat });

const nameOn = (date: string, config: SeasonConfig) => getSeasonForDate(date, config)?.name;
const day = (date: moment.Moment) => date.format('YYYY-MM-DD');
const months = (season: Season) => season.months.map((m) => m.format('YYYY-MM'));

function parse(title: string, config: SeasonConfig = north): Season {
	const season = parseSeason(title, config);
	if (!season) throw new Error(`Not parsed: ${title}`);
	return season;
}

const originalZone = process.env.TZ;
afterEach(() => {
	if (originalZone === undefined) delete process.env.TZ;
	else process.env.TZ = originalZone;
});

describe('meteorological seasons', () => {
	it.each([
		['2026-02-28', '2025 Winter'],
		['2026-03-01', '2026 Spring'],
		['2026-05-31', '2026 Spring'],
		['2026-06-01', '2026 Summer'],
		['2026-08-31', '2026 Summer'],
		['2026-09-01', '2026 Fall'],
		['2026-11-30', '2026 Fall'],
		['2026-12-01', '2026 Winter'],
		['2026-12-31', '2026 Winter'],
		['2027-01-01', '2026 Winter'],
		['2027-02-10', '2026 Winter'],
	])('%s is in %s', (date, name) => {
		expect(nameOn(date, north)).toBe(name);
	});

	it.each([
		['2026-03-01', '2026 Fall'],
		['2026-06-01', '2026 Winter'],
		['2026-09-01', '2026 Spring'],
		['2026-12-01', '2026 Summer'],
		['2027-02-10', '2026 Summer'],
	])('south: %s is in %s', (date, name) => {
		expect(nameOn(date, south)).toBe(name);
	});

	it('describes 2026 Winter fully', () => {
		const winter = parse('2026 Winter');
		expect(winter).toMatchObject({ name: '2026 Winter', label: 'Winter', key: 'winter', year: 2026 });
		expect(day(winter.start)).toBe('2026-12-01');
		expect(day(winter.end)).toBe('2027-02-28');
		expect(months(winter)).toEqual(['2026-12', '2027-01', '2027-02']);
		expect(winter.previous.name).toBe('2026 Fall');
		expect(winter.next.name).toBe('2027 Spring');
	});

	it('supports the monthly links in the spec', () => {
		const links = parse('2026 Winter').months.map(
			(m) => `[[${m.format('YYYY-MM')}|${m.format('MMM YY')}]]`,
		);
		expect(links.join(' - ')).toBe('[[2026-12|Dec 26]] - [[2027-01|Jan 27]] - [[2027-02|Feb 27]]');
	});

	it('handles Feb 29', () => {
		expect(nameOn('2028-02-29', north)).toBe('2027 Winter');
		expect(day(parse('2027 Winter').end)).toBe('2028-02-29');
		expect(day(parse('2099 Winter').end)).toBe('2100-02-28');
	});
});

describe('astronomical seasons', () => {
	it('uses the local date of the event', () => {
		// The solstice is 2026-12-21 20:50 UTC.
		process.env.TZ = 'America/New_York';
		expect(day(parse('2026 Winter', astro).start)).toBe('2026-12-21');
		process.env.TZ = 'Asia/Tokyo';
		expect(day(parse('2026 Winter', astro).start)).toBe('2026-12-22');
	});

	it('assigns boundary days and keeps the year rule', () => {
		process.env.TZ = 'America/New_York';
		expect(nameOn('2026-12-20', astro)).toBe('2026 Fall');
		expect(nameOn('2026-12-21', astro)).toBe('2026 Winter');
		expect(nameOn('2027-03-19', astro)).toBe('2026 Winter');
		expect(nameOn('2027-03-20', astro)).toBe('2027 Spring');
	});

	it('flips names in the south', () => {
		process.env.TZ = 'Australia/Sydney';
		expect(nameOn('2026-12-25', astroSouth)).toBe('2026 Summer');
		expect(nameOn('2026-07-01', astroSouth)).toBe('2026 Winter');
	});

	it('includes every month it touches', () => {
		process.env.TZ = 'America/New_York';
		expect(months(parse('2026 Winter', astro))).toEqual(['2026-12', '2027-01', '2027-02', '2027-03']);
	});
});

describe.each([
	['meteorological north', north],
	['meteorological south', south],
	['astronomical north', astro],
	['astronomical south', astroSouth],
])('every day, %s', (_name, config) => {
	it.each(['UTC', 'America/New_York', 'Pacific/Auckland', 'America/Sao_Paulo'])(
		'is in exactly one season, in %s',
		(zone) => {
			process.env.TZ = zone;
			let current: Season | null = null;
			const starts: Record<number, number> = {};
			for (let d = moment('2015-01-01'); d.year() < 2032; d = d.clone().add(1, 'day')) {
				const season = getSeasonForDate(d, config);
				if (!season) throw new Error(`No season for ${day(d)}`);
				if (season.name !== current?.name) {
					if (current) {
						expect(day(d)).toBe(day(season.start));
						expect(current.next.name).toBe(season.name);
						expect(season.previous.name).toBe(current.name);
						expect(day(current.end.add(1, 'day'))).toBe(day(d));
						starts[season.year] = (starts[season.year] ?? 0) + 1;
						expect(season.year).toBe(d.year());
					}
					expect(parseSeason(season.name, config)?.name).toBe(season.name);
					current = season;
				}
			}
			for (let year = 2015; year < 2032; year++) expect(starts[year]).toBe(4);
		},
	);
});

describe('getSeasonProgress', () => {
	const progress = (date: string, config: SeasonConfig = north) => {
		const season = getSeasonForDate(date, config);
		if (!season) throw new Error('No season');
		const { day: number, totalDays, months: parts } = getSeasonProgress(season, moment(date));
		return [number, totalDays, parts.map((p) => `${p.elapsed}/${p.days}`).join(' ')];
	};

	it('counts days, including today', () => {
		expect(progress('2026-12-01')).toEqual([1, 90, '1/31 0/31 0/28']);
		expect(progress('2026-12-23')).toEqual([23, 90, '23/31 0/31 0/28']);
		expect(progress('2027-02-28')).toEqual([90, 90, '31/31 31/31 28/28']);
	});

	it('counts only the season’s part of each month, across clock changes', () => {
		process.env.TZ = 'America/New_York';
		expect(progress('2027-03-19', astro)).toEqual([89, 89, '11/11 31/31 28/28 19/19']);
		expect(progress('2026-05-31')).toEqual([92, 92, '31/31 30/30 31/31']);
	});
});

describe('getSeasonForDate input', () => {
	it('accepts dates and ignores the time of day', () => {
		expect(getSeasonForDate(new Date(2027, 1, 28, 23, 59), north)?.name).toBe('2026 Winter');
	});

	it('keeps the calendar day of a moment in another zone', () => {
		process.env.TZ = 'America/New_York';
		expect(getSeasonForDate(moment.utc('2026-12-01T00:00Z'), north)?.name).toBe('2026 Winter');
	});

	it('returns null for an invalid date', () => {
		expect(getSeasonForDate(moment.invalid(), north)).toBeNull();
	});

	it('is safe from callers changing the returned moments', () => {
		const winter = parse('2026 Winter');
		winter.start.add(1, 'year');
		winter.months[0]?.add(1, 'year');
		expect(day(winter.start)).toBe('2026-12-01');
		expect(months(winter)[0]).toBe('2026-12');
	});
});

describe('parseSeason', () => {
	it.each(['2026 winter', ' 2026 Winter '])('accepts %j', (title) => {
		expect(parse(title).name).toBe('2026 Winter');
	});

	it('accepts Fall and Autumn, whichever is configured', () => {
		expect(parse('2026 Autumn').name).toBe('2026 Fall');
		const autumn = { ...north, labels: { ...north.labels, fall: 'Autumn' } };
		expect(parse('2026 Fall', autumn).name).toBe('2026 Autumn');
	});

	it.each([
		'',
		'Winter',
		'2026',
		'2026-Q4',
		'2026-12-01',
		'Winter 2026',
		'2026 Winter notes',
		'2025 Seasonal Planning - Winter',
	])('rejects %j', (title) => {
		expect(parseSeason(title, north)).toBeNull();
	});

	it('reads the same title as different dates in each hemisphere', () => {
		expect(day(parse('2026 Winter', south).start)).toBe('2026-06-01');
	});

	it('supports other labels, including accents and special characters', () => {
		const french = { ...north, labels: { spring: 'Printemps', summer: 'Été', fall: 'Automne', winter: 'Hiver (froid)' } };
		expect(nameOn('2026-07-01', french)).toBe('2026 Été');
		expect(parse('2026 Été'.normalize('NFD'), french).key).toBe('summer');
		expect(parse('2026 Hiver (froid)', french).key).toBe('winter');
	});

	it('supports a season-first format with {years}', () => {
		const config = withFormat('{season} {years}');
		expect(nameOn('2027-01-15', config)).toBe('Winter 2026-27');
		expect(nameOn('2026-04-15', config)).toBe('Spring 2026');
		expect(nameOn('1999-12-15', config)).toBe('Winter 1999-00');
		expect(parse('Winter 2026-27', config).year).toBe(2026);
		for (const wrong of ['Winter 2026-29', 'Winter 2026', 'Spring 2026-27']) {
			expect(parseSeason(wrong, config)).toBeNull();
		}
	});

	it('returns null instead of throwing on a broken format', () => {
		expect(parseSeason('2026', withFormat('{year}'))).toBeNull();
	});
});

describe('moving hemisphere', () => {
	const moved: SeasonConfig = {
		...north,
		hemisphereChanges: [{ fromYear: 2028, hemisphere: 'southern' }],
	};

	it('keeps earlier titles on their original dates', () => {
		expect(day(parse('2026 Winter', moved).start)).toBe('2026-12-01');
		expect(day(parse('2028 Winter', moved).start)).toBe('2028-06-01');
	});

	it('changes names with the first season starting in the new year', () => {
		expect(nameOn('2028-02-29', moved)).toBe('2027 Winter');
		expect(nameOn('2028-03-01', moved)).toBe('2028 Fall');
		expect(parse('2027 Winter', moved).next.name).toBe('2028 Fall');
		expect(parse('2028 Fall', moved).previous.name).toBe('2027 Winter');
	});

	it('supports moving back, in any order, without reusing a name', () => {
		const back: SeasonConfig = {
			...north,
			hemisphereChanges: [
				{ fromYear: 2030, hemisphere: 'northern' },
				{ fromYear: 2028, hemisphere: 'southern' },
			],
		};
		const seen = new Set<string>();
		let season = parse('2025 Spring', back);
		for (let i = 0; i < 32; i++) {
			expect(seen.has(season.name)).toBe(false);
			seen.add(season.name);
			expect(day(parse(season.name, back).start)).toBe(day(season.start));
			season = season.next;
		}
		expect(day(parse('2031 Winter', back).start)).toBe('2031-12-01');
	});
});

describe('changeHemisphere', () => {
	const change = (config: SeasonConfig, ...args: ['northern' | 'southern', number | null]) => ({
		...config,
		...changeHemisphere(config, ...args),
	});

	it('records a move, and a move back', () => {
		const moved = change(change(north, 'southern', 2028), 'northern', 2031);
		expect(describeHemispheres(moved)).toBe('Northern, then Southern from 2028, then Northern from 2031');
	});

	it('undoes, replaces and clears moves', () => {
		const moved = change(north, 'southern', 2028);
		expect(describeHemispheres(change(moved, 'northern', 2028))).toBe('Northern');
		expect(describeHemispheres(change(moved, 'southern', 2027))).toBe('Northern, then Southern from 2027');
		expect(describeHemispheres(change(moved, 'southern', 2030))).toBe('Northern, then Southern from 2028');
		expect(describeHemispheres(change(moved, 'southern', null))).toBe('Southern');
		expect(north.hemisphereChanges).toEqual([]);
	});
});

describe('parseTypedSeason', () => {
	it.each(['2027 Spring', 'spring 2027', ' Spring   2027 '])('understands %j', (text) => {
		expect(parseTypedSeason(text, north)?.name).toBe('2027 Spring');
	});

	it('answers in the configured format', () => {
		const config = withFormat('{season} {years}');
		expect(parseTypedSeason('2026 winter', config)?.name).toBe('Winter 2026-27');
		expect(parseTypedSeason('Winter 2026-27', north)?.name).toBe('2026 Winter');
	});

	it('ignores unfinished text', () => {
		expect(parseTypedSeason('2027 Spr', north)).toBeNull();
	});
});

describe('validation', () => {
	it.each(['{year} {season}', '{season} {years}', 'Season - {season} ({year})'])('allows %j', (format) => {
		expect(getNameFormatError(format)).toBeNull();
	});

	it.each(['', '{year}', '{season}', '{year} {quarter} {season}', '{year}/{season}', '{year} {year} {season}'])(
		'rejects %j',
		(format) => {
			expect(getNameFormatError(format)).toBeTruthy();
		},
	);

	it('checks labels', () => {
		expect(getLabelsError(north.labels)).toBeNull();
		expect(getLabelsError({ ...north.labels, fall: ' ' })).toBeTruthy();
		expect(getLabelsError({ ...north.labels, fall: 'winter' })).toBeTruthy();
		expect(getLabelsError({ ...north.labels, fall: 'a/b' })).toBeTruthy();
	});
});
