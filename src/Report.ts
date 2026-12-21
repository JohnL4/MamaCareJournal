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

function minimumWeight_(entries: ReportEntry[]): number | null {
  let min: number | null = null;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].weight !== null && entries[i].weight !== undefined) {
      const value = Number(entries[i].weight);
      if (min === null || value < min) {
        min = value;
      }
    }
  }
  return min;
}

function formatWeightNumber_(value: number): string {
  if (Math.abs(value - Math.round(value)) < 1e-9) {
    return String(Math.round(value));
  }
  return value.toFixed(1);
}

function minimumWeightText_(entries: ReportEntry[]): string {
  const min = minimumWeight_(entries);
  return min === null ? '' : formatWeightNumber_(min);
}

function weightLabel_(value: string): string {
  return 'Weight: ' + value + ' lbs';
}

function boldPrefix_(run: GoogleAppsScript.Document.Text, label: string): void {
  const text = run.getText();
  const at = text.indexOf(label);
  if (at < 0) {
    return;
  }
  run.setBold(at, at + label.length - 1, true);
}

function styleWeightIncidentsLine_(paragraph: GoogleAppsScript.Document.Paragraph): void {
  const run = paragraph.editAsText();
  if (!run.getText()) {
    return;
  }
  run.setBold(false);
  boldPrefix_(run, 'Weight:');
  boldPrefix_(run, 'Incidents:');
}

function styleTemperatureLine_(paragraph: GoogleAppsScript.Document.Paragraph): void {
  const run = paragraph.editAsText();
  if (!run.getText()) {
    return;
  }
  run.setBold(false);
  boldPrefix_(run, 'Temperature:');
}

function attachmentNote_(count: number): string {
  const n = Number(count) || 0;
  if (n <= 0) {
    return '';
  }
  return n === 1 ? '1 Attachment' : n + ' Attachments';
}

function notesText_(notes: string): string {
  return String(notes || '').replace(/^\s+|\s+$/g, '');
}

