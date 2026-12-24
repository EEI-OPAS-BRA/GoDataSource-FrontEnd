import {
  IImportTreatmentData,
  IImportTreatmentDictionary,
  IImportTreatmentIssue,
  IImportTreatmentResult,
  IImportTreatmentRule,
  ImportTreatmentFilterMode,
  ImportTreatmentRow,
  ImportTreatmentRuleType,
  ImportTreatmentValue
} from '../../../../core/models/import-data-treatment.model';
import { IPhoneCountry, PHONE_COUNTRIES, PhoneHelper } from '../../../../shared/forms-v2/components/app-form-phone-v2/phone-countries';

/**
 * Reasons ( language tokens ) used by the issues
 */
export enum ImportTreatmentIssueReason {
  INVALID_DATE = 'LNG_IMPORT_TREATMENT_ISSUE_INVALID_DATE',
  INVALID_AGE = 'LNG_IMPORT_TREATMENT_ISSUE_INVALID_AGE',
  NO_MATCH = 'LNG_IMPORT_TREATMENT_ISSUE_NO_MATCH',
  NO_MATCH_REMOVED = 'LNG_IMPORT_TREATMENT_ISSUE_NO_MATCH_REMOVED',
  DUPLICATED_KEY = 'LNG_IMPORT_TREATMENT_ISSUE_DUPLICATED_KEY',
  NO_DICTIONARY = 'LNG_IMPORT_TREATMENT_ISSUE_NO_DICTIONARY'
}

/**
 * Data from the import page used by some rules
 * - caseIdMask: case ID mask of the selected outbreak ( only when importing cases )
 */
export interface IImportTreatmentOptions {
  caseIdMask?: string;
}

/**
 * Applies the treatment rules to the data read from a file
 */
export class ImportDataTreatmentEngine {
  // most issues kept ( the result shows the total count anyway )
  static readonly MAX_ISSUES: number = 5000;

  // columns used to identify a record in the issues list
  private static readonly RECORD_ID_COLUMNS: string[] = ['NU_NOTIFIC', 'ID', 'id', 'visualId'];

  /**
   * Empty value ?
   */
  static isBlank(value: ImportTreatmentValue): boolean {
    return value === null ||
      value === undefined ||
      (typeof value === 'string' && value.trim() === '') ||
      (typeof value === 'number' && isNaN(value)) ||
      (value instanceof Date && isNaN(value.getTime()));
  }

  /**
   * Split a list of values / columns separated by comma
   */
  static splitList(value: string): string[] {
    return (value || '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => !!item);
  }

  /**
   * Convert a value to text
   */
  static toText(value: ImportTreatmentValue): string {
    if (ImportDataTreatmentEngine.isBlank(value)) {
      return '';
    }
    if (value instanceof Date) {
      return ImportDataTreatmentEngine.formatDate(value);
    }
    if (typeof value === 'number') {
      // avoid exponential notation for big numbers ( e.g. CNS )
      return Number.isInteger(value) ?
        value.toLocaleString('fullwide', { useGrouping: false }) :
        value.toString();
    }
    return value.toString();
  }

  /**
   * Date ( stored as UTC ) to the format used by Go.Data imports
   */
  static formatDate(date: Date): string {
    return date.toISOString();
  }

  /**
   * Age in complete years on a date ( undefined if the date of birth is after the date )
   * - date of birth is a date only value ( midnight UTC ), the reference date uses the local day
   */
  static ageInYears(dob: Date, on: Date): number | undefined {
    const year: number = on.getFullYear();
    const month: number = on.getMonth();
    const day: number = on.getDate();
    let age: number = year - dob.getUTCFullYear();
    if (
      month < dob.getUTCMonth() || (
        month === dob.getUTCMonth() &&
        day < dob.getUTCDate()
      )
    ) {
      age--;
    }
    return age < 0 ?
      undefined :
      age;
  }

  /**
   * Parse a date
   * - dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy ( optionally followed by hh:mm[:ss] )
   * - yyyy-mm-dd, yyyy/mm/dd, yyyymmdd and ISO dates
   * - dates read from spreadsheets and excel serial numbers
   * - returns undefined if the value isn't a valid date
   * - date only values are kept at midnight UTC so the day doesn't change because of the time zone
   */
  static parseDate(value: ImportTreatmentValue): Date | undefined {
    // spreadsheet date - keep the same day / time, as UTC
    if (value instanceof Date) {
      return isNaN(value.getTime()) ?
        undefined :
        new Date(Date.UTC(
          value.getFullYear(),
          value.getMonth(),
          value.getDate(),
          value.getHours(),
          value.getMinutes(),
          value.getSeconds()
        ));
    }

    // excel serial number ( days since 1899-12-30 )
    if (typeof value === 'number') {
      if (
        value < 1 ||
        value > 2958465
      ) {
        return undefined;
      }
      return new Date(Math.round((value - 25569) * 86400) * 1000);
    }

    // text
    const text: string = (value || '').toString().trim();
    const build = (
      year: number,
      month: number,
      day: number,
      hours: number = 0,
      minutes: number = 0,
      seconds: number = 0
    ): Date | undefined => {
      // two digits year
      if (year < 100) {
        year += year > (new Date().getFullYear() % 100) ? 1900 : 2000;
      }
      const date: Date = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds));
      return date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day ?
        date :
        undefined;
    };

