import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Response } from 'express';
import { Roles } from '../common/decorators';
import { MediaService } from './media.service';

@ApiTags('Media')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Post('events/:eventId/photos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 20 * 1024 * 1024,
      },
      fileFilter: (_req, file, callback) => {
        if (!file.mimetype.match(/\/(jpg|jpeg|png|webp|gif|heic|heif)$/i)) {
          return callback(new BadRequestException('Only image files are allowed'), false);
        }
        callback(null, true);
      },
    }),
  )
  uploadPhoto(
    @Param('eventId') eventId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.mediaService.uploadPhoto(eventId, file);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Delete('photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deletePhoto(@Param('photoId') photoId: string) {
    return this.mediaService.deletePhoto(photoId);
  }

  @Get('photos/:photoId')
  async getPhoto(@Param('photoId') photoId: string, @Res() res: Response) {
    const { filePath, mimeType } = await this.mediaService.getPhotoFilePath(photoId, false);
    res.setHeader('Content-Type', mimeType);
    res.sendFile(filePath);
  }

  @Get('photos/:photoId/thumb')
  async getThumbnail(@Param('photoId') photoId: string, @Res() res: Response) {
    const { filePath, mimeType } = await this.mediaService.getPhotoFilePath(photoId, true);
    res.setHeader('Content-Type', mimeType);
    res.sendFile(filePath);
  }
}
