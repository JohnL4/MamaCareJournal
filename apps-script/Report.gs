/**
 * Merge newly fetched rows into stored state and classify inserted vs appended.
 * @param {Object} state
 * @param {Object[]} incoming
 * @param {boolean} isFirstBuild
 * @return {Object}
 */
function mergeIncomingEntries_(state, incoming, isFirstBuild) {
  var previousEntries = state.entries.slice();
  var existingById = {};
  var previousDays = {};
  var previousHeaders = {};
  var i;
  for (i = 0; i < previousEntries.length; i++) {
    existingById[previousEntries[i].entryId] = true;
    previousDays[previousEntries[i].dateKey] = true;
  }
  var oldDate;
  for (oldDate in previousDays) {
    if (previousDays.hasOwnProperty(oldDate)) {
      previousHeaders[oldDate] = dayHeaderSnapshot_(entriesForDate_(previousEntries, oldDate));
    }
  }

  var added = [];
  for (i = 0; i < incoming.length; i++) {
    if (!existingById[incoming[i].entryId]) {
      added.push(incoming[i]);
      state.entries.push(incoming[i]);
    }
  }

  sortEntries_(state.entries);

  if (isFirstBuild) {
    state.days = {};
    for (i = 0; i < state.entries.length; i++) {
      state.entries[i].inserted = false;
      state.days[state.entries[i].dateKey] = { inserted: false, headerChanged: false };
    }
    state.lastEntryId = maxEntryId_(state.entries);
    return state;
  }

  var addedIds = {};
  for (i = 0; i < added.length; i++) {
    addedIds[added[i].entryId] = true;
  }

  var lastExistingDate = lastDateKey_(previousEntries);
  for (i = 0; i < state.entries.length; i++) {
    var entry = state.entries[i];
    if (addedIds[entry.entryId]) {
      entry.inserted = sortsBeforeExisting_(entry, previousEntries);
    }
  }

  for (i = 0; i < added.length; i++) {
    var dateKey = added[i].dateKey;
    if (!state.days[dateKey]) {
      state.days[dateKey] = { inserted: false, headerChanged: false };
    }
    if (!previousDays[dateKey]) {
      var appendedDay = !lastExistingDate || dateKey > lastExistingDate;
      state.days[dateKey].inserted = !appendedDay;
      state.days[dateKey].headerChanged = !appendedDay;
    }
  }

  for (oldDate in previousDays) {
    if (!previousDays.hasOwnProperty(oldDate)) {
      continue;
    }
    if (!state.days[oldDate]) {
      state.days[oldDate] = { inserted: false, headerChanged: false };
    }
    var nextHeader = dayHeaderSnapshot_(entriesForDate_(state.entries, oldDate));
    if (nextHeader !== previousHeaders[oldDate] && dayHasInsertedAddition_(state.entries, oldDate, addedIds)) {
      state.days[oldDate].headerChanged = true;
    }
  }

  state.lastEntryId = Math.max(state.lastEntryId || 0, maxEntryId_(state.entries));
  return state;
}

function sortsBeforeExisting_(entry, previousEntries) {
  var i;
  for (i = 0; i < previousEntries.length; i++) {
    if (compareEntries_(entry, previousEntries[i]) < 0) {
      return true;
    }
  }
  return false;
}

function dayHasInsertedAddition_(entries, dateKey, addedIds) {
  var i;
  for (i = 0; i < entries.length; i++) {
    if (entries[i].dateKey === dateKey && addedIds[entries[i].entryId] && entries[i].inserted) {
      return true;
    }
  }
  return false;
}

function lastDateKey_(entries) {
  if (!entries.length) {
    return '';
  }
  var max = entries[0].dateKey;
  var i;
  for (i = 1; i < entries.length; i++) {
    if (entries[i].dateKey > max) {
      max = entries[i].dateKey;
    }
  }
  return max;
}

