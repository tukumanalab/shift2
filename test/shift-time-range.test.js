// 時・分セレクト（utils.js のグローバル関数）
global.createHourMinuteSelect = require('../js/modules/utils.js').createHourMinuteSelect;

/**
 * 通常シフト・特別シフトを「開始・終了時刻（5 分刻み）」で申請するためのロジックのテスト
 * 実コード（js/modules/shiftRequest.js）を直接 import して検証する
 */

const {
  buildTimeOptions,
  evaluateTimeRange,
  findFullTimeRanges,
} = require('../js/modules/shiftRequest.js');

const shift = (user_id, time_slot) => ({ user_id, time_slot });

describe('buildTimeOptions', () => {
  test('13:00〜18:00 を 5 分刻みで返す', () => {
    const options = buildTimeOptions('13:00', '18:00');
    expect(options[0]).toBe('13:00');
    expect(options[1]).toBe('13:05');
    expect(options[options.length - 1]).toBe('18:00');
    expect(options).toHaveLength(61);
  });
});

describe('evaluateTimeRange', () => {
  test('空いていれば申請可能で、残り枠を返す', () => {
    const result = evaluateTimeRange([shift('u2', '13:00-14:00')], 'u1', 3, '13:15', '15:40');
    expect(result).toEqual({ ok: true, reason: null, remaining: 2 });
  });

  test('開始・終了が未選択なら未完了扱い', () => {
    expect(evaluateTimeRange([], 'u1', 3, '', '15:00')).toEqual({ ok: false, reason: 'incomplete', remaining: null });
  });

  test('終了が開始以前なら invalid', () => {
    expect(evaluateTimeRange([], 'u1', 3, '15:00', '15:00').reason).toBe('invalid');
    expect(evaluateTimeRange([], 'u1', 3, '15:00', '14:00').reason).toBe('invalid');
  });

  test('自分の既存シフトと重なれば duplicate', () => {
    const result = evaluateTimeRange([shift('u1', '13:00-13:30')], 'u1', 3, '13:25', '14:00');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('duplicate');
  });

  test('自分の既存シフトと端で接するだけなら申請可能', () => {
    expect(evaluateTimeRange([shift('u1', '13:00-13:30')], 'u1', 3, '13:30', '14:00').ok).toBe(true);
  });

  test('時間帯の一部でも満員なら full', () => {
    const shifts = [shift('u2', '14:00-14:30'), shift('u3', '14:00-15:00')];
    const result = evaluateTimeRange(shifts, 'u1', 2, '13:00', '16:00');
    expect(result).toEqual({ ok: false, reason: 'full', remaining: 0 });
  });

  test('残り枠は時間帯の中で最も少ない時点の値', () => {
    const shifts = [shift('u2', '13:00-14:00'), shift('u3', '13:30-15:00')];
    // 13:30-14:00 が 2 人で残り 1
    expect(evaluateTimeRange(shifts, 'u1', 3, '13:00', '16:00').remaining).toBe(1);
  });
});

describe('buildTimeOptions（特別シフトの時間内）', () => {
  test('指定した開始〜終了を 5 分刻みで返す', () => {
    expect(buildTimeOptions('10:00', '10:30')).toEqual(['10:00', '10:05', '10:10', '10:15', '10:20', '10:25', '10:30']);
  });
});

