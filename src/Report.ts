/**
 * Merge newly fetched rows into stored state and classify inserted vs appended.
 */
function mergeIncomingEntries_(
  state: ReportState,
  incoming: ReportEntry[],
  isFirstBuild: boolean
): ReportState {
  const previousEntries = state.entries.slice();
  const existingById: { [entryId: number]: boolean } = {};
  const previousDays: { [dateKey: string]: boolean } = {};
  const previousHeaders: { [dateKey: string]: string } = {};
  for (let i = 0; i < previousEntries.length; i++) {
    existingById[previousEntries[i].entryId] = true;
    previousDays[previousEntries[i].dateKey] = true;
  }
  for (const oldDate in previousDays) {
    if (Object.prototype.hasOwnProperty.call(previousDays, oldDate)) {
      previousHeaders[oldDate] = dayHeaderSnapshot_(entriesForDate_(previousEntries, oldDate));
    }
  }

  const added: ReportEntry[] = [];
  for (let i = 0; i < incoming.length; i++) {
    if (!existingById[incoming[i].entryId]) {
      added.push(incoming[i]);
      state.entries.push(incoming[i]);
    }
  }

  sortEntries_(state.entries);

  if (isFirstBuild) {
    state.days = {};
    for (let i = 0; i < state.entries.length; i++) {
      state.entries[i].inserted = false;
      state.days[state.entries[i].dateKey] = { inserted: false, headerChanged: false };
    }
    state.lastEntryId = maxEntryId_(state.entries);
    return state;
  }

  const addedIds: { [entryId: number]: boolean } = {};
  for (let i = 0; i < added.length; i++) {
    addedIds[added[i].entryId] = true;
  }

  const lastExistingDate = lastDateKey_(previousEntries);
  for (let i = 0; i < state.entries.length; i++) {
    const entry = state.entries[i];
    if (addedIds[entry.entryId]) {
      entry.inserted = sortsBeforeExisting_(entry, previousEntries);
    }
  }

  for (let i = 0; i < added.length; i++) {
    const dateKey = added[i].dateKey;
    if (!state.days[dateKey]) {
      state.days[dateKey] = { inserted: false, headerChanged: false };
    }
    if (!previousDays[dateKey]) {
      const appendedDay = !lastExistingDate || dateKey > lastExistingDate;
      state.days[dateKey].inserted = !appendedDay;
      state.days[dateKey].headerChanged = !appendedDay;
    }
  }

  for (const oldDate in previousDays) {
    if (!Object.prototype.hasOwnProperty.call(previousDays, oldDate)) {
      continue;
    }
    if (!state.days[oldDate]) {
      state.days[oldDate] = { inserted: false, headerChanged: false };
    }
    const nextHeader = dayHeaderSnapshot_(entriesForDate_(state.entries, oldDate));
    if (nextHeader !== previousHeaders[oldDate] && dayHasInsertedAddition_(state.entries, oldDate, addedIds)) {
      state.days[oldDate].headerChanged = true;
    }
  }

  state.lastEntryId = Math.max(state.lastEntryId || 0, maxEntryId_(state.entries));
  return state;
}

function sortsBeforeExisting_(entry: ReportEntry, previousEntries: ReportEntry[]): boolean {
  for (let i = 0; i < previousEntries.length; i++) {
    if (compareEntries_(entry, previousEntries[i]) < 0) {
      return true;
    }
  }
  return false;
}

function dayHasInsertedAddition_(
  entries: ReportEntry[],
  dateKey: string,
  addedIds: { [entryId: number]: boolean }
): boolean {
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].dateKey === dateKey && addedIds[entries[i].entryId] && entries[i].inserted) {
      return true;
    }
  }
  return false;
}

function lastDateKey_(entries: ReportEntry[]): string {
  if (!entries.length) {
    return '';
  }
  let max = entries[0].dateKey;
  for (let i = 1; i < entries.length; i++) {
    if (entries[i].dateKey > max) {
      max = entries[i].dateKey;
    }
  }
  return max;
}

function entriesForDate_(entries: ReportEntry[], dateKey: string): ReportEntry[] {
  const out: ReportEntry[] = [];
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].dateKey === dateKey) {
      out.push(entries[i]);
    }
  }
  return out;
}

function compareEntries_(a: ReportEntry, b: ReportEntry): number {
  if (a.dateKey < b.dateKey) {
    return -1;
  }
  if (a.dateKey > b.dateKey) {
    return 1;
  }
  const ta = timeValue_(a.effectiveTime);
  const tb = timeValue_(b.effectiveTime);
  if (ta !== tb) {
    return ta - tb;
  }
  return a.entryId - b.entryId;
}

function sortEntries_(entries: ReportEntry[]): void {
  entries.sort(compareEntries_);
}

