import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ToastV2Service } from '../../helper/toast-v2.service';
import { IMapResolverV2, IResolverV2ResponseModel } from './models/resolver-response.model';
import { AuthDataService } from '../../data/auth.data.service';
import { TeamModel } from '../../../models/team.model';
import { TeamDataService } from '../../data/team.data.service';

@Injectable()
export class TeamDataResolver implements IMapResolverV2<TeamModel> {
  /**
   * Constructor
   */
  constructor(
    private teamDataService: TeamDataService,
    private toastV2Service: ToastV2Service,
    private authDataService: AuthDataService
  ) {}

  /**
   * Retrieve data
   */
  resolve(route: ActivatedRouteSnapshot): Observable<IResolverV2ResponseModel<TeamModel>> {
    // pages where a team is assigned offer only the ones that the user can access, even without the 'team_list' permission
    const onlyVisible: boolean = !!route.data?.teamOnlyVisible;

    // user doesn't have rights ?
    if (
      !onlyVisible &&
      !TeamModel.canList(this.authDataService.getAuthenticatedUser())
    ) {
      return of({
        list: [],
        map: {},
        options: []
      });
    }

    // retrieve teams
    // IMPORTANT: no need to specify fields or sort rules since this is done automatically by API for teams/for-filters endpoint
    return this.teamDataService
      .getTeamsListForFilters(undefined, onlyVisible)
      .pipe(
        map((data) => {
          // construct map
          const response: IResolverV2ResponseModel<TeamModel> = {
            list: data,
            map: {},
            options: []
          };
          data.forEach((item) => {
            // map
            response.map[item.id] = item;

            // add option
            response.options.push({
              label: item.name,
              value: item.id,
              data: item
            });
          });

          // finished
          return response;
        }),

        // should be last one
        catchError((err) => {
          // display error
          this.toastV2Service.error(err);

          // send error further
          return throwError(err);
        })
      );
  }
}
