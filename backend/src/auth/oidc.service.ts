import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as jose from 'jose';

interface OidcDiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
}

export interface OidcVerifiedProfile {
  sub: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

@Injectable()
export class OidcService {
  private readonly logger = new Logger(OidcService.name);
  private discoveryCache: { doc: OidcDiscoveryDocument; fetchedAt: number } | null = null;

  constructor(private readonly configService: ConfigService) {}

  isEnabled(): boolean {
    const enabled = this.configService.get<string>('OIDC_ENABLED', 'false') === 'true';
    const issuer = this.configService.get<string>('OIDC_ISSUER_URL', '').trim();
    const clientId = this.configService.get<string>('OIDC_CLIENT_ID', '').trim();
    return enabled && Boolean(issuer) && Boolean(clientId);
  }

  getDisplayName(): string {
    return this.configService.get<string>('OIDC_DISPLAY_NAME', 'Authentik');
  }

  private async getDiscovery(): Promise<OidcDiscoveryDocument> {
    if (this.discoveryCache && Date.now() - this.discoveryCache.fetchedAt < 10 * 60 * 1000) {
      return this.discoveryCache.doc;
    }

    const issuer = this.configService.get<string>('OIDC_ISSUER_URL', '').replace(/\/+$/, '');
    const wellKnownUrl = `${issuer}/.well-known/openid-configuration`;

    const response = await fetch(wellKnownUrl);
    if (!response.ok) {
      this.logger.error(`Failed to fetch OIDC discovery from ${wellKnownUrl}: ${response.status}`);
      throw new ServiceUnavailableException('OIDC provider discovery unavailable');
    }

    const doc = (await response.json()) as OidcDiscoveryDocument;
    this.discoveryCache = { doc, fetchedAt: Date.now() };
    return doc;
  }

  async buildAuthorizationUrl(): Promise<{
    url: string;
    state: string;
    nonce: string;
    codeVerifier: string;
  }> {
    if (!this.isEnabled()) {
      throw new ServiceUnavailableException('OIDC is not enabled');
    }

    const doc = await this.getDiscovery();
    const state = crypto.randomBytes(24).toString('base64url');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.configService.get<string>('OIDC_CLIENT_ID', ''),
      redirect_uri: this.configService.get<string>('OIDC_REDIRECT_URI', ''),
      scope: this.configService.get<string>('OIDC_SCOPES', 'openid email profile'),
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return {
      url: `${doc.authorization_endpoint}?${params.toString()}`,
      state,
      nonce,
      codeVerifier,
    };
  }

  async exchangeCodeAndVerify(
    code: string,
    codeVerifier: string,
    expectedNonce: string,
  ): Promise<OidcVerifiedProfile> {
    const doc = await this.getDiscovery();
    const clientId = this.configService.get<string>('OIDC_CLIENT_ID', '');
    const clientSecret = this.configService.get<string>('OIDC_CLIENT_SECRET', '');
    const redirectUri = this.configService.get<string>('OIDC_REDIRECT_URI', '');

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: codeVerifier,
    });
    if (clientSecret) {
      body.set('client_secret', clientSecret);
    }

    const tokenRes = await fetch(doc.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => '');
      this.logger.warn(`OIDC token exchange failed (${tokenRes.status}): ${errText}`);
      throw new UnauthorizedException('OIDC token exchange failed');
    }

    const tokenJson = (await tokenRes.json()) as {
      id_token?: string;
      access_token?: string;
    };

    if (!tokenJson.id_token) {
      throw new UnauthorizedException('Missing id_token from OIDC provider');
    }

    const jwks = jose.createRemoteJWKSet(new URL(doc.jwks_uri));
    const { payload } = await jose.jwtVerify(tokenJson.id_token, jwks, {
      issuer: doc.issuer,
      audience: clientId,
    });

    if (payload.nonce && payload.nonce !== expectedNonce) {
      throw new UnauthorizedException('OIDC nonce mismatch');
    }

    let email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
    let emailVerified = payload.email_verified === true;
    let name =
      typeof payload.name === 'string'
        ? payload.name
        : typeof payload.preferred_username === 'string'
          ? payload.preferred_username
          : null;

    // Fallback to userinfo endpoint if email wasn't embedded in id_token
    if (!email && tokenJson.access_token && doc.userinfo_endpoint) {
      const uiRes = await fetch(doc.userinfo_endpoint, {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (uiRes.ok) {
        const ui = (await uiRes.json()) as Record<string, unknown>;
        if (typeof ui.email === 'string') email = ui.email.toLowerCase();
        if (typeof ui.email_verified === 'boolean') emailVerified = ui.email_verified;
        if (!name && typeof ui.name === 'string') name = ui.name;
      }
    }

    if (!payload.sub) {
      throw new UnauthorizedException('OIDC token missing sub claim');
    }

    return {
      sub: payload.sub,
      email,
      emailVerified,
      name,
    };
  }
}
