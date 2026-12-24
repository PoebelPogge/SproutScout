import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser, Roles } from '../common/decorators';
import { CreateInviteDto, CreateUserDto, UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('Users & Invites')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() currentUser: AuthUserPayload,
  ) {
    return this.usersService.update(id, dto, currentUser.sub);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @CurrentUser() currentUser: AuthUserPayload) {
    return this.usersService.remove(id, currentUser.sub);
  }

  @Get('invites')
  listInvites() {
    return this.usersService.listInvites();
  }

  @Post('invites')
  createInvite(@Body() dto: CreateInviteDto, @CurrentUser() currentUser: AuthUserPayload) {
    return this.usersService.createInvite(dto, currentUser.sub);
  }

  @Delete('invites/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteInvite(@Param('id') id: string) {
    return this.usersService.deleteInvite(id);
  }
}
