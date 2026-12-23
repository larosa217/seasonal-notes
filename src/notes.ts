import { normalizePath, Notice, TFile, type App, type PaneType } from 'obsidian';
import { detectFromApp, resolveLocation } from './periodic';
import { fillPlaceholders } from './placeholders';
import { createSeasonParser, type Season } from './season';
import type { SeasonalNotesSettings } from './settings';
import { getTemplater } from './templater';

/** An expected problem, with a message to show to the user. */
class NoteError extends Error {}

/** Finds, creates and opens season notes. */
export class SeasonNotes {
	/** Notes being created, so a double click can't create one twice. */
	private readonly creating = new Map<string, Promise<TFile>>();

	constructor(
		private readonly app: App,
		private readonly getSettings: () => SeasonalNotesSettings,
	) {}

	/**
	 * Every existing season note by season name. The title is what counts, so
	 * notes outside the season folder are included, but the folder wins if two
	 * notes are for the same season.
	 */
	findAll(): Map<string, { season: Season; file: TFile }> {
		const parse = createSeasonParser(this.getSettings());
		const folder = this.folder();
		const isInFolder = (file: TFile) => folder === '' || file.path.startsWith(`${folder}/`);
		const found = new Map<string, { season: Season; file: TFile }>();
		for (const file of this.app.vault.getMarkdownFiles()) {
			const season = parse(file.basename);
			if (!season) continue;
			const other = found.get(season.name);
			if (!other || (isInFolder(file) && !isInFolder(other.file))) {
				found.set(season.name, { season, file });
			}
		}
		return found;
	}

	/** The season of the note in the active tab, if it is a season note. */
	activeSeason(): Season | null {
		const file = this.app.workspace.getActiveFile();
		if (file?.extension !== 'md') return null;
		return createSeasonParser(this.getSettings())(file.basename);
	}

	/** Opens a season's note, creating it first if it doesn't exist. */
	async open(season: Season, newLeaf: PaneType | boolean = false): Promise<void> {
		try {
			const file =
				this.findAll().get(season.name)?.file ?? (await this.createOnce(season));
			await this.app.workspace.getLeaf(newLeaf).openFile(file);
		} catch (error) {
			if (!(error instanceof NoteError)) console.error('Seasonal Notes:', error);
			const reason = error instanceof Error ? error.message : String(error);
			new Notice(`Couldn’t open ${season.name}. ${reason}`);
		}
	}

	private folder(): string {
		const folder = normalizePath(this.getSettings().folder);
		return folder === '/' ? '' : folder;
	}

	private createOnce(season: Season): Promise<TFile> {
		const pending = this.creating.get(season.name);
		if (pending) return pending;
		const creation = this.create(season).finally(() => this.creating.delete(season.name));
		this.creating.set(season.name, creation);
		return creation;
	}

	private async create(season: Season): Promise<TFile> {
		const { vault } = this.app;
		const folder = this.folder();
		const path = normalizePath(`${folder}/${season.name}.md`);

		// The file can be on disk before Obsidian has indexed it, for example
		// while syncing. Templater would then create "2026 Winter 1".
		if (await vault.adapter.exists(path)) {
			throw new NoteError('The file exists but Obsidian is still loading it. Try again in a moment.');
		}

		const template = this.template();
		if (folder && !vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
		if (!template) return vault.create(path, '');

		const templater = getTemplater(this.app);
		if (templater) {
			const file = await templater.create_new_note_from_template(
				template,
				folder || '/',
				season.name,
				false,
			);
			if (!file) throw new NoteError(`Templater couldn’t process ${template.path}.`);
			return file;
		}

		const content = await vault.cachedRead(template);
		if (content.includes('<%')) {
			new Notice(`${template.path} has Templater commands, but Templater isn’t available.`);
		}
		const monthly = resolveLocation(
			detectFromApp(this.app, 'monthly'),
			this.getSettings().overrides.monthly,
		);
		return vault.create(path, fillPlaceholders(content, season, monthly));
	}

	private template(): TFile | null {
		const { templatePath } = this.getSettings();
		if (!templatePath.trim()) return null;
		const path = normalizePath(templatePath);
		const file =
			this.app.vault.getAbstractFileByPath(path) ??
			this.app.vault.getAbstractFileByPath(`${path}.md`);
		if (!(file instanceof TFile)) {
			throw new NoteError(`The template ${path} doesn’t exist.`);
		}
		return file;
	}
}
