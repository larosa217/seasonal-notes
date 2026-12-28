/*
 * The calendar in the Now panel. Its layout and behavior are adapted from Liam
 * Cain's Calendar. His copyright and license are in calendar.ts.
 */
import {
	Component,
	debounce,
	Keymap,
	Menu,
	Modal,
	setIcon,
	TFile,
	type App,
	type HoverParent,
	type HoverPopover,
} from 'obsidian';
import type { Moment } from 'moment';
import { getCalendarWeeks, getNoteStats, getWordDots, type NoteStats } from './calendar';
import { WEEK_DAYS, type CalendarOptions } from './calendar-options';
import type SeasonalNotesPlugin from './main';
import { moment } from './moment';
import { closeSidebarsOnPhone } from './now-view';
import { locateNotes, type NoteLocation } from './periodic';
import { findNote, openNote } from './periodic-open';

const CALENDAR_ID = 'seasonal-notes:calendar';
const HOVER_SOURCE = 'seasonal-notes';

type CellKind = 'daily' | 'weekly';

/** A day or a week number in the calendar. */
interface Cell {
	kind: CellKind;
	start: Moment;
	el: HTMLElement;
	dotsEl: HTMLElement;
	file: TFile | null;
}

/** Adds the calendar to the Now panel while its setting is on. */
export class CalendarSection {
	/** The month being viewed, kept while the panel redraws. Null follows today. */
	month: Moment | null = null;
	/** What was last read from each note, so only changed notes are read again. */
	readonly stats = new WeakMap<TFile, NoteStats & { mtime: number }>();
	private remove: (() => void) | null = null;

	constructor(private readonly plugin: SeasonalNotesPlugin) {
		plugin.registerHoverLinkSource(HOVER_SOURCE, {
			display: plugin.manifest.name,
			defaultMod: true,
		});
	}

	/** Adds or removes the section, to match the setting. */
	sync(): void {
		const { showCalendar } = this.plugin.settings;
		if (showCalendar && !this.remove) {
			this.remove = this.plugin.nowSections.register({
				id: CALENDAR_ID,
				order: 30,
				render: (container, { date, component }) => {
					component.addChild(new CalendarGrid(this.plugin, this, container, date));
				},
			});
		} else if (!showCalendar && this.remove) {
			this.remove();
			this.remove = null;
		}
	}
}

class CalendarGrid extends Component implements HoverParent {
	hoverPopover: HoverPopover | null = null;
	private readonly app: App;
	private readonly options: CalendarOptions;
	private readonly locale: string;
	private readonly titleEl: HTMLElement;
	private readonly tableEl: HTMLTableElement;
	private cells: Cell[] = [];
	private isClosed = false;

	constructor(
		private readonly plugin: SeasonalNotesPlugin,
		private readonly state: CalendarSection,
		container: HTMLElement,
		private readonly today: Moment,
	) {
		super();
		this.app = plugin.app;
		this.options = plugin.settings.calendar;
		// Only for the calendar's own text. Changing moment's locale would rename
		// weekly notes and change the dates in other plugins.
		this.locale = this.options.locale || moment.locale();
		const root = container.createDiv({ cls: 'seasonal-notes-calendar' });
		root.dataset.colors = this.options.colors;
		const nav = root.createDiv({ cls: 'seasonal-notes-calendar-nav' });
		this.titleEl = nav.createDiv({ cls: 'seasonal-notes-calendar-month' });
		makeButton(this.titleEl, () => this.show(this.today));
		this.addArrow(nav, 'chevron-left', 'Previous month', -1);
		const reset = nav.createDiv({
			cls: 'seasonal-notes-calendar-reset',
			// "Today" in the user's language, from "Today at 2:30 PM".
			text: moment().locale(this.locale).calendar().split(/\d|\s/)[0] ?? '',
		});
		makeButton(reset, () => this.show(this.today));
		this.addArrow(nav, 'chevron-right', 'Next month', 1);
		this.tableEl = root.createEl('table');
	}

