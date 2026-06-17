export class MeQrResponseDto {
  qr_token: string;
  expires_at: string;
  display_name: string;
  group_name: string | null;
}
