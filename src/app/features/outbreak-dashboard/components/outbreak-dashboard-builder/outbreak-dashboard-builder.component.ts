import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output
} from '@angular/core';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { Subscription } from 'rxjs';
import {
  IOutbreakDashboardChart,
  IOutbreakDashboardFilters,
  IOutbreakDashboardSource,
  IOutbreakDashboardStatistics,
  IOutbreakDashboardVariable,
  IOutbreakDashboardVariables,
  OutbreakDashboardChartType,
  OutbreakDashboardModel,
  OutbreakDashboardScale
} from '../../../../core/models/outbreak-dashboard.model';
import { OutbreakDashboardDataService } from '../../../../core/services/data/outbreak-dashboard.data.service';
import { I18nService } from '../../../../core/services/helper/i18n.service';

/**
 * Variable in the review of the builder
 */
interface IBuilderItem {
  key: string;
  source: IOutbreakDashboardSource;
  variable: IOutbreakDashboardVariable;
  selected: boolean;
  chart: IOutbreakDashboardChart;
  expanded: boolean;
  // the user looked at / changed the suggestion
  reviewed: boolean;
  // text of the custom ranges, as typed
  edgesText: string;
}

/**
 * Builder of the questionnaire dashboard
 * - create: choose the questionnaires, review the variables (accept / adjust the suggestions) & generate the dashboard
 * - single: add or change one chart, with a preview
 */
@Component({
  selector: 'app-outbreak-dashboard-builder',
  templateUrl: './outbreak-dashboard-builder.component.html',
  styleUrls: ['./outbreak-dashboard-builder.component.scss']
})
export class OutbreakDashboardBuilderComponent implements OnChanges, OnDestroy {
  @Input() mode: 'create' | 'single' = 'create';
  @Input() outbreakId: string;
  @Input() variables: IOutbreakDashboardVariables;
  @Input() charts: IOutbreakDashboardChart[] = [];
  @Input() editChart: IOutbreakDashboardChart;
  @Input() filters: IOutbreakDashboardFilters = {};

  @Output() apply = new EventEmitter<IOutbreakDashboardChart[]>();
  @Output() cancel = new EventEmitter<void>();

  // used by the template
  readonly sourceIcons = OutbreakDashboardModel.SOURCE_ICONS;
  readonly scaleIcons = OutbreakDashboardModel.SCALE_ICONS;
  readonly chartIcons = OutbreakDashboardModel.CHART_ICONS;
  readonly dateGroups: string[] = ['day', 'week', 'month'];
  readonly autoBinCounts: number[] = [5, 8, 10, 15];

  // create: steps
  step: 1 | 2 = 1;
  sources: IOutbreakDashboardSource[] = [];
  chosenSources: {
    [key: string]: boolean
  } = {};
  items: IBuilderItem[] = [];
  search: string = '';
  onlySelected: boolean = false;
  onlyReview: boolean = false;

  // suggestions left out so the dashboard isn't too long
  readonly maxSuggested: number = OutbreakDashboardModel.MAX_SUGGESTED_CHARTS;
  suggestedLeftOut: number = 0;

  // previews of the review (data per source / variable / kind & the chart as it is being adjusted)
  reviewPreviews: {
    [key: string]: {
      loading: boolean,
      failed: boolean,
      statistics?: IOutbreakDashboardStatistics
    }
  } = {};
  private _previewCharts: {
    [itemKey: string]: IOutbreakDashboardChart
  } = {};
  // questions without answers are hidden until asked for (per source)
  showUnanswered: {
    [source: string]: boolean
  } = {};

  // single: chosen variable & preview
  singleSourceKey: string;
  singleVariableName: string;
  singleItem: IBuilderItem;
  singleVariableSearch: string = '';
  preview: IOutbreakDashboardStatistics;
  previewLoading: boolean = false;
  previewFailed: boolean = false;
  previewVersion: number = 0;
  private _previewKey: string;
  private _previewSubscription: Subscription;

  /**
   * Constructor
   */
  constructor(
    private outbreakDashboardDataService: OutbreakDashboardDataService,
    private i18nService: I18nService,
    private changeDetectorRef: ChangeDetectorRef
  ) {}

  /**
   * Changes
   */
  ngOnChanges(): void {
    this.sources = (this.variables?.sources || []).filter((source) => source.allowed && source.variables.length > 0);
    if (this.mode === 'create') {
      this.initCreate();
    } else {
      this.initSingle();
    }
  }

  /**
   * Release
   */
  ngOnDestroy(): void {
    this._previewSubscription?.unsubscribe();
  }

