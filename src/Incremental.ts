interface VisibleDay {
  dateKey: string;
  headingIndex: number;
  endIndex: number;
  adlTable: GoogleAppsScript.Document.Table | null;
  summary: GoogleAppsScript.Document.Paragraph | null;
  entryTable: GoogleAppsScript.Document.Table | null;
}

const MONTHS_: { [name: string]: string } = {
  January: '01',
  February: '02',
  March: '03',
  April: '04',
  May: '05',
  June: '06',
  July: '07',
  August: '08',
  September: '09',
  October: '10',
  November: '11',
  December: '12'
};

function documentHasDayHeadings_(doc: GoogleAppsScript.Document.Document): boolean {
  return listVisibleDays_(doc.getBody()).length > 0;
}

function applyIncomingEntries_(
  doc: GoogleAppsScript.Document.Document,
  incoming: ReportEntry[]
): void {
  const body = doc.getBody();
  updateGeneratedTimestamp_(body);
  removeNoEntries_(body);

  for (let i = 0; i < incoming.length; i++) {
    applyOneEntry_(body, incoming[i]);
  }

}

function updateGeneratedTimestamp_(body: GoogleAppsScript.Document.Body): void {
  const text = 'Generated ' + Utilities.formatDate(new Date(), CONFIG.timeZone, 'MMM d, yyyy h:mm a');
  for (let i = 0; i < body.getNumChildren(); i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) {
      continue;
    }
    const para = child.asParagraph();
    if (para.getText().indexOf('Generated ') === 0) {
      para.setText(text);
      para.editAsText().setItalic(true);
      para.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
      setParagraphSpacing_(para, 0, 6);
      return;
    }
  }
}

function removeNoEntries_(body: GoogleAppsScript.Document.Body): void {
  for (let i = body.getNumChildren() - 1; i >= 0; i--) {
    const child = body.getChild(i);
    if (child.getType() === DocumentApp.ElementType.PARAGRAPH && child.asParagraph().getText() === 'No entries.') {
      body.removeChild(child);
    }
  }
}

function dateKeyFromHeading_(text: string): string {
  const match = /^[A-Za-z]+, ([A-Za-z]+) (\d{1,2}), (\d{4})$/.exec(text.replace(/^\s+|\s+$/g, ''));
  if (!match || !MONTHS_[match[1]]) {
    return '';
  }
  const day = Number(match[2]) < 10 ? '0' + Number(match[2]) : String(Number(match[2]));
  return match[3] + '-' + MONTHS_[match[1]] + '-' + day;
}

function listVisibleDays_(body: GoogleAppsScript.Document.Body): VisibleDay[] {
  const days: VisibleDay[] = [];
  const n = stateSectionStart_(body);
  for (let i = 0; i < n; i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) {
      continue;
    }
    const para = child.asParagraph();
    if (para.getHeading() !== DocumentApp.ParagraphHeading.HEADING2) {
      continue;
    }
    const dateKey = dateKeyFromHeading_(para.getText());
    if (!dateKey) {
      continue;
    }
    days.push({
      dateKey: dateKey,
      headingIndex: i,
      endIndex: n,
      adlTable: null,
      summary: null,
      entryTable: null
    });
  }
  for (let d = 0; d < days.length; d++) {
    const end = d + 1 < days.length ? days[d + 1].headingIndex : n;
    days[d].endIndex = end;
    for (let i = days[d].headingIndex + 1; i < end; i++) {
      const child = body.getChild(i);
      if (child.getType() === DocumentApp.ElementType.TABLE) {
        const table = child.asTable();
        if (isAdlTable_(table)) {
          days[d].adlTable = table;
        } else if (table.getRow(0).getNumCells() === 2) {
          days[d].entryTable = table;
        }
      } else if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
        const text = child.asParagraph().getText();
        if (isWeightIncidentsLine_(text)) {
          days[d].summary = child.asParagraph();
        }
      }
    }
  }
  return days;
}

