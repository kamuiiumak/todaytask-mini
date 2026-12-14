import { TestBed } from '@angular/core/testing';
import { I18nService } from './i18n.service';

describe('I18nService', () => {
  beforeEach(() => {
    localStorage.removeItem('todaytask_lang');
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    localStorage.removeItem('todaytask_lang');
  });

  it('should default to Thai (th) and translate with parameter interpolation', () => {
    const i18n = TestBed.inject(I18nService);

    expect(i18n.lang()).toBe('th');
    expect(i18n.isEnglish()).toBe(false);
    expect(i18n.t('nav.today')).toBe('วันนี้');
    expect(i18n.t('today.progressSummary', { completed: 2, total: 5 })).toBe(
      'ปิดงานแล้ว 2 จากทั้งหมด 5 รายการ',
    );
  });

  it('should switch to English, persist in localStorage, and localize category/date formatting', () => {
    const i18n = TestBed.inject(I18nService);

    i18n.setLang('en');

    expect(i18n.lang()).toBe('en');
    expect(i18n.isEnglish()).toBe(true);
    expect(localStorage.getItem('todaytask_lang')).toBe('en');
    expect(i18n.t('nav.today')).toBe('Today');
    expect(i18n.t('today.progressSummary', { completed: 2, total: 5 })).toBe(
      'Completed 2 of 5 tasks',
    );
    expect(i18n.categoryName({ nameTh: 'พัฒนาระบบ', nameEn: 'Development' })).toBe('Development');
    expect(i18n.formatShortDate('2026-12-14')).toContain('2026');

    i18n.toggle();
    expect(i18n.lang()).toBe('th');
    expect(i18n.categoryName({ nameTh: 'พัฒนาระบบ', nameEn: 'Development' })).toBe('พัฒนาระบบ');
  });
});
