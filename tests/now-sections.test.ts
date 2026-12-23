import { expect, it, vi } from 'vitest';
import { NowSections } from '../src/now-sections';

const render = () => {};

it('lists sections by order, then by when they were added', () => {
	const sections = new NowSections(() => {});
	sections.register({ id: 'moon', render });
	sections.register({ id: 'season', order: 20, render });
	sections.register({ id: 'zodiac', render });
	sections.register({ id: 'today', order: 10, render });
	expect(sections.list().map((s) => s.id)).toEqual(['today', 'season', 'moon', 'zodiac']);
});

it('replaces a section with the same id, and removes only its own', () => {
	const onChange = vi.fn();
	const sections = new NowSections(onChange);
	const removeOld = sections.register({ id: 'moon', title: 'Old', render });
	const removeNew = sections.register({ id: 'moon', title: 'New', render });
	removeOld();
	expect(sections.list().map((s) => s.title)).toEqual(['New']);
	removeNew();
	expect(sections.list()).toEqual([]);
	expect(onChange).toHaveBeenCalledTimes(3);
});

it('rejects a section it could not draw', () => {
	const sections = new NowSections(() => {});
	expect(() => sections.register({ id: '', render })).toThrow();
});
