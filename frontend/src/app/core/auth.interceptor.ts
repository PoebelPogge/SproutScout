import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const isAuthEndpoint = req.url.startsWith('/api/auth/');
  const token = auth.getAccessToken();

  const authReq =
    token && req.url.startsWith('/api/') && !isAuthEndpoint
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && req.url.startsWith('/api/') && !isAuthEndpoint) {
        return from(auth.tryRefresh()).pipe(
          switchMap((refreshed) => {
            if (!refreshed) {
              router.navigateByUrl('/login');
              return throwError(() => err);
            }
            const nextToken = auth.getAccessToken();
            const retried = req.clone({
              setHeaders: nextToken ? { Authorization: `Bearer ${nextToken}` } : {},
            });
            return next(retried);
          }),
        );
      }
      return throwError(() => err);
    }),
  );
};
