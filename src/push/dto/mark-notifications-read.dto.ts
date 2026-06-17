import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class MarkNotificationsReadDto {
  @IsOptional()
  @IsUUID('4', { each: true })
  ids?: string[];

  @IsOptional()
  @IsBoolean()
  all?: boolean;
}
