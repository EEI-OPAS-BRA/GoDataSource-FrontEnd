/**
 * Data treatments applied in the browser to the file being imported ( before it is sent to the api )
 * - allows importing health system files ( e.g. SINAN DBF ) without treating them first in R / Excel
 */

/**
 * Value of a cell
 */
export type ImportTreatmentValue = string | number | boolean | Date | null | undefined;

/**
 * Record
 */
export interface ImportTreatmentRow {
  [column: string]: ImportTreatmentValue
}

/**
 * Data read from a file / produced by the treatments
 */
export interface IImportTreatmentData {
  columns: string[];
  rows: ImportTreatmentRow[];
}

/**
 * Treatment types
 */
export enum ImportTreatmentRuleType {
  FILTER = 'filter',
  TEXT = 'text',
  CONCAT = 'concat',
  PHONE = 'phone',
  CASE_ID = 'caseId',
  CONDITIONAL = 'conditional',
  DATES = 'dates',
  AGE = 'age',
  NOW = 'now',
  FIXED = 'fixed',
  EMPTY = 'empty',
  LOOKUP = 'lookup',
  HEADERS = 'headers',
  CLEAN = 'clean'
}

/**
 * Filter modes
 */
export enum ImportTreatmentFilterMode {
  KEEP = 'keep',
  REMOVE = 'remove'
}

/**
 * Treatment rule
 * - field: column changed / created ( for text & dates a list of columns separated by comma; for filter & lookup the key column )
 * - source: columns used by the rule ( concat: source columns; phone: area code column, phone number column; case id: number column; age: date of birth column; conditional: column checked; lookup: key column in the dictionary )
 * - value: rule value ( filter: list of values; concat: separator; conditional / fixed / empty: text )
 */
export interface IImportTreatmentRule {
  id: string;
  type: ImportTreatmentRuleType;
  name: string;
  active: boolean;
  field?: string;
  source?: string;
  value?: string;
  filterMode?: ImportTreatmentFilterMode;
  dictionaryId?: string;
  removeUnmatched?: boolean;
}

/**
 * Dictionary used by the lookup rules
 */
export interface IImportTreatmentDictionary {
  id: string;
  name: string;
  columns: string[];
  rows: {
    [column: string]: string
  }[];
}

/**
 * Treatment template ( rules + dictionaries )
 */
export interface IImportTreatmentTemplate {
  id?: string;
  name: string;
  isPublic?: boolean;
  readOnly?: boolean;
  rules: IImportTreatmentRule[];
  dictionaries: IImportTreatmentDictionary[];
}

/**
 * Problem found while applying the treatments
 */
export interface IImportTreatmentIssue {
  // line in the original file ( 1 = first record )
  line: number;
  record: string;
  rule: string;
  field: string;
  value: string;
  reason: string;
}

/**
 * Treatments result
 */
export interface IImportTreatmentResult extends IImportTreatmentData {
  received: number;
  removed: number;
  issues: IImportTreatmentIssue[];
  // total issues ( only the first ones are kept in the list )
  issuesCount: number;
}

/**
 * Rule type labels & hints
 */
export const IMPORT_TREATMENT_RULE_TYPES: {
  [type: string]: {
    label: string,
    hint: string
  }
} = {
  [ImportTreatmentRuleType.FILTER]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_FILTER',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_FILTER_HINT'
  },
  [ImportTreatmentRuleType.TEXT]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_TEXT',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_TEXT_HINT'
  },
  [ImportTreatmentRuleType.CONCAT]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CONCAT',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CONCAT_HINT'
  },
  [ImportTreatmentRuleType.PHONE]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_PHONE',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_PHONE_HINT'
  },
  [ImportTreatmentRuleType.CASE_ID]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CASE_ID',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CASE_ID_HINT'
  },
  [ImportTreatmentRuleType.CONDITIONAL]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CONDITIONAL',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CONDITIONAL_HINT'
  },
  [ImportTreatmentRuleType.DATES]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_DATES',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_DATES_HINT'
  },
  [ImportTreatmentRuleType.AGE]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_AGE',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_AGE_HINT'
  },
  [ImportTreatmentRuleType.NOW]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_NOW',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_NOW_HINT'
  },
  [ImportTreatmentRuleType.FIXED]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_FIXED',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_FIXED_HINT'
  },
  [ImportTreatmentRuleType.EMPTY]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_EMPTY',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_EMPTY_HINT'
  },
  [ImportTreatmentRuleType.LOOKUP]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_LOOKUP',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_LOOKUP_HINT'
  },
  [ImportTreatmentRuleType.HEADERS]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_HEADERS',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_HEADERS_HINT'
  },
  [ImportTreatmentRuleType.CLEAN]: {
    label: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CLEAN',
    hint: 'LNG_IMPORT_TREATMENT_RULE_TYPE_CLEAN_HINT'
  }
};

