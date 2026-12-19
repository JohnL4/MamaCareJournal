# Mama Care Journal Apps Script

Standalone Apps Script project that reads `CareLog` and writes a shared Google Doc. Caregivers open
the Doc only. They do not need Airtable access for the report.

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

## Apps Script setup

1. Open [https://script.google.com](https://script.google.com) and create a standalone project.
2. Replace the default files with the `.gs` files in this folder. Add `appsscript.json` from
   Project Settings if you use the editor copy-paste path, or push with clasp.
3. Project Settings → Script Properties:
   - `AIRTABLE_PAT` — the personal access token
   - optional `AIRTABLE_BASE_ID` — defaults to `appMdGQssem2YmPCi`
   - optional `REPORT_DOC_ID` — leave empty on first run; the script stores the new Doc id here
4. Run `buildCareReport` once and authorize Documents, Drive, and external requests.
5. Open the Doc URL from the execution log. Confirm the layout.
6. Share the Doc with readers. Do not give them edit access unless they should change the report.
7. After the layout is right, run `installDailyTrigger` once, or add a time-driven trigger for
   `buildCareReport`.

To point the script at a different Doc, set `REPORT_DOC_ID` to that Doc id. If the Doc has no state
block, the next run treats it as a first build and reads every CareLog row.

## clasp

From this folder, after `clasp login` and `clasp create --type standalone`:

```text
clasp push
```

Keep `.clasp.json` out of commits if it contains your script id and you do not want it published.

## Files

- `Config.gs` — base, view, field names, ADL and incident label order
- `Airtable.gs` — paginated fetch and record normalization
- `State.gs` — Doc state block with `lastEntryId` and inserted flags
- `Report.gs` — merge, aggregates, Doc layout
- `Main.gs` — `buildCareReport` and `installDailyTrigger`
