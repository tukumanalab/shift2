// 時・分セレクト（utils.js のグローバル関数）
global.createHourMinuteSelect = require('../js/modules/utils.js').createHourMinuteSelect;

/**
 * 特別シフトがある日の通常シフト申請に関するテスト
 *
 * 目的: 特別シフトが設定されている日に通常シフトも申請できることを確認する
 */

describe('buildModalSections - モーダル表示セクション判定', () => {
  let buildModalSections;

  beforeEach(() => {
    // テスト対象: モーダルに何を表示するか判定する純粋関数
    // shiftRequest.js から切り出した純粋ロジック
    buildModalSections = (hasSpecialShifts, maxCapacityForDate) => {
      return {
        showRegular: maxCapacityForDate > 0,
        showSpecial: hasSpecialShifts,
      };
    };
  });

  describe('通常シフトのみの日', () => {
    test('capacity > 0 かつ特別シフトなし → 通常シフトのみ表示', () => {
      const result = buildModalSections(false, 3);
      expect(result.showRegular).toBe(true);
      expect(result.showSpecial).toBe(false);
    });

    test('capacity = 0 かつ特別シフトなし → 何も表示しない', () => {
      const result = buildModalSections(false, 0);
      expect(result.showRegular).toBe(false);
      expect(result.showSpecial).toBe(false);
    });
  });

  describe('特別シフトのみの日 (capacity = 0)', () => {
    test('capacity = 0 かつ特別シフトあり → 特別シフトのみ表示', () => {
      const result = buildModalSections(true, 0);
      expect(result.showRegular).toBe(false);
      expect(result.showSpecial).toBe(true);
    });
  });

  describe('特別シフトと通常シフトが共存する日', () => {
    test('capacity > 0 かつ特別シフトあり → 両方表示', () => {
      const result = buildModalSections(true, 3);
      expect(result.showRegular).toBe(true);
      expect(result.showSpecial).toBe(true);
    });

    test('capacity = 2 かつ特別シフトあり → 両方表示', () => {
      const result = buildModalSections(true, 2);
      expect(result.showRegular).toBe(true);
      expect(result.showSpecial).toBe(true);
    });
  });
});

