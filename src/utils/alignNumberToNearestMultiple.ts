export default function alignNumberToNearestMultiple(value: number, multiple: number) {
  // Align to nearest multiple
  const remainder = value % multiple;
  if (remainder === 0) {
    // Already aligned
    return value;
  } else if (remainder < multiple / 2) {
    // Round down
    return value - remainder;
  }
  // Round up
  return value + (multiple - remainder);
}
