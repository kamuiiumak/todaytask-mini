import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  let breakpoint$: BehaviorSubject<BreakpointState>;

  beforeEach(async () => {
    breakpoint$ = new BehaviorSubject<BreakpointState>({
      matches: false,
      breakpoints: {},
    });

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: USE_MOCK_DATA, useValue: true },
        {
          provide: BreakpointObserver,
          useValue: {
            observe: () => breakpoint$.asObservable(),
          },
        },
      ],
    }).compileComponents();
  });

  it('should hide hamburger button on desktop and show it on mobile', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button[aria-label="เปิดเมนูนำทาง"]')).toBeNull();

    breakpoint$.next({ matches: true, breakpoints: { '(max-width: 767.98px)': true } });
    fixture.detectChanges();

    expect(host.querySelector('button[aria-label="เปิดเมนูนำทาง"]')).not.toBeNull();
  });
});
