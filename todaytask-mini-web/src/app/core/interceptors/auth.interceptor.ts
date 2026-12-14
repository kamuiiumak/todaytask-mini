import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const isAuthLifecycleRequest =
    req.url.endsWith('/auth/login') ||
    req.url.endsWith('/auth/register') ||
    req.url.endsWith('/auth/public-key') ||
    req.url.endsWith('/auth/logout') ||
    req.url.endsWith('/auth/me') ||
    (req.url.endsWith('/support-requests') && req.method === 'POST');

  const authReq = req.clone({ withCredentials: true });

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isAuthLifecycleRequest
      ) {
        auth.clearSession(true);
      }
      return throwError(() => error);
    }),
  );
};
