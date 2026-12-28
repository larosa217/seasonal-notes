/**
 * Where daily, weekly and monthly notes live: detected from other plugins' settings,
 * unless overridden in this plugin's settings. Nothing here changes those
 * settings.
 */
import type { Moment } from 'moment';
import type { App } from 'obsidian';

export const NOTE_KINDS = ['daily', 'weekly', 'monthly'] as const;

export type NoteKind = (typeof NOTE_KINDS)[number];

/** Notes with commands for the previous and next one. */
export const PERIOD_KINDS = ['weekly', 'monthly', 'yearly'] as const;

export type PeriodKind = (typeof PERIOD_KINDS)[number];

/** Yearly notes are only detected. They have no settings here and no season property. */
export type DetectedKind = NoteKind | PeriodKind;

export interface NoteLocation {
	/** A moment format. It can include folders, like `YYYY/MM/YYYY-MM-DD`. */
	format: string;
	/** Empty means the vault's root. */
	folder: string;
}

export interface DetectedLocation extends NoteLocation {
	/** The template that plugin uses for these notes. Empty means none. */
	template: string;
	/** The plugin the settings came from, or null for the built-in defaults. */
	source: string | null;
}

/** An empty value means "use what was detected". A folder of `/` is the root. */
export type LocationOverrides = Record<NoteKind, NoteLocation>;

const DEFAULT_FORMATS: Record<DetectedKind, string> = {
	daily: 'YYYY-MM-DD',
	weekly: 'gggg-[W]ww',
	monthly: 'YYYY-MM',
	yearly: 'YYYY',
};

/** What the 1.0 betas of Periodic Notes call each kind of note. */
const CALENDAR_SET_KEYS: Record<DetectedKind, string> = {
	daily: 'day',
	weekly: 'week',
	monthly: 'month',
	yearly: 'year',
};

function asRecord(value: unknown): Record<string, unknown> {
	return typeof value === 'object' && value !== null
		? (value as Record<string, unknown>)
		: {};
}

function asText(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

export function cleanFolder(folder: string): string {
	return folder.trim().replace(/^\/+|\/+$/g, '');
}

/** Periodic Notes' settings for one kind of note, from either of its layouts. */
function periodicNotesEntry(settings: unknown, kind: DetectedKind): Record<string, unknown> {
	const all = asRecord(settings);
	if (!Array.isArray(all.calendarSets)) return asRecord(all[kind]);
	// The 1.0 betas group settings into calendar sets.
	const sets = all.calendarSets.map(asRecord);
	const active = sets.find((set) => set.id === all.activeCalendarSet) ?? sets[0];
	return asRecord(active?.[CALENDAR_SET_KEYS[kind]]);
}

/**
 * Works out a note location from raw plugin settings, which can be anything.
 * Pass undefined for a plugin that isn't enabled.
 */
export function detectLocation(
	kind: DetectedKind,
	periodicNotes: unknown,
	coreDailyNotes: unknown,
): DetectedLocation {
	const toLocation = (entry: Record<string, unknown>, source: string | null) => ({
		format: asText(entry.format) || DEFAULT_FORMATS[kind],
		folder: cleanFolder(asText(entry.folder)),
		// The 1.0 betas call it templatePath.
		template: asText(entry.template) || asText(entry.templatePath),
		source,
	});
	const entry = periodicNotesEntry(periodicNotes, kind);
	if (entry.enabled === true) return toLocation(entry, 'Periodic Notes');
	if (kind === 'daily' && coreDailyNotes !== undefined) {
		return toLocation(asRecord(coreDailyNotes), 'Daily notes');
	}
	return toLocation({}, null);
}

/** Applies the overrides on top of what was detected. */
export function resolveLocation(detected: NoteLocation, override: NoteLocation): NoteLocation {
	return {
		format: override.format.trim() || detected.format,
		folder: override.folder.trim() ? cleanFolder(override.folder) : detected.folder,
	};
}

/** The link to a monthly note: its name, or its full path if the name has no year. */
export function monthlyLink(month: Moment, { format, folder }: NoteLocation): string {
	const path = month.format(format);
	const name = path.split('/').pop() ?? path;
	if (name.includes(month.format('YYYY'))) return name;
	return folder ? `${folder}/${path}` : path;
}

interface AppInternals {
	plugins?: { plugins?: Record<string, { settings?: unknown } | undefined> };
	internalPlugins?: {
		getPluginById?(
			id: string,
		): { enabled?: boolean; instance?: { options?: unknown } } | null | undefined;
	};
}

/** The 1.0 betas of Periodic Notes keep their settings in a Svelte store. */
function readStore(settings: unknown): unknown {
	if (typeof asRecord(settings).subscribe !== 'function') return settings;
	const store = settings as {
		subscribe(run: (value: unknown) => void): (() => void) | undefined;
	};
	let value: unknown;
	const stop = store.subscribe((current) => (value = current));
	stop?.();
	return value;
}

/** Reads the current settings of Periodic Notes and the core Daily notes plugin. */
export function detectFromApp(app: App, kind: DetectedKind): DetectedLocation {
	const { plugins, internalPlugins } = app as unknown as AppInternals;
	const core = internalPlugins?.getPluginById?.('daily-notes');
	return detectLocation(
		kind,
		readStore(plugins?.plugins?.['periodic-notes']?.settings),
		core?.enabled ? (core.instance?.options ?? {}) : undefined,
	);
}

/** Where one kind of note lives, after applying the overrides. */
export function locateNotes(
	app: App,
	kind: DetectedKind,
	overrides: LocationOverrides,
): NoteLocation {
	const detected = detectFromApp(app, kind);
	return kind === 'yearly' ? detected : resolveLocation(detected, overrides[kind]);
}

/** Whether a kind of note is set up, so that its location isn't just a guess. */
export function isSetUp(app: App, kind: PeriodKind, overrides: LocationOverrides): boolean {
	if (detectFromApp(app, kind).source !== null) return true;
	if (kind === 'yearly') return false;
	const { format, folder } = overrides[kind];
	return format.trim() !== '' || folder.trim() !== '';
}
