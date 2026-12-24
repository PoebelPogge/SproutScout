import { forwardRef, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Child } from '@prisma/client';
import { ChildDto } from '@sproutscout/shared';
import { HomeAssistantService } from '../home-assistant/home-assistant.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateChildDto, UpdateChildDto } from './children.dto';

export function toChildDto(child: Child): ChildDto {
  return {
    id: child.id,
    name: child.name,
    birthDate: child.birthDate.toISOString(),
    color: child.color,
    createdAt: child.createdAt.toISOString(),
  };
}

@Injectable()
export class ChildrenService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => HomeAssistantService))
    private readonly homeAssistantService: HomeAssistantService,
  ) {}

  async findAll(): Promise<ChildDto[]> {
    const children = await this.prisma.child.findMany({ orderBy: { birthDate: 'asc' } });
    return children.map(toChildDto);
  }

  async findOne(id: string): Promise<ChildDto> {
    const child = await this.prisma.child.findUnique({ where: { id } });
    if (!child) {
      throw new NotFoundException('Child not found');
    }
    return toChildDto(child);
  }

  async create(dto: CreateChildDto): Promise<ChildDto> {
    const child = await this.prisma.child.create({
      data: {
        name: dto.name.trim(),
        birthDate: new Date(dto.birthDate),
        color: dto.color || '#2e7d32',
      },
    });
    return toChildDto(child);
  }

  async update(id: string, dto: UpdateChildDto): Promise<ChildDto> {
    const existing = await this.prisma.child.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Child not found');
    }
    const updated = await this.prisma.child.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        birthDate: dto.birthDate ? new Date(dto.birthDate) : undefined,
        color: dto.color,
      },
    });
    await this.homeAssistantService.republishDiscoveryForChild(id).catch(() => undefined);
    return toChildDto(updated);
  }

  async remove(id: string): Promise<void> {
    const existing = await this.prisma.child.findUnique({
      where: { id },
      include: { haTriggers: true },
    });
    if (!existing) {
      throw new NotFoundException('Child not found');
    }
    for (const trigger of existing.haTriggers) {
      await this.homeAssistantService.unpublishTrigger(trigger.id, trigger.slug).catch(() => undefined);
    }
    await this.prisma.child.delete({ where: { id } });
  }
}