describe('evaluateTimeRange（人数制限なし = 特別シフト）', () => {
  test('capacity が null なら他の人と重なっても申請可能で、残り枠は出さない', () => {
    const shifts = [shift('u2', '10:00-12:00'), shift('u3', '10:00-12:00')];
    expect(evaluateTimeRange(shifts, 'u1', null, '10:15', '11:40')).toEqual({ ok: true, reason: null, remaining: null });
  });

  test('capacity が null でも自分の申請と重なれば duplicate', () => {
    expect(evaluateTimeRange([shift('u1', '10:00-10:30')], 'u1', null, '10:20', '11:00').reason).toBe('duplicate');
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

describe('createRegularRangePicker / createSpecialRangePicker / updateSubmitButton', () => {
  const { createRegularRangePicker, createSpecialRangePicker, updateSubmitButton } = require('../js/modules/shiftRequest.js');
  let selectedRange;
  let selectedSpecial;

  beforeEach(() => {
    selectedRange = null;
    selectedSpecial = {};
    global.getSelectedRegularRange = () => selectedRange;
    global.setSelectedRegularRange = (r) => { selectedRange = r; };
    global.getSelectedSpecialRanges = () => selectedSpecial;
    global.setSelectedSpecialRange = (uuid, r) => {
      if (r) selectedSpecial[uuid] = r; else delete selectedSpecial[uuid];
    };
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
      start: picker.querySelector('.time-range-start'),
      end: picker.querySelector('.time-range-end'),
      status: picker.querySelector('.time-range-status'),
      picker,
    };
  };

  // 時・分のセレクトで時刻を選ぶ
  const choose = (control, value) => {
    const [h, m] = value.split(':');
    const hour = control.querySelector('.hm-hour');
    hour.value = h;
    hour.dispatchEvent(new Event('change'));
    const minute = control.querySelector('.hm-minute');
    minute.value = m;
    minute.dispatchEvent(new Event('change'));
  };
  const hours = (control) => Array.from(control.querySelector('.hm-hour').options).map(o => o.value).filter(Boolean);
  const minutesAt = (control, h) => {
    const hour = control.querySelector('.hm-hour');
    hour.value = h;
    hour.dispatchEvent(new Event('change'));
    return Array.from(control.querySelector('.hm-minute').options).map(o => o.value).filter(Boolean);
  };

  test('開始は 13:00〜17:55、終了は 13:05〜18:00 を時と分（5 分刻み）で選べる', () => {
    // 開始を選ぶと終了の選択肢が絞られるため、終了を先に確認する
    const { start, end } = render([]);
    expect(hours(end)).toEqual(['13', '14', '15', '16', '17', '18']);
    expect(minutesAt(end, '18')).toEqual(['00']);
    expect(hours(start)).toEqual(['13', '14', '15', '16', '17']);
    expect(minutesAt(start, '17').slice(-1)[0]).toBe('55');
  });

  test('開始を選ぶと、終了は開始より後の時刻だけ選べる', () => {
    const { start, end } = render([]);
    choose(start, '14:20');

    expect(hours(end)[0]).toBe('14');
    expect(minutesAt(end, '14')[0]).toBe('25');
  });

  test('開始を終了以降に変えると終了は未選択に戻る', () => {
    const { start, end } = render([]);
    choose(start, '13:00');
    choose(end, '14:00');
    choose(start, '15:00');

    expect(end.getValue()).toBe('');
    expect(selectedRange).toBeNull();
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

  test('満員の時間帯は目立つ枠で、時間帯ごとのラベルにして時刻の選択欄より上に表示する', () => {
    const shifts = [
      { user_id: 'u2', time_slot: '14:30-15:00' },
      { user_id: 'u3', time_slot: '14:30-15:30' },
      { user_id: 'u2', time_slot: '16:00-17:00' },
      { user_id: 'u3', time_slot: '16:00-16:30' },
    ];
    const { picker } = render(shifts);

    const full = picker.querySelector('.time-range-full');
    expect(full).not.toBeNull();
    expect(full.textContent).toContain('満員');
    const chips = Array.from(full.querySelectorAll('.time-range-full-chip')).map(c => c.textContent);
    expect(chips).toEqual(['14:30-15:00', '16:00-16:30']);
    // 選ぶ前に目に入るよう、時刻の選択欄より前に置く
    const row = picker.querySelector('.time-range-row');
    expect(full.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('満員の時間帯がなければ満員の枠は表示しない', () => {
    const { picker } = render([{ user_id: 'u2', time_slot: '14:00-15:00' }]);
    expect(picker.querySelector('.time-range-full')).toBeNull();
  });

  const specialShift = { uuid: 'ss-1', date: '2026-12-14', start_time: '10:00', end_time: '12:00' };
  const renderSpecial = (applications) => {
    const picker = createSpecialRangePicker(specialShift, applications, 'u1');
    document.getElementById('dateDetailContainer').appendChild(picker);
    return {
      start: picker.querySelector('.time-range-start'),
      end: picker.querySelector('.time-range-end'),
      status: picker.querySelector('.time-range-status'),
      picker,
    };
  };

  test('特別シフト: 選択肢は特別シフトの時間内（開始 10:00〜11:55、終了 10:05〜12:00）', () => {
    const { start, end } = renderSpecial([]);
    expect(hours(end)).toEqual(['10', '11', '12']);
    expect(minutesAt(end, '10')[0]).toBe('05');
    expect(minutesAt(end, '12')).toEqual(['00']);
    expect(hours(start)).toEqual(['10', '11']);
    expect(minutesAt(start, '10')[0]).toBe('00');
    expect(minutesAt(start, '11').slice(-1)[0]).toBe('55');
  });

  test.each([
    ['秒付き（HH:MM:SS）', '10:00:00', '12:00:00'],
    ['日時（ISO 形式）', '1899-12-30T10:00:00.000Z', '1899-12-30T12:00:00.000Z'],
  ])('特別シフト: 時刻が %s で保存されていても 10:00〜12:00 の選択肢になる', (_label, start_time, end_time) => {
    const picker = createSpecialRangePicker({ ...specialShift, start_time, end_time }, [], 'u1');
    const start = picker.querySelector('.time-range-start');
    const end = picker.querySelector('.time-range-end');
    expect(hours(end)).toEqual(['10', '11', '12']);
    expect(minutesAt(end, '12')).toEqual(['00']);
    expect(hours(start)).toEqual(['10', '11']);
  });

  test('特別シフト: 選んだ時間帯が特別シフトごとに選択され、残り枠は表示しない', () => {
    const { start, end, status } = renderSpecial([{ user_id: 'u2', time_slot: '10:00-12:00' }]);
    choose(start, '10:15');
    choose(end, '11:40');

    expect(selectedSpecial).toEqual({ 'ss-1': '10:15-11:40' });
    expect(status.textContent).toContain('10:15〜11:40');
    expect(status.textContent).not.toContain('残り枠');
    // 特別シフトは人数制限がないので満員の枠は出さない
    expect(document.querySelector('.time-range-full')).toBeNull();
    expect(document.querySelector('.submit-btn').disabled).toBe(false);
  });

  test('特別シフト: 自分の申請済み時間帯と重なると選択されない', () => {
    const { start, end, status, picker } = renderSpecial([{ user_id: 'u1', time_slot: '10:00-10:30' }]);
    expect(picker.textContent).toContain('あなたの申請済み: 10:00-10:30');
    choose(start, '10:20');
    choose(end, '11:00');

    expect(selectedSpecial).toEqual({});
    expect(status.textContent).toContain('重なっています');
  });

  test('updateSubmitButton は通常シフトの時間帯と特別シフトの時間帯をあわせて数える', () => {
    selectedRange = '13:00-14:00';
    selectedSpecial = { 'ss-1': '10:00-10:30' };
    updateSubmitButton();
    expect(document.querySelector('.submit-btn').textContent).toContain('2');
  });
});

describe('submitDateDetailShiftRequest', () => {
  const { submitDateDetailShiftRequest } = require('../js/modules/shiftRequest.js');
  let selectedRange;
  let selectedSpecial;

  beforeEach(() => {
    selectedRange = '13:15-15:40';
    selectedSpecial = {};
    document.body.innerHTML = `
      <div id="dateDetailModal">
        <button class="submit-btn"></button><button class="cancel-btn"></button>
      </div>`;
    global.getCurrentUser = () => ({ sub: 'u1', name: 'ユーザー1' });
    global.getCurrentDetailDateKey = () => '2026-12-14';
    global.setCurrentDetailDateKey = jest.fn();
    global.getSelectedRegularRange = () => selectedRange;
    global.setSelectedRegularRange = (r) => { selectedRange = r; };
    global.getSelectedSpecialRanges = () => selectedSpecial;
    global.setSelectedSpecialRanges = (v) => { selectedSpecial = v; };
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

  test('特別シフトの時間帯は特別シフトごとに 1 件として送信する', async () => {
    selectedRange = null;
    selectedSpecial = { 'ss-1': '10:15-11:40' };
    API.applyForSpecialShift.mockResolvedValue({ success: true });

    await submitDateDetailShiftRequest();

    expect(API.createMultipleShifts).not.toHaveBeenCalled();
    expect(API.applyForSpecialShift).toHaveBeenCalledWith('ss-1', {
      user_id: 'u1',
      user_name: 'ユーザー1',
      time_slot: '10:15-11:40',
    });
    expect(setScrollToShiftAfterLoad).toHaveBeenCalledWith({ date: '2026-12-14', timeSlots: ['10:15-11:40'] });
  });

  test('通常シフトが保存できた後に特別シフトが invalid_time_slot で断られても「保存に失敗」とは言わず、保存できた分へ移動する', async () => {
    selectedSpecial = { 'ss-1': '10:15-11:40' };
    API.createMultipleShifts.mockResolvedValue({ success: true, processed: ['13:15-15:40'], duplicates: [], capacityExceeded: [] });
    API.applyForSpecialShift.mockResolvedValue({
      success: false,
      error: 'invalid_time_slot',
      message: '時間帯は 10:00〜11:00 の範囲で、5 分刻みで指定してください。',
    });

    await submitDateDetailShiftRequest();

    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toContain('10:15-11:40');
    expect(alert.mock.calls[0][0]).toContain('時間帯は 10:00〜11:00 の範囲で');
    expect(alert.mock.calls[0][0]).not.toContain('保存に失敗しました');
    expect(setScrollToShiftAfterLoad).toHaveBeenCalledWith({ date: '2026-12-14', timeSlots: ['13:15-15:40'] });
    expect(switchToTab).toHaveBeenCalledWith('my-shifts');
  });

  test('特別シフトの送信で通信エラーが起きても、他の特別シフトは送信し、保存できた分へ移動する', async () => {
    selectedRange = null;
    selectedSpecial = { 'ss-1': '10:15-11:40', 'ss-2': '14:00-15:00' };
    API.applyForSpecialShift
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ success: true });

    await submitDateDetailShiftRequest();

    expect(API.applyForSpecialShift).toHaveBeenCalledTimes(2);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toContain('10:15-11:40');
    expect(setScrollToShiftAfterLoad).toHaveBeenCalledWith({ date: '2026-12-14', timeSlots: ['14:00-15:00'] });
  });

  test('通常シフトが失敗しても特別シフトは送信する', async () => {
    selectedSpecial = { 'ss-1': '10:15-11:40' };
    API.createMultipleShifts.mockResolvedValue({ success: false, error: 'invalid_time_slot', message: '時間帯は 13:00〜18:00 の範囲で、5 分刻みで指定してください。' });
    API.applyForSpecialShift.mockResolvedValue({ success: true });

    await submitDateDetailShiftRequest();

    expect(API.applyForSpecialShift).toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('13:15-15:40'));
    expect(setScrollToShiftAfterLoad).toHaveBeenCalledWith({ date: '2026-12-14', timeSlots: ['10:15-11:40'] });
  });

  test('時間帯も特別シフト枠も選ばれていなければ送信しない', async () => {
    selectedRange = null;

    await submitDateDetailShiftRequest();

    expect(API.createMultipleShifts).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalled();
  });
});
