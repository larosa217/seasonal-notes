import type { MomentInput } from 'moment';
import { getSeasonForDate, parseSeason, type Season, type SeasonConfig } from './season';

/** Public API, at `app.plugins.plugins["seasonal-notes"].api`. */
export interface SeasonalNotesApi {
	/** Reads a note title, or returns null if it isn't a season name. */
	getSeason(title: string): Season | null;
	/** The season a date falls in, or null if the date is invalid. */
	getSeasonForDate(date: MomentInput): Season | null;
}

export function createApi(getConfig: () => SeasonConfig): SeasonalNotesApi {
	return {
		getSeason: (title) => parseSeason(title, getConfig()),
		getSeasonForDate: (date) => getSeasonForDate(date, getConfig()),
	};
}