function entriesForDate_(entries, dateKey) {
  var out = [];
  var i;
  for (i = 0; i < entries.length; i++) {
    if (entries[i].dateKey === dateKey) {
      out.push(entries[i]);
    }
  }
  return out;
}

function compareEntries_(a, b) {
  if (a.dateKey < b.dateKey) {
    return -1;
  }
  if (a.dateKey > b.dateKey) {
    return 1;
  }
  var ta = timeValue_(a.effectiveTime);
  var tb = timeValue_(b.effectiveTime);
  if (ta !== tb) {
    return ta - tb;
  }
  return a.entryId - b.entryId;
}

function sortEntries_(entries) {
  entries.sort(compareEntries_);
}

function timeValue_(iso) {
  if (!iso) {
    return 0;
  }
  var d = new Date(iso);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function dayHeaderSnapshot_(entries) {
  return JSON.stringify({
    adl: adlMaxima_(entries),
    weight: averageWeightText_(entries),
    incidents: unionIncidents_(entries)
  });
}

function adlRank_(label) {
  if (!label) {
    return -1;
  }
  return CONFIG.adlOrder.indexOf(label);
}

function adlMaxima_(entries) {
  var result = {
    adlBathing: '',
    adlDressing: '',
    adlToileting: '',
    adlEating: ''
  };
  var keys = ['adlBathing', 'adlDressing', 'adlToileting', 'adlEating'];
  var k;
  var i;
  for (k = 0; k < keys.length; k++) {
    var bestRank = -1;
    var bestLabel = '';
    var fallback = '';
    for (i = 0; i < entries.length; i++) {
      var label = entries[i][keys[k]];
      if (!label) {
        continue;
      }
      if (!fallback) {
        fallback = label;
      }
      var rank = adlRank_(label);
      if (rank > bestRank) {
        bestRank = rank;
        bestLabel = label;
      }
    }
    result[keys[k]] = bestLabel || fallback;
  }
  return result;
}

function hasAnyAdl_(maxima) {
  return !!(maxima.adlBathing || maxima.adlDressing || maxima.adlToileting || maxima.adlEating);
}

function unionIncidents_(entries) {
  var seen = {};
  var i;
  var j;
  for (i = 0; i < entries.length; i++) {
    var vals = entries[i].incidents || [];
    for (j = 0; j < vals.length; j++) {
      if (vals[j]) {
        seen[vals[j]] = true;
      }
    }
  }
  var out = [];
  for (i = 0; i < CONFIG.incidentOrder.length; i++) {
    if (seen[CONFIG.incidentOrder[i]]) {
      out.push(CONFIG.incidentOrder[i]);
      delete seen[CONFIG.incidentOrder[i]];
    }
  }
  var extra;
  for (extra in seen) {
    if (seen.hasOwnProperty(extra)) {
      out.push(extra);
    }
  }
  return out;
}

function averageWeightText_(entries) {
  var sum = 0;
  var n = 0;
  var i;
  for (i = 0; i < entries.length; i++) {
    if (entries[i].weight !== null && entries[i].weight !== undefined) {
      sum += Number(entries[i].weight);
      n++;
    }
  }
  if (!n) {
    return '';
  }
  var avg = sum / n;
  if (Math.abs(avg - Math.round(avg)) < 1e-9) {
    return String(Math.round(avg));
  }
  return avg.toFixed(1);
}

function attachmentNote_(count) {
  var n = Number(count) || 0;
  if (n <= 0) {
    return '';
  }
  return n === 1 ? '1 Attachment' : n + ' Attachments';
}

function formatTimeOnly_(iso) {
  if (!iso) {
    return '';
  }
  var d = new Date(iso);
  if (isNaN(d.getTime())) {
    return '';
  }
  return Utilities.formatDate(d, CONFIG.timeZone, 'h:mm a');
}

function formatDateHeading_(dateKey) {
  var parts = String(dateKey).split('-');
  if (parts.length !== 3) {
    return dateKey;
  }
  var d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 17, 0, 0));
  return Utilities.formatDate(d, CONFIG.timeZone, 'EEEE, MMMM d, yyyy');
}

