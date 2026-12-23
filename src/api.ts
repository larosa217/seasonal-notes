import type { MomentInput } from 'moment';
import type { NowSection, NowSections } from './now-sections';
import { getSeasonForDate, parseSeason, type Season, type SeasonConfig } from './season';

/**
 * Public API, at `app.plugins.plugins["seasonal-notes"].api`. It is also passed
 * to the workspace event `seasonal-notes:ready` whenever this plugin loads.
 */
export interface SeasonalNotesApi {
	/** Reads a note title, or returns null if it isn't a season name. */
	getSeason(title: string): Season | null;
	/** The season a date falls in, or null if the date is invalid. */
	getSeasonForDate(date: MomentInput): Season | null;
	/** Adds a section to the Now panel. Returns a function that removes it. */
	registerNowSection(section: NowSection): () => void;
	/** Redraws one section of the Now panel, or all of them. */
	refreshNowPanel(id?: string): void;
}

export function createApi(
	getConfig: () => SeasonConfig,
	sections: NowSections,
): SeasonalNotesApi {
	return {
		getSeason: (title) => parseSeason(title, getConfig()),
		getSeasonForDate: (date) => getSeasonForDate(date, getConfig()),
		registerNowSection: (section) => sections.register(section),
		refreshNowPanel: (id) => sections.refresh(id),
	};
}
