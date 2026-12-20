/**
 * Fetch new CareLog rows and refresh the shared report Doc.
 */
function buildCareReport(): string {
  const doc = openOrCreateReportDoc_();
  const stored = readReportState(doc);
  const hasDays = documentHasDayHeadings_(doc);
  const isFirstBuild = !stored && !hasDays;

  if (isFirstBuild) {
    const records = fetchAirtableRecords(null);
    const entries = entriesFromRecords_(records);
    sortEntries_(entries);
    writeVisibleReport_(doc, entries);
    writeReportState(doc, { version: 2, lastEntryId: maxEntryId_(entries) || maxRecordEntryId_(records) });
  } else if (!stored && hasDays) {
    Logger.log('Report has day headings but no state block; skipped to avoid duplicating entries.');
  } else {
    const lastEntryId = stored ? stored.lastEntryId : 0;
    const records = fetchAirtableRecords(lastEntryId);
    const incoming = entriesFromRecords_(records);
    if (incoming.length > 0) {
      sortEntries_(incoming);
      applyIncomingEntries_(doc, incoming);
      const nextId = Math.max(lastEntryId, maxEntryId_(incoming), maxRecordEntryId_(records));
      writeReportState(doc, { version: 2, lastEntryId: nextId });
    } else {
      Logger.log('No new CareLog entries; document left unchanged.');
    }
  }

  doc.saveAndClose();
  Logger.log('Report: ' + doc.getUrl());
  return doc.getUrl();
}

function entriesFromRecords_(records: AirtableRecord[]): ReportEntry[] {
  const incoming: ReportEntry[] = [];
  for (let i = 0; i < records.length; i++) {
    const entry = normalizeRecord_(records[i]);
    if (entry) {
      incoming.push(entry);
    }
  }
  return incoming;
}

function maxRecordEntryId_(records: AirtableRecord[]): number {
  let max = 0;
  for (let i = 0; i < records.length; i++) {
    const id = Number((records[i].fields || {})[CONFIG.fields.entryId]) || 0;
    if (id > max) {
      max = id;
    }
  }
  return max;
}

function openOrCreateReportDoc_(): GoogleAppsScript.Document.Document {
  const id = getReportDocId_();
  if (id) {
    return DocumentApp.openById(id);
  }
  const doc = DocumentApp.create(CONFIG.reportTitle);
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
  ScriptApp.newTrigger('buildCareReport')
    .timeBased()
    .everyDays(1)
    .atHour(12)
    .nearMinute(15)
    .inTimezone('America/New_York')
    .create();
}