  /**
   * Translate
   */
  t(token: string, data?: any): string {
    return token ? this.i18nService.instant(token, data) : '';
  }

  // ---------------------------------------------------------------------------
  // Create
  // ---------------------------------------------------------------------------

  /**
   * Start the builder (with the current charts, when the dashboard exists)
   */
  private initCreate(): void {
    // items
    this.items = [];
    this.sources.forEach((source) => {
      source.variables.forEach((variable) => {
        this.items.push(this.newItem(source, variable));
      });
    });

    // current dashboard: what it has; new dashboard: the suggestion
    if (this.charts?.length) {
      this.charts.forEach((chart) => {
        const item = this.items.find((entry) => entry.key === this.keyOf(chart.source, chart.variable));
        if (item) {
          item.selected = true;
          item.reviewed = true;
          item.chart = JSON.parse(JSON.stringify(chart));
          item.edgesText = (chart.bins?.edges || []).join(', ');
        }
      });
      this.sources.forEach((source) => {
        this.chosenSources[source.key] = this.charts.some((chart) => chart.source === source.key);
      });
      this.step = 2;
      this.suggestedLeftOut = 0;
    } else {
      // cases first
      this.sources.forEach((source) => {
        this.chosenSources[source.key] = ['caseFields', 'caseInvestigationTemplate'].indexOf(source.key) > -1;
      });
      if (!this.sources.some((source) => this.chosenSources[source.key])) {
        this.sources.forEach((source) => this.chosenSources[source.key] = true);
      }
      this.step = 1;
      this.applySuggestionLimit();
    }
  }

  /**
   * Too many suggested charts make a dashboard hard to read: keep the ones answered by more records
   */
  private applySuggestionLimit(): void {
    // each chosen questionnaire gets its turn (its most answered questions first)
    const queues: IBuilderItem[][] = this.sources
      .filter((source) => this.chosenSources[source.key])
      .map((source) => this.items
        .filter((item) => item.source.key === source.key && item.variable.suggestion.selected)
        .sort((a, b) => b.variable.answered - a.variable.answered)
      );
    const keep: string[] = [];
    while (keep.length < OutbreakDashboardModel.MAX_SUGGESTED_CHARTS && queues.some((queue) => queue.length)) {
      queues.forEach((queue) => {
        if (queue.length && keep.length < OutbreakDashboardModel.MAX_SUGGESTED_CHARTS) {
          keep.push(queue.shift().key);
        }
      });
    }
    this.items.forEach((item) => {
      item.selected = keep.indexOf(item.key) > -1;
    });
    this.suggestedLeftOut = this.items.filter((item) => item.variable.suggestion.selected && this.chosenSources[item.source.key] && !item.selected).length;
  }

  /**
   * Item of a variable
   */
  private newItem(source: IOutbreakDashboardSource, variable: IOutbreakDashboardVariable): IBuilderItem {
    const chart = OutbreakDashboardModel.chartFromSuggestion(source.key, variable);
    return {
      key: this.keyOf(source.key, variable.variable),
      source,
      variable,
      selected: variable.suggestion.selected,
      chart,
      expanded: false,
      reviewed: !variable.suggestion.needsReview,
      edgesText: (chart.bins?.edges || []).join(', ')
    };
  }

  /**
   * Key of a variable
   */
  keyOf(source: string, variable: string): string {
    return `${source}|${variable}`;
  }

  /**
   * Number of questions of a source
   */
  sourceStats(source: IOutbreakDashboardSource): { variables: number, answered: number } {
    return {
      variables: source.variables.length,
      answered: source.variables.filter((variable) => variable.answered > 0).length
    };
  }

  /**
   * Choose / leave a source
   */
  toggleSource(source: IOutbreakDashboardSource): void {
    this.chosenSources[source.key] = !this.chosenSources[source.key];
  }

  /**
   * At least one source was chosen
   */
  get hasChosenSources(): boolean {
    return this.sources.some((source) => this.chosenSources[source.key]);
  }

  /**
   * Go to the review of the variables
   */
  goToReview(): void {
    if (!this.charts?.length) {
      this.applySuggestionLimit();
    }
    this.step = 2;
  }

  /**
   * Sources shown in the review
   */
  get reviewSources(): IOutbreakDashboardSource[] {
    return this.sources.filter((source) => this.chosenSources[source.key]);
  }

