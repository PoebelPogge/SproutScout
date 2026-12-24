import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthConfigDto, AuthResponseDto, UserDto } from '@sproutscout/shared';
import { catchError, firstValueFrom, of, tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _accessToken = signal<string | null>(null);
  private readonly _user = signal<UserDto | null>(null);
  private readonly _config = signal<AuthConfigDto | null>(null);
  private initialized = false;

  readonly user = this._user.asReadonly();
  readonly config = this._config.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this._accessToken() && this._user()));
  readonly isAdmin = computed(() => this._user()?.role === 'ADMIN');
  readonly canWrite = computed(() => {
    const role = this._user()?.role;
    return role === 'ADMIN' || role === 'PARENT';
  });

  getAccessToken(): string | null {
    return this._accessToken();
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    await this.loadConfig();
    if (!this._config()?.setupRequired) {
      await this.tryRefresh();
    }
  }

  async loadConfig(): Promise<AuthConfigDto> {
    const cfg = await firstValueFrom(this.http.get<AuthConfigDto>('/api/auth/config'));
    this._config.set(cfg);
    return cfg;
  }

  async tryRefresh(): Promise<boolean> {
    try {
      const res = await firstValueFrom(
        this.http.post<AuthResponseDto>('/api/auth/refresh', {}, { withCredentials: true }),
      );
      this.setSession(res);
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  loginLocal(email: string, password: string) {
    return this.http
      .post<AuthResponseDto>('/api/auth/login', { email, password }, { withCredentials: true })
      .pipe(tap((res) => this.setSession(res)));
  }

  setupAdmin(email: string, displayName: string, password: string) {
    return this.http
      .post<AuthResponseDto>(
        '/api/auth/setup',
        { email, displayName, password },
        { withCredentials: true },
      )
      .pipe(
        tap((res) => {
          this.setSession(res);
          this._config.update((c) => (c ? { ...c, setupRequired: false } : c));
        }),
      );
  }

  acceptInvite(token: string, password: string, displayName?: string) {
    return this.http
      .post<AuthResponseDto>(
        '/api/auth/accept-invite',
        { token, password, displayName },
        { withCredentials: true },
      )
      .pipe(tap((res) => this.setSession(res)));
  }

  startOidcLogin() {
    window.location.href = '/api/auth/oidc/login';
  }

  async logout() {
    await firstValueFrom(
      this.http.post('/api/auth/logout', {}, { withCredentials: true }).pipe(catchError(() => of(null))),
    );
    this.clearSession();
    await this.router.navigateByUrl('/login');
  }

  private setSession(res: AuthResponseDto) {
    this._accessToken.set(res.accessToken);
    this._user.set(res.user);
  }

  clearSession() {
    this._accessToken.set(null);
    this._user.set(null);
  }
}
