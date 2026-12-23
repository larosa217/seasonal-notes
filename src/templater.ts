import type { App, TFile } from 'obsidian';

/**
 * The one part of Templater this plugin uses. It isn't an official API, so all
 * use of it stays in this file, and callers must cope with it being missing.
 */
interface Templater {
	create_new_note_from_template(
		template: TFile,
		folder: string,
		filename: string,
		openNewNote: boolean,
	): Promise<TFile | undefined>;
}

interface AppWithPlugins {
	plugins?: {
		plugins?: Record<string, { templater?: Partial<Templater> } | undefined>;
	};
}

/** Templater, if it is enabled and still has the function we need. */
export function getTemplater(app: App): Templater | null {
	const { plugins } = app as unknown as AppWithPlugins;
	const templater = plugins?.plugins?.['templater-obsidian']?.templater;
	return typeof templater?.create_new_note_from_template === 'function'
		? (templater as Templater)
		: null;
}
