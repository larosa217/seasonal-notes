import { moment, Plugin } from 'obsidian';
import { createApi, type SeasonalNotesApi } from './api';
import { SeasonNotes } from './notes';
import { SeasonPicker } from './picker';
import { getSeasonForDate, type Season } from './season';
import { DEFAULT_SETTINGS, mergeSettings, type SeasonalNotesSettings } from './settings';
import { SeasonalNotesSettingTab } from './settings-tab';

export default class SeasonalNotesPlugin extends Plugin {
	settings: SeasonalNotesSettings = DEFAULT_SETTINGS;
	readonly api: SeasonalNotesApi = createApi(() => this.settings);
	private readonly notes = new SeasonNotes(this.app, () => this.settings);

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new SeasonalNotesSettingTab(this.app, this));

		this.addCommand({
			id: 'open-current-season',
			name: 'Open current season',
			callback: () => this.openRelative((season) => season, null),
		});
		this.addCommand({
			id: 'open-previous-season',
			name: 'Open previous season',
			callback: () =>
				this.openRelative((season) => season.previous, this.notes.activeSeason()),
		});
		this.addCommand({
			id: 'open-next-season',
			name: 'Open next season',
			callback: () =>
				this.openRelative((season) => season.next, this.notes.activeSeason()),
		});
		this.addCommand({
			id: 'open-season-by-name',
			name: 'Open season by name',
			callback: () => new SeasonPicker(this.app, this.notes, this.settings).open(),
		});
	}

	/** Called when data.json changes outside this app, such as through Sync. */
	async onExternalSettingsChange() {
		await this.loadSettings();
	}

	async loadSettings() {
		this.settings = mergeSettings(
			(await this.loadData()) as Partial<SeasonalNotesSettings> | null,
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	/** Opens a season found from a starting season, or from today if there is none. */
	private openRelative(step: (season: Season) => Season, from: Season | null) {
		const start = from ?? getSeasonForDate(moment(), this.settings);
		if (start) void this.notes.open(step(start));
	}
}