/**
 * Generate an id
 */
export const importTreatmentId = (): string => {
  return `${Date.now().toString(36)}${Math.random().toString(36).substring(2, 8)}`;
};

/**
 * Built-in template: SINAN - Leprosy ( same treatments as the sinan_hanse.R script )
 * - dictionaries must be loaded by the user ( municipalities and CNES are specific to each state )
 */
export const IMPORT_TREATMENT_TEMPLATE_SINAN_LEPROSY_ID: string = 'sinan-hanseniase';

/**
 * CNES dictionary ( notifying units ) - codes missing from the loaded dictionary are retrieved from the CNES open data api
 */
export const IMPORT_TREATMENT_DICTIONARY_CNES_ID: string = 'cnes-han';

/**
 * Establishments retrieved from CNES
 */
export interface IImportTreatmentCnesResult {
  columns: string[];
  rows: {
    [column: string]: string
  }[];
  notFound: string[];
  failed: string[];
}
export const importTreatmentTemplateSinanLeprosy = (): IImportTreatmentTemplate => {
  const dictionaryResidence: string = 'dic-mun-res';
  const dictionaryNotification: string = 'dic-mun-not';
  const dictionaryUnit: string = IMPORT_TREATMENT_DICTIONARY_CNES_ID;
  const rule = (data: Partial<IImportTreatmentRule>): IImportTreatmentRule => ({
    id: importTreatmentId(),
    active: true,
    ...data
  } as IImportTreatmentRule);

  return {
    id: IMPORT_TREATMENT_TEMPLATE_SINAN_LEPROSY_ID,
    name: 'SINAN – Hanseníase',
    readOnly: true,
    rules: [
      rule({
        type: ImportTreatmentRuleType.FILTER,
        name: 'Filtrar municípios de residência',
        // useful, but not by default ( the municipalities are specific to each place )
        active: false,
        field: 'ID_MN_RESI',
        value: '230765, 231290, 230440',
        filterMode: ImportTreatmentFilterMode.KEEP
      }),
      rule({
        type: ImportTreatmentRuleType.TEXT,
        name: 'Número da notificação e CNS como texto',
        field: 'NU_NOTIFIC, ID_CNS_SUS'
      }),
      rule({
        type: ImportTreatmentRuleType.CONCAT,
        name: 'Unificar endereço',
        active: false,
        field: 'endereco',
        source: 'NM_BAIRRO, NM_LOGRADO, NU_NUMERO, NM_COMPLEM',
        value: ', '
      }),
      rule({
        type: ImportTreatmentRuleType.CASE_ID,
        name: 'ID do caso ( número da notificação na máscara do surto )',
        field: 'id_caso',
        source: 'NU_NOTIFIC'
      }),
      rule({
        type: ImportTreatmentRuleType.PHONE,
        name: 'Telefone ( DDD + número )',
        field: 'telefone',
        source: 'NU_DDD_TEL, NU_TELEFON'
      }),
      rule({
        type: ImportTreatmentRuleType.CONDITIONAL,
        name: 'Tipo de documento',
        field: 'Tipo de Documento 2',
        source: 'ID_CNS_SUS',
        value: 'CNS'
      }),
      rule({
        type: ImportTreatmentRuleType.DATES,
        name: 'Padronizar datas',
        field: 'DT_NOTIFIC, DT_NASC'
      }),
      rule({
        type: ImportTreatmentRuleType.AGE,
        name: 'Idade ( calculada a partir da data de nascimento )',
        field: 'idade',
        source: 'DT_NASC'
      }),
      rule({
        type: ImportTreatmentRuleType.NOW,
        name: 'Data de atualização',
        field: 'Atualizado_em'
      }),
      rule({
        type: ImportTreatmentRuleType.FIXED,
        name: 'Tipo de endereço de residência',
        field: 'Endereço_RESI',
        value: 'Endereço RESI'
      }),
      rule({
        type: ImportTreatmentRuleType.FIXED,
        name: 'Tipo de endereço de notificação',
        field: 'Endereço_noti',
        value: 'Endereço NOTI'
      }),
      rule({
        type: ImportTreatmentRuleType.EMPTY,
        name: 'Classificação vazia como suspeito',
        field: 'CLASSIFICACAO',
        value: 'Suspeito'
      }),
      rule({
        type: ImportTreatmentRuleType.LOOKUP,
        name: 'Município de residência',
        field: 'ID_MN_RESI',
        source: 'ID_MN_RESI',
        dictionaryId: dictionaryResidence,
        removeUnmatched: false
      }),
      rule({
        type: ImportTreatmentRuleType.LOOKUP,
        name: 'Município de notificação',
        field: 'ID_MUNICIP',
        source: 'ID_MUNICIP',
        dictionaryId: dictionaryNotification,
        removeUnmatched: false
      }),
      rule({
        type: ImportTreatmentRuleType.LOOKUP,
        name: 'Unidade notificadora ( CNES )',
        field: 'ID_UNIDADE',
        source: 'ID_UNIDADE',
        dictionaryId: dictionaryUnit,
        removeUnmatched: false
      }),
      // notifying unit => health unit of the residence address ( unit shown on the case map )
      rule({
        type: ImportTreatmentRuleType.CONCAT,
        name: 'CNES da unidade de acompanhamento ( unidade notificadora )',
        field: 'cnes_acompanhamento',
        source: 'ID_UNIDADE',
        value: ''
      }),
      rule({
        type: ImportTreatmentRuleType.CONCAT,
        name: 'Nome da unidade de acompanhamento ( CNES )',
        field: 'unidade_acompanhamento',
        source: 'Unidade notificadora',
        value: ''
      }),
      rule({
        type: ImportTreatmentRuleType.CONCAT,
        name: 'Cidade do endereço de residência',
        active: false,
        field: 'cidade_resi',
        source: 'MUNICIPIO RESI',
        value: ', '
      }),
      rule({
        type: ImportTreatmentRuleType.CONCAT,
        name: 'Cidade do endereço de notificação',
        active: false,
        field: 'cidade_noti',
        source: 'MUNICIPIO NOT',
        value: ', '
      }),
      rule({
        type: ImportTreatmentRuleType.HEADERS,
        name: 'Limpar cabeçalhos'
      }),
      rule({
        type: ImportTreatmentRuleType.CLEAN,
        name: 'Limpar textos'
      })
    ],
    dictionaries: [
      {
        id: dictionaryResidence,
        name: 'Dic_Mun_Res.xlsx',
        columns: [],
        rows: []
      }, {
        id: dictionaryNotification,
        name: 'Dic_Mun_NOT.xlsx',
        columns: [],
        rows: []
      }, {
        id: dictionaryUnit,
        name: 'CNES_HAN.xlsx',
        columns: [],
        rows: []
      }
    ]
  };
};