	onload(): void {
		this.show(this.state.month ?? this.today);
		// Before the layout is ready, Obsidian sends "create" for every file.
		this.app.workspace.onLayoutReady(() => {
			if (!this.isClosed) this.listen();
		});
	}

	onunload(): void {
		this.isClosed = true;
	}

	private listen(): void {
		const { vault, workspace } = this.app;
		const onFiles = debounce(() => this.update(), 300, true);
		// Waits for a pause in typing.
		const onEdit = debounce(() => this.update(), 1000, true);
		this.register(() => {
			onFiles.cancel();
			onEdit.cancel();
		});
		this.registerEvent(vault.on('create', onFiles));
		this.registerEvent(vault.on('delete', onFiles));
		this.registerEvent(vault.on('rename', onFiles));
		this.registerEvent(
			vault.on('modify', (file) => {
				if (this.cells.some((cell) => cell.file === file)) onEdit();
			}),
		);
		this.registerEvent(workspace.on('file-open', () => this.updateActive()));
		this.update();
	}

	private addArrow(nav: HTMLElement, icon: string, label: string, step: -1 | 1): void {
		const arrow = nav.createDiv({
			cls: 'seasonal-notes-calendar-arrow',
			attr: { 'aria-label': label },
		});
		setIcon(arrow, icon);
		makeButton(arrow, () => {
			this.show((this.state.month ?? this.today).clone().add(step, 'month'));
		});
	}

	/** Draws a month. */
	private show(month: Moment): void {
		this.state.month = month.isSame(this.today, 'month') ? null : month.clone().startOf('month');
		this.titleEl.empty();
		this.titleEl.createSpan({ text: this.format(month, 'MMM') });
		this.titleEl.appendText(' ');
		this.titleEl.createSpan({
			text: this.format(month, 'YYYY'),
			cls: 'seasonal-notes-calendar-year',
		});

		this.cells = [];
		this.tableEl.empty();
		const { showWeekNumbers, weekStart } = this.options;
		const locale = moment.localeData(this.locale);
		const firstDay =
			weekStart === 'locale' ? locale.firstDayOfWeek() : WEEK_DAYS.indexOf(weekStart);
		const names = locale.weekdaysShort();
		const head = this.tableEl.createTHead().insertRow();
		if (showWeekNumbers) head.createEl('th', { text: 'W' });
		for (const name of [...names.slice(firstDay), ...names.slice(0, firstDay)]) {
			head.createEl('th', { text: name });
		}

		const body = this.tableEl.createTBody();
		for (const week of getCalendarWeeks(month, this.locate('weekly').format, firstDay)) {
			const row = body.insertRow();
			if (showWeekNumbers) this.addCell(row, 'weekly', week.start, String(week.number));
			for (const day of week.days) {
				const el = this.addCell(row, 'daily', day, this.format(day, 'D'));
				el.toggleClass('is-other-month', !day.isSame(month, 'month'));
				if (day.isSame(this.today, 'day')) {
					el.addClass('is-today');
					el.setAttribute('aria-current', 'date');
				}
			}
		}
		this.update();
	}

	/** Formats a date in the calendar's language. */
	private format(date: Moment, format: string): string {
		return date.clone().locale(this.locale).format(format);
	}

	private addCell(row: HTMLElement, kind: CellKind, start: Moment, text: string): HTMLElement {
		const td = row.createEl('td');
		td.toggleClass('seasonal-notes-calendar-week', kind === 'weekly');
		const el = td.createDiv({
			cls: `seasonal-notes-calendar-cell mod-${kind}`,
			text,
		});
		const dotsEl = el.createDiv({ cls: 'seasonal-notes-calendar-dots' });
		const cell: Cell = { kind, start, el, dotsEl, file: null };
		this.cells.push(cell);
		makeButton(el, (event) => void this.open(cell, Keymap.isModifier(event, 'Mod')));
		el.addEventListener('contextmenu', (event) => this.showMenu(cell, event));
		el.addEventListener('mouseover', (event) => {
			if (!cell.file) return;
			this.app.workspace.trigger('hover-link', {
				event,
				source: HOVER_SOURCE,
				hoverParent: this,
				targetEl: el,
				linktext: cell.file.path,
				sourcePath: cell.file.path,
			});
		});
		return el;
	}

