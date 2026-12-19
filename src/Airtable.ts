/**
 * Fetch CareLog rows from Grid view for Display.
 * Pass lastEntryId to request only newer EntryID values.
 */
function fetchAirtableRecords(lastEntryId: number | null): AirtableRecord[] {
  const records: AirtableRecord[] = [];
  let offset: string | null = null;
  const fields = fetchFieldNames_();

  do {
    const qs = ['pageSize=100', 'view=' + encodeURIComponent(CONFIG.viewName)];
    for (let i = 0; i < fields.length; i++) {
      qs.push('fields[]=' + encodeURIComponent(fields[i]));
    }
    if (lastEntryId !== null && lastEntryId !== undefined) {
      qs.push('filterByFormula=' + encodeURIComponent('{EntryID} > ' + Number(lastEntryId)));
    }
    if (offset) {
      qs.push('offset=' + encodeURIComponent(offset));
    }

    const url = 'https://api.airtable.com/v0/' + getBaseId_() + '/' +
      encodeURIComponent(CONFIG.tableName) + '?' + qs.join('&');
    const res = fetchWithRetry_(url);
    const code = res.getResponseCode();
    if (code >= 300) {
      throw new Error('Airtable ' + code + ': ' + res.getContentText());
    }

    const body = JSON.parse(res.getContentText()) as AirtableListResponse;
    const page = body.records || [];
    for (let i = 0; i < page.length; i++) {
      records.push(page[i]);
    }
    offset = body.offset || null;
  } while (offset);

  return records;
}

function fetchWithRetry_(url: string): GoogleAppsScript.URL_Fetch.HTTPResponse {
  let res: GoogleAppsScript.URL_Fetch.HTTPResponse | undefined;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: { Authorization: 'Bearer ' + getPat_() },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 429) {
      return res;
    }
    Utilities.sleep(1000 * (attempt + 1));
  }
  if (!res) {
    throw new Error('Airtable request failed');
  }
  return res;
}

/**
 * Convert an Airtable record into the stored report entry shape.
 */
function normalizeRecord_(rec: AirtableRecord): ReportEntry | null {
  const f = CONFIG.fields;
  const fields = rec.fields || {};
  const dateKey = fields[f.effectiveDate];
  if (!dateKey) {
    return null;
  }

  const entryId = Number(fields[f.entryId]);
  if (!entryId) {
    return null;
  }

  return {
    recordId: rec.id,
    entryId: entryId,
    dateKey: String(dateKey),
    effectiveTime: fields[f.effectiveTime] ? String(fields[f.effectiveTime]) : '',
    adlBathing: selectLabel_(fields[f.adlBathing], f.adlBathing),
    adlDressing: selectLabel_(fields[f.adlDressing], f.adlDressing),
    adlToileting: selectLabel_(fields[f.adlToileting], f.adlToileting),
    adlEating: selectLabel_(fields[f.adlEating], f.adlEating),
    incidents: selectLabels_(fields[f.incidents], f.incidents),
    weight: numericOrNull_(fields[f.weight]),
    temperature: numericOrNull_(fields[f.temperature]),
    notes: fields[f.notes] ? String(fields[f.notes]) : '',
    attachmentCount: attachmentCount_(fields[f.attachments]),
    flagForDoctor: !!fields[f.flagForDoctor],
    inserted: false
  };
}

function selectLabel_(value: unknown, fieldName: string): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  if (typeof value === 'object' && value !== null && 'name' in value) {
    return String((value as { name: unknown }).name);
  }
  const raw = String(value);
  if (CONFIG.selectIds[raw]) {
    return CONFIG.selectIds[raw];
  }
  const labels = CONFIG.selectLabels[fieldName] || [];
  if (labels.indexOf(raw) !== -1) {
    return raw;
  }
  return raw;
}

function selectLabels_(value: unknown, fieldName: string): string[] {
  if (!value) {
    return [];
  }
  const list = Array.isArray(value) ? value : [value];
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const label = selectLabel_(list[i], fieldName);
    if (label) {
      out.push(label);
    }
  }
  return out;
}

function attachmentCount_(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

function numericOrNull_(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const n = Number(value);
  return isNaN(n) ? null : n;
}
