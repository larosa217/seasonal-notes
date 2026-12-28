import {
	DEFAULT_CALENDAR_OPTIONS,
	mergeCalendarOptions,
	type CalendarOptions,
} from './calendar-options';
import type { LocationOverrides } from './periodic';
import {
	DEFAULT_SEASON_CONFIG,
	getLabelsError,
	getNameFormatError,
	type SeasonConfig,
} from './season';

/** Looks for the Now panel, with their names in the settings. */
export const PANEL_STYLES = {
	colorful: 'Colorful',
	calm: 'Calm',
	theme: 'Match theme',
	'theme-card': 'Match theme with card',
} as const;

export type PanelStyle = keyof typeof PANEL_STYLES;

export interface SeasonalNotesSettings extends SeasonConfig {
	/** Folder for new season notes. Empty means the vault's root. */
	folder: string;
	/** Path of the template file. Empty means no template. */
	templatePath: string;
	panelStyle: PanelStyle;
	/** Shows a month calendar in the Now panel. */
	showCalendar: boolean;
	calendar: CalendarOptions;
	/** Adds the season property to new daily, weekly, monthly and season notes. */
	stampNewNotes: boolean;
	/** Manual daily, weekly and monthly note settings. Empty values are detected. */
	overrides: LocationOverrides;
}

export const DEFAULT_SETTINGS: SeasonalNotesSettings = {
	...DEFAULT_SEASON_CONFIG,
	folder: '',
	templatePath: '',
	panelStyle: 'colorful',
	showCalendar: false,
	calendar: DEFAULT_CALENDAR_OPTIONS,
	stampNewNotes: true,
	overrides: {
		daily: { format: '', folder: '' },
		weekly: { format: '', folder: '' },
		monthly: { format: '', folder: '' },
	},
};

/** Fills in missing values, and replaces a name format or labels that can't work. */
export function mergeSettings(
	saved: Partial<SeasonalNotesSettings> | null,
): SeasonalNotesSettings {
	const { overrides } = DEFAULT_SETTINGS;
	const settings = {
		...DEFAULT_SETTINGS,
		...saved,
		labels: { ...DEFAULT_SETTINGS.labels, ...saved?.labels },
		calendar: mergeCalendarOptions(saved?.calendar),
		hemisphereChanges: [...(saved?.hemisphereChanges ?? [])],
		overrides: {
			daily: { ...overrides.daily, ...saved?.overrides?.daily },
			weekly: { ...overrides.weekly, ...saved?.overrides?.weekly },
			monthly: { ...overrides.monthly, ...saved?.overrides?.monthly },
		},
	};
	if (!Object.keys(PANEL_STYLES).includes(settings.panelStyle)) {
		settings.panelStyle = DEFAULT_SETTINGS.panelStyle;
	}
	if (getNameFormatError(settings.nameFormat)) {
		settings.nameFormat = DEFAULT_SETTINGS.nameFormat;
	}
	if (getLabelsError(settings.labels)) {
		settings.labels = { ...DEFAULT_SETTINGS.labels };
	}
	return settings;
}