function entryHasPrintableData_(entry: ReportEntry): boolean {
  if (entry.flagForDoctor) {
    return true;
  }
  if (entry.temperature !== null && entry.temperature !== undefined) {
    return true;
  }
  if (notesText_(entry.notes)) {
    return true;
  }
  return (Number(entry.attachmentCount) || 0) > 0;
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
 * Write the caregiver-facing report for a first build.
 */
function writeVisibleReport_(doc: GoogleAppsScript.Document.Document, entries: ReportEntry[]): void {
  const body = doc.getBody();
  body.clear();

  const title = body.getChild(0).asParagraph();
  title.setText(CONFIG.reportTitle);
  title.setHeading(DocumentApp.ParagraphHeading.TITLE);
  title.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  setParagraphSpacing_(title, 0, 0);

  const generated = body.appendParagraph(
    'Generated ' + Utilities.formatDate(new Date(), CONFIG.timeZone, 'MMM d, yyyy h:mm a')
  );
  generated.editAsText().setItalic(true);
  generated.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  setParagraphSpacing_(generated, 0, 6);

  if (!entries.length) {
    body.appendParagraph('No entries.');
    return;
  }

  const groups = groupEntries_(entries);
  for (let g = 0; g < groups.length; g++) {
    writeDay_(body, groups[g], { inserted: false, headerChanged: false });
  }

  const leftover = trailingEmptyParagraph_(body);
  if (leftover) {
    collapseEmptyParagraph_(leftover);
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
  const weightText = minimumWeightText_(dayEntries);
  const incidents = unionIncidents_(dayEntries);

  const heading = appendOrReuseParagraph_(body, formatDateHeading_(group.dateKey));
  heading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
  heading.editAsText().setForegroundColor(dayBlue ? COLOR_INSERTED : COLOR_DEFAULT);
  setParagraphSpacing_(heading, 8, 2);

  if (hasAnyAdl_(maxima)) {
    writeAdlTable_(body, maxima);
  }

  const printable: ReportEntry[] = [];
  for (let i = 0; i < dayEntries.length; i++) {
    if (entryHasPrintableData_(dayEntries[i])) {
      printable.push(dayEntries[i]);
    }
  }

  if (weightText || incidents.length) {
    writeWeightIncidents_(body, weightText, incidents, headerBlue, hasAnyAdl_(maxima));
  } else if (hasAnyAdl_(maxima) && printable.length) {
    const spacer = trailingEmptyParagraph_(body);
    if (spacer) {
      collapseEmptyParagraph_(spacer);
    }
  }

  if (printable.length) {
    writeDayEntries_(body, printable, dayBlue);
  }
}

function writeAdlTable_(
  body: GoogleAppsScript.Document.Body,
  maxima: AdlMaxima
): void {
  const header: string[] = [];
  const values: string[] = [];
  for (let i = 0; i < CONFIG.adlColumns.length; i++) {
    header.push(CONFIG.adlColumns[i].label);
    values.push(maxima[CONFIG.adlColumns[i].key] || '');
  }
  const table = body.appendTable([header, values]);
  applyTableVerticalPadding_(table);
  styleAdlTable_(table);
  tightenTableParagraphs_(table);
}

function styleAdlTable_(table: GoogleAppsScript.Document.Table): void {
  table.setBorderWidth(ADL_BORDER_WIDTH);
  table.setBorderColor(COLOR_ADL_BORDER);
  if (table.getNumRows() < 1) {
    return;
  }
  const header = table.getRow(0);
  for (let c = 0; c < header.getNumCells(); c++) {
    const para = header.getCell(c).getChild(0).asParagraph();
    const text = para.editAsText();
    if (text.getText()) {
      text.setBold(true);
    }
  }
  if (table.getNumRows() < 2) {
    return;
  }
  styleAdlValueRow_(table.getRow(1));
}

function styleAdlValueRow_(row: GoogleAppsScript.Document.TableRow): void {
  for (let c = 0; c < row.getNumCells(); c++) {
    const cell = row.getCell(c);
    const label = cell.getText().replace(/^\s+|\s+$/g, '');
    if (!label) {
      continue;
    }
    const para = cell.getChild(0).asParagraph();
    const text = para.editAsText();
    if (text.getText()) {
      text.setBold(false);
    }
    const background = ADL_BACKGROUNDS[label];
    if (background) {
      cell.setBackgroundColor(background);
    }
  }
}

function ensureBlankParagraphAfter_(
  body: GoogleAppsScript.Document.Body,
  element: GoogleAppsScript.Document.Element
): GoogleAppsScript.Document.Paragraph {
  const index = body.getChildIndex(element) + 1;
  if (index < body.getNumChildren()) {
    const next = body.getChild(index);
    if (next.getType() === DocumentApp.ElementType.PARAGRAPH && isBlankParagraph_(next.asParagraph())) {
      return next.asParagraph();
    }
  }
  return body.insertParagraph(index, '');
}

function setParagraphSpacing_(
  paragraph: GoogleAppsScript.Document.Paragraph | GoogleAppsScript.Document.ListItem,
  before: number,
  after: number
): void {
  paragraph.setSpacingBefore(before);
  paragraph.setSpacingAfter(after);
}

const ENTRY_TIME_COLUMN_WIDTH = 65;

function normalFontSize_(body: GoogleAppsScript.Document.Body): number {
  const attrs = body.getHeadingAttributes(DocumentApp.ParagraphHeading.NORMAL);
  const size = attrs ? attrs[DocumentApp.Attribute.FONT_SIZE] : null;
  return typeof size === 'number' && size > 0 ? size : 11;
}

function bodyFromElement_(element: GoogleAppsScript.Document.Element): GoogleAppsScript.Document.Body {
  let current: GoogleAppsScript.Document.ContainerElement | null = element.getParent();
  while (current && current.getType() !== DocumentApp.ElementType.BODY_SECTION) {
    current = current.getParent();
  }
  if (!current) {
    throw new Error('Report body was not found.');
  }
  return current.asBody();
}

function applyNormalFontSize_(
  paragraph: GoogleAppsScript.Document.Paragraph,
  body: GoogleAppsScript.Document.Body
): void {
  const run = paragraph.editAsText();
  if (run.getText()) {
    run.setFontSize(normalFontSize_(body));
  }
}

function tightenTableParagraphs_(table: GoogleAppsScript.Document.Table): void {
  for (let r = 0; r < table.getNumRows(); r++) {
    const row = table.getRow(r);
    for (let c = 0; c < row.getNumCells(); c++) {
      const cell = row.getCell(c);
      for (let i = 0; i < cell.getNumChildren(); i++) {
        const child = cell.getChild(i);
        if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
          const para = child.asParagraph();
          const heading = para.getHeading();
          if (
            heading !== DocumentApp.ParagraphHeading.HEADING4 &&
            heading !== DocumentApp.ParagraphHeading.HEADING5 &&
            heading !== DocumentApp.ParagraphHeading.HEADING6
          ) {
            setParagraphSpacing_(para, 0, 0);
          }
        }
      }
    }
  }
}

function applyTableVerticalPadding_(table: GoogleAppsScript.Document.Table): void {
  const pad = 5.5;
  for (let r = 0; r < table.getNumRows(); r++) {
    const row = table.getRow(r);
    for (let c = 0; c < row.getNumCells(); c++) {
      const cell = row.getCell(c);
      cell.setPaddingTop(pad);
      cell.setPaddingBottom(pad);
    }
  }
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
  blue: boolean,
  afterAdl: boolean
): void {
  const parts: string[] = [];
  if (weightText) {
    parts.push(weightLabel_(weightText));
  }
  if (incidents.length) {
    parts.push('Incidents: ' + incidents.join(', '));
  }
  const text = parts.join('    ');
  let p: GoogleAppsScript.Document.Paragraph;
  if (afterAdl) {
    const table = lastAdlTable_(body);
    if (table) {
      ensureBlankParagraphAfter_(body, table);
    }
    p = body.appendParagraph(text);
    const run = p.editAsText();
    if (run.getText()) {
      run.setFontSize(normalFontSize_(body));
      run.setBold(false);
    }
  } else {
    p = appendOrReuseParagraph_(body, text);
  }
  p.editAsText().setForegroundColor(blue ? COLOR_INSERTED : COLOR_DEFAULT);
  styleWeightIncidentsLine_(p);
  setParagraphSpacing_(p, 0, 2);
}

function lastAdlTable_(body: GoogleAppsScript.Document.Body): GoogleAppsScript.Document.Table | null {
  for (let i = body.getNumChildren() - 1; i >= 0; i--) {
    const child = body.getChild(i);
    if (child.getType() === DocumentApp.ElementType.TABLE && isAdlTable_(child.asTable())) {
      return child.asTable();
    }
    if (child.getType() === DocumentApp.ElementType.PARAGRAPH && child.asParagraph().getText()) {
      return null;
    }
  }
  return null;
}

function writeDayEntries_(
  body: GoogleAppsScript.Document.Body,
  entries: ReportEntry[],
  dayBlue: boolean
): void {
  const rows: string[][] = [];
  for (let i = 0; i < entries.length; i++) {
    rows.push(['', '']);
  }
  const table = body.appendTable(rows);
  table.setBorderWidth(0);
  table.setColumnWidth(0, ENTRY_TIME_COLUMN_WIDTH);
  for (let i = 0; i < entries.length; i++) {
    writeEntryRow_(table.getRow(i), entries[i], dayBlue || !!entries[i].inserted, body);
  }
  applyTableVerticalPadding_(table);
  tightenTableParagraphs_(table);
}

function writeEntryRow_(
  row: GoogleAppsScript.Document.TableRow,
  entry: ReportEntry,
  blue: boolean,
  body: GoogleAppsScript.Document.Body
): void {
  const timeCell = row.getCell(0);
  const bodyCell = row.getCell(1);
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
  applyNormalFontSize_(timePara, body);

  const color = blue ? COLOR_INSERTED : COLOR_DEFAULT;
  let usedFirst = false;

  if (entry.temperature !== null && entry.temperature !== undefined) {
    const tempPara = bodyCell.getChild(0).asParagraph();
    tempPara.setText('Temperature: ' + formatTemperature_(entry.temperature));
    tempPara.editAsText().setForegroundColor(color);
    styleTemperatureLine_(tempPara);
    applyNormalFontSize_(tempPara, body);
    usedFirst = true;
  }

  const notes = notesText_(entry.notes);
  if (notes) {
    writeNotesIntoCell_(bodyCell, notes, color, usedFirst);
  }

  const note = attachmentNote_(entry.attachmentCount);
  if (note) {
    let attachPara: GoogleAppsScript.Document.Paragraph;
    if (!usedFirst && !notes) {
      attachPara = bodyCell.getChild(0).asParagraph();
      attachPara.setText(note);
    } else {
      attachPara = bodyCell.appendParagraph(note);
    }
    attachPara.editAsText().setBold(true);
    attachPara.editAsText().setForegroundColor(color);
    applyNormalFontSize_(attachPara, body);
  } else if (!usedFirst && !notes) {
    bodyCell.getChild(0).asParagraph().clear();
  }
}

function trailingEmptyParagraph_(
  body: GoogleAppsScript.Document.Body
): GoogleAppsScript.Document.Paragraph | null {
  const n = body.getNumChildren();
  if (!n) {
    return null;
  }
  const last = body.getChild(n - 1);
  if (last.getType() !== DocumentApp.ElementType.PARAGRAPH) {
    return null;
  }
  const para = last.asParagraph();
  return para.getText() ? null : para;
}

function appendOrReuseParagraph_(
  body: GoogleAppsScript.Document.Body,
  text: string
): GoogleAppsScript.Document.Paragraph {
  const empty = trailingEmptyParagraph_(body);
  const paragraph = empty || body.appendParagraph('');
  paragraph.clear();
  paragraph.setText(text);
  paragraph.setHeading(DocumentApp.ParagraphHeading.NORMAL);
  const run = paragraph.editAsText();
  if (run.getText()) {
    run.setFontSize(normalFontSize_(body));
    run.setBold(false);
    run.setItalic(false);
    run.setUnderline(false);
    run.setForegroundColor(COLOR_DEFAULT);
  }
  return paragraph;
}

function collapseEmptyParagraph_(paragraph: GoogleAppsScript.Document.Paragraph): void {
  paragraph.clear();
  paragraph.appendText('\u00a0');
  paragraph.editAsText().setFontSize(1);
  setParagraphSpacing_(paragraph, 0, 0);
  paragraph.setLineSpacing(1);
}

const COLOR_LINK = '#1155cc';
const COLOR_CODE_BG = '#f1f3f4';
const COLOR_QUOTE_BAR = '#dadce0';

interface NoteBlock {
  type: string;
  text: string;
  level: number;
  checked: boolean;
}

interface NoteSpan {
  text: string;
  bold: boolean;
  italic: boolean;
  strike: boolean;
  code: boolean;
  link: string;
}

function writeNotesIntoCell_(
  cell: GoogleAppsScript.Document.TableCell,
  notes: string,
  color: string,
  usedFirst: boolean
): void {
  const blocks = parseNoteBlocks_(notes);
  let first = !usedFirst;
  let lastList: GoogleAppsScript.Document.ListItem | null = null;
  let lastListType = '';

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.type === 'quote') {
      writeQuoteBlock_(cell, block.text, color);
      dropUnusedFirstParagraph_(cell, usedFirst);
      first = false;
      lastList = null;
      lastListType = '';
      continue;
    }

    if (block.type === 'bullet' || block.type === 'number') {
      const item = cell.appendListItem('');
      item.setGlyphType(
        block.type === 'number' ? DocumentApp.GlyphType.NUMBER : DocumentApp.GlyphType.BULLET
      );
      if (lastList && lastListType === block.type) {
        item.setListId(lastList);
      }
      applyNoteSpans_(item, parseInline_(block.text), color, 0);
      dropUnusedFirstParagraph_(cell, usedFirst);
      first = false;
      lastList = item;
      lastListType = block.type;
      continue;
    }

    lastList = null;
    lastListType = '';
    const para = takeNoteParagraph_(cell, first);
    first = false;

    if (block.type === 'blank') {
      para.clear();
      setParagraphSpacing_(para, 0, 0);
      continue;
    }
    if (block.type === 'code') {
      writeCodeBlock_(cell, para, block.text, color);
      continue;
    }
    if (block.type === 'heading') {
      applyNoteSpans_(para, parseInline_(block.text), color, block.level);
      continue;
    }
    if (block.type === 'check') {
      applyNoteSpans_(para, parseInline_((block.checked ? '\u2611 ' : '\u2610 ') + block.text), color, 0);
      continue;
    }
    applyNoteSpans_(para, parseInline_(block.text), color, 0);
  }
}

