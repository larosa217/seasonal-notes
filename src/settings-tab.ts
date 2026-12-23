import {
	AbstractInputSuggest,
	moment,
	PluginSettingTab,
	Setting,
	TFile,
	TFolder,
	type App,
	type TextComponent,
} from 'obsidian';
import { HemisphereModal } from './hemisphere-modal';
import type SeasonalNotesPlugin from './main';
import { cleanFolder, detectFromApp, resolveLocation, type NoteKind } from './periodic';
import {
	createSeasonParser,
	describeHemispheres,
	getLabelsError,
	getNameFormatError,
	getSeasonForDate,
	SEASON_KEYS,
	type SeasonStyle,
} from './season';
import { PANEL_STYLES, type PanelStyle, type SeasonalNotesSettings } from './settings';

/** Suggests vault paths while typing in a text field. */
class PathSuggest extends AbstractInputSuggest<string> {
	constructor(
		app: App,
		input: HTMLInputElement,
		private readonly kind: 'folder' | 'note',
	) {
		super(app, input);
		this.onSelect((path) => {
			this.setValue(path);
			// Lets the text field's own change handler save the value.
			input.dispatchEvent(new Event('input'));
			this.close();
		});
	}

	getSuggestions(query: string): string[] {
		const type = this.kind === 'folder' ? TFolder : TFile;
		return this.app.vault
			.getAllLoadedFiles()
			.filter((file) => file instanceof type && !file.path.startsWith('.'))
			.filter((file) => !(file instanceof TFile) || file.extension === 'md')
			.map((file) => file.path)
			.filter((path) => path !== '/' && path.toLowerCase().includes(query.toLowerCase()))
			.sort();
	}

	renderSuggestion(path: string, el: HTMLElement): void {
		el.setText(path);
	}
}

