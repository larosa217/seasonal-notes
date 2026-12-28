import {
	Component,
	debounce,
	ItemView,
	Keymap,
	Platform,
	setIcon,
	type App,
	type PaneType,
	type WorkspaceLeaf,
} from 'obsidian';
import type { Moment } from 'moment';
import { findMonth, findToday, openMonth, openToday } from './periodic-open';
import type SeasonalNotesPlugin from './main';
import { moment } from './moment';
import type { NowSection } from './now-sections';
import { getSeasonForDate, getSeasonProgress, type Season, type SeasonKey } from './season';

export const NOW_VIEW_TYPE = 'seasonal-notes-now';

const TODAY_ID = 'seasonal-notes:today';
const SEASON_ID = 'seasonal-notes:season';

/** The Now panel: one element per registered section. */
export class NowView extends ItemView {
	private readonly drawn = new Map<string, { el: HTMLElement; component: Component }>();
	private day = '';

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: SeasonalNotesPlugin,
	) {
		super(leaf);
		this.navigation = false;
	}

	getViewType(): string {
		return NOW_VIEW_TYPE;
	}

	getDisplayText(): string {
		return 'Now';
	}

	getIcon(): string {
		return 'leaf';
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('seasonal-notes-now');
		this.refresh();

		// Links show whether their note exists.
		const refreshLinks = debounce(() => {
			this.refresh(TODAY_ID);
			this.refresh(SEASON_ID);
		}, 300);
		this.app.workspace.onLayoutReady(() => {
			this.registerEvent(this.app.vault.on('create', refreshLinks));
			this.registerEvent(this.app.vault.on('delete', refreshLinks));
			this.registerEvent(this.app.vault.on('rename', refreshLinks));
			refreshLinks();
		});

		this.registerInterval(
			window.setInterval(() => {
				if (moment().format('YYYY-MM-DD') !== this.day) this.refresh();
			}, 30_000),
		);
	}

	async onClose(): Promise<void> {
		this.clear();
	}

	/** Redraws one section, or all of them. */
	refresh(id?: string): void {
		const sections = this.plugin.nowSections.list();
		if (id !== undefined) {
			const section = sections.find((s) => s.id === id);
			const el = this.drawn.get(id)?.el;
			if (section && el) this.draw(section, el);
			return;
		}
		this.day = moment().format('YYYY-MM-DD');
		this.clear();
		for (const section of sections) {
			this.draw(section, this.contentEl.createDiv({ cls: 'seasonal-notes-now-section' }));
		}
	}

	private clear(): void {
		for (const { component } of this.drawn.values()) this.removeChild(component);
		this.drawn.clear();
		this.contentEl.empty();
	}

	private draw(section: NowSection, el: HTMLElement): void {
		const previous = this.drawn.get(section.id);
		if (previous) this.removeChild(previous.component);
		const component = this.addChild(new Component());
		this.drawn.set(section.id, { el, component });

		el.empty();
		if (section.title) {
			const title = el.createDiv({ cls: 'seasonal-notes-now-title' });
			if (section.icon) addIcon(title, section.icon);
			title.createSpan({ text: section.title });
		}
		const container = el.createDiv();
		const season = getSeasonForDate(moment(), this.plugin.seasonConfig());
		if (!season) return;
		this.contentEl.dataset.season = season.key;
		this.contentEl.dataset.panelStyle = this.plugin.settings.panelStyle;

		// One broken section must not take down the others.
		const showError = (error: unknown) => {
			console.error(`Seasonal Notes: the section "${section.id}" failed.`, error);
			container.empty();
			container.createDiv({ text: 'This section couldn’t be shown.', cls: 'seasonal-notes-warning' });
		};
		try {
			const result = section.render(container, {
				date: moment().startOf('day'),
				season,
				component,
			});
			if (result instanceof Promise) result.catch(showError);
		} catch (error) {
			showError(error);
		}
	}
}

const SEASON_ICONS: Record<SeasonKey, string> = {
	spring: 'sprout',
	summer: 'sun',
	fall: 'leaf',
	winter: 'snowflake',
};

