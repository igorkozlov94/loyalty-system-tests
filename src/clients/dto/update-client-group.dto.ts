import { IsUUID, IsOptional } from 'class-validator';

export class UpdateClientGroupDto {
  @IsOptional()
  @IsUUID()
  group_id: string | null;
}