export class SeasonalNotesSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: SeasonalNotesPlugin,
	) {
		super(app, plugin);
	}

	display(): void {
		this.renderSettings();
	}

	private renderSettings(): void {
		this.containerEl.empty();
		this.displayFiles();
		this.displaySeasons();
		this.displayNames();
		this.displayPanel();
		new Setting(this.containerEl)
			.setName('Daily and monthly notes')
			.setDesc(this.describeDetection())
			.setHeading();
		this.displayLocation('daily');
		this.displayLocation('monthly');
	}

	private async save(changes: Partial<SeasonalNotesSettings>): Promise<void> {
		Object.assign(this.plugin.settings, changes);
		await this.plugin.saveSettings();
	}

	private displayFiles(): void {
		const { settings } = this.plugin;
		new Setting(this.containerEl)
			.setName('Season note folder')
			.setDesc('Where new season notes are created. Existing ones are found anywhere in the vault.')
			.addText((text) => {
				new PathSuggest(this.app, text.inputEl, 'folder');
				text.setPlaceholder('Vault root')
					.setValue(settings.folder)
					.onChange((value) => this.save({ folder: cleanFolder(value) }));
			});

		const template = new Setting(this.containerEl).setName('Template');
		const showStatus = (path: string) => {
			template.setDesc('The note new season notes are made from.');
			if (path && !this.noteExists(path)) this.addStatus(template, 'This note doesn’t exist.', true);
		};
		showStatus(settings.templatePath);
		template.addText((text) => {
			new PathSuggest(this.app, text.inputEl, 'note');
			text.setPlaceholder('No template')
				.setValue(settings.templatePath)
				.onChange(async (value) => {
					showStatus(value.trim());
					await this.save({ templatePath: value.trim() });
				});
		});
	}

	private displaySeasons(): void {
		const { settings } = this.plugin;
		new Setting(this.containerEl).setName('Seasons').setHeading();

		new Setting(this.containerEl)
			.setName('Season dates')
			.setDesc(
				'Meteorological seasons are whole months, such as December to February. ' +
					'Astronomical seasons begin on the equinoxes and solstices, in your local time.',
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption('meteorological', 'Meteorological')
					.addOption('astronomical', 'Astronomical')
					.setValue(settings.style)
					.onChange((value) => this.save({ style: value as SeasonStyle })),
			);

		new Setting(this.containerEl)
			.setName('Hemisphere')
			.setDesc(`${describeHemispheres(settings)}. This sets the season names, not their dates.`)
			.addButton((button) =>
				button.setButtonText('Change').onClick(() => {
					new HemisphereModal(this.app, this.plugin, async (changes) => {
						await this.save(changes);
						this.renderSettings();
					}).open();
				}),
			);
	}

	private displayNames(): void {
		new Setting(this.containerEl).setName('Names').setHeading();

		// Season notes recognized when the tab opened, to warn about losing them.
		const parse = createSeasonParser(this.plugin.settings);
		const recognized = this.app.vault
			.getMarkdownFiles()
			.map((file) => file.basename)
			.filter((title) => parse(title));

		const draft = {
			nameFormat: this.plugin.settings.nameFormat,
			labels: { ...this.plugin.settings.labels },
		};
		const format = new Setting(this.containerEl).setName('Name format');
		const refresh = () => {
			format.setDesc(
				'Use {season} with {year} (the year it starts in) or {years} (such as 2026-27).',
			);
			const error = getNameFormatError(draft.nameFormat) ?? getLabelsError(draft.labels);
			if (error) {
				this.addStatus(format, `${error} Not saved.`, true);
				return false;
			}
			const config = { ...this.plugin.settings, ...draft };
			const winter = getSeasonForDate([2026, 11, 25], config);
			const spring = winter?.next;
			this.addStatus(format, `Examples: ${winter?.name}, ${spring?.name}`);

			const parseNew = createSeasonParser(config);
			const lost = recognized.filter((title) => !parseNew(title)).length;
			if (lost > 0) {
				const notes = lost === 1 ? '1 existing season note' : `${lost} existing season notes`;
				this.addStatus(format, `${notes} won’t be recognized until renamed.`, true);
			}
			return true;
		};
		const saveNames = async () => {
			if (refresh()) await this.save({ ...draft, labels: { ...draft.labels } });
		};

		format.addText((text) =>
			text.setValue(draft.nameFormat).onChange(async (value) => {
				draft.nameFormat = value.trim();
				await saveNames();
			}),
		);
		refresh();

		const names = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
		for (const key of SEASON_KEYS) {
			new Setting(this.containerEl).setName(`${names[key]} name`).addText((text) =>
				text
					.setPlaceholder(names[key])
					.setValue(draft.labels[key])
					.onChange(async (value) => {
						draft.labels[key] = value.trim() || names[key];
						await saveNames();
					}),
			);
		}
	}

	private displayPanel(): void {
		new Setting(this.containerEl).setName('Now panel').setHeading();
		new Setting(this.containerEl)
			.setName('Panel style')
			.setDesc(
				'Colorful gives each season its own color and a tinted card. Calm keeps the color but not the card. Match theme uses your accent color all year.',
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOptions(PANEL_STYLES)
					.setValue(this.plugin.settings.panelStyle)
					.onChange((value) => this.save({ panelStyle: value as PanelStyle })),
			);
	}

	/** Says whether the daily and monthly settings need any attention. */
	private describeDetection(): string {
		const purpose = 'Seasonal Notes uses these to find your daily and monthly notes.';
		const daily = detectFromApp(this.app, 'daily').source;
		const monthly = detectFromApp(this.app, 'monthly').source;
		if (daily && monthly) {
			const sources = daily === monthly ? daily : `${daily} and ${monthly}`;
			return `${purpose} They’re read from ${sources}, so you don’t need to do anything here. Fill in a field only to use something different.`;
		}
		const missing = [daily ? '' : 'daily', monthly ? '' : 'monthly'].filter(Boolean).join(' and ');
		return `${purpose} No settings were detected for ${missing} notes. If the defaults below don’t match yours, fill in the fields.`;
	}

	private displayLocation(kind: NoteKind): void {
		// Read each time, because Sync can replace the settings object.
		const override = () => this.plugin.settings.overrides[kind];
		const detected = detectFromApp(this.app, kind);
		const title = kind === 'daily' ? 'Daily note' : 'Monthly note';
		const place = detected.folder || 'the vault root';
		const found = detected.source
			? `Detected from ${detected.source}: ${detected.format} in ${place}.`
			: `Nothing detected, so the default is ${detected.format} in ${place}.`;

		const format = new Setting(this.containerEl).setName(`${title} format`);
		const refresh = () => {
			format.setDesc(found);
			const current = resolveLocation(detected, override());
			const path = [current.folder, moment().format(current.format)].filter(Boolean).join('/');
			this.addStatus(format, `${kind === 'daily' ? 'Today’s' : 'This month’s'} would be: ${path}`);
		};
		const bind = (text: TextComponent, field: 'format' | 'folder') => {
			text.setValue(override()[field]).onChange(async (value) => {
				override()[field] = value.trim();
				refresh();
				await this.plugin.saveSettings();
			});
		};
		format.addText((text) => bind(text.setPlaceholder(detected.format), 'format'));
		refresh();

		new Setting(this.containerEl)
			.setName(`${title} folder`)
			.setDesc('Leave empty to use the detected folder, or enter / for the vault root.')
			.addText((text) => {
				new PathSuggest(this.app, text.inputEl, 'folder');
				bind(text.setPlaceholder(detected.folder || 'Vault root'), 'folder');
			});
	}

	private addStatus(setting: Setting, text: string, isWarning = false): void {
		setting.descEl.createDiv({ text, cls: isWarning ? 'seasonal-notes-warning' : undefined });
	}

	private noteExists(path: string): boolean {
		const { vault } = this.app;
		return [path, `${path}.md`].some((p) => vault.getAbstractFileByPath(p) instanceof TFile);
	}
}