function timeValue_(iso: string): number {
  if (!iso) {
    return 0;
  }
  const d = new Date(iso);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function dayHeaderSnapshot_(entries: ReportEntry[]): string {
  return JSON.stringify({
    adl: adlMaxima_(entries),
    weight: averageWeightText_(entries),
    incidents: unionIncidents_(entries)
  });
}

function adlRank_(label: string): number {
  if (!label) {
    return -1;
  }
  return CONFIG.adlOrder.indexOf(label);
}

function adlMaxima_(entries: ReportEntry[]): AdlMaxima {
  const result: AdlMaxima = {
    adlBathing: '',
    adlDressing: '',
    adlToileting: '',
    adlEating: ''
  };
  const keys: AdlKey[] = ['adlBathing', 'adlDressing', 'adlToileting', 'adlEating'];
  for (let k = 0; k < keys.length; k++) {
    let bestRank = -1;
    let bestLabel = '';
    let fallback = '';
    for (let i = 0; i < entries.length; i++) {
      const label = entries[i][keys[k]];
      if (!label) {
        continue;
      }
      if (!fallback) {
        fallback = label;
      }
      const rank = adlRank_(label);
      if (rank > bestRank) {
        bestRank = rank;
        bestLabel = label;
      }
    }
    result[keys[k]] = bestLabel || fallback;
  }
  return result;
}

function hasAnyAdl_(maxima: AdlMaxima): boolean {
  return !!(maxima.adlBathing || maxima.adlDressing || maxima.adlToileting || maxima.adlEating);
}

function unionIncidents_(entries: ReportEntry[]): string[] {
  const seen: { [label: string]: boolean } = {};
  for (let i = 0; i < entries.length; i++) {
    const vals = entries[i].incidents || [];
    for (let j = 0; j < vals.length; j++) {
      if (vals[j]) {
        seen[vals[j]] = true;
      }
    }
  }
  const out: string[] = [];
  for (let i = 0; i < CONFIG.incidentOrder.length; i++) {
    if (seen[CONFIG.incidentOrder[i]]) {
      out.push(CONFIG.incidentOrder[i]);
      delete seen[CONFIG.incidentOrder[i]];
    }
  }
  for (const extra in seen) {
    if (Object.prototype.hasOwnProperty.call(seen, extra)) {
      out.push(extra);
    }
  }
  return out;
}

function averageWeightText_(entries: ReportEntry[]): string {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].weight !== null && entries[i].weight !== undefined) {
      sum += Number(entries[i].weight);
      n++;
    }
  }
  if (!n) {
    return '';
  }
  const avg = sum / n;
  if (Math.abs(avg - Math.round(avg)) < 1e-9) {
    return String(Math.round(avg));
  }
  return avg.toFixed(1);
}

function attachmentNote_(count: number): string {
  const n = Number(count) || 0;
  if (n <= 0) {
    return '';
  }
  return n === 1 ? '1 Attachment' : n + ' Attachments';
}

function formatTimeOnly_(iso: string): string {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return '';
  }
  return Utilities.formatDate(d, CONFIG.timeZone, 'h:mm a');
}

function formatDateHeading_(dateKey: string): string {
  const parts = String(dateKey).split('-');
  if (parts.length !== 3) {
    return dateKey;
  }
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 17, 0, 0));
  return Utilities.formatDate(d, CONFIG.timeZone, 'EEEE, MMMM d, yyyy');
}

function formatTemperature_(value: number): string {
  return Number(value).toFixed(1);
}

/**
 * Rewrite the caregiver-facing report, leaving the body ready for the state block.
 */
function writeVisibleReport_(doc: GoogleAppsScript.Document.Document, state: ReportState): void {
  const body = doc.getBody();
  body.clear();

  const title = body.getChild(0).asParagraph();
  title.setText(CONFIG.reportTitle);
  title.setHeading(DocumentApp.ParagraphHeading.HEADING1);

  const generated = body.appendParagraph(
    'Generated ' + Utilities.formatDate(new Date(), CONFIG.timeZone, 'MMM d, yyyy h:mm a')
  );
  generated.editAsText().setItalic(true);

  if (!state.entries.length) {
    body.appendParagraph('No entries.');
    return;
  }

  const groups = groupEntries_(state.entries);
  for (let g = 0; g < groups.length; g++) {
    writeDay_(body, groups[g], state.days[groups[g].dateKey] || { inserted: false, headerChanged: false });
  }
}

function groupEntries_(entries: ReportEntry[]): DayGroup[] {
  const groups: DayGroup[] = [];
  const map: { [dateKey: string]: DayGroup } = {};
  for (let i = 0; i < entries.length; i++) {
    const key = entries[i].dateKey;
    if (!map[key]) {
      map[key] = { dateKey: key, entries: [] };
      groups.push(map[key]);
    }
    map[key].entries.push(entries[i]);
  }
  return groups;
}

function writeDay_(
  body: GoogleAppsScript.Document.Body,
  group: DayGroup,
  dayState: DayState
): void {
  const dayBlue = !!dayState.inserted;
  const headerBlue = dayBlue || !!dayState.headerChanged;
  const dayEntries = group.entries;
  const maxima = adlMaxima_(dayEntries);
  const weightText = averageWeightText_(dayEntries);
  const incidents = unionIncidents_(dayEntries);

  const heading = body.appendParagraph(formatDateHeading_(group.dateKey));
  heading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
  heading.editAsText().setForegroundColor(dayBlue ? COLOR_INSERTED : COLOR_DEFAULT);

  if (hasAnyAdl_(maxima)) {
    writeAdlTable_(body, maxima, headerBlue);
  }

  if (weightText || incidents.length) {
    writeWeightIncidents_(body, weightText, incidents, headerBlue);
  }

  for (let i = 0; i < dayEntries.length; i++) {
    writeEntry_(body, dayEntries[i], dayBlue || !!dayEntries[i].inserted);
  }
}

