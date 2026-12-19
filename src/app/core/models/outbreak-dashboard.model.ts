import * as moment from 'moment';
import { UserModel } from './user.model';
import { PERMISSION } from './permission.model';

/**
 * Kind of variable
 * - nominal: categories without order
 * - ordinal: categories with an order
 * - discrete: whole numbers counted value by value
 * - continuous: numbers grouped in ranges
 * - date: answers counted per day / week / month
 * - text: most frequent free text answers
 */
export type OutbreakDashboardScale = 'nominal' | 'ordinal' | 'discrete' | 'continuous' | 'date' | 'text';

/**
 * Chart
 */
export type OutbreakDashboardChartType = 'bar' | 'pie' | 'histogram' | 'line' | 'boxplot' | 'card';

/**
 * Model of card (numbers in evidence instead of a chart)
 * - highlight: one number (the chosen answers, or the most frequent one)
 * - compare: the answers side by side
 * - ranking: the most frequent answers
 * - indicator: percent of the chosen answers, with alert colors
 * - summary: mean, median & range of the numbers
 * - coverage: how many records answered the question
 * - custom: built by the user
 */
export type OutbreakDashboardCardPreset = 'highlight' | 'compare' | 'ranking' | 'indicator' | 'summary' | 'coverage' | 'custom';

/**
 * What a custom card measures
 * - count / percent / percentTotal: of the chosen answers (percent of who answered / of every record)
 * - mean / median / min / max: of the numbers
 * - answered: how many answered; coverage: percent of the records that answered
 */
export type OutbreakDashboardCardMetric = 'count' | 'percent' | 'percentTotal' | 'mean' | 'median' | 'min' | 'max' | 'answered' | 'coverage';

/**
 * How the value of a card is shown
 */
export type OutbreakDashboardCardDisplay = 'number' | 'percent' | 'both';

/**
 * Color of a card
 */
export type OutbreakDashboardCardColor = 'primary' | 'blue' | 'orange' | 'red' | 'purple' | 'green';

/**
 * Options of a card
 */
export interface IOutbreakDashboardCard {
  preset: OutbreakDashboardCardPreset;
  metric?: OutbreakDashboardCardMetric;
  // chosen answers (summed); none: the most frequent answer
  values?: string[];
  display?: OutbreakDashboardCardDisplay;
  // how many answers are listed (ranking / compare)
  top?: number;
  // sentence under the number
  label?: string;
  icon?: string;
  color?: OutbreakDashboardCardColor;
  // alert colors of a percent (from warning / from danger; lowerIsWorse: the alert is for low values)
  thresholds?: {
    warning?: number;
    danger?: number;
    lowerIsWorse?: boolean;
  };
}

/**
 * Card ready to be shown
 */
export interface IOutbreakDashboardCardView {
  layout: 'number' | 'compare' | 'ranking' | 'summary';
  // main value & the value next to it (ex.: 210 & 51,3%)
  value?: string;
  secondary?: string;
  // what the value is about (answers / sentence of the user)
  caption?: string;
  // bar under the value (0 - 100)
  progress?: number;
  level?: 'ok' | 'warning' | 'danger';
  items?: {
    label: string,
    value: string,
    secondary?: string,
    percent: number,
    color: string
  }[];
  stats?: {
    label: string,
    value: string
  }[];
  empty?: boolean;
}

/**
 * Grouping of dates
 */
export type OutbreakDashboardDateGroup = 'day' | 'week' | 'month';

/**
 * Size of a chart in the dashboard
 * - charts: third, half or full width
 * - cards: small (a quarter), half or full width
 */
// charts: third / twoThirds / full of the row; cards: small (1/4) / half / full
// (charts saved as half, before the widths in thirds, are shown as third)
export type OutbreakDashboardChartSize = 'small' | 'third' | 'twoThirds' | 'half' | 'full';

/**
 * Direction of the bars (bar charts)
 * - not set: automatic (horizontal when there are many categories or long labels)
 */
export type OutbreakDashboardBarOrientation = 'vertical' | 'horizontal';

/**
 * Ranges of the numbers
 * - auto: ranges of the same size (count: number of ranges, optional)
 * - custom: limits chosen by the user (each limit closes a range: 18, 30 => up to 18, 19 to 30, 31 or more)
 */
export interface IOutbreakDashboardBins {
  mode: 'auto' | 'custom';
  count?: number;
  edges?: number[];
}

/**
 * Chart of the dashboard
 */
export interface IOutbreakDashboardChart {
  id: string;
  source: string;
  variable: string;
  scale: OutbreakDashboardScale;
  chart: OutbreakDashboardChartType;
  size: OutbreakDashboardChartSize;
  title?: string;
  order?: string[];
  bins?: IOutbreakDashboardBins;
  dateGroup?: OutbreakDashboardDateGroup;
  orientation?: OutbreakDashboardBarOrientation;
  card?: IOutbreakDashboardCard;
}

