import { ChangeDetectorRef, Component, OnDestroy, OnInit, QueryList, ViewChildren } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, from, of, Subject, Subscription } from 'rxjs';
import { catchError, mergeMap, takeUntil } from 'rxjs/operators';
import * as moment from 'moment';
import { OutbreakModel } from '../../../../core/models/outbreak.model';
import { OutbreakDataService } from '../../../../core/services/data/outbreak.data.service';
import { OutbreakDashboardDataService } from '../../../../core/services/data/outbreak-dashboard.data.service';
import {
  IOutbreakDashboardChart,
  IOutbreakDashboardFilters,
  IOutbreakDashboardSource,
  IOutbreakDashboardStatistics,
  IOutbreakDashboardVariable,
  IOutbreakDashboardVariables,
  OutbreakDashboardChartSize,
  OutbreakDashboardModel
} from '../../../../core/models/outbreak-dashboard.model';
import { AuthDataService } from '../../../../core/services/data/auth.data.service';
import { UserModel } from '../../../../core/models/user.model';
import { DashboardModel } from '../../../../core/models/dashboard.model';
import { IV2Breadcrumb } from '../../../../shared/components-v2/app-breadcrumb-v2/models/breadcrumb.model';
import { ToastV2Service } from '../../../../core/services/helper/toast-v2.service';
import { DialogV2Service } from '../../../../core/services/helper/dialog-v2.service';
import { I18nService } from '../../../../core/services/helper/i18n.service';
import { IV2BottomDialogConfigButtonType } from '../../../../shared/components-v2/app-bottom-dialog-v2/models/bottom-dialog-config.model';
import { IResolverV2ResponseModel } from '../../../../core/services/resolvers/data/models/resolver-response.model';
import { ReferenceDataEntryModel } from '../../../../core/models/reference-data.model';
import { ILabelValuePairModel } from '../../../../shared/forms-v2/core/label-value-pair.model';
import { LocalizationHelper } from '../../../../core/helperClasses/localization-helper';
import { OutbreakDashboardChartComponent } from '../../components/outbreak-dashboard-chart/outbreak-dashboard-chart.component';

/**
 * State of the data of a chart
 */
interface IChartState {
  loading: boolean;
  failed: boolean;
  statistics?: IOutbreakDashboardStatistics;
}

/**
 * Questionnaire dashboard of the selected outbreak
 */
@Component({
  selector: 'app-outbreak-dashboard',
  templateUrl: './outbreak-dashboard.component.html',
  styleUrls: ['./outbreak-dashboard.component.scss']
})
export class OutbreakDashboardComponent implements OnInit, OnDestroy {
  // charts loaded at the same time
  private static readonly PARALLEL_REQUESTS: number = 4;

  // the generation stays on screen at least this long (even when the data arrives at once)
  private static readonly MIN_GENERATING_MS: number = 1800;

  // cards (export of every table)
  @ViewChildren(OutbreakDashboardChartComponent) cards: QueryList<OutbreakDashboardChartComponent>;

  // page
  breadcrumbs: IV2Breadcrumb[] = [];
  outbreak: OutbreakModel;
  loading: boolean = true;
  loadFailed: boolean = false;
  canModify: boolean = false;

  // dashboard
  charts: IOutbreakDashboardChart[] = [];
  variables: IOutbreakDashboardVariables;
  updatedAt: string;
  states: {
    [chartId: string]: IChartState
  } = {};

  // builder: none / whole dashboard / one chart
  builderMode: 'create' | 'single' = null;
  // single: add a chart or a card
  builderKind: 'chart' | 'card' = 'chart';
  // variables with the counts of the answers (read only when the builder opens: with many records it takes a while)
  builderVariables: IOutbreakDashboardVariables;
  preparingBuilder: boolean = false;
  private _builderVariablesSubscription: Subscription;
  editChart: IOutbreakDashboardChart;
  saving: boolean = false;

  // generation animation
  generating: boolean = false;
  generatingDone: number = 0;
  generatingTotal: number = 0;
  private _generatingStartedAt: number = 0;

