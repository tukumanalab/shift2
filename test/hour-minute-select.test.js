/**
 * 時と分を別々に選ぶ時刻入力（createHourMinuteSelect）
 */
const { createHourMinuteSelect } = require('../js/modules/utils.js');

const timesBetween = (start, end) => {
  const toMin = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const out = [];
  for (let m = toMin(start); m <= toMin(end); m += 5) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return out;
};

const values = (select) => Array.from(select.options).map(o => o.value).filter(Boolean);
const pick = (select, value) => {
  select.value = value;
  select.dispatchEvent(new Event('change'));
};

describe('createHourMinuteSelect', () => {
  let onChange;
  let control;
  let hour;
  let minute;

  beforeEach(() => {
    onChange = jest.fn();
    control = createHourMinuteSelect({ times: timesBetween('13:00', '18:00'), label: '開始時刻', className: 'time-range-start', onChange });
    document.body.innerHTML = '';
    document.body.appendChild(control);
    hour = control.querySelector('.hm-hour');
    minute = control.querySelector('.hm-minute');
  });

  test('時は選べる時刻の「時」だけ、分は時を選ぶまで選べない', () => {
    expect(control.classList.contains('time-range-start')).toBe(true);
    expect(values(hour)).toEqual(['13', '14', '15', '16', '17', '18']);
    expect(minute.disabled).toBe(true);
    expect(control.getValue()).toBe('');
  });

  test('時を選ぶとその時の分（5 分刻み）が選べ、最初の分が自動で選ばれる', () => {
    pick(hour, '14');

    expect(values(minute)).toEqual(['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']);
    expect(minute.disabled).toBe(false);
    expect(control.getValue()).toBe('14:00');
    expect(onChange).toHaveBeenLastCalledWith('14:00');
  });

  test('分を選ぶと HH:MM で通知する', () => {
    pick(hour, '14');
    pick(minute, '35');

    expect(control.getValue()).toBe('14:35');
    expect(onChange).toHaveBeenLastCalledWith('14:35');
  });

  test('範囲の端の時は、範囲内の分だけ選べる', () => {
    pick(hour, '18');
    expect(values(minute)).toEqual(['00']);
  });

  test('時を変えても、同じ分が選べればそのまま残す', () => {
    pick(hour, '14');
    pick(minute, '35');
    pick(hour, '15');

    expect(control.getValue()).toBe('15:35');
  });

  test('時の選択を外すと未選択に戻る', () => {
    pick(hour, '14');
    pick(hour, '');

    expect(control.getValue()).toBe('');
    expect(minute.disabled).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  test('setTimes で選べる時刻を変えられ、選択中の時刻が範囲外になれば未選択に戻る', () => {
    pick(hour, '13');
    pick(minute, '30');

    control.setTimes(timesBetween('13:30', '18:00'));
    expect(control.getValue()).toBe('13:30');
    expect(values(control.querySelector('.hm-minute'))[0]).toBe('30');

    control.setTimes(timesBetween('14:00', '18:00'));
    expect(control.getValue()).toBe('');
    expect(values(hour)[0]).toBe('14');
  });

  test('選べる時刻がなければ時も選べない', () => {
    control.setTimes([]);
    expect(hour.disabled).toBe(true);
    expect(minute.disabled).toBe(true);
  });
});
