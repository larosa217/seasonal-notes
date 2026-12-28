import {
	AbstractInputSuggest,
	Notice,
	PluginSettingTab,
	requireApiVersion,
	Setting,
	TFile,
	TFolder,
	type App,
	type ButtonComponent,
	type TextComponent,
} from 'obsidian';
import { BackfillModal } from './backfill';
import {
	CALENDAR_COLORS,
	DEFAULT_CALENDAR_OPTIONS,
	parseWordsPerDot,
	WEEK_DAYS,
	type CalendarColors,
	type CalendarOptions,
} from './calendar-options';
import { HemisphereModal } from './hemisphere-modal';
import type SeasonalNotesPlugin from './main';
import { moment } from './moment';
import {
	cleanFolder,
	detectFromApp,
	NOTE_KINDS,
	resolveLocation,
	type NoteKind,
} from './periodic';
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
import { createStarterTemplate } from './starter-template';

const NAME_FORMAT_DESCRIPTION =
	'Use {season} with {year} (the year it starts in) or {years} (such as 2026-27).';
const TEMPLATE_DESCRIPTION = 'The note new season notes are made from.';

/** How the settings refer to each kind of note. */
const KIND_TEXT: Record<NoteKind, { title: string; current: string }> = {
	daily: { title: 'Daily note', current: 'Today’s' },
	weekly: { title: 'Weekly note', current: 'This week’s' },
	monthly: { title: 'Monthly note', current: 'This month’s' },
};

