import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventPhoto } from '@prisma/client';
import { EventPhotoDto } from '@sproutscout/shared';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';
import { PrismaService } from '../prisma/prisma.service';

export function toEventPhotoDto(p: EventPhoto): EventPhotoDto {
  return {
    id: p.id,
    eventId: p.eventId,
    originalName: p.originalName,
    mimeType: p.mimeType,
    sizeBytes: p.sizeBytes,
    width: p.width,
    height: p.height,
    createdAt: p.createdAt.toISOString(),
  };
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly uploadDir: string;
  private readonly originalsDir: string;
  private readonly thumbnailsDir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.uploadDir = this.configService.get<string>('UPLOAD_DIR', '/data/uploads');
    this.originalsDir = path.join(this.uploadDir, 'originals');
    this.thumbnailsDir = path.join(this.uploadDir, 'thumbnails');
    this.ensureDirs();
  }

  private ensureDirs() {
    try {
      if (!fs.existsSync(this.originalsDir)) {
        fs.mkdirSync(this.originalsDir, { recursive: true });
      }
      if (!fs.existsSync(this.thumbnailsDir)) {
        fs.mkdirSync(this.thumbnailsDir, { recursive: true });
      }
    } catch (err) {
      this.logger.error('Failed to create upload directories', err);
    }
  }

  async uploadPhoto(
    eventId: string,
    file: Express.Multer.File,
  ): Promise<EventPhotoDto> {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      throw new NotFoundException('Event not found');
    }

    this.ensureDirs();

    const fileExt = path.extname(file.originalname) || '.jpg';
    const randomHex = crypto.randomBytes(16).toString('hex');
    const storageKey = `${eventId}_${Date.now()}_${randomHex}${fileExt}`;
    const thumbnailKey = `thumb_${eventId}_${Date.now()}_${randomHex}.webp`;

    const originalPath = path.join(this.originalsDir, storageKey);
    const thumbnailPath = path.join(this.thumbnailsDir, thumbnailKey);

    try {
      const image = sharp(file.buffer);
      const metadata = await image.metadata();

      await fs.promises.writeFile(originalPath, file.buffer);

      await sharp(file.buffer)
        .rotate()
        .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(thumbnailPath);

      const record = await this.prisma.eventPhoto.create({
        data: {
          eventId,
          storageKey,
          thumbnailKey,
          originalName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          width: metadata.width ?? null,
          height: metadata.height ?? null,
        },
      });

      return toEventPhotoDto(record);
    } catch (err) {
      this.logger.error(`Failed to process uploaded photo for event ${eventId}`, err);
      if (fs.existsSync(originalPath)) fs.unlink(originalPath, () => {});
      if (fs.existsSync(thumbnailPath)) fs.unlink(thumbnailPath, () => {});
      throw new InternalServerErrorException('Failed to process image');
    }
  }

  async getPhotoFilePath(
    photoId: string,
    thumb = false,
  ): Promise<{ filePath: string; mimeType: string; originalName: string }> {
    const photo = await this.prisma.eventPhoto.findUnique({
      where: { id: photoId },
    });
    if (!photo) {
      throw new NotFoundException('Photo not found');
    }

    const filePath = thumb
      ? path.join(this.thumbnailsDir, photo.thumbnailKey)
      : path.join(this.originalsDir, photo.storageKey);

    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('Photo file not found on disk');
    }

    return {
      filePath,
      mimeType: thumb ? 'image/webp' : photo.mimeType,
      originalName: photo.originalName,
    };
  }

  async deletePhoto(photoId: string): Promise<void> {
    const photo = await this.prisma.eventPhoto.findUnique({
      where: { id: photoId },
    });
    if (!photo) {
      throw new NotFoundException('Photo not found');
    }

    const originalPath = path.join(this.originalsDir, photo.storageKey);
    const thumbnailPath = path.join(this.thumbnailsDir, photo.thumbnailKey);

    if (fs.existsSync(originalPath)) {
      fs.unlink(originalPath, () => {});
    }
    if (fs.existsSync(thumbnailPath)) {
      fs.unlink(thumbnailPath, () => {});
    }

    await this.prisma.eventPhoto.delete({ where: { id: photoId } });
  }

  async deleteFilesForEvent(eventId: string): Promise<void> {
    const photos = await this.prisma.eventPhoto.findMany({
      where: { eventId },
    });
    for (const photo of photos) {
      const originalPath = path.join(this.originalsDir, photo.storageKey);
      const thumbnailPath = path.join(this.thumbnailsDir, photo.thumbnailKey);
      if (fs.existsSync(originalPath)) {
        fs.unlink(originalPath, () => {});
      }
      if (fs.existsSync(thumbnailPath)) {
        fs.unlink(thumbnailPath, () => {});
      }
    }
  }
}
