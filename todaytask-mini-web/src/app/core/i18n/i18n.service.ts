import { computed, Injectable, signal } from '@angular/core';
import { formatThaiMonthLabel, formatThaiShortDate } from '../../features/tasks/tasks-format';
import { formatThaiDate } from '../../features/today/today-date';
import { EN_TRANSLATIONS } from './translations.en';
import { TH_TRANSLATIONS, TranslationKey } from './translations.th';

export type AppLang = 'th' | 'en';

const LANG_STORAGE_KEY = 'todaytask_lang';

const EN_LONG_DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const EN_SHORT_DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const EN_MONTH_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const TH_DATE_TIME_FORMAT = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const EN_DATE_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function readStoredLang(): AppLang {
  try {
    const raw = globalThis.localStorage?.getItem(LANG_STORAGE_KEY);
    return raw === 'en' ? 'en' : 'th';
  } catch {
    return 'th';
  }
}

function parseIsoDateUtc(isoDate: string): Date | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!parts) {
    return null;
  }
  return new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])));
}

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly langState = signal<AppLang>(readStoredLang());

  readonly lang = this.langState.asReadonly();
  readonly isEnglish = computed(() => this.langState() === 'en');

  constructor() {
    this.syncDocumentLang(this.langState());
  }

  setLang(lang: AppLang): void {
    if (this.langState() === lang) {
      return;
    }
    this.langState.set(lang);
    try {
      globalThis.localStorage?.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors in restricted environments.
    }
    this.syncDocumentLang(lang);
  }

  toggle(): void {
    this.setLang(this.langState() === 'th' ? 'en' : 'th');
  }

  t(key: TranslationKey, params?: Record<string, string | number>): string {
    const dict = this.langState() === 'en' ? EN_TRANSLATIONS : TH_TRANSLATIONS;
    let template: string = dict[key] ?? TH_TRANSLATIONS[key] ?? key;

    if (params) {
      for (const [paramKey, paramValue] of Object.entries(params)) {
        template = template.replaceAll(`{{${paramKey}}}`, String(paramValue));
      }
    }

    return template;
  }

  categoryName(category: { nameTh?: string | null; nameEn?: string | null } | null | undefined): string {
    if (!category) {
      return '-';
    }
    if (this.langState() === 'en') {
      return category.nameEn || category.nameTh || '-';
    }
    return category.nameTh || category.nameEn || '-';
  }

  formatLongDate(isoDate: string): string {
    if (this.langState() === 'th') {
      return formatThaiDate(isoDate);
    }
    const utcDate = parseIsoDateUtc(isoDate);
    return utcDate ? EN_LONG_DATE_FORMAT.format(utcDate) : isoDate;
  }

  formatShortDate(isoDate: string): string {
    if (this.langState() === 'th') {
      return formatThaiShortDate(isoDate);
    }
    const utcDate = parseIsoDateUtc(isoDate);
    return utcDate ? EN_SHORT_DATE_FORMAT.format(utcDate) : isoDate;
  }

  formatMonth(yearMonth: string): string {
    if (this.langState() === 'th') {
      return formatThaiMonthLabel(yearMonth);
    }
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(yearMonth);
    if (!match) {
      return yearMonth;
    }
    const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
    return EN_MONTH_FORMAT.format(utc);
  }

  formatDateTime(iso: string | null): string {
    if (!iso) {
      return '-';
    }
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return iso;
    }
    return (this.langState() === 'en' ? EN_DATE_TIME_FORMAT : TH_DATE_TIME_FORMAT).format(date);
  }

  private syncDocumentLang(lang: AppLang): void {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = lang;
    }
  }
}
