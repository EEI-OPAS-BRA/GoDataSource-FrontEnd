import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges
} from '@angular/core';
import { v4 as uuid } from 'uuid';
import { areaSpline, bar, bb, donut, spline } from 'billboard.js';
import { Chart } from 'billboard.js/types/chart';
import * as d3 from 'd3';
import {
  IOutbreakDashboardCategory,
  IOutbreakDashboardChart,
  IOutbreakDashboardCrossSeries,
  IOutbreakDashboardSeries,
  IOutbreakDashboardStatistics,
  IOutbreakDashboardVariable,
  OutbreakDashboardChartSize,
  OutbreakDashboardModel
} from '../../../../core/models/outbreak-dashboard.model';
import { I18nService } from '../../../../core/services/helper/i18n.service';
import { LocalizationHelper } from '../../../../core/helperClasses/localization-helper';

/**
 * Card of a chart of the questionnaire dashboard
 */
@Component({
  selector: 'app-outbreak-dashboard-chart',
  templateUrl: './outbreak-dashboard-chart.component.html',
  styleUrls: ['./outbreak-dashboard-chart.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OutbreakDashboardChartComponent implements OnChanges, OnDestroy {
  // how long the bars / slices take to grow
  private static readonly ANIMATION_DURATION: number = 900;

  // chart
  @Input() chart: IOutbreakDashboardChart;
  @Input() variable: IOutbreakDashboardVariable;
  // 2nd variable (crossing)
  @Input() crossVariable: IOutbreakDashboardVariable;
  @Input() sourceLabel: string;
  @Input() statistics: IOutbreakDashboardStatistics;
  @Input() loading: boolean = false;
  @Input() failed: boolean = false;

  // position in the dashboard (entrance animation one after another)
  @Input() index: number = 0;

  // actions
  @Input() canModify: boolean = false;
  @Input() isFirst: boolean = false;
  @Input() isLast: boolean = false;
  @Output() edit = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();
  @Output() move = new EventEmitter<number>();
  @Output() changeSize = new EventEmitter<OutbreakDashboardChartSize>();

  // used by the template
  readonly chartId: string = `odchart${uuid()}`;
  readonly scaleIcons = OutbreakDashboardModel.SCALE_ICONS;
  series: IOutbreakDashboardSeries;
  // crossing: data & table (rows: categories of the axis, columns: categories of the colors)
  crossSeries: IOutbreakDashboardCrossSeries;
  crossTable: {
    rows: {
      label: string,
      total: number,
      cells: {
        count: number,
        percent: string
      }[]
    }[],
    totals: number[],
    total: number
  };
  showTable: boolean = false;
  title: string = '';

  // numbers shown in the header, counted up when the data arrives
  displayAnswered: number = 0;

  // chart instance
  private _chart: Chart;
  private _holder: HTMLElement;
  private _renderTimer: ReturnType<typeof setTimeout>;
  private _loadTimer: ReturnType<typeof setTimeout>;
  private _countTimer: ReturnType<typeof setInterval>;
  // slices of the donut hidden by the user (click in the list)
  private _hiddenSlices: Set<string> = new Set<string>();

  /**
   * Constructor
   */
  constructor(
    private i18nService: I18nService,
    private changeDetectorRef: ChangeDetectorRef
  ) {}

  /**
   * Changes
   */
  ngOnChanges(changes: SimpleChanges): void {
    // title (crossing: "1st variable × 2nd variable")
    const variableTitle: string = this.variable ? this.i18nService.instant(this.variable.text) : this.chart?.variable;
    this.title = this.chart?.title ||
      (this.isCross ? `${variableTitle} × ${this.crossVariableTitle}` : variableTitle);

    // data
    if (changes.statistics || changes.chart || changes.variable || changes.crossVariable) {
      this.buildSeries();
      this.scheduleRender();
    }
  }

  /**
   * Release
   */
  ngOnDestroy(): void {
    this.clearTimers();
    this.destroyChart();
  }

  /**
   * Percent for display
   */
  formatPercent(value: number): string {
    return `${OutbreakDashboardModel.formatNumber(value, 1)}%`;
  }

  /**
   * Number for display
   */
  formatNumber(value: number, decimals: number = 1): string {
    return OutbreakDashboardModel.formatNumber(value, decimals);
  }

  /**
   * Card (numbers in evidence) instead of a chart
   */
  get isCard(): boolean {
    return this.chart?.chart === 'card';
  }

  /**
   * Chart of 2 variables crossed
   */
  get isCross(): boolean {
    return !!this.chart?.cross && !this.isCard;
  }

  /**
   * Name of the 2nd variable
   */
  get crossVariableTitle(): string {
    return this.crossVariable ? this.i18nService.instant(this.crossVariable.text) : this.chart?.cross?.variable;
  }

  /**
   * Names of the variables of the table of a crossing (rows, columns)
   */
  get crossTitles(): {
    rows: string,
    columns: string
  } {
    const variableTitle: string = this.variable ? this.i18nService.instant(this.variable.text) : this.chart?.variable;
    return this.crossSeries?.swapped ? {
      rows: this.crossVariableTitle,
      columns: variableTitle
    } : {
      rows: variableTitle,
      columns: this.crossVariableTitle
    };
  }

  /**
   * Records counted in the chart (crossing: the ones with both answers)
   */
  get countedRecords(): number {
    return this.isCross ? (this.statistics?.cross?.answered || 0) : (this.statistics?.answered || 0);
  }

  /**
   * Widths that can be chosen (cards: small / half / full; charts: third / half / full)
   */
  get sizeOptions(): OutbreakDashboardChartSize[] {
    return OutbreakDashboardModel.sizesOf(this.chart);
  }

  /**
   * Current width (charts without one: half)
   */
  get currentSize(): OutbreakDashboardChartSize {
    return OutbreakDashboardModel.sizeOf(this.chart);
  }

  /**
   * There is something to draw
   */
  get hasData(): boolean {
    if (this.isCross) {
      return !!this.crossSeries?.groups.some((group) => group.count > 0);
    }
    return !!this.series?.categories?.some((category) => category.count > 0);
  }

  /**
   * The question is no longer in the questionnaire
   */
  get variableMissing(): boolean {
    return !!this.statistics?.variableNotFound ||
      !!this.statistics?.cross?.variableNotFound ||
      (!this.loading && !!this.statistics && (!this.variable || (this.isCross && !this.crossVariable)));
  }

  /**
   * Name of the variable that is no longer in the questionnaire
   */
  get missingVariableName(): string {
    const crossMissing: boolean = this.isCross &&
      !this.statistics?.variableNotFound &&
      !!this.variable &&
      (!!this.statistics?.cross?.variableNotFound || !this.crossVariable);
    return crossMissing ? this.chart.cross.variable : this.chart?.variable;
  }

  /**
   * Height of the chart
   */
  get chartHeight(): number {
    // crossing: a box per answer / room for the legend
    if (this.isCross) {
      const groups: number = this.crossSeries?.groups.length || 0;
      if (this.isBoxplot) {
        return Math.max(200, groups * 46 + 70);
      }
      if (this.isHorizontal) {
        return Math.max(260, Math.min(760, (this.crossSeries?.axis.length || 0) * 32 + 90));
      }
      return 330;
    }
    if (this.isBoxplot) {
      return 230;
    }
    if (this.isHorizontal) {
      return Math.max(240, Math.min(720, (this.series?.categories?.length || 0) * 30 + 50));
    }
    return this.chart?.chart === 'pie' ? 190 : 300;
  }

  /**
   * Answers of the donut, listed under it (color, count & percent)
   */
  get pieItems(): {
    label: string,
    color: string,
    count: number,
    percent: string,
    hidden: boolean
  }[] {
    if (this.chart?.chart !== 'pie' || !this.series) {
      return [];
    }
    const categories = this.series.categories;
    return categories
      .map((category, index) => ({
        label: category.label,
        color: this.colorOf(index, categories.length),
        count: category.count,
        percent: this.formatPercent(category.percent),
        hidden: this._hiddenSlices.has(category.label)
      }))
      .filter((item) => item.count > 0);
  }

  /**
   * Highlight a slice of the donut (hover in the list) / show all of them again
   */
  focusSlice(label?: string): void {
    if (!this._chart) {
      return;
    }
    if (label) {
      this._chart.focus(label);
    } else {
      this._chart.revert();
    }
  }

  /**
   * Hide / show a slice of the donut (click in the list)
   */
  toggleSlice(label: string): void {
    if (!this._chart) {
      return;
    }
    if (this._hiddenSlices.has(label)) {
      this._hiddenSlices.delete(label);
      this._chart.show(label);
    } else {
      this._hiddenSlices.add(label);
      this._chart.hide(label);
    }
  }

  /**
   * Boxplot (numbers)
   */
  get isBoxplot(): boolean {
    return this.chart?.chart === 'boxplot';
  }

  /**
   * Horizontal bars
   * - direction chosen by the user
   * - automatic: categories with long labels / many categories
   */
  get isHorizontal(): boolean {
    if (
      !this.series ||
      this.chart.chart !== 'bar'
    ) {
      return false;
    }
    if (this.chart.orientation) {
      return this.chart.orientation === 'horizontal';
    }

    // crossing: the categories of the axis
    const axisScale: string = this.crossSeries?.swapped ? this.chart.cross.scale : this.chart.scale;
    if (['nominal', 'ordinal', 'text'].indexOf(axisScale) < 0) {
      return false;
    }
    const categories: IOutbreakDashboardCategory[] = this.isCross ? (this.crossSeries?.axis || []) : this.series.categories;
    const longest: number = categories.reduce((max, category) => Math.max(max, (category.label || '').length), 0);
    return categories.length > 6 || longest > 14;
  }

  /**
   * Download the table as CSV (opens in spreadsheets)
   */
  exportCsv(): void {
    const lines: string[] = this.csvLines();
    if (!lines.length) {
      return;
    }
    const blob = new Blob([`﻿${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8'
    });
    this.download(URL.createObjectURL(blob), `${this.fileName()}.csv`, true);
  }

  /**
   * Title line of the chart in a CSV file
   */
  csvTitle(): string {
    return this.csvEscape(`${this.title} (${this.i18nService.instant(this.sourceLabel)})`);
  }

  /**
   * Escape a CSV value
   */
  private csvEscape(value: string | number): string {
    const text: string = value === null || value === undefined ? '' : String(value);
    return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  /**
   * Lines of the table as CSV (answer; count; percent)
   */
  csvLines(): string[] {
    if (!this.series || !this.statistics) {
      return [];
    }
    const escape = (value: string | number) => this.csvEscape(value);

    // crossing: the table of the counts, then the percents of each row
    if (this.isCross) {
      if (!this.crossTable) {
        return [];
      }
      const totalText: string = this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_CROSS_TOTAL');
      const header: string = [
        `${this.crossTitles.rows} / ${this.crossTitles.columns}`,
        ...this.crossSeries.groups.map((group) => group.label),
        totalText
      ].map(escape).join(';');
      const crossLines: string[] = [header];
      this.crossTable.rows.forEach((row) => {
        crossLines.push([row.label, ...row.cells.map((cell) => cell.count), row.total].map(escape).join(';'));
      });
      crossLines.push([totalText, ...this.crossTable.totals, this.crossTable.total].map(escape).join(';'));
      crossLines.push('');
      crossLines.push(escape(this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_CROSS_ROW_PERCENT')));
      crossLines.push(header);
      this.crossTable.rows.forEach((row) => {
        crossLines.push([
          row.label,
          ...row.cells.map((cell) => OutbreakDashboardModel.formatNumber(row.total ? (cell.count * 100) / row.total : 0, 2)),
          100
        ].map(escape).join(';'));
      });
      return crossLines;
    }

    const lines: string[] = [
      [
        this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_TABLE_ANSWER'),
        this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_TABLE_COUNT'),
        this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_TABLE_PERCENT')
      ].map(escape).join(';')
    ];
    this.series.categories.forEach((category) => {
      lines.push([
        category.label,
        category.count,
        OutbreakDashboardModel.formatNumber(category.percent, 2)
      ].map(escape).join(';'));
    });
    lines.push([
      this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_TABLE_NO_ANSWER'),
      this.statistics.missing,
      ''
    ].map(escape).join(';'));
    return lines;
  }

  /**
   * Download the chart as an image
   */
  exportImage(): void {
    // boxplot: drawn by hand (svg => png)
    const svg: SVGSVGElement = this.isBoxplot && this._holder ? this._holder.querySelector('svg') : null;
    if (svg) {
      this.exportSvg(svg);
      return;
    }
    if (!this._chart) {
      return;
    }
    this._chart.export({
      mimeType: 'image/png',
      preserveFontStyle: true
    } as any, (dataUrl: string) => {
      this.download(dataUrl, `${this.fileName()}.png`, false);
    });
  }

  /**
   * Download a chart drawn as svg as an image (white background, the size it has on the page x2)
   */
  private exportSvg(svg: SVGSVGElement): void {
    const width: number = svg.viewBox.baseVal.width || svg.clientWidth;
    const height: number = svg.viewBox.baseVal.height || svg.clientHeight;
    const copy: SVGSVGElement = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', String(width));
    copy.setAttribute('height', String(height));
    copy.style.fontFamily = getComputedStyle(svg).fontFamily;
    const url: string = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], {
      type: 'image/svg+xml;charset=utf-8'
    }));
    const image = new Image();
    image.onload = () => {
      const canvas: HTMLCanvasElement = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const context: CanvasRenderingContext2D = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.scale(2, 2);
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      this.download(canvas.toDataURL('image/png'), `${this.fileName()}.png`, false);
    };
    image.src = url;
  }

  /**
   * Show / hide the table
   */
  toggleTable(): void {
    this.showTable = !this.showTable;
    this.changeDetectorRef.markForCheck();
  }

  /**
   * File name of the exports
   */
  private fileName(): string {
    return (this.title || this.chart.variable)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w-]+/g, '_')
      .replace(/_+/g, '_')
      .substring(0, 80);
  }

  /**
   * Download a file
   */
  private download(url: string, name: string, revoke: boolean): void {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (revoke) {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  /**
   * Data of the chart
   */
  private buildSeries(): void {
    this.crossSeries = null;
    this.crossTable = null;
    if (!this.statistics || this.statistics.variableNotFound || !this.chart) {
      this.series = null;
      return;
    }

    const translate = (token: string) => token ? this.i18nService.instant(token) : '';
    const texts = {
      upTo: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_UP_TO'),
      between: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_BETWEEN'),
      orMore: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_OR_MORE'),
      others: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_TEXT_OTHERS'),
      othersGroup: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_CROSS_OTHERS'),
      dateFormat: LocalizationHelper.getDateDisplayFormat()
    };
    this.series = OutbreakDashboardModel.buildSeries(
      this.chart,
      this.variable,
      this.statistics,
      translate,
      texts
    );

    // crossing
    if (this.isCross) {
      this.crossSeries = OutbreakDashboardModel.buildCrossSeries(
        this.chart,
        this.variable,
        this.crossVariable,
        this.statistics,
        translate,
        texts
      );
      this.buildCrossTable();
    }

    // count up the number of answers
    this.countUp(this.countedRecords);
  }

  /**
   * Table of a crossing (rows without answers are left out)
   */
  private buildCrossTable(): void {
    const cross: IOutbreakDashboardCrossSeries = this.crossSeries;
    if (!cross) {
      return;
    }
    const rows = cross.axis
      .map((category) => {
        const counts: number[] = cross.groups.map((group) => cross.counts[category.key]?.[group.key] || 0);
        const total: number = counts.reduce((sum, count) => sum + count, 0);
        return {
          label: category.label,
          total,
          cells: counts.map((count) => ({
            count,
            percent: this.formatPercent(total ? (count * 100) / total : 0)
          }))
        };
      })
      .filter((row) => row.total > 0);
    const totals: number[] = cross.groups.map((_group, index) => rows.reduce((sum, row) => sum + row.cells[index].count, 0));
    this.crossTable = {
      rows,
      totals,
      total: totals.reduce((sum, count) => sum + count, 0)
    };
  }

  /**
   * Count up a number in the header
   */
  private countUp(target: number): void {
    if (this._countTimer) {
      clearInterval(this._countTimer);
      this._countTimer = undefined;
    }
    const steps: number = 20;
    let step: number = 0;
    const start: number = 0;
    this._countTimer = setInterval(() => {
      step++;
      const progress: number = 1 - Math.pow(1 - step / steps, 3);
      this.displayAnswered = Math.round(start + (target - start) * progress);
      this.changeDetectorRef.markForCheck();
      if (step >= steps) {
        clearInterval(this._countTimer);
        this._countTimer = undefined;
        this.displayAnswered = target;
      }
    }, 35);
  }

  /**
   * Render after the view shows the container
   */
  private scheduleRender(): void {
    if (this._renderTimer) {
      clearTimeout(this._renderTimer);
    }
    this._renderTimer = setTimeout(() => {
      this._renderTimer = undefined;
      this.render();
    }, 30 + this.index * 70);
  }

  /**
   * Stop the timers
   */
  private clearTimers(): void {
    if (this._renderTimer) {
      clearTimeout(this._renderTimer);
      this._renderTimer = undefined;
    }
    if (this._loadTimer) {
      clearTimeout(this._loadTimer);
      this._loadTimer = undefined;
    }
    if (this._countTimer) {
      clearInterval(this._countTimer);
      this._countTimer = undefined;
    }
  }

  /**
   * Destroy the chart
   */
  private destroyChart(): void {
    // boxplot: only its svg
    if (!this._chart) {
      this._holder?.remove();
      this._holder = null;
      return;
    }

    // billboard.js fails if a chart is destroyed while it is animating:
    // the old chart is hidden right away (it has its own holder) & destroyed after its animation
    const chart: Chart = this._chart;
    const holder: HTMLElement = this._holder;
    this._chart = null;
    this._holder = null;
    if (holder) {
      holder.style.display = 'none';
    }
    setTimeout(() => {
      try {
        chart.destroy();
      } catch (e) {
        // already gone
      }
      holder?.remove();
    }, OutbreakDashboardChartComponent.ANIMATION_DURATION + 300);
  }

  /**
   * New element where a chart is drawn (one per drawing, see destroyChart)
   */
  private newHolder(): HTMLElement {
    const holder: HTMLElement = document.createElement('div');
    document.getElementById(this.chartId).appendChild(holder);
    this._holder = holder;
    return holder;
  }

  /**
   * Boxplot of the numbers (drawn with d3: the box goes from Q1 to Q3, the line inside is the median,
   * the whiskers reach the farthest values up to 1.5 x IQR, the dots are the values beyond them, the diamond is the mean)
   */
  private renderBoxplot(): void {
    const numbers = this.series.numbers;
    if (!numbers) {
      return;
    }

    // size
    const holder: HTMLElement = this.newHolder();
    const width: number = Math.max(document.getElementById(this.chartId).clientWidth || 600, 280);
    const height: number = this.chartHeight;
    const margin = {
      top: 58,
      right: 28,
      bottom: 52,
      left: 28
    };
    const center: number = margin.top + (height - margin.top - margin.bottom) / 2;
    const boxHeight: number = Math.min(64, height - margin.top - margin.bottom);
    const duration: number = OutbreakDashboardChartComponent.ANIMATION_DURATION;
    const color: string = OutbreakDashboardModel.PALETTE[0];
    const format = (value: number): string => OutbreakDashboardModel.formatNumber(value, 2);

    // scale (a single value: room around it)
    let low: number = numbers.min;
    let high: number = numbers.max;
    if (low === high) {
      low -= 1;
      high += 1;
    }
    const x = d3.scaleLinear()
      .domain([low, high])
      .nice()
      .range([margin.left, width - margin.right]);

    // drawing (scales with the card)
    const svg = d3.select(holder)
      .append('svg')
      .attr('class', 'gd-od-boxplot')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('height', height)
      .attr('preserveAspectRatio', 'xMidYMid meet');

    // axis & grid
    const ticks: number = Math.max(2, Math.floor((width - margin.left - margin.right) / 90));
    svg.append('g')
      .attr('class', 'gd-od-boxplot-grid')
      .attr('transform', `translate(0, ${height - margin.bottom})`)
      .call(
        d3.axisBottom(x)
          .ticks(ticks)
          .tickSize(-(height - margin.top - margin.bottom + 16))
          .tickFormat((value) => format(Number(value)))
      );
    svg.select('.gd-od-boxplot-grid .domain').remove();
    svg.selectAll('.gd-od-boxplot-grid line')
      .attr('stroke', '#DCE5E6')
      .attr('stroke-dasharray', '3 4');
    svg.selectAll('.gd-od-boxplot-grid text')
      .attr('fill', '#557079')
      .attr('font-size', 11);

    // everything grows from the median
    const from = (): number => x(numbers.median);
    const tooltip = (text: string) => (selection) => selection.append('title').text(text);

    // whiskers
    const whiskers = svg.append('g')
      .attr('class', 'gd-od-boxplot-whiskers')
      .attr('stroke', color)
      .attr('stroke-width', 2);
    [
      [numbers.whiskerLow, numbers.q1],
      [numbers.q3, numbers.whiskerHigh]
    ].forEach(([start, end]) => {
      whiskers.append('line')
        .attr('x1', from())
        .attr('x2', from())
        .attr('y1', center)
        .attr('y2', center)
        .transition()
        .duration(duration)
        .attr('x1', x(start))
        .attr('x2', x(end));
    });
    [numbers.whiskerLow, numbers.whiskerHigh].forEach((value) => {
      whiskers.append('line')
        .attr('x1', from())
        .attr('x2', from())
        .attr('y1', center - boxHeight / 4)
        .attr('y2', center + boxHeight / 4)
        .call(tooltip(format(value)))
        .transition()
        .duration(duration)
        .attr('x1', x(value))
        .attr('x2', x(value));
    });

    // box (Q1 => Q3)
    svg.append('rect')
      .attr('class', 'gd-od-boxplot-box')
      .attr('x', from())
      .attr('width', 0)
      .attr('y', center - boxHeight / 2)
      .attr('height', boxHeight)
      .attr('rx', 6)
      .attr('fill', this.withAlpha(color, 0.18))
      .attr('stroke', color)
      .attr('stroke-width', 2)
      .call(tooltip(`Q1 ${format(numbers.q1)} · Q3 ${format(numbers.q3)}`))
      .transition()
      .duration(duration)
      .attr('x', x(numbers.q1))
      .attr('width', Math.max(x(numbers.q3) - x(numbers.q1), 1));

    // median
    svg.append('line')
      .attr('class', 'gd-od-boxplot-median')
      .attr('x1', x(numbers.median))
      .attr('x2', x(numbers.median))
      .attr('y1', center - boxHeight / 2)
      .attr('y2', center + boxHeight / 2)
      .attr('stroke', color)
      .attr('stroke-width', 3.5)
      .call(tooltip(`${this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BOXPLOT_MEDIAN')} ${format(numbers.median)}`));

    // mean
    const diamond: number = 7;
    svg.append('path')
      .attr('class', 'gd-od-boxplot-mean')
      .attr('d', `M0,${-diamond} L${diamond},0 L0,${diamond} L${-diamond},0 Z`)
      .attr('transform', `translate(${x(numbers.median)}, ${center})`)
      .attr('fill', '#ffffff')
      .attr('stroke', color)
      .attr('stroke-width', 2)
      .style('opacity', 0)
      .call(tooltip(`${this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BOXPLOT_MEAN')} ${format(numbers.mean)}`))
      .transition()
      .duration(duration)
      .attr('transform', `translate(${x(numbers.mean)}, ${center})`)
      .style('opacity', 1);

    // values beyond the whiskers (bigger when repeated)
    svg.append('g')
      .attr('class', 'gd-od-boxplot-outliers')
      .selectAll('circle')
      .data(numbers.outliers)
      .enter()
      .append('circle')
      .attr('cx', (item) => x(item.value))
      .attr('cy', center)
      .attr('r', 0)
      .attr('fill', this.withAlpha(color, 0.35))
      .attr('stroke', color)
      .attr('stroke-width', 1.5)
      .call((selection) => selection.append('title').text((item) => `${format(item.value)} (${item.count})`))
      .transition()
      .delay(duration * 0.6)
      .duration(duration * 0.5)
      .attr('r', (item) => 3.5 + Math.min(4, Math.log2(item.count)));

    // values above the box (a second row when they would overlap)
    const labels: {
      value: number,
      text: string,
      strong?: boolean
    }[] = [{
      value: numbers.whiskerLow,
      text: format(numbers.whiskerLow)
    }, {
      value: numbers.q1,
      text: `Q1 ${format(numbers.q1)}`
    }, {
      value: numbers.median,
      text: `${this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BOXPLOT_MEDIAN')} ${format(numbers.median)}`,
      strong: true
    }, {
      value: numbers.q3,
      text: `Q3 ${format(numbers.q3)}`
    }, {
      value: numbers.whiskerHigh,
      text: format(numbers.whiskerHigh)
    }];
    const rows: number[] = [];
    const labelGroup = svg.append('g')
      .attr('class', 'gd-od-boxplot-labels')
      .attr('font-size', 11.5)
      .attr('fill', '#354C55');
    labels.forEach((label, index) => {
      // the same value as the previous label: not repeated
      if (index > 0 && label.value === labels[index - 1].value && !label.strong) {
        return;
      }
      // first row where the label fits after the previous one (half width ~ 3.4px per letter)
      const halfWidth: number = label.text.length * 3.4;
      const position: number = Math.min(Math.max(x(label.value), margin.left + halfWidth), width - margin.right - halfWidth);
      const free: number = rows.findIndex((end) => position - halfWidth - 8 > end);
      const row: number = free > -1 ? free : rows.length;
      rows[row] = position + halfWidth;
      labelGroup.append('text')
        .attr('x', position)
        .attr('y', center - boxHeight / 2 - 10 - row * 16)
        .attr('text-anchor', 'middle')
        .attr('font-weight', label.strong ? 700 : null)
        .attr('fill', label.strong ? color : null)
        .style('opacity', 0)
        .text(label.text)
        .transition()
        .delay(duration * 0.5)
        .duration(duration * 0.5)
        .style('opacity', 1);
    });

    // legend under the axis
    const legend: string[] = [
      `◆ ${this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BOXPLOT_MEAN')} ${format(numbers.mean)}`,
      `n = ${numbers.n}`
    ];
    if (numbers.outliers.length) {
      legend.push(`○ ${this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BOXPLOT_OUTLIERS', {
        count: numbers.outliers.reduce((sum, item) => sum + item.count, 0)
      })}`);
    }
    svg.append('text')
      .attr('class', 'gd-od-boxplot-legend')
      .attr('x', width / 2)
      .attr('y', height - 10)
      .attr('text-anchor', 'middle')
      .attr('font-size', 11.5)
      .attr('fill', '#506773')
      .text(legend.join('   ·   '));
  }

  /**
   * Chart of a crossing: a color for each answer of the 2nd variable (stacked / side by side / 100% bars, or a line each)
   */
  private renderCross(): void {
    const cross: IOutbreakDashboardCrossSeries = this.crossSeries;
    const line: boolean = this.chart.chart === 'line';
    const mode: string = line ? 'grouped' : (this.chart.crossMode || 'stacked');
    const percentMode: boolean = mode === 'percent';
    const horizontal: boolean = this.isHorizontal;
    const groups: IOutbreakDashboardCategory[] = cross.groups;
    const axis: IOutbreakDashboardCategory[] = cross.axis;
    const countOf = (axisIndex: number, groupIndex: number): number => cross.counts[axis[axisIndex].key]?.[groups[groupIndex].key] || 0;
    const totals: number[] = axis.map((_category, axisIndex) => groups.reduce((sum, _group, groupIndex) => sum + countOf(axisIndex, groupIndex), 0));
    const percentOf = (axisIndex: number, groupIndex: number): number => totals[axisIndex] ? (countOf(axisIndex, groupIndex) * 100) / totals[axisIndex] : 0;

    // a series per answer of the 2nd variable (ids: the labels can repeat)
    const ids: string[] = groups.map((_group, index) => `g${index}`);
    const names: {
      [id: string]: string
    } = {};
    const colors: {
      [id: string]: string
    } = {};
    groups.forEach((group, index) => {
      names[ids[index]] = group.label;
      colors[ids[index]] = this.crossColorOf(index, groups.length);
    });
    const columns: any[] = ids.map((id, groupIndex) => [
      id,
      ...axis.map((_category, axisIndex) => percentMode ? percentOf(axisIndex, groupIndex) : countOf(axisIndex, groupIndex))
    ]);

    // highest bar / point (stacked: the sum)
    const highest: number = percentMode ? 100 : Math.max(1, ...(mode === 'stacked' ?
      totals :
      columns.map((column) => Math.max(...column.slice(1)))));

    this._chart = bb.generate({
      bindto: this.newHolder(),
      size: {
        height: this.chartHeight
      },
      // horizontal bars: room for the last label of the axis (e.g. 100%)
      padding: horizontal ? {
        right: 24
      } : undefined,
      data: {
        x: 'x',
        columns: [
          ['x', ...axis.map((category) => category.label)],
          ...columns.map((column) => [column[0], ...column.slice(1).map(() => 0)])
        ],
        type: line ? spline() : bar(),
        names,
        colors,
        groups: !line && mode !== 'grouped' ? [ids] : undefined,
        order: null
      },
      bar: {
        width: {
          ratio: mode === 'grouped' ? 0.8 : (this.chart.chart === 'histogram' ? 0.95 : 0.65)
        }
        // no rounded corners: short bars side by side would look like pills
      } as any,
      point: {
        r: axis.length > 40 ? 0 : 3,
        focus: {
          expand: {
            r: 5
          }
        }
      },
      axis: {
        rotated: horizontal,
        x: {
          type: 'category',
          tick: {
            multiline: !horizontal,
            culling: horizontal ? false : {
              max: line ? 10 : 14
            },
            width: horizontal ? 170 : undefined
          } as any
        },
        y: {
          min: 0,
          max: percentMode ? 100 : highest * 1.08,
          padding: {
            bottom: 0,
            top: 0
          },
          tick: {
            format: (value: number) => percentMode ?
              `${Math.round(value)}%` :
              (Number.isInteger(value) ? `${value}` : '')
          }
        }
      },
      grid: {
        y: {
          show: true
        }
      },
      legend: {
        show: true,
        position: 'bottom'
      },
      tooltip: {
        // count & percent of the bar (point)
        format: {
          value: (_value: number, _ratio: number, id: string, index: number) => {
            const groupIndex: number = ids.indexOf(id);
            return groupIndex < 0 ? '' : `${countOf(index, groupIndex)} (${this.formatPercent(percentOf(index, groupIndex))})`;
          }
        }
      },
      transition: {
        duration: OutbreakDashboardChartComponent.ANIMATION_DURATION
      }
    });
    this.loadLater(columns);
  }

  /**
   * Boxplots of a crossing: the numbers of the 1st variable for each answer of the 2nd one (a row each, the same scale)
   */
  private renderCrossBoxplot(): void {
    const cross: IOutbreakDashboardCrossSeries = this.crossSeries;
    const rows = cross.groups
      .map((group, index) => ({
        label: group.label,
        color: this.crossColorOf(index, cross.groups.length),
        numbers: cross.numbers?.[group.key]
      }))
      .filter((row) => !!row.numbers);
    if (!rows.length) {
      return;
    }

    // size & scales
    const holder: HTMLElement = this.newHolder();
    const width: number = Math.max(document.getElementById(this.chartId).clientWidth || 600, 280);
    const height: number = this.chartHeight;
    const longest: number = rows.reduce((max, row) => Math.max(max, row.label.length), 0);
    const margin = {
      top: 16,
      right: 24,
      bottom: 34,
      left: Math.min(170, Math.max(70, longest * 6.6 + 16))
    };
    const duration: number = OutbreakDashboardChartComponent.ANIMATION_DURATION;
    const format = (value: number): string => OutbreakDashboardModel.formatNumber(value, 2);
    let low: number = Math.min(...rows.map((row) => row.numbers.min));
    let high: number = Math.max(...rows.map((row) => row.numbers.max));
    if (low === high) {
      low -= 1;
      high += 1;
    }
    const x = d3.scaleLinear()
      .domain([low, high])
      .nice()
      .range([margin.left, width - margin.right]);
    const y = d3.scaleBand()
      .domain(rows.map((_row, index) => String(index)))
      .range([margin.top, height - margin.bottom])
      .padding(0.32);
    const boxHeight: number = Math.min(30, y.bandwidth());

    const svg = d3.select(holder)
      .append('svg')
      .attr('class', 'gd-od-boxplot')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('height', height)
      .attr('preserveAspectRatio', 'xMidYMid meet');

    // axis & grid
    const ticks: number = Math.max(2, Math.floor((width - margin.left - margin.right) / 90));
    svg.append('g')
      .attr('class', 'gd-od-boxplot-grid')
      .attr('transform', `translate(0, ${height - margin.bottom})`)
      .call(
        d3.axisBottom(x)
          .ticks(ticks)
          .tickSize(-(height - margin.top - margin.bottom))
          .tickFormat((value) => format(Number(value)))
      );
    svg.select('.gd-od-boxplot-grid .domain').remove();
    svg.selectAll('.gd-od-boxplot-grid line')
      .attr('stroke', '#DCE5E6')
      .attr('stroke-dasharray', '3 4');
    svg.selectAll('.gd-od-boxplot-grid text')
      .attr('fill', '#557079')
      .attr('font-size', 11);

    const median = this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BOXPLOT_MEDIAN');
    const mean = this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BOXPLOT_MEAN');
    rows.forEach((row, index) => {
      const numbers = row.numbers;
      const center: number = y(String(index)) + y.bandwidth() / 2;
      const group = svg.append('g')
        .attr('stroke', row.color)
        .attr('stroke-width', 2);
      group.append('title').text(`${row.label} · n = ${numbers.n}\n${median} ${format(numbers.median)} · ${mean} ${format(numbers.mean)}\nQ1 ${format(numbers.q1)} · Q3 ${format(numbers.q3)}\n${format(numbers.min)} – ${format(numbers.max)}`);

      // name of the answer
      svg.append('text')
        .attr('x', margin.left - 10)
        .attr('y', center)
        .attr('dy', '0.35em')
        .attr('text-anchor', 'end')
        .attr('font-size', 11.5)
        .attr('fill', '#354C55')
        .text(row.label.length > 26 ? `${row.label.substring(0, 25)}…` : row.label)
        .append('title')
        .text(row.label);

      // whiskers, box (Q1 => Q3), median & mean (they grow from the median)
      [[numbers.whiskerLow, numbers.q1], [numbers.q3, numbers.whiskerHigh]].forEach(([start, end]) => {
        group.append('line')
          .attr('x1', x(numbers.median))
          .attr('x2', x(numbers.median))
          .attr('y1', center)
          .attr('y2', center)
          .transition()
          .duration(duration)
          .attr('x1', x(start))
          .attr('x2', x(end));
      });
      [numbers.whiskerLow, numbers.whiskerHigh].forEach((value) => {
        group.append('line')
          .attr('x1', x(value))
          .attr('x2', x(value))
          .attr('y1', center - boxHeight / 4)
          .attr('y2', center + boxHeight / 4);
      });
      group.append('rect')
        .attr('x', x(numbers.median))
        .attr('width', 0)
        .attr('y', center - boxHeight / 2)
        .attr('height', boxHeight)
        .attr('rx', 5)
        .attr('fill', this.withAlpha(row.color, 0.18))
        .transition()
        .duration(duration)
        .attr('x', x(numbers.q1))
        .attr('width', Math.max(x(numbers.q3) - x(numbers.q1), 1));
      group.append('line')
        .attr('x1', x(numbers.median))
        .attr('x2', x(numbers.median))
        .attr('y1', center - boxHeight / 2)
        .attr('y2', center + boxHeight / 2)
        .attr('stroke-width', 3.5);
      const diamond: number = 5.5;
      group.append('path')
        .attr('d', `M0,${-diamond} L${diamond},0 L0,${diamond} L${-diamond},0 Z`)
        .attr('transform', `translate(${x(numbers.mean)}, ${center})`)
        .attr('fill', '#ffffff')
        .style('opacity', 0)
        .transition()
        .delay(duration * 0.5)
        .duration(duration * 0.5)
        .style('opacity', 1);

      // values beyond the whiskers
      numbers.outliers.forEach((item) => {
        group.append('circle')
          .attr('cx', x(item.value))
          .attr('cy', center)
          .attr('r', 3 + Math.min(3, Math.log2(item.count)))
          .attr('fill', this.withAlpha(row.color, 0.35))
          .attr('stroke-width', 1.2);
      });
    });
  }

  /**
   * Color of an answer of the 2nd variable (crossing): ordered answers & ranges from light to strong, else a color each
   */
  private crossColorOf(index: number, total: number): string {
    const palette: string[] = OutbreakDashboardModel.PALETTE;
    const scale: string = this.crossSeries?.swapped ? this.chart.scale : this.chart.cross?.scale;
    if (['ordinal', 'discrete', 'continuous'].indexOf(scale) > -1 && total > 1) {
      return this.withAlpha(palette[0], 0.3 + (0.7 * index) / (total - 1));
    }
    return palette[index % palette.length];
  }

  /**
   * Color of a category
   */
  private colorOf(index: number, total: number): string {
    const palette: string[] = OutbreakDashboardModel.PALETTE;

    // ordered categories: one color, from light to strong
    if (this.chart.scale === 'ordinal') {
      const alpha: number = total > 1 ? 0.35 + (0.65 * index) / (total - 1) : 1;
      return this.withAlpha(palette[0], alpha);
    }

    // numbers / dates: one color
    if (['discrete', 'continuous', 'date', 'text'].indexOf(this.chart.scale) > -1) {
      return palette[0];
    }

    // categories: a color each (one color when there are too many)
    return total <= palette.length ? palette[index % palette.length] : palette[0];
  }

  /**
   * Color with transparency (hex => rgba)
   */
  private withAlpha(hex: string, alpha: number): string {
    const channel = (start: number) => parseInt(hex.substring(start, start + 2), 16);
    return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${alpha.toFixed(2)})`;
  }

  /**
   * Draw the chart (it starts empty & grows to the data)
   */
  private render(): void {
    this.destroyChart();
    if (this.isCard || !this.hasData || !document.getElementById(this.chartId)) {
      return;
    }

    const categories: IOutbreakDashboardCategory[] = this.series.categories;
    const total: number = categories.length;
    const percentOf = (index: number): string => this.formatPercent(categories[index]?.percent || 0);

    // crossing of 2 variables
    if (this.isCross) {
      if (this.isBoxplot) {
        this.renderCrossBoxplot();
      } else {
        this.renderCross();
      }
      return;
    }

    // boxplot
    if (this.isBoxplot) {
      this.renderBoxplot();
      return;
    }

    // pie
    if (this.chart.chart === 'pie') {
      // a new donut: every slice shown
      this._hiddenSlices.clear();
      const columns: any[] = categories
        .filter((category) => category.count > 0)
        .map((category) => [category.label, category.count]);
      const colors: {
        [label: string]: string
      } = {};
      categories.forEach((category, index) => {
        colors[category.label] = this.colorOf(index, total);
      });
      this._chart = bb.generate({
        bindto: this.newHolder(),
        size: {
          height: this.chartHeight
        },
        data: {
          columns: columns.map((column) => [column[0], 0]),
          type: donut(),
          colors
        },
        donut: {
          // total in the middle, a thin ring (the answers are listed under it)
          title: `${this.statistics.answered}\n${this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_KPI_ANSWERED')}`,
          width: 22,
          padAngle: 0.01,
          label: {
            show: false
          }
        },
        legend: {
          show: false
        },
        tooltip: {
          format: {
            value: (value: number, ratio: number) => `${value} (${this.formatPercent(ratio * 100)})`
          }
        },
        transition: {
          duration: OutbreakDashboardChartComponent.ANIMATION_DURATION
        }
      });
      this.loadLater(columns);
      return;
    }

    // line over time
    const counts: number[] = categories.map((category) => category.count);
    const labels: string[] = categories.map((category) => category.label);
    const label: string = this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_TABLE_COUNT');
    if (this.chart.chart === 'line') {
      this._chart = bb.generate({
        bindto: this.newHolder(),
        size: {
          height: this.chartHeight
        },
        data: {
          x: 'x',
          columns: [
            ['x', ...labels],
            [label, ...counts.map(() => 0)]
          ],
          type: areaSpline(),
          colors: {
            [label]: OutbreakDashboardModel.PALETTE[0]
          }
        },
        area: {
          // transparent fill (see the styles of .bb-area)
          linearGradient: false
        },
        point: {
          r: total > 40 ? 0 : 3.5,
          focus: {
            expand: {
              r: 5
            }
          }
        },
        axis: {
          x: {
            type: 'category',
            tick: {
              culling: {
                max: 10
              },
              multiline: false
            }
          },
          y: {
            min: 0,
            padding: {
              bottom: 0
            },
            tick: {
              format: (value: number) => Number.isInteger(value) ? `${value}` : ''
            }
          }
        },
        grid: {
          y: {
            show: true
          }
        },
        legend: {
          show: false
        },
        tooltip: {
          format: {
            value: (value: number, _ratio: number, _id: string, index: number) => `${value} (${percentOf(index)})`
          }
        },
        transition: {
          duration: OutbreakDashboardChartComponent.ANIMATION_DURATION
        }
      });
      this.loadLater([[label, ...counts]]);
      return;
    }

    // bars (categories, numbers, ranges)
    const horizontal: boolean = this.isHorizontal;
    const histogram: boolean = this.chart.chart === 'histogram';
    this._chart = bb.generate({
      bindto: this.newHolder(),
      size: {
        height: this.chartHeight
      },
      data: {
        x: 'x',
        columns: [
          ['x', ...labels],
          [label, ...counts.map(() => 0)]
        ],
        type: bar(),
        color: (_color: string, data: any) => this.colorOf(data && data.index !== undefined ? data.index : 0, total),
        labels: {
          format: (value: number, _id: string, index: number) => value ? (total <= 15 ? `${value} · ${percentOf(index)}` : `${value}`) : ''
        } as any
      },
      bar: {
        width: {
          ratio: histogram ? 0.97 : (horizontal ? 0.7 : 0.6)
        },
        radius: histogram ? undefined : {
          ratio: 0.12
        }
      } as any,
      axis: {
        rotated: horizontal,
        x: {
          type: 'category',
          tick: {
            multiline: !horizontal,
            culling: horizontal ? false : {
              max: 14
            },
            width: horizontal ? 170 : undefined
          } as any
        },
        y: {
          min: 0,
          // room for the labels of the bars (count · percent)
          max: Math.max(...counts, 1) * (horizontal ? 1.3 : 1.15),
          padding: {
            bottom: 0,
            top: 0
          },
          tick: {
            format: (value: number) => Number.isInteger(value) ? `${value}` : ''
          }
        }
      },
      grid: {
        y: {
          show: true
        }
      },
      legend: {
        show: false
      },
      tooltip: {
        format: {
          value: (value: number, _ratio: number, _id: string, index: number) => `${value} (${percentOf(index)})`
        }
      },
      transition: {
        duration: OutbreakDashboardChartComponent.ANIMATION_DURATION
      }
    });
    this.loadLater([[label, ...counts]]);
  }

  /**
   * Load the real values after the empty chart is drawn (the chart grows to them)
   */
  private loadLater(columns: any[]): void {
    if (this._loadTimer) {
      clearTimeout(this._loadTimer);
    }
    this._loadTimer = setTimeout(() => {
      this._loadTimer = undefined;
      if (this._chart) {
        this._chart.load({
          columns
        });
      }
    }, 120);
  }
}
