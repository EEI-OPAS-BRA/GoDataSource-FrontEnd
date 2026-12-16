import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { IV2ActionMenuLabel, V2ActionType } from '../../../../shared/components-v2/app-list-table-v2/models/action.model';
import { V2AdvancedFilterComparatorOptions, V2AdvancedFilterComparatorType, V2AdvancedFilterType } from '../../../../shared/components-v2/app-list-table-v2/models/advanced-filter.model';
import { ActivatedRoute } from '@angular/router';
import { IResolverV2ResponseModel } from '../../../../core/services/resolvers/data/models/resolver-response.model';
import { ReferenceDataEntryModel } from '../../../../core/models/reference-data.model';
import { DialogV2Service } from '../../../../core/services/helper/dialog-v2.service';
import { Constants } from '../../../../core/models/constants';
import { SavedFilterData, SavedFilterDataAppliedFilter } from '../../../../core/models/saved-filters.model';
import * as _ from 'lodash';
import { RequestFilterOperator, RequestQueryBuilder } from '../../../../core/helperClasses/request-query-builder';
import { DashboardModel } from '../../../../core/models/dashboard.model';
import { ContactModel } from '../../../../core/models/contact.model';
import { CaseModel } from '../../../../core/models/case.model';
import { PERMISSION } from '../../../../core/models/permission.model';
import { AuthDataService } from '../../../../core/services/data/auth.data.service';
import { UserModel } from '../../../../core/models/user.model';
import { ExportDataExtension, ExportDataMethod } from '../../../../core/services/helper/models/dialog-v2.model';
import { OutbreakModel } from '../../../../core/models/outbreak.model';
import { Subscription } from 'rxjs/internal/Subscription';
import { OutbreakDataService } from '../../../../core/services/data/outbreak.data.service';
import { ConvertHtmlToPDFStep, DomService } from '../../../../core/services/helper/dom.service';
import { ToastV2Service } from '../../../../core/services/helper/toast-v2.service';
import { throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AppCasesKpiDashletComponent } from '../../components/app-cases-kpi-dashlet/app-cases-kpi-dashlet.component';
import { AppContactsKpiDashletComponent } from '../../components/app-contacts-kpi-dashlet/app-contacts-kpi-dashlet.component';
import { AppCotKpiDashletComponent } from '../../components/app-cot-kpi-dashlet/app-cot-kpi-dashlet.component';
import { IV2SideDialogConfigButtonType, IV2SideDialogConfigInputToggle, V2SideDialogConfigInputType } from '../../../../shared/components-v2/app-side-dialog-v2/models/side-dialog-config.model';
import { determineIfSmallScreenMode } from '../../../../core/methods/small-screen-mode';
import { CaseSummaryDashletComponent } from '../../components/case-summary-dashlet/case-summary-dashlet.component';
import { CaseProfileDashletComponent } from '../../components/case-profile-dashlet/case-profile-dashlet.component';
import { CasesByGeographicLocationDashletComponent } from '../../components/case-by-geographic-location-dashlet/case-by-geographic-location-dashlet.component';
import { CasesHospitalizedPieChartDashletComponent } from '../../components/cases-hospitalized-pie-chart-dashlet/cases-hospitalized-pie-chart-dashlet.component';
import { HistogramTransmissionChainsSizeDashletComponent } from '../../components/histogram-transmission-chains-size-dashlet/histogram-transmission-chains-size-dashlet.component';
import { EpiCurveTab, EpiCurveTabsDashletComponent } from '../../components/epi-curve-tabs-dashlet/epi-curve-tabs-dashlet.component';
import { ContactFollowUpTabsDashletComponent } from '../../components/contact-follow-up-tabs-dashlet/contact-follow-up-tabs-dashlet.component';
import { ContactFollowUpFunnelDashletComponent } from '../../components/contact-follow-up-funnel-dashlet/contact-follow-up-funnel-dashlet.component';
import { I18nService } from '../../../../core/services/helper/i18n.service';
import { ReferenceDataHelperService } from '../../../../core/services/helper/reference-data-helper.service';
import { LocalizationHelper, Moment } from '../../../../core/helperClasses/localization-helper';
import { DataQualityDashletComponent } from '../../components/data-quality-dashlet/data-quality-dashlet.component';
import { ContactProfileDashletComponent } from '../../components/contact-profile-dashlet/contact-profile-dashlet.component';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardComponent implements OnInit, OnDestroy {
  // children dashlets
  @ViewChild('caseSummary', { static: false }) private _caseSummary: CaseSummaryDashletComponent;
  @ViewChild('caseProfile', { static: false }) private _caseProfile: CaseProfileDashletComponent;
  @ViewChild('casesPerLocation', { static: false }) private _casesPerLocation: CasesByGeographicLocationDashletComponent;
  @ViewChild('hospitalized', { static: false }) private _hospitalized: CasesHospitalizedPieChartDashletComponent;
  @ViewChild('cotHistogram', { static: false }) private _cotHistogram: HistogramTransmissionChainsSizeDashletComponent;
  @ViewChild('epiCurveTabs', { static: false }) private _epiCurveTabs: EpiCurveTabsDashletComponent;
  @ViewChild('contactFollowUpTabs', { static: false }) private _contactFollowUpTabs: ContactFollowUpTabsDashletComponent;
  @ViewChild('contactFollowUpFunnel', { static: false }) private _contactFollowUpFunnel: ContactFollowUpFunnelDashletComponent;
  @ViewChild('kpiSection', { static: false }) private _kpiSection: ElementRef;
  @ViewChild('kpiCases', { static: false }) private _kpiCases: AppCasesKpiDashletComponent;
  @ViewChild('kpiContacts', { static: false }) private _kpiContacts: AppContactsKpiDashletComponent;
  @ViewChild('kpiCOT', { static: false }) private _kpiCOT: AppCotKpiDashletComponent;
  @ViewChild('dataQuality', { static: false }) private _dataQuality: DataQualityDashletComponent;
  @ViewChild('contactProfile', { static: false }) private _contactProfile: ContactProfileDashletComponent;

  // small screen mode ?
  isSmallScreenMode: boolean = false;

  // determine if all dashlets are expanded
  set allExpanded(expanded: boolean) {
    // expand / collapse - caseSummary
    if (this._caseSummary?.dashlet) {
      this._caseSummary.dashlet.expanded = expanded;
    }

    // expand / collapse - caseProfile
    if (this._caseProfile) {
      this._caseProfile.expanded = expanded;
    }

    // expand / collapse - casesPerLocation
    if (this._casesPerLocation?.dashlet) {
      this._casesPerLocation.dashlet.expanded = expanded;
    }

    // expand / collapse - hospitalized
    if (this._hospitalized?.dashlet) {
      this._hospitalized.dashlet.expanded = expanded;
    }

    // expand / collapse - cotHistogram
    if (this._cotHistogram) {
      this._cotHistogram.expanded = expanded;
    }

    // expand / collapse - epiCurveTabs
    if (this._epiCurveTabs) {
      this._epiCurveTabs.expanded = expanded;
    }

    // expand / collapse - data quality
    if (this._dataQuality) {
      this._dataQuality.expanded = expanded;
    }

    // expand / collapse - contact follow-up (tabs)
    if (this._contactFollowUpTabs) {
      this._contactFollowUpTabs.expanded = expanded;
    }

    // expand / collapse - contact follow-up (funnel)
    if (this._contactFollowUpFunnel) {
      this._contactFollowUpFunnel.expanded = expanded;
    }

    // expand / collapse - contactProfile
    if (this._contactProfile) {
      this._contactProfile.expanded = expanded;
    }

    // expand / collapse - kpiCases
    if (this._kpiCases?.dashlet) {
      this._kpiCases.dashlet.expanded = expanded;
    }

    // expand / collapse - kpiContacts
    if (this._kpiContacts?.dashlet) {
      this._kpiContacts.dashlet.expanded = expanded;
    }

    // expand / collapse - kpiCOT
    if (this._kpiCOT?.dashlet) {
      this._kpiCOT.dashlet.expanded = expanded;
    }
  }
  get allExpanded(): boolean {
    return (
      !this._caseSummary?.dashlet ||
      this._caseSummary.dashlet.expanded
    ) && (
      !this._caseProfile ||
      this._caseProfile.expanded
    ) && (
      !this._casesPerLocation?.dashlet ||
      this._casesPerLocation.dashlet.expanded
    ) && (
      !this._hospitalized?.dashlet ||
      this._hospitalized.dashlet.expanded
    ) && (
      !this._cotHistogram ||
      this._cotHistogram.expanded
    ) && (
      !this._epiCurveTabs ||
      this._epiCurveTabs.expanded
    ) && (
      !this._contactFollowUpTabs ||
      this._contactFollowUpTabs.expanded
    ) && (
      !this._contactFollowUpFunnel ||
      this._contactFollowUpFunnel.expanded
    ) && (
      !this._dataQuality ||
      this._dataQuality.expanded
    ) && (
      !this._contactProfile ||
      this._contactProfile.expanded
    ) && (
      !this._kpiCases?.dashlet ||
      this._kpiCases.dashlet.expanded
    ) && (
      !this._kpiContacts?.dashlet ||
      this._kpiContacts.dashlet.expanded
    ) && (
      !this._kpiCOT?.dashlet ||
      this._kpiCOT.dashlet.expanded
    );
  }

  // quick actions
  quickActions: IV2ActionMenuLabel;

  // used to filter dashlets
  globalFilterDate: string | Moment = LocalizationHelper.now();
  globalFilterLocationId: string = undefined;
  globalFilterClassificationId: string[] = [];

  // applied filters
  private _advancedFiltersApplied: SavedFilterData = new SavedFilterData({
    appliedFilterOperator: RequestFilterOperator.AND,
    appliedFilters: [
      // date
      new SavedFilterDataAppliedFilter({
        filter: {
          uniqueKey: 'dateLNG_GLOBAL_FILTERS_FIELD_LABEL_DATE'
        },
        comparator: V2AdvancedFilterComparatorType.DATE,
        value: this.globalFilterDate
      }),

      // location
      new SavedFilterDataAppliedFilter({
        filter: {
          uniqueKey: 'locationIdLNG_GLOBAL_FILTERS_FIELD_LABEL_LOCATION'
        },
        comparator: V2AdvancedFilterComparatorType.LOCATION,
        value: this.globalFilterLocationId
      }),

      // classification
      new SavedFilterDataAppliedFilter({
        filter: {
          uniqueKey: 'classificationIdLNG_GLOBAL_FILTERS_FIELD_LABEL_CLASSIFICATION'
        },
        comparator: V2AdvancedFilterComparatorType.NONE,
        value: this.globalFilterClassificationId
      })
    ]
  });

  // authenticated user details
  private _authUser: UserModel;

  // selected outbreak
  private _determiningOutbreakSubscriber: Subscription;
  private _outbreakSubscriber: Subscription;
  private _selectedOutbreak: OutbreakModel;
  loadingSelectedOutbreak: boolean;
  public get isOutbreakSelected(): boolean {
    return !!this._selectedOutbreak?.id;
  }

  // epi curve export - waiting for the graph to be rendered
  private _epiCurveExportWaitInterval: ReturnType<typeof setInterval>;

  // visible dashlets
  visibleDashlets: {
    Overview: boolean,
    CaseSummary: boolean,
    CaseProfile: boolean,
    CasesPerLocation: boolean,
    Hospitalized: boolean,
    COTHistogram: boolean,
    EPICurveClassification: boolean,
    EPICurveOutcome: boolean,
    EPICurveReporting: boolean,
    FollowUpOverview: boolean,
    ContactStatus: boolean,
    KPICases: boolean,
    KPIContacts: boolean,
    KPICOT: boolean
    DataQuality: boolean,
    ContactProfile: boolean,
    ContactFollowUpFunnel: boolean,
  } = {
      Overview: false,
      CaseSummary: false,
      CaseProfile: false,
      CasesPerLocation: false,
      Hospitalized: false,
      COTHistogram: false,
      EPICurveClassification: false,
      EPICurveOutcome: false,
      EPICurveReporting: false,
      FollowUpOverview: false,
      ContactStatus: false,
      KPICases: false,
      KPIContacts: false,
      KPICOT: false,
      DataQuality: false,
      ContactProfile: false,
      ContactFollowUpFunnel: false
    };

  /**
   * Constructor
   */
  constructor(
    private changeDetectorRef: ChangeDetectorRef,
    private dialogV2Service: DialogV2Service,
    private activatedRoute: ActivatedRoute,
    private outbreakDataService: OutbreakDataService,
    private i18nService: I18nService,
    private domService: DomService,
    private toastV2Service: ToastV2Service,
    private referenceDataHelperService: ReferenceDataHelperService,
    authDataService: AuthDataService
  ) {
    // update render mode
    this.updateRenderMode();

    // authenticated user
    this._authUser = authDataService.getAuthenticatedUser();

    // determine visible dashlets
    this.visibleDashlets = {
      // Old Dashlets
      Overview: CaseModel.canList(this._authUser),
      CaseSummary: DashboardModel.canViewCaseSummaryDashlet(this._authUser),
      CaseProfile: DashboardModel.canViewCaseSummaryDashlet(this._authUser),
      CasesPerLocation: DashboardModel.canViewCasePerLocationLevelDashlet(this._authUser),
      Hospitalized: DashboardModel.canViewCaseHospitalizedPieChartDashlet(this._authUser),
      COTHistogram: DashboardModel.canViewCotSizeHistogramDashlet(this._authUser),
      EPICurveClassification: DashboardModel.canViewEpiCurveStratifiedByClassificationDashlet(this._authUser),
      EPICurveOutcome: DashboardModel.canViewEpiCurveStratifiedByOutcomeDashlet(this._authUser),
      EPICurveReporting: DashboardModel.canViewEpiCurveStratifiedByClassificationOverReportTimeDashlet(this._authUser),
      FollowUpOverview: DashboardModel.canViewContactFollowUpReportDashlet(this._authUser),
      DataQuality: CaseModel.canList(this._authUser),
      ContactProfile: ContactModel.canList(this._authUser),
      ContactStatus: DashboardModel.canViewContactStatusReportDashlet(this._authUser),
      ContactFollowUpFunnel: ContactModel.canList(this._authUser) &&
        CaseModel.canList(this._authUser) &&
        !!this._authUser?.hasPermissions(PERMISSION.CONTACT_COUNT_SUCCESSFUL_FOLLOW_UPS),

      // KPI - cases
      KPICases: DashboardModel.canViewCaseDeceasedDashlet(this._authUser) ||
        DashboardModel.canViewCaseHospitalizedDashlet(this._authUser) ||
        DashboardModel.canViewCaseWithLessThanXCotactsDashlet(this._authUser) ||
        DashboardModel.canViewNewCasesInPreviousXDaysAmongKnownContactsDashlet(this._authUser) ||
        DashboardModel.canViewNewCasesFromKnownCOTDashlet(this._authUser) ||
        DashboardModel.canViewCasesWithPendingLabResultsDashlet(this._authUser) ||
        DashboardModel.canViewCasesNotIdentifiedThroughContactsDashlet(this._authUser) ||
        DashboardModel.canViewCasesFromFollowUpsDashlet(this._authUser) ||
        DashboardModel.canViewCasesLostToFollowUpsDashlet(this._authUser) ||
        DashboardModel.canViewCasesNotSeenInXDaysDashlet(this._authUser) ||
        DashboardModel.canViewCasesSeenDashlet(this._authUser) ||
        DashboardModel.canViewCasesWithSuccessfulFollowUpsDashlet(this._authUser),

      // KPI - contacts
      KPIContacts: DashboardModel.canViewContactsPerCaseMeanDashlet(this._authUser) ||
        DashboardModel.canViewContactsPerCaseMedianDashlet(this._authUser) ||
        DashboardModel.canViewContactsFromFollowUpsDashlet(this._authUser) ||
        DashboardModel.canViewContactsLostToFollowUpsDashlet(this._authUser) ||
        DashboardModel.canViewContactsNotSeenInXDaysDashlet(this._authUser) ||
        DashboardModel.canViewContactsBecomeCasesDashlet(this._authUser) ||
        DashboardModel.canViewContactsSeenDashlet(this._authUser) ||
        DashboardModel.canViewContactsWithSuccessfulFollowUpsDashlet(this._authUser),

      // KPI - COT
      KPICOT: DashboardModel.canViewIndependentCOTDashlet(this._authUser) ||
        DashboardModel.canViewContactsNotSeenInXDaysDashlet(this._authUser) ||
        DashboardModel.canViewContactsBecomeCasesDashlet(this._authUser)
    };
  }

  /**
   * Component initialized
   */
  ngOnInit(): void {
    // subscribe to outbreak changes
    this._outbreakSubscriber = this.outbreakDataService
      .getSelectedOutbreakSubject()
      .subscribe((selectedOutbreak: OutbreakModel) => {
        // update outbreak
        this._selectedOutbreak = selectedOutbreak;

        // found selected outbreak ?
        if (this._selectedOutbreak?.id) {
          // initialize quick actions
          this.initializeQuickActions();

          // redraw data
          this.detectChanges();
        }
      });

    // subscribe to outbreak determining changes
    this._determiningOutbreakSubscriber = this.outbreakDataService
      .getDeterminingOutbreakSubject()
      .subscribe((determining) => {
        // determining ?
        this.loadingSelectedOutbreak = determining;

        // redraw data
        this.detectChanges();
      });
  }

  /**
   * Release resources
   */
  ngOnDestroy(): void {
    // selected outbreak
    if (this._outbreakSubscriber) {
      this._outbreakSubscriber.unsubscribe();
      this._outbreakSubscriber = undefined;
    }

    // determining outbreak
    if (this._determiningOutbreakSubscriber) {
      this._determiningOutbreakSubscriber.unsubscribe();
      this._determiningOutbreakSubscriber = undefined;
    }

    // epi curve export waiting
    this.stopEpiCurveExportWait();
  }

  /**
   * Refresh template
   */
  detectChanges(): void {
    this.changeDetectorRef.detectChanges();
  }

  /**
   * Initialize quick actions
   */
  initializeQuickActions(): void {
    // initialize quick actions
    this.quickActions = {
      type: V2ActionType.MENU,
      label: 'LNG_PAGE_DASHBOARD_REPORTS_BUTTON_LABEL',
      visible: () => DashboardModel.canExportCaseClassificationPerLocationReport(this._authUser) ||
        DashboardModel.canExportCaseFollowUpSuccessRateReport(this._authUser) ||
        DashboardModel.canExportContactFollowUpSuccessRateReport(this._authUser) ||
        DashboardModel.canViewEpiCurveStratifiedByClassificationDashlet(this._authUser) ||
        DashboardModel.canViewEpiCurveStratifiedByOutcomeDashlet(this._authUser) ||
        DashboardModel.canViewEpiCurveStratifiedByClassificationOverReportTimeDashlet(this._authUser) ||
        (
          DashboardModel.canExportKpi(this._authUser) && (
            this.visibleDashlets.KPICases ||
            this.visibleDashlets.KPIContacts ||
            this.visibleDashlets.KPICOT
          )
        ),
      menuOptions: [
        // Export case classification per location report
        {
          label: {
            get: () => 'LNG_PAGE_DASHBOARD_CASES_BY_CLASSIFICATION_LOCATION_REPORT_LABEL'
          },
          action: {
            click: () => {
              // initialization
              const qb = new RequestQueryBuilder();

              // date
              if (this.globalFilterDate) {
                qb.filter.byDateRange(
                  'dateOfReporting', {
                    endDate: LocalizationHelper.toMoment(this.globalFilterDate).endOf('day').format()
                  }
                );
              }

              // location
              if (this.globalFilterLocationId) {
                qb.filter.byEquality(
                  'addresses.parentLocationIdFilter',
                  this.globalFilterLocationId
                );
              }

              // classification
              // since we display all classifications in the exported file, it would be strange to filter them by classification
              // so there is nothing to filter here
              // if (this.globalFilterClassificationId) {
              //     qb.filter.bySelect(
              //         'classification',
              //         this.globalFilterClassificationId,
              //         false,
              //         null
              //     );
              // }

              // export
              this.dialogV2Service.showExportData({
                title: {
                  get: () => 'LNG_PAGE_DASHBOARD_CASES_BY_CLASSIFICATION_LOCATION_REPORT_LABEL'
                },
                export: {
                  url: `/outbreaks/${this._selectedOutbreak.id}/cases/per-classification-per-location-level-report/download/`,
                  async: false,
                  method: ExportDataMethod.GET,
                  fileName: `${this.i18nService.instant('LNG_PAGE_DASHBOARD_CASES_BY_CLASSIFICATION_LOCATION_REPORT_LABEL')} - ${LocalizationHelper.now().format('YYYY-MM-DD HH:mm')}`,
                  queryBuilder: qb,
                  allow: {
                    types: [
                      ExportDataExtension.PDF
                    ]
                  }
                }
              });
            }
          },
          visible: () => DashboardModel.canExportCaseClassificationPerLocationReport(this._authUser)
        },

        // Export case follow-up success rate
        {
          label: {
            get: () => 'LNG_PAGE_DASHBOARD_CASES_FOLLOWUP_SUCCESS_RATE_REPORT_LABEL'
          },
          action: {
            click: () => {
              // initialization
              const qb = new RequestQueryBuilder();

              // date filters
              if (this.globalFilterDate) {
                // pdf report
                qb.filter.flag(
                  'dateOfFollowUp',
                  LocalizationHelper.toMoment(this.globalFilterDate).startOf('day').format()
                );

                // same as list view
                qb.filter.byDateRange(
                  'dateOfReporting', {
                    endDate: LocalizationHelper.toMoment(this.globalFilterDate).endOf('day').format()
                  }
                );
              }

              // location
              if (this.globalFilterLocationId) {
                qb.filter.byEquality(
                  'addresses.parentLocationIdFilter',
                  this.globalFilterLocationId
                );
              }

              // export
              this.dialogV2Service.showExportData({
                title: {
                  get: () => 'LNG_PAGE_DASHBOARD_CASES_FOLLOWUP_SUCCESS_RATE_REPORT_LABEL'
                },
                export: {
                  url: `/outbreaks/${this._selectedOutbreak.id}/cases/per-location-level-tracing-report/download/`,
                  async: false,
                  method: ExportDataMethod.GET,
                  fileName: `${this.i18nService.instant('LNG_PAGE_DASHBOARD_CASES_FOLLOWUP_SUCCESS_RATE_REPORT_LABEL')} - ${LocalizationHelper.now().format('YYYY-MM-DD HH:mm')}`,
                  queryBuilder: qb,
                  allow: {
                    types: [
                      ExportDataExtension.PDF
                    ]
                  }
                }
              });
            }
          },
          visible: () => DashboardModel.canExportCaseFollowUpSuccessRateReport(this._authUser)
        },

        // Export contact follow-up success rate
        {
          label: {
            get: () => 'LNG_PAGE_DASHBOARD_CONTACTS_FOLLOWUP_SUCCESS_RATE_REPORT_LABEL'
          },
          action: {
            click: () => {
              // initialization
              const qb = new RequestQueryBuilder();

              // date filters
              if (this.globalFilterDate) {
                // pdf report
                qb.filter.flag(
                  'dateOfFollowUp',
                  LocalizationHelper.toMoment(this.globalFilterDate).startOf('day').format()
                );

                // same as list view
                qb.filter.byDateRange(
                  'dateOfReporting', {
                    endDate: LocalizationHelper.toMoment(this.globalFilterDate).endOf('day').format()
                  }
                );
              }

              // location
              if (this.globalFilterLocationId) {
                qb.filter.byEquality(
                  'addresses.parentLocationIdFilter',
                  this.globalFilterLocationId
                );
              }

              // classification
              // there is no need to filter by classification since this api filters contacts and not cases...
              // if (this.globalFilterClassificationId) {
              //     qb.filter.bySelect(
              //         'classification',
              //         this.globalFilterClassificationId,
              //         false,
              //         null
              //     );
              // }

              // export
              this.dialogV2Service.showExportData({
                title: {
                  get: () => 'LNG_PAGE_DASHBOARD_CONTACTS_FOLLOWUP_SUCCESS_RATE_REPORT_LABEL'
                },
                export: {
                  url: `/outbreaks/${this._selectedOutbreak.id}/contacts/per-location-level-tracing-report/download/`,
                  async: false,
                  method: ExportDataMethod.GET,
                  fileName: `${this.i18nService.instant('LNG_PAGE_DASHBOARD_CONTACTS_FOLLOWUP_SUCCESS_RATE_REPORT_LABEL')} - ${LocalizationHelper.now().format('YYYY-MM-DD HH:mm')}`,
                  queryBuilder: qb,
                  allow: {
                    types: [
                      ExportDataExtension.PDF
                    ]
                  }
                }
              });
            }
          },
          visible: () => DashboardModel.canExportContactFollowUpSuccessRateReport(this._authUser)
        },

        // Export EPI - Classification
        {
          label: {
            get: () => 'LNG_PAGE_DASHBOARD_EPI_CURVE_CLASSIFICATION_TITLE_SHORT'
          },
          action: {
            click: () => {
              this.exportEpiCurveTab(
                'classification',
                'app-epi-curve-dashlet',
                '.gd-dashlet-epi-curve',
                'LNG_PAGE_DASHBOARD_EPI_CURVE_CLASSIFICATION_TITLE'
              );
            }
          },
          visible: () => DashboardModel.canViewEpiCurveStratifiedByClassificationDashlet(this._authUser)
        },

        // Export EPI - Outcome
        {
          label: {
            get: () => 'LNG_PAGE_DASHBOARD_EPI_CURVE_OUTCOME_TITLE_SHORT'
          },
          action: {
            click: () => {
              this.exportEpiCurveTab(
                'outcome',
                'app-epi-curve-outcome-dashlet',
                '.gd-dashlet-epi-curve-outcome',
                'LNG_PAGE_DASHBOARD_EPI_CURVE_OUTCOME_TITLE'
              );
            }
          },
          visible: () => DashboardModel.canViewEpiCurveStratifiedByOutcomeDashlet(this._authUser)
        },

        // Export EPI - Reporting Classification
        {
          label: {
            get: () => 'LNG_PAGE_DASHBOARD_EPI_CURVE_REPORTING_TITLE_SHORT'
          },
          action: {
            click: () => {
              this.exportEpiCurveTab(
                'reporting',
                'app-epi-curve-reporting-dashlet',
                '.gd-dashlet-epi-curve-reporting',
                'LNG_PAGE_DASHBOARD_EPI_CURVE_REPORTING_TITLE'
              );
            }
          },
          visible: () => DashboardModel.canViewEpiCurveStratifiedByClassificationOverReportTimeDashlet(this._authUser)
        },

        // Export KPI
        {
          label: {
            get: () => 'LNG_PAGE_DASHBOARD_KPIS_REPORT_LABEL'
          },
          action: {
            click: () => {
              // display error message if we try to render empty item
              if (
                !this._kpiCases.dashlet.expanded &&
                !this._kpiContacts.dashlet.expanded &&
                !this._kpiCOT.dashlet.expanded
              ) {
                // err
                this.toastV2Service.error('LNG_PAGE_DASHBOARD_KPIS_ELEMENTS_NOT_VISIBLE_ERROR_MSG');

                // finished
                return;
              }

              // convert dom container to image
              const loading = this.dialogV2Service.showLoadingDialog();
              this.domService
                .convertHTML2PDF(
                  this._kpiSection.nativeElement,
                  `${this.i18nService.instant('LNG_PAGE_DASHBOARD_KPIS_REPORT_LABEL')}.pdf`, {
                    onclone: (_document, element) => {
                      // disable box shadow - otherwise export doesn't look good
                      (element.querySelectorAll('.gd-dashlet-kpi') || [])
                        .forEach((node) => {
                          node.style.boxShadow = 'none';
                        });
                    }
                  },
                  (step) => {
                    // determine percent
                    let percent: number;
                    switch (step) {
                      case ConvertHtmlToPDFStep.INITIALIZED:
                        percent = 5;
                        break;
                      case ConvertHtmlToPDFStep.CONVERTING_HTML_TO_PDF:
                        percent = 50;
                        break;
                      case ConvertHtmlToPDFStep.EXPORTING_PDF:
                        percent = 99;
                        break;
                    }

                    // update dialog percent
                    loading.message({
                      message: `${percent}%`
                    });
                  }
                )
                .pipe(
                  catchError((err) => {
                    this.toastV2Service.error(err);
                    loading.close();
                    return throwError(err);
                  })
                )
                .subscribe(() => {
                  // finished
                  loading.close();
                });
            }
          },
          visible: () => DashboardModel.canExportKpi(this._authUser) && (
            this.visibleDashlets.KPICases ||
            this.visibleDashlets.KPIContacts ||
            this.visibleDashlets.KPICOT
          )
        }
      ]
    };
  }

  /**
   * Show advanced filters
   */
  showAdvancedFilters(): void {
    // show advanced filters dialog
    this.dialogV2Service
      .showAdvancedFiltersDialog(
        Constants.APP_PAGE.DASHBOARD.value,
        [
          // Date
          {
            type: V2AdvancedFilterType.DATE,
            field: 'date',
            label: 'LNG_GLOBAL_FILTERS_FIELD_LABEL_DATE',
            filterBy: (_qb, filter) => {
              this.globalFilterDate = filter.value;
            }
          },

          // Location
          {
            type: V2AdvancedFilterType.LOCATION_SINGLE,
            field: 'locationId',
            label: 'LNG_GLOBAL_FILTERS_FIELD_LABEL_LOCATION',
            optional: true,
            clearable: true,
            filterBy: (_qb, filter) => {
              this.globalFilterLocationId = filter.value ?
                filter.value :
                undefined;
            }
          },

          // Classification
          {
            type: V2AdvancedFilterType.MULTISELECT,
            field: 'classificationId',
            label: 'LNG_GLOBAL_FILTERS_FIELD_LABEL_CLASSIFICATION',
            options: this.referenceDataHelperService.filterPerOutbreakOptions(
              this._selectedOutbreak,
              (this.activatedRoute.snapshot.data.classification as IResolverV2ResponseModel<ReferenceDataEntryModel>).options,
              undefined
            ),
            optional: true,
            allowedComparators: [
              _.find(V2AdvancedFilterComparatorOptions[V2AdvancedFilterType.MULTISELECT], { value: V2AdvancedFilterComparatorType.NONE })
            ],
            filterBy: (_qb, filter) => {
              this.globalFilterClassificationId = filter.value;
            }
          }
        ],
        this._advancedFiltersApplied,
        {
          operatorHide: true,
          disableAdd: true,
          disableReset: true,
          disableDelete: true
        }
      )
      .subscribe((response) => {
        // cancelled ?
        if (!response) {
          return;
        }

        // set data
        this._advancedFiltersApplied = response.filtersApplied;

        // update ui
        this.detectChanges();
      });
  }

  /**
   * Open the epi curve tab (if needed) and export it after the graph is rendered
   */
  private exportEpiCurveTab(
    tab: EpiCurveTab,
    elementSelector: string,
    boxShadowSelector: string,
    fileName: string
  ): void {
    // stop previous waiting (if any)
    this.stopEpiCurveExportWait();

    // expand dashlet and open tab
    if (this._epiCurveTabs) {
      this._epiCurveTabs.showTab(tab);
    }

    // wait for the graph to be rendered (max 10 seconds)
    const graphSelector: string = `${elementSelector} svg`;
    const startedAt: number = Date.now();
    this._epiCurveExportWaitInterval = setInterval(() => {
      // still waiting ?
      if (
        !document.querySelector(graphSelector) &&
        Date.now() - startedAt < 10000
      ) {
        return;
      }

      // stop waiting
      this.stopEpiCurveExportWait();

      // export
      // - if the graph still isn't rendered, getEpiCurveDashlet displays the "not visible" warning
      this.getEpiCurveDashlet(
        elementSelector,
        boxShadowSelector,
        fileName
      );
    }, 200);
  }

  /**
   * Stop waiting for the epi curve graph
   */
  private stopEpiCurveExportWait(): void {
    if (this._epiCurveExportWaitInterval) {
      clearInterval(this._epiCurveExportWaitInterval);
      this._epiCurveExportWaitInterval = undefined;
    }
  }

  /**
   * Get Epi curve dashlet
   */
  private getEpiCurveDashlet(
    elementSelector: string,
    boxShadowSelector: string,
    fileName: string
  ): void {
    // check that graph is rendered
    if (!document.querySelector(`${elementSelector} svg`)) {
      // display warning
      this.toastV2Service.notice(
        'LNG_PAGE_DASHBOARD_EPI_ELEMENT_NOT_VISIBLE_ERROR_MSG',
        { fileName: this.i18nService.instant(fileName) }
      );

      // finished
      return;
    }

    // show configuration dialog
    this.dialogV2Service.showSideDialog({
      // title
      title: {
        get: () => 'LNG_PAGE_DASHBOARD_EPI_CURVE_EXPORT_FORMAT'
      },

      // inputs
      hideInputFilter: true,
      inputs: [
        {
          type: V2SideDialogConfigInputType.TOGGLE,
          value: false,
          name: 'exportFormat',
          options: [
            {
              label: 'LNG_PAGE_DASHBOARD_EPI_CURVE_EXPORT_FORMAT_MULTI_PAGE',
              value: false
            },
            {
              label: 'LNG_PAGE_DASHBOARD_EPI_CURVE_EXPORT_FORMAT_SINGLE_PAGE',
              value: true
            }
          ]
        }
      ],

      // buttons
      bottomButtons: [
        {
          label: 'LNG_COMMON_BUTTON_EXPORT',
          type: IV2SideDialogConfigButtonType.OTHER,
          color: 'primary',
          key: 'save'
        }, {
          type: IV2SideDialogConfigButtonType.CANCEL,
          label: 'LNG_COMMON_BUTTON_CANCEL',
          color: 'text'
        }
      ]
    }).subscribe((response) => {
      // cancelled ?
      if (response.button.type === IV2SideDialogConfigButtonType.CANCEL) {
        return;
      }

      // determine export format
      const exportAsSinglePage: boolean = (response.data.map.exportFormat as IV2SideDialogConfigInputToggle).value as boolean;

      // close popup
      response.handler.hide();

      // export
      const loading = this.dialogV2Service.showLoadingDialog();
      this.domService
        .convertHTML2PDF(
          document.querySelector(elementSelector),
          `${this.i18nService.instant(fileName)} - ${LocalizationHelper.now().format('YYYY-MM-DD HH:mm')}.pdf`, {
            splitType: exportAsSinglePage ?
              'grid' :
              'auto',
            onclone: (_document, element) => {
              // disable box shadow - otherwise export doesn't look good
              const container = element.querySelector<HTMLElement>(boxShadowSelector);
              if (container) {
                container.style.boxShadow = 'none';
              }
            }
          },
          (step) => {
            // determine percent
            let percent: number;
            switch (step) {
              case ConvertHtmlToPDFStep.INITIALIZED:
                percent = 5;
                break;
              case ConvertHtmlToPDFStep.CONVERTING_HTML_TO_PDF:
                percent = 50;
                break;
              case ConvertHtmlToPDFStep.EXPORTING_PDF:
                percent = 99;
                break;
            }

            // update dialog percent
            loading.message({
              message: `${percent}%`
            });
          }
        )
        .pipe(
          catchError((err) => {
            this.toastV2Service.error(err);
            loading.close();
            return throwError(err);
          })
        )
        .subscribe(() => {
          // finished
          loading.close();
        });
    });
  }

  /**
   * Update website render mode
   */
  @HostListener('window:resize')
  private updateRenderMode(): void {
    // small screen mode ?
    this.isSmallScreenMode = determineIfSmallScreenMode();
  }
}
