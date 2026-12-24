import { normalizePath, TFolder, type App, type TFile } from 'obsidian';
import plainTemplate from '../templates/Seasonal Note (without Templater).md';
import templaterTemplate from '../templates/Seasonal Note.md';
import { getTemplater, getTemplaterFolder, keepFromTemplater } from './templater';

interface AppInternals {
	internalPlugins?: {
		getPluginById?(
			id: string,
		): { enabled?: boolean; instance?: { options?: { folder?: unknown } } } | null | undefined;
	};
}

/** The folder other templates are in, or the vault's root if that isn't known. */
function findTemplateFolder(app: App): string {
	const core = (app as unknown as AppInternals).internalPlugins?.getPluginById?.('templates');
	const coreFolder = core?.enabled ? core.instance?.options?.folder : undefined;
	for (const folder of [getTemplaterFolder(app), coreFolder]) {
		if (typeof folder !== 'string' || !folder.trim()) continue;
		const path = normalizePath(folder);
		if (path !== '/' && app.vault.getAbstractFileByPath(path) instanceof TFolder) return path;
	}
	return '';
}

/**
 * Creates a season template, written for Templater if it's available. Never
 * overwrites a note: if the name is taken, it adds a number.
 */
export async function createStarterTemplate(app: App): Promise<TFile> {
	const folder = findTemplateFolder(app);
	const base = folder ? `${folder}/Seasonal Note` : 'Seasonal Note';
	let path = `${base}.md`;
	for (let number = 1; await app.vault.adapter.exists(path); number++) {
		path = `${base} ${number}.md`;
	}
	if (!getTemplater(app)) return app.vault.create(path, plainTemplate);
	return keepFromTemplater(app, path, () => app.vault.create(path, templaterTemplate));
}
