import { Role } from '@prisma/client';

export class MeResponseDto {
  id: string;
  role: Role;
  name: string;
  phone: string | null;
  email: string | null;
  balance: number | null;
  group_name: string | null;
  cashback_pct: number | null;
  burning_soon: { amount: number; expires_at: string } | null;
  location_name: string | null;
}