/**
 * Dashboard of an outbreak
 */
export interface IOutbreakDashboard {
  id?: string;
  outbreakId: string;
  charts: IOutbreakDashboardChart[];
  updatedAt?: string;
  updatedBy?: string;
}

/**
 * Answer option of a variable
 */
export interface IOutbreakDashboardOption {
  value: string;
  label: string;
  inactive?: boolean;
}

/**
 * Suggestion of how to show a variable
 */
export interface IOutbreakDashboardSuggestion {
  scale: OutbreakDashboardScale;
  chart: OutbreakDashboardChartType;
  needsReview: boolean;
  selected: boolean;
  reason?: string;
  bins?: IOutbreakDashboardBins;
  dateGroup?: OutbreakDashboardDateGroup;
}

/**
 * Variable (question or field) that can be shown
 */
export interface IOutbreakDashboardVariable {
  variable: string;
  text: string;
  answerType?: string;
  kind?: 'category' | 'location' | 'cluster' | 'number' | 'date';
  parent?: string;
  inactive?: boolean;
  answers: IOutbreakDashboardOption[];
  scales: OutbreakDashboardScale[];
  answered: number;
  distinct?: number;
  suggestion: IOutbreakDashboardSuggestion;
}

/**
 * Source of variables (questionnaire or fields of the record)
 */
export interface IOutbreakDashboardSource {
  key: string;
  label: string;
  description?: string;
  allowed: boolean;
  total: number;
  variables: IOutbreakDashboardVariable[];
}

/**
 * Variables of the outbreak
 */
export interface IOutbreakDashboardVariables {
  scaleCharts: {
    [scale: string]: OutbreakDashboardChartType[]
  };
  scaleCards?: {
    [scale: string]: OutbreakDashboardCardPreset[]
  };
  scaleCardMetrics?: {
    [scale: string]: OutbreakDashboardCardMetric[]
  };
  dateGroups: OutbreakDashboardDateGroup[];
  sources: IOutbreakDashboardSource[];
}

/**
 * Filters of the dashboard
 */
export interface IOutbreakDashboardFilters {
  dateFrom?: string;
  dateTo?: string;
  classifications?: string[];
  locationIds?: string[];
}

/**
 * Statistics of a variable (as received)
 */
export interface IOutbreakDashboardStatistics {
  source: string;
  variable: string;
  scale: OutbreakDashboardScale;
  multiple: boolean;
  total: number;
  answered: number;
  missing: number;
  values: {
    value: any,
    count: number
  }[];
  others?: number;
  othersDistinct?: number;
  labels?: {
    [value: string]: string
  };
  variableNotFound?: boolean;
}

/**
 * Category of a chart, ready to be shown
 */
export interface IOutbreakDashboardCategory {
  key: string;
  label: string;
  count: number;
  percent: number;
}

/**
 * Summary of the numbers
 */
export interface IOutbreakDashboardNumberSummary {
  n: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  sd: number;

  // boxplot: quartiles, whiskers (the farthest values up to 1.5 x IQR from the box) & the values beyond them
  q1: number;
  q3: number;
  whiskerLow: number;
  whiskerHigh: number;
  outliers: {
    value: number,
    count: number
  }[];
}

/**
 * Data of a chart, ready to be shown
 */
export interface IOutbreakDashboardSeries {
  categories: IOutbreakDashboardCategory[];
  // percent of the answered records (multiple answers: a record can be in several categories)
  base: number;
  numbers?: IOutbreakDashboardNumberSummary;
}

/**
 * Questionnaire dashboard of an outbreak
 */
export class OutbreakDashboardModel {
  // charts that are created at once by the builder (the others can be chosen afterwards)
  static readonly MAX_SUGGESTED_CHARTS: number = 12;

  // icons of the sources
  static readonly SOURCE_ICONS: {
    [source: string]: string
  } = {
      caseFields: 'person',
      caseInvestigationTemplate: 'assignment',
      contactFields: 'people',
      contactInvestigationTemplate: 'assignment_ind',
      eventInvestigationTemplate: 'event',
      caseFollowUpTemplate: 'update',
      contactFollowUpTemplate: 'event_repeat',
      relationshipFields: 'share',
      labResultsTemplate: 'science'
    };

  // icons of the kinds of variable
  static readonly SCALE_ICONS: {
    [scale: string]: string
  } = {
      nominal: 'category',
      ordinal: 'format_list_numbered',
      discrete: 'pin',
      continuous: 'straighten',
      date: 'calendar_month',
      text: 'short_text'
    };

  // icons of the charts
  static readonly CHART_ICONS: {
    [chart: string]: string
  } = {
      bar: 'bar_chart',
      pie: 'donut_large',
      histogram: 'leaderboard',
      line: 'show_chart',
      boxplot: 'candlestick_chart'
    };

