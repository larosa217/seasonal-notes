# Seasonal Notes

An Obsidian plugin for seasonal planning notes: a seasonal alternative to quarterly notes. Works on desktop and mobile. In development; see [SPEC.md](SPEC.md).

## Naming

A season belongs to the year it starts in, so Dec 2026 to Feb 2027 is `2026 Winter`. The name format can use:

- `{season}`: the season's label, such as `Winter`
- `{year}`: the year the season starts in
- `{years}`: `2026-27` for a season that crosses into a new year, otherwise `2026`

The default is `{year} {season}`. For season-first names, use `{season} {years}`.

## Development

1. Run `npm install`.
2. To build straight into a test vault, put the vault's full path in a file called `.vault-path`. It isn't committed. Without it, `main.js` is built in this folder.
3. Run `npm run dev` to rebuild on every change, or `npm run build` for a production build. The Hot Reload plugin picks up changes once Seasonal Notes is enabled.
4. Run `npm test` and `npm run lint` to check your work.
