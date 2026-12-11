import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { RequestQueryBuilder } from '../../helperClasses/request-query-builder';
import { IImportTreatmentTemplate } from '../../models/import-data-treatment.model';

/**
 * Data treatment templates used by the imports ( saved per import page, private or public )
 */
@Injectable()
export class ImportTreatmentTemplateDataService {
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
   * Delete template
   */
  deleteTemplate(templateId: string): Observable<any> {
    return this.http.delete(`import-treatment-templates/${templateId}`);
  }
}