  // icons of the cards
  static readonly CARD_ICONS: {
    [preset: string]: string
  } = {
      highlight: 'looks_one',
      compare: 'compare_arrows',
      ranking: 'emoji_events',
      indicator: 'speed',
      summary: 'functions',
      coverage: 'fact_check',
      custom: 'auto_fix_high'
    };

  // icons the user can give to a card
  static readonly CARD_USER_ICONS: string[] = [
    'person', 'woman', 'man', 'groups', 'child_care', 'elderly', 'pregnant_woman',
    'coronavirus', 'sick', 'vaccines', 'medication', 'local_hospital', 'emergency', 'bed',
    'science', 'biotech', 'thermostat', 'monitor_heart', 'warning', 'verified',
    'home', 'location_on', 'public', 'event', 'schedule', 'trending_up', 'insights'
  ];

  // colors of the cards
  // icons of the widths
  static readonly SIZE_ICONS: {
    [size: string]: string
  } = {
      small: 'crop_square',
      third: 'view_week',
      twoThirds: 'view_quilt',
      half: 'view_column',
      full: 'view_agenda'
    };

  static readonly CARD_COLORS: {
    [color: string]: string
  } = {
      primary: '#22867A',
      blue: '#5A8EAC',
      orange: '#EAB060',
      red: '#C8664F',
      purple: '#7A76A6',
      green: '#6FA272'
    };

  // cards that can show a kind of variable (when the API doesn't say)
  static readonly SCALE_CARDS: {
    [scale: string]: OutbreakDashboardCardPreset[]
  } = {
      nominal: ['highlight', 'compare', 'ranking', 'indicator', 'coverage', 'custom'],
      ordinal: ['highlight', 'compare', 'ranking', 'indicator', 'coverage', 'custom'],
      discrete: ['summary', 'highlight', 'ranking', 'indicator', 'coverage', 'custom'],
      continuous: ['summary', 'coverage', 'custom'],
      date: ['coverage', 'custom'],
      text: ['ranking', 'highlight', 'compare', 'indicator', 'coverage', 'custom']
    };

  // what a custom card can measure (when the API doesn't say)
  static readonly SCALE_CARD_METRICS: {
    [scale: string]: OutbreakDashboardCardMetric[]
  } = {
      nominal: ['count', 'percent', 'percentTotal', 'answered', 'coverage'],
      ordinal: ['count', 'percent', 'percentTotal', 'answered', 'coverage'],
      discrete: ['mean', 'median', 'min', 'max', 'count', 'percent', 'percentTotal', 'answered', 'coverage'],
      continuous: ['mean', 'median', 'min', 'max', 'answered', 'coverage'],
      date: ['answered', 'coverage'],
      text: ['count', 'percent', 'percentTotal', 'answered', 'coverage']
    };

  // colors of the charts
  static readonly PALETTE: string[] = [
    '#22867A',
    '#5A8EAC',
    '#EAB060',
    '#C8664F',
    '#7A76A6',
    '#6FA272',
    '#C26A8E',
    '#3F9BA8',
    '#9A7457',
    '#6B7F88',
    '#A9B85A',
    '#5F74B5'
  ];

  /**
   * Static Permissions
   */
  static canView(user: UserModel): boolean { return user ? user.hasPermissions(PERMISSION.DASHBOARD_VIEW_QUESTIONNAIRE_DASHBOARD) : false; }
  static canModify(user: UserModel): boolean { return user ? user.hasPermissions(PERMISSION.DASHBOARD_MODIFY_QUESTIONNAIRE_DASHBOARD) : false; }

  /**
   * New chart id
   */
  static newChartId(): string {
    return `c${Date.now().toString(36)}${Math.random().toString(36).substring(2, 7)}`;
  }

  /**
   * Widths that can be chosen (cards: 1/4, 1/2, whole row; charts: 1/3, 2/3, whole row)
   */
  static sizesOf(chart: IOutbreakDashboardChart): OutbreakDashboardChartSize[] {
    return chart?.chart === 'card' ?
      ['small', 'half', 'full'] :
      ['third', 'twoThirds', 'full'];
  }

  /**
   * Width of a chart (an unknown one - e.g. charts saved as half - is the smallest)
   */
  static sizeOf(chart: IOutbreakDashboardChart): OutbreakDashboardChartSize {
    const sizes: OutbreakDashboardChartSize[] = OutbreakDashboardModel.sizesOf(chart);
    return sizes.indexOf(chart?.size) > -1 ? chart.size : sizes[0];
  }

