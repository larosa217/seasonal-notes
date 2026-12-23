# Seasonal Notes

An Obsidian plugin for seasonal planning notes: a seasonal alternative to quarterly notes. Works on desktop and mobile. In development; see [SPEC.md](SPEC.md).

## Naming

A season belongs to the year it starts in, so Dec 2026 to Feb 2027 is `2026 Winter`. The name format can use:

- `{season}`: the season's label, such as `Winter`
- `{year}`: the year the season starts in
- `{years}`: `2026-27` for a season that crosses into a new year, otherwise `2026`

The default is `{year} {season}`. For season-first names, use `{season} {years}`.

## Settings

- **Season note folder** and **Template** for new notes
- **Season dates**: meteorological (whole months) or astronomical (from the equinoxes and solstices)
- **Hemisphere**: a change can start from a chosen year, so earlier notes keep their names and dates
- **Name format** and season names
- **Panel style**: Colorful, Calm (no tinted card) or Match theme (your accent color all year)
- **Daily and monthly notes**: formats and folders are detected from Periodic Notes, or from the core Daily notes plugin for daily notes. You can override each one. Those plugins' settings are only read, never changed.

## Commands

- **Open current season**
- **Open previous season** and **Open next season**: relative to the open season note, or to today if none is open
- **Open season by name**: pick a season, or type one like `2027 Spring`

A missing note is created from your template. Existing notes are found by title anywhere in the vault and are never overwritten.

## Now panel

Run **Open Now panel**, or use the leaf icon in the ribbon. The panel shows today, the current season and how far through it you are, and the seasons before and after it. These always follow today's date, whichever note is open. Click any of them, or a month under the progress bar, to open its note, or to create it if it doesn't exist yet (marked with a plus, or faded for months and for the previous and next seasons). New monthly notes use the template set in Periodic Notes.

## Templates

If Templater is enabled, it processes the template. Get the note's season from its title:

```
<%*
const season = app.plugins.plugins["seasonal-notes"].api.getSeason(tp.file.title);
-%>
<% season.monthLinks.join(" - ") %>
```

Without Templater, these placeholders work: `{{title}}`, `{{season}}`, `{{year}}`, `{{previous}}`, `{{next}}`, `{{months}}`, `{{start}}`, `{{end}}` and `{{date}}` (same as start). Dates take a format, such as `{{start:MMMM D}}`.

## API

`app.plugins.plugins["seasonal-notes"].api` has:

- `getSeason(title)`: the season for a note title, or `null`
- `getSeasonForDate(date)`: the season a date falls in, or `null` if the date is invalid
- `registerNowSection(section)`: adds a section to the Now panel, and returns a function that removes it
- `refreshNowPanel(id?)`: redraws one section, or all of them

A season has `name`, `label`, `key`, `year`, `start`, `end`, `previous`, `next`, `months` and `monthLinks` (such as `[[2026-12|Dec 26]]`). Dates are moment objects; `end` is the end of the season's last day.

### Adding a section to the Now panel

Another plugin can add a section from its `onload`. The `seasonal-notes:ready` event covers Seasonal Notes loading later or being reloaded.

```ts
let remove = () => {};
const add = (api) => {
	remove = api.registerNowSection({
		id: 'my-moon-plugin:phase',
		title: 'Moon',
		icon: 'moon', // optional
		order: 100, // optional: the built-in sections are 10 and 20
		render: (container, { date, season, component }) => {
			container.setText(`Moon phase for ${date.format('MMM D')}`);
		},
	});
};
const api = this.app.plugins.plugins['seasonal-notes']?.api;
if (api) add(api);
this.registerEvent(this.app.workspace.on('seasonal-notes:ready', add));
this.register(() => remove());
```

`render` runs when the panel opens, the day or the settings change, or a refresh is requested. Use `component` to register events or intervals; they are cleaned up before the next render. The CSS variable `--seasonal-notes-color` holds the panel's color, which follows the season and the panel style, if you want to match it.

## Development

1. Run `npm install`.
2. To build straight into a test vault, put the vault's full path in a file called `.vault-path`. It isn't committed. Without it, `main.js` is built in this folder.
3. Run `npm run dev` to rebuild on every change, or `npm run build` for a production build. The Hot Reload plugin picks up changes once Seasonal Notes is enabled.
4. Run `npm test` and `npm run lint` to check your work.
