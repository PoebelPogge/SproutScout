import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth.guards';
import { AcceptInviteComponent } from './features/auth/accept-invite.component';
import { LoginComponent } from './features/auth/login.component';
import { OidcDoneComponent } from './features/auth/oidc-done.component';
import { SetupComponent } from './features/auth/setup.component';
import { ChildrenComponent } from './features/children/children.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { EventTypesComponent } from './features/event-types/event-types.component';
import { HomeAssistantComponent } from './features/home-assistant/home-assistant.component';
import { TimelineComponent } from './features/timeline/timeline.component';
import { UsersComponent } from './features/users/users.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'setup', component: SetupComponent },
  { path: 'invite/:token', component: AcceptInviteComponent },
  { path: 'auth/oidc-done', component: OidcDoneComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'timeline', component: TimelineComponent, canActivate: [authGuard] },
  { path: 'children', component: ChildrenComponent, canActivate: [authGuard] },
  { path: 'event-types', component: EventTypesComponent, canActivate: [authGuard] },
  { path: 'home-assistant', component: HomeAssistantComponent, canActivate: [authGuard] },
  { path: 'users', component: UsersComponent, canActivate: [adminGuard] },
  { path: '', redirectTo: 'timeline', pathMatch: 'full' },
  { path: '**', redirectTo: 'timeline' },
];
