/**
 * Fetch CareLog rows from Grid view for Display.
 * Pass lastEntryId to request only newer EntryID values.
 * @param {number|null} lastEntryId
 * @return {Object[]}
 */
function fetchAirtableRecords(lastEntryId) {
  var records = [];
  var offset = null;
  var fields = fetchFieldNames_();

  do {
    var qs = ['pageSize=100', 'view=' + encodeURIComponent(CONFIG.viewName)];
    var i;
    for (i = 0; i < fields.length; i++) {
      qs.push('fields[]=' + encodeURIComponent(fields[i]));
    }
    if (lastEntryId !== null && lastEntryId !== undefined && lastEntryId !== '') {
      qs.push('filterByFormula=' + encodeURIComponent('{EntryID} > ' + Number(lastEntryId)));
    }
    if (offset) {
      qs.push('offset=' + encodeURIComponent(offset));
    }

    var url = 'https://api.airtable.com/v0/' + getBaseId_() + '/' +
      encodeURIComponent(CONFIG.tableName) + '?' + qs.join('&');
    var res = fetchWithRetry_(url);
    var code = res.getResponseCode();
    if (code >= 300) {
      throw new Error('Airtable ' + code + ': ' + res.getContentText());
    }

    var body = JSON.parse(res.getContentText());
    var page = body.records || [];
    for (i = 0; i < page.length; i++) {
      records.push(page[i]);
    }
    offset = body.offset || null;
  } while (offset);

  return records;
}

function fetchWithRetry_(url) {
  var attempt;
  var res;
  for (attempt = 0; attempt < 4; attempt++) {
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
  return res;
}

/**
 * Convert an Airtable record into the stored report entry shape.
 * @param {Object} rec
 * @return {Object|null}
 */
function normalizeRecord_(rec) {
  var f = CONFIG.fields;
  var fields = rec.fields || {};
  var dateKey = fields[f.effectiveDate];
  if (!dateKey) {
    return null;
  }

  var entryId = Number(fields[f.entryId]);
  if (!entryId) {
    return null;
  }

  return {
    recordId: rec.id,
    entryId: entryId,
    dateKey: String(dateKey),
    effectiveTime: fields[f.effectiveTime] || '',
    adlBathing: selectLabel_(fields[f.adlBathing], f.adlBathing),
    adlDressing: selectLabel_(fields[f.adlDressing], f.adlDressing),
    adlToileting: selectLabel_(fields[f.adlToileting], f.adlToileting),
    adlEating: selectLabel_(fields[f.adlEating], f.adlEating),
    incidents: selectLabels_(fields[f.incidents], f.incidents),
    weight: numericOrNull_(fields[f.weight]),
    temperature: numericOrNull_(fields[f.temperature]),
    notes: fields[f.notes] ? String(fields[f.notes]) : '',
    attachmentCount: Array.isArray(fields[f.attachments]) ? fields[f.attachments].length : 0,
    flagForDoctor: !!fields[f.flagForDoctor],
    inserted: false
  };
}

function selectLabel_(value, fieldName) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  if (typeof value === 'object' && value.name) {
    return String(value.name);
  }
  var raw = String(value);
  if (CONFIG.selectIds[raw]) {
    return CONFIG.selectIds[raw];
  }
  var labels = CONFIG.selectLabels[fieldName] || [];
  if (labels.indexOf(raw) !== -1) {
    return raw;
  }
  return raw;
}

function selectLabels_(value, fieldName) {
  if (!value) {
    return [];
  }
  var list = Array.isArray(value) ? value : [value];
  var out = [];
  var i;
  for (i = 0; i < list.length; i++) {
    var label = selectLabel_(list[i], fieldName);
    if (label) {
      out.push(label);
    }
  }
  return out;
}

function numericOrNull_(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  var n = Number(value);
  return isNaN(n) ? null : n;
}
