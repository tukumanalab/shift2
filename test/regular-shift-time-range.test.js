/**
 * 通常シフトを「開始・終了時刻（5 分刻み）」で申請するためのロジックのテスト
 * 実コード（js/modules/shiftRequest.js）を直接 import して検証する
 */

const {
  buildRegularShiftTimeOptions,
  evaluateRegularShiftRange,
  findFullTimeRanges,
} = require('../js/modules/shiftRequest.js');

const shift = (user_id, time_slot) => ({ user_id, time_slot });

describe('buildRegularShiftTimeOptions', () => {
  test('13:00〜18:00 を 5 分刻みで返す', () => {
    const options = buildRegularShiftTimeOptions();
    expect(options[0]).toBe('13:00');
    expect(options[1]).toBe('13:05');
    expect(options[options.length - 1]).toBe('18:00');
    expect(options).toHaveLength(61);
  });
});

describe('evaluateRegularShiftRange', () => {
  test('空いていれば申請可能で、残り枠を返す', () => {
    const result = evaluateRegularShiftRange([shift('u2', '13:00-14:00')], 'u1', 3, '13:15', '15:40');
    expect(result).toEqual({ ok: true, reason: null, remaining: 2 });
  });

  test('開始・終了が未選択なら未完了扱い', () => {
    expect(evaluateRegularShiftRange([], 'u1', 3, '', '15:00')).toEqual({ ok: false, reason: 'incomplete', remaining: null });
  });

  test('終了が開始以前なら invalid', () => {
    expect(evaluateRegularShiftRange([], 'u1', 3, '15:00', '15:00').reason).toBe('invalid');
    expect(evaluateRegularShiftRange([], 'u1', 3, '15:00', '14:00').reason).toBe('invalid');
  });

  test('自分の既存シフトと重なれば duplicate', () => {
    const result = evaluateRegularShiftRange([shift('u1', '13:00-13:30')], 'u1', 3, '13:25', '14:00');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('duplicate');
  });

  test('自分の既存シフトと端で接するだけなら申請可能', () => {
    expect(evaluateRegularShiftRange([shift('u1', '13:00-13:30')], 'u1', 3, '13:30', '14:00').ok).toBe(true);
  });

  test('時間帯の一部でも満員なら full', () => {
    const shifts = [shift('u2', '14:00-14:30'), shift('u3', '14:00-15:00')];
    const result = evaluateRegularShiftRange(shifts, 'u1', 2, '13:00', '16:00');
    expect(result).toEqual({ ok: false, reason: 'full', remaining: 0 });
  });

  test('残り枠は時間帯の中で最も少ない時点の値', () => {
    const shifts = [shift('u2', '13:00-14:00'), shift('u3', '13:30-15:00')];
    // 13:30-14:00 が 2 人で残り 1
    expect(evaluateRegularShiftRange(shifts, 'u1', 3, '13:00', '16:00').remaining).toBe(1);
  });
});

describe('findFullTimeRanges', () => {
  test('満員の時間帯を連続区間にまとめて返す', () => {
    const shifts = [
      shift('u1', '13:00-14:00'),
      shift('u2', '13:30-14:30'),
      shift('u3', '16:00-16:15'),
      shift('u4', '16:00-17:00'),
    ];
    expect(findFullTimeRanges(shifts, 2)).toEqual(['13:30-14:00', '16:00-16:15']);
  });

  test('満員の時間帯がなければ空配列', () => {
    expect(findFullTimeRanges([shift('u1', '13:00-14:00')], 2)).toEqual([]);
  });

  test('容量 0 なら全時間帯が満員', () => {
    expect(findFullTimeRanges([], 0)).toEqual(['13:00-18:00']);
  });
});

