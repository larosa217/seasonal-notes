import { normalizePath, TFile, type App, type PaneType } from 'obsidian';
import type { Moment } from 'moment';
import { createNote, showOpenError } from './create';
import { moment } from './moment';
import {
	detectFromApp,
	locateNotes,
	resolveLocation,
	type LocationOverrides,
} from './periodic';
import { fillDatePlaceholders } from './placeholders';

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
		const created = await createNote(app, path, '', (template) => template);
		await app.workspace.getLeaf(newLeaf).openFile(created);
	} catch (error) {
		showOpenError('today’s note', error);
	}
}

/** A month's note: where it belongs, and the file if it exists. */
export function findMonth(
	app: App,
	overrides: LocationOverrides,
	month: Moment,
): { path: string; file: TFile | null } {
	const { format, folder } = locateNotes(app, 'monthly', overrides);
	const path = normalizePath(`${folder}/${month.format(format)}.md`);
	const file = app.vault.getAbstractFileByPath(path);
	return { path, file: file instanceof TFile ? file : null };
}

/** Opens a month's note, creating it from the detected monthly template if needed. */
export async function openMonth(
	app: App,
	overrides: LocationOverrides,
	month: Moment,
	newLeaf: PaneType | boolean,
): Promise<void> {
	try {
		const { path, file } = findMonth(app, overrides, month);
		const title = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
		const { template } = detectFromApp(app, 'monthly');
		const note =
			file ??
			(await createNote(app, path, template, (content) =>
				fillDatePlaceholders(content, title, month),
			));
		await app.workspace.getLeaf(newLeaf).openFile(note);
	} catch (error) {
		showOpenError(month.format('MMMM YYYY'), error);
	}
}
