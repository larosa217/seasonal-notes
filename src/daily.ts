import { moment, normalizePath, Notice, TFile, type App, type PaneType } from 'obsidian';
import { detectFromApp, resolveLocation, type LocationOverrides } from './periodic';

/** Commands that open today's note, creating it from that plugin's template. */
const OPEN_TODAY_COMMANDS: Record<string, string> = {
	'Periodic Notes': 'periodic-notes:open-daily-note',
	'Daily notes': 'daily-notes',
};

interface AppWithCommands {
	commands?: { executeCommandById?(id: string): boolean };
}

/** Today's daily note: where it belongs, and the file if it exists. */
export function findToday(
	app: App,
	overrides: LocationOverrides,
): { path: string; file: TFile | null } {
	const { format, folder } = resolveLocation(detectFromApp(app, 'daily'), overrides.daily);
	const path = normalizePath(`${folder}/${moment().format(format)}.md`);
	const file = app.vault.getAbstractFileByPath(path);
	return { path, file: file instanceof TFile ? file : null };
}

/** Opens today's daily note. If it doesn't exist, the plugin that owns it creates it. */
export async function openToday(
	app: App,
	overrides: LocationOverrides,
	newLeaf: PaneType | boolean,
): Promise<void> {
	const { path, file } = findToday(app, overrides);
	if (file) {
		await app.workspace.getLeaf(newLeaf).openFile(file);
		return;
	}

	// The other plugin only creates the right note if it agrees where that is.
	const detected = detectFromApp(app, 'daily');
	const detectedPath = normalizePath(`${detected.folder}/${moment().format(detected.format)}.md`);
	const command = OPEN_TODAY_COMMANDS[detected.source ?? ''];
	const { commands } = app as unknown as AppWithCommands;
	if (command && path === detectedPath && commands?.executeCommandById?.(command)) return;

	try {
		const folder = path.split('/').slice(0, -1).join('/');
		if (folder && !app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
		await app.workspace.getLeaf(newLeaf).openFile(await app.vault.create(path, ''));
	} catch (error) {
		new Notice(`Couldn’t open today’s note. ${error instanceof Error ? error.message : String(error)}`);
	}
}
