import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

/**
 * Health unit ( CNES )
 */
export interface IHealthUnit {
  cnes: string;
  name: string;
  corporateName?: string;
  address?: string;
  neighborhood?: string;
  postalCode?: string;
  municipalityCode?: string;
  phone?: string;
  type?: number;
  lat?: number;
  lng?: number;

  // km to the person
  distance?: number;
}

/**
 * Health units search result
 */
export interface IHealthUnitSearchResult {
  municipality?: string;

  // the municipality couldn't be determined ( no postal code / location )
  municipalityRequired?: boolean;
  units: IHealthUnit[];
  total: number;
}

/**
 * Health units retrieved from CNES ( Ministério da Saúde open data api, through the Go.Data api )
 */
@Injectable()
export class HealthUnitDataService {
  /**
   * Constructor
   */
  constructor(
    private http: HttpClient
  ) {}

  /**
   * Search health units
   * - q with only numbers => CNES code, otherwise name / address in the municipality ( IBGE code )
   * - sorted by the distance to lat / lng when provided
   */
  search(params: {
    q?: string,
    municipality?: string,
    lat?: number,
    lng?: number,
    neighborhood?: string,
    limit?: number
  }): Observable<IHealthUnitSearchResult> {
    const query: string[] = [];
    Object.keys(params).forEach((key) => {
      const value = params[key];
      if (
        value !== undefined &&
        value !== null &&
        value !== ''
      ) {
        query.push(`${key}=${encodeURIComponent(value)}`);
      }
    });
    return this.http.get(`import-treatment-dictionaries/cnes-search?${query.join('&')}`) as Observable<IHealthUnitSearchResult>;
  }
}
