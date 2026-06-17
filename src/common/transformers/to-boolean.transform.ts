/** Преобразует строковые значения "true"/"false" (multipart/form-data) в boolean. */
export function toBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}
