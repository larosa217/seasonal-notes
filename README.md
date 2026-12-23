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
- **Daily and monthly notes**: formats and folders are detected from Periodic Notes, or from the core Daily notes plugin for daily notes. You can override each one. Those plugins' settings are only read, never changed.

## Commands

- **Open current season**
- **Open previous season** and **Open next season**: relative to the open season note, or to today if none is open
- **Open season by name**: pick a season, or type one like `2027 Spring`

A missing note is created from your template. Existing notes are found by title anywhere in the vault and are never overwritten.

## Templates

If Templater is enabled, it processes the template. Get the note's season from its title:

```
<%*
const season = app.plugins.plugins["seasonal-notes"].api.getSeason(tp.file.title);
-%>
<% season.months.map((m) => `[[${m.format("YYYY-MM")}|${m.format("MMM YY")}]]`).join(" - ") %>
```

Without Templater, these placeholders work: `{{title}}`, `{{season}}`, `{{year}}`, `{{previous}}`, `{{next}}`, `{{months}}`, `{{start}}`, `{{end}}` and `{{date}}` (same as start). Dates take a format, such as `{{start:MMMM D}}`.

## API

`app.plugins.plugins["seasonal-notes"].api` has:

- `getSeason(title)`: the season for a note title, or `null`
- `getSeasonForDate(date)`: the season a date falls in, or `null` if the date is invalid

A season has `name`, `label`, `key`, `year`, `start`, `end`, `previous`, `next` and `months`. Dates are moment objects; `end` is the end of the season's last day.

## Development

1. Run `npm install`.
2. To build straight into a test vault, put the vault's full path in a file called `.vault-path`. It isn't committed. Without it, `main.js` is built in this folder.
3. Run `npm run dev` to rebuild on every change, or `npm run build` for a production build. The Hot Reload plugin picks up changes once Seasonal Notes is enabled.
4. Run `npm test` and `npm run lint` to check your work.
