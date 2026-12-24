import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fillPlaceholders } from '../src/placeholders';
import { DEFAULT_SEASON_CONFIG, parseSeason } from '../src/season';

const read = (path: string) => readFileSync(path, 'utf8');
const findBase = (text: string) => /```base\n[\s\S]*?```/.exec(text)?.[0];

describe('the starter templates', () => {
	const withTemplater = read('templates/Seasonal Note.md');
	const plain = read('templates/Seasonal Note (without Templater).md');

	it('share one Base with the README', () => {
		const base = findBase(read('README.md'));
		expect(base).toContain('list(season).contains(this.season)');
		expect(findBase(withTemplater)).toBe(base);
		expect(findBase(plain)).toBe(base);
	});

	it('fills in every placeholder without Templater, and keeps the Base', () => {
		const season = parseSeason('2026 Winter', DEFAULT_SEASON_CONFIG);
		if (!season) throw new Error('No season');
		const note = fillPlaceholders(plain, season);
		expect(note).toContain('# 2026 Winter\n\n[[2026 Fall]] | [[2027 Spring]]\n');
		expect(note).toContain('December 1, 2026 to February 28, 2027');
		expect(note).not.toMatch(/\{\{|<%/);
		expect(findBase(note)).toBe(findBase(plain));
	});
});
