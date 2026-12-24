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
		plugins?: Record<
			string,
			| { templater?: Partial<Templater>; settings?: { templates_folder?: unknown } }
			| undefined
		>;
	};
}

function findPlugin(app: App) {
	const { plugins } = app as unknown as AppWithPlugins;
	return plugins?.plugins?.['templater-obsidian'];
}

function findTemplater(app: App): Partial<Templater> | undefined {
	return findPlugin(app)?.templater;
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

/** Templater's template folder setting, which can be anything. Only read, never changed. */
export function getTemplaterFolder(app: App): unknown {
	return findPlugin(app)?.settings?.templates_folder;
}

/**
 * Creates a file without Templater running the commands in it, which it can do
 * to any new file. It skips files it believes it is already working on, and
 * checks 300 ms after a file is created.
 */
export async function keepFromTemplater<T>(
	app: App,
	path: string,
	create: () => Promise<T>,
): Promise<T> {
	const pending: unknown = findTemplater(app)?.files_with_pending_templates;
	if (!(pending instanceof Set)) return create();
	pending.add(path);
	try {
		return await create();
	} finally {
		window.setTimeout(() => pending.delete(path), 2000);
	}
}
