import { RedemptionLimit } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateLoyaltyRulesDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  cashback_pct: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  bonus_lifetime_days: number;

  @IsEnum(RedemptionLimit)
  redemption_limit: RedemptionLimit;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  redemption_value?: number | null;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  burn_notify_days: number;

  @IsOptional()
  @IsString()
  description_for_client?: string;
}