function formatTemperature_(value) {
  return Number(value).toFixed(1);
}

/**
 * Rewrite the caregiver-facing report, leaving the body ready for the state block.
 * @param {GoogleAppsScript.Document.Document} doc
 * @param {Object} state
 */
function writeVisibleReport_(doc, state) {
  var body = doc.getBody();
  body.clear();

  var title = body.getChild(0).asParagraph();
  title.setText(CONFIG.reportTitle);
  title.setHeading(DocumentApp.ParagraphHeading.HEADING1);

  var generated = body.appendParagraph(
    'Generated ' + Utilities.formatDate(new Date(), CONFIG.timeZone, 'MMM d, yyyy h:mm a')
  );
  generated.setItalic(true);

  if (!state.entries.length) {
    body.appendParagraph('No entries.');
    return;
  }

  var groups = groupEntries_(state.entries);
  var g;
  for (g = 0; g < groups.length; g++) {
    writeDay_(body, groups[g], state.days[groups[g].dateKey] || {});
  }
}

function groupEntries_(entries) {
  var groups = [];
  var map = {};
  var i;
  for (i = 0; i < entries.length; i++) {
    var key = entries[i].dateKey;
    if (!map[key]) {
      map[key] = { dateKey: key, entries: [] };
      groups.push(map[key]);
    }
    map[key].entries.push(entries[i]);
  }
  return groups;
}

function writeDay_(body, group, dayState) {
  var dayBlue = !!dayState.inserted;
  var headerBlue = dayBlue || !!dayState.headerChanged;
  var dayEntries = group.entries;
  var maxima = adlMaxima_(dayEntries);
  var weightText = averageWeightText_(dayEntries);
  var incidents = unionIncidents_(dayEntries);

  var heading = body.appendParagraph(formatDateHeading_(group.dateKey));
  heading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
  heading.setForegroundColor(dayBlue ? COLOR_INSERTED : COLOR_DEFAULT);

  if (hasAnyAdl_(maxima)) {
    writeAdlTable_(body, maxima, headerBlue);
  }

  if (weightText || incidents.length) {
    writeWeightIncidents_(body, weightText, incidents, headerBlue);
  }

  var i;
  for (i = 0; i < dayEntries.length; i++) {
    writeEntry_(body, dayEntries[i], dayBlue || !!dayEntries[i].inserted);
  }
}

function writeAdlTable_(body, maxima, blue) {
  var color = blue ? COLOR_INSERTED : COLOR_DEFAULT;
  var header = [];
  var values = [];
  var i;
  for (i = 0; i < CONFIG.adlColumns.length; i++) {
    header.push(CONFIG.adlColumns[i].label);
    values.push(maxima[CONFIG.adlColumns[i].key] || '');
  }
  var table = body.appendTable([header, values]);
  table.setBorderWidth(1);
  styleTableRow_(table.getRow(0), color, true);
  styleTableRow_(table.getRow(1), color, false);
}

function styleTableRow_(row, color, bold) {
  var c;
  for (c = 0; c < row.getNumCells(); c++) {
    var para = row.getCell(c).getChild(0).asParagraph();
    var text = para.editAsText();
    if (text.getText()) {
      text.setForegroundColor(color);
      text.setBold(bold);
    }
  }
}

function writeWeightIncidents_(body, weightText, incidents, blue) {
  var parts = [];
  if (weightText) {
    parts.push('Average weight: ' + weightText);
  }
  if (incidents.length) {
    parts.push('Incidents: ' + incidents.join(', '));
  }
  var p = body.appendParagraph(parts.join('    '));
  p.setForegroundColor(blue ? COLOR_INSERTED : COLOR_DEFAULT);
}

