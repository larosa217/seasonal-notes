import { Modal, Setting, type App, type ButtonComponent } from 'obsidian';
import type SeasonalNotesPlugin from './main';
import { moment } from './moment';
import {
	changeHemisphere,
	createSeasonParser,
	getSeasonForDate,
	hemisphereIn,
	type Hemisphere,
	type SeasonConfig,
} from './season';

type HemisphereSettings = Pick<SeasonConfig, 'hemisphere' | 'hemisphereChanges'>;

/** Asks for a hemisphere, and which years of seasons it applies to. */
export class HemisphereModal extends Modal {
	private hemisphere: Hemisphere;
	private allYears = false;
	private year = moment().year() + 1;

	constructor(
		app: App,
		private readonly plugin: SeasonalNotesPlugin,
		private readonly onSave: (changes: HemisphereSettings) => Promise<void>,
	) {
		super(app);
		const current = hemisphereIn(this.year, plugin.settings);
		this.hemisphere = current === 'northern' ? 'southern' : 'northern';
	}

	onOpen(): void {
		this.setTitle('Change hemisphere');
		const { contentEl } = this;

		new Setting(contentEl).setName('Hemisphere').addDropdown((dropdown) =>
			dropdown
				.addOption('northern', 'Northern')
				.addOption('southern', 'Southern')
				.setValue(this.hemisphere)
				.onChange((value) => {
					this.hemisphere = value as Hemisphere;
					refresh();
				}),
		);

		new Setting(contentEl)
			.setName('Applies to')
			.setDesc('If you moved, start from a year. Earlier season notes keep their names and dates.')
			.addDropdown((dropdown) =>
				dropdown
					.addOption('year', 'Seasons from a year on')
					.addOption('all', 'All years')
					.onChange((value) => {
						this.allYears = value === 'all';
						yearSetting.settingEl.toggle(!this.allYears);
						refresh();
					}),
			);

		const yearSetting = new Setting(contentEl)
			.setName('First year')
			.setDesc('Names change with the first season that starts in this year.')
			.addText((text) => {
				text.inputEl.type = 'number';
				text.setValue(String(this.year)).onChange((value) => {
					this.year = Number(value);
					refresh();
				});
			});

		const summary = contentEl.createDiv({ cls: 'seasonal-notes-summary' });
		let saveButton: ButtonComponent | undefined;
		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) => {
				saveButton = button;
				button
					.setButtonText('Save')
					.setCta()
					.onClick(async () => {
						await this.onSave(this.result());
						this.close();
					});
			});

		const refresh = () => {
			summary.empty();
			const isValid = this.allYears || (Number.isInteger(this.year) && this.year >= 1000 && this.year <= 9999);
			saveButton?.setDisabled(!isValid);
			if (!isValid) {
				summary.createDiv({ text: 'Enter a four-digit year.', cls: 'seasonal-notes-warning' });
				return;
			}
			const config = { ...this.plugin.settings, ...this.result() };
			const year = this.allYears ? moment().year() : this.year;
			const winter = getSeasonForDate([year, 11, 25], config);
			summary.createDiv({ text: `December ${year} will be in ${winter?.name}.` });

			const affected = this.countAffected(config);
			if (affected > 0) {
				const text =
					affected === 1
						? '1 existing season note will stand for different dates. It won’t be renamed.'
						: `${affected} existing season notes will stand for different dates. They won’t be renamed.`;
				summary.createDiv({ text, cls: 'seasonal-notes-warning' });
			}
		};
		refresh();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private result(): HemisphereSettings {
		return changeHemisphere(
			this.plugin.settings,
			this.hemisphere,
			this.allYears ? null : this.year,
		);
	}

	private countAffected(config: SeasonConfig): number {
		const before = createSeasonParser(this.plugin.settings);
		const after = createSeasonParser(config);
		return this.app.vault.getMarkdownFiles().filter((file) => {
			const season = before(file.basename);
			return season && !season.start.isSame(after(file.basename)?.start);
		}).length;
	}
}