function isAdlTable_(table: GoogleAppsScript.Document.Table): boolean {
  if (table.getNumRows() < 1) {
    return false;
  }
  const row = table.getRow(0);
  if (row.getNumCells() !== CONFIG.adlColumns.length) {
    return false;
  }
  return row.getCell(0).getText().replace(/^\s+|\s+$/g, '') === CONFIG.adlColumns[0].label;
}

function isWeightIncidentsLine_(text: string): boolean {
  return /(^|\s)(Average weight:|Weight:)/.test(text) || text.indexOf('Incidents:') !== -1;
}

function applyOneEntry_(body: GoogleAppsScript.Document.Body, entry: ReportEntry): void {
  const blue = isInsertion_(body, entry);
  let days = listVisibleDays_(body);
  let day = findVisibleDay_(days, entry.dateKey);
  const dayIsNew = !day;

  if (!day) {
    insertNewDay_(body, entry, blue);
    days = listVisibleDays_(body);
    day = findVisibleDay_(days, entry.dateKey);
  }
  if (!day) {
    return;
  }

  updateDayHeader_(body, day, entry, blue || dayIsNew && blue, dayIsNew);

  if (entryHasPrintableData_(entry)) {
    placeEntry_(body, day, entry, blue);
  }
}

function findVisibleDay_(days: VisibleDay[], dateKey: string): VisibleDay | null {
  for (let i = 0; i < days.length; i++) {
    if (days[i].dateKey === dateKey) {
      return days[i];
    }
  }
  return null;
}

function isInsertion_(body: GoogleAppsScript.Document.Body, entry: ReportEntry): boolean {
  const days = listVisibleDays_(body);
  if (!days.length) {
    return false;
  }
  const last = days[days.length - 1];
  if (entry.dateKey < last.dateKey) {
    return true;
  }
  if (entry.dateKey > last.dateKey) {
    return false;
  }

  const day = findVisibleDay_(days, entry.dateKey);
  if (!day || day.dateKey !== last.dateKey || !day.entryTable) {
    return false;
  }

  const table = day.entryTable;
  const timeText = formatTimeOnly_(entry.effectiveTime);
  let match = -1;
  for (let r = 0; r < table.getNumRows(); r++) {
    const shown = table.getRow(r).getCell(0).getText().replace(/^\s+|\s+$/g, '');
    if (shown === timeText) {
      match = r;
    }
  }
  if (match !== -1) {
    return match !== table.getNumRows() - 1;
  }

  const minutes = timeMinutes_(timeText);
  for (let r = 0; r < table.getNumRows(); r++) {
    const shown = table.getRow(r).getCell(0).getText().replace(/^\s+|\s+$/g, '');
    if (timeMinutes_(shown) > minutes) {
      return true;
    }
  }
  return false;
}

function timeMinutes_(text: string): number {
  const match = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(String(text || '').replace(/^\s+|\s+$/g, ''));
  if (!match) {
    return -1;
  }
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') {
    hour += 12;
  }
  return hour * 60 + Number(match[2]);
}

