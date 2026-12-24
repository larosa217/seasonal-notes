import { Component, getFrontMatterInfo, parseYaml, TFile, type App } from 'obsidian';
import type SeasonalNotesPlugin from './main';
import { locateNotes, type NoteKind } from './periodic';
import {
	createSeasonFinder,
	readSeasons,
	writeSeasons,
	type Frontmatter,
	type SeasonFinder,
} from './season-property';
import { SettledQueue } from './settled';
import { isTemplaterBusy } from './templater';

/**
 * Files older than this when they appear weren't created just now. They came
 * from somewhere else, such as Sync filling a new device, and are left to the
 * backfill command, which asks first.
 */
const NEW_FILE_MS = 60 * 1000;

/** Finds the seasons of a note from its path, using the current settings. */
export function seasonFinder(plugin: SeasonalNotesPlugin): SeasonFinder {
	const config = plugin.seasonConfig();
	const locate = (kind: NoteKind) => locateNotes(plugin.app, kind, config.overrides);
	return createSeasonFinder(config, {
		daily: locate('daily'),
		weekly: locate('weekly'),
		monthly: locate('monthly'),
	});
}

/** The values of a note's `season` property, or null if it has none. */
export async function getStamp(app: App, file: TFile): Promise<string[] | null> {
	const cache = app.metadataCache.getFileCache(file);
	if (cache) return readSeasons(cache.frontmatter);
	// Obsidian is still indexing this note, so read the note itself.
	const { exists, frontmatter } = getFrontMatterInfo(await app.vault.cachedRead(file));
	if (!exists) return null;
	try {
		return readSeasons((parseYaml(frontmatter) ?? {}) as Frontmatter);
	} catch {
		return null;
	}
}

/** Writes a note's `season` property. Returns whether it changed the note. */
export async function stampNote(
	app: App,
	file: TFile,
	names: string[],
	replace: boolean,
): Promise<boolean> {
	let changed = false;
	// Checks the value again, because the note can change after it was looked at.
	await app.fileManager.processFrontMatter(file, (frontmatter: Frontmatter) => {
		changed = writeSeasons(frontmatter, names, replace);
	});
	return changed;
}

/** Adds the `season` property to new daily, weekly, monthly and season notes. */
export class SeasonStamper extends Component {
	private readonly queue = new SettledQueue<TFile>(
		(file) => isTemplaterBusy(this.plugin.app, file.path),
		(file) => void this.stamp(file),
	);

	constructor(private readonly plugin: SeasonalNotesPlugin) {
		super();
	}

	onload(): void {
		const { vault, workspace } = this.plugin.app;
		// Before the layout is ready, Obsidian sends "create" for every file.
		workspace.onLayoutReady(() => {
			this.registerEvent(
				vault.on('create', (file) => {
					if (file instanceof TFile && this.isNewNote(file)) this.queue.add(file);
				}),
			);
			this.registerEvent(
				vault.on('modify', (file) => {
					if (file instanceof TFile) this.queue.changed(file);
				}),
			);
			this.registerEvent(
				vault.on('delete', (file) => {
					if (file instanceof TFile) this.queue.remove(file);
				}),
			);
		});
	}

	onunload(): void {
		this.queue.clear();
	}

	private isNewNote(file: TFile): boolean {
		return (
			this.plugin.settings.stampNewNotes &&
			file.extension === 'md' &&
			Date.now() - file.stat.ctime < NEW_FILE_MS &&
			seasonFinder(this.plugin)(file.path) !== null
		);
	}

	private async stamp(file: TFile): Promise<void> {
		const { app, settings } = this.plugin;
		// The template may have moved the note, and settings can change meanwhile.
		const season = seasonFinder(this.plugin)(file.path);
		if (!season || !settings.stampNewNotes) return;
		try {
			if ((await getStamp(app, file)) !== null) return;
			await stampNote(app, file, season.names, false);
		} catch (error) {
			console.error(`Seasonal Notes: couldn’t add the season to ${file.path}.`, error);
		}
	}
}
