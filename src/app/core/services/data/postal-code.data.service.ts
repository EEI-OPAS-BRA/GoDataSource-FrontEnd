import { Injectable } from '@angular/core';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, finalize, map, share, shareReplay, switchMap, timeout } from 'rxjs/operators';
import { LocationDataService } from './location.data.service';
import { OutbreakDataService } from './outbreak.data.service';
import { RequestQueryBuilder } from '../../helperClasses/request-query-builder';
import { HierarchicalLocationModel } from '../../models/hierarchical-location.model';
import { LocationModel } from '../../models/location.model';
import { AddressModel } from '../../models/address.model';

/**
 * Address found for a Brazilian postal code (CEP)
 */
export interface IPostalCodeAddress {
  postalCode: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  stateCode: string;

  // municipality IBGE code ( 7 digits )
  ibge?: string;
}

/**
 * What happened when filling in an address from its postal code
 */
export enum PostalCodeFillStatus {
  FILLED,
  NOT_FOUND,

  // the postal code was changed before the answer arrived
  OUTDATED
}

/**
 * ViaCEP response
 */
interface IViaCepResponse {
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  estado?: string;
  uf?: string;
  ibge?: string;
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

  // location searches still running, rows filled at the same time share them
  private readonly locationSearches: {
    [key: string]: Observable<LocationModel | undefined>
  } = {};

  // locations filled in from a postal code, the ones chosen by the user are never replaced
  private readonly filledLocations: WeakMap<AddressModel, string> = new WeakMap<AddressModel, string>();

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
   * Text used to compare location names
   */
  private static comparable(value: string): string {
    return (value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  /**
   * Check if a location has one of the names
   */
  private static hasName(
    location: LocationModel,
    names: string[]
  ): boolean {
    const comparableNames: string[] = names
      .filter((name) => !!name)
      .map((name) => PostalCodeDataService.comparable(name));
    return [location.name, ...(location.synonyms || [])]
      .some((name) => comparableNames.includes(PostalCodeDataService.comparable(name)));
  }

  /**
   * Constructor
   */
  constructor(
    httpBackend: HttpBackend,
    private locationDataService: LocationDataService,
    private outbreakDataService: OutbreakDataService
  ) {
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
              city: data.localidade || '',
              state: data.estado || '',
              stateCode: data.uf || '',
              ibge: data.ibge || ''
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

  /**
   * Fill in the visible fields of an address from its (complete) postal code
   */
  fillAddress(
    address: AddressModel,
    config: {
      visible: (property: string) => boolean,
      useOutbreakLocations: boolean
    }
  ): Observable<{
      status: PostalCodeFillStatus,
      location?: LocationModel
    }> {
    const postalCode: string = PostalCodeDataService.normalize(address.postalCode);
    return this.lookup(postalCode)
      .pipe(
        switchMap((found) => (
          found && config.visible('locationId') ?
            this.findLocation(found, config.useOutbreakLocations) :
            of(undefined)
        ).pipe(map((location: LocationModel) => ({ found, location })))),
        map(({ found, location }) => {
          if (PostalCodeDataService.normalize(address.postalCode) !== postalCode) {
            return { status: PostalCodeFillStatus.OUTDATED };
          }
          if (!found) {
            return { status: PostalCodeFillStatus.NOT_FOUND };
          }

          // postal codes that cover a whole city don't have street & neighborhood
          address.postalCode = found.postalCode;
          if (found.street && config.visible('logradouro')) {
            address.logradouro = found.street;
          }
          if (found.neighborhood && config.visible('bairro')) {
            address.bairro = found.neighborhood;
          }
          if (found.city && config.visible('city')) {
            address.city = found.city;
          }

          // location
          if (
            config.visible('locationId') && (
              !address.locationId ||
              address.locationId === this.filledLocations.get(address)
            )
          ) {
            address.locationId = location?.id;
            this.filledLocations.set(address, location?.id);
          }

          return {
            status: PostalCodeFillStatus.FILLED,
            location
          };
        })
      );
  }

  /**
   * Location of the city, only when exactly one selectable location has its name under its state
   */
  private findLocation(
    found: IPostalCodeAddress,
    useOutbreakLocations: boolean
  ): Observable<LocationModel | undefined> {
    if (!found.city) {
      return of(undefined);
    }

    // already searching ?
    const outbreakId: string = useOutbreakLocations ?
      this.outbreakDataService.getSelectedOutbreakSubject().value?.id :
      undefined;
    const key: string = [outbreakId, found.stateCode, found.city].join('|');
    if (this.locationSearches[key]) {
      return this.locationSearches[key];
    }

    // same search as the location dropdown, so locations that the user can't select aren't matched
    const qb: RequestQueryBuilder = new RequestQueryBuilder();
    qb.fields(
      'id',
      'name',
      'synonyms',
      'parentLocationId',
      'active',
      'disabled',
      'geoLocation'
    );
    qb.filter
      .byTextMultipleProperties(['name', 'synonyms'], found.city)
      .flag(
        'includeChildren',
        true
      );
    const locations$: Observable<HierarchicalLocationModel[]> = outbreakId ?
      this.outbreakDataService.getOutbreakLocationsHierarchicalList(outbreakId, qb) :
      this.locationDataService.getLocationsHierarchicalList(qb);
    this.locationSearches[key] = locations$
      .pipe(
        map((hierarchy) => {
          const matches: LocationModel[] = [];
          const search = (
            items: HierarchicalLocationModel[],
            insideState: boolean
          ) => {
            items.forEach((item) => {
              if (
                insideState &&
                item.location.active &&
                !item.location.disabled &&
                PostalCodeDataService.hasName(item.location, [found.city])
              ) {
                matches.push(item.location);
              }
              search(
                item.children,
                insideState || PostalCodeDataService.hasName(item.location, [found.state, found.stateCode])
              );
            });
          };
          search(hierarchy, false);
          return matches.length === 1 ?
            matches[0] :
            undefined;
        }),

        // the other fields are still filled in
        catchError(() => of(undefined)),
        finalize(() => {
          delete this.locationSearches[key];
        }),
        share()
      );
    return this.locationSearches[key];
  }
}