function writeEntry_(body, entry, blue) {
  var table = body.appendTable([['', '']]);
  table.setBorderWidth(0);
  table.setColumnWidth(0, 78);

  var timeCell = table.getRow(0).getCell(0);
  var bodyCell = table.getRow(0).getCell(1);
  var timeText = formatTimeOnly_(entry.effectiveTime);
  var timePara = timeCell.getChild(0).asParagraph();
  timePara.setText(timeText);
  var timeRun = timePara.editAsText();
  if (entry.flagForDoctor) {
    timeRun.setForegroundColor(COLOR_FLAG);
    timeRun.setBold(true);
    timeRun.setUnderline(true);
  } else {
    timeRun.setForegroundColor(blue ? COLOR_INSERTED : COLOR_DEFAULT);
    timeRun.setBold(false);
    timeRun.setUnderline(false);
  }

  var color = blue ? COLOR_INSERTED : COLOR_DEFAULT;
  var usedFirst = false;

  if (entry.temperature !== null && entry.temperature !== undefined) {
    var tempPara = bodyCell.getChild(0).asParagraph();
    tempPara.setText('Temperature: ' + formatTemperature_(entry.temperature));
    tempPara.editAsText().setForegroundColor(color);
    usedFirst = true;
  }

  if (entry.notes) {
    writeNotesIntoCell_(bodyCell, entry.notes, color, usedFirst);
  } else if (!usedFirst) {
    bodyCell.getChild(0).asParagraph().clear();
  }

  var note = attachmentNote_(entry.attachmentCount);
  if (note) {
    var attachPara = bodyCell.appendParagraph(note);
    attachPara.editAsText().setBold(true);
    attachPara.editAsText().setForegroundColor(color);
  }

  body.appendParagraph('');
}

function writeNotesIntoCell_(cell, notes, color, usedFirst) {
  var lines = String(notes || '').split(/\n/);
  var i;
  for (i = 0; i < lines.length; i++) {
    var para;
    if (!usedFirst && i === 0) {
      para = cell.getChild(0).asParagraph();
      para.clear();
    } else {
      para = cell.appendParagraph('');
    }
    applyInlineMarkdown_(para, lines[i], color);
  }
  return true;
}

/**
 * Apply **bold**, *italic*, and _italic_ to a paragraph.
 * @param {GoogleAppsScript.Document.Paragraph} paragraph
 * @param {string} text
 * @param {string} color
 */
function applyInlineMarkdown_(paragraph, text, color) {
  var re = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g;
  var last = 0;
  var match;
  paragraph.clear();

  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      paragraph.appendText(text.substring(last, match.index));
    }
    var token = match[0];
    if (token.indexOf('**') === 0) {
      paragraph.appendText(token.substring(2, token.length - 2));
    } else {
      paragraph.appendText(token.substring(1, token.length - 1));
    }
    last = match.index + token.length;
  }
  if (last < text.length) {
    paragraph.appendText(text.substring(last));
  }

  var full = paragraph.editAsText();
  if (!full.getText()) {
    return;
  }
  full.setForegroundColor(color);
  full.setBold(false);
  full.setItalic(false);

  last = 0;
  re.lastIndex = 0;
  var cursor = 0;
  while ((match = re.exec(text)) !== null) {
    cursor += text.substring(last, match.index).length;
    var inner;
    var start;
    var end;
    if (match[0].indexOf('**') === 0) {
      inner = match[0].substring(2, match[0].length - 2);
      start = cursor;
      end = cursor + inner.length - 1;
      if (inner.length) {
        full.setBold(start, end, true);
      }
    } else {
      inner = match[0].substring(1, match[0].length - 1);
      start = cursor;
      end = cursor + inner.length - 1;
      if (inner.length) {
        full.setItalic(start, end, true);
      }
    }
    cursor += inner.length;
    last = match.index + match[0].length;
  }
}
