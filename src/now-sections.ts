import type { Component } from 'obsidian';
import type { Moment } from 'moment';
import type { Season } from './season';

export interface NowContext {
	/** The start of today. */
	date: Moment;
	/** The season today falls in. */
	season: Season;
	/**
	 * Lasts until the section is next drawn or removed. Use it to register events
	 * and intervals, or to render Markdown.
	 */
	component: Component;
}

/** A section of the Now panel. */
export interface NowSection {
	/** Unique. Start it with your plugin's id. Registering it again replaces it. */
	id: string;
	/** Shown above the section. */
	title?: string;
	/** An icon to show beside the title: any icon name Obsidian knows. */
	icon?: string;
	/** Lower comes first. The built-in sections are 10, 20 and 30; the default is 100. */
	order?: number;
	/**
	 * Fills an empty element. Called when the panel opens, the day or the settings
	 * change, or a refresh is requested. The CSS variable `--seasonal-notes-color`
	 * holds the panel's color, which depends on the season and the panel style.
	 */
	render(container: HTMLElement, context: NowContext): void | Promise<void>;
}

const DEFAULT_ORDER = 100;

/** The sections of the Now panel, whether or not the panel is open. */
export class NowSections {
	private readonly sections = new Map<string, NowSection>();

	/** @param onChange Called with the section's id, or nothing to redraw everything. */
	constructor(private readonly onChange: (id?: string) => void) {}

	/** Adds a section, and returns a function that removes it. */
	register(section: NowSection): () => void {
		if (!section?.id || typeof section.render !== 'function') {
			throw new Error('A Now panel section needs an id and a render function.');
		}
		this.sections.set(section.id, section);
		this.onChange();
		return () => {
			// Leave a newer section with the same id alone.
			if (this.sections.get(section.id) !== section) return;
			this.sections.delete(section.id);
			this.onChange();
		};
	}

	refresh(id?: string): void {
		this.onChange(id);
	}

	list(): NowSection[] {
		return [...this.sections.values()].sort(
			(a, b) => (a.order ?? DEFAULT_ORDER) - (b.order ?? DEFAULT_ORDER),
		);
	}
}
