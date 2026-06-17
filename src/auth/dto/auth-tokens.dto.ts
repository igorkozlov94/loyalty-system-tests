import { Role } from '@prisma/client';

export class AuthTokensDto {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  role: Role;
}
