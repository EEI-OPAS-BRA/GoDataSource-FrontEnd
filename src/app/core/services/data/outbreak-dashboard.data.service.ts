import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  IOutbreakDashboard,
  IOutbreakDashboardChart,
  IOutbreakDashboardCross,
  IOutbreakDashboardFilters,
  IOutbreakDashboardStatistics,
  IOutbreakDashboardVariables,
  OutbreakDashboardScale
} from '../../models/outbreak-dashboard.model';

@Injectable({
  providedIn: 'root'
})
export class OutbreakDashboardDataService {
  /**
   * Constructor
   */
  constructor(
    private http: HttpClient
  ) {}

  /**
   * Dashboard of an outbreak (no charts when it wasn't created yet)
   */
  getDashboard(outbreakId: string): Observable<IOutbreakDashboard> {
    return this.http.get(`outbreaks/${outbreakId}/questionnaire-dashboard`) as Observable<IOutbreakDashboard>;
  }

  /**
   * Save the charts of the dashboard of an outbreak
   */
  saveDashboard(
    outbreakId: string,
    charts: IOutbreakDashboardChart[]
  ): Observable<IOutbreakDashboard> {
    // post: the dashboard of an outbreak that isn't the active one can be saved too
    return this.http.post(`outbreaks/${outbreakId}/questionnaire-dashboard`, {
      charts
    }) as Observable<IOutbreakDashboard>;
  }

  /**
   * Questionnaires & fields of an outbreak that can be shown, with a suggestion for each variable
   */
  getVariables(
    outbreakId: string,
    counts: boolean = true
  ): Observable<IOutbreakDashboardVariables> {
    // without counts: only the questions & the number of records (fast); the builder needs the counts of the answers
    return this.http.get(`outbreaks/${outbreakId}/questionnaire-dashboard/variables`, {
      params: counts ? {} : {
        counts: 'false'
      }
    }) as Observable<IOutbreakDashboardVariables>;
  }

  /**
   * Count the answers of a variable
   */
  getStatistics(
    outbreakId: string,
    source: string,
    variable: string,
    scale: OutbreakDashboardScale,
    filters: IOutbreakDashboardFilters,
    cross?: IOutbreakDashboardCross
  ): Observable<IOutbreakDashboardStatistics> {
    // GET: it only reads, so it works for every outbreak the user can see (not only the active one)
    const params: {
      [name: string]: string
    } = {
      source,
      variable,
      scale
    };
    const activeFilters = Object.keys(filters || {})
      .filter((key) => {
        const value = filters[key];
        return Array.isArray(value) ? value.length > 0 : !!value;
      });
    if (activeFilters.length) {
      params.filters = JSON.stringify(activeFilters.reduce((result, key) => {
        result[key] = filters[key];
        return result;
      }, {}));
    }
    // crossing with a 2nd variable
    if (cross) {
      params.cross = JSON.stringify({
        source: cross.source,
        variable: cross.variable,
        scale: cross.scale
      });
    }
    return this.http.get(`outbreaks/${outbreakId}/questionnaire-dashboard/statistics`, {
      params
    }) as Observable<IOutbreakDashboardStatistics>;
  }
}
