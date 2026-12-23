import { describe, expect, it } from 'vitest';
import { equinoxOrSolstice, type SeasonIndex } from '../src/astronomy';

const MINUTE = 60_000;

describe('equinoxOrSolstice', () => {
	it('matches the worked example in Meeus (June 1962)', () => {
		// Meeus gives JDE 2437837.39245; UTC was about 34 seconds behind.
		const expected = (2437837.39245 - 2440587.5) * 86_400_000 - 34_000;
		expect(Math.abs(equinoxOrSolstice(1962, 1) - expected)).toBeLessThan(MINUTE);
	});

	it.each<[number, SeasonIndex, string]>([
		[2000, 0, '2000-03-20T07:35Z'],
		[2000, 3, '2000-12-21T13:37Z'],
		[2024, 0, '2024-03-20T03:06Z'],
		[2024, 1, '2024-06-20T20:51Z'],
		[2024, 2, '2024-09-22T12:44Z'],
		[2024, 3, '2024-12-21T09:20Z'],
		[2025, 0, '2025-03-20T09:01Z'],
		[2025, 1, '2025-06-21T02:42Z'],
		[2025, 2, '2025-09-22T18:19Z'],
		[2025, 3, '2025-12-21T15:03Z'],
		[2026, 0, '2026-03-20T14:46Z'],
		[2026, 1, '2026-06-21T08:24Z'],
		[2026, 2, '2026-09-23T00:05Z'],
		[2026, 3, '2026-12-21T20:50Z'],
	])('%i event %i is within 2 minutes of the published time %s', (year, index, time) => {
		const difference = equinoxOrSolstice(year, index) - Date.parse(time);
		expect(Math.abs(difference)).toBeLessThanOrEqual(2 * MINUTE);
	});
});
