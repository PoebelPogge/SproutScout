import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth.guards';
import { AcceptInviteComponent } from './features/auth/accept-invite.component';
import { LoginComponent } from './features/auth/login.component';
import { OidcDoneComponent } from './features/auth/oidc-done.component';
import { SetupComponent } from './features/auth/setup.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { SettingsComponent } from './features/settings/settings.component';
import { TimelineComponent } from './features/timeline/timeline.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'setup', component: SetupComponent },
  { path: 'invite/:token', component: AcceptInviteComponent },
  { path: 'auth/oidc-done', component: OidcDoneComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'timeline', component: TimelineComponent, canActivate: [authGuard] },
  { path: 'settings', component: SettingsComponent, canActivate: [authGuard] },
  {
    path: 'children',
    component: SettingsComponent,
    data: { defaultTab: 'children' },
    canActivate: [authGuard],
  },
  {
    path: 'event-types',
    component: SettingsComponent,
    data: { defaultTab: 'event-types' },
    canActivate: [authGuard],
  },
  {
    path: 'home-assistant',
    component: SettingsComponent,
    data: { defaultTab: 'ha' },
    canActivate: [authGuard],
  },
  {
    path: 'users',
    component: SettingsComponent,
    data: { defaultTab: 'users' },
    canActivate: [adminGuard],
  },
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: '**', redirectTo: 'dashboard' },
];