	private locate(kind: CellKind): NoteLocation {
		return locateNotes(this.app, kind, this.plugin.settings.overrides);
	}

	/** Looks for the visible notes again, without drawing the month again. */
	private update(): void {
		const locations = { daily: this.locate('daily'), weekly: this.locate('weekly') };
		for (const cell of this.cells) {
			cell.file = findNote(this.app, locations[cell.kind], cell.kind, cell.start).file;
			void this.updateDots(cell);
		}
		this.updateActive();
	}

	private updateActive(): void {
		const active = this.app.workspace.getActiveFile();
		for (const { el, file } of this.cells) {
			el.toggleClass('is-active', file !== null && file === active);
		}
	}

	private async updateDots(cell: Cell): Promise<void> {
		const { file, dotsEl } = cell;
		if (!file) {
			dotsEl.empty();
			return;
		}
		const { mtime } = file.stat;
		let stats = this.state.stats.get(file);
		if (stats?.mtime !== mtime) {
			try {
				stats = { ...getNoteStats(await this.app.vault.cachedRead(file)), mtime };
			} catch {
				// Deleted while it was being read. The delete event updates the cell.
				return;
			}
			this.state.stats.set(file, stats);
			if (cell.file !== file) return;
		}
		dotsEl.empty();
		const dots = getWordDots(stats.words, this.options.wordsPerDot);
		for (let i = 0; i < dots; i++) addDot(dotsEl, 'is-filled');
		if (stats.hasOpenTasks) addDot(dotsEl, 'is-hollow');
	}

	private async open(cell: Cell, inSplit: boolean): Promise<void> {
		const { kind, start } = cell;
		const { overrides } = this.plugin.settings;
		const open = async () => {
			await openNote(this.app, overrides, kind, start, inSplit ? 'split' : false);
			closeSidebarsOnPhone(this.app);
		};
		const location = this.locate(kind);
		// Looks again, because the note may have just been created or deleted.
		const exists = findNote(this.app, location, kind, start).file !== null;
		if (exists || !this.options.confirmCreate) await open();
		else new CreateNoteModal(this.app, kind, start.format(location.format), open).open();
	}

	private showMenu({ file }: Cell, event: MouseEvent): void {
		if (!file) return;
		event.preventDefault();
		const menu = new Menu();
		menu.addItem((item) =>
			item
				.setTitle('Delete')
				.setIcon('trash')
				.onClick(() => void this.app.fileManager.promptForDeletion(file)),
		);
		this.app.workspace.trigger('file-menu', menu, file, 'calendar-context-menu', null);
		menu.showAtMouseEvent(event);
	}
}

class CreateNoteModal extends Modal {
	constructor(app: App, kind: CellKind, name: string, create: () => Promise<void>) {
		super(app);
		this.setTitle(`New ${kind} note`);
		this.contentEl.createEl('p', {
			text: `File ${name} does not exist. Would you like to create it?`,
		});
		const buttons = this.modalEl.createDiv({ cls: 'modal-button-container' });
		buttons
			.createEl('button', { text: 'Never mind' })
			.addEventListener('click', () => this.close());
		buttons
			.createEl('button', { text: 'Create', cls: 'mod-cta' })
			.addEventListener('click', () => {
				this.close();
				void create();
			});
	}
}

/** Makes an element work as a button with a mouse, a finger or the keyboard. */
function makeButton(el: HTMLElement, onPress: (event: MouseEvent | KeyboardEvent) => void): void {
	el.setAttribute('role', 'button');
	el.tabIndex = 0;
	el.addEventListener('click', onPress);
	el.addEventListener('keydown', (event) => {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		onPress(event);
	});
}

function addDot(parent: HTMLElement, cls: string): void {
	const dot = parent.createSvg('svg', { cls, attr: { viewBox: '0 0 6 6' } });
	dot.createSvg('circle', { attr: { cx: 3, cy: 3, r: 2 } });
}
