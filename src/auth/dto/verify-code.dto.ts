import { IsEmail, IsOptional, IsString, Matches } from 'class-validator';

export class VerifyCodeDto {
  @IsOptional()
  @Matches(/^\+\d{10,15}$/, {
    message: 'Телефон должен быть в формате +79206124418',
  })
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @Matches(/^\d{4}$/, { message: 'Код должен состоять из 4 цифр' })
  code: string;
}
