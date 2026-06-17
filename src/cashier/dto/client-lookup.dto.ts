import {
  IsOptional,
  IsPhoneNumber,
  IsString,
  ValidateIf,
} from 'class-validator';

export class ClientLookupDto {
  @IsOptional()
  @IsString()
  qr_token?: string;

  @IsOptional()
  @IsPhoneNumber('RU')
  phone?: string;

  @ValidateIf((o: ClientLookupDto) => !o.qr_token && !o.phone)
  @IsString()
  _requireOneOf?: never;
}