function takeNoteParagraph_(
  cell: GoogleAppsScript.Document.TableCell,
  first: boolean
): GoogleAppsScript.Document.Paragraph {
  if (first && cell.getNumChildren() && cell.getChild(0).getType() === DocumentApp.ElementType.PARAGRAPH) {
    const para = cell.getChild(0).asParagraph();
    para.clear();
    return para;
  }
  return cell.appendParagraph('');
}

function dropUnusedFirstParagraph_(cell: GoogleAppsScript.Document.TableCell, usedFirst: boolean): void {
  if (usedFirst || cell.getNumChildren() < 2) {
    return;
  }
  const first = cell.getChild(0);
  if (first.getType() === DocumentApp.ElementType.PARAGRAPH && !first.asParagraph().getText()) {
    cell.removeChild(first);
  }
}

function writeQuoteBlock_(cell: GoogleAppsScript.Document.TableCell, text: string, color: string): void {
  const table = cell.appendTable([['']]);
  table.setBorderWidth(1);
  table.setBorderColor(COLOR_QUOTE_BAR);
  const quoteCell = table.getRow(0).getCell(0);
  quoteCell.setPaddingTop(2);
  quoteCell.setPaddingBottom(2);
  const para = quoteCell.getChild(0).asParagraph();
  applyNoteSpans_(para, parseInline_(text), color, 0);
  para.setIndentStart(6);
}

