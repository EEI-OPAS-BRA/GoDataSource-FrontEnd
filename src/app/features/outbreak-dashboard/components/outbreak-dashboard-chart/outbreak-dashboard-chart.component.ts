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
import { areaSpline, bar, bb, donut } from 'billboard.js';
import { Chart } from 'billboard.js/types/chart';
import {
  IOutbreakDashboardCategory,
  IOutbreakDashboardChart,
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
  @Output() toggleSize = new EventEmitter<void>();

  // used by the template
  readonly chartId: string = `odchart${uuid()}`;
  readonly scaleIcons = OutbreakDashboardModel.SCALE_ICONS;
  series: IOutbreakDashboardSeries;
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
    // title
    this.title = this.chart?.title ||
      (this.variable ? this.i18nService.instant(this.variable.text) : this.chart?.variable);

    // data
    if (changes.statistics || changes.chart || changes.variable) {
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
   * Text of the action that changes the size (charts: half => full => third => half; cards: small => half => full => small)
   */
  get nextSizeToken(): string {
    const next: OutbreakDashboardChartSize = OutbreakDashboardModel.nextSize(this.chart);
    return next === 'small' ?
      'LNG_PAGE_OUTBREAK_DASHBOARD_ACTION_SMALL_WIDTH' :
      (next === 'third' ?
        'LNG_PAGE_OUTBREAK_DASHBOARD_ACTION_THIRD_WIDTH' :
        (next === 'half' ? 'LNG_PAGE_OUTBREAK_DASHBOARD_ACTION_HALF_WIDTH' : 'LNG_PAGE_OUTBREAK_DASHBOARD_ACTION_FULL_WIDTH'));
  }

  /**
   * There is something to draw
   */
  get hasData(): boolean {
    return !!this.series?.categories?.some((category) => category.count > 0);
  }

  /**
   * The question is no longer in the questionnaire
   */
  get variableMissing(): boolean {
    return !!this.statistics?.variableNotFound || (!this.loading && !this.variable && !!this.statistics);
  }

  /**
   * Height of the chart
   */
  get chartHeight(): number {
    if (this.isHorizontal) {
      return Math.max(240, Math.min(720, (this.series?.categories?.length || 0) * 30 + 50));
    }
    return this.chart?.chart === 'pie' ? 280 : 300;
  }

  /**
   * Categories with long labels / many categories are shown in horizontal bars
   */
  get isHorizontal(): boolean {
    if (
      !this.series ||
      this.chart.chart !== 'bar' ||
      ['nominal', 'ordinal', 'text'].indexOf(this.chart.scale) < 0
    ) {
      return false;
    }
    const categories: IOutbreakDashboardCategory[] = this.series.categories;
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
    if (!this.statistics || this.statistics.variableNotFound || !this.chart) {
      this.series = null;
      return;
    }

    this.series = OutbreakDashboardModel.buildSeries(
      this.chart,
      this.variable,
      this.statistics,
      (token) => token ? this.i18nService.instant(token) : '',
      {
        upTo: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_UP_TO'),
        between: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_BETWEEN'),
        orMore: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_BIN_OR_MORE'),
        others: this.i18nService.instant('LNG_PAGE_OUTBREAK_DASHBOARD_TEXT_OTHERS'),
        dateFormat: LocalizationHelper.getDateDisplayFormat()
      }
    );

    // count up the number of answers
    this.countUp(this.statistics.answered || 0);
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
    if (!this._chart) {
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

    // pie
    if (this.chart.chart === 'pie') {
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
          title: `${this.statistics.answered}`,
          width: 46,
          padAngle: 0.012,
          label: {
            format: (_value: number, ratio: number) => ratio >= 0.05 ? `${OutbreakDashboardModel.formatNumber(ratio * 100, 0)}%` : ''
          }
        },
        legend: {
          position: 'right'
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
