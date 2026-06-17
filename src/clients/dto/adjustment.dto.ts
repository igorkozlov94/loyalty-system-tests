import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { BonusTransactionDirection } from '@prisma/client';
import { Type } from 'class-transformer';

export class AdjustmentDto {
  @IsEnum(BonusTransactionDirection)
  direction: BonusTransactionDirection;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  amount: number;

  @IsOptional()
  @IsString()
  comment?: string;
}
