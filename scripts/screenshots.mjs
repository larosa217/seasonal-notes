// Takes the README's screenshots in a separate copy of Obsidian, with its own
// temporary profile and a made-up vault. Your own vaults are never opened.
// Usage: npm run screenshots (macOS, after npm run build)
import { spawn } from 'node:child_process';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import moment from 'moment';

const APP = process.env.OBSIDIAN_APP ?? '/Applications/Obsidian.app/Contents/MacOS/Obsidian';
const OUTPUT = 'docs/images';
const ID = 'seasonal-notes';

const work = mkdtempSync(join(tmpdir(), 'seasonal-notes-screenshots-'));
const vault = join(work, 'Demo');
const profile = join(work, 'profile');

function write(path, content) {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
}

/** Notes for the 2026 Winter season, up to the day the pictures show. */
function createVault() {
	const note = (path, season, body = '') => {
		const value = [season].flat();
		const yaml = value.length > 1 ? value.map((s) => `\n  - ${s}`).join('') : ` ${value[0]}`;
		write(join(vault, `${path}.md`), `---\nseason:${yaml}\n---\n${body}`);
	};
	const winter = '2026 Winter';
	const day = moment('2026-12-01');
	for (; day.isSameOrBefore('2027-01-14', 'day'); day.add(1, 'day')) {
		// Different lengths, and a few open tasks, for the calendar's dots.
		const words = 'word '.repeat(250 * (1 + ((day.date() * 7) % 4)));
		const task = day.date() % 3 === 0 ? '\n\n- [ ] Water the plants' : '';
		note(`Daily/${day.format('YYYY-MM-DD')}`, winter, words + task);
	}
	note('Weekly/2026-W49', ['2026 Fall', winter]);
	for (const week of ['2026-W50', '2026-W51', '2026-W52', '2026-W53', '2027-W01', '2027-W02']) {
		note(`Weekly/${week}`, winter);
	}
	note('Monthly/2026-12', winter);
	note('Monthly/2027-01', winter);
	note('Seasons/2026 Fall', '2026 Fall');

	const template = readFileSync('templates/Seasonal Note (without Templater).md', 'utf8');
	const base = template.slice(template.indexOf('## Notes from this season'));
	note(
		`Seasons/${winter}`,
		winter,
		`[[2026 Fall]] | [[2027 Spring]]

December 1, 2026 to February 28, 2027

Months: [[2026-12]] - [[2027-01]] - [[2027-02]]

## Focus

Slow down, read more and plan the garden.

## Goals

- [x] Finish the family photo album
- [ ] Read three novels
- [ ] Order seeds before February

${base}`,
	);
	write(join(vault, 'Templates/Seasonal Note.md'), template);

	const config = join(vault, '.obsidian');
	write(join(config, 'app.json'), { propertiesInDocument: 'visible' });
	write(join(config, 'appearance.json'), { theme: 'moonstone' });
	write(join(config, 'types.json'), { types: { season: 'multitext' } });
	write(join(config, 'daily-notes.json'), { folder: 'Daily' });
	write(join(config, 'community-plugins.json'), [ID]);

	const plugin = join(config, 'plugins', ID);
	mkdirSync(plugin, { recursive: true });
	for (const file of ['main.js', 'manifest.json', 'styles.css']) {
		copyFileSync(join(getBuildFolder(), file), join(plugin, file));
	}
	write(join(plugin, 'data.json'), {
		folder: 'Seasons',
		templatePath: 'Templates/Seasonal Note.md',
		overrides: {
			daily: { format: 'YYYY-MM-DD', folder: 'Daily' },
			weekly: { format: 'GGGG-[W]WW', folder: 'Weekly' },
			monthly: { format: 'YYYY-MM', folder: 'Monthly' },
		},
	});
}

function getBuildFolder() {
	if (!existsSync('.vault-path')) return '.';
	return join(readFileSync('.vault-path', 'utf8').trim(), '.obsidian', 'plugins', ID);
}

function createProfile() {
	write(join(profile, 'obsidian.json'), {
		vaults: { demo000000000000: { path: vault, ts: Date.now(), open: true } },
		updateDisabled: true,
	});
	// Use the same Obsidian version as the installed app, which updates here.
	const installed = join(homedir(), 'Library/Application Support/obsidian');
	const update = existsSync(installed)
		? readdirSync(installed)
				.filter((name) => /^obsidian-[\d.]+\.asar$/.test(name))
				.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
				.pop()
		: undefined;
	if (update) copyFileSync(join(installed, update), join(profile, update));
}

/** A connection to one window, over Chrome's debugging protocol. */
async function connect(target) {
	const socket = new WebSocket(target.webSocketDebuggerUrl);
	await new Promise((resolve, reject) => {
		socket.onopen = resolve;
		socket.onerror = () => reject(new Error('Could not connect to Obsidian.'));
	});
	const waiting = new Map();
	let lastId = 0;
	socket.onmessage = ({ data }) => {
		const { id, result, error } = JSON.parse(data);
		const request = waiting.get(id);
		if (!request) return;
		waiting.delete(id);
		if (error) request.reject(new Error(error.message));
		else request.resolve(result);
	};
	const send = (method, params = {}) =>
		new Promise((resolve, reject) => {
			waiting.set(++lastId, { resolve, reject });
			socket.send(JSON.stringify({ id: lastId, method, params }));
		});
	const run = async (code) => {
		const { result, exceptionDetails } = await send('Runtime.evaluate', {
			expression: `(async () => { ${code} })()`,
			awaitPromise: true,
			returnByValue: true,
		});
		if (exceptionDetails) {
			throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
		}
		return result.value;
	};
	return { send, run, close: () => socket.close() };
}

