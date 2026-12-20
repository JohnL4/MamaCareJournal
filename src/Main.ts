/**
 * Fetch new CareLog rows and refresh the shared report Doc.
 */
function buildCareReport(e?: GoogleAppsScript.Events.TimeDriven): string {
  const doc = openOrCreateReportDoc_();
  const stored = readReportState(doc);
  const hasDays = documentHasDayHeadings_(doc);
  const isFirstBuild = !stored && !hasDays;
  let addedCount = 0;
  let lastEntryId = stored ? stored.lastEntryId : 0;

  if (isFirstBuild) {
    const records = fetchAirtableRecords(null);
    const entries = entriesFromRecords_(records);
    sortEntries_(entries);
    writeVisibleReport_(doc, entries);
    lastEntryId = maxEntryId_(entries) || maxRecordEntryId_(records);
    writeReportState(doc, { version: 2, lastEntryId: lastEntryId });
    addedCount = entries.length;
  } else if (!stored && hasDays) {
    Logger.log('Report has day headings but no state block; skipped to avoid duplicating entries.');
  } else {
    const records = fetchAirtableRecords(lastEntryId);
    const incoming = entriesFromRecords_(records);
    if (incoming.length > 0) {
      sortEntries_(incoming);
      applyIncomingEntries_(doc, incoming);
      lastEntryId = Math.max(lastEntryId, maxEntryId_(incoming), maxRecordEntryId_(records));
      writeReportState(doc, { version: 2, lastEntryId: lastEntryId });
      addedCount = incoming.length;
    } else {
      Logger.log('No new CareLog entries; document left unchanged.');
    }
  }

  const docId = doc.getId();
  const docUrl = doc.getUrl();
  doc.saveAndClose();
  Logger.log('Report: ' + docUrl);
  if (addedCount > 0 && isTimeDrivenRun_(e)) {
    notifyReportChanged_(docId, docUrl, addedCount, lastEntryId);
  } else if (addedCount > 0) {
    Logger.log('Manual run wrote new CareLog rows; notification skipped.');
  }
  return docUrl;
}

function isTimeDrivenRun_(e?: GoogleAppsScript.Events.TimeDriven): boolean {
  return !!(e && e.triggerUid && e.year);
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
 * Email the Doc owner and the script account after new CareLog rows are written.
 * A lookup or mail failure is logged and does not undo the Doc update.
 */
function notifyReportChanged_(docId: string, docUrl: string, addedCount: number, lastEntryId: number): void {
  try {
    const recipients = reportNoticeRecipients_(docId);
    if (!recipients.length) {
      Logger.log('No email address for the Doc owner or the script account; notification skipped.');
      return;
    }
    const entryWord = addedCount === 1 ? 'entry' : 'entries';
    MailApp.sendEmail(
      recipients.join(','),
      'Mama Care Journal updated',
      'Added ' + addedCount + ' CareLog ' + entryWord + '.\n' +
        'lastEntryId: ' + lastEntryId + '\n' +
        docUrl
    );
  } catch (err) {
    Logger.log('Report notification failed: ' + err);
  }
}

function reportNoticeRecipients_(docId: string): string[] {
  const recipients: string[] = [];
  const seen: { [email: string]: boolean } = {};

  function addRecipient_(email: string): void {
    const trimmed = String(email || '').replace(/^\s+|\s+$/g, '');
    if (!trimmed) {
      return;
    }
    const key = trimmed.toLowerCase();
    if (seen[key]) {
      return;
    }
    seen[key] = true;
    recipients.push(trimmed);
  }

  addRecipient_(lookupDocOwnerEmail_(docId));
  try {
    addRecipient_(Session.getEffectiveUser().getEmail() || '');
  } catch (err) {
    Logger.log('Script account email was not available: ' + err);
  }
  return recipients;
}

function lookupDocOwnerEmail_(docId: string): string {
  try {
    const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(docId) +
      '?fields=' + encodeURIComponent('owners(emailAddress)');
    const res = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    if (code >= 300) {
      Logger.log('Doc owner lookup failed: ' + code + ' ' + res.getContentText());
      return '';
    }
    const body = JSON.parse(res.getContentText()) as { owners?: { emailAddress?: string }[] };
    const owners = body.owners || [];
    if (!owners.length || !owners[0].emailAddress) {
      Logger.log('Doc owner email was not available.');
      return '';
    }
    return String(owners[0].emailAddress);
  } catch (err) {
    Logger.log('Doc owner lookup failed: ' + err);
    return '';
  }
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
