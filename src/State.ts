/**
 * Read the hidden rebuild state from the Doc body text.
 */
function readReportState(doc: GoogleAppsScript.Document.Document): ReportState | null {
  const text = doc.getBody().getText();
  const start = text.indexOf(STATE_BEGIN);
  const end = text.indexOf(STATE_END);
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }
  const json = text.substring(start + STATE_BEGIN.length, end).replace(/^\s+|\s+$/g, '');
  if (!json) {
    return null;
  }
  const state = JSON.parse(json) as ReportState;
  if (!state || typeof state !== 'object') {
    return null;
  }
  state.entries = state.entries || [];
  state.days = state.days || {};
  state.lastEntryId = Number(state.lastEntryId) || 0;
  return state;
}

/**
 * Append the hidden state block after the visible report.
 */
function writeReportState(doc: GoogleAppsScript.Document.Document, state: ReportState): void {
  const body = doc.getBody();
  body.appendPageBreak();
  const marker = body.appendParagraph(STATE_BEGIN);
  marker.editAsText().setFontSize(8).setForegroundColor('#999999');
  const payload = body.appendParagraph(JSON.stringify(state));
  payload.editAsText().setFontSize(8).setForegroundColor('#999999');
  const end = body.appendParagraph(STATE_END);
  end.editAsText().setFontSize(8).setForegroundColor('#999999');
}

function emptyReportState_(): ReportState {
  return {
    version: 1,
    lastEntryId: 0,
    days: {},
    entries: []
  };
}

function maxEntryId_(entries: ReportEntry[]): number {
  let max = 0;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].entryId > max) {
      max = entries[i].entryId;
    }
  }
  return max;
}
