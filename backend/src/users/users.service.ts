import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Invite, UserRole } from '@prisma/client';
import { InviteDto, UserDto } from '@sproutscout/shared';
import * as argon2 from 'argon2';
import { toUserDto } from '../auth/auth.service';
import { randomToken } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInviteDto, CreateUserDto, UpdateUserDto } from './users.dto';

function toInviteDto(invite: Invite): InviteDto {
  return {
    id: invite.id,
    email: invite.email,
    displayName: invite.displayName,
    role: invite.role,
    token: invite.token,
    expiresAt: invite.expiresAt.toISOString(),
    acceptedAt: invite.acceptedAt ? invite.acceptedAt.toISOString() : null,
    createdAt: invite.createdAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<UserDto[]> {
    const users = await this.prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
    return users.map(toUserDto);
  }

  async create(dto: CreateUserDto): Promise<UserDto> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    const passwordHash = dto.password ? await argon2.hash(dto.password) : null;
    const user = await this.prisma.user.create({
      data: {
        email,
        displayName: dto.displayName.trim(),
        role: dto.role,
        passwordHash,
      },
    });
    return toUserDto(user);
  }

  async update(id: string, dto: UpdateUserDto, actingUserId: string): Promise<UserDto> {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    if (id === actingUserId && (dto.active === false || (dto.role && dto.role !== UserRole.ADMIN))) {
      throw new BadRequestException('Cannot demote or deactivate your own admin account');
    }

    const passwordHash = dto.password ? await argon2.hash(dto.password) : undefined;
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        displayName: dto.displayName?.trim(),
        role: dto.role,
        active: dto.active,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });
    return toUserDto(updated);
  }

  async remove(id: string, actingUserId: string): Promise<void> {
    if (id === actingUserId) {
      throw new BadRequestException('Cannot delete your own account');
    }
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('User not found');
    }
    await this.prisma.user.delete({ where: { id } });
  }

  async listInvites(): Promise<InviteDto[]> {
    const invites = await this.prisma.invite.findMany({ orderBy: { createdAt: 'desc' } });
    return invites.map(toInviteDto);
  }

  async createInvite(dto: CreateInviteDto, createdById: string): Promise<InviteDto> {
    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('A user with this email already exists');
    }

    const invite = await this.prisma.invite.create({
      data: {
        email,
        displayName: dto.displayName.trim(),
        role: dto.role,
        token: randomToken(24),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdById,
      },
    });
    return toInviteDto(invite);
  }

  async deleteInvite(id: string): Promise<void> {
    await this.prisma.invite.delete({ where: { id } });
  }
}
