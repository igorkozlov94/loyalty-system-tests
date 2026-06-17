export class ActionLogEntryResponseDto {
  id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_name: string | null;
  value_before: unknown;
  value_after: unknown;
  comment: string | null;
  created_at: Date;
}
