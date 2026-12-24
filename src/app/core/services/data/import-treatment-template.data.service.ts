import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { RequestQueryBuilder } from '../../helperClasses/request-query-builder';
import { IImportTreatmentCnesResult, IImportTreatmentDictionary, IImportTreatmentTemplate } from '../../models/import-data-treatment.model';

/**
 * Data treatment templates used by the imports ( saved per import page, private or public )
 */
@Injectable()
export class ImportTreatmentTemplateDataService {
  // system dictionaries ( loaded once, they don't change while the app is running )
  private _systemDictionaries$: Observable<IImportTreatmentDictionary[]>;

  /**
   * Constructor
   */
  constructor(
    private http: HttpClient
  ) {}

  /**
   * Templates of an import page ( without dictionaries, to keep the response small )
   */
  getTemplatesList(mappingKey: string): Observable<IImportTreatmentTemplate[]> {
    const qb = new RequestQueryBuilder();
    qb.fields('id', 'name', 'isPublic', 'userId', 'mappingKey');
    qb.filter.byEquality('mappingKey', mappingKey);
    qb.sort.by('name');
    return this.http.get(`import-treatment-templates?filter=${qb.buildQuery()}`) as Observable<IImportTreatmentTemplate[]>;
  }

  /**
   * Template with rules & dictionaries
   */
  getTemplate(templateId: string): Observable<IImportTreatmentTemplate> {
    return this.http.get(`import-treatment-templates/${templateId}`) as Observable<IImportTreatmentTemplate>;
  }

  /**
   * Create template
   */
  createTemplate(
    mappingKey: string,
    template: IImportTreatmentTemplate
  ): Observable<IImportTreatmentTemplate> {
    return this.http.post('import-treatment-templates', {
      mappingKey,
      name: template.name,
      isPublic: !!template.isPublic,
      rules: template.rules,
      dictionaries: template.dictionaries
    }) as Observable<IImportTreatmentTemplate>;
  }

  /**
   * Modify template
   */
  modifyTemplate(
    templateId: string,
    template: IImportTreatmentTemplate
  ): Observable<IImportTreatmentTemplate> {
    return this.http.patch(`import-treatment-templates/${templateId}`, {
      name: template.name,
      isPublic: !!template.isPublic,
      rules: template.rules,
      dictionaries: template.dictionaries
    }) as Observable<IImportTreatmentTemplate>;
  }

  /**
   * Dictionaries kept in the database for the lookup treatments ( e.g. municipalities of residence / notification )
   * - id is the dictionary code, the same id used by the lookup rules ( dic-mun-res, dic-mun-not )
   */
  getSystemDictionaries(): Observable<IImportTreatmentDictionary[]> {
    if (!this._systemDictionaries$) {
      const qb = new RequestQueryBuilder();
      qb.fields('code', 'name', 'columns', 'rows');
      this._systemDictionaries$ = (this.http.get(`import-treatment-dictionaries?filter=${qb.buildQuery()}`) as Observable<{
        code: string,
        name: string,
        columns: string[],
        rows: { [column: string]: string }[]
      }[]>).pipe(
        map((items) => (items || []).map((item) => ({
          id: item.code,
          name: item.name,
          columns: item.columns || [],
          rows: item.rows || []
        }))),
        // treatments still work without them ( user can load the files ), try again next time
        catchError(() => {
          this._systemDictionaries$ = undefined;
          return of([]);
        }),
        shareReplay(1)
      );
    }
    return this._systemDictionaries$;
  }

  /**
   * Health establishments retrieved from CNES ( Ministério da Saúde open data api, through the Go.Data api )
   */
  getCnesEstablishments(codes: string[]): Observable<IImportTreatmentCnesResult> {
    return this.http.get(`import-treatment-dictionaries/cnes-establishments?codes=${encodeURIComponent(codes.join(','))}`) as Observable<IImportTreatmentCnesResult>;
  }

  /**
   * Delete template
   */
  deleteTemplate(templateId: string): Observable<any> {
    return this.http.delete(`import-treatment-templates/${templateId}`);
  }
}