    // dd/mm/yyyy [hh:mm[:ss]]
    // - mm/dd/yyyy only when the value can't be dd/mm ( e.g. 12/20/2026 - spreadsheets saved in english )
    let match: RegExpExecArray = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
    if (match) {
      const first: number = parseInt(match[1], 10);
      const second: number = parseInt(match[2], 10);
      const monthFirst: boolean = second > 12 && first <= 12;
      return build(
        parseInt(match[3], 10),
        monthFirst ? first : second,
        monthFirst ? second : first,
        match[4] ? parseInt(match[4], 10) : 0,
        match[5] ? parseInt(match[5], 10) : 0,
        match[6] ? parseInt(match[6], 10) : 0
      );
    }

    // yyyymmdd
    match = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
    if (match) {
      return build(
        parseInt(match[1], 10),
        parseInt(match[2], 10),
        parseInt(match[3], 10)
      );
    }

    // yyyy-mm-dd / yyyy/mm/dd ( without time zone )
    match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/.exec(text);
    if (match) {
      return build(
        parseInt(match[1], 10),
        parseInt(match[2], 10),
        parseInt(match[3], 10),
        match[4] ? parseInt(match[4], 10) : 0,
        match[5] ? parseInt(match[5], 10) : 0,
        match[6] ? parseInt(match[6], 10) : 0
      );
    }