  /**
   * Items of a source shown in the review (search & filters)
   */
  itemsOf(source: IOutbreakDashboardSource): IBuilderItem[] {
    const search: string = (this.search || '').trim().toLowerCase();
    return this.items.filter((item) => {
      if (item.source.key !== source.key) {
        return false;
      }
      if (this.onlySelected && !item.selected) {
        return false;
      }
      if (this.onlyReview && !this.needsReview(item)) {
        return false;
      }
      if (!item.variable.answered && !item.selected && !this.showUnanswered[source.key] && !search) {
        return false;
      }
      if (search) {
        const text: string = `${this.t(item.variable.text)} ${item.variable.variable}`.toLowerCase();
        return text.indexOf(search) > -1;
      }
      return true;
    });
  }

  /**
   * Questions of a source that nobody answered yet (hidden by default)
   */
  unansweredCount(source: IOutbreakDashboardSource): number {
    return this.items.filter((item) => item.source.key === source.key && !item.variable.answered && !item.selected).length;
  }

  /**
   * Selected items
   */
  get selectedItems(): IBuilderItem[] {
    return this.items.filter((item) => item.selected && this.chosenSources[item.source.key]);
  }

  /**
   * Selected items that wait for a decision of the user
   */
  get pendingReviewCount(): number {
    return this.selectedItems.filter((item) => this.needsReview(item)).length;
  }

  /**
   * The suggestion should be confirmed by the user
   */
  needsReview(item: IBuilderItem): boolean {
    return item.selected && !item.reviewed;
  }

  /**
   * Select every / the suggested / no variable of a source
   */
  selectAll(source: IOutbreakDashboardSource, what: 'all' | 'suggested' | 'none'): void {
    this.items
      .filter((item) => item.source.key === source.key)
      .forEach((item) => {
        item.selected = what === 'all' ?
          item.variable.answered > 0 || item.selected :
          (what === 'suggested' ? item.variable.suggestion.selected : false);
      });
  }

  /**
   * Open / close the options & preview of a variable
   */
  toggleExpanded(item: IBuilderItem, open?: boolean): void {
    item.expanded = open !== undefined ? open : !item.expanded;
    if (item.expanded) {
      this.refreshPreview(false, item);
    }
  }

  /**
   * Key of the data of a preview
   */
  previewKey(item: IBuilderItem): string {
    return `${item.key}|${item.chart.scale}`;
  }

  /**
   * Chart of a preview of the review (a copy, so the chart is drawn again when it changes)
   */
  previewChart(item: IBuilderItem): IOutbreakDashboardChart {
    if (!this._previewCharts[item.key]) {
      this._previewCharts[item.key] = JSON.parse(JSON.stringify(item.chart));
    }
    return this._previewCharts[item.key];
  }

