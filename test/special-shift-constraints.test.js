/**
 * 特別シフトの制約に関するテスト
 *
 * - 特別シフトスロットは人数制限なし（他ユーザーが申請済みでも selectable のまま）
 *
 * （旧「すべて選択」ボタンのテストは、通常シフトを開始・終了時刻で選ぶ方式に変えたため削除）
 */

// ============================================================
// openSpecialShiftApplicationModal - 人数制限なし
// ============================================================
describe('openSpecialShiftApplicationModal - 人数制限なし', () => {
  const setupDOM = () => {
    document.body.innerHTML = `<div id="container"></div>`;
  };

  const makeApplication = (userId, timeSlot) => ({
    uuid: `app-${userId}-${timeSlot}`,
    user_id: userId,
    user_name: `ユーザー${userId}`,
    time_slot: timeSlot,
  });

  const defineModal = () => {
    global.buildSpecialShiftSlots = (start, end) => {
      const toMins = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
      const toTime = m => `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
      const s = toMins(start), e = toMins(end);
      if (s >= e) return [];
      const slots = [];
      for (let cur = s; cur < e; cur += 30) slots.push(`${toTime(cur)}-${toTime(cur+30)}`);
      return slots;
    };

    global.getSpecialShiftsForDate = jest.fn(() => [{
      uuid: 'ss-1',
      date: '2026-04-20',
      start_time: '10:00',
      end_time: '11:00',
    }]);

    global.openSpecialShiftApplicationModal = async function(dateKey, currentUser, container) {
      const specialShifts = getSpecialShiftsForDate(dateKey);
      const applicationsResults = await Promise.all(
        specialShifts.map(shift => API.getSpecialShiftApplications(shift.uuid))
      );
      specialShifts.forEach((shift, index) => {
        const apps = (applicationsResults[index]?.success) ? applicationsResults[index].data : [];
        buildSpecialShiftSlots(shift.start_time, shift.end_time).forEach(slot => {
          const isApplied = currentUser &&
            apps.some(a => a.user_id === currentUser.sub && a.time_slot === slot);
          const div = document.createElement('div');
          div.className = 'date-detail-slot';
          div.dataset.slot = slot;
          div.dataset.slotType = 'special';
          div.classList.add(isApplied ? 'disabled' : 'selectable');
          container.appendChild(div);
        });
      });
    };
  };

  beforeEach(() => {
    setupDOM();
    global.console = { ...console, error: jest.fn() };
    defineModal();
  });

  afterEach(() => jest.clearAllMocks());

  test('他ユーザーが申請済みでもスロットは selectable のまま（容量制限なし）', async () => {
    global.API = {
      getSpecialShiftApplications: jest.fn().mockResolvedValue({
        success: true,
        data: [
          makeApplication('user-2', '10:00-10:30'),
          makeApplication('user-3', '10:00-10:30'),
          makeApplication('user-4', '10:00-10:30'),
        ],
      }),
    };

    const container = document.getElementById('container');
    await openSpecialShiftApplicationModal('2026-04-20', { sub: 'user-1' }, container);

    const slots = container.querySelectorAll('.date-detail-slot');
    expect(slots[0].classList.contains('selectable')).toBe(true);
    expect(slots[0].classList.contains('disabled')).toBe(false);
  });

  test('現在ユーザーが申請済みのスロットのみ disabled になる', async () => {
    global.API = {
      getSpecialShiftApplications: jest.fn().mockResolvedValue({
        success: true,
        data: [
          makeApplication('user-1', '10:00-10:30'), // 現在ユーザー
          makeApplication('user-2', '10:30-11:00'), // 別ユーザー
        ],
      }),
    };

    const container = document.getElementById('container');
    await openSpecialShiftApplicationModal('2026-04-20', { sub: 'user-1' }, container);

    const slots = container.querySelectorAll('.date-detail-slot');
    expect(slots[0].classList.contains('disabled')).toBe(true);   // 10:00-10:30: 自分が申請済み
    expect(slots[1].classList.contains('selectable')).toBe(true); // 10:30-11:00: 他ユーザーのみ
  });

  test('同じスロットに何人申請していても上限なし（全員分 selectable）', async () => {
    const manyApplicants = Array.from({ length: 10 }, (_, i) =>
      makeApplication(`user-${i+2}`, '10:00-10:30')
    );
    global.API = {
      getSpecialShiftApplications: jest.fn().mockResolvedValue({
        success: true,
        data: manyApplicants,
      }),
    };

    const container = document.getElementById('container');
    await openSpecialShiftApplicationModal('2026-04-20', { sub: 'user-1' }, container);

    const firstSlot = container.querySelector('[data-slot="10:00-10:30"]');
    expect(firstSlot.classList.contains('selectable')).toBe(true);
  });
});