/** Adds the sections that belong to this plugin. */
export function registerBuiltInSections(plugin: SeasonalNotesPlugin): void {
	const { app, nowSections, notes } = plugin;

	nowSections.register({
		id: TODAY_ID,
		order: 10,
		render: (container, { date }) => {
			const link = addLink(plugin, container, {
				cls: 'seasonal-notes-today',
				label: `Today’s note, ${date.format('dddd, MMMM D')}`,
				exists: findToday(app, plugin.settings.overrides).file !== null,
				open: (newLeaf) => openToday(app, plugin.settings.overrides, newLeaf),
			});
			link.createSpan({ text: date.format('D'), cls: 'seasonal-notes-today-number' });
			const text = link.createDiv({ cls: 'seasonal-notes-today-text' });
			text.createDiv({ text: date.format('dddd'), cls: 'seasonal-notes-today-weekday' });
			text.createDiv({ text: date.format('MMMM YYYY'), cls: 'seasonal-notes-now-muted' });
			addMissingIcon(link);
		},
	});

	nowSections.register({
		id: SEASON_ID,
		order: 20,
		render: (container, { season, date }) => {
			const existing = notes.findAll();
			const addSeasonLink = (parent: HTMLElement, target: Season, cls: string, label: string) =>
				addLink(plugin, parent, {
					cls,
					label: `${label}, ${target.name}`,
					exists: existing.has(target.name),
					open: (newLeaf) => notes.open(target, newLeaf),
				});

			const card = container.createDiv({ cls: 'seasonal-notes-card' });
			const current = addSeasonLink(card, season, 'seasonal-notes-current', 'Current season');
			addIcon(current, SEASON_ICONS[season.key], 'seasonal-notes-current-icon');
			const text = current.createDiv({ cls: 'seasonal-notes-current-text' });
			text.createDiv({ text: season.name, cls: 'seasonal-notes-current-name' });
			text.createDiv({
				text: `${season.start.format('MMM D')} – ${season.end.format('MMM D, YYYY')}`,
				cls: 'seasonal-notes-now-muted',
			});
			addMissingIcon(current);
			addProgress(plugin, card, season, date);

			const nav = container.createDiv({ cls: 'seasonal-notes-nav' });
			const previous = addSeasonLink(nav, season.previous, 'seasonal-notes-nav-link', 'Previous season');
			addIcon(previous, 'chevron-left');
			previous.createSpan({ text: season.previous.name });
			const next = addSeasonLink(nav, season.next, 'seasonal-notes-nav-link mod-next', 'Next season');
			next.createSpan({ text: season.next.name });
			addIcon(next, 'chevron-right');
		},
	});
}

/** A bar with one segment per month, linked to its monthly note and as wide as the month's share of the season. */
function addProgress(
	plugin: SeasonalNotesPlugin,
	parent: HTMLElement,
	season: Season,
	date: Moment,
): void {
	const { app } = plugin;
	const { day, totalDays, months } = getSeasonProgress(season, date);
	const left = totalDays - day;
	const remaining = left === 0 ? 'Last day' : `${left} ${left === 1 ? 'day' : 'days'} left`;

	const bar = parent.createDiv({ cls: 'seasonal-notes-progress' });
	for (const { month, days, elapsed } of months) {
		const { overrides } = plugin.settings;
		const part = addLink(plugin, bar, {
			cls: 'seasonal-notes-progress-month',
			label: month.format('MMMM YYYY'),
			exists: findMonth(app, overrides, month).file !== null,
			open: (newLeaf) => openMonth(app, overrides, month, newLeaf),
		});
		part.style.flexGrow = String(days);
		part.toggleClass('is-current', month.isSame(date, 'month'));
		const fill = part.createDiv({ cls: 'seasonal-notes-progress-track' }).createDiv();
		fill.style.width = `${(elapsed / days) * 100}%`;
		part.createSpan({ text: month.format('MMM') });
	}

	const caption = parent.createDiv({ cls: 'seasonal-notes-caption seasonal-notes-now-muted' });
	caption.createSpan({ text: `Day ${day} of ${totalDays}` });
	caption.createSpan({ text: remaining });
}

function addIcon(parent: HTMLElement, icon: string, cls = ''): void {
	setIcon(parent.createSpan({ cls: `seasonal-notes-icon ${cls}`.trim() }), icon);
}

/** Marks a link whose note doesn't exist yet, so color isn't the only sign. */
function addMissingIcon(link: HTMLElement): void {
	if (link.hasClass('is-missing')) addIcon(link, 'plus', 'seasonal-notes-missing-icon');
}

/** On a phone, the panel covers the note that was just opened. */
export function closeSidebarsOnPhone({ workspace }: App): void {
	if (!Platform.isPhone) return;
	workspace.leftSplit.collapse();
	workspace.rightSplit.collapse();
}

interface PanelLink {
	cls: string;
	/** Read by screen readers and shown as the tooltip. */
	label: string;
	exists: boolean;
	open(newLeaf: PaneType | boolean): Promise<void>;
}

function addLink(plugin: SeasonalNotesPlugin, parent: HTMLElement, link: PanelLink): HTMLElement {
	const el = parent.createEl('a', { href: '#', cls: `seasonal-notes-link ${link.cls}` });
	el.toggleClass('is-missing', !link.exists);
	el.setAttribute('aria-label', link.exists ? link.label : `${link.label} (new note)`);
	const open = async (event: MouseEvent) => {
		event.preventDefault();
		await link.open(Keymap.isModEvent(event));
		closeSidebarsOnPhone(plugin.app);
	};
	el.addEventListener('click', (event) => void open(event));
	el.addEventListener('auxclick', (event) => {
		if (event.button === 1) void open(event);
	});
	return el;
}
