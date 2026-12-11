import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  forwardRef,
  Host,
  OnDestroy,
  Optional,
  SkipSelf,
  ViewChild,
  ViewEncapsulation
} from '@angular/core';
import { ControlContainer, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subscription } from 'rxjs';
import { I18nService } from '../../../../core/services/helper/i18n.service';
import { AppFormInputV2Component } from '../app-form-input-v2/app-form-input-v2.component';
import { IPhoneCountry, PHONE_COUNTRIES, PHONE_DEFAULT_COUNTRY, PhoneHelper } from './phone-countries';

/**
 * Country option displayed in the countries menu
 */
interface IPhoneCountryOption extends IPhoneCountry {
  name: string;
  flag: string;
}

@Component({
  selector: 'app-form-phone-v2',
  templateUrl: './app-form-phone-v2.component.html',
  styleUrls: ['./app-form-phone-v2.component.scss'],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => AppFormPhoneV2Component),
    multi: true
  }],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppFormPhoneV2Component
  extends AppFormInputV2Component implements OnDestroy {

  // number input
  @ViewChild('phoneInput', { static: false }) phoneInput: ElementRef<HTMLInputElement>;

  // countries
  countries: IPhoneCountryOption[] = [];
  filteredCountries: IPhoneCountryOption[] = [];
  countrySearch: string = '';

  // selected country & national number
  selectedCountry: IPhoneCountryOption;
  nationalDigits: string = '';

  // language handler ( country names )
  private _countriesLanguageSubscription: Subscription;

  /**
   * Constructor
   */
  constructor(
    @Optional() @Host() @SkipSelf() protected controlContainer: ControlContainer,
    protected i18nService: I18nService,
    protected changeDetectorRef: ChangeDetectorRef
  ) {
    // parent
    super(
      controlContainer,
      i18nService,
      changeDetectorRef
    );

    // countries
    this.initCountries();
    this.selectedCountry = this.countries[0];

    // country names follow the user language
    this._countriesLanguageSubscription = this.i18nService.languageChangedEvent
      .subscribe(() => {
        this.initCountries();
        this.changeDetectorRef.detectChanges();
      });
  }

  /**
   * Release resources
   */
  ngOnDestroy(): void {
    // parent
    super.ngOnDestroy();

    // language listener
    this._countriesLanguageSubscription?.unsubscribe();
    this._countriesLanguageSubscription = undefined;
  }

  /**
   * National number formatted with the country mask
   */
  get displayNational(): string {
    return PhoneHelper.formatNational(
      this.selectedCountry,
      this.nationalDigits
    );
  }

  /**
   * Max national digits for the selected country
   */
  get maxDigits(): number {
    return PhoneHelper.maxNationalDigits(this.selectedCountry);
  }

  /**
   * Write value ( saved value -> country + national digits )
   */
  writeValue(value: string): void {
    // keep the saved value as it is ( older records are only normalized when the user changes the number )
    super.writeValue(value);

    // parse
    const parsed = PhoneHelper.parse(
      value,
      this.selectedCountry || PHONE_DEFAULT_COUNTRY
    );
    this.selectedCountry = this.countries.find((country) => country.code === parsed.country.code) || this.countries[0];
    this.nationalDigits = parsed.nationalDigits;

    // update ui
    this.changeDetectorRef.markForCheck();
  }

  /**
   * Build countries list ( names in the user language )
   */
  private initCountries(): void {
    // determine names
    const displayNames: any = this.createDisplayNames();
    this.countries = PHONE_COUNTRIES.map((country) => {
      let name: string;
      try {
        name = displayNames ? displayNames.of(country.code.toUpperCase()) : undefined;
      } catch (e) {
        name = undefined;
      }

      return {
        ...country,
        name: name || country.code.toUpperCase(),
        flag: `assets/images/flags/${country.code}.svg`
      };
    });

    // default first, then alphabetical
    const defaultCountry = this.countries[0];
    this.countries = [
      defaultCountry,
      ...this.countries
        .slice(1)
        .sort((c1, c2) => c1.name.localeCompare(c2.name))
    ];

    // keep selected country
    if (this.selectedCountry) {
      this.selectedCountry = this.countries.find((country) => country.code === this.selectedCountry.code) || this.countries[0];
    }

    // filter
    this.filterCountries();
  }

  /**
   * Intl display names for the user language ( country names )
   */
  private createDisplayNames(): any {
    const intl: any = Intl as any;
    if (!intl.DisplayNames) {
      return undefined;
    }

    // map Go.Data language to locale
    const languageId: string = (this.i18nService.getSelectedLanguageId() || '').toLowerCase();
    const locales: {
      [prefix: string]: string
    } = {
      portuguese: 'pt-BR',
      english: 'en',
      spanish: 'es',
      french: 'fr',
      russian: 'ru',
      arabic: 'ar',
      chinese: 'zh'
    };
    const locale: string = locales[languageId.split('_')[0]] || 'en';

    try {
      return new intl.DisplayNames([locale], { type: 'region' });
    } catch (e) {
      return undefined;
    }
  }

  /**
   * Filter countries by name, code or dialing code
   */
  filterCountries(): void {
    const search: string = (this.countrySearch || '').trim().toLowerCase().replace(/^\+/, '');
    this.filteredCountries = !search ?
      this.countries :
      this.countries.filter((country) => {
        return country.name.toLowerCase().includes(search) ||
          country.code.includes(search) ||
          country.dialCode.startsWith(search);
      });
  }

  /**
   * Country menu opened
   */
  countryMenuOpened(): void {
    this.countrySearch = '';
    this.filterCountries();
  }

  /**
   * Select country
   */
  selectCountry(country: IPhoneCountryOption): void {
    // nothing changed ?
    if (country.code === this.selectedCountry?.code) {
      return;
    }

    // change country & keep the digits that still fit
    this.selectedCountry = country;
    this.nationalDigits = this.nationalDigits.substring(0, this.maxDigits);
    this.emitValue();

    // continue typing
    setTimeout(() => {
      this.phoneInput?.nativeElement.focus();
    });
  }

  /**
   * Allow only digits ( and navigation / edit keys )
   */
  onKeyDown(event: KeyboardEvent): void {
    // shortcuts ( copy / paste / select all ... ) & navigation keys
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.key.length > 1
    ) {
      return;
    }

    // digits only
    if (!/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  }

  /**
   * Number typed / deleted - keep only digits and apply the mask
   */
  onInput(event: Event): void {
    const input: HTMLInputElement = event.target as HTMLInputElement;

    // digits before caret - used to put the caret back in the same place after applying the mask
    const caret: number = input.selectionStart ?? input.value.length;
    const digitsBeforeCaret: number = input.value.substring(0, caret).replace(/\D/g, '').length;

    // keep digits
    this.nationalDigits = input.value.replace(/\D/g, '').substring(0, this.maxDigits);
    this.applyToInput(input, digitsBeforeCaret);
    this.emitValue();
  }

  /**
   * Paste - numbers with country code ( +55 ... ) also change the country
   */
  onPaste(event: ClipboardEvent): void {
    const text: string = event.clipboardData?.getData('text') || '';
    const trimmed: string = text.trim();
    if (
      !trimmed.startsWith('+') &&
      !trimmed.replace(/\D/g, '').startsWith('00')
    ) {
      // national number - handled by onInput ( non digits are removed )
      return;
    }

    // international number
    event.preventDefault();
    const parsed = PhoneHelper.parse(
      trimmed,
      this.selectedCountry
    );
    this.selectedCountry = this.countries.find((country) => country.code === parsed.country.code) || this.selectedCountry;
    this.nationalDigits = parsed.nationalDigits.substring(0, this.maxDigits);
    this.applyToInput(
      event.target as HTMLInputElement,
      this.nationalDigits.length
    );
    this.emitValue();
  }

  /**
   * Write formatted number to the input & restore the caret
   */
  private applyToInput(
    input: HTMLInputElement,
    digitsBeforeCaret: number
  ): void {
    // formatted value
    const formatted: string = this.displayNational;
    input.value = formatted;

    // caret after the same number of digits
    let position: number = 0;
    let digits: number = 0;
    while (
      position < formatted.length &&
      digits < digitsBeforeCaret
    ) {
      if (/\d/.test(formatted[position])) {
        digits++;
      }
      position++;
    }
    input.setSelectionRange(position, position);
  }

  /**
   * Emit saved value ( +dialCode formatted number )
   */
  private emitValue(): void {
    this.value = PhoneHelper.toValue(
      this.selectedCountry,
      this.nationalDigits
    );
    this.changeDetectorRef.markForCheck();
  }
}