function insertNewDay_(
  body: GoogleAppsScript.Document.Body,
  entry: ReportEntry,
  blue: boolean
): void {
  const days = listVisibleDays_(body);
  let index = stateSectionStart_(body);
  for (let i = 0; i < days.length; i++) {
    if (days[i].dateKey > entry.dateKey) {
      index = days[i].headingIndex;
      break;
    }
  }

  const heading = body.insertParagraph(index, formatDateHeading_(entry.dateKey));
  heading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
  heading.editAsText().setForegroundColor(blue ? COLOR_INSERTED : COLOR_DEFAULT);
  setParagraphSpacing_(heading, 8, 2);
  index++;

  const maxima = adlMaxima_([entry]);
  if (hasAnyAdl_(maxima)) {
    const header: string[] = [];
    const values: string[] = [];
    for (let i = 0; i < CONFIG.adlColumns.length; i++) {
      header.push(CONFIG.adlColumns[i].label);
      values.push(maxima[CONFIG.adlColumns[i].key] || '');
    }
    const table = body.insertTable(index, [header, values]);
    applyTableVerticalPadding_(table);
    styleAdlTable_(table);
    tightenTableParagraphs_(table);
    index = body.getChildIndex(table) + 1;
    if (minimumWeightText_([entry]) || unionIncidents_([entry]).length) {
      ensureBlankParagraphAfter_(body, table);
      index = body.getChildIndex(table) + 2;
    }
  }

  const weightText = minimumWeightText_([entry]);
  const incidents = unionIncidents_([entry]);
  if (weightText || incidents.length) {
    const parts: string[] = [];
    if (weightText) {
      parts.push(weightLabel_(weightText));
    }
    if (incidents.length) {
      parts.push('Incidents: ' + incidents.join(', '));
    }
    const p = index < body.getNumChildren()
      ? body.insertParagraph(index, parts.join('    '))
      : body.appendParagraph(parts.join('    '));
    p.editAsText().setForegroundColor(blue ? COLOR_INSERTED : COLOR_DEFAULT);
    styleWeightIncidentsLine_(p);
    applyNormalFontSize_(p, body);
    setParagraphSpacing_(p, 0, 2);
  }
}

function updateDayHeader_(
  body: GoogleAppsScript.Document.Body,
  day: VisibleDay,
  entry: ReportEntry,
  blue: boolean,
  dayIsNew: boolean
): void {
  if (dayIsNew) {
    return;
  }
  const color = blue ? COLOR_INSERTED : COLOR_DEFAULT;
  updateAdlHeader_(body, day, entry);
  updateWeightIncidents_(body, day, entry, color, blue);
}

function updateAdlHeader_(
  body: GoogleAppsScript.Document.Body,
  day: VisibleDay,
  entry: ReportEntry
): void {
  const keys: AdlKey[] = ['adlBathing', 'adlDressing', 'adlToileting', 'adlEating'];
  let incomingAny = false;
  for (let i = 0; i < keys.length; i++) {
    if (entry[keys[i]]) {
      incomingAny = true;
    }
  }
  if (!incomingAny) {
    return;
  }

  if (!day.adlTable) {
    const maxima = adlMaxima_([entry]);
    const header: string[] = [];
    const values: string[] = [];
    for (let i = 0; i < CONFIG.adlColumns.length; i++) {
      header.push(CONFIG.adlColumns[i].label);
      values.push(maxima[CONFIG.adlColumns[i].key] || '');
    }
    const table = body.insertTable(day.headingIndex + 1, [header, values]);
    applyTableVerticalPadding_(table);
    styleAdlTable_(table);
    tightenTableParagraphs_(table);
    day.adlTable = table;
    if (day.summary) {
      ensureBlankParagraphAfter_(body, table);
    }
    return;
  }

  const table = day.adlTable;
  if (table.getNumRows() < 2) {
    return;
  }
  const valueRow = table.getRow(1);
  let changed = false;
  for (let i = 0; i < keys.length && i < valueRow.getNumCells(); i++) {
    const cell = valueRow.getCell(i);
    const current = cell.getText().replace(/^\s+|\s+$/g, '');
    const next = entry[keys[i]];
    if (!next) {
      continue;
    }
    if (!current || adlRank_(next) > adlRank_(current)) {
      cell.setText(next);
      changed = true;
    }
  }
  if (changed) {
    styleAdlTable_(table);
  }
}

