import { IsEmail, IsOptional, Matches } from 'class-validator';

export class SendCodeDto {
  @IsOptional()
  @Matches(/^\+\d{10,15}$/, {
    message: 'Телефон должен быть в формате +79206124418',
  })
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;
}