  /**
   * Chart of a variable, as suggested
   */
  static chartFromSuggestion(
    source: string,
    variable: IOutbreakDashboardVariable
  ): IOutbreakDashboardChart {
    const suggestion = variable.suggestion;
    const chart: IOutbreakDashboardChart = {
      id: OutbreakDashboardModel.newChartId(),
      source,
      variable: variable.variable,
      scale: suggestion.scale,
      chart: suggestion.chart,
      size: suggestion.scale === 'date' || (variable.answers || []).length > 8 ? 'full' : 'third'
    };
    OutbreakDashboardModel.completeChart(chart, variable);
    if (suggestion.bins && chart.scale === 'continuous') {
      chart.bins = JSON.parse(JSON.stringify(suggestion.bins));
    }
    if (suggestion.dateGroup && chart.scale === 'date') {
      chart.dateGroup = suggestion.dateGroup;
    }
    return chart;
  }

  /**
   * Make sure a chart has what its kind of variable needs (after the kind changed)
   */
  static completeChart(
    chart: IOutbreakDashboardChart,
    variable: IOutbreakDashboardVariable,
    scaleCharts?: {
      [scale: string]: OutbreakDashboardChartType[]
    }
  ): void {
    // chart that can show the kind of variable
    const charts: OutbreakDashboardChartType[] = (scaleCharts && scaleCharts[chart.scale]) || OutbreakDashboardModel.chartsOfScale(chart.scale);
    if (charts.indexOf(chart.chart) < 0) {
      chart.chart = charts[0];
    }
    if (chart.chart === 'pie' && OutbreakDashboardModel.isMultiple(variable)) {
      chart.chart = 'bar';
    }

    // order of the categories
    if (chart.scale === 'ordinal') {
      const known: string[] = (variable.answers || []).map((answer) => answer.value);
      const order: string[] = (chart.order || []).filter((value) => known.indexOf(value) > -1);
      known.forEach((value) => {
        if (order.indexOf(value) < 0) {
          order.push(value);
        }
      });
      chart.order = order;
    } else {
      delete chart.order;
    }

    // ranges
    if (chart.scale === 'continuous') {
      chart.bins = chart.bins || (variable.suggestion.bins ? JSON.parse(JSON.stringify(variable.suggestion.bins)) : {
        mode: 'auto'
      });
    } else {
      delete chart.bins;
    }

    // dates
    if (chart.scale === 'date') {
      chart.dateGroup = chart.dateGroup || variable.suggestion.dateGroup || 'week';
    } else {
      delete chart.dateGroup;
    }
  }

  /**
   * New card of a variable (options of the model of card)
   */
  static newCard(
    source: string,
    variable: IOutbreakDashboardVariable,
    scale: OutbreakDashboardScale,
    preset: OutbreakDashboardCardPreset,
    scaleCardMetrics?: {
      [scale: string]: OutbreakDashboardCardMetric[]
    }
  ): IOutbreakDashboardChart {
    const card: IOutbreakDashboardCard = {
      preset
    };
    switch (preset) {
      case 'highlight':
        card.display = 'both';
        break;
      case 'compare':
        card.display = 'both';
        card.top = 4;
        break;
      case 'ranking':
        card.display = 'both';
        card.top = 5;
        break;
      case 'indicator':
        card.display = 'percent';
        break;
      case 'custom':
        card.metric = ((scaleCardMetrics && scaleCardMetrics[scale]) || OutbreakDashboardModel.SCALE_CARD_METRICS[scale] || ['answered'])[0];
        card.display = 'both';
        card.icon = 'insights';
        break;
    }
    return {
      id: OutbreakDashboardModel.newChartId(),
      source,
      variable: variable.variable,
      scale,
      chart: 'card',
      size: preset === 'compare' || preset === 'ranking' ? 'half' : 'small',
      card
    };
  }

  /**
   * Metric of a card (presets measure something fixed)
   */
  static cardMetric(chart: IOutbreakDashboardChart): OutbreakDashboardCardMetric {
    const card: IOutbreakDashboardCard = chart.card || {
      preset: 'highlight'
    };
    switch (card.preset) {
      case 'custom':
        return card.metric || 'answered';
      case 'indicator':
        return 'percent';
      case 'coverage':
        return 'coverage';
      case 'summary':
        return 'mean';
      default:
        return 'count';
    }
  }

  /**
   * The metric of a card counts chosen answers
   */
  static cardUsesValues(chart: IOutbreakDashboardChart): boolean {
    const card = chart.card;
    if (!card) {
      return false;
    }
    if (card.preset === 'highlight' || card.preset === 'indicator') {
      return true;
    }
    return card.preset === 'custom' && ['count', 'percent', 'percentTotal'].indexOf(card.metric) > -1;
  }

  /**
   * Level of alert of a percent
   */
  static cardLevel(card: IOutbreakDashboardCard, value: number): 'ok' | 'warning' | 'danger' {
    const thresholds = card?.thresholds;
    if (!thresholds || (thresholds.warning === undefined && thresholds.danger === undefined) || value === null || isNaN(value)) {
      return undefined;
    }
    const reached = (limit: number): boolean => limit !== undefined && limit !== null && (
      thresholds.lowerIsWorse ? value <= limit : value >= limit
    );
    if (reached(thresholds.danger)) {
      return 'danger';
    }
    if (reached(thresholds.warning)) {
      return 'warning';
    }
    return 'ok';
  }

