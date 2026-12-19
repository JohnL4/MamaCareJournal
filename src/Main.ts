/**
 * Fetch new CareLog rows and refresh the shared report Doc.
 */
function buildCareReport(): string {
  const doc = openOrCreateReportDoc_();
  let state = readReportState(doc) || emptyReportState_();
  const isFirstBuild = !state.entries.length && !state.lastEntryId;
  const lastEntryId = isFirstBuild ? null : state.lastEntryId;
  const records = fetchAirtableRecords(lastEntryId);
  const incoming: ReportEntry[] = [];
  for (let i = 0; i < records.length; i++) {
    const entry = normalizeRecord_(records[i]);
    if (entry) {
      incoming.push(entry);
    }
  }

  state = mergeIncomingEntries_(state, incoming, isFirstBuild);
  writeVisibleReport_(doc, state);
  writeReportState(doc, state);
  doc.saveAndClose();
  Logger.log('Report: ' + doc.getUrl());
  return doc.getUrl();
}

function openOrCreateReportDoc_(): GoogleAppsScript.Document.Document {
  const id = getReportDocId_();
  if (id) {
    return DocumentApp.openById(id);
  }
  const doc = DocumentApp.create(
    CONFIG.reportTitle + ' — ' +
    Utilities.formatDate(new Date(), CONFIG.timeZone, 'yyyy-MM-dd HH:mm')
  );
  setScriptProp_('REPORT_DOC_ID', doc.getId());
  Logger.log('Created Doc ID: ' + doc.getId());
  return doc;
}

/**
 * Install a daily trigger for buildCareReport. Safe to run more than once.
 */
function installDailyTrigger(): void {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'buildCareReport') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('buildCareReport').timeBased().everyDays(1).atHour(6).create();
}
