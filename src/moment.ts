import { moment as obsidianMoment } from 'obsidian';
import type momentFunction from 'moment';

/**
 * Obsidian's own copy of moment. Its type can't be called when TypeScript's
 * `esModuleInterop` is on, as it is in Obsidian's plugin review, so this gives
 * it the type of moment's default export, which works either way.
 */
export const moment = obsidianMoment as unknown as typeof momentFunction;
