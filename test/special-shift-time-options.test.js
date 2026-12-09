/**
 * 管理者が特別シフトを作成するときの開始・終了時刻（時と分を別々に選ぶ、5 分刻み）
 */
global.createHourMinuteSelect = require('../js/modules/utils.js').createHourMinuteSelect;
const { generateTimeOptions, initializeTimeSelects, submitSpecialShift } = require('../js/modules/specialShifts.js');

describe('generateTimeOptions', () => {
  test('07:00〜23:30 を 5 分刻みで返す', () => {
    const times = generateTimeOptions();
    expect(times[0]).toBe('07:00');
    expect(times[1]).toBe('07:05');
    expect(times[times.length - 1]).toBe('23:30');
    expect(times.length).toBe((23 * 60 + 30 - 7 * 60) / 5 + 1);
  });
});

describe('initializeTimeSelects（特別シフト追加フォーム）', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <input type="hidden" id="specialShiftStartTime"><div id="specialShiftStartTimeInput"></div>
      <input type="hidden" id="specialShiftEndTime"><div id="specialShiftEndTimeInput"></div>`;
    initializeTimeSelects();
  });

  const control = (which) => document.getElementById(`specialShift${which}TimeInput`);
  const hourSelect = (which) => control(which).querySelector('.hm-hour');
  const minuteSelect = (which) => control(which).querySelector('.hm-minute');
  const values = (select) => Array.from(select.options).map(o => o.value).filter(Boolean);
  const pick = (select, value) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const choose = (which, time) => {
    const [h, m] = time.split(':');
    pick(hourSelect(which), h);
    pick(minuteSelect(which), m);
  };

  test('開始は 7〜23 時から選べ、23 時は 25 分まで（終了の 23:30 より前）。終了は開始を選ぶまで選べない', () => {
    expect(hourSelect('End').disabled).toBe(true);
    expect(values(hourSelect('Start'))[0]).toBe('07');
    expect(values(hourSelect('Start')).slice(-1)[0]).toBe('23');
    pick(hourSelect('Start'), '23');
    expect(values(minuteSelect('Start'))).toEqual(['00', '05', '10', '15', '20', '25']);
  });

  test('開始・終了を時と分で選ぶと、送信用の値（HH:MM）に入る', () => {
    choose('Start', '13:15');
    expect(document.getElementById('specialShiftStartTime').value).toBe('13:15');

    // 終了は開始より後だけ
    expect(values(hourSelect('End'))[0]).toBe('13');
    pick(hourSelect('End'), '13');
    expect(values(minuteSelect('End'))[0]).toBe('20');

    choose('End', '14:40');
    expect(document.getElementById('specialShiftEndTime').value).toBe('14:40');
  });

  test('開始を終了以降に変えると終了は未選択に戻る', () => {
    choose('Start', '13:15');
    choose('End', '14:40');
    choose('Start', '15:00');

    expect(document.getElementById('specialShiftEndTime').value).toBe('');
  });
});

describe('submitSpecialShift のエラー表示', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="specialShiftModal">
        <span id="specialShiftDate" data-date="2026-04-20"></span>
        <input id="specialShiftName" value="特別A" />
        <input type="hidden" id="specialShiftStartTime" value="13:00">
        <input type="hidden" id="specialShiftEndTime" value="15:00">
        <div id="specialShiftError" style="display:none;"></div>
        <button class="submit-btn">追加</button><button class="cancel-btn">キャンセル</button>
      </div>`;
    global.getCurrentUserData = () => ({ sub: 'admin-1', name: '管理者' });
    global.alert = jest.fn();
    global.API = {
      createSpecialShift: jest.fn().mockResolvedValue({
        success: false,
        error: 'invalid_time',
        message: '開始・終了時刻は HH:MM 形式の 5 分刻みで、開始を終了より前にしてください。',
      }),
    };
  });

  test('サーバーが断ったときは、エラーコードではなく日本語のメッセージを表示する', async () => {
    await submitSpecialShift();

    const error = document.getElementById('specialShiftError');
    expect(error.textContent).toContain('HH:MM 形式の 5 分刻み');
    expect(error.textContent).not.toContain('invalid_time');
  });
});