function writeCodeBlock_(
  cell: GoogleAppsScript.Document.TableCell,
  firstPara: GoogleAppsScript.Document.Paragraph,
  text: string,
  color: string
): void {
  const lines = String(text || '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const para = i === 0 ? firstPara : cell.appendParagraph('');
    para.clear();
    if (lines[i]) {
      para.appendText(lines[i]);
      const run = para.editAsText();
      run.setFontFamily('Courier New');
      run.setForegroundColor(color);
      run.setBackgroundColor(COLOR_CODE_BG);
    }
    setParagraphSpacing_(para, 0, 0);
  }
}

function parseNoteBlocks_(notes: string): NoteBlock[] {
  let text = String(notes || '').replace(/\r\n/g, '\n');
  if (text.charAt(text.length - 1) === '\n') {
    text = text.substring(0, text.length - 1);
  }
  const lines = text.split('\n');
  const blocks: NoteBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.indexOf('```') === 0) {
      i++;
      const codeLines: string[] = [];
      while (i < lines.length && lines[i].indexOf('```') !== 0) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        i++;
      }
      blocks.push({ type: 'code', text: codeLines.join('\n'), level: 0, checked: false });
      continue;
    }
    const heading = /^(#{1,3}) (.*)$/.exec(line);
    if (heading) {
      blocks.push({ type: 'heading', text: heading[2], level: heading[1].length, checked: false });
      i++;
      continue;
    }
    const quote = /^> ?(.*)$/.exec(line);
    if (quote) {
      blocks.push({ type: 'quote', text: quote[1], level: 0, checked: false });
      i++;
      continue;
    }
    const check = /^\[([ xX])\] (.*)$/.exec(line);
    if (check) {
      blocks.push({
        type: 'check',
        text: check[2],
        level: 0,
        checked: check[1].toLowerCase() === 'x'
      });
      i++;
      continue;
    }
    const bullet = /^[-*] (.*)$/.exec(line);
    if (bullet) {
      blocks.push({ type: 'bullet', text: bullet[1], level: 0, checked: false });
      i++;
      continue;
    }
    const numbered = /^\d+\. (.*)$/.exec(line);
    if (numbered) {
      blocks.push({ type: 'number', text: numbered[1], level: 0, checked: false });
      i++;
      continue;
    }
    if (!line) {
      blocks.push({ type: 'blank', text: '', level: 0, checked: false });
    } else {
      blocks.push({ type: 'para', text: line, level: 0, checked: false });
    }
    i++;
  }
  return blocks;
}

