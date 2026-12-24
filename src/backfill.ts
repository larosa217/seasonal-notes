import { Modal, Notice, ProgressBarComponent, Setting, type App, type TFile } from 'obsidian';
import type SeasonalNotesPlugin from './main';
import { locateNotes, NOTE_KINDS } from './periodic';
import { isSameSeasons, type NoteSeason } from './season-property';
import { getStamp, seasonFinder, stampNote } from './stamp';

interface NoteToStamp extends NoteSeason {
	file: TFile;
	/** The values the note has now, or null if it has none. */
	current: string[] | null;
}

interface BackfillPlan {
	missing: NoteToStamp[];
	different: NoteToStamp[];
	matching: NoteToStamp[];
}

/** Every daily, weekly, monthly and season note, sorted by what its property says now. */
async function planBackfill(plugin: SeasonalNotesPlugin): Promise<BackfillPlan> {
	const findSeason = seasonFinder(plugin);
	const plan: BackfillPlan = { missing: [], different: [], matching: [] };
	for (const file of plugin.app.vault.getMarkdownFiles()) {
		const season = findSeason(file.path);
		if (!season) continue;
		const current = await getStamp(plugin.app, file);
		const isSame = current !== null && isSameSeasons(current, season.names);
		const group = current === null ? 'missing' : isSame ? 'matching' : 'different';
		plan[group].push({ ...season, file, current });
	}
	plan.different.sort((a, b) => a.file.path.localeCompare(b.file.path));
	return plan;
}

function count(amount: number, noun: string): string {
	return `${amount.toLocaleString()} ${noun}${amount === 1 ? '' : 's'}`;
}

/** For example "195 notes (175 weekly, 17 monthly, 3 season)". */
function describe(notes: NoteToStamp[]): string {
	const total = count(notes.length, 'note');
	const types = [...NOTE_KINDS, 'season' as const]
		.map((type) => ({ type, amount: notes.filter((note) => note.type === type).length }))
		.filter(({ amount }) => amount > 0)
		.map(({ type, amount }) => `${amount.toLocaleString()} ${type}`);
	return types.length > 0 ? `${total} (${types.join(', ')})` : total;
}

/** Shows what adding the season property would change, asks, and then does it. */
export class BackfillModal extends Modal {
	private isOpen = false;
	private isRunning = false;

	constructor(
		app: App,
		private readonly plugin: SeasonalNotesPlugin,
	) {
		super(app);
	}

	async onOpen(): Promise<void> {
		this.isOpen = true;
		this.setTitle('Add season to existing notes');
		const plan = await planBackfill(this.plugin);
		if (this.isOpen) this.showPreview(plan);
	}

	/** Closing the window also stops the work, after the current note. */
	onClose(): void {
		this.isOpen = false;
		this.contentEl.empty();
	}

	private showPreview({ missing, different, matching }: BackfillPlan): void {
		const { contentEl } = this;
		const all = [...missing, ...different, ...matching];
		if (!all.some((note) => note.type === 'daily')) {
			const { format, folder } = locateNotes(this.app, 'daily', this.plugin.settings.overrides);
			contentEl.createEl('p', {
				text: `No daily notes were found for ${format} in ${folder || 'the vault root'}. You can change this in the settings.`,
				cls: 'seasonal-notes-warning',
			});
		}

		const list = contentEl.createEl('ul');
		list.createEl('li', { text: `Without a season: ${describe(missing)}` });
		list.createEl('li', { text: `Already correct: ${describe(matching)}` });
		list.createEl('li', { text: `With a different value: ${describe(different)}` });

		let replace = false;
		if (different.length > 0) {
			const details = contentEl.createEl('details', { cls: 'seasonal-notes-differences' });
			details.createEl('summary', { text: 'Show different values' });
			const rows = details.createEl('ul');
			for (const { file, current, names } of different) {
				rows.createEl('li', { text: `${file.basename}: ${current?.join(', ')} → ${names.join(', ')}` });
			}
			new Setting(contentEl)
				.setName('Also update notes with a different value')
				.setDesc('For example, after changing the name format, season dates or hemisphere.')
				.addToggle((toggle) =>
					toggle.setValue(false).onChange((value) => {
						replace = value;
						refresh();
					}),
				);
		}

		const summary = contentEl.createDiv({ cls: 'seasonal-notes-summary' });
		const buttons = new Setting(contentEl);
		const refresh = () => {
			const notes = replace ? [...missing, ...different] : missing;
			summary.setText(
				notes.length === 0
					? 'There is nothing to change.'
					: 'Only the season property changes. The notes will get a new modified date.',
			);
			buttons.clear();
			buttons.addButton((button) =>
				button
					.setButtonText(notes.length === 0 ? 'Close' : 'Cancel')
					.onClick(() => this.close()),
			);
			if (notes.length === 0) return;
			buttons.addButton((button) =>
				button
					.setButtonText(`Update ${count(notes.length, 'note')}`)
					.setCta()
					.onClick(() => void this.run(notes, replace)),
			);
		};
		refresh();
	}

	private async run(notes: NoteToStamp[], replace: boolean): Promise<void> {
		if (this.isRunning) return;
		this.isRunning = true;
		const { contentEl } = this;
		contentEl.empty();
		const status = contentEl.createEl('p');
		const bar = new ProgressBarComponent(contentEl);
		new Setting(contentEl).addButton((button) =>
			button.setButtonText('Stop').onClick(() => this.close()),
		);

		let done = 0;
		let updated = 0;
		const failed: string[] = [];
		// Waiting for each file keeps the app responsive. Don't add timers here: they
		// slow to a crawl while the window is hidden.
		for (const { file, names } of notes) {
			if (!this.isOpen) break;
			try {
				if (await stampNote(this.app, file, names, replace)) updated++;
			} catch (error) {
				failed.push(file.path);
				console.error(`Seasonal Notes: couldn’t update ${file.path}.`, error);
			}
			done++;
			status.setText(`${done.toLocaleString()} of ${count(notes.length, 'note')}`);
			bar.setValue((done / notes.length) * 100);
		}

		const stopped = done < notes.length ? 'Stopped. ' : '';
		const result = `${stopped}Updated ${count(updated, 'note')}.`;
		if (this.isOpen && failed.length > 0) {
			this.showFailures(result, failed);
			return;
		}
		new Notice(failed.length > 0 ? `${result} Couldn’t update ${failed.length}.` : result);
		this.close();
	}

	private showFailures(result: string, failed: string[]): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('p', { text: result });
		contentEl.createEl('p', {
			text: `Couldn’t update ${count(failed.length, 'note')}. Check that the properties at the top are valid:`,
			cls: 'seasonal-notes-warning',
		});
		const rows = contentEl.createEl('ul');
		for (const path of failed) rows.createEl('li', { text: path });
		new Setting(contentEl).addButton((button) =>
			button.setButtonText('Close').onClick(() => this.close()),
		);
	}
}