  // filters
  showFilters: boolean = false;
  filters: IOutbreakDashboardFilters = {};
  draftFilters: {
    dateFrom?: any,
    dateTo?: any,
    classifications?: string[],
    locationIds?: string[]
  } = {};
  classificationOptions: ILabelValuePairModel[] = [];

  // used by the template
  readonly sourceIcons = OutbreakDashboardModel.SOURCE_ICONS;

  // release
  private _destroyed$: Subject<void> = new Subject<void>();
  private _statisticsSubscription: Subscription;
  private _loadSubscription: Subscription;
  private _generatingTimer: ReturnType<typeof setTimeout>;

  /**
   * Constructor
   */
  constructor(
    private activatedRoute: ActivatedRoute,
    private outbreakDataService: OutbreakDataService,
    private outbreakDashboardDataService: OutbreakDashboardDataService,
    private authDataService: AuthDataService,
    private toastV2Service: ToastV2Service,
    private dialogV2Service: DialogV2Service,
    private i18nService: I18nService,
    private changeDetectorRef: ChangeDetectorRef
  ) {}

  /**
   * Initialize
   */
  ngOnInit(): void {
    const user: UserModel = this.authDataService.getAuthenticatedUser();
    this.canModify = OutbreakDashboardModel.canModify(user);
    this.breadcrumbs = [{
      label: 'LNG_COMMON_LABEL_HOME',
      action: {
        link: DashboardModel.canViewDashboard(user) ?
          ['/dashboard'] :
          ['/account/my-profile']
      }
    }, {
      label: 'LNG_PAGE_OUTBREAK_DASHBOARD_TITLE',
      action: null
    }];

    // classifications (filter)
    const classification = this.activatedRoute.snapshot.data.classification as IResolverV2ResponseModel<ReferenceDataEntryModel>;
    this.classificationOptions = classification?.options || [];

    // dashboard of the selected outbreak
    this.outbreakDataService
      .getSelectedOutbreakSubject()
      .pipe(takeUntil(this._destroyed$))
      .subscribe((outbreak: OutbreakModel) => {
        if (!outbreak?.id || outbreak.id === this.outbreak?.id) {
          if (!outbreak?.id) {
            this.outbreak = null;
            this.loading = false;
          }
          return;
        }
        this.outbreak = outbreak;
        this.builderMode = null;
        this.filters = {};
        this.draftFilters = {};
        this.load();
      });
  }

  /**
   * Release
   */
  ngOnDestroy(): void {
    this._destroyed$.next();
    this._destroyed$.complete();
    this._statisticsSubscription?.unsubscribe();
    this._loadSubscription?.unsubscribe();
    this._builderVariablesSubscription?.unsubscribe();
    if (this._generatingTimer) {
      clearTimeout(this._generatingTimer);
    }
  }

  /**
   * Load the dashboard & the variables of the outbreak
   */
  load(): void {
    this._loadSubscription?.unsubscribe();
    this.loading = true;
    this.loadFailed = false;
    this._loadSubscription = forkJoin([
      this.outbreakDashboardDataService.getDashboard(this.outbreak.id),
      this.outbreakDashboardDataService.getVariables(this.outbreak.id, false)
    ]).subscribe({
      next: ([dashboard, variables]) => {
        this.variables = variables;
        this.builderVariables = null;
        this.charts = dashboard.charts || [];
        this.updatedAt = dashboard.updatedAt;
        this.loading = false;
        this.loadStatistics();
      },
      error: (err) => {
        this.loading = false;
        this.loadFailed = true;
        this.toastV2Service.error(err);
      }
    });
  }