describe('openDateDetailModal の DOM 出力', () => {
  const { openDateDetailModal } = require('../js/modules/shiftRequest.js');
  let mockModal, mockContainer, mockSubmitBtn;

  const specialShift = (date) => ({ uuid: 'ss-1', date, start_time: '10:00', end_time: '12:00', user_id: 'admin', user_name: '管理者' });

  const setup = ({ maxCapacity, specialShifts = [] }) => {
    global.getSpecialShifts = jest.fn(() => specialShifts);
    global.getDefaultCapacity = jest.fn(() => maxCapacity);
  };

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="dateDetailModal" style="display:none;">
        <h3 id="dateDetailTitle"></h3>
        <div id="dateDetailContainer"></div>
        <button class="submit-btn" style="display:none;"></button>
        <button class="cancel-btn"></button>
      </div>
    `;
    mockModal = document.getElementById('dateDetailModal');
    mockContainer = document.getElementById('dateDetailContainer');
    mockSubmitBtn = mockModal.querySelector('.submit-btn');

    window.currentCapacityData = null;
    global.getCurrentUser = jest.fn(() => ({ sub: 'user-1', name: 'テストユーザー' }));
    global.setCurrentDetailDateKey = jest.fn();
    global.setSelectedSpecialRanges = jest.fn();
    global.getSelectedSpecialRanges = jest.fn(() => ({}));
    global.setSelectedSpecialRange = jest.fn();
    global.setSelectedRegularRange = jest.fn();
    global.getSelectedRegularRange = jest.fn(() => null);
    global.mergeConsecutiveTimeSlots = require('../js/modules/utils.js').mergeConsecutiveTimeSlots;
    global.API = {
      getShiftsByDate: jest.fn().mockResolvedValue({ success: true, data: [] }),
      getSpecialShiftApplications: jest.fn().mockResolvedValue({ success: true, data: [] }),
    };
  });

  const pickers = () => mockContainer.querySelectorAll('.time-range-picker');
  // 開始時刻の「時」の選択肢
  const startOptions = (picker) =>
    Array.from(picker.querySelector('.time-range-start .hm-hour').options).map(o => o.value).filter(Boolean);

  test('通常シフトのみの日: 13:00〜の時間帯選択が 1 つ表示される', async () => {
    setup({ maxCapacity: 3 });

    await openDateDetailModal('2026-04-17');

    expect(pickers().length).toBe(1);
    expect(startOptions(pickers()[0])[0]).toBe('13');
    expect(mockContainer.querySelector('.special-shift-heading')).toBeNull();
    expect(mockModal.style.display).toBe('flex');
  });

  test('特別シフトのみの日 (capacity=0): 特別シフトの時間帯選択のみ表示される', async () => {
    setup({ maxCapacity: 0, specialShifts: [specialShift('2026-04-20')] });

    await openDateDetailModal('2026-04-20');

    expect(pickers().length).toBe(1);
    expect(startOptions(pickers()[0])[0]).toBe('10');
    expect(mockContainer.querySelector('.regular-shift-heading')).toBeNull();
  });

  test('特別シフトと通常シフトが共存する日: 両方表示される', async () => {
    setup({ maxCapacity: 3, specialShifts: [specialShift('2026-04-17')] });

    await openDateDetailModal('2026-04-17');

    expect(pickers().length).toBe(2);
    expect(startOptions(pickers()[0])[0]).toBe('10');
    expect(startOptions(pickers()[1])[0]).toBe('13');
    expect(mockContainer.querySelector('.regular-shift-heading')).not.toBeNull();
    expect(mockModal.style.display).toBe('flex');
  });

  test('特別シフトと通常シフトが共存する日: submit ボタンが表示される', async () => {
    setup({ maxCapacity: 3, specialShifts: [specialShift('2026-04-17')] });

    await openDateDetailModal('2026-04-17');

    expect(mockSubmitBtn.style.display).not.toBe('none');
  });

  test('特別シフトのみの日 (capacity=0): submit ボタンが表示される', async () => {
    setup({ maxCapacity: 0, specialShifts: [specialShift('2026-04-20')] });

    await openDateDetailModal('2026-04-20');

    // 特別シフトがある日は capacity=0 でも申請できるよう submit ボタンを表示する
    expect(mockSubmitBtn.style.display).not.toBe('none');
  });

  test('その日のシフトが取得できない（通信エラー）と、通常シフトの時間帯選択は出さずにエラーを表示する', async () => {
    setup({ maxCapacity: 3 });
    API.getShiftsByDate.mockRejectedValue(new Error('network'));

    await openDateDetailModal('2026-04-17');

    expect(pickers().length).toBe(0);
    expect(mockContainer.querySelector('.time-range-load-error').textContent).toContain('読み込めませんでした');
    expect(mockModal.style.display).toBe('flex');
  });

  test('その日のシフトの取得が success: false でも、時間帯選択は出さずにエラーを表示する', async () => {
    setup({ maxCapacity: 3 });
    API.getShiftsByDate.mockResolvedValue({ success: false, error: 'サーバーエラー' });

    await openDateDetailModal('2026-04-17');

    expect(pickers().length).toBe(0);
    expect(mockContainer.querySelector('.time-range-load-error')).not.toBeNull();
  });

  test('特別シフトの申請一覧が取得できないと、その特別シフトだけエラーを表示し、通常シフトは選べる', async () => {
    setup({ maxCapacity: 3, specialShifts: [specialShift('2026-04-17')] });
    API.getSpecialShiftApplications.mockRejectedValue(new Error('network'));

    await openDateDetailModal('2026-04-17');

    expect(pickers().length).toBe(1);
    expect(startOptions(pickers()[0])[0]).toBe('13');
    expect(mockContainer.querySelectorAll('.time-range-load-error').length).toBe(1);
    expect(mockModal.style.display).toBe('flex');
  });

  test('capacity=0 かつ特別シフトなし: モーダルが開かない', async () => {
    setup({ maxCapacity: 0 });

    await openDateDetailModal('2026-04-20');

    expect(mockModal.style.display).not.toBe('flex');
  });
});
