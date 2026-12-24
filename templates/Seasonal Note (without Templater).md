# {{title}}

[[{{previous}}]] | [[{{next}}]]

{{start:MMMM D, YYYY}} to {{end:MMMM D, YYYY}}

Months: {{months}}

## Focus

## Goals

- [ ] 

## Notes

## Review

### What went well?

### What would I change?

## Notes from this season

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
