import { Keymap, Platform, prepareFuzzySearch, SuggestModal, type App } from 'obsidian';
import { moment } from './moment';
import type { SeasonNotes } from './notes';
import { getSeasonForDate, parseTypedSeason, type Season, type SeasonConfig } from './season';

/** How many seasons to offer before and after the current one. */
const NEARBY = 4;

/** Picks a season from existing notes, nearby seasons, or a typed name. */
export class SeasonPicker extends SuggestModal<Season> {
	private readonly current: Season | null;
	private readonly existing: Set<string>;
	/** Existing and nearby seasons, closest to today first. */
	private readonly seasons: Season[];

	constructor(
		app: App,
		private readonly notes: SeasonNotes,
		private readonly config: SeasonConfig,
	) {
		super(app);
		this.setInstructions([
			{ command: '↵', purpose: 'open or create' },
			{ command: Platform.isMacOS ? 'cmd ↵' : 'ctrl ↵', purpose: 'open in a new tab' },
		]);

		const found = notes.findAll();
		this.existing = new Set(found.keys());
		const seasons = new Map([...found].map(([name, { season }]) => [name, season]));

		this.current = getSeasonForDate(moment(), config);
		const example = this.current?.next.name ?? '';
		this.setPlaceholder(`Pick a season or type one, like “${example}”`);
		let before = this.current;
		let after = this.current;
		for (let i = 0; before && after && i <= NEARBY; i++) {
			seasons.set(before.name, before).set(after.name, after);
			before = before.previous;
			after = after.next;
		}

		const today = this.current?.start.valueOf() ?? 0;
		const distance = (season: Season) => Math.abs(season.start.valueOf() - today);
		this.seasons = [...seasons.values()].sort((a, b) => distance(a) - distance(b));
	}

	getSuggestions(query: string): Season[] {
		if (!query.trim()) return this.seasons;
		const search = prepareFuzzySearch(query.trim());
		const matches = this.seasons
			.map((season) => ({ season, score: search(season.name)?.score }))
			.filter((match) => match.score !== undefined)
			.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
			.map((match) => match.season);
		const typed = parseTypedSeason(query, this.config);
		return typed
			? [typed, ...matches.filter((season) => season.name !== typed.name)]
			: matches;
	}

	renderSuggestion(season: Season, el: HTMLElement): void {
		const range = `${season.start.format('MMM D, YYYY')} – ${season.end.format('MMM D, YYYY')}`;
		const notes = [range];
		if (season.name === this.current?.name) notes.push('current season');
		if (!this.existing.has(season.name)) notes.push('new note');
		el.createDiv({ text: season.name });
		el.createEl('small', { text: notes.join(' · ') });
	}

	onChooseSuggestion(season: Season, evt: MouseEvent | KeyboardEvent): void {
		void this.notes.open(season, Keymap.isModEvent(evt));
	}
}