function parseInline_(text: string): NoteSpan[] {
  const spans: NoteSpan[] = [];
  let i = 0;
  let bold = false;
  let italic = false;
  let strike = false;
  let buf = '';

  function flush_(): void {
    if (!buf) {
      return;
    }
    spans.push({
      text: buf,
      bold: bold,
      italic: italic,
      strike: strike,
      code: false,
      link: ''
    });
    buf = '';
  }

  while (i < text.length) {
    const ch = text.charAt(i);
    if (ch === '\\' && i + 1 < text.length) {
      buf += text.charAt(i + 1);
      i += 2;
      continue;
    }
    if (ch === '`') {
      const end = text.indexOf('`', i + 1);
      if (end !== -1) {
        flush_();
        spans.push({
          text: text.substring(i + 1, end),
          bold: false,
          italic: false,
          strike: false,
          code: true,
          link: ''
        });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const close = text.indexOf(']', i + 1);
      if (close !== -1 && text.charAt(close + 1) === '(') {
        const endUrl = text.indexOf(')', close + 2);
        if (endUrl !== -1) {
          flush_();
          spans.push({
            text: text.substring(i + 1, close),
            bold: bold,
            italic: italic,
            strike: strike,
            code: false,
            link: text.substring(close + 2, endUrl)
          });
          i = endUrl + 1;
          continue;
        }
      }
    }
    if (text.substr(i, 2) === '~~') {
      flush_();
      strike = !strike;
      i += 2;
      continue;
    }
    if (text.substr(i, 2) === '**' || text.substr(i, 2) === '__') {
      flush_();
      bold = !bold;
      i += 2;
      continue;
    }
    if (ch === '*' || ch === '_') {
      flush_();
      italic = !italic;
      i += 1;
      continue;
    }
    buf += ch;
    i++;
  }
  flush_();
  return spans;
}

function applyNoteSpans_(
  element: GoogleAppsScript.Document.Paragraph | GoogleAppsScript.Document.ListItem,
  spans: NoteSpan[],
  color: string,
  headingLevel: number
): void {
  element.clear();
  for (let i = 0; i < spans.length; i++) {
    if (spans[i].text) {
      element.appendText(spans[i].text);
    }
  }
  if (headingLevel === 1) {
    element.setHeading(DocumentApp.ParagraphHeading.HEADING4);
  } else if (headingLevel === 2) {
    element.setHeading(DocumentApp.ParagraphHeading.HEADING5);
  } else if (headingLevel === 3) {
    element.setHeading(DocumentApp.ParagraphHeading.HEADING6);
  } else {
    element.setHeading(DocumentApp.ParagraphHeading.NORMAL);
  }

  const full = element.editAsText();
  if (!full.getText()) {
    setParagraphSpacing_(element, 0, 0);
    return;
  }
  full.setForegroundColor(color);
  full.setBold(headingLevel > 0);
  full.setItalic(false);
  full.setUnderline(false);
  full.setStrikethrough(false);
  if (headingLevel === 1) {
    full.setFontSize(13);
    setParagraphSpacing_(element, 4, 2);
  } else if (headingLevel === 2) {
    full.setFontSize(12);
    setParagraphSpacing_(element, 4, 2);
  } else if (headingLevel === 3) {
    full.setFontSize(11);
    setParagraphSpacing_(element, 4, 2);
  } else {
    full.setFontSize(normalFontSize_(bodyFromElement_(element)));
    setParagraphSpacing_(element, 0, 0);
  }

  let offset = 0;
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    const start = offset;
    const end = offset + span.text.length - 1;
    offset += span.text.length;
    if (!span.text.length) {
      continue;
    }
    if (span.code) {
      full.setFontFamily(start, end, 'Courier New');
    }
    if (span.bold || headingLevel > 0) {
      full.setBold(start, end, true);
    }
    if (span.italic) {
      full.setItalic(start, end, true);
    }
    if (span.strike) {
      full.setStrikethrough(start, end, true);
    }
    if (span.link) {
      full.setLinkUrl(start, end, span.link);
      full.setUnderline(start, end, true);
      full.setForegroundColor(start, end, color === COLOR_INSERTED ? COLOR_INSERTED : COLOR_LINK);
    }
  }
}
