# Mama Care Journal

Standalone Apps Script project that reads `CareLog` and writes a shared Google Doc. Caregivers open
the Doc only. They do not need Airtable access for the report.

`buildCareReport` runs in Apps Script, from the editor or the daily trigger. `clasp` only creates
the script project and pushes source.

## Architecture

Sources are TypeScript in `src/`, with no `import` or `export`. `npm run build` is defined in
`package.json` and writes `dist/`, including a copy of `apps-script/appsscript.json`. `clasp push`
uploads `dist/`. Base, view, and field names are in `src/Config.ts`. Secrets and the Doc id stay in
Script Properties: required `AIRTABLE_PAT`; optional `AIRTABLE_BASE_ID` and `REPORT_DOC_ID`. If
`REPORT_DOC_ID` is unset, the first run creates the Doc and stores its id.

```mermaid
flowchart LR
  srcTs[src TypeScript] --> tsc[npm run build]
  manifest[appsscript.json] --> tsc
  tsc --> distJs[dist JavaScript]
  distJs --> claspPush[clasp push]
  claspPush --> gas[Apps Script project]
  airtable[Airtable CareLog] --> gas
  gas <--> doc[Shared Google Doc]
```

Run behavior is in `src/Main.ts`:

- No state block and no day headings: first build of every row in the configured view.
- Later runs with new rows: insert them into the existing Doc, then update the generated-at line
  and the state block.
- No new rows: leave the Doc unchanged, including the generated-at line and the state block.
- Day headings present and state block missing: skip, so existing entries are not duplicated.
- After the daily trigger writes new CareLog rows, email the Doc owner and the account the
  script runs as. One email is sent when those addresses match. Sharees are not emailed. An
  editor run updates the Doc and does not send. A mail failure does not undo the Doc update.

The state block is described in `src/State.ts`. It stores `lastEntryId` and a warning for editors
not to delete it.

Edits or deletes of already-ingested Airtable rows are not applied. A full rebuild needs a new Doc
with no day headings and no state block.

## What the report shows

- Days grouped by `EffectiveDateOfIncident`, oldest first
- Day header: ADL maxima in a four-column table when any ADL value exists
- ADL value cells use a background for Independent, Prompted or Set Up, Hands-on Assistance,
  and Unable. Empty ADL cells stay unfilled. ADL table text stays at the default color.
- A blank line separates the ADL table from the Weight/Incidents line when both are present.
- Same line: minimum weight when present, then incident labels; incidents omitted when none.
  `Weight:` and `Incidents:` are bold.
- Each entry: effective time, optional temperature with bold `Temperature:`, Notes, then a bold
  attachment count
- Entries flagged for discussion with a healthcare provider: time in bold red underline
- Later insertions before existing report content: blue text. An entry appended at the end is not.

## Permissions

### Airtable token

The minimum token can list records. The account that creates it needs at least read-only access to
the base.

1. Open [https://airtable.com/create/tokens](https://airtable.com/create/tokens).
2. Create a token with scope `data.records:read`.
3. Add only the **Mama Care Log** base.
4. Copy the full token once. Do not commit it or paste it into chat.

### Apps Script

The minimum set is `oauthScopes` in `apps-script/appsscript.json`. Grant every scope in that list
when `buildCareReport` or `installDailyTrigger` asks. `buildCareReport` needs Documents, per-file
Drive, external requests, send-mail, and the script account email. `script.scriptapp` is for
`installDailyTrigger` and unattended daily runs. The manifest does not request access to every
Drive file. After a scope change, run `buildCareReport` once and grant the new scopes before the
daily trigger runs again.

### clasp

`clasp` is only for install and source push. The minimum for `clasp create`, `clasp clone`, and
`clasp push` is:

- `https://www.googleapis.com/auth/script.projects`
- `https://www.googleapis.com/auth/drive.file`
- `https://www.googleapis.com/auth/drive.metadata.readonly`

`https://www.googleapis.com/auth/logging.read` is optional, and only for `clasp logs`. This project
does not need `script.deployments`, `script.webapp.deploy`, `service.management`, or
`cloud-platform`.

Default `clasp login` asks for the broader bundle in
[clasp login documentation](https://github.com/google/clasp#login). If Google allows a partial
grant, leave the unneeded items unchecked. If create or push fails after a partial grant, log in
again and add only the scope the failure requires. `clasp login --use-project-scopes` authorizes
the Apps Script manifest. Those scopes do not replace `script.projects`, so they are not a
substitute for a push login.

## Build and deploy

1. Sign in to the Google account that will own the script and that `clasp` will use.
2. Open [https://script.google.com/home/usersettings](https://script.google.com/home/usersettings).
3. Turn **Google Apps Script API** on. The setting is off by default. It lets authorized apps,
   including `clasp`, create and update script projects. See
   [Grant third-party applications access](https://developers.google.com/apps-script/api/how-tos/enable).
4. `npm install`
5. `clasp login` with the minimum `clasp` scopes above.
6. `clasp create --type standalone --rootDir dist`, or clone an existing script id with the same
   `rootDir`.
7. `npm run build`
8. `clasp push`. If create, clone, or push reports that the Script API is not enabled, confirm the
   toggle is on for the same account. `clasp show-authorized-user` prints the account `clasp` is
   using.
9. In the Apps Script editor, set Script Property `AIRTABLE_PAT`. Optional: `AIRTABLE_BASE_ID`,
   `REPORT_DOC_ID`.
10. Run `buildCareReport` once and grant every scope in `apps-script/appsscript.json`.
11. Open the Doc URL from the execution log. Confirm the layout.
12. Share the Doc with readers. Do not give them edit access unless they should change the report.
13. After the layout is right, run `installDailyTrigger` once, or add a time-driven trigger for
    `buildCareReport`.

Later deploys: `npm run build` then `clasp push`. Do not edit generated files in the web editor.

To point the script at a different Doc, set `REPORT_DOC_ID` to that Doc id. Run behavior for a Doc
that is missing a state block is listed under Architecture.

`.clasp.json` and `.clasprc.json` are listed in `.gitignore`. `clasp` is a global install, not a
project dependency.

## Files

- `src/types.ts` — report and Airtable shapes
- `src/Config.ts` — base, view, field names, labels, state markers
- `src/Airtable.ts` — paginated CareLog fetch and record normalization
- `src/State.ts` — state block with `lastEntryId` and the deletion warning
- `src/Report.ts` — first-build layout, sorting, and shared formatting
- `src/Incremental.ts` — insert new rows into an existing report
- `src/Main.ts` — `buildCareReport`, owner notification, and `installDailyTrigger`
- `apps-script/appsscript.json` — manifest and OAuth scopes, copied into `dist/`
