import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ViewEncapsulation } from '@angular/core';
import { forkJoin, Subscription } from 'rxjs';
import { OutbreakDataService } from '../../../../core/services/data/outbreak.data.service';
import { OutbreakModel } from '../../../../core/models/outbreak.model';
import { ContactDataService } from '../../../../core/services/data/contact.data.service';
import { CaseDataService } from '../../../../core/services/data/case.data.service';
import { FollowUpsDataService } from '../../../../core/services/data/follow-ups.data.service';
import { MetricContactsWithSuccessfulFollowUp } from '../../../../core/models/metrics/metric.contacts-with-success-follow-up.model';
import { DebounceTimeCaller } from '../../../../core/helperClasses/debounce-time-caller';
import { RequestQueryBuilder } from '../../../../core/helperClasses/request-query-builder';
import { LocalizationHelper, Moment } from '../../../../core/helperClasses/localization-helper';
import { Constants } from '../../../../core/models/constants';
import { IBasicCount } from '../../../../core/models/basic-count.interface';
import { I18nService } from '../../../../core/services/helper/i18n.service';
import { IBbDonutChartItem } from '../bb-donut-chart/bb-donut-chart.component';
import { IV2DateRange } from '../../../../shared/forms-v2/components/app-form-date-range-v2/models/date.model';
import { EpiCurveHelper } from '../../helperClasses/epi-curve-helper';

/**
 * Funnel stage
 */
interface IContactFollowUpFunnelStage {
  number: number;
  icon: string;
  label: string;
  count: number;
  total: number;
  percentage: string;

  // arrow height (% of the cascade height)
  height: number;
}

/**
 * Variation between two consecutive stages
 */
interface IContactFollowUpFunnelTransition {
  from: number;
  to: number;
  difference: number;
  percentage: string;
  largest: boolean;
}

/**
 * Distribution of eligible contacts by outcome (donut + table)
 */
interface IContactFollowUpFunnelDistributionRow {
  key: string;
  label: string;
  color: string;
  count: number;
  percentage: string;
}

/**
 * Contact follow-up funnel indicators
 */
interface IContactFollowUpFunnel {
  // counts
  identified: number;
  eligible: number;
  startedFollowUp: number;
  stillUnderFollowUp: number;
  completed: number;
  lost: number;
  becameCases: number;
  otherEligible: number;

  // percentages
  eligibilityPercentage: string;
  startedFollowUpPercentage: string;
  completedPercentage: string;
  lostPercentage: string;
  becameCasesPercentage: string;
  stillUnderFollowUpPercentage: string;
  otherEligiblePercentage: string;

  // cascade
  stages: IContactFollowUpFunnelStage[];
  transitions: IContactFollowUpFunnelTransition[];

  // last update
  lastUpdate: string;
}

@Component({
  selector: 'app-contact-follow-up-funnel-dashlet',
  encapsulation: ViewEncapsulation.None,
  templateUrl: './contact-follow-up-funnel-dashlet.component.html',
  styleUrls: ['./contact-follow-up-funnel-dashlet.component.scss']
})
export class ContactFollowUpFunnelDashletComponent implements OnInit, OnDestroy {
  // contact final follow-up status (reference data)
  private static readonly FOLLOW_UP_STATUS = {
    UNDER_FOLLOW_UP: 'LNG_REFERENCE_DATA_CONTACT_FINAL_FOLLOW_UP_STATUS_TYPE_UNDER_FOLLOW_UP',
    COMPLETED: 'LNG_REFERENCE_DATA_CONTACT_FINAL_FOLLOW_UP_STATUS_TYPE_FOLLOW_UP_COMPLETED',
    LOST: 'LNG_REFERENCE_DATA_CONTACT_FINAL_FOLLOW_UP_STATUS_TYPE_LOST_TO_FOLLOW_UP'
  };

  // arrow height => MIN + (100 - MIN) x (stage / identified)
  // - the minimum keeps the percentage readable inside the smallest arrows
  private static readonly MIN_STAGE_HEIGHT: number = 35;

  // only these transitions are part of the flow (1 -> 2, 2 -> 3, 3 -> 4)
  // - stages 5 and 6 are outcomes, so they don't compete for "largest reduction"
  private static readonly SEQUENTIAL_TRANSITIONS: number = 3;

