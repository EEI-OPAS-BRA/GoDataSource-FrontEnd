import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DoCheck, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, ViewEncapsulation } from '@angular/core';
import { Observable, of, Subject, Subscription } from 'rxjs';
import { catchError, debounceTime, map, switchMap } from 'rxjs/operators';
import OlMap from 'ol/Map';
import View from 'ol/View';
import Feature from 'ol/Feature';
import { Point } from 'ol/geom';
import { Tile as TileLayer, Vector as VectorLayer } from 'ol/layer';
import { Vector as VectorSource, XYZ } from 'ol/source';
import { Icon, Style } from 'ol/style';
import Overlay from 'ol/Overlay';
import { defaults as defaultControls } from 'ol/control';
import { fromLonLat, toLonLat } from 'ol/proj';
import { boundingExtent } from 'ol/extent';
import Translate from 'ol/interaction/Translate';
import { AddressModel } from '../../../core/models/address.model';
import { HealthUnitDataService, IHealthUnit, IHealthUnitSearchResult } from '../../../core/services/data/health-unit.data.service';
import { IPostalCodeAddress, PostalCodeDataService } from '../../../core/services/data/postal-code.data.service';

/**
 * Pin marker ( svg data url ) - unit ( cross ) / residence ( house )
 */
const healthUnitPinUrl = (
  kind: 'unit' | 'residence',
  color: string
): string => {
  const symbol: string = kind === 'unit' ?
    `<path d='M15 11h4v4h4v4h-4v4h-4v-4h-4v-4h4z' fill='${color}'/>` :
    `<path d='M17 9.5l-7.5 6.5h2.3v7h4v-4.8h2.4V23h4v-7h2.3z' fill='${color}'/>`;
  const svg: string = '<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'34\' height=\'44\' viewBox=\'0 0 34 44\'>' +
    `<path d='M17 1.5C8.4 1.5 1.5 8.3 1.5 16.9 1.5 28.4 17 42.5 17 42.5s15.5-14.1 15.5-25.6C32.5 8.3 25.6 1.5 17 1.5z' fill='${color}' stroke='#ffffff' stroke-width='2'/>` +
    `<circle cx='17' cy='17' r='9.5' fill='#ffffff'/>${symbol}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

/**
 * Search status
 */
type HealthUnitSearchStatus = 'idle' | 'searching' | 'done' | 'notFound' | 'municipalityRequired' | 'failed' |
'locating' | 'locationDenied' | 'locationFailed' | 'locationInsecure';

/**
 * Search & select the health unit responsible for the follow-up of a person ( CNES )
 * - CNES code, name, postal code ( CEP ) or the person location ( units sorted by distance, map )
 * - the selected unit is kept in the address ( healthUnitCnes / healthUnitName )
 */
@Component({
  selector: 'app-health-unit-search-v2',
  templateUrl: './app-health-unit-search-v2.component.html',
  styleUrls: ['./app-health-unit-search-v2.component.scss'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppHealthUnitSearchV2Component implements DoCheck, OnDestroy {
  // map tiles ( OpenStreetMap )
  private static readonly TILES_URL: string = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  private static readonly RESULTS_LIMIT: number = 30;
  private static readonly SEARCH_MIN_LENGTH: number = 3;

  // addresses where the user asked for the map ( rows are reused by index, so it can't be kept per component )
  private static readonly MAP_REQUESTED: WeakSet<AddressModel> = new WeakSet<AddressModel>();

  // marker colors
  static readonly COLOR_UNIT: string = '#1F6FD1';
  static readonly COLOR_SELECTED: string = '#004E6F';
  static readonly COLOR_RESIDENCE: string = '#2F7977';

  // legend markers
  readonly legendResidence: string = healthUnitPinUrl('residence', AppHealthUnitSearchV2Component.COLOR_RESIDENCE);
  readonly legendUnit: string = healthUnitPinUrl('unit', AppHealthUnitSearchV2Component.COLOR_UNIT);
  readonly legendSelected: string = healthUnitPinUrl('unit', AppHealthUnitSearchV2Component.COLOR_SELECTED);

  // address
  private _address: AddressModel;
  @Input() set address(address: AddressModel) {
    if (address === this._address) {
      return;
    }
    this._address = address;
    this.units = [];
    this.total = 0;
    this.status = 'idle';
    if (this.mapShown) {
      this.initMap();
    } else {
      this.destroyMap();
    }
    this.loadSelected();
  }
  get address(): AddressModel {
    return this._address;
  }

  // view only / disabled
  @Input() viewOnly: boolean;
  @Input() disabled: boolean;

  // address changed ( unit selected / removed, residence moved on the map )
  @Output() changed: EventEmitter<void> = new EventEmitter<void>();

  // map container & unit popup
  @ViewChild('mapContainer', { static: true }) mapContainer: ElementRef<HTMLDivElement>;
  @ViewChild('mapPanel', { static: true }) mapPanel: ElementRef<HTMLDivElement>;
  @ViewChild('popup', { static: true }) popupElement: ElementRef<HTMLDivElement>;

  // unit shown in the map popup
  popupUnit: IHealthUnit;

  // search
  searchText: string = '';
  status: HealthUnitSearchStatus = 'idle';
  units: IHealthUnit[] = [];
  total: number = 0;

  // selected unit details ( retrieved from CNES )
  selectedUnit: IHealthUnit;

  // map
  private _map: OlMap;
  private _unitsSource: VectorSource = new VectorSource();
  private _residenceSource: VectorSource = new VectorSource();
  private _residenceFeature: Feature<Point>;
  private _residenceDrawn: string;
  private _residenceTimer: ReturnType<typeof setTimeout>;
  private _subscriptions: Subscription[] = [];
  private _searchSubscription: Subscription;
  private _destroyed: boolean = false;
  private _popupOverlay: Overlay;
  private _searchTyped$: Subject<string> = new Subject<string>();
  private _iconStyles: { [key: string]: Style } = {};

  /**
   * Constructor
   */
  constructor(
    private healthUnitDataService: HealthUnitDataService,
    private postalCodeDataService: PostalCodeDataService,
    private changeDetectorRef: ChangeDetectorRef
  ) {
    // search while typing
    this._subscriptions.push(
      this._searchTyped$
        .pipe(debounceTime(600))
        .subscribe((text) => {
          const value: string = (text || '').trim();
          if (
            value.length >= AppHealthUnitSearchV2Component.SEARCH_MIN_LENGTH ||
            PostalCodeDataService.normalize(value)
          ) {
            this.search();
          }
        })
    );
  }

  /**
   * Coordinates changed outside the map ( typed or copied from the location )
   */
  ngDoCheck(): void {
    if (
      !this._map ||
      this.residenceKey === this._residenceDrawn
    ) {
      return;
    }

    // wait until the user stops typing
    this._residenceDrawn = this.residenceKey;
    clearTimeout(this._residenceTimer);
    this._residenceTimer = setTimeout(() => {
      this.updateMap(true);
      this.changeDetectorRef.markForCheck();
    }, 600);
  }

  /**
   * Release resources
   */
  ngOnDestroy(): void {
    this._destroyed = true;
    clearTimeout(this._residenceTimer);
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
    this._searchSubscription?.unsubscribe();
    this.destroyMap();
  }

  /**
   * Can change the unit ?
   */
  get editable(): boolean {
    return !this.viewOnly && !this.disabled;
  }

  /**
   * Person location ( address coordinates )
   */
  get residence(): { lat: number, lng: number } | undefined {
    const geo = this.address?.geoLocation;
    return geo &&
      typeof geo.lat === 'number' &&
      typeof geo.lng === 'number' &&
      !isNaN(geo.lat) &&
      !isNaN(geo.lng) &&
      !(geo.lat === 0 && geo.lng === 0) ?
      {
        lat: geo.lat,
        lng: geo.lng
      } :
      undefined;
  }

  /**
   * Residence location as text ( used to know if it changed )
   */
  private get residenceKey(): string {
    const residence = this.residence;
    return residence ?
      `${residence.lat},${residence.lng}` :
      '';
  }

  /**
   * Map requested by the user for this address ? ( tiles come from an external service )
   */
  get mapShown(): boolean {
    return !!this.address &&
      AppHealthUnitSearchV2Component.MAP_REQUESTED.has(this.address);
  }

  /**
   * Show the map of this address
   */
  showMap(): void {
    if (!this.address) {
      return;
    }
    AppHealthUnitSearchV2Component.MAP_REQUESTED.add(this.address);
    this.initMap();
    this.changeDetectorRef.markForCheck();
  }

  /**
   * Something to show on the map ?
   */
  get mapVisible(): boolean {
    return !!this.residence ||
      this.units.some((unit) => typeof unit.lat === 'number') ||
      typeof this.selectedUnit?.lat === 'number';
  }

  /**
   * Search ( CNES code, name, postal code or empty - units of the municipality / near the person )
   */
  search(): void {
    const text: string = (this.searchText || '').trim();
    const postalCode: string = PostalCodeDataService.normalize(text);

    // what to search
    let request$: Observable<IHealthUnitSearchResult>;
    if (postalCode) {
      // units of the postal code municipality ( neighborhood first )
      request$ = this.postalCodeDataService.lookup(postalCode).pipe(
        switchMap((found) => found?.ibge ?
          this.healthUnitDataService.search({
            municipality: found.ibge,
            neighborhood: found.neighborhood,
            lat: this.residence?.lat,
            lng: this.residence?.lng,
            limit: AppHealthUnitSearchV2Component.RESULTS_LIMIT
          }) :
          of({
            units: [],
            total: 0
          } as IHealthUnitSearchResult))
      );
    } else if (/^[\d\s.-]{1,9}$/.test(text)) {
      // CNES code
      request$ = this.healthUnitDataService.search({
        q: text,
        lat: this.residence?.lat,
        lng: this.residence?.lng
      });
    } else {
      // name / near the person - municipality from the address postal code, otherwise from the location ( api )
      const addressPostalCode: string = PostalCodeDataService.normalize(this.address?.postalCode);
      const municipality$: Observable<IPostalCodeAddress | null> = addressPostalCode ?
        this.postalCodeDataService.lookup(addressPostalCode).pipe(catchError(() => of(null))) :
        of(null);
      request$ = municipality$.pipe(
        switchMap((found) => this.healthUnitDataService.search({
          q: text,
          municipality: found?.ibge,
          neighborhood: this.address?.bairro || found?.neighborhood,
          lat: this.residence?.lat,
          lng: this.residence?.lng,
          limit: AppHealthUnitSearchV2Component.RESULTS_LIMIT
        }))
      );
    }

    // search
    this._searchSubscription?.unsubscribe();
    this.status = 'searching';
    this.changeDetectorRef.markForCheck();
    this._searchSubscription = request$.subscribe({
      next: (result) => {
        this.units = result?.units || [];
        this.total = result?.total || 0;
        this.status = result?.municipalityRequired ?
          'municipalityRequired' :
          (this.units.length ? 'done' : 'notFound');
        this.updateMap(true);
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.units = [];
        this.total = 0;
        this.status = 'failed';
        this.updateMap(true);
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  /**
   * Units near the person ( residence location / address postal code )
   */
  searchNearby(): void {
    this.searchText = '';
    this.search();
  }

  /**
   * Search text changed
   */
  searchTextChanged(text: string): void {
    this.searchText = text;
    this._searchTyped$.next(text);
  }

  /**
   * Units of the dropdown ( results + selected )
   */
  get dropdownUnits(): IHealthUnit[] {
    if (
      this.selectedUnit &&
      !this.units.some((unit) => unit.cnes === this.selectedUnit.cnes)
    ) {
      return [this.selectedUnit, ...this.units];
    }
    return this.units;
  }

  /**
   * Unit chosen in the dropdown
   */
  selectByCnes(cnes: string): void {
    this.select(this.dropdownUnits.find((unit) => unit.cnes === cnes));
  }

  /**
   * Dropdown opened - load units near the person if nothing was searched yet
   */
  dropdownOpened(opened: boolean): void {
    if (
      opened &&
      !this.units.length &&
      this.status !== 'searching' &&
      (this.residence || this.address?.postalCode)
    ) {
      this.searchNearby();
    }
  }

  /**
   * Select on the map: show units near the person & go to the map
   */
  selectOnMap(): void {
    this.showMap();
    if (
      !this.units.length &&
      (this.residence || this.address?.postalCode)
    ) {
      this.searchNearby();
    }
    this.mapPanel?.nativeElement?.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
  }

  /**
   * Select the unit shown in the popup
   */
  selectPopupUnit(): void {
    const unit: IHealthUnit = this.popupUnit;
    this.closePopup();
    this.select(unit);
  }

  /**
   * Close the map popup
   */
  closePopup(): void {
    this.popupUnit = undefined;
    this._popupOverlay?.setPosition(undefined);
    this.changeDetectorRef.markForCheck();
  }

  /**
   * Browser can provide the device location ?
   */
  get canLocate(): boolean {
    return typeof navigator !== 'undefined' &&
      !!navigator.geolocation;
  }

  /**
   * Use the current device location as the residence location & show the units near it
   * - the browser asks the user for permission ( only available on https / localhost )
   */
  useCurrentLocation(): void {
    if (!this.editable) {
      return;
    }

    // not allowed by the browser ( http )
    if (
      !this.canLocate ||
      (typeof window !== 'undefined' && window.isSecureContext === false)
    ) {
      this.status = 'locationInsecure';
      this.changeDetectorRef.markForCheck();
      return;
    }

    // locate
    this.status = 'locating';
    this.changeDetectorRef.markForCheck();
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (this._destroyed) {
          return;
        }

        // residence location
        this.address.geoLocation = {
          lat: Math.round(position.coords.latitude * 1000000) / 1000000,
          lng: Math.round(position.coords.longitude * 1000000) / 1000000
        };
        this.changed.emit();

        // units near the person
        this.searchText = '';
        this.units = [];
        this.updateMap(true);
        this.search();
      },
      (error) => {
        if (this._destroyed) {
          return;
        }
        this.status = error?.code === 1 ?
          'locationDenied' :
          'locationFailed';
        this.changeDetectorRef.markForCheck();
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 60000
      }
    );
  }

  /**
   * Search on enter
   */
  searchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      // don't submit the form
      event.preventDefault();
      event.stopPropagation();
      this.search();
    }
  }

  /**
   * Select unit
   */
  select(unit: IHealthUnit): void {
    if (
      !this.editable ||
      !unit
    ) {
      return;
    }
    this.address.healthUnitCnes = unit.cnes;
    this.address.healthUnitName = unit.name;
    this.selectedUnit = unit;
    this.updateMap(false);
    this.changeDetectorRef.markForCheck();
    this.changed.emit();
  }

  /**
   * Remove the selected unit
   */
  clear(): void {
    if (!this.editable) {
      return;
    }
    this.address.healthUnitCnes = null;
    this.address.healthUnitName = null;
    this.selectedUnit = undefined;
    this.updateMap(false);
    this.changeDetectorRef.markForCheck();
    this.changed.emit();
  }

  /**
   * Unit selected ?
   */
  isSelected(unit: IHealthUnit): boolean {
    return !!unit &&
      !!this.address?.healthUnitCnes &&
      unit.cnes === this.address.healthUnitCnes;
  }

  /**
   * Distance label
   */
  distanceLabel(unit: IHealthUnit): string {
    if (typeof unit?.distance !== 'number') {
      return '';
    }
    return unit.distance < 1 ?
      `${Math.round(unit.distance * 1000)} m` :
      `${unit.distance.toFixed(1).replace('.', ',')} km`;
  }

  /**
   * Track by
   */
  trackByCnes(_index: number, unit: IHealthUnit): string {
    return unit.cnes;
  }

  /**
   * Retrieve the details of the unit saved in the address
   */
  private loadSelected(): void {
    this.selectedUnit = undefined;
    const cnes: string = this.address?.healthUnitCnes;
    if (!cnes) {
      this.updateMap(true);
      return;
    }

    // show what we have until the details arrive
    this.selectedUnit = {
      cnes,
      name: this.address.healthUnitName
    };
    this._subscriptions.push(
      this.healthUnitDataService
        .search({
          q: cnes,
          lat: this.residence?.lat,
          lng: this.residence?.lng
        })
        .pipe(
          map((result) => (result?.units || [])[0]),
          catchError(() => of(undefined))
        )
        .subscribe((unit: IHealthUnit) => {
          if (
            this._destroyed ||
            !unit ||
            this.address?.healthUnitCnes !== cnes
          ) {
            return;
          }
          this.selectedUnit = {
            ...unit,
            name: this.address.healthUnitName || unit.name
          };
          this.updateMap(true);
          this.changeDetectorRef.markForCheck();
        })
    );
  }

  /**
   * Create map
   */
  private initMap(): void {
    if (
      this._map ||
      !this.mapContainer?.nativeElement
    ) {
      return;
    }

    // map
    this._popupOverlay = new Overlay({
      element: this.popupElement.nativeElement,
      positioning: 'bottom-center',
      offset: [0, -48],
      stopEvent: true,
      autoPan: {
        margin: 10,
        animation: {
          duration: 250
        }
      }
    });
    this._map = new OlMap({
      target: this.mapContainer.nativeElement,
      controls: defaultControls({
        rotate: false,
        attributionOptions: {
          collapsible: false
        }
      }),
      overlays: [this._popupOverlay],
      layers: [
        new TileLayer({
          source: new XYZ({
            url: AppHealthUnitSearchV2Component.TILES_URL,
            attributions: '© OpenStreetMap',
            crossOrigin: 'anonymous',
            maxZoom: 19
          })
        }),
        new VectorLayer({
          source: this._unitsSource,
          style: (feature) => this.unitStyle(feature as Feature<Point>)
        }),
        new VectorLayer({
          source: this._residenceSource,
          style: this.iconStyle('residence', AppHealthUnitSearchV2Component.COLOR_RESIDENCE, 1)
        })
      ],
      view: new View({
        center: fromLonLat([-47.9, -15.8]),
        zoom: 4
      })
    });

    // select unit on click
    this._map.on('singleclick', (event) => {
      const feature = this._map.forEachFeatureAtPixel(
        event.pixel,
        (item) => item,
        {
          layerFilter: (layer) => (layer as VectorLayer<VectorSource>).getSource() === this._unitsSource
        }
      );
      const unit: IHealthUnit = feature?.get('unit');
      if (unit) {
        // popup with the unit & select button
        this.popupUnit = unit;

        // the map moves to fit the popup, so its size must be known
        this.changeDetectorRef.detectChanges();
        this._popupOverlay.setPosition((feature.getGeometry() as Point).getCoordinates());
      } else {
        this.popupUnit = undefined;
        this._popupOverlay.setPosition(undefined);
      }
      this.changeDetectorRef.markForCheck();
    });

    // pointer on markers
    this._map.on('pointermove', (event) => {
      const hit: boolean = this._map.hasFeatureAtPixel(event.pixel);
      this._map.getTargetElement().style.cursor = hit ? 'pointer' : '';
    });

    // move the residence ( adjust the person location )
    const translate = new Translate({
      layers: (layer) => this.editable && (layer as VectorLayer<VectorSource>).getSource() === this._residenceSource
    });
    translate.on('translateend', () => {
      if (
        !this.editable ||
        !this._residenceFeature
      ) {
        return;
      }
      const [lng, lat] = toLonLat(this._residenceFeature.getGeometry().getCoordinates());
      this.address.geoLocation = {
        lat: Math.round(lat * 1000000) / 1000000,
        lng: Math.round(lng * 1000000) / 1000000
      };
      this._residenceDrawn = this.residenceKey;
      this.changeDetectorRef.markForCheck();
      this.changed.emit();
    });
    this._map.addInteraction(translate);

    // draw
    this.updateMap(true);
  }

  /**
   * Remove map
   */
  private destroyMap(): void {
    if (!this._map) {
      return;
    }
    this.popupUnit = undefined;
    this._map.setTarget(undefined);
    this._map = undefined;
  }

  /**
   * Pin style ( cached )
   */
  private iconStyle(
    kind: 'unit' | 'residence',
    color: string,
    scale: number
  ): Style {
    const key: string = `${kind}-${color}-${scale}`;
    if (!this._iconStyles[key]) {
      this._iconStyles[key] = new Style({
        image: new Icon({
          src: healthUnitPinUrl(kind, color),
          anchor: [0.5, 1],
          scale
        }),
        zIndex: kind === 'residence' ? 3 : (color === AppHealthUnitSearchV2Component.COLOR_SELECTED ? 2 : 1)
      });
    }
    return this._iconStyles[key];
  }

  /**
   * Unit marker style
   */
  private unitStyle(feature: Feature<Point>): Style {
    return this.isSelected(feature.get('unit')) ?
      this.iconStyle('unit', AppHealthUnitSearchV2Component.COLOR_SELECTED, 1.15) :
      this.iconStyle('unit', AppHealthUnitSearchV2Component.COLOR_UNIT, 1);
  }

  /**
   * Draw residence & units
   */
  private updateMap(fit: boolean): void {
    if (!this._map) {
      return;
    }

    // units ( results + selected )
    const units: IHealthUnit[] = [...this.units];
    if (
      this.selectedUnit &&
      !units.some((unit) => unit.cnes === this.selectedUnit.cnes)
    ) {
      units.push(this.selectedUnit);
    }
    this._unitsSource.clear();
    units
      .filter((unit) => typeof unit.lat === 'number' && typeof unit.lng === 'number')
      .forEach((unit) => {
        const feature = new Feature<Point>(new Point(fromLonLat([unit.lng, unit.lat])));
        feature.set('unit', unit);
        this._unitsSource.addFeature(feature);
      });

    // residence
    this._residenceDrawn = this.residenceKey;
    this._residenceSource.clear();
    this._residenceFeature = undefined;
    const residence = this.residence;
    if (residence) {
      this._residenceFeature = new Feature<Point>(new Point(fromLonLat([residence.lng, residence.lat])));
      this._residenceSource.addFeature(this._residenceFeature);
    }

    // the container may have been hidden
    setTimeout(() => {
      if (!this._map) {
        return;
      }
      this._map.updateSize();

      // fit
      if (fit) {
        const coordinates = [
          ...this._unitsSource.getFeatures(),
          ...this._residenceSource.getFeatures()
        ].map((feature) => (feature.getGeometry() as Point).getCoordinates());
        if (coordinates.length > 1) {
          this._map.getView().fit(boundingExtent(coordinates), {
            padding: [40, 40, 40, 40],
            maxZoom: 16
          });
        } else if (coordinates.length === 1) {
          this._map.getView().setCenter(coordinates[0]);
          this._map.getView().setZoom(15);
        }
      }
    });
  }
}
