import { SiteOrderStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class SiteOrderQueryDto {
  @IsOptional()
  @IsEnum(SiteOrderStatus)
  status?: SiteOrderStatus;
}
