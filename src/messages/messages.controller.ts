import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MessagesQueryDto } from './dto/messages-query.dto';
import { MessagesService } from './messages.service';

@Controller('messages')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class MessagesController {
  constructor(private messagesService: MessagesService) {}

  @Get()
  list(@Query() query: MessagesQueryDto) {
    return this.messagesService.list(query);
  }
}
