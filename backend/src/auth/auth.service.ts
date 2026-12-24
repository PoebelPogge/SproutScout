import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole } from '@prisma/client';
import { AuthConfigDto, AuthResponseDto, UserDto } from '@sproutscout/shared';
import * as argon2 from 'argon2';
import { hashToken, randomToken } from '../common/crypto.util';
import { AuthUserPayload } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_EVENT_TYPES } from '../event-types/default-event-types';
import { AcceptInviteDto, LoginDto, SetupAdminDto } from './auth.dto';
import { OidcService, OidcVerifiedProfile } from './oidc.service';

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    active: user.active,
    hasPassword: Boolean(user.passwordHash),
    oidcLinked: Boolean(user.oidcSubject),
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly oidcService: OidcService,
  ) {}

  async getConfig(): Promise<AuthConfigDto> {
    const userCount = await this.prisma.user.count();
    return {
      setupRequired: userCount === 0,
      oidcEnabled: this.oidcService.isEnabled(),
      oidcDisplayName: this.oidcService.getDisplayName(),
    };
  }

  async setupInitialAdmin(dto: SetupAdminDto): Promise<{
    auth: AuthResponseDto;
    refreshToken: string;
  }> {
    const existingUsers = await this.prisma.user.count();
    if (existingUsers > 0) {
      throw new ConflictException('Initial setup has already been completed');
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.trim().toLowerCase(),
        displayName: dto.displayName.trim(),
        role: UserRole.ADMIN,
        passwordHash,
      },
    });

    // Ensure default event types and MQTT singleton settings exist on fresh setup
    const typeCount = await this.prisma.eventType.count();
    if (typeCount === 0) {
      for (const et of DEFAULT_EVENT_TYPES) {
        await this.prisma.eventType.upsert({
          where: { slug: et.slug },
          update: {},
          create: et,
        });
      }
    }
    await this.prisma.mqttSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });

    return this.issueTokensForUser(user);
  }

  async loginLocal(dto: LoginDto): Promise<{
    auth: AuthResponseDto;
    refreshToken: string;
  }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !user.active || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await argon2.verify(user.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokensForUser(user);
  }

  async acceptInvite(dto: AcceptInviteDto): Promise<{
    auth: AuthResponseDto;
    refreshToken: string;
  }> {
    const invite = await this.prisma.invite.findUnique({ where: { token: dto.token } });
    if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired invitation token');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: invite.email.toLowerCase() },
    });
    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: invite.email.toLowerCase(),
          displayName: (dto.displayName || invite.displayName).trim(),
          role: invite.role,
          passwordHash,
        },
      });
      await tx.invite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });
      return created;
    });

    return this.issueTokensForUser(user);
  }

  /**
   * Strict admin approval for OIDC login:
   * 1. Match existing user by pinned oidcSubject.
   * 2. Otherwise match existing pre-created user (with verified email & unlinked oidcSubject) and pin oidcSubject.
   * 3. Otherwise match open valid invite (with verified email), create user with invited role & pin oidcSubject.
   * 4. Reject everyone else (no JIT auto-provisioning).
   */
  async loginOrLinkOidc(profile: OidcVerifiedProfile): Promise<{
    auth: AuthResponseDto;
    refreshToken: string;
  }> {
    let user = await this.prisma.user.findUnique({
      where: { oidcSubject: profile.sub },
    });

    if (!user) {
      if (!profile.email || !profile.emailVerified) {
        throw new ForbiddenException('OIDC account requires a verified email to match an approved user');
      }

      const existingByEmail = await this.prisma.user.findUnique({
        where: { email: profile.email },
      });

      if (existingByEmail) {
        if (!existingByEmail.active) {
          throw new ForbiddenException('Account is disabled');
        }
        if (existingByEmail.oidcSubject && existingByEmail.oidcSubject !== profile.sub) {
          throw new ForbiddenException('Account is already linked to another OIDC identity');
        }
        user = await this.prisma.user.update({
          where: { id: existingByEmail.id },
          data: { oidcSubject: profile.sub },
        });
      } else {
        const invite = await this.prisma.invite.findFirst({
          where: {
            email: profile.email,
            acceptedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: 'desc' },
        });

        if (!invite) {
          throw new ForbiddenException('OIDC user is not pre-approved by an administrator');
        }

        user = await this.prisma.$transaction(async (tx) => {
          const created = await tx.user.create({
            data: {
              email: invite.email.toLowerCase(),
              displayName: invite.displayName || profile.name || invite.email,
              role: invite.role,
              oidcSubject: profile.sub,
            },
          });
          await tx.invite.update({
            where: { id: invite.id },
            data: { acceptedAt: new Date() },
          });
          return created;
        });
      }
    }

    if (!user.active) {
      throw new ForbiddenException('Account is disabled');
    }

    return this.issueTokensForUser(user);
  }

  async refresh(rawRefreshToken: string): Promise<{
    auth: AuthResponseDto;
    refreshToken: string;
  }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.active) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Rotate refresh token
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokensForUser(stored.user);
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.active) {
      throw new UnauthorizedException();
    }
    return toUserDto(user);
  }

  private async issueTokensForUser(user: User): Promise<{
    auth: AuthResponseDto;
    refreshToken: string;
  }> {
    const payload: AuthUserPayload = {
      sub: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('JWT_ACCESS_SECRET', 'dev-access-secret'),
      expiresIn: this.configService.get<string>('JWT_ACCESS_TTL', '15m') as any,
    });

    const refreshToken = randomToken(48);
    const ttlDays = Number(this.configService.get<string>('JWT_REFRESH_TTL_DAYS', '30'));
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt,
      },
    });

    return {
      auth: {
        accessToken,
        user: toUserDto(user),
      },
      refreshToken,
    };
  }
}
