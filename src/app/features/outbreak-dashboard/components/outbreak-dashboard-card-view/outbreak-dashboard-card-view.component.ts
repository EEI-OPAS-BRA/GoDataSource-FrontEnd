import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnChanges
} from '@angular/core';
import {
  IOutbreakDashboardCardView,
  IOutbreakDashboardChart,
  IOutbreakDashboardSeries,
  IOutbreakDashboardStatistics,
  IOutbreakDashboardVariable,
  OutbreakDashboardModel
} from '../../../../core/models/outbreak-dashboard.model';
import { I18nService } from '../../../../core/services/helper/i18n.service';
import { LocalizationHelper } from '../../../../core/helperClasses/localization-helper';

/**
 * Card of the questionnaire dashboard (numbers in evidence instead of a chart)
 * - compact: small version (gallery of the builder)
 */
@Component({
  selector: 'app-outbreak-dashboard-card-view',
  templateUrl: './outbreak-dashboard-card-view.component.html',
  styleUrls: ['./outbreak-dashboard-card-view.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OutbreakDashboardCardViewComponent implements OnChanges {
  // colors of the alert levels
  private static readonly LEVEL_COLORS: {
    [level: string]: string
  } = {
      ok: '#4CB944',
      warning: '#F2A541',
      danger: '#E4572E'
    };

  @Input() chart: IOutbreakDashboardChart;
  @Input() variable: IOutbreakDashboardVariable;
  @Input() statistics: IOutbreakDashboardStatistics;
  @Input() compact: boolean = false;

  // used by the template
  view: IOutbreakDashboardCardView;
  icon: string;
  color: string;
  splitTotal: number = 0;
  rankingMax: number = 0;

  /**
   * Constructor
   */
  constructor(
    private i18nService: I18nService
  ) {}

  /**
   * Changes
   */
  ngOnChanges(): void {
    this.build();
  }

  /**
   * Width of a bar (0 - 100)
   */
  width(value: number, max: number = 100): number {
    return max > 0 ? Math.max(0, Math.min(100, (value * 100) / max)) : 0;
  }

  /**
   * Card ready to be shown
   */
  private build(): void {
    if (!this.chart) {
      this.view = null;
      return;
    }
    const t = (token: string): string => token ? this.i18nService.instant(token) : '';
    const card = this.chart.card || {
      preset: 'highlight'
    };

    // data
    let series: IOutbreakDashboardSeries = null;
    if (this.statistics && !this.statistics.variableNotFound) {
      series = OutbreakDashboardModel.buildSeries(
        this.chart,
        this.variable,
        this.statistics,
        t,
        {
          upTo: t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_UP_TO'),
          between: t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_BETWEEN'),
          orMore: t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_OR_MORE'),
          others: t('LNG_PAGE_OUTBREAK_DASHBOARD_TEXT_OTHERS'),
          dateFormat: LocalizationHelper.getDateDisplayFormat()
        }
      );
    }
    this.view = OutbreakDashboardModel.buildCard(
      this.chart,
      series,
      this.statistics,
      {
        answeredOf: (answered, total) => this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BUILDER_ANSWERED', {
          answered,
          total
        }),
        others: t('LNG_PAGE_OUTBREAK_DASHBOARD_CARD_OTHERS'),
        mean: t('LNG_PAGE_OUTBREAK_DASHBOARD_CARD_METRIC_MEAN'),
        median: t('LNG_PAGE_OUTBREAK_DASHBOARD_CARD_METRIC_MEDIAN'),
        range: t('LNG_PAGE_OUTBREAK_DASHBOARD_KPI_RANGE'),
        sd: t('LNG_PAGE_OUTBREAK_DASHBOARD_KPI_SD'),
        min: t('LNG_PAGE_OUTBREAK_DASHBOARD_CARD_METRIC_MIN'),
        max: t('LNG_PAGE_OUTBREAK_DASHBOARD_CARD_METRIC_MAX'),
        answered: t('LNG_PAGE_OUTBREAK_DASHBOARD_CARD_METRIC_ANSWERED')
      }
    );

    // look
    this.icon = card.icon || OutbreakDashboardModel.CARD_ICONS[card.preset] || 'insights';
    this.color = this.view.level ?
      OutbreakDashboardCardViewComponent.LEVEL_COLORS[this.view.level] :
      OutbreakDashboardModel.CARD_COLORS[card.color || 'primary'];
    this.splitTotal = (this.view.items || []).reduce((sum, item) => sum + item.percent, 0);
    this.rankingMax = (this.view.items || []).reduce((max, item) => Math.max(max, item.percent), 0);
  }
}
