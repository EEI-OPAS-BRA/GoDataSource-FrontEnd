import { IImportTreatmentData, ImportTreatmentRow, ImportTreatmentValue } from '../../../../core/models/import-data-treatment.model';

/**
 * Text encodings supported when reading DBF / CSV files
 */
export enum ImportTreatmentEncoding {
  AUTO = 'auto',
  UTF8 = 'utf-8',
  WINDOWS_1252 = 'windows-1252',
  CP850 = 'cp850'
}

/**
 * Data read from a file
 */
export interface IImportTreatmentFileData extends IImportTreatmentData {
  // encoding used to read the file ( DBF / CSV )
  encoding?: ImportTreatmentEncoding;
}

/**
 * Reads the files that can be treated before importing
 */
export class ImportDataTreatmentReader {
  // extensions the reader understands
  static readonly EXTENSIONS: string[] = ['.dbf', '.csv', '.json', '.xlsx', '.xls', '.ods'];

  // CP850 ( DOS Latin 1 ) characters 0x80 - 0xFF - encoding used by many DATASUS / SINAN DBF files
  private static readonly CP850: string =
    'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';

  /**
   * File extension ( lower case, with dot )
   */
  static extension(fileName: string): string {
    const index: number = (fileName || '').lastIndexOf('.');
    return index > -1 ?
      fileName.substring(index).toLowerCase() :
      '';
  }

  /**
   * Can the file be read ?
   */
  static canRead(fileName: string): boolean {
    return ImportDataTreatmentReader.EXTENSIONS.includes(ImportDataTreatmentReader.extension(fileName));
  }

  /**
   * Read a file
   */
  static async read(
    file: File,
    encoding: ImportTreatmentEncoding = ImportTreatmentEncoding.AUTO
  ): Promise<IImportTreatmentFileData> {
    switch (ImportDataTreatmentReader.extension(file.name)) {
      case '.dbf':
        return ImportDataTreatmentReader.readDbf(await file.arrayBuffer(), encoding);
      case '.csv':
        return ImportDataTreatmentReader.readCsv(await file.arrayBuffer(), encoding);
      case '.json':
        return ImportDataTreatmentReader.readJson(await file.text());
      case '.xlsx':
      case '.xls':
      case '.ods':
        return ImportDataTreatmentReader.readSpreadsheet(await file.arrayBuffer());
      default:
        throw new Error('LNG_IMPORT_TREATMENT_ERROR_UNSUPPORTED_FILE');
    }
  }

  /**
   * Decode text
   */
  private static decode(
    bytes: Uint8Array,
    encoding: ImportTreatmentEncoding
  ): string {
    // CP850 isn't supported by TextDecoder
    if (encoding === ImportTreatmentEncoding.CP850) {
      let text: string = '';
      for (let index = 0; index < bytes.length; index++) {
        const byte: number = bytes[index];
        text += byte < 128 ?
          String.fromCharCode(byte) :
          ImportDataTreatmentReader.CP850[byte - 128];
      }
      return text;
    }

    // other
    return new TextDecoder(encoding).decode(bytes);
  }

  /**
   * Determine the encoding of a DBF file
   * - language driver ( byte 29 ) when set
   * - otherwise: bytes 0x80 - 0x9F are accented letters in CP850 ( ç, é, ã ... ) but rarely used in Windows-1252 text
   */
  private static dbfEncoding(
    bytes: Uint8Array,
    headerLength: number
  ): ImportTreatmentEncoding {
    switch (bytes[29]) {
      case 0x01:
      case 0x02:
      case 0x64:
        return ImportTreatmentEncoding.CP850;
      case 0x03:
      case 0x57:
      case 0x58:
      case 0x59:
        return ImportTreatmentEncoding.WINDOWS_1252;
    }

    // guess from the data
    let high: number = 0;
    let range80to9F: number = 0;
    const end: number = Math.min(bytes.length, headerLength + 2 * 1024 * 1024);
    for (let index = headerLength; index < end; index++) {
      if (bytes[index] >= 0x80) {
        high++;
        if (bytes[index] <= 0x9F) {
          range80to9F++;
        }
      }
    }
    return high > 0 && range80to9F / high > 0.2 ?
      ImportTreatmentEncoding.CP850 :
      ImportTreatmentEncoding.WINDOWS_1252;
  }

