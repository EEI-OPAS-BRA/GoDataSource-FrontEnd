/**
 * Country offered by the phone input
 */
export interface IPhoneCountry {
  // ISO 3166-1 alpha-2 ( lowercase, also the flag file name - assets/images/flags/{code}.svg )
  code: string;

  // international dialing code ( without + )
  dialCode: string;
}

/**
 * Countries offered by the phone input
 * - Brazil first ( default ), then the Americas, Portuguese speaking countries and other common countries
 * - for shared dialing codes ( +1 ) the first country is used when reading a saved number
 */
export const PHONE_COUNTRIES: IPhoneCountry[] = [
  // default
  { code: 'br', dialCode: '55' },

  // South America
  { code: 'ar', dialCode: '54' },
  { code: 'bo', dialCode: '591' },
  { code: 'cl', dialCode: '56' },
  { code: 'co', dialCode: '57' },
  { code: 'ec', dialCode: '593' },
  { code: 'gf', dialCode: '594' },
  { code: 'gy', dialCode: '592' },
  { code: 'py', dialCode: '595' },
  { code: 'pe', dialCode: '51' },
  { code: 'sr', dialCode: '597' },
  { code: 'uy', dialCode: '598' },
  { code: 've', dialCode: '58' },

  // North / Central America & Caribbean
  { code: 'us', dialCode: '1' },
  { code: 'ca', dialCode: '1' },
  { code: 'bs', dialCode: '1' },
  { code: 'bb', dialCode: '1' },
  { code: 'do', dialCode: '1' },
  { code: 'jm', dialCode: '1' },
  { code: 'pr', dialCode: '1' },
  { code: 'tt', dialCode: '1' },
  { code: 'mx', dialCode: '52' },
  { code: 'bz', dialCode: '501' },
  { code: 'gt', dialCode: '502' },
  { code: 'sv', dialCode: '503' },
  { code: 'hn', dialCode: '504' },
  { code: 'ni', dialCode: '505' },
  { code: 'cr', dialCode: '506' },
  { code: 'pa', dialCode: '507' },
  { code: 'ht', dialCode: '509' },
  { code: 'cu', dialCode: '53' },

  // Portuguese speaking countries
  { code: 'pt', dialCode: '351' },
  { code: 'ao', dialCode: '244' },
  { code: 'cv', dialCode: '238' },
  { code: 'gw', dialCode: '245' },
  { code: 'mz', dialCode: '258' },
  { code: 'st', dialCode: '239' },
  { code: 'tl', dialCode: '670' },

  // Europe
  { code: 'de', dialCode: '49' },
  { code: 'be', dialCode: '32' },
  { code: 'es', dialCode: '34' },
  { code: 'fr', dialCode: '33' },
  { code: 'ie', dialCode: '353' },
  { code: 'it', dialCode: '39' },
  { code: 'nl', dialCode: '31' },
  { code: 'pl', dialCode: '48' },
  { code: 'gb', dialCode: '44' },
  { code: 'ru', dialCode: '7' },
  { code: 'ch', dialCode: '41' },
  { code: 'tr', dialCode: '90' },
  { code: 'ua', dialCode: '380' },

  // Africa
  { code: 'za', dialCode: '27' },
  { code: 'eg', dialCode: '20' },
  { code: 'ma', dialCode: '212' },
  { code: 'ng', dialCode: '234' },
  { code: 'cd', dialCode: '243' },
  { code: 'sn', dialCode: '221' },

  // Asia & Oceania
  { code: 'au', dialCode: '61' },
  { code: 'cn', dialCode: '86' },
  { code: 'kr', dialCode: '82' },
  { code: 'ph', dialCode: '63' },
  { code: 'in', dialCode: '91' },
  { code: 'il', dialCode: '972' },
  { code: 'jp', dialCode: '81' },
  { code: 'lb', dialCode: '961' },
  { code: 'sy', dialCode: '963' }
];

/**
 * Default country
 */
export const PHONE_DEFAULT_COUNTRY: IPhoneCountry = PHONE_COUNTRIES[0];

/**
 * Phone helpers ( mask, parse, format )
 */
export class PhoneHelper {
  /**
   * Max number of national digits accepted for a country ( E.164 allows 15 digits including the dialing code )
   */
  static maxNationalDigits(country: IPhoneCountry): number {
    switch (country.dialCode) {
      case '55':
        return 11;
      case '1':
        return 10;
      default:
        return Math.min(12, 15 - country.dialCode.length);
    }
  }

