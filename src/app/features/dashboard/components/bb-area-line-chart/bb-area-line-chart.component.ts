import { Component, Input, OnChanges, OnDestroy, ViewEncapsulation } from '@angular/core';
import { v4 as uuid } from 'uuid';
import { bb, line } from 'billboard.js';
import { Chart } from 'billboard.js/types/chart';

/**
 * Chart series (one line per series)
 */
export interface IBbAreaLineChartSeries {
  label: string;
  values: number[];
  color?: string;
}

@Component({
  selector: 'app-bb-area-line-chart',
  encapsulation: ViewEncapsulation.None,
  templateUrl: './bb-area-line-chart.component.html',
  styleUrls: ['./bb-area-line-chart.component.scss']
})
export class BbAreaLineChartComponent implements OnChanges, OnDestroy {
  // chart id
  chartId: string = `chart${uuid()}`;

  // data
  @Input() categories: string[] = [];
  @Input() series: IBbAreaLineChartSeries[] = [];

  // axis labels
  @Input() xLabel: string = '';
  @Input() yLabel: string = '';

  // chart
  private _chart: Chart;
  private _timeoutCall: any;

  /**
   * Inputs changed
   */
  ngOnChanges(): void {
    // wait for the view to be ready
    this.stopRender();
    this._timeoutCall = setTimeout(() => {
      this._timeoutCall = undefined;
      this.render();
    });
  }

  /**
   * Component destroyed
   */
  ngOnDestroy(): void {
    this.stopRender();
    this.destroyChart();
  }

  /**
   * Stop pending render
   */
  private stopRender(): void {
    if (this._timeoutCall) {
      clearTimeout(this._timeoutCall);
      this._timeoutCall = undefined;
    }
  }

  /**
   * Destroy chart
   */
  private destroyChart(): void {
    if (this._chart) {
      this._chart.destroy();
      this._chart = null;
    }
  }

  /**
   * Render chart
   */
  private render(): void {
    // destroy before re-init
    this.destroyChart();

    // columns & colors (one line per series)
    const columns: any[] = [];
    const colors: { [label: string]: string } = {};
    (this.series || []).forEach((item) => {
      columns.push([item.label, ...(item.values || [])]);
      if (item.color) {
        colors[item.label] = item.color;
      }
    });

    // render
    this._chart = bb.generate({
      bindto: `#${this.chartId}`,
      transition: {
        duration: 0
      },
      data: {
        columns,
        type: line(),
        colors
      },
      point: {
        r: 3
      },
      axis: {
        x: {
          type: 'category',
          categories: this.categories || [],
          label: {
            text: this.xLabel,
            position: 'outer-center'
          },
          tick: {
            multiline: false,
            culling: {
              max: 20
            }
          }
        },
        y: {
          min: 0,
          padding: {
            bottom: 0
          },
          label: {
            text: this.yLabel,
            position: 'outer-middle'
          },
          tick: {
            format: (value: number) => value % 1 === 0 ? String(value) : ''
          }
        }
      },
      grid: {
        y: {
          show: true
        }
      },
      legend: {
        show: columns.length > 0,
        item: {
          // same behaviour as the other epi curves (no hide on click)
          onclick: () => false
        }
      },
      padding: {
        right: 30,
        bottom: 20
      }
    });
  }
}