  /**
   * Load the data of every chart (a few at a time)
   */
  loadStatistics(onlyChartIds?: string[]): void {
    const charts: IOutbreakDashboardChart[] = this.charts.filter((chart) => !onlyChartIds || onlyChartIds.indexOf(chart.id) > -1);
    if (!onlyChartIds) {
      this._statisticsSubscription?.unsubscribe();
      this.states = {};
    }
    charts.forEach((chart) => {
      this.states[chart.id] = {
        loading: true,
        failed: false
      };
    });

    this._statisticsSubscription = from(charts)
      .pipe(
        mergeMap((chart) => this.outbreakDashboardDataService
          .getStatistics(this.outbreak.id, chart.source, chart.variable, chart.scale, this.filters, chart.cross)
          .pipe(
            catchError(() => of(null)),
            mergeMap((statistics) => of({
              chart,
              statistics
            }))
          ), OutbreakDashboardComponent.PARALLEL_REQUESTS)
      )
      .subscribe(({ chart, statistics }) => {
        this.states[chart.id] = {
          loading: false,
          failed: !statistics,
          statistics: statistics || undefined
        };
        if (this.generating) {
          this.generatingDone++;
          if (this.generatingDone >= this.generatingTotal) {
            this.stopGenerating();
          }
        }
        this.changeDetectorRef.detectChanges();
      });
  }

  /**
   * State of a chart
   */
  stateOf(chart: IOutbreakDashboardChart): IChartState {
    return this.states[chart.id] || {
      loading: true,
      failed: false
    };
  }

  /**
   * Source of a chart
   */
  sourceOf(chart: IOutbreakDashboardChart): IOutbreakDashboardSource {
    return (this.variables?.sources || []).find((source) => source.key === chart.source);
  }

  /**
   * 2nd variable of a chart (crossing)
   */
  crossVariableOf(chart: IOutbreakDashboardChart): IOutbreakDashboardVariable {
    if (!chart.cross) {
      return undefined;
    }
    const source = (this.variables?.sources || []).find((item) => item.key === chart.cross.source);
    return source?.variables.find((variable) => variable.variable === chart.cross.variable);
  }

  /**
   * Variable of a chart
   */
  variableOf(chart: IOutbreakDashboardChart): IOutbreakDashboardVariable {
    return this.sourceOf(chart)?.variables.find((variable) => variable.variable === chart.variable);
  }

  /**
   * Records of the sources of the dashboard (header)
   */
  get headerSources(): IOutbreakDashboardSource[] {
    const keys: string[] = Array.from(new Set(this.charts.map((chart) => chart.source)));
    return (this.variables?.sources || []).filter((source) => keys.indexOf(source.key) > -1);
  }

  /**
   * Last change of the dashboard
   */
  get updatedAtLabel(): string {
    return this.updatedAt ? LocalizationHelper.displayDateTime(this.updatedAt) : '';
  }

  /**
   * Can something be shown
   */
  get hasVariables(): boolean {
    return (this.variables?.sources || []).some((source) => source.allowed && source.variables.length > 0);
  }

  // ---------------------------------------------------------------------------
  // Builder
  // ---------------------------------------------------------------------------

  /**
   * Open the builder of the whole dashboard
   */
  openBuilder(): void {
    this.withBuilderVariables(() => {
      this.editChart = null;
      this.builderMode = 'create';
    });
  }

  /**
   * Open the builder once the counts of the answers are loaded
   */
  private withBuilderVariables(open: () => void): void {
    if (this.builderVariables) {
      open();
      this.scrollTop();
      return;
    }
    this._builderVariablesSubscription?.unsubscribe();
    this.preparingBuilder = true;
    this.scrollTop();
    this._builderVariablesSubscription = this.outbreakDashboardDataService
      .getVariables(this.outbreak.id)
      .subscribe({
        next: (variables) => {
          this.preparingBuilder = false;
          this.builderVariables = variables;
          open();
        },
        error: (err) => {
          this.preparingBuilder = false;
          this.toastV2Service.error(err);
        }
      });
  }

  /**
   * Add a chart
   */
  addChart(): void {
    this.withBuilderVariables(() => {
      this.editChart = null;
      this.builderKind = 'chart';
      this.builderMode = 'single';
    });
  }

  /**
   * Add a card
   */
  addCard(): void {
    this.withBuilderVariables(() => {
      this.editChart = null;
      this.builderKind = 'card';
      this.builderMode = 'single';
    });
  }

