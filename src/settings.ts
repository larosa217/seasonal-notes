import {
	DEFAULT_SEASON_CONFIG,
	getLabelsError,
	getNameFormatError,
	type SeasonConfig,
} from './season';

export interface SeasonalNotesSettings extends SeasonConfig {
	/** Folder for new season notes. Empty means the vault's root. */
	folder: string;
	/** Path of the template file. Empty means no template. */
	templatePath: string;
}

export const DEFAULT_SETTINGS: SeasonalNotesSettings = {
	...DEFAULT_SEASON_CONFIG,
	folder: '',
	templatePath: '',
};

/** Fills in missing values, and replaces a name format or labels that can't work. */
export function mergeSettings(
	saved: Partial<SeasonalNotesSettings> | null,
): SeasonalNotesSettings {
	const settings = {
		...DEFAULT_SETTINGS,
		...saved,
		labels: { ...DEFAULT_SETTINGS.labels, ...saved?.labels },
		hemisphereChanges: [...(saved?.hemisphereChanges ?? [])],
	};
	if (getNameFormatError(settings.nameFormat)) {
		settings.nameFormat = DEFAULT_SETTINGS.nameFormat;
	}
	if (getLabelsError(settings.labels)) {
		settings.labels = { ...DEFAULT_SETTINGS.labels };
	}
	return settings;
}
