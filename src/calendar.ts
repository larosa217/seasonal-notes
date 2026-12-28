/*!
 * The calendar in the Now panel is adapted from Calendar and obsidian-calendar-ui
 * by Liam Cain (https://github.com/liamcain/obsidian-calendar-plugin).
 *
 * MIT License
 *
 * Copyright (c) 2021 Liam Cain
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/*
 * Pure logic for the calendar: nothing here touches the vault. The comment above
 * starts with `!` so that the build keeps it in main.js.
 */
import type { Moment } from 'moment';
import { startOfPeriod, usesIsoWeeks } from './periods';

const WEEKS_SHOWN = 6;
const MAX_WORD_DOTS = 5;

export interface CalendarWeek {
	/** The week's number, as in its note's name. */
	number: number;
	/** The first day of the week its note is for. */
	start: Moment;
	/** The seven days in this row. */
	days: Moment[];
}

/**
 * The weeks to show for a month: always six, so the height never changes.
 *
 * @param weekStart The day rows start on, from 0 for Sunday. It doesn't change
 * which week a note belongs to, so note names stay the same as everywhere else.
 */
export function getCalendarWeeks(
	month: Moment,
	weeklyFormat: string,
	weekStart: number,
): CalendarWeek[] {
	const first = month.clone().startOf('month');
	first.subtract((first.day() - weekStart + 7) % 7, 'days');
	return Array.from({ length: WEEKS_SHOWN }, (_, week) => {
		const days = Array.from({ length: 7 }, (_, day) => first.clone().add(week * 7 + day, 'days'));
		// A note's week can start on another day than the row, such as an ISO week
		// in a row that starts on Sunday. The middle of the row is in the week that
		// has most of its days.
		const middle = first.clone().add(week * 7 + 3, 'days');
		return {
			number: usesIsoWeeks(weeklyFormat) ? middle.isoWeek() : middle.week(),
			start: startOfPeriod(middle, 'weekly', weeklyFormat),
			days,
		};
	});
}

/** Chinese and Japanese don't put spaces between words, so each character counts. */
const UNSPACED = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]';
const WORD = new RegExp(
	`(?:[0-9]+(?:[,.][0-9]+)*|-|(?!${UNSPACED})\\p{L})+|${UNSPACED}`,
	'gu',
);

export function countWords(text: string): number {
	return text.match(WORD)?.length ?? 0;
}

export interface NoteStats {
	words: number;
	/** Whether it has tasks that aren't done. */
	hasOpenTasks: boolean;
}

export function getNoteStats(text: string): NoteStats {
	return { words: countWords(text), hasOpenTasks: /[-*] \[ \]/.test(text) };
}

/** How many dots show a note's length. Every note has at least one, unless they are off. */
export function getWordDots(words: number, wordsPerDot: number): number {
	if (wordsPerDot <= 0) return 0;
	return Math.min(Math.max(Math.floor(words / wordsPerDot), 1), MAX_WORD_DOTS);
}