  /**
   * Card ready to be shown
   */
  static buildCard(
    chart: IOutbreakDashboardChart,
    series: IOutbreakDashboardSeries,
    statistics: IOutbreakDashboardStatistics,
    texts: {
      answeredOf: (answered: number, total: number) => string,
      others: string,
      mean: string,
      median: string,
      range: string,
      sd: string,
      min: string,
      max: string,
      answered: string
    }
  ): IOutbreakDashboardCardView {
    const card: IOutbreakDashboardCard = chart.card || {
      preset: 'highlight'
    };
    const format = OutbreakDashboardModel.formatNumber;
    const percentText = (value: number): string => `${format(value, 1)}%`;
    const categories: IOutbreakDashboardCategory[] = (series?.categories || []).filter((category) => category.count > 0);
    const total: number = statistics?.total || 0;
    const answered: number = statistics?.answered || 0;
    const display: OutbreakDashboardCardDisplay = card.display || 'both';
    const colorOf = (index: number): string => card.color && index === 0 ?
      OutbreakDashboardModel.CARD_COLORS[card.color] :
      OutbreakDashboardModel.PALETTE[index % OutbreakDashboardModel.PALETTE.length];
    const show = (count: number, percent: number): { value: string, secondary?: string } => {
      if (display === 'number') {
        return {
          value: format(count, 0)
        };
      }
      if (display === 'percent') {
        return {
          value: percentText(percent),
          secondary: format(count, 0)
        };
      }
      return {
        value: format(count, 0),
        secondary: percentText(percent)
      };
    };
    const coverage: number = total ? (answered * 100) / total : 0;

    // nothing to show
    if (!statistics || (!answered && card.preset !== 'coverage' && OutbreakDashboardModel.cardMetric(chart) !== 'coverage')) {
      return {
        layout: 'number',
        value: '—',
        empty: true
      };
    }

    // several answers
    if (card.preset === 'compare' || card.preset === 'ranking') {
      const top: number = card.top || (card.preset === 'compare' ? 4 : 5);
      const sorted: IOutbreakDashboardCategory[] = card.preset === 'ranking' || !['ordinal', 'discrete'].includes(chart.scale) ?
        categories.slice().sort((a, b) => b.count - a.count) :
        categories.slice();
      const shown: IOutbreakDashboardCategory[] = sorted.slice(0, top);
      const items = shown.map((category, index) => Object.assign({
        label: category.label,
        percent: category.percent,
        color: card.preset === 'ranking' ? colorOf(0) : colorOf(index)
      }, show(category.count, category.percent)));

      // the others together (compare)
      if (card.preset === 'compare' && sorted.length > top) {
        const rest: IOutbreakDashboardCategory[] = sorted.slice(top);
        const count: number = rest.reduce((sum, category) => sum + category.count, 0);
        const percent: number = rest.reduce((sum, category) => sum + category.percent, 0);
        items.push(Object.assign({
          label: texts.others.replace('{{count}}', String(rest.length)),
          percent,
          color: '#94A3B8'
        }, show(count, percent)));
      }
      return {
        layout: card.preset === 'compare' ? 'compare' : 'ranking',
        caption: card.label,
        items
      };
    }

    // numbers
    if (card.preset === 'summary') {
      const numbers = series?.numbers;
      if (!numbers) {
        return {
          layout: 'number',
          value: '—',
          empty: true
        };
      }
      return {
        layout: 'summary',
        value: format(numbers.mean, 1),
        caption: card.label || texts.mean,
        stats: [{
          label: texts.median,
          value: format(numbers.median, 1)
        }, {
          label: texts.range,
          value: `${format(numbers.min, 2)} – ${format(numbers.max, 2)}`
        }, {
          label: texts.sd,
          value: format(numbers.sd, 1)
        }]
      };
    }

    // one number
    const metric: OutbreakDashboardCardMetric = OutbreakDashboardModel.cardMetric(chart);
    let chosen: IOutbreakDashboardCategory[] = [];
    if (OutbreakDashboardModel.cardUsesValues(chart)) {
      chosen = card.values?.length ?
        (series?.categories || []).filter((category) => card.values.indexOf(category.key) > -1) :
        categories.slice().sort((a, b) => b.count - a.count).slice(0, 1);
    }
    const chosenCount: number = chosen.reduce((sum, category) => sum + category.count, 0);
    const chosenPercent: number = chosen.reduce((sum, category) => sum + category.percent, 0);
    const chosenCaption: string = chosen.map((category) => category.label).join(' + ');
    const view: IOutbreakDashboardCardView = {
      layout: 'number'
    };
    switch (metric) {
      case 'count':
        Object.assign(view, show(chosenCount, chosenPercent), {
          caption: card.label || chosenCaption,
          progress: chosenPercent
        });
        break;
      case 'percent':
        view.value = percentText(chosenPercent);
        view.secondary = display === 'percent' ? undefined : format(chosenCount, 0);
        view.caption = card.label || chosenCaption;
        view.progress = chosenPercent;
        view.level = OutbreakDashboardModel.cardLevel(card, chosenPercent);
        break;
      case 'percentTotal': {
        const percent: number = total ? (chosenCount * 100) / total : 0;
        view.value = percentText(percent);
        view.secondary = display === 'percent' ? undefined : format(chosenCount, 0);
        view.caption = card.label || chosenCaption;
        view.progress = percent;
        view.level = OutbreakDashboardModel.cardLevel(card, percent);
        break;
      }
      case 'mean':
      case 'median':
      case 'min':
      case 'max': {
        const numbers = series?.numbers;
        view.value = numbers ? format(numbers[metric], metric === 'min' || metric === 'max' ? 2 : 1) : '—';
        view.caption = card.label || texts[metric];
        break;
      }
      case 'answered':
        view.value = format(answered, 0);
        view.secondary = display === 'number' ? undefined : percentText(coverage);
        view.caption = card.label || texts.answered;
        view.progress = coverage;
        break;
      case 'coverage':
        view.value = percentText(coverage);
        view.caption = card.label || texts.answeredOf(answered, total);
        view.progress = coverage;
        view.level = OutbreakDashboardModel.cardLevel(card, coverage);
        break;
    }
    return view;
  }

