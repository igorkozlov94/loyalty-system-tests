import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ExportsService } from './exports.service';

class ExportQueryDto {
  period?: string;
  format?: string;
}

@Controller('exports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class ExportsController {
  constructor(private exportsService: ExportsService) {}

  @Get(':type')
  async download(
    @Param('type') type: string,
    @Query() query: ExportQueryDto,
    @Res() res: Response,
  ) {
    if (query.format === 'json') {
      const result = await this.exportsService.exportJson(type, query.period);
      return res.json(result);
    }

    const { csv, filename } = await this.exportsService.export(type, query.period);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }
}
