/**
 * Mama Care Journal report configuration.
 * Secrets and the reusable Doc id live in Script Properties, not in this file.
 */
const CONFIG: ReportConfig = {
  baseId: 'appMdGQssem2YmPCi',
  tableName: 'CareLog',
  viewName: 'Grid view for Display',
  timeZone: 'America/New_York',
  reportTitle: 'Mama Care Journal',
  fields: {
    entryId: 'EntryID',
    effectiveDate: 'EffectiveDateOfIncident',
    effectiveTime: 'EffectiveTimeOfIncident',
    adlBathing: 'ADL_Bathing',
    adlDressing: 'ADL_Dressing',
    adlToileting: 'ADL_Toileting',
    adlEating: 'ADL_Eating',
    incidents: 'IncidentTypes',
    weight: 'Weight',
    temperature: 'Temperature',
    notes: 'Notes',
    attachments: 'Attachments',
    flagForDoctor: 'FlagForDoctor'
  },
  adlOrder: [
    'Independent',
    'Prompted or Set Up',
    'Hands-on Assistance',
    'Unable'
  ],
  adlColumns: [
    { key: 'adlBathing', label: 'Bathing' },
    { key: 'adlDressing', label: 'Dressing' },
    { key: 'adlToileting', label: 'Toileting' },
    { key: 'adlEating', label: 'Eating' }
  ],
  incidentOrder: [
    'Fall',
    'Hallucinate Bugs',
    'Hallucinate People',
    'Hallucinate Auditory'
  ],
  selectLabels: {
    ADL_Bathing: [
      'Independent',
      'Prompted or Set Up',
      'Hands-on Assistance',
      'Unable'
    ],
    ADL_Dressing: [
      'Independent',
      'Prompted or Set Up',
      'Hands-on Assistance',
      'Unable'
    ],
    ADL_Toileting: [
      'Independent',
      'Prompted or Set Up',
      'Hands-on Assistance',
      'Unable'
    ],
    ADL_Eating: [
      'Independent',
      'Prompted or Set Up',
      'Hands-on Assistance',
      'Unable'
    ],
    IncidentTypes: [
      'Fall',
      'Hallucinate Bugs',
      'Hallucinate People',
      'Hallucinate Auditory'
    ]
  },
  selectIds: {
    selMwVZzFYsbICv8e: 'Independent',
    selgWKS3yvdbTnbog: 'Prompted or Set Up',
    selx4Z70uhZcRvvVF: 'Hands-on Assistance',
    selJczhX3vauTvgQn: 'Unable',
    selUAMHrTUjVIkihs: 'Fall',
    sel7sii1uPnDdtqRc: 'Hallucinate Bugs',
    selYwCwfpADcsiREZ: 'Hallucinate People',
    sel2eaZRbafKPUAtS: 'Hallucinate Auditory'
  }
};

const STATE_BEGIN = '<<<CARELOG_STATE>>>';
const STATE_END = '<<<END_CARELOG_STATE>>>';
const COLOR_INSERTED = '#0000FF';
const COLOR_FLAG = '#FF0000';
const COLOR_DEFAULT = '#000000';
const COLOR_ADL_BORDER = '#808080';
const ADL_BORDER_WIDTH = 0.5;
const ADL_BACKGROUNDS: { [label: string]: string } = {
  Independent: '#E8F2FA',
  'Prompted or Set Up': '#F6E7A8',
  'Hands-on Assistance': '#EDB56F',
  Unable: '#E08A8A'
};

function scriptProp_(name: string): string | null {
  return PropertiesService.getScriptProperties().getProperty(name);
}

function setScriptProp_(name: string, value: string): void {
  PropertiesService.getScriptProperties().setProperty(name, value);
}

function getPat_(): string {
  const pat = scriptProp_('AIRTABLE_PAT');
  if (!pat) {
    throw new Error('Set Script Property AIRTABLE_PAT');
  }
  return pat;
}

function getBaseId_(): string {
  return scriptProp_('AIRTABLE_BASE_ID') || CONFIG.baseId;
}

function getReportDocId_(): string {
  return scriptProp_('REPORT_DOC_ID') || '';
}

function fetchFieldNames_(): string[] {
  const f = CONFIG.fields;
  return [
    f.entryId,
    f.effectiveDate,
    f.effectiveTime,
    f.adlBathing,
    f.adlDressing,
    f.adlToileting,
    f.adlEating,
    f.incidents,
    f.weight,
    f.temperature,
    f.notes,
    f.attachments,
    f.flagForDoctor
  ];
}
