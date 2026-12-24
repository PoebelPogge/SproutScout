import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthUserPayload, CurrentUser, Public } from '../common/decorators';
import { AcceptInviteDto, LoginDto, SetupAdminDto } from './auth.dto';
import { AuthService } from './auth.service';
import { OidcService } from './oidc.service';

const REFRESH_COOKIE_NAME = 'sproutscout_refresh';
const OIDC_STATE_COOKIE_NAME = 'sproutscout_oidc_state';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly oidcService: OidcService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  private setRefreshCookie(res: Response, token: string) {
    const secure = this.configService.get<string>('COOKIE_SECURE', 'false') === 'true';
    const sameSite = this.configService.get<'lax' | 'strict' | 'none'>('COOKIE_SAME_SITE', 'lax');
    const ttlDays = Number(this.configService.get<string>('JWT_REFRESH_TTL_DAYS', '30'));
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/api/auth',
      maxAge: ttlDays * 24 * 60 * 60 * 1000,
    });
  }

  private clearRefreshCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
  }

  @Public()
  @Get('config')
  getConfig() {
    return this.authService.getConfig();
  }

  @Public()
  @Post('setup')
  async setup(@Body() dto: SetupAdminDto, @Res({ passthrough: true }) res: Response) {
    const { auth, refreshToken } = await this.authService.setupInitialAdmin(dto);
    this.setRefreshCookie(res, refreshToken);
    return auth;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { auth, refreshToken } = await this.authService.loginLocal(dto);
    this.setRefreshCookie(res, refreshToken);
    return auth;
  }

  @Public()
  @Post('accept-invite')
  async acceptInvite(@Body() dto: AcceptInviteDto, @Res({ passthrough: true }) res: Response) {
    const { auth, refreshToken } = await this.authService.acceptInvite(dto);
    this.setRefreshCookie(res, refreshToken);
    return auth;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const { auth, refreshToken } = await this.authService.refresh(token || '');
    this.setRefreshCookie(res, refreshToken);
    return auth;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await this.authService.logout(token);
    this.clearRefreshCookie(res);
  }

  @ApiBearerAuth()
  @Get('me')
  getMe(@CurrentUser() user: AuthUserPayload) {
    return this.authService.getMe(user.sub);
  }

  @Public()
  @Get('oidc/login')
  async oidcLogin(@Res() res: Response) {
    const { url, state, nonce, codeVerifier } = await this.oidcService.buildAuthorizationUrl();
    const stateJwt = await this.jwtService.signAsync(
      { state, nonce, codeVerifier },
      {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET', 'dev-refresh-secret'),
        expiresIn: '10m',
      },
    );

    const secure = this.configService.get<string>('COOKIE_SECURE', 'false') === 'true';
    res.cookie(OIDC_STATE_COOKIE_NAME, stateJwt, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/api/auth/oidc',
      maxAge: 10 * 60 * 1000,
    });

    return res.redirect(url);
  }

  @Public()
  @Get('oidc/callback')
  async oidcCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const appPublicUrl = this.configService
      .get<string>('APP_PUBLIC_URL', 'http://localhost:4200')
      .replace(/\/+$/, '');

    res.clearCookie(OIDC_STATE_COOKIE_NAME, { path: '/api/auth/oidc' });

    if (error || !code || !state) {
      return res.redirect(`${appPublicUrl}/login?authError=oidc_cancelled`);
    }

    try {
      const stateCookie = req.cookies?.[OIDC_STATE_COOKIE_NAME] as string | undefined;
      if (!stateCookie) {
        throw new UnauthorizedException('Missing OIDC state cookie');
      }

      const stored = await this.jwtService.verifyAsync<{
        state: string;
        nonce: string;
        codeVerifier: string;
      }>(stateCookie, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET', 'dev-refresh-secret'),
      });

      if (stored.state !== state) {
        throw new UnauthorizedException('OIDC state mismatch');
      }

      const profile = await this.oidcService.exchangeCodeAndVerify(
        code,
        stored.codeVerifier,
        stored.nonce,
      );

      const { refreshToken } = await this.authService.loginOrLinkOidc(profile);
      this.setRefreshCookie(res, refreshToken);
      return res.redirect(`${appPublicUrl}/auth/oidc-done`);
    } catch (err: any) {
      const codeParam =
        err?.status === 403 ? 'oidc_not_approved' : 'oidc_failed';
      return res.redirect(`${appPublicUrl}/login?authError=${codeParam}`);
    }
  }
}
