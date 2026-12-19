/**
 * Fetch new CareLog rows and refresh the shared report Doc.
 * @return {string} Doc URL
 */
function buildCareReport() {
  var doc = openOrCreateReportDoc_();
  var state = readReportState(doc) || emptyReportState_();
  var isFirstBuild = !state.entries.length && !state.lastEntryId;
  var lastEntryId = isFirstBuild ? null : state.lastEntryId;
  var records = fetchAirtableRecords(lastEntryId);
  var incoming = [];
  var i;
  for (i = 0; i < records.length; i++) {
    var entry = normalizeRecord_(records[i]);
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

function openOrCreateReportDoc_() {
  var id = getReportDocId_();
  if (id) {
    return DocumentApp.openById(id);
  }
  var doc = DocumentApp.create(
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
function installDailyTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  var i;
  for (i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'buildCareReport') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('buildCareReport').timeBased().everyDays(1).atHour(6).create();
}
