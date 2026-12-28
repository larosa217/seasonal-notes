import { normalizePath, TFile, type App, type PaneType } from 'obsidian';
import type { Moment } from 'moment';
import { createNote, showOpenError } from './create';
import { moment } from './moment';
import {
	detectFromApp,
	locateNotes,
	type DetectedKind,
	type LocationOverrides,
	type NoteLocation,
	type PeriodKind,
} from './periodic';
import { periodPaths, startOfPeriod, stepPeriod } from './periods';
import {
	fillDatePlaceholders,
	fillNeighborPlaceholders,
	fillWeekdayPlaceholders,
} from './placeholders';
import { dateFromPath } from './season-property';

/** Commands that open today's note, creating it from that plugin's template. */
const OPEN_TODAY_COMMANDS: Record<string, string> = {
	'Periodic Notes': 'periodic-notes:open-daily-note',
	'Daily notes': 'daily-notes',
};

interface AppWithCommands {
	commands?: { executeCommandById?(id: string): boolean };
}

export interface FoundNote {
	/** Where the note is, or where a new one belongs. */
	path: string;
	file: TFile | null;
}

/** Looks for the note of a day or a longer period that starts on this date. */
export function findNote(
	app: App,
	location: NoteLocation,
	kind: DetectedKind,
	start: Moment,
): FoundNote {
	const paths = periodPaths(start, kind, location).map((path) => normalizePath(path));
	for (const path of paths) {
		const file = app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) return { path, file };
	}
	return { path: paths[0] ?? '', file: null };
}

/** Today's daily note: where it belongs, and the file if it exists. */
export function findToday(app: App, overrides: LocationOverrides): FoundNote {
	return findNote(app, locateNotes(app, 'daily', overrides), 'daily', moment());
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

/**
 * Opens the note of a day or a longer period, creating it from the detected
 * template if needed. The date can be in the past or the future.
 */
export async function openNote(
	app: App,
	overrides: LocationOverrides,
	kind: DetectedKind,
	start: Moment,
	newLeaf: PaneType | boolean,
): Promise<void> {
	const location = locateNotes(app, kind, overrides);
	const { path, file } = findNote(app, location, kind, start);
	const title = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
	try {
		const { template } = detectFromApp(app, kind);
		const note =
			file ??
			(await createNote(app, path, template, (content) => {
				const filled = fillDatePlaceholders(content, title, start);
				if (kind === 'daily') return fillNeighborPlaceholders(filled, start, location.format);
				return kind === 'weekly' ? fillWeekdayPlaceholders(filled, start) : filled;
			}));
		await app.workspace.getLeaf(newLeaf).openFile(note);
	} catch (error) {
		showOpenError(title, error);
	}
}

/** A month's note: where it belongs, and the file if it exists. */
export function findMonth(
	app: App,
	overrides: LocationOverrides,
	month: Moment,
): FoundNote {
	return findNote(app, locateNotes(app, 'monthly', overrides), 'monthly', month);
}

/** Opens a month's note, creating it if needed. */
export function openMonth(
	app: App,
	overrides: LocationOverrides,
	month: Moment,
	newLeaf: PaneType | boolean,
): Promise<void> {
	return openNote(app, overrides, 'monthly', month, newLeaf);
}

/**
 * Opens the note before (-1) or after (1) the open note of this kind, or before
 * or after the current period if none is open. Creates it if needed.
 */
export function openAdjacent(
	app: App,
	overrides: LocationOverrides,
	kind: PeriodKind,
	step: -1 | 1,
): Promise<void> {
	const location = locateNotes(app, kind, overrides);
	const active = app.workspace.getActiveFile();
	const open = active && dateFromPath(active.path, location, kind);
	const start = open ?? startOfPeriod(moment(), kind, location.format);
	return openNote(app, overrides, kind, stepPeriod(start, kind, step), false);
}
