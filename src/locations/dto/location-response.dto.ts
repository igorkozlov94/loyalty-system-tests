export class LocationResponseDto {
  id: string;
  name: string;
  address: string | null;
  is_active: boolean;
  sellers_count: number;
}
