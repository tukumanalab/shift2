import {
  parseTimeRange,
  isValidRegularShiftRange,
  isValidRangeWithin,
  normalizeTimeOfDay,
  rangesOverlap,
  getMaxConcurrentInRange,
} from '../../utils/timeRange';

describe('timeRange utils', () => {
  describe('parseTimeRange', () => {
    test('HH:MM-HH:MM を分に変換する', () => {
      expect(parseTimeRange('13:15-15:40')).toEqual({ start: 795, end: 940 });
    });

    test('不正な形式は null', () => {
      expect(parseTimeRange('13:15')).toBeNull();
      expect(parseTimeRange('abc-def')).toBeNull();
      expect(parseTimeRange('')).toBeNull();
    });

    test('開始 >= 終了は null', () => {
      expect(parseTimeRange('14:00-14:00')).toBeNull();
      expect(parseTimeRange('15:00-14:00')).toBeNull();
    });
  });

  describe('isValidRegularShiftRange', () => {
    test('13:00〜18:00 の範囲内で 5 分刻みなら有効', () => {
      expect(isValidRegularShiftRange('13:00-18:00')).toBe(true);
      expect(isValidRegularShiftRange('13:15-15:40')).toBe(true);
      expect(isValidRegularShiftRange('17:55-18:00')).toBe(true);
      // 既存の 30 分枠データも有効
      expect(isValidRegularShiftRange('13:00-13:30')).toBe(true);
    });

    test('5 分刻みでなければ無効', () => {
      expect(isValidRegularShiftRange('13:03-14:00')).toBe(false);
      expect(isValidRegularShiftRange('13:00-14:07')).toBe(false);
    });

    test('13:00〜18:00 の範囲外は無効', () => {
      expect(isValidRegularShiftRange('12:55-14:00')).toBe(false);
      expect(isValidRegularShiftRange('17:00-18:05')).toBe(false);
    });

    test('不正な形式は無効', () => {
      expect(isValidRegularShiftRange('14:00-13:00')).toBe(false);
      expect(isValidRegularShiftRange('foo')).toBe(false);
    });
  });

  describe('isValidRangeWithin', () => {
    test('指定した時間内で 5 分刻みなら有効', () => {
      expect(isValidRangeWithin('10:15-11:40', '10:00', '12:00')).toBe(true);
      expect(isValidRangeWithin('10:00-12:00', '10:00', '12:00')).toBe(true);
    });

    test('指定した時間からはみ出すと無効', () => {
      expect(isValidRangeWithin('09:55-11:00', '10:00', '12:00')).toBe(false);
      expect(isValidRangeWithin('11:00-12:05', '10:00', '12:00')).toBe(false);
    });

    test('5 分刻みでなければ無効', () => {
      expect(isValidRangeWithin('10:01-11:00', '10:00', '12:00')).toBe(false);
    });
  });

  describe('normalizeTimeOfDay', () => {
    test('HH:MM はそのまま、H:MM は 0 埋めする', () => {
      expect(normalizeTimeOfDay('13:15')).toBe('13:15');
      expect(normalizeTimeOfDay('9:05')).toBe('09:05');
    });

    test('秒付き（HH:MM:SS）や日時（ISO 形式）から HH:MM を取り出す', () => {
      expect(normalizeTimeOfDay('13:00:00')).toBe('13:00');
      expect(normalizeTimeOfDay('1899-12-30T10:30:00.000Z')).toBe('10:30');
    });

    test('時刻として読めなければ null', () => {
      expect(normalizeTimeOfDay('abc')).toBeNull();
      expect(normalizeTimeOfDay('')).toBeNull();
      expect(normalizeTimeOfDay('25:00')).toBeNull();
    });
  });

  describe('rangesOverlap', () => {
    test('重なっていれば true', () => {
      expect(rangesOverlap('13:00-14:00', '13:55-15:00')).toBe(true);
      expect(rangesOverlap('13:00-18:00', '14:00-14:05')).toBe(true);
    });

    test('端で接しているだけなら false', () => {
      expect(rangesOverlap('13:00-14:00', '14:00-15:00')).toBe(false);
      expect(rangesOverlap('14:00-15:00', '13:00-14:00')).toBe(false);
    });
  });

  describe('getMaxConcurrentInRange', () => {
    test('対象時間帯の中で同時に入っている最大人数を返す', () => {
      const existing = ['13:00-14:00', '13:30-15:00', '14:30-16:00'];
      // 13:30-14:00 は 2 人、14:30-15:00 も 2 人
      expect(getMaxConcurrentInRange(existing, '13:00-16:00')).toBe(2);
      // 15:00-16:00 は 1 人
      expect(getMaxConcurrentInRange(existing, '15:00-16:00')).toBe(1);
    });

    test('重なりがなければ 0', () => {
      expect(getMaxConcurrentInRange(['13:00-14:00'], '14:00-15:00')).toBe(0);
      expect(getMaxConcurrentInRange([], '13:00-18:00')).toBe(0);
    });

    test('時間帯がずれていて同時刻に重ならない場合は合算しない', () => {
      // 13:00-13:30 と 13:30-14:00 は同時には 1 人ずつ
      expect(getMaxConcurrentInRange(['13:00-13:30', '13:30-14:00'], '13:00-14:00')).toBe(1);
    });
  });
});
