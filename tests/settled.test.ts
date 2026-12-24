import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GIVE_UP_MS, QUIET_MS, SettledQueue } from '../src/settled';

let busy = false;
let settled: string[] = [];
let queue: SettledQueue<string>;

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal('window', { setTimeout, clearTimeout });
	busy = false;
	settled = [];
	queue = new SettledQueue(
		() => busy,
		(file) => settled.push(file),
	);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

it('waits until a file stops changing, and reports it once', () => {
	queue.add('a');
	vi.advanceTimersByTime(QUIET_MS - 1);
	queue.changed('a');
	vi.advanceTimersByTime(QUIET_MS - 1);
	expect(settled).toEqual([]);
	vi.advanceTimersByTime(1);
	queue.changed('a');
	vi.advanceTimersByTime(QUIET_MS * 5);
	expect(settled).toEqual(['a']);
});

it('waits while a template is running, then for a quiet moment', () => {
	busy = true;
	queue.add('a');
	vi.advanceTimersByTime(QUIET_MS * 20);
	expect(settled).toEqual([]);
	busy = false;
	vi.advanceTimersByTime(QUIET_MS);
	expect(settled).toEqual(['a']);
});

it('gives up on a template that never finishes', () => {
	busy = true;
	queue.add('a');
	vi.advanceTimersByTime(GIVE_UP_MS + QUIET_MS);
	busy = false;
	vi.advanceTimersByTime(QUIET_MS * 5);
	expect(settled).toEqual([]);
	expect(vi.getTimerCount()).toBe(0);
});

it('ignores changes to other files, and forgets removed ones', () => {
	queue.changed('b');
	queue.add('a');
	queue.add('c');
	queue.remove('a');
	queue.clear();
	expect(vi.getTimerCount()).toBe(0);
	expect(settled).toEqual([]);
});
