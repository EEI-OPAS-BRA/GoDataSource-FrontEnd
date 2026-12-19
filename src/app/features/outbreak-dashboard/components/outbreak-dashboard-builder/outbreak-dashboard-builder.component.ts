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
  IOutbreakDashboardCard,
  IOutbreakDashboardCategory,
  IOutbreakDashboardChart,
  IOutbreakDashboardCross,
  IOutbreakDashboardFilters,
  IOutbreakDashboardSource,
  IOutbreakDashboardStatistics,
  IOutbreakDashboardVariable,
  IOutbreakDashboardVariables,
  OutbreakDashboardCardMetric,
  OutbreakDashboardCardPreset,
  OutbreakDashboardChartType,
  OutbreakDashboardCrossMode,
  OutbreakDashboardModel,
  OutbreakDashboardScale
} from '../../../../core/models/outbreak-dashboard.model';
import { OutbreakDashboardDataService } from '../../../../core/services/data/outbreak-dashboard.data.service';
import { I18nService } from '../../../../core/services/helper/i18n.service';
import { LocalizationHelper } from '../../../../core/helperClasses/localization-helper';

/**
 * Variable in the review of the builder
 */
interface IBuilderItem {
  key: string;
  source: IOutbreakDashboardSource;
  variable: IOutbreakDashboardVariable;
  selected: boolean;
  chart: IOutbreakDashboardChart;
  // charts of the variable (the same options shown in more than one way, ex.: bars & pie); item.chart.chart is the one in the preview
  chartTypes: OutbreakDashboardChartType[];
  // ids of the charts already in the dashboard, per chart (so they keep their place)
  chartIds: {
    [chart: string]: string
  };
  // other charts of the variable already in the dashboard with the same chart (added one by one), kept as they are
  keptCharts: IOutbreakDashboardChart[];
  // cards of the variable (numbers in evidence) & the one being changed
  cards: IOutbreakDashboardChart[];
  editingCardId?: string;
  // changes when the options shared by the charts & cards change (previews of the cards)
  version: number;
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
  // single: a chart or a card
  @Input() kind: 'chart' | 'card' = 'chart';
  @Input() filters: IOutbreakDashboardFilters = {};

  @Output() apply = new EventEmitter<IOutbreakDashboardChart[]>();
  @Output() cancel = new EventEmitter<void>();

  // used by the template
  readonly sourceIcons = OutbreakDashboardModel.SOURCE_ICONS;
  readonly scaleIcons = OutbreakDashboardModel.SCALE_ICONS;
  readonly chartIcons = OutbreakDashboardModel.CHART_ICONS;
  readonly cardIcons = OutbreakDashboardModel.CARD_ICONS;
  readonly cardUserIcons = OutbreakDashboardModel.CARD_USER_ICONS;
  readonly cardColors = OutbreakDashboardModel.CARD_COLORS;
  readonly cardColorNames: string[] = Object.keys(OutbreakDashboardModel.CARD_COLORS);
  readonly cardDisplays: string[] = ['both', 'number', 'percent'];
  readonly cardTops: number[] = [3, 4, 5, 6, 8, 10];
  readonly dateGroups: string[] = ['day', 'week', 'month'];
  readonly barOrientations: string[] = ['auto', 'vertical', 'horizontal'];
  readonly barOrientationIcons: { [orientation: string]: string } = {
    auto: 'auto_awesome',
    vertical: 'bar_chart',
    horizontal: 'align_horizontal_left'
  };
  readonly autoBinCounts: number[] = [5, 8, 10, 15];
  // crossing: kinds of variable that can be crossed & how the 2nd variable is shown
  readonly crossScales: OutbreakDashboardScale[] = ['nominal', 'ordinal', 'discrete', 'continuous', 'date'];
  readonly crossModes: OutbreakDashboardCrossMode[] = ['stacked', 'grouped', 'percent'];
  readonly crossModeIcons: { [mode: string]: string } = {
    stacked: 'stacked_bar_chart',
    grouped: 'bar_chart',
    percent: 'percent'
  };
  // widths (cards: 1/4, 1/2, whole row; charts: 1/3, 2/3, whole row)
  readonly sizeIcons = OutbreakDashboardModel.SIZE_ICONS;
  readonly sizesOf = OutbreakDashboardModel.sizesOf;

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
  // previews of the models of cards (gallery) & answers of the previews
  private _galleryCards: {
    [key: string]: IOutbreakDashboardChart
  } = {};
  private _categories: {
    key: string,
    statistics: IOutbreakDashboardStatistics,
    categories: IOutbreakDashboardCategory[]
  }[] = [];
  private _singlePreviewCard: IOutbreakDashboardChart;
  private _singlePreviewJson: string;
  // questions without answers are hidden until asked for (per source)
  showUnanswered: {
    [source: string]: boolean
  } = {};

