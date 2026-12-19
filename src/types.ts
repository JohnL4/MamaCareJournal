interface ReportEntry {
  recordId: string;
  entryId: number;
  dateKey: string;
  effectiveTime: string;
  adlBathing: string;
  adlDressing: string;
  adlToileting: string;
  adlEating: string;
  incidents: string[];
  weight: number | null;
  temperature: number | null;
  notes: string;
  attachmentCount: number;
  flagForDoctor: boolean;
  inserted: boolean;
}

interface DayState {
  inserted: boolean;
  headerChanged: boolean;
}

interface ReportState {
  version: number;
  lastEntryId: number;
  days: { [dateKey: string]: DayState };
  entries: ReportEntry[];
}

type AdlKey = 'adlBathing' | 'adlDressing' | 'adlToileting' | 'adlEating';

interface AdlMaxima {
  adlBathing: string;
  adlDressing: string;
  adlToileting: string;
  adlEating: string;
}

interface DayGroup {
  dateKey: string;
  entries: ReportEntry[];
}

interface AirtableRecord {
  id: string;
  fields: { [fieldName: string]: unknown };
}

interface AirtableListResponse {
  records?: AirtableRecord[];
  offset?: string;
}

interface ReportConfig {
  baseId: string;
  tableName: string;
  viewName: string;
  timeZone: string;
  reportTitle: string;
  fields: {
    entryId: string;
    effectiveDate: string;
    effectiveTime: string;
    adlBathing: string;
    adlDressing: string;
    adlToileting: string;
    adlEating: string;
    incidents: string;
    weight: string;
    temperature: string;
    notes: string;
    attachments: string;
    flagForDoctor: string;
  };
  adlOrder: string[];
  adlColumns: { key: AdlKey; label: string }[];
  incidentOrder: string[];
  selectLabels: { [fieldName: string]: string[] };
  selectIds: { [choiceId: string]: string };
}
