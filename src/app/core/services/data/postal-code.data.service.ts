import { Injectable } from '@angular/core';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map, shareReplay, timeout } from 'rxjs/operators';

/**
 * Address found for a Brazilian postal code (CEP)
 */
export interface IPostalCodeAddress {
  postalCode: string;
  street: string;
  neighborhood: string;
  city: string;
}

/**
 * ViaCEP response
 */
interface IViaCepResponse {
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  erro?: boolean | string;
}

@Injectable()
export class PostalCodeDataService {
  private static readonly VIA_CEP_URL: string = 'https://viacep.com.br/ws';
  private static readonly LOOKUP_TIMEOUT_MS: number = 8000;

  // ViaCEP is not our API, so its requests must skip the interceptors (API url, auth token, error handling)
  private readonly http: HttpClient;

  // one request per postal code
  private readonly lookups: {
    [postalCode: string]: Observable<IPostalCodeAddress | null>
  } = {};

  /**
   * Digits of a complete Brazilian postal code (99999-999, 99.999-999 or 99999999), otherwise undefined
   */
  static normalize(value: string): string | undefined {
    const match: RegExpMatchArray = typeof value === 'string' ?
      value.match(/^\s*(\d{2})\.?(\d{3})-?(\d{3})\s*$/) :
      null;
    return match ?
      `${match[1]}${match[2]}${match[3]}` :
      undefined;
  }

  /**
   * Constructor
   */
  constructor(httpBackend: HttpBackend) {
    this.http = new HttpClient(httpBackend);
  }

  /**
   * Address of a normalized postal code: null when ViaCEP doesn't know it, error when ViaCEP can't be reached
   */
  lookup(postalCode: string): Observable<IPostalCodeAddress | null> {
    if (!this.lookups[postalCode]) {
      this.lookups[postalCode] = this.http
        .get<IViaCepResponse>(`${PostalCodeDataService.VIA_CEP_URL}/${postalCode}/json/`)
        .pipe(
          timeout(PostalCodeDataService.LOOKUP_TIMEOUT_MS),
          map((data): IPostalCodeAddress | null => {
            // ViaCEP answers {"erro": true} (or "true") for a well formed postal code that doesn't exist
            if (
              !data ||
              data.erro === true ||
              data.erro === 'true'
            ) {
              return null;
            }

            return {
              postalCode: data.cep || postalCode,
              street: data.logradouro || '',
              neighborhood: data.bairro || '',
              city: data.localidade || ''
            };
          }),
          catchError((err) => {
            // try again on the next lookup
            delete this.lookups[postalCode];
            return throwError(() => err);
          }),
          shareReplay(1)
        );
    }

    return this.lookups[postalCode];
  }
}
