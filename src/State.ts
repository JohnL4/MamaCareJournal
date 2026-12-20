/**
 * Read the hidden rebuild state from the Doc body text.
 * Legacy blocks may still contain copied CareLog rows; only lastEntryId is kept.
 */
function readReportState(doc: GoogleAppsScript.Document.Document): ReportState | null {
  const text = doc.getBody().getText();
  const start = text.lastIndexOf(STATE_BEGIN);
  const end = text.indexOf(STATE_END, start + STATE_BEGIN.length);
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }
  const block = text.substring(start + STATE_BEGIN.length, end);
  const jsonStart = block.indexOf('{');
  const jsonEnd = block.lastIndexOf('}');
  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd < jsonStart) {
    return null;
  }
  const json = block.substring(jsonStart, jsonEnd + 1);
  const parsed = JSON.parse(json) as { lastEntryId?: number; entries?: ReportEntry[] };
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }
  let lastEntryId = Number(parsed.lastEntryId) || 0;
  if (!lastEntryId && parsed.entries && parsed.entries.length) {
    lastEntryId = maxEntryId_(parsed.entries);
  }
  return {
    version: 2,
    lastEntryId: lastEntryId
  };
}

/**
 * Replace the hidden state block with lastEntryId only.
 */
function writeReportState(doc: GoogleAppsScript.Document.Document, state: ReportState): void {
  const body = doc.getBody();
  body.appendPageBreak();
  const marker = body.appendParagraph(STATE_BEGIN);
  marker.editAsText().setFontSize(8).setForegroundColor('#999999');
  const warning = body.appendParagraph(
    'DO NOT DELETE this section. The daily update uses it to track which CareLog entries are already in this document.'
  );
  warning.editAsText().setFontSize(8).setForegroundColor('#999999');
  const payload = body.appendParagraph(JSON.stringify({
    version: 2,
    lastEntryId: Number(state.lastEntryId) || 0
  }));
  payload.editAsText().setFontSize(8).setForegroundColor('#999999');
  const end = body.appendParagraph(STATE_END);
  end.editAsText().setFontSize(8).setForegroundColor('#999999');
  removeEarlierReportStates_(body, marker);
}

function stateSectionStart_(body: GoogleAppsScript.Document.Body): number {
  for (let i = 0; i < body.getNumChildren(); i++) {
    if (elementText_(body.getChild(i)).indexOf(STATE_BEGIN) !== -1) {
      if (i > 0 && paragraphHasPageBreak_(body.getChild(i - 1))) {
        return i - 1;
      }
      return i;
    }
  }
  return body.getNumChildren();
}

function removeEarlierReportStates_(
  body: GoogleAppsScript.Document.Body,
  keepMarker: GoogleAppsScript.Document.Paragraph
): void {
  const keepIndex = body.getChildIndex(keepMarker);
  let keepStart = keepIndex;
  if (keepStart > 0 && paragraphHasPageBreak_(body.getChild(keepStart - 1))) {
    keepStart--;
  }

  const blocks: { start: number; end: number }[] = [];
  let start = -1;
  for (let i = 0; i < keepStart; i++) {
    const text = elementText_(body.getChild(i));
    if (text.indexOf(STATE_BEGIN) !== -1 && start === -1) {
      start = i;
      if (start > 0 && paragraphHasPageBreak_(body.getChild(start - 1))) {
        start--;
      }
    }
    if (text.indexOf(STATE_END) !== -1 && start !== -1) {
      blocks.push({ start: start, end: i });
      start = -1;
    }
  }
  if (start !== -1) {
    blocks.push({ start: start, end: keepStart - 1 });
  }

  for (let b = blocks.length - 1; b >= 0; b--) {
    const from = Math.min(blocks[b].end, keepStart - 1);
    for (let i = from; i >= blocks[b].start; i--) {
      if (i < body.getNumChildren() - 1) {
        body.removeChild(body.getChild(i));
      }
    }
  }
}

function elementText_(element: GoogleAppsScript.Document.Element): string {
  try {
    return element.asText().getText();
  } catch (err) {
    try {
      return element.asParagraph().getText();
    } catch (inner) {
      return '';
    }
  }
}

function paragraphHasPageBreak_(element: GoogleAppsScript.Document.Element): boolean {
  if (element.getType() === DocumentApp.ElementType.PAGE_BREAK) {
    return true;
  }
  if (element.getType() !== DocumentApp.ElementType.PARAGRAPH) {
    return false;
  }
  const para = element.asParagraph();
  for (let i = 0; i < para.getNumChildren(); i++) {
    if (para.getChild(i).getType() === DocumentApp.ElementType.PAGE_BREAK) {
      return true;
    }
  }
  return false;
}

function emptyReportState_(): ReportState {
  return {
    version: 2,
    lastEntryId: 0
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