  // single: chosen variable & preview
  singleSourceKey: string;
  singleVariableName: string;
  singleItem: IBuilderItem;
  singleVariableSearch: string = '';
  crossVariableSearch: string = '';
  crossEdgesText: string = '';
  // variables that can be crossed (kept: a new list at each check would redraw the select without end)
  crossGroups: {
    source: IOutbreakDashboardSource,
    variables: IOutbreakDashboardVariable[]
  }[] = [];
  crossVariablesTotal: number = 0;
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
      // only what the dashboard has is selected (not the suggestions)
      this.items.forEach((item) => item.selected = false);
      this.charts.filter((chart) => chart.chart !== 'card').forEach((chart) => {
        const item = this.items.find((entry) => entry.key === this.keyOf(chart.source, chart.variable));
        if (!item) {
          return;
        }

        // first chart of the variable: its options
        if (!item.selected) {
          item.selected = true;
          item.reviewed = true;
          item.chart = JSON.parse(JSON.stringify(chart));
          item.chartTypes = [chart.chart];
          item.chartIds = {
            [chart.chart]: chart.id
          };
          item.edgesText = (chart.bins?.edges || []).join(', ');
        } else if (item.chartTypes.indexOf(chart.chart) < 0) {
          // the same variable shown in another way
          item.chartTypes.push(chart.chart);
          item.chartIds[chart.chart] = chart.id;

          // direction of the bars (the first chart may not be the bar chart)
          if (chart.chart === 'bar' && chart.orientation) {
            item.chart.orientation = chart.orientation;
          }
        } else {
          item.keptCharts.push(JSON.parse(JSON.stringify(chart)));
        }
      });