/**
 * Built-in template: Leprosy contacts ( contacts spreadsheet linked to the case by the notification number )
 * - headers aren't cleaned: questionnaire columns use the Go.Data export format ( e.g. "Raça [MV 1] 1" ), recognized by the mapping
 */
export const IMPORT_TREATMENT_TEMPLATE_LEPROSY_CONTACTS_ID: string = 'hanseniase-contatos';
export const importTreatmentTemplateLeprosyContacts = (): IImportTreatmentTemplate => {
  const rule = (data: Partial<IImportTreatmentRule>): IImportTreatmentRule => ({
    id: importTreatmentId(),
    active: true,
    ...data
  } as IImportTreatmentRule);

  return {
    id: IMPORT_TREATMENT_TEMPLATE_LEPROSY_CONTACTS_ID,
    name: 'Hanseníase – Contatos',
    readOnly: true,
    rules: [
      rule({
        type: ImportTreatmentRuleType.TEXT,
        name: 'ID do caso como texto',
        field: 'ID do CASO'
      }),
      rule({
        type: ImportTreatmentRuleType.CASE_ID,
        name: 'ID do caso ( número da notificação na máscara do surto )',
        field: 'id_caso',
        source: 'ID do CASO'
      }),
      rule({
        type: ImportTreatmentRuleType.DATES,
        name: 'Padronizar datas',
        field: 'Data de nascimento, Data do ultimo Contato, Data do ultimo contato_2'
      }),
      rule({
        type: ImportTreatmentRuleType.FIXED,
        name: 'Tipo de endereço atual ( contatos novos precisam de um endereço atual )',
        field: 'Endereço_RESI',
        value: 'Endereço RESI'
      }),
      rule({
        type: ImportTreatmentRuleType.CLEAN,
        name: 'Limpar textos'
      })
    ],
    dictionaries: []
  };
};

/**
 * Built-in templates
 */
export const IMPORT_TREATMENT_BUILT_IN_TEMPLATES: {
  [id: string]: () => IImportTreatmentTemplate
} = {
  [IMPORT_TREATMENT_TEMPLATE_SINAN_LEPROSY_ID]: importTreatmentTemplateSinanLeprosy,
  [IMPORT_TREATMENT_TEMPLATE_LEPROSY_CONTACTS_ID]: importTreatmentTemplateLeprosyContacts
};
