# Seasonal Notes API

`app.plugins.plugins["seasonal-notes"].api` has:

- `getSeason(title)`: the season for a note title, or `null`
- `getSeasonForDate(date)`: the season a date falls in, or `null` if the date is invalid
- `registerNowSection(section)`: adds a section to the Now panel, and returns a function that removes it
- `refreshNowPanel(id?)`: redraws one section, or all of them

A season has `name`, `label`, `key`, `year`, `start`, `end`, `previous`, `next`, `months` and `monthLinks` (such as `[[2026-12|Dec 26]]`). Dates are moment objects; `end` is the end of the season's last day.

## Adding a section to the Now panel

Another plugin can add a section from its `onload`. The `seasonal-notes:ready` event covers Seasonal Notes loading later or being reloaded.

```ts
let remove = () => {};
const add = (api) => {
	remove = api.registerNowSection({
		id: 'my-moon-plugin:phase',
		title: 'Moon',
		icon: 'moon', // optional
		order: 100, // optional: the built-in sections are 10, 20 and 30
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