  /**
   * Charts that can show a kind of variable
   */
  static chartsOfScale(scale: OutbreakDashboardScale): OutbreakDashboardChartType[] {
    switch (scale) {
      case 'nominal':
        return ['bar', 'pie'];
      case 'discrete':
        return ['bar', 'boxplot'];
      case 'continuous':
        return ['histogram', 'boxplot'];
      case 'date':
        return ['line', 'bar'];
      default:
        return ['bar'];
    }
  }

  /**
   * Question with multiple answers
   */
  static isMultiple(variable: IOutbreakDashboardVariable): boolean {
    return variable?.answerType === 'LNG_REFERENCE_DATA_CATEGORY_QUESTION_ANSWER_TYPE_MULTIPLE_ANSWERS';
  }

  /**
   * Format a number for display
   */
  static formatNumber(value: number, decimals: number = 1): string {
    if (value === null || value === undefined || isNaN(value)) {
      return '—';
    }
    const rounded: number = Math.round(value * Math.pow(10, decimals)) / Math.pow(10, decimals);
    return rounded.toLocaleString(undefined, {
      maximumFractionDigits: decimals
    });
  }

  /**
   * Ranges of the numbers (limits that close each range)
   */
  static getBinEdges(
    bins: IOutbreakDashboardBins,
    min: number,
    max: number,
    integers: boolean
  ): number[] {
    if (bins?.mode === 'custom' && bins.edges?.length) {
      return bins.edges.slice().sort((a, b) => a - b);
    }

    // automatic: "nice" ranges of the same size
    if (min === max) {
      return [min];
    }
    const count: number = bins?.count || 8;
    const rawStep: number = (max - min) / count;
    const magnitude: number = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const niceSteps: number[] = [1, 2, 2.5, 5, 10];
    let step: number = niceSteps.map((item) => item * magnitude).find((item) => item >= rawStep) || rawStep;
    if (integers) {
      step = Math.max(1, Math.ceil(step));
    }
    const edges: number[] = [];
    let edge: number = Math.floor(min / step) * step;
    if (integers) {
      // integers: first range starts at the minimum value
      edge = Math.floor(min / step) * step + step - 1;
    } else {
      edge = edge + step;
    }
    while (edge < max && edges.length < 40) {
      edges.push(Number(edge.toFixed(10)));
      edge += step;
    }
    return edges;
  }

  /**
   * Labels of the ranges
   */
  static getBinLabels(
    edges: number[],
    integers: boolean,
    labels: {
      upTo: string,
      between: string,
      orMore: string
    },
    firstFrom?: number
  ): string[] {
    // big numbers in short form (e.g. 150 mil), so the labels fit under the bars
    const format = (value: number) => Math.abs(value) >= 10000 ?
      value.toLocaleString(undefined, {
        notation: 'compact',
        maximumFractionDigits: 1
      } as Intl.NumberFormatOptions) :
      OutbreakDashboardModel.formatNumber(value, 2);
    const result: string[] = [];
    edges.forEach((edge, index) => {
      if (index === 0) {
        // first range: from a known start (e.g. 0 years) or "up to"
        result.push(
          firstFrom !== undefined && firstFrom < edge ?
            labels.between.replace('{{from}}', format(firstFrom)).replace('{{to}}', format(edge)) :
            labels.upTo.replace('{{value}}', format(edge))
        );
      } else {
        const from: number = integers ? edges[index - 1] + 1 : edges[index - 1];
        result.push(
          from === edge ?
            format(edge) :
            labels.between.replace('{{from}}', format(from)).replace('{{to}}', format(edge))
        );
      }
    });
    result.push(labels.orMore.replace('{{value}}', format(integers ? edges[edges.length - 1] + 1 : edges[edges.length - 1])));
    return result;
  }