  // distribution of eligible contacts by outcome (donut colors)
  private static readonly DISTRIBUTION_COLORS = {
    COMPLETED: '#2F7977',
    LOST: '#ED7D31',
    BECAME_CASES: '#D72631',
    UNDER_FOLLOW_UP: '#82AFAD',
    OTHER: '#C9CACD'
  };

  // detect changes
  @Output() detectChanges = new EventEmitter<void>();

  // expanded / collapsed ?
  expanded: boolean = false;

  // data
  funnel: IContactFollowUpFunnel = null;
  displayLoading: boolean = false;
  loadError: boolean = false;

  // distribution of eligible contacts by outcome
  distributionRows: IContactFollowUpFunnelDistributionRow[] = [];
  distributionChartItems: IBbDonutChartItem[] = [];
  distributionCenterTitle: string = '';


  // period filter (date of reporting) - empty => everything until the global date filter / today
  period: IV2DateRange = {
    startDate: undefined,
    endDate: undefined
  };

  // selected period label (epidemiological weeks)
  periodLabel: {
    token: string,
    params: { [key: string]: number }
  } = null;

  // Global filters => Date
  private _globalFilterDate: Moment | string;
  @Input() set globalFilterDate(globalFilterDate: Moment | string) {
    this._globalFilterDate = globalFilterDate;
    this.refreshDataCaller.call();
  }
  get globalFilterDate(): Moment | string {
    return this._globalFilterDate;
  }

  // Global Filters => Location
  private _globalFilterLocationId: string;
  @Input() set globalFilterLocationId(globalFilterLocationId: string) {
    this._globalFilterLocationId = globalFilterLocationId;
    this.refreshDataCaller.call();
  }
  get globalFilterLocationId(): string {
    return this._globalFilterLocationId;
  }

  // outbreak
  private _outbreakId: string;

  // subscribers
  private _outbreakSubscriber: Subscription;
  private _dataSubscriber: Subscription;

  /**
   * Global Filters changed
   */
  protected refreshDataCaller = new DebounceTimeCaller(() => {
    this.refreshData();
  }, 100);

  /**
   * Constructor
   */
  constructor(
    private outbreakDataService: OutbreakDataService,
    private contactDataService: ContactDataService,
    private caseDataService: CaseDataService,
    private followUpsDataService: FollowUpsDataService,
    private i18nService: I18nService
  ) {}

  /**
   * Component initialized
   */
  ngOnInit(): void {
    this._outbreakSubscriber = this.outbreakDataService
      .getSelectedOutbreakSubject()
      .subscribe((selectedOutbreak: OutbreakModel) => {
        if (selectedOutbreak?.id) {
          this._outbreakId = selectedOutbreak.id;
          this.refreshDataCaller.call();
        }
      });
  }

  /**
   * Component destroyed
   */
  ngOnDestroy(): void {
    // outbreak subscriber
    if (this._outbreakSubscriber) {
      this._outbreakSubscriber.unsubscribe();
      this._outbreakSubscriber = null;
    }

    // data
    this.stopDataSubscriber();

    // debounce caller
    if (this.refreshDataCaller) {
      this.refreshDataCaller.unsubscribe();
      this.refreshDataCaller = null;
    }
  }

  /**
   * Stop data subscriber
   */
  private stopDataSubscriber(): void {
    if (this._dataSubscriber) {
      this._dataSubscriber.unsubscribe();
      this._dataSubscriber = null;
    }
  }

  /**
   * Period changed
   */
  changePeriod(): void {
    this.refreshDataCaller.call();
  }

  /**
   * Common filters (period / date of reporting + location)
   * - period selected in the card => date of reporting inside the period
   * - no period => date of reporting until the reference date (global date filter or today)
   */
  private buildQuery(
    referenceDate: Moment,
    extraConditions: any
  ): RequestQueryBuilder {
    const qb = new RequestQueryBuilder();

    // date of reporting
    qb.filter.byDateRange(
      'dateOfReporting', {
        startDate: this.period?.startDate ?
          LocalizationHelper.toMoment(this.period.startDate).clone().startOf('day').format() :
          undefined,
        endDate: this.getPeriodEndDate(referenceDate).format()
      }
    );

    // location
    if (this.globalFilterLocationId) {
      qb.filter.byEquality(
        'addresses.parentLocationIdFilter',
        this.globalFilterLocationId
      );
    }

    // indicator specific conditions
    if (extraConditions) {
      qb.filter.where(extraConditions);
    }

    // finished
    return qb;
  }

