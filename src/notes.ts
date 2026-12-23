import { normalizePath, type App, type PaneType, type TFile } from 'obsidian';
import { createNote, showOpenError } from './create';
import { fillPlaceholders } from './placeholders';
import { createSeasonParser, type Season } from './season';
import type { SeasonalNotesSettings } from './settings';

/** Finds, creates and opens season notes. */
export class SeasonNotes {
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
				this.findAll().get(season.name)?.file ?? (await this.create(season));
			await this.app.workspace.getLeaf(newLeaf).openFile(file);
		} catch (error) {
			showOpenError(season.name, error);
		}
	}

	private folder(): string {
		const folder = normalizePath(this.getSettings().folder);
		return folder === '/' ? '' : folder;
	}

	private create(season: Season): Promise<TFile> {
		const path = normalizePath(`${this.folder()}/${season.name}.md`);
		return createNote(this.app, path, this.getSettings().templatePath, (template) =>
			fillPlaceholders(template, season),
		);
	}
}
