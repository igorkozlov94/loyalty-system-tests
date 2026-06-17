import { RedemptionLimit } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateLoyaltyGroupDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  cashback_pct?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  bonus_lifetime_days?: number;

  @IsOptional()
  @IsEnum(RedemptionLimit)
  redemption_limit?: RedemptionLimit;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  redemption_value?: number | null;

  @IsOptional()
  @IsString()
  description_for_client?: string;
}