function updateWeightIncidents_(
  body: GoogleAppsScript.Document.Body,
  day: VisibleDay,
  entry: ReportEntry,
  color: string,
  blue: boolean
): void {
  const currentText = day.summary ? day.summary.getText() : '';
  const currentWeight = readDisplayedWeight_(currentText);
  const currentIncidents = readDisplayedIncidents_(currentText);

  let weight = currentWeight;
  if (entry.weight !== null && entry.weight !== undefined) {
    const incoming = Number(entry.weight);
    weight = weight === null ? incoming : Math.min(weight, incoming);
  }

  const incidents = unionIncidentLists_(currentIncidents, entry.incidents || []);
  const weightChanged = weight !== currentWeight || /Average weight:/.test(currentText);
  const incidentsChanged = incidents.join('|') !== currentIncidents.join('|');
  if (!weightChanged && !incidentsChanged && !(day.summary && /Average weight:/.test(currentText) && weight !== null)) {
    if (!(day.summary && /Average weight:/.test(day.summary.getText()))) {
      return;
    }
  }

  if (weight === null && !incidents.length) {
    return;
  }

  const parts: string[] = [];
  if (weight !== null) {
    parts.push(weightLabel_(formatWeightNumber_(weight)));
  }
  if (incidents.length) {
    parts.push('Incidents: ' + incidents.join(', '));
  }
  const text = parts.join('    ');

  if (day.summary) {
    const unchanged = day.summary.getText() === text;
    if (!unchanged) {
      day.summary.setText(text);
      if (blue || isBlueText_(day.summary)) {
        day.summary.editAsText().setForegroundColor(COLOR_INSERTED);
      } else {
        day.summary.editAsText().setForegroundColor(COLOR_DEFAULT);
      }
      styleWeightIncidentsLine_(day.summary);
    }
    return;
  }

  let index = day.headingIndex + 1;
  if (day.adlTable) {
    const blank = ensureBlankParagraphAfter_(body, day.adlTable);
    index = body.getChildIndex(blank) + 1;
  }
  const p = index < body.getNumChildren()
    ? body.insertParagraph(index, text)
    : body.appendParagraph(text);
  p.editAsText().setForegroundColor(color);
  styleWeightIncidentsLine_(p);
  applyNormalFontSize_(p, body);
  setParagraphSpacing_(p, 0, 2);
  day.summary = p;
}

function isBlankParagraph_(para: GoogleAppsScript.Document.Paragraph): boolean {
  return para.getText().replace(/\u00a0/g, '').replace(/^\s+|\s+$/g, '') === '';
}

function isBlueText_(para: GoogleAppsScript.Document.Paragraph): boolean {
  if (!para.getText()) {
    return false;
  }
  const color = para.editAsText().getForegroundColor();
  return !!color && color.toLowerCase() === COLOR_INSERTED.toLowerCase();
}

function readDisplayedWeight_(text: string): number | null {
  const match = /(?:Average weight:|Weight:)\s*([0-9]+(?:\.[0-9]+)?)/.exec(text);
  if (!match) {
    return null;
  }
  const n = Number(match[1]);
  return isNaN(n) ? null : n;
}

function readDisplayedIncidents_(text: string): string[] {
  const at = text.indexOf('Incidents:');
  if (at === -1) {
    return [];
  }
  const raw = text.substring(at + 'Incidents:'.length);
  const parts = raw.split(',');
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const label = parts[i].replace(/^\s+|\s+$/g, '');
    if (label) {
      out.push(label);
    }
  }
  return out;
}

