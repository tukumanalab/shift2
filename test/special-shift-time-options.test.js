/**
 * 管理者が特別シフトを作成するときの開始・終了時刻の選択肢（5 分刻み）
 */
const { generateTimeOptions, updateEndTimeOptions } = require('../js/modules/specialShifts.js');

describe('generateTimeOptions', () => {
  test('07:00〜23:30 を 5 分刻みで返す', () => {
    const times = generateTimeOptions();
    expect(times[0]).toBe('07:00');
    expect(times[1]).toBe('07:05');
    expect(times).toContain('13:15');
    expect(times).toContain('13:40');
    expect(times[times.length - 1]).toBe('23:30');
    expect(times.length).toBe((23 * 60 + 30 - 7 * 60) / 5 + 1);
  });
});

describe('updateEndTimeOptions', () => {
  beforeEach(() => {
    document.body.innerHTML = '<select id="specialShiftEndTime"></select>';
  });

  const endOptions = () =>
    Array.from(document.getElementById('specialShiftEndTime').options).map(o => o.value).filter(Boolean);

  test('開始時刻の 5 分後から 23:30 までを選べる', () => {
    updateEndTimeOptions('13:15');

    expect(endOptions()[0]).toBe('13:20');
    expect(endOptions()[endOptions().length - 1]).toBe('23:30');
    expect(document.getElementById('specialShiftEndTime').disabled).toBe(false);
  });

  test('開始時刻が未選択なら選べない', () => {
    updateEndTimeOptions('');

    expect(endOptions()).toEqual([]);
    expect(document.getElementById('specialShiftEndTime').disabled).toBe(true);
  });
});