  /**
   * Eligible contacts with at least one performed follow-up (visit) in the period
   * - follow-up date inside the period
   * - contact filters (date of reporting + location + eligible) applied through the "contact" relation
   */
  private buildFollowedUpQuery(referenceDate: Moment): RequestQueryBuilder {
    const qb = new RequestQueryBuilder();

    // follow-up date
    qb.filter.byDateRange(
      'date', {
        startDate: this.period?.startDate ?
          LocalizationHelper.toMoment(this.period.startDate).clone().startOf('day').format() :
          undefined,
        endDate: this.getPeriodEndDate(referenceDate).format()
      }
    );

    // same contacts as the eligible stage
    qb.include('contact').queryBuilder.merge(
      this.buildQuery(referenceDate, {
        'followUp.startDate': {
          neq: null
        }
      })
    );

    // finished
    return qb;
  }

  /**
   * Refresh data
   */
  refreshData(): void {
    // outbreak not selected yet ?
    if (!this._outbreakId) {
      return;
    }

    // release previous request
    this.stopDataSubscriber();

    // reference date (global date filter or today)
    const referenceDate: Moment = this.globalFilterDate ?
      LocalizationHelper.toMoment(this.globalFilterDate) :
      LocalizationHelper.now();


    // period label
    this.updatePeriodLabel(referenceDate);

    // contacts that became cases (converted contacts are stored as cases)
    const becameCasesCondition = {
      and: [{
        wasContact: true
      }, {
        classification: {
          neq: Constants.CASE_CLASSIFICATION.NOT_A_CASE
        }
      }]
    };

    // retrieve all stages in parallel
    this.displayLoading = true;
    this.detectChanges.emit();
    this._dataSubscriber = forkJoin({
      contacts: this.contactDataService.getContactsCount(this._outbreakId, this.buildQuery(referenceDate, null)),
      contactsEligible: this.contactDataService.getContactsCount(this._outbreakId, this.buildQuery(referenceDate, {
        'followUp.startDate': {
          neq: null
        }
      })),
      underFollowUp: this.contactDataService.getContactsCount(this._outbreakId, this.buildQuery(referenceDate, {
        'followUp.status': ContactFollowUpFunnelDashletComponent.FOLLOW_UP_STATUS.UNDER_FOLLOW_UP
      })),
      completed: this.contactDataService.getContactsCount(this._outbreakId, this.buildQuery(referenceDate, {
        'followUp.status': ContactFollowUpFunnelDashletComponent.FOLLOW_UP_STATUS.COMPLETED
      })),
      lost: this.contactDataService.getContactsCount(this._outbreakId, this.buildQuery(referenceDate, {
        'followUp.status': ContactFollowUpFunnelDashletComponent.FOLLOW_UP_STATUS.LOST
      })),
      becameCases: this.caseDataService.getCasesCount(this._outbreakId, this.buildQuery(referenceDate, becameCasesCondition)),
      followedUp: this.followUpsDataService.getContactsWithSuccessfulFollowUp(this._outbreakId, this.buildFollowedUpQuery(referenceDate))
    }).subscribe({
      next: (data: {
        contacts: IBasicCount,
        contactsEligible: IBasicCount,
        underFollowUp: IBasicCount,
        completed: IBasicCount,
        lost: IBasicCount,
        becameCases: IBasicCount,
        followedUp: MetricContactsWithSuccessfulFollowUp
      }) => {
        // set data
        this._dataSubscriber = null;
        this.loadError = false;
        this.funnel = this.buildFunnel(
          data.contacts?.count || 0,
          data.contactsEligible?.count || 0,
          data.underFollowUp?.count || 0,
          data.completed?.count || 0,
          data.lost?.count || 0,
          data.becameCases?.count || 0,
          data.followedUp?.contactsWithSuccessfulFollowupsCount || 0
        );
        this.buildDistribution();
        this.displayLoading = false;
        this.detectChanges.emit();
      },
      error: () => {
        // finished
        this._dataSubscriber = null;
        this.loadError = true;
        this.funnel = null;
        this.buildDistribution();
        this.displayLoading = false;
        this.detectChanges.emit();
      }
    });
  }