  /**
   * Format the national digits accordingly to the country mask ( progressive, while typing )
   */
  static formatNational(
    country: IPhoneCountry,
    digits: string
  ): string {
    // nothing to format ?
    if (!digits) {
      return '';
    }

    // Brazil - (XX) XXXX-XXXX / (XX) XXXXX-XXXX
    if (country.dialCode === '55') {
      const area: string = digits.substring(0, 2);
      const number: string = digits.substring(2);
      if (digits.length <= 2) {
        return `(${area}`;
      }
      if (number.length <= 4) {
        return `(${area}) ${number}`;
      }
      const split: number = number.length > 8 ? 5 : 4;
      return `(${area}) ${number.substring(0, split)}-${number.substring(split)}`;
    }

    // North America - (XXX) XXX-XXXX
    if (country.dialCode === '1') {
      const area: string = digits.substring(0, 3);
      const prefix: string = digits.substring(3, 6);
      const line: string = digits.substring(6);
      if (digits.length <= 3) {
        return `(${area}`;
      }
      if (digits.length <= 6) {
        return `(${area}) ${prefix}`;
      }
      return `(${area}) ${prefix}-${line}`;
    }

    // other countries - digit groups by number length ( e.g. 8 -> 4 4, 10 -> 3 3 4 )
    const groupSizes: {
      [length: number]: number[]
    } = {
      5: [2, 3],
      6: [3, 3],
      7: [3, 4],
      8: [4, 4],
      9: [3, 3, 3],
      10: [3, 3, 4],
      11: [3, 4, 4],
      12: [3, 3, 3, 3]
    };
    const sizes: number[] = groupSizes[digits.length] || [digits.length];
    const groups: string[] = [];
    let start: number = 0;
    sizes.forEach((size) => {
      groups.push(digits.substring(start, start + size));
      start += size;
    });
    return groups.join(' ');
  }

  /**
   * Full value saved on the record ( +dialCode national-formatted ), or empty if there are no national digits
   */
  static toValue(
    country: IPhoneCountry,
    nationalDigits: string
  ): string {
    return nationalDigits ?
      `+${country.dialCode} ${PhoneHelper.formatNational(country, nationalDigits)}` :
      '';
  }

  /**
   * Determine country & national digits from a saved value
   * - values starting with + ( or 00 ) are international: the dialing code determines the country
   * - other values ( older records, saved without country code ) are considered from the preferred country
   */
  static parse(
    value: string,
    preferredCountry: IPhoneCountry = PHONE_DEFAULT_COUNTRY
  ): {
      country: IPhoneCountry,
      nationalDigits: string
    } {
    // nothing to parse ?
    const trimmed: string = (value || '').trim();
    let digits: string = trimmed.replace(/\D/g, '');
    if (!digits) {
      return {
        country: preferredCountry,
        nationalDigits: ''
      };
    }

    // international ?
    const international: boolean = trimmed.startsWith('+') || digits.startsWith('00');
    if (digits.startsWith('00')) {
      digits = digits.substring(2);
    }
    if (international) {
      // longest dialing code first; keep the preferred country when it shares the code ( e.g. +1 )
      const matches: IPhoneCountry[] = PHONE_COUNTRIES
        .filter((country) => digits.startsWith(country.dialCode))
        .sort((c1, c2) => c2.dialCode.length - c1.dialCode.length);
      if (matches.length > 0) {
        const longest: number = matches[0].dialCode.length;
        const country: IPhoneCountry = matches.find((item) => item.code === preferredCountry.code && item.dialCode.length === longest) ||
          matches[0];
        return {
          country,
          nationalDigits: digits.substring(country.dialCode.length)
        };
      }
    }

    // Brazilian number saved with country code but without + ( 55 + area code + number )
    if (
      preferredCountry.dialCode === '55' &&
      digits.startsWith('55') &&
      digits.length >= 12 &&
      digits.length <= 13
    ) {
      digits = digits.substring(2);
    }

    // national trunk prefix ( e.g. 0 61 99999-9999 )
    if (
      preferredCountry.dialCode === '55' &&
      digits.startsWith('0') &&
      digits.length >= 11 &&
      digits.length <= 12
    ) {
      digits = digits.substring(1);
    }

    // national number
    return {
      country: preferredCountry,
      nationalDigits: digits
    };
  }
}
