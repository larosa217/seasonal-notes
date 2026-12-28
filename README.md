# Seasonal Notes

Plan your year by season instead of by quarter. Seasonal Notes creates a planning note for each season, shows where you are in the current one, and marks which season your daily, weekly and monthly notes belong to. It works on desktop and mobile.

- **A note for every season.** Open the current, previous or next season with a command. A missing note is created from your template.
- **Previous and next notes.** Go straight to last week's, next month's or next year's note, even if it doesn't exist yet.
- **The Now panel.** See today's date, the current season and how far through it you are, with an optional calendar.
- **Everything from one season, together.** Your periodic notes get a `season` property, so a Base can list them in the season note.
- **Your seasons, your way.** Choose meteorological or astronomical dates, the Northern or Southern Hemisphere, and your own season names.

![A season note with goals and a list of the season's notes, next to the Now panel](docs/images/season-note.png)

## Getting started

1. In **Settings → Seasonal Notes**, choose a folder for your season notes.
2. Under **Template**, select **Create starter template**, or choose [your own](#templates).
3. Run **Open current season** from the command palette, or select the leaf icon in the ribbon to open the Now panel.

If you use Periodic Notes or the core Daily notes plugin, your formats and folders are detected automatically. Neither is required.

## Now panel

The panel shows today, the current season and its months, and the seasons before and after it. Select any of them to open its note, or to create it if it doesn't exist yet. The panel always follows today's date.

You can choose between four styles:

| Colorful | Calm | Match theme | Match theme with card |
| --- | --- | --- | --- |
| ![Now panel with a tinted card in the season's color](docs/images/now-panel-colorful.png) | ![Now panel in the season's color, without the card](docs/images/now-panel-calm.png) | ![Now panel in the theme's accent color](docs/images/now-panel-theme.png) | ![Now panel with a tinted card in the theme's accent color](docs/images/now-panel-theme-card.png) |
| A tinted card in the season's color | The season's color, without the card | Your accent color all year | The card, in your accent color |

### Calendar

Turn on **Show calendar** in the settings to add a month calendar below the season.

<img src="docs/images/now-panel-calendar.png" alt="Now panel with a month calendar below the season" width="300">

- Select a day or a week number to open its note. If the note doesn't exist, it's created from your template, after asking.
- Filled dots show how long a note is: one for every 250 words by default, up to five. A hollow dot means it has open tasks.
- Select the month's name to go back to today.
- Hold Cmd (Ctrl on Windows and Linux) and point at a day to preview its note, or select it to open the note in a split. Right-click for the file menu.
- On a phone or tablet, touch and hold a day for the file menu.

While the calendar is on, the settings also have a **Calendar** section:

| Setting | What it does |
| --- | --- |
| **Calendar colors** | Uses your theme's accent color, or the season's color |
| **Words per dot** | Sets how many words a filled dot stands for. 0 hides these dots |
| **Start week on** | Sets the first day of each row. Weekly notes keep their names and dates |
| **Confirm before creating a note** | Asks before a missing note is created |
| **Show week numbers** | Shows or hides the column that opens weekly notes |
| **Calendar language** | Sets the language of the month and day names, and the default first day of the week |

## Settings

![Seasonal Notes settings for the folder, template, season dates, hemisphere and names](docs/images/settings.png)

## Commands

| Command | What it does |
| --- | --- |
| **Open current season** | Opens this season's note |
| **Open previous season**, **Open next season** | Moves from the open season note, or from today if none is open |
| **Open season by name** | Lets you pick a season, or type one such as `2027 Spring` |
| **Open previous weekly note**, **Open next weekly note** | Moves from the open weekly note, or from this week if none is open |
| **Open previous monthly note**, **Open next monthly note** | The same, by month |
| **Open previous yearly note**, **Open next yearly note** | The same, by year |
| **Open Now panel** | Shows the panel in the sidebar |
| **Add season to existing notes** | Adds the [season property](#season-property) to older notes, after a preview |

Existing season notes are found by title anywhere in the vault, and are never overwritten.

### Weekly, monthly and yearly notes

These commands use the format, folder and template from Periodic Notes, and create the note if it doesn't exist. Periodic Notes has commands with the same names, but they only appear while that kind of note is open, and only move between notes that already exist.

A command appears once that kind of note is turned on in Periodic Notes. Weekly and monthly commands also appear if you fill in their format or folder in this plugin's settings.

## Season names

A season belongs to the year it starts in, so December 2026 to February 2027 is `2026 Winter`. You can change the name format with:

- `{season}`: the season's name, such as `Winter`
- `{year}`: the year the season starts in
- `{years}`: `2026-27` for a season that crosses into a new year, otherwise `2026`

The default is `{year} {season}`. For names that start with the season, use `{season} {years}`.

If you move to the other hemisphere, the change can start from a chosen year, so earlier notes keep their names and dates.

## Templates

In **Settings → Seasonal Notes**, select **Create starter template**. This adds a note called "Seasonal Note" to your templates folder and uses it for new season notes. The button only shows while no template is chosen. You get one of two versions:

- [With Templater](templates/Seasonal%20Note.md), if that plugin is on
- [Without Templater](templates/Seasonal%20Note%20%28without%20Templater%29.md), if it isn't

Change the headings as you like.

### With Templater

Keep the block at the top of the template, which reads the season from the note's title. These tags work anywhere below it:

| Tag | Result for `2026 Winter` |
| --- | --- |
| `<% season.name %>` | 2026 Winter |
| `<% season.label %>` | Winter |
| `<% season.previous.name %>` | 2026 Fall |
| `<% season.next.name %>` | 2027 Spring |
| `<% season.start.format("MMMM D, YYYY") %>` | December 1, 2026 |
| `<% season.end.format("MMMM D, YYYY") %>` | February 28, 2027 |
| `<% season.monthLinks.join(" - ") %>` | Links to the season's monthly notes |

### Without Templater

Use these placeholders: `{{title}}`, `{{season}}`, `{{year}}`, `{{previous}}`, `{{next}}`, `{{months}}`, `{{start}}`, `{{end}}` and `{{date}}` (the same as `start`). Dates can take a format, such as `{{start:MMMM D}}`.

## Season property

New daily, weekly, monthly and season notes get a `season` property, such as `season: 2026 Winter`. You don't need to change your templates, and a value that's already there is kept. You can turn this off in the settings.

A week or month that touches two seasons gets both, as a list. To stop Obsidian marking those lists as a type mismatch, set the property's type to **List**: select its icon in any note's properties, then **Property type → List**. Notes with a single season work as they are.

For notes you already have, run **Add season to existing notes**. It shows what would change and asks first. Notes with a different value are only updated if you turn that option on. You can stop at any time and run it again later.

### List a season's notes

Add this Base to a season note, or to its template. It has a view for monthly, weekly and daily notes:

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

## Privacy

Seasonal Notes makes no network requests, collects no data and doesn't access files outside your vault. It reads the settings of Periodic Notes and Daily notes to find your notes, but never changes them.

To find your notes and suggest folders and templates, it looks through the names and locations of the files in your vault. This stays on your device.

## For developers

- [API](docs/API.md): read seasons from templates and other plugins, or add a section to the Now panel
- [Contributing](CONTRIBUTING.md): build and test the plugin

## Credits

The calendar in the Now panel is adapted from [Calendar](https://github.com/liamcain/obsidian-calendar-plugin) by [Liam Cain](https://github.com/liamcain), used under the MIT License. His copyright and license notice is in [src/calendar.ts](src/calendar.ts), and is included in the released `main.js` and `styles.css`.

## License

[MIT](LICENSE)