  /**
   * Period end (end of the selected period or reference date)
   */
  private getPeriodEndDate(referenceDate: Moment): Moment {
    return (
      this.period?.endDate ?
        LocalizationHelper.toMoment(this.period.endDate).clone() :
        referenceDate.clone()
    ).endOf('day');
  }

  /**
   * Selected period label in epidemiological weeks (e.g. "SE 22 a SE 42 de 2025")
   */
  private updatePeriodLabel(referenceDate: Moment): void {
    // epidemiological weeks (start on Sunday)
    const weekType: string = Constants.EPI_CURVE_WEEK_TYPES.EPI.value;
    const end = EpiCurveHelper.getWeek(this.getPeriodEndDate(referenceDate), weekType);

    // no start => everything until the end week
    if (!this.period?.startDate) {
      this.periodLabel = {
        token: 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_PERIOD_UNTIL_LABEL',
        params: {
          endWeek: end.week,
          endYear: end.year
        }
      };
      return;
    }

    // start week
    const start = EpiCurveHelper.getWeek(
      LocalizationHelper.toMoment(this.period.startDate).clone().startOf('day'),
      weekType
    );

    // same year ?
    this.periodLabel = {
      token: start.year === end.year ?
        'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_PERIOD_WEEKS_LABEL' :
        'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_PERIOD_WEEKS_YEARS_LABEL',
      params: {
        startWeek: start.week,
        startYear: start.year,
        endWeek: end.week,
        endYear: end.year
      }
    };
  }

