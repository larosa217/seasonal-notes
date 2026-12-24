/** How long a file has to stay unchanged. Templater starts 300 ms after creation. */
export const QUIET_MS = 1500;
/** A template can wait for an answer from the user, but not forever. */
export const GIVE_UP_MS = 10 * 60 * 1000;

interface Wait {
	timer: number;
	since: number;
}

/**
 * Waits for new files to be finished: unchanged for a moment, and not in use by
 * anything else.
 */
export class SettledQueue<T> {
	private readonly waits = new Map<T, Wait>();

	constructor(
		private readonly isBusy: (file: T) => boolean,
		private readonly onSettled: (file: T) => void,
	) {}

	add(file: T): void {
		if (!this.waits.has(file)) this.schedule(file, Date.now());
	}

	/** Starts the wait again. Does nothing for files that aren't waiting. */
	changed(file: T): void {
		const wait = this.waits.get(file);
		if (wait) this.schedule(file, wait.since);
	}

	remove(file: T): void {
		window.clearTimeout(this.waits.get(file)?.timer);
		this.waits.delete(file);
	}

	clear(): void {
		for (const file of [...this.waits.keys()]) this.remove(file);
	}

	private schedule(file: T, since: number): void {
		window.clearTimeout(this.waits.get(file)?.timer);
		const timer = window.setTimeout(() => {
			if (this.isBusy(file)) {
				if (Date.now() - since < GIVE_UP_MS) this.schedule(file, since);
				else this.waits.delete(file);
				return;
			}
			this.waits.delete(file);
			this.onSettled(file);
		}, QUIET_MS);
		this.waits.set(file, { timer, since });
	}
}
