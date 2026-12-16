import { ModuleWithProviders } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import * as fromPages from './pages';
import { AuthGuard } from '../../core/services/guards/auth-guard.service';
import { OutbreakDashboardModel } from '../../core/models/outbreak-dashboard.model';
import { ClassificationDataResolver } from '../../core/services/resolvers/data/classification.resolver';

const routes: Routes = [
  // Questionnaire dashboard of the selected outbreak
  {
    path: '',
    component: fromPages.OutbreakDashboardComponent,
    canActivate: [AuthGuard],
    data: {
      permissions: OutbreakDashboardModel.canView
    },
    resolve: {
      classification: ClassificationDataResolver
    }
  }
];

export const routing: ModuleWithProviders<RouterModule> = RouterModule.forChild(routes);