/** Joins words as in "daily, weekly and monthly". */
function joinWords(words: string[]): string {
	return words.length < 2
		? words.join('')
		: `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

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

interface SettingRow {
	name: string;
	desc?: string;
	render: (setting: Setting) => void;
}

interface SettingsGroup {
	type: 'group';
	heading?: string;
	items: SettingRow[];
}

export class SeasonalNotesSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: SeasonalNotesPlugin,
	) {
		super(app, plugin);
	}

	/**
	 * The settings, which Obsidian 1.13 and later renders and can search. Also
	 * called when the plugin loads, so slow work belongs in the render functions.
	 */
	getSettingDefinitions(): SettingsGroup[] {
		return [
			{ type: 'group', items: this.defineFiles() },
			{ type: 'group', heading: 'Seasons', items: this.defineSeasons() },
			{ type: 'group', heading: 'Names', items: this.defineNames() },
			{ type: 'group', heading: 'Season property', items: this.defineProperty() },
			{ type: 'group', heading: 'Now panel', items: this.definePanel() },
			...(this.plugin.settings.showCalendar
				? [{ type: 'group' as const, heading: 'Calendar', items: this.defineCalendar() }]
				: []),
			{
				type: 'group',
				heading: 'Daily, weekly and monthly notes',
				items: [
					{
						name: 'Detected settings',
						render: (setting) => {
							setting.setDesc(this.describeDetection());
						},
					},
					...NOTE_KINDS.flatMap((kind) => this.defineLocation(kind)),
				],
			},
		];
	}

	/** Renders the same settings in Obsidian versions before 1.13. */
	display(): void {
		this.renderAll();
	}

	private renderAll(): void {
		this.containerEl.empty();
		for (const { heading, items } of this.getSettingDefinitions()) {
			if (heading) new Setting(this.containerEl).setName(heading).setHeading();
			for (const { name, desc, render } of items) {
				const setting = new Setting(this.containerEl).setName(name);
				if (desc) setting.setDesc(desc);
				render(setting);
			}
		}
	}

	/** Shows the settings again after something other than a field changed them. */
	private refresh(): void {
		if (requireApiVersion('1.13.0')) this.update();
		else this.renderAll();
	}

	private async save(changes: Partial<SeasonalNotesSettings>): Promise<void> {
		Object.assign(this.plugin.settings, changes);
		await this.plugin.saveSettings();
	}

	private defineFiles(): SettingRow[] {
		return [
			{
				name: 'Season note folder',
				desc: 'Where new season notes are created. Existing ones are found anywhere in the vault.',
				render: (setting) => {
					setting.addText((text) => {
						new PathSuggest(this.app, text.inputEl, 'folder');
						text.setPlaceholder('Vault root')
							.setValue(this.plugin.settings.folder)
							.onChange((value) => this.save({ folder: cleanFolder(value) }));
					});
				},
			},
			{
				name: 'Template',
				desc: TEMPLATE_DESCRIPTION,
				render: (setting) => this.renderTemplate(setting),
			},
		];
	}

	private renderTemplate(setting: Setting): void {
		const { templatePath } = this.plugin.settings;
		let starter: ButtonComponent | undefined;
		const showStatus = (path: string) => {
			setting.setDesc(TEMPLATE_DESCRIPTION);
			starter?.buttonEl.toggle(!path || !this.noteExists(path));
			if (path && !this.noteExists(path)) this.addStatus(setting, 'This note doesn’t exist.', true);
		};
		setting.addButton((button) => {
			starter = button;
			button.setButtonText('Create starter template').onClick(async () => {
				button.setDisabled(true);
				await this.createTemplate();
			});
		});
		showStatus(templatePath);
		setting.addText((text) => {
			new PathSuggest(this.app, text.inputEl, 'note');
			text.setPlaceholder('No template')
				.setValue(templatePath)
				.onChange(async (value) => {
					showStatus(value.trim());
					await this.save({ templatePath: value.trim() });
				});
		});
	}

	/** Adds a ready-made template to the vault and selects it. */
	private async createTemplate(): Promise<void> {
		try {
			const { path } = await createStarterTemplate(this.app);
			await this.save({ templatePath: path });
			new Notice(`Created ${path}. New season notes will use it.`);
		} catch (error) {
			console.error('Seasonal Notes: couldn’t create the template.', error);
			new Notice('Couldn’t create the template.');
		}
		this.refresh();
	}

	private defineSeasons(): SettingRow[] {
		return [
			{
				name: 'Season dates',
				desc:
					'Meteorological seasons are whole months, such as December to February. ' +
					'Astronomical seasons begin on the equinoxes and solstices, in your local time.',
				render: (setting) => {
					setting.addDropdown((dropdown) =>
						dropdown
							.addOption('meteorological', 'Meteorological')
							.addOption('astronomical', 'Astronomical')
							.setValue(this.plugin.settings.style)
							.onChange((value) => this.save({ style: value as SeasonStyle })),
					);
				},
			},
			{
				name: 'Hemisphere',
				desc: `${describeHemispheres(this.plugin.settings)}. This sets the season names, not their dates.`,
				render: (setting) => {
					setting.addButton((button) =>
						button.setButtonText('Change').onClick(() => {
							new HemisphereModal(this.app, this.plugin, async (changes) => {
								await this.save(changes);
								this.refresh();
							}).open();
						}),
					);
				},
			},
		];
	}

	private defineNames(): SettingRow[] {
		const draft = {
			nameFormat: this.plugin.settings.nameFormat,
			labels: { ...this.plugin.settings.labels },
		};
		// Season notes recognized when the tab opened, to warn about losing them.
		let recognized: string[] = [];
		let format: Setting | undefined;
		const saveNames = async () => {
			if (format && this.checkNames(format, draft, recognized)) {
				await this.save({ ...draft, labels: { ...draft.labels } });
			}
		};

		const names = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
		return [
			{
				name: 'Name format',
				desc: NAME_FORMAT_DESCRIPTION,
				render: (setting) => {
					format = setting;
					const parse = createSeasonParser(this.plugin.settings);
					recognized = this.app.vault
						.getMarkdownFiles()
						.map((file) => file.basename)
						.filter((title) => parse(title));
					setting.addText((text) =>
						text.setValue(draft.nameFormat).onChange(async (value) => {
							draft.nameFormat = value.trim();
							await saveNames();
						}),
					);
					this.checkNames(setting, draft, recognized);
				},
			},
			...SEASON_KEYS.map((key) => ({
				name: `${names[key]} name`,
				render: (setting: Setting) => {
					setting.addText((text) =>
						text
							.setPlaceholder(names[key])
							.setValue(draft.labels[key])
							.onChange(async (value) => {
								draft.labels[key] = value.trim() || names[key];
								await saveNames();
							}),
					);
				},
			})),
		];
	}

	/** Shows examples or problems under the name format. Returns whether the names can be saved. */
	private checkNames(
		setting: Setting,
		draft: Pick<SeasonalNotesSettings, 'nameFormat' | 'labels'>,
		recognized: string[],
	): boolean {
		setting.setDesc(NAME_FORMAT_DESCRIPTION);
		const error = getNameFormatError(draft.nameFormat) ?? getLabelsError(draft.labels);
		if (error) {
			this.addStatus(setting, `${error} Not saved.`, true);
			return false;
		}
		const config = { ...this.plugin.settings, ...draft };
		const winter = getSeasonForDate([2026, 11, 25], config);
		const spring = winter?.next;
		this.addStatus(setting, `Examples: ${winter?.name}, ${spring?.name}`);

		const parseNew = createSeasonParser(config);
		const lost = recognized.filter((title) => !parseNew(title)).length;
		if (lost > 0) {
			const notes = lost === 1 ? '1 existing season note' : `${lost} existing season notes`;
			this.addStatus(setting, `${notes} won’t be recognized until renamed.`, true);
		}
		return true;
	}

	private defineProperty(): SettingRow[] {
		return [
			{
				name: 'Add to new notes',
				desc: 'Adds a season property to new daily, weekly, monthly and season notes. A value that’s already there is kept.',
				render: (setting) => {
					setting.addToggle((toggle) =>
						toggle
							.setValue(this.plugin.settings.stampNewNotes)
							.onChange((value) => this.save({ stampNewNotes: value })),
					);
				},
			},
			{
				name: 'Existing notes',
				desc: 'Shows what would change, and asks before changing anything.',
				render: (setting) => {
					setting.addButton((button) =>
						button
							.setButtonText('Preview')
							.onClick(() => new BackfillModal(this.app, this.plugin).open()),
					);
				},
			},
		];
	}

	private definePanel(): SettingRow[] {
		return [
			{
				name: 'Panel style',
				desc: 'Colorful gives each season its own color and a tinted card. Calm keeps the color but not the card. Match theme uses your accent color all year, with or without the card.',
				render: (setting) => {
					setting.addDropdown((dropdown) =>
						dropdown
							.addOptions(PANEL_STYLES)
							.setValue(this.plugin.settings.panelStyle)
							.onChange((value) => this.save({ panelStyle: value as PanelStyle })),
					);
				},
			},
			{
				name: 'Show calendar',
				desc: 'Adds a month calendar below the season. Select a day or a week number to open its note.',
				render: (setting) => {
					setting.addToggle((toggle) =>
						toggle
							.setValue(this.plugin.settings.showCalendar)
							.onChange(async (value) => {
								await this.save({ showCalendar: value });
								// The calendar's own settings only show while it is on.
								this.refresh();
							}),
					);
				},
			},
		];
	}

	private saveCalendar(changes: Partial<CalendarOptions>): Promise<void> {
		return this.save({ calendar: { ...this.plugin.settings.calendar, ...changes } });
	}

	private defineCalendar(): SettingRow[] {
		const options = () => this.plugin.settings.calendar;
		const localeStart = () =>
			moment.weekdays()[
				moment.localeData(options().locale || moment.locale()).firstDayOfWeek()
			] ?? '';
		return [
			{
				name: 'Calendar colors',
				desc: 'The color of the year, today and the open note. Season follows the panel’s color, so with the Match theme styles both look the same.',
				render: (setting) => {
					setting.addDropdown((dropdown) =>
						dropdown
							.addOptions(CALENDAR_COLORS)
							.setValue(options().colors)
							.onChange((value) => this.saveCalendar({ colors: value as CalendarColors })),
					);
				},
			},
			{
				name: 'Words per dot',
				desc: 'How many words each filled dot stands for, up to five dots. Enter 0 to hide them.',
				render: (setting) => {
					setting.addText((text) => {
						text.inputEl.type = 'number';
						text.inputEl.min = '0';
						text.setPlaceholder(String(DEFAULT_CALENDAR_OPTIONS.wordsPerDot))
							.setValue(String(options().wordsPerDot))
							.onChange((value) => this.saveCalendar({ wordsPerDot: parseWordsPerDot(value) }));
					});
				},
			},
			{
				name: 'Start week on',
				desc: 'Changes only how the calendar is laid out. Weekly notes keep their names and dates.',
				render: (setting) => {
					setting.addDropdown((dropdown) => {
						dropdown.addOption('locale', `Locale default (${localeStart()})`);
						WEEK_DAYS.forEach((day, index) => {
							dropdown.addOption(day, moment.weekdays()[index] ?? day);
						});
						dropdown
							.setValue(options().weekStart)
							.onChange((value) =>
								this.saveCalendar({ weekStart: value as CalendarOptions['weekStart'] }),
							);
					});
				},
			},
			{
				name: 'Confirm before creating a note',
				desc: 'Asks first when you select a day or week without a note.',
				render: (setting) => {
					setting.addToggle((toggle) =>
						toggle
							.setValue(options().confirmCreate)
							.onChange((value) => this.saveCalendar({ confirmCreate: value })),
					);
				},
			},
			{
				name: 'Show week numbers',
				desc: 'Adds a column of week numbers that open your weekly notes.',
				render: (setting) => {
					setting.addToggle((toggle) =>
						toggle
							.setValue(options().showWeekNumbers)
							.onChange((value) => this.saveCalendar({ showWeekNumbers: value })),
					);
				},
			},
			{
				name: 'Calendar language',
				desc: 'The locale for month and day names, and for the default start of the week.',
				render: (setting) => {
					setting.addDropdown((dropdown) => {
						dropdown.addOption('', `Same as Obsidian (${moment.locale()})`);
						for (const locale of moment.locales()) dropdown.addOption(locale, locale);
						dropdown.setValue(options().locale).onChange(async (value) => {
							await this.saveCalendar({ locale: value });
							// Shows the new default start of the week.
							this.refresh();
						});
					});
				},
			},
		];
	}

	/** Says whether the daily, weekly and monthly settings need any attention. */
	private describeDetection(): string {
		const purpose = 'Seasonal Notes uses these to find your daily, weekly and monthly notes.';
		const sources = NOTE_KINDS.map((kind) => detectFromApp(this.app, kind).source);
		const missing = NOTE_KINDS.filter((_, index) => !sources[index]);
		if (missing.length === 0) {
			const found = [...new Set(sources)].filter((source) => source !== null);
			return `${purpose} They’re read from ${joinWords(found)}, so you don’t need to do anything here. Fill in a field only to use something different.`;
		}
		return `${purpose} No settings were detected for ${joinWords(missing)} notes. If the defaults below don’t match yours, fill in the fields.`;
	}

	private defineLocation(kind: NoteKind): SettingRow[] {
		// Read each time, because Sync can replace the settings object.
		const override = () => this.plugin.settings.overrides[kind];
		const { title, current: currentLabel } = KIND_TEXT[kind];
		let showStatus = () => {};
		const bind = (text: TextComponent, field: 'format' | 'folder') => {
			text.setValue(override()[field]).onChange(async (value) => {
				override()[field] = value.trim();
				showStatus();
				await this.plugin.saveSettings();
			});
		};

		return [
			{
				name: `${title} format`,
				render: (setting) => {
					const detected = detectFromApp(this.app, kind);
					const place = detected.folder || 'the vault root';
					const found = detected.source
						? `Detected from ${detected.source}: ${detected.format} in ${place}.`
						: `Nothing detected, so the default is ${detected.format} in ${place}.`;
					showStatus = () => {
						setting.setDesc(found);
						const current = resolveLocation(detected, override());
						const path = [current.folder, moment().format(current.format)].filter(Boolean).join('/');
						this.addStatus(setting, `${currentLabel} would be: ${path}`);
					};
					setting.addText((text) => bind(text.setPlaceholder(detected.format), 'format'));
					showStatus();
				},
			},
			{
				name: `${title} folder`,
				desc: 'Leave empty to use the detected folder, or enter / for the vault root.',
				render: (setting) => {
					const { folder } = detectFromApp(this.app, kind);
					setting.addText((text) => {
						new PathSuggest(this.app, text.inputEl, 'folder');
						bind(text.setPlaceholder(folder || 'Vault root'), 'folder');
					});
				},
			},
		];
	}

	private addStatus(setting: Setting, text: string, isWarning = false): void {
		setting.descEl.createDiv({ text, cls: isWarning ? 'seasonal-notes-warning' : undefined });
	}

	private noteExists(path: string): boolean {
		const { vault } = this.app;
		return [path, `${path}.md`].some((p) => vault.getAbstractFileByPath(p) instanceof TFile);
	}
}