  /**
   * Change a chart
   */
  changeChart(chart: IOutbreakDashboardChart): void {
    this.withBuilderVariables(() => {
      this.editChart = chart;
      this.builderKind = chart.chart === 'card' ? 'card' : 'chart';
      this.builderMode = 'single';
    });
  }

  /**
   * Close the builder
   */
  closeBuilder(): void {
    this.builderMode = null;
    this.editChart = null;
  }

  /**
   * Save the charts made by the builder
   */
  applyBuilder(charts: IOutbreakDashboardChart[]): void {
    const wasEmpty: boolean = !this.charts.length;
    const previous: IOutbreakDashboardChart[] = this.charts;
    const changedIds: string[] = this.changedCharts(previous, charts);
    this.save(charts, () => {
      this.closeBuilder();

      // a new dashboard / many charts: show the generation; otherwise load only what changed
      if (wasEmpty || changedIds.length > 2) {
        this.startGenerating();
        this.loadStatistics();
      } else if (changedIds.length) {
        this.loadStatistics(changedIds);
      }
    });
  }

  /**
   * Charts whose data must be loaded again (new or with another variable / kind of variable)
   */
  private changedCharts(previous: IOutbreakDashboardChart[], charts: IOutbreakDashboardChart[]): string[] {
    return charts
      .filter((chart) => {
        const old = previous.find((entry) => entry.id === chart.id);
        return !old || OutbreakDashboardModel.dataKey(old) !== OutbreakDashboardModel.dataKey(chart) || !this.states[chart.id]?.statistics;
      })
      .map((chart) => chart.id);
  }

  /**
   * Save the dashboard
   */
  private save(charts: IOutbreakDashboardChart[], done?: () => void): void {
    this.saving = true;
    this.outbreakDashboardDataService
      .saveDashboard(this.outbreak.id, charts)
      .subscribe({
        next: (dashboard) => {
          this.saving = false;
          this.charts = dashboard.charts || [];
          this.updatedAt = dashboard.updatedAt;
          if (done) {
            done();
          }
        },
        error: (err) => {
          this.saving = false;
          this.toastV2Service.error(err);
        }
      });
  }

  /**
   * Show the generation of the charts
   */
  private startGenerating(): void {
    this.generating = true;
    this.generatingDone = 0;
    this.generatingTotal = this.charts.length;
    this._generatingStartedAt = Date.now();
    this.scrollTop();

    // never stays on screen for too long
    if (this._generatingTimer) {
      clearTimeout(this._generatingTimer);
    }
    this._generatingTimer = setTimeout(() => this.stopGenerating(), 20000);
  }

  /**
   * Hide the generation (after a short pause, so the end of the progress is seen)
   */
  private stopGenerating(): void {
    if (this._generatingTimer) {
      clearTimeout(this._generatingTimer);
    }
    this._generatingTimer = setTimeout(() => {
      this._generatingTimer = undefined;
      this.generating = false;
      this.changeDetectorRef.detectChanges();
    }, Math.max(450, OutbreakDashboardComponent.MIN_GENERATING_MS - (Date.now() - this._generatingStartedAt)));
  }

  /**
   * Progress of the generation
   */
  get generatingPercent(): number {
    return this.generatingTotal ? Math.round((this.generatingDone * 100) / this.generatingTotal) : 0;
  }

  // ---------------------------------------------------------------------------
  // Actions of a chart
  // ---------------------------------------------------------------------------

  /**
   * Move a chart
   */
  moveChart(index: number, direction: number): void {
    const target: number = index + direction;
    if (target < 0 || target >= this.charts.length) {
      return;
    }
    const charts = this.charts.slice();
    const [chart] = charts.splice(index, 1);
    charts.splice(target, 0, chart);
    this.charts = charts;
    this.save(charts);
  }

  /**
   * Change the width of a chart
   */
  setChartSize(chart: IOutbreakDashboardChart, size: OutbreakDashboardChartSize): void {
    const charts = this.charts.map((entry) => entry.id === chart.id ?
      Object.assign({}, entry, {
        size
      }) :
      entry
    );
    this.charts = charts;
    this.save(charts);
  }

