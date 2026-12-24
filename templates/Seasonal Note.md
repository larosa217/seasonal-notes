<%*
// Reads the season from this note's title, such as "2026 Winter".
// Keep this block at the top: the tags below use it.
const season = app.plugins.plugins["seasonal-notes"]?.api.getSeason(tp.file.title);
if (!season) throw new Error(`"${tp.file.title}" is not a season name, or Seasonal Notes is off`);
-%>
<%* /* Lines like this one are hints. They don't appear in your notes. */ -%>
# <% season.name %>

<%* /* Links to the seasons before and after this one. */ -%>
[[<% season.previous.name %>]] | [[<% season.next.name %>]]

<%* /* The first and last day. Change the format to suit: "D MMM" gives "1 Dec". */ -%>
<% season.start.format("MMMM D, YYYY") %> to <% season.end.format("MMMM D, YYYY") %>

<%* /* Links to the monthly notes. */ -%>
Months: <% season.monthLinks.join(" | ") %>

## Focus

## Goals

- [ ] 

## Notes

## Review

### What went well?

### What would I change?

## Notes from this season

<%* /* Switch between monthly, weekly and daily notes with the view menu. */ -%>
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
