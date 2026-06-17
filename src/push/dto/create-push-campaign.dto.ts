import { PushAudienceType } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreatePushCampaignDto {
  @IsString()
  @MaxLength(160)
  body: string;

  @IsEnum(PushAudienceType)
  audience_type: PushAudienceType;

  @ValidateIf(
    (o: CreatePushCampaignDto) => o.audience_type === PushAudienceType.group,
  )
  @IsUUID()
  audience_group_id?: string;

  @IsOptional()
  @IsUUID('4', { each: true })
  audience_user_ids?: string[];
}