  /**
   * Remove a chart
   */
  removeChart(chart: IOutbreakDashboardChart): void {
    const variable = this.variableOf(chart);
    this.dialogV2Service
      .showConfirmDialog({
        config: {
          title: {
            get: () => 'LNG_PAGE_OUTBREAK_DASHBOARD_REMOVE_CHART_TITLE'
          },
          message: {
            get: () => 'LNG_PAGE_OUTBREAK_DASHBOARD_REMOVE_CHART_MESSAGE',
            data: () => ({
              title: chart.title || (variable ? this.i18nService.instant(variable.text) : chart.variable)
            })
          }
        }
      })
      .subscribe((response) => {
        if (response.button.type === IV2BottomDialogConfigButtonType.CANCEL) {
          return;
        }
        this.save(this.charts.filter((entry) => entry.id !== chart.id));
      });
  }

  /**
   * Remove every chart (start again)
   */
  clearDashboard(): void {
    this.dialogV2Service
      .showConfirmDialog({
        config: {
          title: {
            get: () => 'LNG_PAGE_OUTBREAK_DASHBOARD_CLEAR_TITLE'
          },
          message: {
            get: () => 'LNG_PAGE_OUTBREAK_DASHBOARD_CLEAR_MESSAGE'
          }
        }
      })
      .subscribe((response) => {
        if (response.button.type === IV2BottomDialogConfigButtonType.CANCEL) {
          return;
        }
        this.save([], () => {
          this.states = {};
        });
      });
  }

  // ---------------------------------------------------------------------------
  // Filters
  // ---------------------------------------------------------------------------

  /**
   * Number of active filters
   */
  get activeFiltersCount(): number {
    return [
      this.filters.dateFrom || this.filters.dateTo,
      this.filters.classifications?.length,
      this.filters.locationIds?.length
    ].filter((active) => !!active).length;
  }

  /**
   * Label of the active period
   */
  get periodLabel(): string {
    const format = (value: string) => value ? LocalizationHelper.displayDate(value) : '…';
    return `${format(this.filters.dateFrom)} – ${format(this.filters.dateTo)}`;
  }

  /**
   * Apply the filters
   */
  applyFilters(): void {
    const toDay = (value: any): string => {
      if (!value) {
        return undefined;
      }
      const date = moment.isMoment(value) ? value : moment(value);
      return date.isValid() ? date.format('YYYY-MM-DD') : undefined;
    };
    this.filters = {
      dateFrom: toDay(this.draftFilters.dateFrom),
      dateTo: toDay(this.draftFilters.dateTo),
      classifications: (this.draftFilters.classifications || []).slice(),
      locationIds: (this.draftFilters.locationIds || []).slice()
    };
    this.loadStatistics();
  }

  /**
   * Clear the filters
   */
  clearFilters(): void {
    this.draftFilters = {};
    this.filters = {};
    this.loadStatistics();
  }

  /**
   * Remove one filter
   */
  removeFilter(filter: 'period' | 'classifications' | 'locationIds'): void {
    if (filter === 'period') {
      delete this.draftFilters.dateFrom;
      delete this.draftFilters.dateTo;
    } else {
      delete this.draftFilters[filter];
    }
    this.applyFilters();
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  /**
   * Export the tables of every chart in one CSV file
   */
  exportAll(): void {
    const lines: string[] = [];
    const cards = this.cards?.toArray() || [];
    cards.forEach((card) => {
      const cardLines: string[] = card.csvLines();
      if (!cardLines.length) {
        return;
      }
      lines.push(card.csvTitle(), ...cardLines, '');
    });
    if (!lines.length) {
      return;
    }
    const blob = new Blob([`﻿${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8'
    });
    const url: string = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(this.outbreak?.name || 'dashboard').replace(/[^\w-]+/g, '_')}_${moment().format('YYYY-MM-DD')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Go to the top of the page
   */
  private scrollTop(): void {
    setTimeout(() => {
      const element = document.querySelector('.gd-od');
      element?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    });
  }

  /**
   * Track charts
   */
  trackChart(_index: number, chart: IOutbreakDashboardChart): string {
    return chart.id;
  }
}
