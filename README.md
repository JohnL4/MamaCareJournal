# Mama Care Journal

Standalone Apps Script project that reads `CareLog` and writes a shared Google Doc. Caregivers open
the Doc only. They do not need Airtable access for the report.

Sources are TypeScript in `src/`. `tsc` emits global JavaScript into `dist/` for `clasp push`.
Apps Script has no module loader, so the sources use no `import` or `export`.

## What the report shows

- Days grouped by `EffectiveDateOfIncident`, oldest first
- Day header: ADL maxima in a four-column table when any ADL value exists
- Same line: average weight when present, then incident labels; incidents omitted when none
- Each entry: effective time, optional temperature, Notes, then a bold attachment count
- Flagged entries: time in bold red underline
- Later backdated inserts: blue text

The first run reads the full `Grid view for Display`. Later runs fetch only rows with
`EntryID` greater than the high-water mark stored in the Doc.

Edits or deletes of already-ingested Airtable rows are not applied. Build a new Doc if you need a
full rebuild.

## Airtable token

1. Open [https://airtable.com/create/tokens](https://airtable.com/create/tokens).
2. Create a token with scope `data.records:read`.
3. Add only the **Mama Care Log** base.
4. Copy the full token once. Do not commit it or paste it into chat.

## Build and deploy

1. Enable the Apps Script API at
   [https://script.google.com/home/usersettings](https://script.google.com/home/usersettings).
2. `npm install`
3. `clasp login` with the limited scopes already chosen.
4. `clasp create --type standalone --rootDir dist`, or clone an existing script id with the same
   `rootDir`.
5. `npm run build`
6. `clasp push`
7. In the Apps Script editor, set Script Property `AIRTABLE_PAT`. Optional:
   `AIRTABLE_BASE_ID`, `REPORT_DOC_ID`.
8. Run `buildCareReport` once and authorize Documents, Drive, external requests, and triggers.
9. Open the Doc URL from the execution log. Confirm the layout.
10. Share the Doc with readers. Do not give them edit access unless they should change the report.
11. After the layout is right, run `installDailyTrigger` once, or add a time-driven trigger for
    `buildCareReport`.

Later deploys: `npm run build` then `clasp push`. Do not edit generated files in the web editor.

To point the script at a different Doc, set `REPORT_DOC_ID` to that Doc id. If the Doc has no state
block, the next run treats it as a first build and reads every CareLog row.

Keep `.clasp.json` out of commits if it contains your script id and you do not want it published.
`clasp` is a global install, not a project dependency.

## Files

- `src/types.ts` — shared report and Airtable shapes
- `src/Config.ts` — base, view, field names, ADL and incident label order
- `src/Airtable.ts` — paginated fetch and record normalization
- `src/State.ts` — Doc state block with `lastEntryId`, inserted flags, and a warning for human editors not to
  delete the block
- `src/Report.ts` — merge, aggregates, Doc layout
- `src/Main.ts` — `buildCareReport` and `installDailyTrigger`
- `apps-script/appsscript.json` — Apps Script manifest copied into `dist/` by the build