  /**
   * Update the preview of a variable of the review
   */
  private refreshReviewPreview(item: IBuilderItem): void {
    this._previewCharts[item.key] = JSON.parse(JSON.stringify(item.chart));
    const key: string = this.previewKey(item);
    if (this.reviewPreviews[key]) {
      return;
    }
    this.reviewPreviews[key] = {
      loading: true,
      failed: false
    };
    this.outbreakDashboardDataService
      .getStatistics(this.outbreakId, item.chart.source, item.chart.variable, item.chart.scale, this.filters || {})
      .subscribe({
        next: (statistics) => {
          this.reviewPreviews[key] = {
            loading: false,
            failed: false,
            statistics
          };
          this.changeDetectorRef.markForCheck();
        },
        error: () => {
          this.reviewPreviews[key] = {
            loading: false,
            failed: true
          };
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  /**
   * Accept the suggestion of a variable as it is
   */
  confirm(item: IBuilderItem): void {
    item.reviewed = true;
    item.expanded = false;
  }

  /**
   * Accept every pending suggestion
   */
  confirmAll(): void {
    this.selectedItems.forEach((item) => item.reviewed = true);
  }

  /**
   * Generate the dashboard
   */
  generate(): void {
    // keep the order of the current dashboard, then the new charts in the order of the questionnaires
    const selected = this.selectedItems;
    const charts: IOutbreakDashboardChart[] = [];
    (this.charts || []).forEach((chart) => {
      const item = selected.find((entry) => entry.key === this.keyOf(chart.source, chart.variable));
      if (item) {
        charts.push(this.cleanChart(item));
      }
    });
    selected.forEach((item) => {
      if (!charts.some((chart) => this.keyOf(chart.source, chart.variable) === item.key)) {
        charts.push(this.cleanChart(item));
      }
    });
    this.apply.emit(charts);
  }

  // ---------------------------------------------------------------------------
  // Options of a chart (create & single)
  // ---------------------------------------------------------------------------

  /**
   * Change the kind of variable
   */
  setScale(item: IBuilderItem, scale: OutbreakDashboardScale): void {
    item.chart.scale = scale;
    item.reviewed = true;
    OutbreakDashboardModel.completeChart(item.chart, item.variable, this.variables.scaleCharts);
    item.edgesText = (item.chart.bins?.edges || []).join(', ');
    if (scale === 'ordinal') {
      item.expanded = true;
    }
    this.refreshPreview(false, item);
  }

  /**
   * Change the chart
   */
  setChart(item: IBuilderItem, chart: OutbreakDashboardChartType): void {
    item.chart.chart = chart;
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Charts that can show the kind of variable of an item
   */
  chartsOf(item: IBuilderItem): OutbreakDashboardChartType[] {
    const charts: OutbreakDashboardChartType[] = (this.variables?.scaleCharts || {})[item.chart.scale] || OutbreakDashboardModel.chartsOfScale(item.chart.scale);
    return OutbreakDashboardModel.isMultiple(item.variable) ?
      charts.filter((chart) => chart !== 'pie') :
      charts;
  }

  /**
   * Label of an answer of the ordinal order
   */
  answerLabel(item: IBuilderItem, value: string): string {
    const answer = (item.variable.answers || []).find((entry) => entry.value === value);
    return answer ? this.t(answer.label) : value;
  }

  /**
   * Reorder the categories (ordinal)
   */
  dropOrder(item: IBuilderItem, event: CdkDragDrop<string[]>): void {
    moveItemInArray(item.chart.order, event.previousIndex, event.currentIndex);
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Move a category up / down (ordinal)
   */
  moveOrder(item: IBuilderItem, index: number, direction: number): void {
    const target: number = index + direction;
    if (target < 0 || target >= item.chart.order.length) {
      return;
    }
    moveItemInArray(item.chart.order, index, target);
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Reverse the order of the categories
   */
  reverseOrder(item: IBuilderItem): void {
    item.chart.order.reverse();
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Automatic / custom ranges
   */
  setBinsMode(item: IBuilderItem, mode: 'auto' | 'custom'): void {
    item.chart.bins = mode === 'custom' ?
      {
        mode,
        edges: this.parseEdges(item.edgesText).length ? this.parseEdges(item.edgesText) : (item.variable.suggestion.bins?.edges || [])
      } :
      {
        mode
      };
    if (mode === 'custom' && !item.edgesText) {
      item.edgesText = (item.chart.bins.edges || []).join(', ');
    }
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Number of automatic ranges
   */
  setBinsCount(item: IBuilderItem, count: number): void {
    item.chart.bins = {
      mode: 'auto',
      count: count || undefined
    };
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Limits of the custom ranges, as typed
   */
  setEdgesText(item: IBuilderItem, text: string): void {
    item.edgesText = text;
    item.chart.bins = {
      mode: 'custom',
      edges: this.parseEdges(text)
    };
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Parse the limits of the ranges ("18, 30, 45", "18; 30; 45" or "18 30 45"; decimals with a dot)
   */
  parseEdges(text: string): number[] {
    const values: number[] = (text || '')
      .split(/[;,\s]+/)
      .filter((part) => part !== '')
      .map((part) => Number(part))
      .filter((value) => isFinite(value) && !isNaN(value));
    return Array.from(new Set(values)).sort((a, b) => a - b).slice(0, 30);
  }

  /**
   * Labels of the custom ranges (preview)
   */
  rangeLabels(item: IBuilderItem): string[] {
    const edges: number[] = item.chart.bins?.edges || [];
    if (!edges.length) {
      return [];
    }
    const integers: boolean = edges.every((edge) => Number.isInteger(edge));
    return OutbreakDashboardModel.getBinLabels(
      edges,
      integers,
      {
        upTo: this.t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_UP_TO'),
        between: this.t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_BETWEEN'),
        orMore: this.t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_OR_MORE')
      },
      integers && edges[0] > 0 ? 0 : undefined
    );
  }

  /**
   * Grouping of the dates
   */
  setDateGroup(item: IBuilderItem, group: any): void {
    item.chart.dateGroup = group;
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Chart as saved
   */
  private cleanChart(item: IBuilderItem): IOutbreakDashboardChart {
    const chart: IOutbreakDashboardChart = JSON.parse(JSON.stringify(item.chart));
    if (chart.title !== undefined && !(chart.title || '').trim()) {
      delete chart.title;
    }
    if (chart.scale === 'continuous' && chart.bins?.mode === 'custom' && !(chart.bins.edges || []).length) {
      chart.bins = {
        mode: 'auto'
      };
    }
    return chart;
  }

  // ---------------------------------------------------------------------------
  // Single chart
  // ---------------------------------------------------------------------------

  /**
   * Start adding / changing one chart
   */
  private initSingle(): void {
    if (this.editChart) {
      this.singleSourceKey = this.editChart.source;
      this.singleVariableName = this.editChart.variable;
    } else {
      // first questionnaire with answers
      const source = this.sources.find((entry) => entry.key === 'caseInvestigationTemplate') || this.sources[0];
      this.singleSourceKey = source?.key;
      this.singleVariableName = undefined;
    }
    this.buildSingleItem();
  }

  /**
   * Source of the single chart
   */
  get singleSource(): IOutbreakDashboardSource {
    return this.sources.find((source) => source.key === this.singleSourceKey);
  }

  /**
   * Variables of the source of the single chart (search)
   */
  get singleVariables(): IOutbreakDashboardVariable[] {
    const search: string = (this.singleVariableSearch || '').trim().toLowerCase();
    return (this.singleSource?.variables || []).filter((variable) => !search || `${this.t(variable.text)} ${variable.variable}`.toLowerCase().indexOf(search) > -1);
  }

  /**
   * The variable is already in the dashboard (as another chart)
   */
  inDashboard(variable: IOutbreakDashboardVariable): boolean {
    return (this.charts || []).some((chart) =>
      chart.source === this.singleSourceKey &&
      chart.variable === variable.variable &&
      chart.id !== this.editChart?.id
    );
  }

  /**
   * Change the source of the single chart
   */
  changeSingleSource(key: string): void {
    this.singleSourceKey = key;
    this.singleVariableName = undefined;
    this.singleVariableSearch = '';
    this.buildSingleItem();
  }

  /**
   * Change the variable of the single chart
   */
  changeSingleVariable(name: string): void {
    this.singleVariableName = name;
    this.buildSingleItem();
  }

  /**
   * Item of the single chart
   */
  private buildSingleItem(): void {
    const source = this.singleSource;
    const variable = source?.variables.find((entry) => entry.variable === this.singleVariableName);
    if (!source || !variable) {
      this.singleItem = null;
      this.preview = null;
      this._previewKey = undefined;
      return;
    }

    const item = this.newItem(source, variable);
    item.reviewed = true;
    item.selected = true;
    if (this.editChart && this.editChart.source === source.key && this.editChart.variable === variable.variable) {
      item.chart = JSON.parse(JSON.stringify(this.editChart));
      item.edgesText = (item.chart.bins?.edges || []).join(', ');
    }
    item.expanded = true;
    this.singleItem = item;
    this.refreshPreview();
  }

  /**
   * Load the data of the preview (only when the data changes; the look changes right away)
   */
  refreshPreview(lookOnly: boolean = false, item?: IBuilderItem): void {
    // review of the whole dashboard: preview of the variable being adjusted
    if (this.mode === 'create') {
      if (item && item.expanded) {
        this.refreshReviewPreview(item);
      }
      return;
    }
    if (!this.singleItem) {
      return;
    }

    // same data: redraw
    const chart = this.singleItem.chart;
    const key: string = `${chart.source}|${chart.variable}|${chart.scale}`;
    if (lookOnly || key === this._previewKey) {
      this.previewVersion++;
      this.singleItem = Object.assign({}, this.singleItem, {
        chart: JSON.parse(JSON.stringify(chart))
      });
      return;
    }

    this._previewKey = key;
    this._previewSubscription?.unsubscribe();
    this.previewLoading = true;
    this.previewFailed = false;
    this.preview = null;
    this._previewSubscription = this.outbreakDashboardDataService
      .getStatistics(this.outbreakId, chart.source, chart.variable, chart.scale, this.filters || {})
      .subscribe({
        next: (statistics) => {
          this.preview = statistics;
          this.previewLoading = false;
          this.changeDetectorRef.markForCheck();
        },
        error: () => {
          this.previewLoading = false;
          this.previewFailed = true;
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  /**
   * Save the single chart
   */
  saveSingle(): void {
    if (!this.singleItem) {
      return;
    }
    const chart = this.cleanChart(this.singleItem);
    const charts: IOutbreakDashboardChart[] = (this.charts || []).map((entry) => JSON.parse(JSON.stringify(entry)));
    if (this.editChart) {
      const index = charts.findIndex((entry) => entry.id === this.editChart.id);
      chart.id = this.editChart.id;
      if (index > -1) {
        charts[index] = chart;
      } else {
        charts.push(chart);
      }
    } else {
      charts.push(chart);
    }
    this.apply.emit(charts);
  }
}
