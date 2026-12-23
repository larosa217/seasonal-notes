import { normalizePath, Notice, TFile, type App } from 'obsidian';
import { getTemplater } from './templater';

/** An expected problem, with a message to show to the user. */
export class NoteError extends Error {}

/** Notes being created, so a double click can't create one twice. */
const creating = new Map<string, Promise<TFile>>();

/** Finds a template by path, with or without `.md`. Returns null for no path. */
function findTemplate(app: App, templatePath: string): TFile | null {
	if (!templatePath.trim()) return null;
	const path = normalizePath(templatePath);
	const file =
		app.vault.getAbstractFileByPath(path) ?? app.vault.getAbstractFileByPath(`${path}.md`);
	if (!(file instanceof TFile)) throw new NoteError(`The template ${path} doesn’t exist.`);
	return file;
}

/**
 * Creates a note from a template, and never overwrites one. Templater processes
 * the template if it's available.
 *
 * @param fill Replaces simple placeholders, for when Templater isn't available.
 */
export function createNote(
	app: App,
	path: string,
	templatePath: string,
	fill: (template: string) => string,
): Promise<TFile> {
	const pending = creating.get(path);
	if (pending) return pending;
	const creation = create(app, path, templatePath, fill).finally(() => creating.delete(path));
	creating.set(path, creation);
	return creation;
}

async function create(
	app: App,
	path: string,
	templatePath: string,
	fill: (template: string) => string,
): Promise<TFile> {
	const { vault } = app;
	// The file can be on disk before Obsidian has indexed it, for example
	// while syncing. Templater would then create "2026 Winter 1".
	if (await vault.adapter.exists(path)) {
		throw new NoteError('The file exists but Obsidian is still loading it. Try again in a moment.');
	}

	const template = findTemplate(app, templatePath);
	const slash = path.lastIndexOf('/');
	const folder = path.slice(0, Math.max(slash, 0));
	if (folder && !vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
	if (!template) return vault.create(path, '');

	const templater = getTemplater(app);
	if (templater) {
		const name = path.slice(slash + 1).replace(/\.md$/, '');
		const file = await templater.create_new_note_from_template(template, folder || '/', name, false);
		if (!file) throw new NoteError(`Templater couldn’t process ${template.path}.`);
		return file;
	}

	const content = await vault.cachedRead(template);
	if (content.includes('<%')) {
		new Notice(`${template.path} has Templater commands, but Templater isn’t available.`);
	}
	return vault.create(path, fill(content));
}

/** Tells the user why a note couldn't be opened. */
export function showOpenError(name: string, error: unknown): void {
	if (!(error instanceof NoteError)) console.error('Seasonal Notes:', error);
	const reason = error instanceof Error ? error.message : String(error);
	new Notice(`Couldn’t open ${name}. ${reason}`);
}
