import {
	Component,
	debounce,
	ItemView,
	Keymap,
	moment,
	Platform,
	type PaneType,
	type WorkspaceLeaf,
} from 'obsidian';
import { findToday, openToday } from './daily';
import type SeasonalNotesPlugin from './main';
import type { NowSection } from './now-sections';
import { getSeasonForDate, type Season } from './season';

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
		if (section.title) el.createDiv({ text: section.title, cls: 'seasonal-notes-now-title' });
		const container = el.createDiv();
		const season = getSeasonForDate(moment(), this.plugin.seasonConfig());
		if (!season) return;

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

/** Adds the sections that belong to this plugin. */
export function registerBuiltInSections(plugin: SeasonalNotesPlugin): void {
	const { app, nowSections, notes } = plugin;

	nowSections.register({
		id: TODAY_ID,
		title: 'Today',
		order: 10,
		render: (container, { date }) => {
			addLink(plugin, container, {
				text: date.format('dddd, MMMM D'),
				exists: findToday(app, plugin.settings.overrides).file !== null,
				open: (newLeaf) => openToday(app, plugin.settings.overrides, newLeaf),
			});
		},
	});

	nowSections.register({
		id: SEASON_ID,
		title: 'Season',
		order: 20,
		render: (container, { season }) => {
			const existing = notes.findAll();
			const addSeason = (parent: HTMLElement, target: Season, label?: string) => {
				const row = parent.createDiv({ cls: 'seasonal-notes-now-row' });
				if (label) row.createSpan({ text: label, cls: 'seasonal-notes-now-label' });
				addLink(plugin, row, {
					text: target.name,
					exists: existing.has(target.name),
					open: (newLeaf) => notes.open(target, newLeaf),
				});
			};
			addSeason(container, season);
			container.createDiv({
				text: `${season.start.format('MMM D')} – ${season.end.format('MMM D, YYYY')}`,
				cls: 'seasonal-notes-now-dates',
			});
			addSeason(container, season.previous, 'Previous');
			addSeason(container, season.next, 'Next');
		},
	});
}

interface PanelLink {
	text: string;
	exists: boolean;
	open(newLeaf: PaneType | boolean): Promise<void>;
}

function addLink(plugin: SeasonalNotesPlugin, parent: HTMLElement, link: PanelLink): void {
	const el = parent.createEl('a', {
		text: link.text,
		href: '#',
		cls: link.exists ? 'internal-link' : 'internal-link is-unresolved',
	});
	if (!link.exists) el.setAttribute('aria-label', 'Create this note');
	const open = async (event: MouseEvent) => {
		event.preventDefault();
		await link.open(Keymap.isModEvent(event));
		if (Platform.isPhone) {
			// On a phone the panel covers the note that was just opened.
			plugin.app.workspace.leftSplit.collapse();
			plugin.app.workspace.rightSplit.collapse();
		}
	};
	el.addEventListener('click', (event) => void open(event));
	el.addEventListener('auxclick', (event) => {
		if (event.button === 1) void open(event);
	});
}