  /**
   * Summary of numbers given as (value, count) pairs
   */
  static summarizeNumbers(values: { value: number, count: number }[]): IOutbreakDashboardNumberSummary {
    const sorted = values
      .filter((item) => typeof item.value === 'number' && !isNaN(item.value))
      .sort((a, b) => a.value - b.value);
    const n: number = sorted.reduce((sum, item) => sum + item.count, 0);
    if (!n) {
      return null;
    }
    const mean: number = sorted.reduce((sum, item) => sum + item.value * item.count, 0) / n;
    const variance: number = n > 1 ?
      sorted.reduce((sum, item) => sum + Math.pow(item.value - mean, 2) * item.count, 0) / (n - 1) :
      0;

    // median
    const valueAt = (position: number): number => {
      let seen: number = 0;
      for (const item of sorted) {
        seen += item.count;
        if (seen > position) {
          return item.value;
        }
      }
      return sorted[sorted.length - 1].value;
    };
    const median: number = n % 2 ?
      valueAt((n - 1) / 2) :
      (valueAt(n / 2 - 1) + valueAt(n / 2)) / 2;

    // quartiles (linear interpolation between the closest positions)
    const quantile = (p: number): number => {
      const position: number = p * (n - 1);
      const lower: number = Math.floor(position);
      const upper: number = Math.ceil(position);
      const lowerValue: number = valueAt(lower);
      return lower === upper ?
        lowerValue :
        lowerValue + (valueAt(upper) - lowerValue) * (position - lower);
    };
    const q1: number = quantile(0.25);
    const q3: number = quantile(0.75);

    // whiskers: the farthest values up to 1.5 x IQR from the box; the others are outliers
    const fenceLow: number = q1 - 1.5 * (q3 - q1);
    const fenceHigh: number = q3 + 1.5 * (q3 - q1);
    const inside = sorted.filter((item) => item.value >= fenceLow && item.value <= fenceHigh);
    const outliers = sorted
      .filter((item) => item.value < fenceLow || item.value > fenceHigh)
      .map((item) => ({
        value: item.value,
        count: item.count
      }));

    return {
      n,
      min: sorted[0].value,
      max: sorted[sorted.length - 1].value,
      mean,
      median,
      sd: Math.sqrt(variance),
      q1,
      q3,
      whiskerLow: inside.length ? inside[0].value : q1,
      whiskerHigh: inside.length ? inside[inside.length - 1].value : q3,
      outliers
    };
  }

  /**
   * Key of the group of a day (YYYY-MM-DD)
   */
  static dateGroupKey(day: string, group: OutbreakDashboardDateGroup): string {
    const date = moment.utc(day, 'YYYY-MM-DD');
    if (!date.isValid()) {
      return null;
    }
    switch (group) {
      case 'week':
        return date.clone().startOf('isoWeek').format('YYYY-MM-DD');
      case 'month':
        return date.format('YYYY-MM');
      default:
        return date.format('YYYY-MM-DD');
    }
  }

  /**
   * Label of the group of a date
   */
  static dateGroupLabel(key: string, group: OutbreakDashboardDateGroup, dateFormat: string): string {
    if (group === 'month') {
      return moment.utc(key, 'YYYY-MM').format('MM/YYYY');
    }
    return moment.utc(key, 'YYYY-MM-DD').format(dateFormat || 'DD/MM/YYYY');
  }

  /**
   * Every group between two keys (so days / weeks / months without answers show as zero)
   */
  static dateGroupRange(firstKey: string, lastKey: string, group: OutbreakDashboardDateGroup): string[] {
    const unit: moment.unitOfTime.DurationConstructor = group === 'month' ? 'months' : (group === 'week' ? 'weeks' : 'days');
    const format: string = group === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';
    const keys: string[] = [];
    const current = moment.utc(firstKey, format);
    const last = moment.utc(lastKey, format);
    while (current.isSameOrBefore(last) && keys.length < 2000) {
      keys.push(current.format(format));
      current.add(1, unit);
    }
    return keys;
  }

