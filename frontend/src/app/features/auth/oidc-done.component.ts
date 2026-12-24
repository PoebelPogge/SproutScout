import { Component, inject, OnInit } from '@angular/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-oidc-done',
  standalone: true,
  imports: [MatProgressSpinnerModule],
  template: `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;">
      <mat-spinner diameter="42" />
    </div>
  `,
})
export class OidcDoneComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  async ngOnInit() {
    const ok = await this.auth.tryRefresh();
    await this.router.navigateByUrl(ok ? '/dashboard' : '/login?authError=oidc_failed');
  }
}