function writeAdlTable_(
  body: GoogleAppsScript.Document.Body,
  maxima: AdlMaxima,
  blue: boolean
): void {
  const color = blue ? COLOR_INSERTED : COLOR_DEFAULT;
  const header: string[] = [];
  const values: string[] = [];
  for (let i = 0; i < CONFIG.adlColumns.length; i++) {
    header.push(CONFIG.adlColumns[i].label);
    values.push(maxima[CONFIG.adlColumns[i].key] || '');
  }
  const table = body.appendTable([header, values]);
  table.setBorderWidth(1);
  styleTableRow_(table.getRow(0), color, true);
  styleTableRow_(table.getRow(1), color, false);
}

function styleTableRow_(
  row: GoogleAppsScript.Document.TableRow,
  color: string,
  bold: boolean
): void {
  for (let c = 0; c < row.getNumCells(); c++) {
    const para = row.getCell(c).getChild(0).asParagraph();
    const text = para.editAsText();
    if (text.getText()) {
      text.setForegroundColor(color);
      text.setBold(bold);
    }
  }
}

function writeWeightIncidents_(
  body: GoogleAppsScript.Document.Body,
  weightText: string,
  incidents: string[],
  blue: boolean
): void {
  const parts: string[] = [];
  if (weightText) {
    parts.push('Average weight: ' + weightText);
  }
  if (incidents.length) {
    parts.push('Incidents: ' + incidents.join(', '));
  }
  const p = body.appendParagraph(parts.join('    '));
  p.editAsText().setForegroundColor(blue ? COLOR_INSERTED : COLOR_DEFAULT);
}

function writeEntry_(
  body: GoogleAppsScript.Document.Body,
  entry: ReportEntry,
  blue: boolean
): void {
  const table = body.appendTable([['', '']]);
  table.setBorderWidth(0);
  table.setColumnWidth(0, 78);

  const timeCell = table.getRow(0).getCell(0);
  const bodyCell = table.getRow(0).getCell(1);
  const timeText = formatTimeOnly_(entry.effectiveTime);
  const timePara = timeCell.getChild(0).asParagraph();
  timePara.setText(timeText);
  const timeRun = timePara.editAsText();
  if (entry.flagForDoctor) {
    timeRun.setForegroundColor(COLOR_FLAG);
    timeRun.setBold(true);
    timeRun.setUnderline(true);
  } else {
    timeRun.setForegroundColor(blue ? COLOR_INSERTED : COLOR_DEFAULT);
    timeRun.setBold(false);
    timeRun.setUnderline(false);
  }

  const color = blue ? COLOR_INSERTED : COLOR_DEFAULT;
  let usedFirst = false;

  if (entry.temperature !== null && entry.temperature !== undefined) {
    const tempPara = bodyCell.getChild(0).asParagraph();
    tempPara.setText('Temperature: ' + formatTemperature_(entry.temperature));
    tempPara.editAsText().setForegroundColor(color);
    usedFirst = true;
  }

  if (entry.notes) {
    writeNotesIntoCell_(bodyCell, entry.notes, color, usedFirst);
  } else if (!usedFirst) {
    bodyCell.getChild(0).asParagraph().clear();
  }

  const note = attachmentNote_(entry.attachmentCount);
  if (note) {
    const attachPara = bodyCell.appendParagraph(note);
    attachPara.editAsText().setBold(true);
    attachPara.editAsText().setForegroundColor(color);
  }

  body.appendParagraph('');
}

function writeNotesIntoCell_(
  cell: GoogleAppsScript.Document.TableCell,
  notes: string,
  color: string,
  usedFirst: boolean
): void {
  const lines = String(notes || '').split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    let para: GoogleAppsScript.Document.Paragraph;
    if (!usedFirst && i === 0) {
      para = cell.getChild(0).asParagraph();
      para.clear();
    } else {
      para = cell.appendParagraph('');
    }
    applyInlineMarkdown_(para, lines[i], color);
  }
}

/**
 * Apply **bold**, *italic*, and _italic_ to a paragraph.
 */
function applyInlineMarkdown_(
  paragraph: GoogleAppsScript.Document.Paragraph,
  text: string,
  color: string
): void {
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  paragraph.clear();

  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      paragraph.appendText(text.substring(last, match.index));
    }
    const token = match[0];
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

  const full = paragraph.editAsText();
  if (!full.getText()) {
    return;
  }
  full.setForegroundColor(color);
  full.setBold(false);
  full.setItalic(false);

  last = 0;
  re.lastIndex = 0;
  let cursor = 0;
  while ((match = re.exec(text)) !== null) {
    cursor += text.substring(last, match.index).length;
    let inner: string;
    let start: number;
    let end: number;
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
