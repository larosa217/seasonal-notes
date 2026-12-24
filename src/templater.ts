import type { App, TFile } from 'obsidian';

/**
 * The parts of Templater this plugin uses. They aren't an official API, so all
 * use of them stays in this file, and callers must cope with them being missing.
 */
interface Templater {
	create_new_note_from_template(
		template: TFile,
		folder: string,
		filename: string,
		openNewNote: boolean,
	): Promise<TFile | undefined>;
	/** Paths of the files it is processing now. */
	files_with_pending_templates: Set<string>;
}

interface AppWithPlugins {
	plugins?: {
		plugins?: Record<string, { templater?: Partial<Templater> } | undefined>;
	};
}

function findTemplater(app: App): Partial<Templater> | undefined {
	const { plugins } = app as unknown as AppWithPlugins;
	return plugins?.plugins?.['templater-obsidian']?.templater;
}

/** Templater, if it is enabled and still has the function we need. */
export function getTemplater(app: App): Templater | null {
	const templater = findTemplater(app);
	return typeof templater?.create_new_note_from_template === 'function'
		? (templater as Templater)
		: null;
}

/** Whether Templater is still working on a file. It starts 300 ms after creation. */
export function isTemplaterBusy(app: App, path: string): boolean {
	const pending: unknown = findTemplater(app)?.files_with_pending_templates;
	return pending instanceof Set && pending.has(path);
}