async function waitFor(what, check) {
	for (let i = 0; i < 100; i++) {
		const value = await Promise.resolve(check()).catch(() => undefined);
		if (value) return value;
		await sleep(200);
	}
	throw new Error(`Timed out waiting for ${what}.`);
}

/** The debugging port, which Obsidian picks and writes to its profile. */
async function getTargets() {
	const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
	const response = await fetch(`http://127.0.0.1:${port}/json/list`);
	return (await response.json()).filter((target) => target.type === 'page');
}

async function resize(page, width, height) {
	await page.send('Emulation.setDeviceMetricsOverride', {
		width,
		height,
		deviceScaleFactor: 2,
		mobile: false,
	});
	await sleep(500);
}

async function capture(page, name, clip) {
	const { data } = await page.send('Page.captureScreenshot', {
		format: 'png',
		...(clip && { clip: { ...clip, scale: 1 } }),
	});
	writeFileSync(join(OUTPUT, `${name}.png`), Buffer.from(data, 'base64'));
	console.log(`Saved ${OUTPUT}/${name}.png`);
}

const getBox = (page, selector) =>
	page.run(`
		const { x, y, width, height } = document.querySelector('${selector}').getBoundingClientRect();
		return { x, y, width, height };
	`);

async function takeScreenshots() {
	const target = await waitFor('Obsidian', async () => (await getTargets())[0]);
	const page = await connect(target);
	await waitFor('the vault', () => page.run('return window.app?.workspace.layoutReady'));

	// Safety check: never go on in anything but the made-up vault.
	const path = await page.run('return app.vault.adapter.getBasePath()');
	if (!path.endsWith(vault)) throw new Error(`Unexpected vault: ${path}`);

	// The pictures always show the same day.
	await page.send('Page.enable');
	await page.send('Page.addScriptToEvaluateOnNewDocument', {
		source: `{
			const RealDate = Date;
			const offset = new RealDate(2027, 0, 14, 10).getTime() - RealDate.now();
			window.Date = class extends RealDate {
				constructor(...args) {
					if (args.length) super(...args);
					else super(RealDate.now() + offset);
				}
				static now() { return RealDate.now() + offset; }
			};
		}`,
	});
	await page.run('await app.plugins.setEnable(true)');
	await page.send('Page.reload');
	await sleep(1000);
	await waitFor('the plugin', () =>
		page.run(`return app.workspace.layoutReady && !!app.plugins.plugins['${ID}']`),
	);

	await resize(page, 1280, 940);
	await page.run(`
		document.querySelectorAll('.modal-close-button').forEach((el) => el.click());
		app.workspace.leftSplit.collapse();
		await app.workspace.getLeaf().openFile(app.vault.getFileByPath('Seasons/2026 Winter.md'), {
			state: { mode: 'preview' },
		});
		app.commands.executeCommandById('${ID}:open-now-panel');
	`);
	await waitFor('the Base', () =>
		page.run(`return document.querySelectorAll('.bases-view .bases-tr').length > 1`),
	);
	await sleep(1500);
	await capture(page, 'season-note');

	for (const style of ['colorful', 'calm', 'theme', 'theme-card']) {
		await page.run(`
			const plugin = app.plugins.plugins['${ID}'];
			plugin.settings.panelStyle = '${style}';
			await plugin.saveSettings();
		`);
		await sleep(500);
		await capturePanel(page, `now-panel-${style}`, '.seasonal-notes-nav');
	}

	await page.run(`
		const plugin = app.plugins.plugins['${ID}'];
		plugin.settings.panelStyle = 'colorful';
		plugin.settings.showCalendar = true;
		await plugin.saveSettings();
		plugin.nowSections.refresh();
	`);
	await waitFor('the calendar', () =>
		page.run(`return !!document.querySelector('.seasonal-notes-calendar')`),
	);
	await sleep(1500);
	await capturePanel(page, 'now-panel-calendar', '.seasonal-notes-calendar');

	await captureSettings(page, target.id);
	return page;
}

/** The Now panel, down to the end of the element that matches `lastSelector`. */
async function capturePanel(page, name, lastSelector) {
	const panel = await getBox(page, '.seasonal-notes-now');
	const last = await getBox(page, lastSelector);
	await capture(page, name, {
		...panel,
		// Leaves out the line between the sidebar and the note.
		x: panel.x + 1,
		width: panel.width - 1,
		height: last.y + last.height + 16 - panel.y,
	});
}

/** Settings open in their own window in newer versions, and in a modal before that. */
async function captureSettings(page, mainId) {
	await page.run(`app.setting.open(); app.setting.openTabById('${ID}');`);
	await sleep(1500);
	const popout = (await getTargets()).find((target) => target.id !== mainId);
	const window = popout ? await connect(popout) : page;
	await resize(window, 1000, 940);
	await sleep(500);
	await capture(window, 'settings');
	if (popout) window.close();
}

mkdirSync(OUTPUT, { recursive: true });
createVault();
createProfile();
const obsidian = spawn(APP, [`--user-data-dir=${profile}`, '--remote-debugging-port=0'], {
	stdio: 'ignore',
});
try {
	const page = await takeScreenshots();
	page.close();
} finally {
	const closed = new Promise((resolve) => obsidian.once('exit', resolve));
	obsidian.kill();
	await Promise.race([closed, sleep(5000)]);
	rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
