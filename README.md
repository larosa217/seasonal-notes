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
- **Add to new notes**: adds the [season property](#season-property) to new daily, weekly, monthly and season notes
- **Panel style**: Colorful, Calm (no tinted card) or Match theme (your accent color all year)
- **Daily, weekly and monthly notes**: formats and folders are detected from Periodic Notes, or from the core Daily notes plugin for daily notes. You can override each one. Those plugins' settings are only read, never changed.

## Commands

- **Open current season**
- **Open previous season** and **Open next season**: relative to the open season note, or to today if none is open
- **Open season by name**: pick a season, or type one like `2027 Spring`
- **Add season to existing notes**: previews the change, then asks before adding the season property

A missing note is created from your template. Existing notes are found by title anywhere in the vault and are never overwritten.

## Season property

New daily, weekly, monthly and season notes get a `season` property, such as `season: 2026 Winter`. It comes from the note's own date or title, and is added once Templater has finished. A value that's already there is never changed automatically. Notes more than a minute old when they appear, such as those Sync brings to a new device, are left alone.

A week or month that touches two seasons gets both, as a list, so it shows up in both season notes. To stop Obsidian marking those lists as a type mismatch, set the `season` property's type to **List**: click its icon in any note's properties and choose **Property type**. Notes with a single season work as they are.

For older notes, run **Add season to existing notes**. It shows how many notes have no season, the right one or a different one. Different values are only replaced if you turn that option on. You can stop at any time and run it again later.

To list a season's notes, embed this Base in the season note, or in its template. It has a view each for monthly, weekly and daily notes, and opens on the first one:

````
```base
filters:
  and:
    - list(season).contains(this.season)
    - file.path != this.file.path
views:
  - type: table
    name: Monthly notes
    filters:
      and:
        - /^\d{4}-\d{2}$/.matches(file.basename)
    order:
      - file.name
    sort:
      - property: file.name
        direction: ASC
  - type: table
    name: Weekly notes
    filters:
      and:
        - /^\d{4}-W\d{2}$/.matches(file.basename)
    order:
      - file.name
    sort:
      - property: file.name
        direction: ASC
  - type: table
    name: Daily notes
    filters:
      and:
        - /^\d{4}-\d{2}-\d{2}$/.matches(file.basename)
    order:
      - file.name
    sort:
      - property: file.name
        direction: ASC
```
````

The views tell notes apart by name: `2026-12`, `2026-W51` and `2026-12-24`. If yours are named differently, change the pattern in each view's filter.

## Now panel

Run **Open Now panel**, or use the leaf icon in the ribbon. The panel shows today, the current season and how far through it you are, and the seasons before and after it. These always follow today's date, whichever note is open. Click any of them, or a month under the progress bar, to open its note, or to create it if it doesn't exist yet (marked with a plus, or faded for months and for the previous and next seasons). New monthly notes use the template set in Periodic Notes.

## Templates

To start with a ready-made template for Templater, copy [templates/Seasonal Note.md](templates/Seasonal%20Note.md) into your vault and choose it under **Template** in the settings. Change the headings as you like, but keep the block at the top, which reads the season from the note's title. These tags work anywhere below it:

| Tag | Result for `2026 Winter` |
| --- | --- |
| `<% season.name %>` | 2026 Winter |
| `<% season.label %>` | Winter |
| `<% season.previous.name %>` | 2026 Fall |
| `<% season.next.name %>` | 2027 Spring |
| `<% season.start.format("MMMM D, YYYY") %>` | December 1, 2026 |
| `<% season.end.format("MMMM D, YYYY") %>` | February 28, 2027 |
| `<% season.monthLinks.join(" - ") %>` | Links to the season's monthly notes |

The `season` property is added for you, so it doesn't need to be in any of your templates.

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