  /**
   * Read a DBF ( dBase ) file - format used by SINAN / DATASUS
   */
  static readDbf(
    buffer: ArrayBuffer,
    encoding: ImportTreatmentEncoding = ImportTreatmentEncoding.AUTO
  ): IImportTreatmentFileData {
    const view: DataView = new DataView(buffer);
    const bytes: Uint8Array = new Uint8Array(buffer);
    if (bytes.length < 33) {
      throw new Error('LNG_IMPORT_TREATMENT_ERROR_INVALID_DBF');
    }

    // header
    const recordsCount: number = view.getUint32(4, true);
    const headerLength: number = view.getUint16(8, true);
    const recordLength: number = view.getUint16(10, true);
    if (
      headerLength < 33 ||
      headerLength > bytes.length ||
      recordLength < 1
    ) {
      throw new Error('LNG_IMPORT_TREATMENT_ERROR_INVALID_DBF');
    }

    // encoding
    const usedEncoding: ImportTreatmentEncoding = encoding === ImportTreatmentEncoding.AUTO ?
      ImportDataTreatmentReader.dbfEncoding(bytes, headerLength) :
      encoding;

    // fields
    const fields: {
      name: string,
      type: string,
      length: number
    }[] = [];
    for (
      let position = 32;
      position + 32 <= headerLength && bytes[position] !== 0x0D;
      position += 32
    ) {
      const name: string = ImportDataTreatmentReader.decode(bytes.subarray(position, position + 11), usedEncoding)
        .split('\u0000')[0]
        .trim();
      fields.push({
        name,
        type: String.fromCharCode(bytes[position + 11]).toUpperCase(),
        length: bytes[position + 16]
      });
    }
    if (!fields.length) {
      throw new Error('LNG_IMPORT_TREATMENT_ERROR_INVALID_DBF');
    }

    // records
    const rows: ImportTreatmentRow[] = [];
    for (let recordIndex = 0; recordIndex < recordsCount; recordIndex++) {
      // outside file ?
      const start: number = headerLength + recordIndex * recordLength;
      if (start + recordLength > bytes.length) {
        break;
      }

      // deleted record / end of file ?
      if (bytes[start] === 0x2A) {
        continue;
      }
      if (bytes[start] === 0x1A) {
        break;
      }

      // read fields
      const row: ImportTreatmentRow = {};
      let offset: number = start + 1;
      for (const field of fields) {
        let value: string = ImportDataTreatmentReader.decode(bytes.subarray(offset, offset + field.length), usedEncoding)
          .replace(/\u0000/g, '')
          .trim();
        offset += field.length;

        // convert by type
        switch (field.type) {
          case 'D':
            // yyyymmdd
            value = /^\d{8}$/.test(value) ?
              `${value.substring(0, 4)}-${value.substring(4, 6)}-${value.substring(6, 8)}` :
              '';
            break;
          case 'L':
            value = /^[TtYy]$/.test(value) ?
              'true' : (
                /^[FfNn]$/.test(value) ?
                  'false' :
                  ''
              );
            break;
          case 'M':
            // memo content is stored in another file ( .dbt / .fpt )
            value = '';
            break;
        }

        // set value
        row[field.name] = value;
      }

      // add record
      rows.push(row);
    }

    // finished
    return {
      columns: fields.map((field) => field.name),
      rows,
      encoding: usedEncoding
    };
  }

  /**
   * Read a CSV file ( separator: ";", "," or tab - the one used in the header )
   */
  static readCsv(
    buffer: ArrayBuffer,
    encoding: ImportTreatmentEncoding = ImportTreatmentEncoding.AUTO
  ): IImportTreatmentFileData {
    // decode - UTF-8, or Windows-1252 if the file isn't valid UTF-8
    const bytes: Uint8Array = new Uint8Array(buffer);
    let usedEncoding: ImportTreatmentEncoding = encoding;
    let text: string;
    if (encoding === ImportTreatmentEncoding.AUTO) {
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        usedEncoding = ImportTreatmentEncoding.UTF8;
      } catch (e) {
        text = ImportDataTreatmentReader.decode(bytes, ImportTreatmentEncoding.WINDOWS_1252);
        usedEncoding = ImportTreatmentEncoding.WINDOWS_1252;
      }
    } else {
      text = ImportDataTreatmentReader.decode(bytes, encoding);
    }
    text = text.replace(/^﻿/, '');