  /**
   * Build funnel data from the retrieved counts
   */
  private buildFunnel(
    contacts: number,
    contactsEligible: number,
    stillUnderFollowUp: number,
    completed: number,
    lost: number,
    becameCases: number,
    followedUp: number
  ): IContactFollowUpFunnel {
    // contacts that became cases are part of the identified and eligible contacts
    const identified: number = contacts + becameCases;
    const eligible: number = contactsEligible + becameCases;

    // started follow-up = eligible contacts with at least one performed visit in the period + became cases
    // (converted contacts are no longer contacts, so their visits are not counted by the follow-up endpoint)
    const startedFollowUp: number = Math.min(followedUp + becameCases, eligible);

    // eligible contacts without one of the statuses used in the distribution
    const otherEligible: number = Math.max(eligible - (stillUnderFollowUp + completed + lost + becameCases), 0);

    // stages
    // - stage 2 => % of identified
    // - stages 3 to 6 => % of eligible
    const stages: IContactFollowUpFunnelStage[] = [
      this.buildStage(1, 'people', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_STAGE_IDENTIFIED_LABEL', identified, identified, identified),
      this.buildStage(2, 'assignment_turned_in', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_STAGE_ELIGIBLE_LABEL', eligible, identified, identified),
      this.buildStage(3, 'manage_search', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_STAGE_UNDER_FOLLOW_UP_LABEL', startedFollowUp, eligible, identified),
      this.buildStage(4, 'verified_user', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_STAGE_COMPLETED_LABEL', completed, eligible, identified),
      this.buildStage(5, 'person_off', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_STAGE_LOST_LABEL', lost, eligible, identified),
      this.buildStage(6, 'coronavirus', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_STAGE_BECAME_CASES_LABEL', becameCases, eligible, identified)
    ];

    // variation in relation to the previous stage (all stages)
    const transitions: IContactFollowUpFunnelTransition[] = [];
    let largestReduction: number = 0;
    let largestIndex: number = -1;
    for (let index = 0; index < ContactFollowUpFunnelDashletComponent.SEQUENTIAL_TRANSITIONS; index++) {
      const previous: number = stages[index].count;
      const difference: number = previous - stages[index + 1].count;
      const reduction: number = previous > 0 ? difference / previous : 0;

      // largest reduction (only between stages of the flow)
      if (
        index < ContactFollowUpFunnelDashletComponent.SEQUENTIAL_TRANSITIONS &&
        reduction > largestReduction
      ) {
        largestReduction = reduction;
        largestIndex = index;
      }

      transitions.push({
        from: stages[index].number,
        to: stages[index + 1].number,
        difference,
        percentage: this.formatPercentage(Math.abs(difference), previous),
        largest: false
      });
    }

    // highlight the largest reduction
    if (largestIndex > -1) {
      transitions[largestIndex].largest = true;
    }

    // finished
    return {
      identified,
      eligible,
      startedFollowUp,
      stillUnderFollowUp,
      completed,
      lost,
      becameCases,
      otherEligible,
      eligibilityPercentage: this.formatPercentage(eligible, identified),
      startedFollowUpPercentage: this.formatPercentage(startedFollowUp, eligible),
      completedPercentage: this.formatPercentage(completed, eligible),
      lostPercentage: this.formatPercentage(lost, eligible),
      becameCasesPercentage: this.formatPercentage(becameCases, eligible),
      stillUnderFollowUpPercentage: this.formatPercentage(stillUnderFollowUp, eligible),
      otherEligiblePercentage: this.formatPercentage(otherEligible, eligible),
      stages,
      transitions,
      lastUpdate: LocalizationHelper.displayDateTime(LocalizationHelper.now())
    };
  }

  /**
   * Build stage
   * - percentage => count / total (denominator required by the stage)
   * - height => count / identified (same base for all arrows)
   */
  private buildStage(
    number: number,
    icon: string,
    label: string,
    count: number,
    total: number,
    identified: number
  ): IContactFollowUpFunnelStage {
    const min: number = ContactFollowUpFunnelDashletComponent.MIN_STAGE_HEIGHT;
    const ratio: number = identified > 0 ? Math.min(count / identified, 1) : 1;
    return {
      number,
      icon,
      label,
      count,
      total,
      percentage: this.formatPercentage(count, total),
      height: min + (100 - min) * ratio
    };
  }

  /**
   * Distribution of eligible contacts by outcome (donut + table)
   */
  private buildDistribution(): void {
    // nothing to display ?
    if (!this.funnel) {
      this.distributionRows = [];
      this.distributionChartItems = [];
      this.distributionCenterTitle = '';
      return;
    }

    // rows (percentages of eligible contacts)
    const colors = ContactFollowUpFunnelDashletComponent.DISTRIBUTION_COLORS;
    this.distributionRows = [
      this.buildDistributionRow('completed', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_DISTRIBUTION_COMPLETED_LABEL', colors.COMPLETED, this.funnel.completed),
      this.buildDistributionRow('lost', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_DISTRIBUTION_LOST_LABEL', colors.LOST, this.funnel.lost),
      this.buildDistributionRow('becameCases', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_DISTRIBUTION_BECAME_CASES_LABEL', colors.BECAME_CASES, this.funnel.becameCases),
      this.buildDistributionRow('underFollowUp', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_DISTRIBUTION_UNDER_FOLLOW_UP_LABEL', colors.UNDER_FOLLOW_UP, this.funnel.stillUnderFollowUp),
      this.buildDistributionRow('other', 'LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_DISTRIBUTION_OTHER_LABEL', colors.OTHER, this.funnel.otherEligible)
    ];

    // donut (only slices with records)
    this.distributionChartItems = this.distributionRows
      .filter((row) => row.count > 0)
      .map((row) => ({
        key: row.key,
        label: row.label,
        value: row.count,
        color: row.color
      }));

    // text in the middle of the donut
    this.distributionCenterTitle = `${this.funnel.eligible}\n${this.i18nService.instant('LNG_PAGE_DASHBOARD_CONTACT_FOLLOW_UP_FUNNEL_DISTRIBUTION_CENTER_LABEL')}`;
  }

  /**
   * Distribution row
   */
  private buildDistributionRow(
    key: string,
    label: string,
    color: string,
    count: number
  ): IContactFollowUpFunnelDistributionRow {
    return {
      key,
      label: this.i18nService.instant(label),
      color,
      count,
      percentage: this.formatPercentage(count, this.funnel.eligible)
    };
  }

  /**
   * Percentage with one decimal
   */
  formatPercentage(value: number, total: number): string {
    return total > 0 ?
      ((value * 100) / total).toFixed(1) :
      '0.0';
  }
}