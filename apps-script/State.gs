/**
 * Read the hidden rebuild state from the Doc body text.
 * @param {GoogleAppsScript.Document.Document} doc
 * @return {Object|null}
 */
function readReportState(doc) {
  var text = doc.getBody().getText();
  var start = text.indexOf(STATE_BEGIN);
  var end = text.indexOf(STATE_END);
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }
  var json = text.substring(start + STATE_BEGIN.length, end).replace(/^\s+|\s+$/g, '');
  if (!json) {
    return null;
  }
  var state = JSON.parse(json);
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
 * @param {GoogleAppsScript.Document.Document} doc
 * @param {Object} state
 */
function writeReportState(doc, state) {
  var body = doc.getBody();
  body.appendPageBreak();
  var marker = body.appendParagraph(STATE_BEGIN);
  marker.setFontSize(8);
  marker.setForegroundColor('#999999');
  var payload = body.appendParagraph(JSON.stringify(state));
  payload.setFontSize(8);
  payload.setForegroundColor('#999999');
  var end = body.appendParagraph(STATE_END);
  end.setFontSize(8);
  end.setForegroundColor('#999999');
}

function emptyReportState_() {
  return {
    version: 1,
    lastEntryId: 0,
    days: {},
    entries: []
  };
}

function maxEntryId_(entries) {
  var max = 0;
  var i;
  for (i = 0; i < entries.length; i++) {
    if (entries[i].entryId > max) {
      max = entries[i].entryId;
    }
  }
  return max;
}