    // separator
    const firstLine: string = text.split(/\r?\n/, 1)[0] || '';
    const separator: string = [';', ',', '\t'].reduce((best, candidate) => {
      return firstLine.split(candidate).length > firstLine.split(best).length ?
        candidate :
        best;
    }, ',');

    // parse
    const lines: string[][] = [];
    let line: string[] = [];
    let value: string = '';
    let quoted: boolean = false;
    for (let index = 0; index < text.length; index++) {
      const char: string = text[index];
      if (quoted) {
        if (char === '"') {
          if (text[index + 1] === '"') {
            value += '"';
            index++;
          } else {
            quoted = false;
          }
        } else {
          value += char;
        }
      } else if (char === '"') {
        quoted = true;
      } else if (char === separator) {
        line.push(value);
        value = '';
      } else if (
        char === '\n' ||
        char === '\r'
      ) {
        if (
          char === '\r' &&
          text[index + 1] === '\n'
        ) {
          index++;
        }
        line.push(value);
        lines.push(line);
        line = [];
        value = '';
      } else {
        value += char;
      }
    }
    if (
      value ||
      line.length
    ) {
      line.push(value);
      lines.push(line);
    }

    // header
    const header: string[] = ImportDataTreatmentReader.uniqueColumns((lines.shift() || []).map((item) => item.trim()));

    // records ( empty lines ignored )
    const rows: ImportTreatmentRow[] = lines
      .filter((item) => item.some((cell) => cell.trim() !== ''))
      .map((item) => {
        const row: ImportTreatmentRow = {};
        header.forEach((column, index) => {
          row[column] = item[index] !== undefined ? item[index] : '';
        });
        return row;
      });

    // finished
    return {
      columns: header,
      rows,
      encoding: usedEncoding
    };
  }

  /**
   * Read a JSON file ( list of records )
   */
  static readJson(text: string): IImportTreatmentFileData {
    const data: any = JSON.parse(text.replace(/^﻿/, ''));
    if (
      !Array.isArray(data) ||
      !data.every((item) => item && typeof item === 'object' && !Array.isArray(item))
    ) {
      throw new Error('LNG_IMPORT_TREATMENT_ERROR_INVALID_JSON');
    }

    // columns & values ( objects / lists are kept as JSON text )
    const columns: string[] = [];
    const known: Set<string> = new Set();
    const rows: ImportTreatmentRow[] = data.map((item) => {
      const row: ImportTreatmentRow = {};
      Object.keys(item).forEach((key) => {
        if (!known.has(key)) {
          known.add(key);
          columns.push(key);
        }
        const value: any = item[key];
        row[key] = value !== null && typeof value === 'object' ?
          JSON.stringify(value) :
          value;
      });
      return row;
    });

    // finished
    return {
      columns,
      rows
    };
  }

  /**
   * Read the first sheet of a spreadsheet ( xlsx, xls, ods )
   */
  static async readSpreadsheet(buffer: ArrayBuffer): Promise<IImportTreatmentFileData> {
    // load library only when needed
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(new Uint8Array(buffer), {
      type: 'array',
      cellDates: true,
      dense: true
    });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) {
      return {
        columns: [],
        rows: []
      };
    }

    // read as matrix so the header order is kept
    const matrix: ImportTreatmentValue[][] = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: false
    }) as ImportTreatmentValue[][];
    const header: string[] = ImportDataTreatmentReader.uniqueColumns(
      (matrix.shift() || []).map((item) => (item === null || item === undefined ? '' : item.toString()).trim())
    );
    const rows: ImportTreatmentRow[] = matrix.map((item) => {
      const row: ImportTreatmentRow = {};
      header.forEach((column, index) => {
        row[column] = item[index] !== undefined ? item[index] : '';
      });
      return row;
    });

    // finished
    return {
      columns: header,
      rows
    };
  }

  /**
   * Column names: empty names receive a name and duplicated names a number
   */
  private static uniqueColumns(columns: string[]): string[] {
    const used: Set<string> = new Set();
    return columns.map((column, index) => {
      let name: string = column || `Coluna ${index + 1}`;
      const base: string = name;
      let counter: number = 2;
      while (used.has(name)) {
        name = `${base} ${counter++}`;
      }
      used.add(name);
      return name;
    });
  }
}