    // ISO with time zone
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(text)) {
      const date: Date = new Date(text);
      return isNaN(date.getTime()) ? undefined : date;
    }

    // invalid
    return undefined;
  }

  /**
   * Join the area code ( DDD ) & the phone number in the format used by the Go.Data phone fields ( e.g. +55 (88) 99725-3411 )
   * - phone numbers that already include the area code ( 10 / 11 digits, optionally with 0 / 55 ) keep their own area code
   * - numbers that can't be completed ( no area code / unexpected length ) are kept as they are ( only digits )
   */
  static formatPhone(
    areaCode: ImportTreatmentValue,
    phone: ImportTreatmentValue
  ): string {
    // nothing to format ?
    let digits: string = ImportDataTreatmentEngine.toText(phone).replace(/\D/g, '');
    if (!digits) {
      return '';
    }

    // remove trunk / country prefix ( 0XX..., 55XX... )
    if (
      digits.length === 13 &&
      digits.startsWith('55')
    ) {
      digits = digits.substring(2);
    } else if (
      digits.length === 12 &&
      digits.startsWith('0')
    ) {
      digits = digits.substring(1);
    }

    // add area code
    if (digits.length < 10) {
      const area: string = ImportDataTreatmentEngine.toText(areaCode).replace(/\D/g, '').replace(/^0+/, '');
      if (area.length === 2) {
        digits = `${area}${digits}`;
      }
    }

    // format
    const brazil: IPhoneCountry = PHONE_COUNTRIES.find((country) => country.dialCode === '55');
    return brazil && (digits.length === 10 || digits.length === 11) ?
      PhoneHelper.toValue(brazil, digits) :
      digits;
  }

  /**
   * Put a number ( e.g. SINAN notification number ) in the outbreak ID mask, so the api accepts it ( e.g. CA-9999999999: 0000123 => CA-0000000123 )
   * - same placeholders as the api: 9 - sequence number ( only one sequence ), YYYY - year
   * - values that already match the mask, no mask, masks with other placeholders ( 0, @, &, * ) or numbers too big for the sequence are kept as they are
   */
  static formatVisualId(
    mask: string,
    value: ImportTreatmentValue,
    now: Date = new Date()
  ): string {
    // nothing to format ?
    const text: string = ImportDataTreatmentEngine.toText(value).trim();
    if (
      !text ||
      !mask
    ) {
      return text;
    }

    // already in the mask format ?
    const escape = (part: string): string => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const maskRegex: RegExp = new RegExp(`^${mask
      .split(/(YYYY|9+)/)
      .map((part) => part === 'YYYY' ?
        '\\d{4}' :
        (/^9+$/.test(part) ? `\\d{${part.length}}` : escape(part)))
      .join('')}$`);
    if (maskRegex.test(text)) {
      return text;
    }

    // only one sequence & no other placeholders ( we can't fill them )
    const sequences: RegExpMatchArray = mask.match(/9+/g) || [];
    const digits: string = text.replace(/^0+(?=\d)/, '');
    if (
      sequences.length !== 1 ||
      /[0@&*]/.test(mask.replace(/YYYY/g, '')) ||
      !/^\d+$/.test(digits) ||
      digits.length > sequences[0].length
    ) {
      return text;
    }

    // build
    return mask
      .replace(/YYYY/g, now.getFullYear().toString())
      .replace(/9+/, digits.padStart(sequences[0].length, '0'));
  }

  /**
   * Clean text: control characters ( including U+0080 - U+009F, e.g. U+008D ) and extra spaces
   */
  static cleanText(value: string): string {
    return value
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Clean column name: control / special characters and extra spaces ( letters, numbers, "_" and spaces are kept )
   */
  static cleanHeader(value: string): string {
    return ImportDataTreatmentEngine.cleanText(value)
      .replace(/[^\p{L}\p{N}_ ]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Key used to compare values in filters / dictionaries
   * - numeric codes are compared without the leading zeros ( e.g. "0000010" = 10 )
   */
  static compareKey(value: ImportTreatmentValue): string {
    const text: string = ImportDataTreatmentEngine.toText(value).trim();
    return /^\d+$/.test(text) ?
      text.replace(/^0+(?=\d)/, '') :
      text.toLowerCase();
  }

  /**
   * Apply the active rules
   */
  static apply(
    data: IImportTreatmentData,
    rules: IImportTreatmentRule[],
    dictionaries: IImportTreatmentDictionary[],
    options: IImportTreatmentOptions = {},
    now: Date = new Date()
  ): IImportTreatmentResult {
    // work on a copy ( the original data is used for the "before" preview & next runs )
    let columns: string[] = [...data.columns];
    let rows: {
      line: number,
      row: ImportTreatmentRow
    }[] = data.rows.map((row, index) => ({
      line: index + 1,
      row: { ...row }
    }));

    // issues
    const issues: IImportTreatmentIssue[] = [];
    let issuesCount: number = 0;
    const recordIdColumn: string = ImportDataTreatmentEngine.RECORD_ID_COLUMNS.find((column) => columns.includes(column)) || columns[0];
    const addIssue = (
      item: { line: number, row: ImportTreatmentRow },
      rule: IImportTreatmentRule,
      field: string,
      value: ImportTreatmentValue,
      reason: string
    ) => {
      issuesCount++;
      if (issues.length < ImportDataTreatmentEngine.MAX_ISSUES) {
        issues.push({
          line: item.line,
          record: recordIdColumn ? ImportDataTreatmentEngine.toText(item.row[recordIdColumn]) : '',
          rule: rule.name,
          field,
          value: ImportDataTreatmentEngine.toText(value),
          reason
        });
      }
    };

    // file column used by a rule
    // - columns typed in the rules match file columns with extra spaces / other case ( e.g. "ID do CASO " )
    const fileColumn = (name: string): string => {
      if (
        !name ||
        columns.includes(name)
      ) {
        return name;
      }
      const key: string = name.replace(/\s+/g, ' ').trim().toLowerCase();
      return columns.find((item) => item.replace(/\s+/g, ' ').trim().toLowerCase() === key) || name;
    };
    const columnList = (value: string): string[] => ImportDataTreatmentEngine.splitList(value).map((name) => fileColumn(name));

    // add a column to the list
    const addColumn = (column: string) => {
      if (
        column &&
        !columns.includes(column)
      ) {
        columns.push(column);
      }
    };

    // apply rules
    const nowText: string = ImportDataTreatmentEngine.formatDate(now);
    for (const rule of rules) {
      // inactive ?
      if (!rule.active) {
        continue;
      }

      // apply
      switch (rule.type) {
        case ImportTreatmentRuleType.FILTER: {
          const values: Set<string> = new Set(
            ImportDataTreatmentEngine.splitList(rule.value).map((item) => ImportDataTreatmentEngine.compareKey(item))
          );
          const keep: boolean = rule.filterMode !== ImportTreatmentFilterMode.REMOVE;
          const filterColumn: string = fileColumn(rule.field);
          rows = rows.filter((item) => values.has(ImportDataTreatmentEngine.compareKey(item.row[filterColumn])) === keep);
          break;
        }

        case ImportTreatmentRuleType.TEXT: {
          const fields: string[] = columnList(rule.field);
          for (const item of rows) {
            for (const field of fields) {
              if (!ImportDataTreatmentEngine.isBlank(item.row[field])) {
                item.row[field] = ImportDataTreatmentEngine.toText(item.row[field]);
              }
            }
          }
          break;
        }

        case ImportTreatmentRuleType.CONCAT: {
          const sources: string[] = columnList(rule.source);
          const separator: string = rule.value === undefined || rule.value === null ? ', ' : rule.value;
          addColumn(rule.field);
          for (const item of rows) {
            item.row[rule.field] = sources
              .map((source) => ImportDataTreatmentEngine.toText(item.row[source]).trim())
              .filter((value) => !!value)
              .join(separator);
          }
          break;
        }

        case ImportTreatmentRuleType.CASE_ID: {
          const sourceColumn: string = fileColumn(rule.source);
          addColumn(rule.field);
          for (const item of rows) {
            item.row[rule.field] = ImportDataTreatmentEngine.formatVisualId(
              options.caseIdMask,
              item.row[sourceColumn],
              now
            );
          }
          break;
        }

        case ImportTreatmentRuleType.PHONE: {
          const sources: string[] = columnList(rule.source);
          const areaColumn: string = sources.length > 1 ? sources[0] : undefined;
          const phoneColumn: string = sources.length > 1 ? sources[1] : sources[0];
          addColumn(rule.field);
          for (const item of rows) {
            item.row[rule.field] = ImportDataTreatmentEngine.formatPhone(
              areaColumn ? item.row[areaColumn] : undefined,
              item.row[phoneColumn]
            );
          }
          break;
        }

        case ImportTreatmentRuleType.CONDITIONAL: {
          const sourceColumn: string = fileColumn(rule.source);
          addColumn(rule.field);
          for (const item of rows) {
            item.row[rule.field] = ImportDataTreatmentEngine.isBlank(item.row[sourceColumn]) ?
              '' :
              (rule.value || '');
          }
          break;
        }

        case ImportTreatmentRuleType.DATES: {
          const fields: string[] = columnList(rule.field);
          for (const item of rows) {
            for (const field of fields) {
              const value: ImportTreatmentValue = item.row[field];
              if (ImportDataTreatmentEngine.isBlank(value)) {
                item.row[field] = '';
                continue;
              }
              const date: Date = ImportDataTreatmentEngine.parseDate(value);
              if (date) {
                item.row[field] = ImportDataTreatmentEngine.formatDate(date);
              } else {
                addIssue(item, rule, field, value, ImportTreatmentIssueReason.INVALID_DATE);
              }
            }
          }
          break;
        }

        case ImportTreatmentRuleType.AGE: {
          // calculated in memory ( age on the processing date )
          const sourceColumn: string = fileColumn(rule.source);
          addColumn(rule.field);
          for (const item of rows) {
            const value: ImportTreatmentValue = item.row[sourceColumn];
            if (ImportDataTreatmentEngine.isBlank(value)) {
              item.row[rule.field] = '';
              continue;
            }
            const date: Date = ImportDataTreatmentEngine.parseDate(value);
            const age: number = date ? ImportDataTreatmentEngine.ageInYears(date, now) : undefined;
            if (age === undefined) {
              item.row[rule.field] = '';
              addIssue(item, rule, sourceColumn, value, ImportTreatmentIssueReason.INVALID_AGE);
            } else {
              item.row[rule.field] = age;
            }
          }
          break;
        }

        case ImportTreatmentRuleType.NOW:
          addColumn(rule.field);
          for (const item of rows) {
            item.row[rule.field] = nowText;
          }
          break;

        case ImportTreatmentRuleType.FIXED:
          addColumn(rule.field);
          for (const item of rows) {
            item.row[rule.field] = rule.value || '';
          }
          break;

        case ImportTreatmentRuleType.EMPTY:
          addColumn(rule.field);
          for (const item of rows) {
            if (ImportDataTreatmentEngine.isBlank(item.row[rule.field])) {
              item.row[rule.field] = rule.value || '';
            }
          }
          break;

        case ImportTreatmentRuleType.LOOKUP: {
          // dictionary
          const dictionary: IImportTreatmentDictionary = dictionaries.find((item) => item.id === rule.dictionaryId);
          if (
            !dictionary ||
            !dictionary.rows.length
          ) {
            for (const item of rows) {
              addIssue(item, rule, rule.field, item.row[rule.field], ImportTreatmentIssueReason.NO_DICTIONARY);
            }
            break;
          }

          // index dictionary
          const dictionaryKey: string = rule.source || rule.field;
          const index: Map<string, { [column: string]: string }[]> = new Map();
          for (const dictionaryRow of dictionary.rows) {
            const key: string = ImportDataTreatmentEngine.compareKey(dictionaryRow[dictionaryKey]);
            if (!key) {
              continue;
            }
            if (!index.has(key)) {
              index.set(key, []);
            }
            index.get(key).push(dictionaryRow);
          }

          // dictionary columns added to the records
          // ( a column that already exists in the file receives the "_dic" suffix, like R adds .x / .y )
          const columnsMap: {
            from: string,
            to: string
          }[] = dictionary.columns
            .filter((column) => column !== dictionaryKey)
            .map((column) => ({
              from: column,
              to: columns.includes(column) && column !== rule.field ?
                `${column}_dic` :
                column
            }));
          columnsMap.forEach((column) => addColumn(column.to));

          // merge
          rows = rows.filter((item) => {
            const matches = index.get(ImportDataTreatmentEngine.compareKey(item.row[rule.field])) || [];
            if (matches.length === 1) {
              columnsMap.forEach((column) => {
                item.row[column.to] = matches[0][column.from];
              });
              return true;
            }

            // duplicated key - use the first one, but report it
            if (matches.length > 1) {
              columnsMap.forEach((column) => {
                item.row[column.to] = matches[0][column.from];
              });
              addIssue(item, rule, rule.field, item.row[rule.field], ImportTreatmentIssueReason.DUPLICATED_KEY);
              return true;
            }

            // no match
            addIssue(
              item,
              rule,
              rule.field,
              item.row[rule.field],
              rule.removeUnmatched ?
                ImportTreatmentIssueReason.NO_MATCH_REMOVED :
                ImportTreatmentIssueReason.NO_MATCH
            );
            return !rule.removeUnmatched;
          });
          break;
        }

        case ImportTreatmentRuleType.HEADERS: {
          // determine new names ( avoid duplicates )
          const renamed: { [column: string]: string } = {};
          const used: Set<string> = new Set();
          for (const column of columns) {
            let name: string = ImportDataTreatmentEngine.cleanHeader(column) || column;
            const base: string = name;
            let counter: number = 2;
            while (used.has(name)) {
              name = `${base} ${counter++}`;
            }
            used.add(name);
            renamed[column] = name;
          }

          // rename
          columns = columns.map((column) => renamed[column]);
          for (const item of rows) {
            const row: ImportTreatmentRow = {};
            for (const column of Object.keys(renamed)) {
              row[renamed[column]] = item.row[column];
            }
            item.row = row;
          }
          break;
        }

        case ImportTreatmentRuleType.CLEAN:
          for (const item of rows) {
            for (const column of columns) {
              const value: ImportTreatmentValue = item.row[column];
              if (typeof value === 'string') {
                item.row[column] = ImportDataTreatmentEngine.cleanText(value);
              }
            }
          }
          break;
      }
    }

    // finished
    return {
      columns,
      rows: rows.map((item) => item.row),
      received: data.rows.length,
      removed: data.rows.length - rows.length,
      issues,
      issuesCount
    };
  }

  /**
   * Convert data to CSV ( format read by the Go.Data import: comma separated, UTF-8 without BOM )
   */
  static toCsv(
    columns: string[],
    rows: ImportTreatmentRow[],
    separator: string = ','
  ): string {
    const cell = (value: ImportTreatmentValue): string => `"${ImportDataTreatmentEngine.toText(value).replace(/"/g, '""')}"`;
    const lines: string[] = [columns.map((column) => cell(column)).join(separator)];
    for (const row of rows) {
      lines.push(columns.map((column) => cell(row[column])).join(separator));
    }
    return lines.join('\r\n');
  }
}
