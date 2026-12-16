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
export type OutbreakDashboardChartType = 'bar' | 'pie' | 'histogram' | 'line';

/**
 * Grouping of dates
 */
export type OutbreakDashboardDateGroup = 'day' | 'week' | 'month';

/**
 * Size of a chart in the dashboard
 */
export type OutbreakDashboardChartSize = 'half' | 'full';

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
  kind?: 'category' | 'location' | 'number' | 'date';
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
  min: number;
  max: number;
  mean: number;
  median: number;
  sd: number;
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
      line: 'show_chart'
    };

  // colors of the charts
  static readonly PALETTE: string[] = [
    '#2F7977',
    '#3B82C4',
    '#F2A541',
    '#E4572E',
    '#7D5BA6',
    '#4CB944',
    '#D64F8C',
    '#1FA3B5',
    '#9C6644',
    '#64748B',
    '#B5C93B',
    '#5A67D8'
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
      size: suggestion.scale === 'date' || (variable.answers || []).length > 8 ? 'full' : 'half'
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
   * Charts that can show a kind of variable
   */
  static chartsOfScale(scale: OutbreakDashboardScale): OutbreakDashboardChartType[] {
    switch (scale) {
      case 'nominal':
        return ['bar', 'pie'];
      case 'continuous':
        return ['histogram'];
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

    return {
      min: sorted[0].value,
      max: sorted[sorted.length - 1].value,
      mean,
      median,
      sd: Math.sqrt(variance)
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
