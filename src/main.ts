import { Plugin } from 'obsidian';
import { createApi, type SeasonalNotesApi } from './api';
import { BackfillModal } from './backfill';
import { CalendarSection } from './calendar-section';
import { moment } from './moment';
import { SeasonNotes } from './notes';
import { NowSections } from './now-sections';
import { NOW_VIEW_TYPE, NowView, registerBuiltInSections } from './now-view';
import { isSetUp, locateNotes, monthlyLink, PERIOD_KINDS } from './periodic';
import { openAdjacent } from './periodic-open';
import { SeasonPicker } from './picker';
import { getSeasonForDate, type Season, type SeasonConfig } from './season';
import { DEFAULT_SETTINGS, mergeSettings, type SeasonalNotesSettings } from './settings';
import { SeasonalNotesSettingTab } from './settings-tab';
import { SeasonStamper } from './stamp';

export default class SeasonalNotesPlugin extends Plugin {
	settings: SeasonalNotesSettings = DEFAULT_SETTINGS;
	readonly nowSections = new NowSections((id) => this.refreshNowPanel(id));
	readonly api: SeasonalNotesApi = createApi(() => this.seasonConfig(), this.nowSections);
	readonly notes = new SeasonNotes(this.app, () => this.seasonConfig());

	private calendar?: CalendarSection;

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
			callback: () => new SeasonPicker(this.app, this.notes, this.seasonConfig()).open(),
		});

		this.addPeriodCommands();

		this.addChild(new SeasonStamper(this));
		this.addCommand({
			id: 'add-season-to-existing-notes',
			name: 'Add season to existing notes',
			callback: () => new BackfillModal(this.app, this).open(),
		});

		registerBuiltInSections(this);
		this.calendar = new CalendarSection(this);
		this.calendar.sync();
		this.registerView(NOW_VIEW_TYPE, (leaf) => new NowView(leaf, this));
		this.addRibbonIcon('leaf', 'Open Now panel', () => this.openNowPanel());
		this.addCommand({
			id: 'open-now-panel',
			name: 'Open Now panel',
			callback: () => this.openNowPanel(),
		});

		// Lets other plugins add their sections, whichever plugin loads first.
		this.app.workspace.trigger('seasonal-notes:ready', this.api);
	}

	/** The settings, plus links to monthly notes in their detected location. */
	seasonConfig(): SeasonalNotesSettings & SeasonConfig {
		const { settings } = this;
		return {
			...settings,
			monthLink: (month) =>
				monthlyLink(month, locateNotes(this.app, 'monthly', settings.overrides)),
		};
	}

	/** Called when data.json changes outside this app, such as through Sync. */
	async onExternalSettingsChange() {
		await this.loadSettings();
		this.calendar?.sync();
		this.refreshNowPanel();
	}

	async loadSettings() {
		this.settings = mergeSettings(
			(await this.loadData()) as Partial<SeasonalNotesSettings> | null,
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.calendar?.sync();
		this.refreshNowPanel();
	}

	/** Previous and next weekly, monthly and yearly notes, for the kinds that are set up. */
	private addPeriodCommands() {
		for (const kind of PERIOD_KINDS) {
			for (const [word, step] of [['previous', -1], ['next', 1]] as const) {
				this.addCommand({
					id: `open-${word}-${kind}-note`,
					name: `Open ${word} ${kind} note`,
					checkCallback: (checking) => {
						const { overrides } = this.settings;
						if (!isSetUp(this.app, kind, overrides)) return false;
						if (!checking) void openAdjacent(this.app, overrides, kind, step);
						return true;
					},
				});
			}
		}
	}

	private async openNowPanel() {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(NOW_VIEW_TYPE)[0] ?? null;
		if (!leaf) {
			leaf = workspace.getRightLeaf(false);
			await leaf?.setViewState({ type: NOW_VIEW_TYPE, active: true });
		}
		if (leaf) await workspace.revealLeaf(leaf);
	}

	private refreshNowPanel(id?: string) {
		for (const leaf of this.app.workspace.getLeavesOfType(NOW_VIEW_TYPE)) {
			if (leaf.view instanceof NowView) leaf.view.refresh(id);
		}
	}

	/** Opens a season found from a starting season, or from today if there is none. */
	private openRelative(step: (season: Season) => Season, from: Season | null) {
		const start = from ?? getSeasonForDate(moment(), this.seasonConfig());
		if (start) void this.notes.open(step(start));
	}
}