  /**
   * Data of a chart, ready to be shown
   */
  static buildSeries(
    chart: IOutbreakDashboardChart,
    variable: IOutbreakDashboardVariable,
    statistics: IOutbreakDashboardStatistics,
    translate: (token: string) => string,
    texts: {
      upTo: string,
      between: string,
      orMore: string,
      others: string,
      dateFormat: string
    }
  ): IOutbreakDashboardSeries {
    const base: number = statistics.answered || 0;
    const percent = (count: number) => base ? (count * 100) / base : 0;
    const toCategory = (key: string, label: string, count: number): IOutbreakDashboardCategory => ({
      key,
      label,
      count,
      percent: percent(count)
    });
    const values = statistics.values || [];

    // categories
    if (chart.scale === 'nominal' || chart.scale === 'ordinal') {
      const options: IOutbreakDashboardOption[] = variable?.answers || [];
      const labelOf = (value: string): string => {
        if (statistics.labels && statistics.labels[value]) {
          return statistics.labels[value];
        }
        const option = options.find((item) => item.value === value);
        return option ? translate(option.label) : translate(value);
      };
      const counts: {
        [value: string]: number
      } = {};
      values.forEach((item) => {
        counts[item.value] = (counts[item.value] || 0) + item.count;
      });

      let keys: string[];
      if (chart.scale === 'ordinal') {
        // chosen order, then the answers that aren't in it (e.g. old answers)
        keys = (chart.order && chart.order.length ? chart.order : options.map((item) => item.value)).slice();
        Object.keys(counts).forEach((value) => {
          if (keys.indexOf(value) < 0) {
            keys.push(value);
          }
        });
      } else {
        // most frequent first; options without answers at the end (only for questions with few options)
        keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
        if (options.length && options.length <= 12) {
          options.forEach((option) => {
            if (keys.indexOf(option.value) < 0 && !option.inactive) {
              keys.push(option.value);
            }
          });
        }
      }

      return {
        base,
        categories: keys.map((key) => toCategory(key, labelOf(key), counts[key] || 0))
      };
    }

    // free text
    if (chart.scale === 'text') {
      const categories = values.map((item) => toCategory(item.value, item.value, item.count));
      if (statistics.others) {
        categories.push(toCategory('__others__', texts.others.replace('{{count}}', String(statistics.othersDistinct || 0)), statistics.others));
      }
      return {
        base,
        categories
      };
    }

    // numbers
    if (chart.scale === 'discrete' || chart.scale === 'continuous') {
      const numbers = values.filter((item) => typeof item.value === 'number');
      const summary = OutbreakDashboardModel.summarizeNumbers(numbers);
      if (!summary) {
        return {
          base,
          categories: []
        };
      }

      // counted one by one
      if (chart.scale === 'discrete') {
        const sorted = numbers.slice().sort((a, b) => a.value - b.value);
        return {
          base,
          numbers: summary,
          categories: sorted.map((item) => toCategory(String(item.value), OutbreakDashboardModel.formatNumber(item.value, 2), item.count))
        };
      }

      // ranges
      const integers: boolean = numbers.every((item) => Number.isInteger(item.value));
      const edges: number[] = OutbreakDashboardModel.getBinEdges(chart.bins, summary.min, summary.max, integers);
      const custom: boolean = chart.bins?.mode === 'custom';
      const firstFrom: number = integers ?
        (custom ? (summary.min >= 0 ? 0 : undefined) : summary.min) :
        undefined;
      const labels: string[] = OutbreakDashboardModel.getBinLabels(edges, integers, texts, firstFrom);
      const counts: number[] = labels.map(() => 0);
      numbers.forEach((item) => {
        let index: number = edges.findIndex((edge) => item.value <= edge);
        if (index < 0) {
          index = edges.length;
        }
        counts[index] += item.count;
      });

      // custom ranges show every range; automatic ones drop the empty ranges at the ends
      let first: number = 0;
      let last: number = counts.length - 1;
      if (!custom) {
        while (first < last && !counts[first]) {
          first++;
        }
        while (last > first && !counts[last]) {
          last--;
        }
      }

      const categories: IOutbreakDashboardCategory[] = [];
      for (let index = first; index <= last; index++) {
        categories.push(toCategory(`bin${index}`, labels[index], counts[index]));
      }
      return {
        base,
        numbers: summary,
        categories
      };
    }

    // dates
    if (chart.scale === 'date') {
      const group: OutbreakDashboardDateGroup = chart.dateGroup || 'week';
      const counts: {
        [key: string]: number
      } = {};
      values.forEach((item) => {
        const key = OutbreakDashboardModel.dateGroupKey(item.value, group);
        if (key) {
          counts[key] = (counts[key] || 0) + item.count;
        }
      });
      const keys: string[] = Object.keys(counts).sort();
      if (!keys.length) {
        return {
          base,
          categories: []
        };
      }
      const allKeys: string[] = OutbreakDashboardModel.dateGroupRange(keys[0], keys[keys.length - 1], group);
      return {
        base,
        categories: allKeys.map((key) => toCategory(key, OutbreakDashboardModel.dateGroupLabel(key, group, texts.dateFormat), counts[key] || 0))
      };
    }

    return {
      base,
      categories: []
    };
  }
}