function unionIncidentLists_(current: string[], incoming: string[]): string[] {
  const seen: { [label: string]: boolean } = {};
  const all = current.concat(incoming);
  for (let i = 0; i < all.length; i++) {
    if (all[i]) {
      seen[all[i]] = true;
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

function placeEntry_(
  body: GoogleAppsScript.Document.Body,
  day: VisibleDay,
  entry: ReportEntry,
  blue: boolean
): void {
  const timeText = formatTimeOnly_(entry.effectiveTime);
  let table = day.entryTable;

  if (!table) {
    let index = day.endIndex;
    const limit = stateSectionStart_(body);
    if (index > limit) {
      index = limit;
    }
    table = body.insertTable(index, [['', '']]);
    table.setBorderWidth(0);
    table.setColumnWidth(0, ENTRY_TIME_COLUMN_WIDTH);
    writeEntryRow_(table.getRow(0), entry, blue, body);
    applyTableVerticalPadding_(table);
    tightenTableParagraphs_(table);
    day.entryTable = table;
    return;
  }

  let match = -1;
  for (let r = 0; r < table.getNumRows(); r++) {
    const shown = table.getRow(r).getCell(0).getText().replace(/^\s+|\s+$/g, '');
    if (shown === timeText) {
      match = r;
    }
  }
  if (match !== -1) {
    appendToExistingEntry_(table.getRow(match), entry, blue, body);
    return;
  }

  let insertAt = table.getNumRows();
  const minutes = timeMinutes_(timeText);
  for (let r = 0; r < table.getNumRows(); r++) {
    const shown = table.getRow(r).getCell(0).getText().replace(/^\s+|\s+$/g, '');
    if (timeMinutes_(shown) > minutes) {
      insertAt = r;
      break;
    }
  }
  table.setColumnWidth(0, ENTRY_TIME_COLUMN_WIDTH);
  const row = table.insertTableRow(insertAt, table.getRow(0).copy());
  row.getCell(0).clear();
  row.getCell(1).clear();
  writeEntryRow_(row, entry, blue, body);
  applyTableVerticalPadding_(table);
  tightenTableParagraphs_(table);
}

function appendToExistingEntry_(
  row: GoogleAppsScript.Document.TableRow,
  entry: ReportEntry,
  blue: boolean,
  body: GoogleAppsScript.Document.Body
): void {
  const timePara = row.getCell(0).getChild(0).asParagraph();
  if (entry.flagForDoctor) {
    const timeRun = timePara.editAsText();
    timeRun.setForegroundColor(COLOR_FLAG);
    timeRun.setBold(true);
    timeRun.setUnderline(true);
  }

  const color = blue ? COLOR_INSERTED : COLOR_DEFAULT;
  const bodyCell = row.getCell(1);
  const empty = cellIsBlank_(bodyCell);

  if (entry.temperature !== null && entry.temperature !== undefined) {
    const text = 'Temperature: ' + formatTemperature_(entry.temperature);
    const para = empty ? bodyCell.getChild(0).asParagraph() : bodyCell.appendParagraph('');
    para.setText(text);
    para.editAsText().setForegroundColor(color);
    styleTemperatureLine_(para);
    applyNormalFontSize_(para, body);
  }

  const notes = notesText_(entry.notes);
  if (notes) {
    const usedFirst = !cellIsBlank_(bodyCell);
    writeNotesIntoCell_(bodyCell, notes, color, usedFirst);
  }

  const note = attachmentNote_(entry.attachmentCount);
  if (note) {
    let attachPara: GoogleAppsScript.Document.Paragraph;
    if (cellIsBlank_(bodyCell)) {
      attachPara = bodyCell.getChild(0).asParagraph();
      attachPara.setText(note);
    } else {
      attachPara = bodyCell.appendParagraph(note);
    }
    attachPara.editAsText().setBold(true);
    attachPara.editAsText().setForegroundColor(color);
    applyNormalFontSize_(attachPara, body);
  }

  for (let i = 0; i < bodyCell.getNumChildren(); i++) {
    const child = bodyCell.getChild(i);
    if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
      const para = child.asParagraph();
      if (
        para.getHeading() !== DocumentApp.ParagraphHeading.HEADING4 &&
        para.getHeading() !== DocumentApp.ParagraphHeading.HEADING5 &&
        para.getHeading() !== DocumentApp.ParagraphHeading.HEADING6
      ) {
        setParagraphSpacing_(para, 0, 0);
      }
    }
  }
}

function cellIsBlank_(cell: GoogleAppsScript.Document.TableCell): boolean {
  if (cell.getText().replace(/\u00a0/g, '').replace(/^\s+|\s+$/g, '')) {
    return false;
  }
  for (let i = 0; i < cell.getNumChildren(); i++) {
    if (cell.getChild(i).getType() === DocumentApp.ElementType.TABLE) {
      return false;
    }
  }
  return true;
}