      // cards (a variable can have only cards: its options come from the first card)
      this.charts.filter((chart) => chart.chart === 'card').forEach((card) => {
        const item = this.items.find((entry) => entry.key === this.keyOf(card.source, card.variable));
        if (!item) {
          return;
        }
        if (!item.selected) {
          item.selected = true;
          item.reviewed = true;
          item.chartTypes = [];
          item.chart.scale = card.scale;
          OutbreakDashboardModel.completeChart(item.chart, item.variable, this.variables.scaleCharts);
          ['order', 'bins', 'dateGroup'].forEach((option) => {
            if (card[option] !== undefined) {
              item.chart[option] = JSON.parse(JSON.stringify(card[option]));
            }
          });
          item.edgesText = (item.chart.bins?.edges || []).join(', ');
        }
        item.cards.push(JSON.parse(JSON.stringify(card)));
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
      chartTypes: [chart.chart],
      chartIds: {},
      keptCharts: [],
      cards: [],
      version: 0,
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
   * Number of charts of the selected items
   */
  get selectedChartsCount(): number {
    return this.selectedItems.reduce((count, item) => count + item.chartTypes.length + item.keptCharts.length, 0);
  }

  /**
   * Number of cards of the selected items
   */
  get selectedCardsCount(): number {
    return this.selectedItems.reduce((count, item) => count + item.cards.length, 0);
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
    const added: {
      [id: string]: boolean
    } = {};
    const add = (chart: IOutbreakDashboardChart) => {
      // new charts of the same variable start with the same id
      if (added[chart.id]) {
        chart.id = OutbreakDashboardModel.newChartId();
      }
      added[chart.id] = true;
      charts.push(chart);
    };
    (this.charts || []).forEach((current) => {
      const item = selected.find((entry) => entry.key === this.keyOf(current.source, current.variable));
      if (!item) {
        return;
      }
      if (current.chart === 'card') {
        const card = item.cards.find((entry) => entry.id === current.id);
        if (card) {
          add(this.cleanCard(item, card));
        }
        return;
      }
      const kept = item.keptCharts.find((entry) => entry.id === current.id);
      if (kept) {
        add(kept);
        return;
      }
      const chartType = Object.keys(item.chartIds).find((type) => item.chartIds[type] === current.id) as OutbreakDashboardChartType;
      if (chartType && item.chartTypes.indexOf(chartType) > -1) {
        add(this.cleanChart(item, chartType, current));
      }
    });
    selected.forEach((item) => {
      item.chartTypes.forEach((chartType) => {
        if (!item.chartIds[chartType] || !added[item.chartIds[chartType]]) {
          add(this.cleanChart(item, chartType));
        }
      });
      item.keptCharts
        .filter((chart) => !added[chart.id])
        .forEach((chart) => add(chart));
      item.cards
        .filter((card) => !added[card.id])
        .forEach((card) => add(this.cleanCard(item, card)));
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

    // single card: the card stays a card (another model if this one can't show the kind of variable)
    if (item.chart.chart === 'card') {
      OutbreakDashboardModel.completeChart(item.chart, item.variable, this.variables.scaleCharts);
      item.chart.chart = 'card';
      if (this.cardsOf(item).indexOf(item.chart.card?.preset) < 0) {
        this.selectSingleCard(item, this.cardsOf(item)[0]);
      }
      item.edgesText = (item.chart.bins?.edges || []).join(', ');
      this.refreshPreview(false, item);
      return;
    }

    OutbreakDashboardModel.completeChart(item.chart, item.variable, this.variables.scaleCharts);
    this.keepAllowedCharts(item);
    this.keepValidCross(item);
    if (item === this.singleItem) {
      this.refreshCrossGroups();
    }

    // cards that can't show the kind of variable
    const presets: OutbreakDashboardCardPreset[] = this.cardsOf(item);
    item.cards = item.cards.filter((card) => presets.indexOf(card.card?.preset) > -1);
    if (item.editingCardId && !item.cards.some((card) => card.id === item.editingCardId)) {
      item.editingCardId = undefined;
    }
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
   * Show / stop showing the variable with a chart (review: a variable can be shown in more than one way)
   * - the chart that was just chosen is the one in the preview
   */
  toggleChart(item: IBuilderItem, chart: OutbreakDashboardChartType): void {
    const index: number = item.chartTypes.indexOf(chart);
    if (index < 0) {
      item.chartTypes.push(chart);
      item.chart.chart = chart;
    } else if (item.chart.chart !== chart) {
      // shown, but not in the preview: show it
      item.chart.chart = chart;
    } else if (item.chartTypes.length > 1 || item.cards.length) {
      // at least one chart (or card)
      item.chartTypes.splice(index, 1);
      item.chart.chart = item.chartTypes[0] || chart;
    }
    if (index < 0) {
      item.selected = true;
    }
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Remove the charts that can't show the kind of variable anymore
   */
  private keepAllowedCharts(item: IBuilderItem): void {
    const allowed: OutbreakDashboardChartType[] = this.chartsOf(item);
    item.chartTypes = item.chartTypes.filter((chart) => allowed.indexOf(chart) > -1);
    if (allowed.indexOf(item.chart.chart) < 0) {
      item.chart.chart = allowed[0];
    }
    if (item.chartTypes.indexOf(item.chart.chart) < 0 && (item.chartTypes.length || !item.cards.length)) {
      item.chartTypes.unshift(item.chart.chart);
    }
  }

  /**
   * Charts that can show the kind of variable of an item
   */
  chartsOf(item: IBuilderItem): OutbreakDashboardChartType[] {
    // crossing: the charts of what is on the axis (the date, if any), without pie
    if (item.chart.cross) {
      const axisScale: OutbreakDashboardScale = item.chart.cross.scale === 'date' ? 'date' : item.chart.scale;
      return ((this.variables?.scaleCharts || {})[axisScale] || OutbreakDashboardModel.chartsOfScale(axisScale))
        .filter((chart) => chart !== 'pie');
    }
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
   * Direction of the bars (auto: horizontal when there are many categories or long labels)
   */
  setOrientation(item: IBuilderItem, orientation: string): void {
    if (orientation === 'vertical' || orientation === 'horizontal') {
      item.chart.orientation = orientation;
    } else {
      delete item.chart.orientation;
    }

    // more than one chart of the variable: show the bars in the preview
    if ((item.chartTypes || []).indexOf('bar') > -1) {
      item.chart.chart = 'bar';
    }
    item.reviewed = true;
    this.refreshPreview(true, item);
  }

  /**
   * Chart as saved
   */
  private cleanChart(
    item: IBuilderItem,
    chartType?: OutbreakDashboardChartType,
    current?: IOutbreakDashboardChart
  ): IOutbreakDashboardChart {
    const chart: IOutbreakDashboardChart = JSON.parse(JSON.stringify(item.chart));

    // each chart of the variable: the same options, its own id, title & size
    if (chartType) {
      const id: string = current?.id || item.chartIds[chartType];
      const saved: IOutbreakDashboardChart = (this.charts || []).find((entry) => entry.id === id);
      chart.chart = chartType;
      chart.id = id || (
        Object.keys(item.chartIds).some((type) => item.chartIds[type] === item.chart.id) ?
          OutbreakDashboardModel.newChartId() :
          item.chart.id
      );
      if (saved) {
        // charts saved as half (before the widths in thirds): the smallest width
        chart.size = OutbreakDashboardModel.sizeOf(saved);
        chart.title = saved.title;
      } else {
        delete chart.title;
        chart.size = chartType === 'pie' ?
          'third' :
          OutbreakDashboardModel.chartFromSuggestion(item.source.key, item.variable).size;
      }
    }
    if (chart.title !== undefined && !(chart.title || '').trim()) {
      delete chart.title;
    }

    // direction: only bar charts
    if (chart.chart !== 'bar') {
      delete chart.orientation;
    }

    // crossing: only charts
    if (chart.chart === 'card' || !chart.cross) {
      delete chart.cross;
      delete chart.crossMode;
    } else if (chart.cross.scale === 'continuous') {
      if (chart.cross.bins?.mode === 'custom' && !(chart.cross.bins.edges || []).length) {
        chart.cross.bins = {
          mode: 'auto'
        };
      }
    } else {
      delete chart.cross.bins;
    }
    if (chart.scale === 'continuous' && chart.bins?.mode === 'custom' && !(chart.bins.edges || []).length) {
      chart.bins = {
        mode: 'auto'
      };
    }
    return chart;
  }

  // ---------------------------------------------------------------------------
  // Cards
  // ---------------------------------------------------------------------------

  /**
   * Models of cards that can show the kind of variable of an item
   */
  cardsOf(item: IBuilderItem): OutbreakDashboardCardPreset[] {
    return (this.variables?.scaleCards || {})[item.chart.scale] ||
      OutbreakDashboardModel.SCALE_CARDS[item.chart.scale] ||
      ['coverage', 'custom'];
  }

  /**
   * What a custom card of an item can measure
   */
  metricsOf(item: IBuilderItem): OutbreakDashboardCardMetric[] {
    return (this.variables?.scaleCardMetrics || {})[item.chart.scale] ||
      OutbreakDashboardModel.SCALE_CARD_METRICS[item.chart.scale] ||
      ['answered'];
  }

  /**
   * The item has a card of a model (custom cards are added one by one)
   */
  hasCard(item: IBuilderItem, preset: OutbreakDashboardCardPreset): boolean {
    return preset !== 'custom' && item.cards.some((card) => card.card?.preset === preset);
  }

  /**
   * Show / stop showing a model of card (review)
   */
  toggleCard(item: IBuilderItem, preset: OutbreakDashboardCardPreset): void {
    const current: IOutbreakDashboardChart = preset === 'custom' ?
      undefined :
      item.cards.find((card) => card.card?.preset === preset);
    if (current) {
      this.removeCard(item, current);
      return;
    }

    const card: IOutbreakDashboardChart = OutbreakDashboardModel.newCard(item.source.key, item.variable, item.chart.scale, preset, this.variables?.scaleCardMetrics);
    item.cards = [...item.cards, card];
    item.selected = true;
    item.reviewed = true;

    // custom cards are built right away
    item.editingCardId = preset === 'custom' ? card.id : item.editingCardId;
    this.syncCards(item);
  }

  /**
   * Remove a card of an item (review)
   */
  removeCard(item: IBuilderItem, card: IOutbreakDashboardChart): void {
    item.cards = item.cards.filter((entry) => entry.id !== card.id);
    if (item.editingCardId === card.id) {
      item.editingCardId = undefined;
    }

    // nothing else to show: at least one chart
    if (!item.cards.length && !item.chartTypes.length) {
      item.chartTypes = [item.chart.chart];
    }
    item.reviewed = true;
  }

  /**
   * Open / close the options of a card (review)
   */
  toggleEditCard(item: IBuilderItem, card: IOutbreakDashboardChart): void {
    item.editingCardId = item.editingCardId === card.id ? undefined : card.id;
  }

  /**
   * Card being changed (review)
   */
  editingCard(item: IBuilderItem): IOutbreakDashboardChart {
    return item.editingCardId ? item.cards.find((card) => card.id === item.editingCardId) : undefined;
  }

  /**
   * Choose the model of the card (one card)
   */
  selectSingleCard(item: IBuilderItem, preset: OutbreakDashboardCardPreset): void {
    if (!preset || item.chart.card?.preset === preset) {
      return;
    }
    const card: IOutbreakDashboardChart = OutbreakDashboardModel.newCard(item.source.key, item.variable, item.chart.scale, preset, this.variables?.scaleCardMetrics);
    item.chart.card = card.card;
    item.chart.size = card.size;
    item.reviewed = true;
    this.refreshPreview(true);
  }

  /**
   * Change the options of a card
   */
  setCardOption(item: IBuilderItem, card: IOutbreakDashboardChart, changes: Partial<IOutbreakDashboardCard>): void {
    const options: IOutbreakDashboardCard = Object.assign({}, card.card, changes);
    Object.keys(options).forEach((key) => {
      if (options[key] === undefined || options[key] === null || options[key] === '') {
        delete options[key];
      }
    });

    // one card: the chart of the item
    if (this.mode === 'single') {
      item.chart.card = options;
      this.refreshPreview(true);
      return;
    }

    // review: a new object, so the preview of the card is drawn again
    item.cards = item.cards.map((entry) => entry.id === card.id ?
      Object.assign({}, entry, {
        card: options
      }) :
      entry
    );
    item.reviewed = true;
  }

  /**
   * Choose / leave an answer of a card (none: the most frequent answer)
   */
  toggleCardValue(item: IBuilderItem, card: IOutbreakDashboardChart, value?: string): void {
    if (value === undefined) {
      this.setCardOption(item, card, {
        values: undefined
      });
      return;
    }
    const values: string[] = (card.card?.values || []).slice();
    const index: number = values.indexOf(value);
    if (index > -1) {
      values.splice(index, 1);
    } else {
      values.push(value);
    }
    this.setCardOption(item, card, {
      values: values.length ? values : undefined
    });
  }

  /**
   * Change a limit of the alert colors
   */
  setCardThreshold(item: IBuilderItem, card: IOutbreakDashboardChart, limit: 'warning' | 'danger' | 'lowerIsWorse', value: any): void {
    const thresholds = Object.assign({}, card.card?.thresholds || {});
    if (limit === 'lowerIsWorse') {
      thresholds.lowerIsWorse = value ? true : undefined;
    } else {
      const number: number = value === '' || value === null || value === undefined ? undefined : Number(value);
      thresholds[limit] = number !== undefined && isFinite(number) ? number : undefined;
    }
    Object.keys(thresholds).forEach((key) => {
      if (thresholds[key] === undefined) {
        delete thresholds[key];
      }
    });
    this.setCardOption(item, card, {
      thresholds: thresholds.warning !== undefined || thresholds.danger !== undefined ? thresholds : undefined
    });
  }

  /**
   * The card shows options of the answers / display / alerts / look
   */
  cardHas(card: IOutbreakDashboardChart, option: 'values' | 'display' | 'top' | 'thresholds' | 'icon'): boolean {
    const preset: OutbreakDashboardCardPreset = card?.card?.preset;
    const metric: OutbreakDashboardCardMetric = OutbreakDashboardModel.cardMetric(card);
    switch (option) {
      case 'values':
        return OutbreakDashboardModel.cardUsesValues(card);
      case 'display':
        return ['highlight', 'compare', 'ranking'].indexOf(preset) > -1 ||
          (preset === 'custom' && ['count', 'percent', 'percentTotal', 'answered'].indexOf(metric) > -1);
      case 'top':
        return preset === 'compare' || preset === 'ranking';
      case 'thresholds':
        return ['percent', 'percentTotal', 'coverage'].indexOf(metric) > -1 && preset !== 'compare' && preset !== 'ranking';
      case 'icon':
        return preset !== 'compare' && preset !== 'ranking';
    }
    return false;
  }

  /**
   * Statistics of the previews of an item
   */
  previewStatistics(item: IBuilderItem): IOutbreakDashboardStatistics {
    return this.mode === 'single' ?
      this.preview :
      this.reviewPreviews[this.previewKey(item)]?.statistics;
  }

  /**
   * Answers that a card can count (from the statistics of the preview)
   */
  cardCategories(item: IBuilderItem): IOutbreakDashboardCategory[] {
    const statistics: IOutbreakDashboardStatistics = this.previewStatistics(item);
    if (!statistics || statistics.variableNotFound) {
      return [];
    }
    const key: string = `${item.key}|${item.chart.scale}|${item.version}|${JSON.stringify(item.chart.bins || {})}`;
    const cached = this._categories.find((entry) => entry.key === key && entry.statistics === statistics);
    if (cached) {
      return cached.categories;
    }
    const series = OutbreakDashboardModel.buildSeries(
      item.chart,
      item.variable,
      statistics,
      (token) => this.t(token),
      {
        upTo: this.t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_UP_TO'),
        between: this.t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_BETWEEN'),
        orMore: this.t('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_OR_MORE'),
        others: this.t('LNG_PAGE_OUTBREAK_DASHBOARD_TEXT_OTHERS'),
        dateFormat: LocalizationHelper.getDateDisplayFormat()
      }
    );
    const categories: IOutbreakDashboardCategory[] = (series?.categories || [])
      .filter((category) => category.count > 0 && category.key !== '__others__')
      .slice(0, 40);
    this._categories = [{
      key,
      statistics,
      categories
    }, ...this._categories.filter((entry) => entry.key !== key).slice(0, 30)];
    return categories;
  }

  /**
   * Card shown in the gallery for a model (the card of the item when it has one)
   */
  galleryCard(item: IBuilderItem, preset: OutbreakDashboardCardPreset): IOutbreakDashboardChart {
    if (this.mode === 'single' && item.chart.card?.preset === preset) {
      return this.singlePreviewCard(item);
    }
    const existing: IOutbreakDashboardChart = this.mode === 'create' && preset !== 'custom' ?
      item.cards.find((card) => card.card?.preset === preset) :
      undefined;
    if (existing) {
      return existing;
    }
    const key: string = `${item.key}|${preset}|${item.chart.scale}|${item.version}`;
    if (!this._galleryCards[key]) {
      const card: IOutbreakDashboardChart = OutbreakDashboardModel.newCard(item.source.key, item.variable, item.chart.scale, preset, this.variables?.scaleCardMetrics);
      this.copySharedOptions(item, card);
      this._galleryCards[key] = card;
    }
    return this._galleryCards[key];
  }

  /**
   * Card of the single item for the previews (a copy that changes only when the card changes)
   */
  singlePreviewCard(item: IBuilderItem): IOutbreakDashboardChart {
    const json: string = JSON.stringify(item.chart);
    if (json !== this._singlePreviewJson) {
      this._singlePreviewJson = json;
      this._singlePreviewCard = JSON.parse(json);
    }
    return this._singlePreviewCard;
  }

  /**
   * Label of a model / metric / display of card
   */
  cardText(prefix: string, value: string): string {
    return this.t(`LNG_PAGE_OUTBREAK_DASHBOARD_CARD_${prefix}${(value || '').replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()}`);
  }

  /**
   * Options shared by the charts & cards of a variable (kind of variable, order, ranges, dates)
   */
  private copySharedOptions(item: IBuilderItem, card: IOutbreakDashboardChart): void {
    card.scale = item.chart.scale;
    ['order', 'bins', 'dateGroup'].forEach((option) => {
      if (item.chart[option] !== undefined) {
        card[option] = JSON.parse(JSON.stringify(item.chart[option]));
      } else {
        delete card[option];
      }
    });
  }

  /**
   * The cards of an item follow the options of the variable
   */
  private syncCards(item: IBuilderItem): void {
    item.version++;
    item.cards = item.cards.map((card) => {
      const copy: IOutbreakDashboardChart = JSON.parse(JSON.stringify(card));
      this.copySharedOptions(item, copy);
      return copy;
    });
  }

  /**
   * Card as saved
   */
  private cleanCard(item: IBuilderItem, card: IOutbreakDashboardChart): IOutbreakDashboardChart {
    const result: IOutbreakDashboardChart = JSON.parse(JSON.stringify(card));
    this.copySharedOptions(item, result);
    result.chart = 'card';
    return result;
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
    } else if (this.kind === 'card') {
      // new card: the first model that can show the variable
      const card: IOutbreakDashboardChart = OutbreakDashboardModel.newCard(
        source.key,
        variable,
        item.chart.scale,
        this.cardsOf(item)[0],
        this.variables?.scaleCardMetrics
      );
      ['order', 'bins', 'dateGroup'].forEach((option) => {
        if (item.chart[option] !== undefined) {
          card[option] = item.chart[option];
        }
      });
      item.chart = card;
    }
    item.expanded = true;
    this.singleItem = item;
    this.crossVariableSearch = '';
    this.crossEdgesText = (item.chart.cross?.bins?.edges || []).join(', ');
    this.refreshCrossGroups();
    this.refreshPreview();
  }

  /**
   * Variables that can be crossed with the one of the single chart (after a change of the variable, its kind, the crossing or the search)
   */
  refreshCrossGroups(): void {
    this.crossGroups = this.singleItem ? this.crossSourcesOf(this.singleItem) : [];
    this.crossVariablesTotal = this.singleItem ?
      this.crossSourcesOf(this.singleItem, '').reduce((sum, group) => sum + group.variables.length, 0) :
      0;
  }

  /**
   * Search of the variables to cross
   */
  changeCrossSearch(text: string): void {
    this.crossVariableSearch = text;
    this.refreshCrossGroups();
  }

  /**
   * Same groups / options between checks
   */
  trackCrossGroup(_index: number, group: { source: IOutbreakDashboardSource }): string {
    return group.source.key;
  }
  trackCrossVariable(_index: number, variable: IOutbreakDashboardVariable): string {
    return variable.variable;
  }

  // ---------------------------------------------------------------------------
  // Crossing of 2 variables
  // ---------------------------------------------------------------------------

  /**
   * Kinds of a variable that can be crossed
   */
  private crossScalesOf(variable: IOutbreakDashboardVariable, otherScale?: OutbreakDashboardScale): OutbreakDashboardScale[] {
    const allowed: OutbreakDashboardScale[] = this.variables?.crossScales || this.crossScales;
    return (variable?.scales || []).filter((scale) =>
      allowed.indexOf(scale) > -1 &&
      // 2 dates: no
      !(scale === 'date' && otherScale === 'date')
    );
  }

  /**
   * The variable of the item can be crossed (in its current kind)
   */
  canCross(item: IBuilderItem): boolean {
    return !!item && item.chart.chart !== 'card' && (this.variables?.crossScales || this.crossScales).indexOf(item.chart.scale) > -1;
  }

  /**
   * Variables that can be crossed with the one of the item: of the sources with the same records (search)
   */
  crossSourcesOf(item: IBuilderItem, searchText: string = this.crossVariableSearch): {
    source: IOutbreakDashboardSource,
    variables: IOutbreakDashboardVariable[]
  }[] {
    if (!this.canCross(item)) {
      return [];
    }
    const search: string = (searchText || '').trim().toLowerCase();
    const records: string = item.source.records;
    return this.sources
      .filter((source) => source.allowed && (source.key === item.source.key || (!!records && source.records === records)))
      .map((source) => ({
        source,
        variables: source.variables.filter((variable) =>
          !(source.key === item.source.key && variable.variable === item.variable.variable) &&
          this.crossScalesOf(variable, item.chart.scale).length > 0 &&
          (!search || `${this.t(variable.text)} ${variable.variable}`.toLowerCase().indexOf(search) > -1)
        )
      }))
      .filter((group) => group.variables.length > 0);
  }

  /**
   * Value of the 2nd variable in the select ("source::variable"; empty: none)
   */
  crossValue(item: IBuilderItem): string {
    return item?.chart.cross ? `${item.chart.cross.source}::${item.chart.cross.variable}` : '';
  }

  /**
   * Source & variable of the crossing of the item
   */
  crossSourceOf(item: IBuilderItem): IOutbreakDashboardSource {
    return item?.chart.cross ? this.sources.find((source) => source.key === item.chart.cross.source) : undefined;
  }
  crossVariableOf(item: IBuilderItem): IOutbreakDashboardVariable {
    return this.crossSourceOf(item)?.variables.find((variable) => variable.variable === item.chart.cross.variable);
  }

  /**
   * Kinds of the 2nd variable that can be chosen
   */
  crossScalesOfItem(item: IBuilderItem): OutbreakDashboardScale[] {
    return this.crossScalesOf(this.crossVariableOf(item), item.chart.scale);
  }

  /**
   * Cross the variable of the item with another one (empty: no crossing)
   */
  changeCross(item: IBuilderItem, value: string): void {
    const [sourceKey, variableName] = (value || '').split('::');
    const source = this.sources.find((entry) => entry.key === sourceKey);
    const variable = source?.variables.find((entry) => entry.variable === variableName);
    if (!variable) {
      delete item.chart.cross;
      delete item.chart.crossMode;
    } else {
      const scales: OutbreakDashboardScale[] = this.crossScalesOf(variable, item.chart.scale);
      const scale: OutbreakDashboardScale = scales.indexOf(variable.suggestion.scale) > -1 ? variable.suggestion.scale : scales[0];
      const cross: IOutbreakDashboardCross = {
        source: source.key,
        variable: variable.variable,
        scale
      };
      this.completeCross(cross, variable);
      item.chart.cross = cross;
      item.chart.crossMode = item.chart.crossMode || 'stacked';
      this.crossEdgesText = (cross.bins?.edges || []).join(', ');

      // 2 variables: a wider chart
      if (item.chart.size === 'third') {
        item.chart.size = 'twoThirds';
      }
    }
    this.keepCrossChart(item);
    item.reviewed = true;
    this.refreshPreview(false, item);
  }

  /**
   * Options of the kind of the 2nd variable (ranges / grouping of the dates)
   */
  private completeCross(cross: IOutbreakDashboardCross, variable: IOutbreakDashboardVariable): void {
    delete cross.bins;
    delete cross.dateGroup;
    if (cross.scale === 'continuous') {
      // suggested ranges of the variable (e.g. age groups), else automatic
      cross.bins = variable.suggestion.bins?.mode === 'custom' && variable.suggestion.bins.edges?.length ?
        JSON.parse(JSON.stringify(variable.suggestion.bins)) :
        {
          mode: 'auto',
          count: 5
        };
    }
    if (cross.scale === 'date') {
      cross.dateGroup = variable.suggestion.dateGroup || 'week';
    }
  }

  /**
   * Chart that can show the crossing (e.g. pie => bars)
   */
  private keepCrossChart(item: IBuilderItem): void {
    const charts: OutbreakDashboardChartType[] = this.chartsOf(item);
    if (item.chart.chart !== 'card' && charts.indexOf(item.chart.chart) < 0) {
      item.chart.chart = charts[0];
    }
  }

  /**
   * The crossing is removed when the kinds of the 2 variables can no longer be crossed
   */
  private keepValidCross(item: IBuilderItem): void {
    if (!item.chart.cross) {
      return;
    }
    const scales: OutbreakDashboardScale[] = this.crossScalesOfItem(item);
    if (!this.canCross(item) || !scales.length) {
      delete item.chart.cross;
      delete item.chart.crossMode;
    } else if (scales.indexOf(item.chart.cross.scale) < 0) {
      item.chart.cross.scale = scales[0];
      this.completeCross(item.chart.cross, this.crossVariableOf(item));
    }
    this.keepCrossChart(item);
  }

  /**
   * Kind of the 2nd variable
   */
  setCrossScale(item: IBuilderItem, scale: OutbreakDashboardScale): void {
    item.chart.cross.scale = scale;
    this.completeCross(item.chart.cross, this.crossVariableOf(item));
    this.crossEdgesText = (item.chart.cross.bins?.edges || []).join(', ');
    this.keepCrossChart(item);
    this.refreshPreview(false, item);
  }

  /**
   * How the 2nd variable is shown
   */
  setCrossMode(item: IBuilderItem, mode: OutbreakDashboardCrossMode): void {
    item.chart.crossMode = mode;
    this.refreshPreview(true, item);
  }

  /**
   * Grouping of the dates of the 2nd variable
   */
  setCrossDateGroup(item: IBuilderItem, group: string): void {
    item.chart.cross.dateGroup = group as any;
    this.refreshPreview(true, item);
  }

  /**
   * Ranges of the numbers of the 2nd variable: automatic (count) / chosen limits
   */
  setCrossBins(item: IBuilderItem, mode: 'auto' | 'custom', count?: number): void {
    if (mode === 'custom') {
      const edges: number[] = this.parseEdges(this.crossEdgesText);
      item.chart.cross.bins = {
        mode,
        edges: edges.length ? edges : (this.crossVariableOf(item)?.suggestion.bins?.edges || [])
      };
      if (!this.crossEdgesText) {
        this.crossEdgesText = item.chart.cross.bins.edges.join(', ');
      }
    } else {
      item.chart.cross.bins = count ? {
        mode,
        count
      } : {
        mode
      };
    }
    this.refreshPreview(true, item);
  }
  setCrossEdgesText(item: IBuilderItem, text: string): void {
    this.crossEdgesText = text;
    item.chart.cross.bins = {
      mode: 'custom',
      edges: this.parseEdges(text)
    };
    this.refreshPreview(true, item);
  }

  /**
   * Default title of the chart (crossing: "1st variable × 2nd variable")
   */
  defaultTitle(item: IBuilderItem): string {
    const title: string = this.t(item.variable.text) || item.variable.variable;
    const crossVariable: IOutbreakDashboardVariable = item.chart.cross ? this.crossVariableOf(item) : undefined;
    return crossVariable ? `${title} × ${this.t(crossVariable.text) || crossVariable.variable}` : title;
  }

  /**
   * Load the data of the preview (only when the data changes; the look changes right away)
   */
  refreshPreview(lookOnly: boolean = false, item?: IBuilderItem): void {
    // review of the whole dashboard: preview of the variable being adjusted
    if (this.mode === 'create') {
      if (item) {
        this.syncCards(item);
      }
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
    const key: string = OutbreakDashboardModel.dataKey(chart);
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
      .getStatistics(this.outbreakId, chart.source, chart.variable, chart.scale, this.filters || {}, chart.cross)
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
