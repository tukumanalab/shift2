/**
 * 通常シフトの時間帯（"HH:MM-HH:MM"）を扱うユーティリティ
 */

/** 申請時間の刻み（分） */
export const SHIFT_STEP_MINUTES = 5;

export interface TimeRange {
  start: number;
  end: number;
}

/**
 * "HH:MM-HH:MM" を分単位の { start, end } に変換する。不正なら null
 */
export function parseTimeRange(timeSlot: string): TimeRange | null {
  const match = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(timeSlot || '');
  if (!match) return null;

  const [, sh, sm, eh, em] = match.map(Number);
  if (sm >= 60 || em >= 60) return null;

  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start >= end) return null;

  return { start, end };
}

/**
 * "HH:MM" を分に変換する。不正なら NaN
 */
function timeToMinutes(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time || '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}

/**
 * 保存されている時刻を "HH:MM" にそろえる。読めなければ null
 * 古いデータには "HH:MM:SS" や日時（ISO 形式、"...T10:30:00.000Z"）で入っているものがあり得るため、
 * 時刻部分（T の後ろ）の先頭 "H:MM" / "HH:MM" を取り出す（勤務記録の calculateSpecialShiftHours と同じ扱い）
 */
export function normalizeTimeOfDay(time: string): string | null {
  const timePart = (time || '').includes('T') ? time.split('T')[1] : time || '';
  const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(timePart);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes >= 60 || (hours === 24 && minutes > 0)) return null;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
}

/**
 * 時間帯が [windowStart, windowEnd] の範囲内に収まり、5 分刻みになっているか
 */
export function isValidRangeWithin(timeSlot: string, windowStart: string, windowEnd: string): boolean {
  const range = parseTimeRange(timeSlot);
  if (!range) return false;

  return (
    range.start >= timeToMinutes(windowStart) &&
    range.end <= timeToMinutes(windowEnd) &&
    range.start % SHIFT_STEP_MINUTES === 0 &&
    range.end % SHIFT_STEP_MINUTES === 0
  );
}

/**
 * 通常シフトとして申請可能な時間帯か（13:00〜18:00 の範囲内、5 分刻み）
 */
export function isValidRegularShiftRange(timeSlot: string): boolean {
  return isValidRangeWithin(timeSlot, '13:00', '18:00');
}

/**
 * 2 つの時間帯が重なっているか（端で接するだけなら重ならない）
 */
export function rangesOverlap(a: string, b: string): boolean {
  const ra = parseTimeRange(a);
  const rb = parseTimeRange(b);
  if (!ra || !rb) return false;
  return ra.start < rb.end && rb.start < ra.end;
}

/**
 * 対象時間帯の中で、既存の時間帯が同時に重なっている最大数を返す
 */
export function getMaxConcurrentInRange(existingSlots: string[], target: string): number {
  const targetRange = parseTimeRange(target);
  if (!targetRange) return 0;

  const ranges = existingSlots
    .map(parseTimeRange)
    .filter((r): r is TimeRange => r !== null && r.start < targetRange.end && targetRange.start < r.end);

  // 人数が変化しうるのは各区間の開始時刻だけなので、そこで数えれば十分
  const checkpoints = [targetRange.start, ...ranges.map(r => r.start).filter(s => s > targetRange.start)];

  let max = 0;
  for (const t of checkpoints) {
    const count = ranges.filter(r => r.start <= t && t < r.end).length;
    max = Math.max(max, count);
  }
  return max;
}
