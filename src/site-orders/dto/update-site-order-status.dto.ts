import { SiteOrderStatus } from '@prisma/client';
import { IsIn } from 'class-validator';

export class UpdateSiteOrderStatusDto {
  @IsIn([SiteOrderStatus.in_progress, SiteOrderStatus.completed])
  status: SiteOrderStatus;
}