describe('createRegularRangePicker / updateSubmitButton', () => {
  const { createRegularRangePicker, updateSubmitButton } = require('../js/modules/shiftRequest.js');
  let selectedRange;
  let selectedSlots;

  beforeEach(() => {
    selectedRange = null;
    selectedSlots = [];
    global.getSelectedRegularRange = () => selectedRange;
    global.setSelectedRegularRange = (r) => { selectedRange = r; };
    global.getSelectedTimeSlots = () => selectedSlots;
    global.mergeConsecutiveTimeSlots = require('../js/modules/utils.js').mergeConsecutiveTimeSlots;
    document.body.innerHTML = `
      <div id="dateDetailModal"><div id="dateDetailContainer"></div>
        <button class="submit-btn"></button>
      </div>`;
  });

  const render = (shifts, capacity = 2) => {
    const picker = createRegularRangePicker(shifts, 'u1', capacity);
    document.getElementById('dateDetailContainer').appendChild(picker);
    return {
      start: picker.querySelector('.regular-range-start'),
      end: picker.querySelector('.regular-range-end'),
      status: picker.querySelector('.regular-range-status'),
      picker,
    };
  };

  const choose = (select, value) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };

  test('開始は 13:00〜17:55、終了は 13:05〜18:00 の 5 分刻みで選べる', () => {
    const { start, end } = render([]);
    const values = (sel) => Array.from(sel.options).map(o => o.value).filter(Boolean);
    expect(values(start)[0]).toBe('13:00');
    expect(values(start).slice(-1)[0]).toBe('17:55');
    expect(values(end)[0]).toBe('13:05');
    expect(values(end).slice(-1)[0]).toBe('18:00');
  });

  test('有効な時間帯を選ぶと選択状態になり、申請ボタンが有効になる', () => {
    const { start, end, status } = render([{ user_id: 'u2', time_slot: '13:00-14:00' }]);
    choose(start, '13:15');
    choose(end, '15:40');

    expect(selectedRange).toBe('13:15-15:40');
    expect(status.textContent).toContain('残り枠 1 人');
    const btn = document.querySelector('.submit-btn');
    expect(btn.disabled).toBe(false);
  });

  test('満員の時間帯を含むと選択されず、理由を表示する', () => {
    const shifts = [{ user_id: 'u2', time_slot: '14:00-14:30' }, { user_id: 'u3', time_slot: '14:00-15:00' }];
    const { start, end, status } = render(shifts);
    choose(start, '13:00');
    choose(end, '16:00');

    expect(selectedRange).toBeNull();
    expect(status.textContent).toContain('満員');
    expect(document.querySelector('.submit-btn').disabled).toBe(true);
  });

  test('自分の申請済み時間帯と満員の時間帯を表示する', () => {
    const shifts = [
      { user_id: 'u1', time_slot: '13:00-13:30' },
      { user_id: 'u1', time_slot: '13:30-14:00' },
      { user_id: 'u2', time_slot: '16:00-17:00' },
      { user_id: 'u3', time_slot: '16:00-16:30' },
    ];
    const { picker } = render(shifts);
    expect(picker.textContent).toContain('13:00-14:00');
    expect(picker.textContent).toContain('16:00-16:30');
  });

  test('updateSubmitButton は通常シフトの時間帯と特別シフト枠をあわせて数える', () => {
    selectedRange = '13:00-14:00';
    selectedSlots = ['10:00-10:30'];
    updateSubmitButton();
    expect(document.querySelector('.submit-btn').textContent).toContain('2');
  });
});

describe('submitDateDetailShiftRequest（通常シフトの時間帯申請）', () => {
  const { submitDateDetailShiftRequest } = require('../js/modules/shiftRequest.js');
  let selectedRange;
  let selectedSlots;

  beforeEach(() => {
    selectedRange = '13:15-15:40';
    selectedSlots = [];
    document.body.innerHTML = `
      <div id="dateDetailModal">
        <button class="submit-btn"></button><button class="cancel-btn"></button>
      </div>`;
    global.getCurrentUser = () => ({ sub: 'u1', name: 'ユーザー1' });
    global.getCurrentDetailDateKey = () => '2026-12-14';
    global.setCurrentDetailDateKey = jest.fn();
    global.getSelectedRegularRange = () => selectedRange;
    global.setSelectedRegularRange = (r) => { selectedRange = r; };
    global.getSelectedTimeSlots = () => selectedSlots;
    global.setSelectedTimeSlots = (s) => { selectedSlots = s; };
    global.getSpecialShifts = () => [];
    global.setScrollToShiftAfterLoad = jest.fn();
    global.switchToTab = jest.fn();
    global.setCurrentShiftCounts = jest.fn();
    global.alert = jest.fn();
    global.fetch = jest.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true, data: {} }) });
    global.config = { API_BASE_URL: '/api' };
    global.API = {
      createMultipleShifts: jest.fn(),
      applyForSpecialShift: jest.fn(),
    };
  });

  test('選んだ時間帯を 1 件のシフトとして送信し、自分のシフト一覧へ移動する', async () => {
    API.createMultipleShifts.mockResolvedValue({ success: true, processed: ['13:15-15:40'], duplicates: [], capacityExceeded: [] });

    await submitDateDetailShiftRequest();

    expect(API.createMultipleShifts).toHaveBeenCalledWith({
      user_id: 'u1',
      user_name: 'ユーザー1',
      date: '2026-12-14',
      time_slots: ['13:15-15:40'],
    });
    expect(setScrollToShiftAfterLoad).toHaveBeenCalledWith({ date: '2026-12-14', timeSlots: ['13:15-15:40'] });
    expect(switchToTab).toHaveBeenCalledWith('my-shifts');
    expect(alert).not.toHaveBeenCalled();
  });

  test('送信までの間に満員になった場合は理由を知らせる', async () => {
    API.createMultipleShifts.mockResolvedValue({ success: true, processed: [], duplicates: [], capacityExceeded: ['13:15-15:40'] });

    await submitDateDetailShiftRequest();

    expect(alert).toHaveBeenCalledWith(expect.stringContaining('満員'));
    expect(switchToTab).not.toHaveBeenCalled();
  });

  test('時間帯も特別シフト枠も選ばれていなければ送信しない', async () => {
    selectedRange = null;

    await submitDateDetailShiftRequest();

    expect(API.createMultipleShifts).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalled();
  });
});
