import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateSiteOrderDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  client_name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone: string;

  @IsString()
  @IsNotEmpty()
  product_description: string;

  @IsOptional()
  @IsDateString()
  desired_date?: string;

  @IsOptional()
  @IsString()
  comment?: string;
}
