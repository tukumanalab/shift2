import request from 'supertest';
import express, { Express } from 'express';
import shiftsRouter from '../../routes/shifts';
import { ShiftModel } from '../../models/Shift';
import { CapacitySettingModel } from '../../models/CapacitySetting';
import { CalendarService } from '../../services/CalendarService';

// Mock uuid
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'mock-uuid')
}));

// Mock ShiftModel, CapacitySettingModel, and CalendarService
jest.mock('../../models/Shift');
jest.mock('../../models/CapacitySetting');
jest.mock('../../services/CalendarService');
// db.transaction のモック: 実行中のトランザクション ID を mockTx.current に記録する
const mockTx = { current: null as number | null, seq: 0 };
jest.mock('../../database/db', () => ({
  __esModule: true,
  default: {
    transaction: jest.fn((fn: (...args: any[]) => any) => {
      const run = (...args: any[]) => {
        const prev = mockTx.current;
        mockTx.current = ++mockTx.seq;
        try {
          return fn(...args);
        } finally {
          mockTx.current = prev;
        }
      };
      return Object.assign(run, { immediate: run, deferred: run, exclusive: run });
    }),
    prepare: jest.fn().mockReturnValue({
      all: jest.fn().mockReturnValue([]),
      run: jest.fn()
    })
  }
}));

describe('Shifts API Routes', () => {
  let app: Express;
  let consoleErrorSpy: jest.SpyInstance;
  let consoleLogSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();

    // Suppress console output during tests
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    app = express();
    app.use(express.json());
    app.use('/api/shifts', shiftsRouter);
  });

  afterEach(() => {
    // Restore console methods
    consoleErrorSpy.mockRestore();
    consoleLogSpy.mockRestore();
  });

  describe('GET /api/shifts', () => {
    test('すべてのシフトを取得', async () => {
      const mockShifts = [
        {
          uuid: 'shift-1',
          user_id: 'user-1',
          user_name: 'ユーザー1',
          date: '2026-02-15',
          time_slot: '13:00-13:30'
        },
        {
          uuid: 'shift-2',
          user_id: 'user-2',
          user_name: 'ユーザー2',
          date: '2026-02-16',
          time_slot: '14:00-14:30'
        }
      ];

      (ShiftModel.getAll as jest.Mock).mockReturnValue(mockShifts);

      const response = await request(app).get('/api/shifts');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockShifts);
      expect(ShiftModel.getAll).toHaveBeenCalled();
    });

    test('nickname/real_nameフィールドを含むシフトデータを返す', async () => {
      const mockShifts = [
        {
          uuid: 'shift-1',
          user_id: 'user-1',
          user_name: 'ユーザー1',
          date: '2026-02-15',
          time_slot: '13:00-13:30',
          nickname: 'ニック',
          real_name: '本名太郎'
        },
        {
          uuid: 'shift-2',
          user_id: 'user-2',
          user_name: 'ユーザー2',
          date: '2026-02-16',
          time_slot: '14:00-14:30',
          nickname: null,
          real_name: null
        }
      ];

      (ShiftModel.getAll as jest.Mock).mockReturnValue(mockShifts);

      const response = await request(app).get('/api/shifts');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data[0].nickname).toBe('ニック');
      expect(response.body.data[0].real_name).toBe('本名太郎');
      expect(response.body.data[1].nickname).toBeNull();
      expect(response.body.data[1].real_name).toBeNull();
    });

    test('特定のユーザーのシフトを取得', async () => {
      const mockShifts = [
        {
          uuid: 'shift-1',
          user_id: 'user-1',
          user_name: 'ユーザー1',
          date: '2026-02-15',
          time_slot: '13:00-13:30'
        }
      ];

      (ShiftModel.getByUserId as jest.Mock).mockReturnValue(mockShifts);

      const response = await request(app).get('/api/shifts?userId=user-1');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockShifts);
      expect(ShiftModel.getByUserId).toHaveBeenCalledWith('user-1');
    });

    test('特定の日付のシフトを取得', async () => {
      const mockShifts = [
        {
          uuid: 'shift-1',
          user_id: 'user-1',
          user_name: 'ユーザー1',
          date: '2026-02-15',
          time_slot: '13:00-13:30'
        }
      ];

      (ShiftModel.getByDate as jest.Mock).mockReturnValue(mockShifts);

      const response = await request(app).get('/api/shifts?date=2026-02-15');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockShifts);
      expect(ShiftModel.getByDate).toHaveBeenCalledWith('2026-02-15');
    });

    test('特定のユーザーと日付のシフトを取得', async () => {
      const mockShifts = [
        {
          uuid: 'shift-1',
          user_id: 'user-1',
          user_name: 'ユーザー1',
          date: '2026-02-15',
          time_slot: '13:00-13:30'
        }
      ];

      (ShiftModel.getByUserIdAndDate as jest.Mock).mockReturnValue(mockShifts);

      const response = await request(app).get('/api/shifts?userId=user-1&date=2026-02-15');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockShifts);
      expect(ShiftModel.getByUserIdAndDate).toHaveBeenCalledWith('user-1', '2026-02-15');
    });

    test('日付範囲でシフトを取得', async () => {
      const mockShifts = [
        {
          uuid: 'shift-1',
          user_id: 'user-1',
          user_name: 'ユーザー1',
          date: '2026-02-15',
          time_slot: '13:00-13:30'
        }
      ];

      (ShiftModel.getByDateRange as jest.Mock).mockReturnValue(mockShifts);

      const response = await request(app).get('/api/shifts?startDate=2026-02-01&endDate=2026-02-28');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockShifts);
      expect(ShiftModel.getByDateRange).toHaveBeenCalledWith('2026-02-01', '2026-02-28');
    });

    test('内部エラー時は500エラー', async () => {
      (ShiftModel.getAll as jest.Mock).mockImplementation(() => {
        throw new Error('Database error');
      });

      const response = await request(app).get('/api/shifts');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('サーバーエラーが発生しました');
    });
  });

  describe('GET /api/shifts/counts', () => {
    test('すべての日付のシフトカウントを取得', async () => {
      const mockCounts = {
        '2026-02-15': {
          '13:00-13:30': 2,
          '14:00-14:30': 3
        }
      };

      (ShiftModel.getShiftCounts as jest.Mock).mockReturnValue(mockCounts);

      const response = await request(app).get('/api/shifts/counts');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockCounts);
      expect(ShiftModel.getShiftCounts).toHaveBeenCalled();
    });

    test('特定の日付のシフトカウントを取得', async () => {
      const mockDateCounts = {
        '13:00-13:30': 2,
        '14:00-14:30': 3
      };

      (ShiftModel.getShiftCountsByDate as jest.Mock).mockReturnValue(mockDateCounts);

      const response = await request(app).get('/api/shifts/counts?date=2026-02-15');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({ '2026-02-15': mockDateCounts });
      expect(ShiftModel.getShiftCountsByDate).toHaveBeenCalledWith('2026-02-15');
    });

    test('内部エラー時は500エラー', async () => {
      (ShiftModel.getShiftCounts as jest.Mock).mockImplementation(() => {
        throw new Error('Database error');
      });

      const response = await request(app).get('/api/shifts/counts');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('サーバーエラーが発生しました');
    });
  });

  describe('GET /api/shifts/:uuid', () => {
    test('特定のシフトを取得', async () => {
      const mockShift = {
        uuid: 'shift-1',
        user_id: 'user-1',
        user_name: 'ユーザー1',
        date: '2026-02-15',
        time_slot: '13:00-13:30'
      };

      (ShiftModel.getByUuid as jest.Mock).mockReturnValue(mockShift);

      const response = await request(app).get('/api/shifts/shift-1');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockShift);
      expect(ShiftModel.getByUuid).toHaveBeenCalledWith('shift-1');
    });

    test('シフトが存在しない場合は404エラー', async () => {
      (ShiftModel.getByUuid as jest.Mock).mockReturnValue(null);

      const response = await request(app).get('/api/shifts/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('指定されたシフトが見つかりません');
    });

    test('内部エラー時は500エラー', async () => {
      (ShiftModel.getByUuid as jest.Mock).mockImplementation(() => {
        throw new Error('Database error');
      });

      const response = await request(app).get('/api/shifts/shift-1');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('サーバーエラーが発生しました');
    });
  });

  describe('POST /api/shifts/check-duplicate', () => {
    test('重複をチェック（重複あり）', async () => {
      (ShiftModel.checkDuplicate as jest.Mock).mockReturnValue(true);

      const response = await request(app)
        .post('/api/shifts/check-duplicate')
        .send({
          userId: 'user-1',
          date: '2026-02-15',
          timeSlot: '13:00-13:30'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.isDuplicate).toBe(true);
      expect(ShiftModel.checkDuplicate).toHaveBeenCalledWith('user-1', '2026-02-15', '13:00-13:30');
    });

    test('重複をチェック（重複なし）', async () => {
      (ShiftModel.checkDuplicate as jest.Mock).mockReturnValue(false);

      const response = await request(app)
        .post('/api/shifts/check-duplicate')
        .send({
          userId: 'user-1',
          date: '2026-02-15',
          timeSlot: '13:00-13:30'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.isDuplicate).toBe(false);
    });

    test('必須フィールドが不足している場合は400エラー', async () => {
      const response = await request(app)
        .post('/api/shifts/check-duplicate')
        .send({
          userId: 'user-1',
          date: '2026-02-15'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('userId, date, timeSlotは必須です');
    });

    test('内部エラー時は500エラー', async () => {
      (ShiftModel.checkDuplicate as jest.Mock).mockImplementation(() => {
        throw new Error('Database error');
      });

      const response = await request(app)
        .post('/api/shifts/check-duplicate')
        .send({
          userId: 'user-1',
          date: '2026-02-15',
          timeSlot: '13:00-13:30'
        });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('サーバーエラーが発生しました');
    });
  });

  describe('POST /api/shifts/check-multiple-duplicates', () => {
    test('複数時間枠の重複をチェック', async () => {
      const mockDuplicates = {
        '13:00-13:30': true,
        '14:00-14:30': false,
        '15:00-15:30': false
      };

      (ShiftModel.checkMultipleDuplicates as jest.Mock).mockReturnValue(mockDuplicates);

      const response = await request(app)
        .post('/api/shifts/check-multiple-duplicates')
        .send({
          userId: 'user-1',
          date: '2026-02-15',
          timeSlots: ['13:00-13:30', '14:00-14:30', '15:00-15:30']
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.duplicates).toEqual(mockDuplicates);
      expect(ShiftModel.checkMultipleDuplicates).toHaveBeenCalledWith(
        'user-1',
        '2026-02-15',
        ['13:00-13:30', '14:00-14:30', '15:00-15:30']
      );
    });

    test('必須フィールドが不足している場合は400エラー', async () => {
      const response = await request(app)
        .post('/api/shifts/check-multiple-duplicates')
        .send({
          userId: 'user-1',
          date: '2026-02-15'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('userId, date, timeSlotsは必須です');
    });

    test('timeSlotsが配列でない場合は400エラー', async () => {
      const response = await request(app)
        .post('/api/shifts/check-multiple-duplicates')
        .send({
          userId: 'user-1',
          date: '2026-02-15',
          timeSlots: '13:00-13:30'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('userId, date, timeSlotsは必須です');
    });
  });

  /**
   * その日の人数設定と既存シフトをモックする
   * @param capacity null の場合は曜日デフォルト
   * @param existing [user_id, time_slot] の配列
   */
  const mockDay = (capacity: number | null, existing: Array<[string, string]> = []) => {
    (CapacitySettingModel.getByDate as jest.Mock).mockReturnValue(
      capacity === null ? null : { id: 1, date: '', capacity, memo: null, user_id: null, user_name: null, created_at: '', updated_at: '' }
    );
    (ShiftModel.getByDate as jest.Mock).mockReturnValue(
      existing.map(([user_id, time_slot], i) => ({
        uuid: `existing-${i}`,
        user_id,
        user_name: user_id,
        date: '2026-02-16',
        time_slot,
      }))
    );
  };

  describe('POST /api/shifts', () => {
    const post = (body: object) => request(app).post('/api/shifts').send(body);
    const base = { user_id: 'user-1', user_name: 'ユーザー1', date: '2026-02-16' };

    test('シフトを作成（カレンダー同期成功）', async () => {
      const mockShift = { uuid: 'shift-1', ...base, time_slot: '13:00-13:30' };
      mockDay(3);
      (ShiftModel.create as jest.Mock).mockReturnValue(mockShift);
      (CalendarService.addShiftToCalendar as jest.Mock).mockResolvedValue({ success: true, eventId: 'calendar-event-1' });

      const response = await post({ ...base, time_slot: '13:00-13:30' });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockShift);
      expect(response.body.calendarSync).toBe('success');
      expect(ShiftModel.create).toHaveBeenCalled();
      expect(CalendarService.addShiftToCalendar).toHaveBeenCalled();
    });

    test('重なり・人数のチェックと作成を同じトランザクション内で行う（同時申請対策）', async () => {
      mockDay(3);
      let checkedIn: number | null = null;
      let createdIn: number | null = null;
      (ShiftModel.getByDate as jest.Mock).mockImplementation(() => { checkedIn = mockTx.current; return []; });
      (ShiftModel.create as jest.Mock).mockImplementation((data: any) => { createdIn = mockTx.current; return { uuid: 'shift-1', ...data }; });
      (CalendarService.addShiftToCalendar as jest.Mock).mockResolvedValue({ success: true });

      const response = await post({ ...base, time_slot: '13:00-14:00' });

      expect(response.status).toBe(201);
      expect(checkedIn).not.toBeNull();
      expect(createdIn).toBe(checkedIn);
    });

    test('5分刻みの任意の時間帯で作成できる', async () => {
      mockDay(3);
      (ShiftModel.create as jest.Mock).mockReturnValue({ uuid: 'shift-1', ...base, time_slot: '13:15-15:40' });
      (CalendarService.addShiftToCalendar as jest.Mock).mockResolvedValue({ success: true });

      const response = await post({ ...base, time_slot: '13:15-15:40' });

      expect(response.status).toBe(201);
      expect(ShiftModel.create).toHaveBeenCalledWith({ ...base, time_slot: '13:15-15:40' });
    });

    test('必須フィールドが不足している場合は400エラー', async () => {
      const response = await post({ user_id: 'user-1', date: '2026-02-16' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('必須フィールドが不足しています');
    });

    test.each([
      ['5分刻みでない', '13:03-14:00'],
      ['13:00より前', '12:30-14:00'],
      ['18:00より後', '17:00-18:30'],
      ['開始が終了以降', '15:00-14:00'],
      ['形式不正', 'foo'],
    ])('時間帯が不正（%s）な場合は400エラー', async (_label, timeSlot) => {
      mockDay(3);

      const response = await post({ ...base, time_slot: timeSlot });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_time_slot');
      expect(ShiftModel.create).not.toHaveBeenCalled();
    });

    test('自分の既存シフトと時間が重なる場合は409エラー（duplicate）', async () => {
      mockDay(3, [['user-1', '13:00-13:30']]);

      const response = await post({ ...base, time_slot: '13:15-14:00' });

      expect(response.status).toBe(409);
      expect(response.body.error).toBe('duplicate');
      expect(ShiftModel.create).not.toHaveBeenCalled();
    });

    test('自分の既存シフトと端で接するだけなら作成できる', async () => {
      mockDay(3, [['user-1', '13:00-13:30']]);
      (ShiftModel.create as jest.Mock).mockReturnValue({ uuid: 'shift-1', ...base, time_slot: '13:30-14:00' });
      (CalendarService.addShiftToCalendar as jest.Mock).mockResolvedValue({ success: true });

      const response = await post({ ...base, time_slot: '13:30-14:00' });

      expect(response.status).toBe(201);
    });

    test('シフト作成失敗時は500エラー', async () => {
      mockDay(3);
      (ShiftModel.create as jest.Mock).mockReturnValue(null);

      const response = await post({ ...base, time_slot: '13:00-13:30' });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('シフトの作成に失敗しました');
    });

    test('時間帯の一部でも満員なら409エラー（capacity_settings設定あり）', async () => {
      // 14:00-14:30 だけ 2 人で満員
      mockDay(2, [['user-2', '14:00-14:30'], ['user-3', '13:00-14:30']]);

      const response = await post({ ...base, time_slot: '13:45-15:00' });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('capacity_exceeded');
    });

    test('人数制限を超える場合は409エラー（デフォルト容量を使用）', async () => {
      // 2026-02-18（水曜日）→ デフォルト容量=2
      mockDay(null, [['user-2', '13:00-13:30'], ['user-3', '13:00-13:30']]);

      const response = await post({ ...base, date: '2026-02-18', time_slot: '13:00-13:30' });

      expect(response.status).toBe(409);
      expect(response.body.error).toBe('capacity_exceeded');
    });

    test('同時刻に重ならなければ人数を合算しない', async () => {
      // capacity=2、既存の 2 人は時間がずれているので 13:00-14:00 のどの時点でも 1 人
      mockDay(2, [['user-2', '13:00-13:30'], ['user-3', '13:30-14:00']]);
      (ShiftModel.create as jest.Mock).mockReturnValue({ uuid: 'shift-1', ...base, time_slot: '13:00-14:00' });
      (CalendarService.addShiftToCalendar as jest.Mock).mockResolvedValue({ success: true });

      const response = await post({ ...base, time_slot: '13:00-14:00' });

      expect(response.status).toBe(201);
    });

    test('容量0の日にはシフトを作成できない', async () => {
      // 2026-02-15（日曜日）→ デフォルト容量=0
      mockDay(null);

      const response = await post({ ...base, date: '2026-02-15', time_slot: '13:00-13:30' });

      expect(response.status).toBe(409);
      expect(response.body.error).toBe('capacity_exceeded');
    });
  });

  describe('POST /api/shifts/multiple', () => {
    const post = (body: object) => request(app).post('/api/shifts/multiple').send(body);
    const base = { user_id: 'user-1', user_name: 'ユーザー1', date: '2026-02-16' };

    beforeEach(() => {
      (ShiftModel.bulkCreate as jest.Mock).mockImplementation((shifts: any[]) => ({
        success: shifts.length,
        failed: 0,
        duplicates: 0,
        created: shifts.map((s, i) => ({ uuid: `new-${i}`, ...s })),
      }));
      (CalendarService.syncShiftsForUserAndDate as jest.Mock).mockResolvedValue({ success: true });
    });

    test('重なり・人数のチェックと一括作成を同じトランザクション内で行う（同時申請対策）', async () => {
      mockDay(3);
      let checkedIn: number | null = null;
      let createdIn: number | null = null;
      (ShiftModel.getByDate as jest.Mock).mockImplementation(() => { checkedIn = mockTx.current; return []; });
      (ShiftModel.bulkCreate as jest.Mock).mockImplementation((shifts: any[]) => {
        createdIn = mockTx.current;
        return { success: shifts.length, failed: 0, duplicates: 0, created: [] };
      });

      const response = await post({ ...base, time_slots: ['13:00-14:00'] });

      expect(response.status).toBe(200);
      expect(checkedIn).not.toBeNull();
      expect(createdIn).toBe(checkedIn);
    });

    test('複数シフトを一括作成し、自分の既存シフトと重なるものは duplicates になる', async () => {
      mockDay(3, [['user-1', '15:00-15:30']]);

      const response = await post({ ...base, time_slots: ['13:00-13:30', '14:00-14:30', '15:00-15:30'] });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.result.success).toBe(2);
      expect(response.body.duplicates).toEqual(['15:00-15:30']);
      expect(response.body.processed).toEqual(['13:00-13:30', '14:00-14:30']);
      expect(response.body.message).toContain('2件');
    });

    test('開始・終了時刻で指定した 1 つの時間帯を作成できる', async () => {
      mockDay(3);

      const response = await post({ ...base, time_slots: ['13:15-15:40'] });

      expect(response.status).toBe(200);
      expect(response.body.processed).toEqual(['13:15-15:40']);
      expect(ShiftModel.bulkCreate).toHaveBeenCalledWith([{ ...base, time_slot: '13:15-15:40' }]);
    });

    test('必須フィールドが不足している場合は400エラー', async () => {
      const response = await post({ user_id: 'user-1', date: '2026-02-16' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('必須フィールドが不足しています');
    });

    test('不正な時間帯が含まれる場合は400エラー', async () => {
      mockDay(3);

      const response = await post({ ...base, time_slots: ['13:00-13:30', '13:02-14:00'] });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_time_slot');
      expect(ShiftModel.bulkCreate).not.toHaveBeenCalled();
    });

    test('人数制限を超える時間帯は除外される（一括作成）', async () => {
      mockDay(2, [['user-2', '13:00-13:30'], ['user-3', '13:00-13:30'], ['user-2', '14:00-14:30']]);

      const response = await post({ ...base, time_slots: ['13:00-13:30', '14:00-14:30'] });

      expect(response.status).toBe(200);
      expect(response.body.capacityExceeded).toEqual(['13:00-13:30']);
      expect(response.body.processed).toEqual(['14:00-14:30']);
    });

    test('すべての時間帯が人数制限超過の場合', async () => {
      mockDay(1, [['user-1', '13:00-13:30'], ['user-3', '14:00-14:30']]);

      const response = await post({ ...base, user_id: 'user-2', time_slots: ['13:00-13:30', '14:00-14:30'] });

      expect(response.status).toBe(200);
      expect(response.body.capacityExceeded).toEqual(['13:00-13:30', '14:00-14:30']);
      expect(response.body.processed).toEqual([]);
    });

    test('同じリクエスト内で互いに重なる時間帯は後のものを duplicates にする', async () => {
      mockDay(3);

      const response = await post({ ...base, time_slots: ['13:00-14:00', '13:30-14:30'] });

      expect(response.body.processed).toEqual(['13:00-14:00']);
      expect(response.body.duplicates).toEqual(['13:30-14:30']);
    });
  });

  describe('DELETE /api/shifts/:uuid', () => {
    test('シフトを削除', async () => {
      const mockShift = {
        uuid: 'shift-1',
        user_id: 'user-1',
        date: '2026-02-15',
        time_slot: '13:00-13:30',
        calendar_event_id: null
      };

      (ShiftModel.getByUuid as jest.Mock).mockReturnValue(mockShift);
      (ShiftModel.delete as jest.Mock).mockReturnValue(true);
      (CalendarService.deleteCalendarEvent as jest.Mock).mockResolvedValue({ success: true });
      (CalendarService.createEventForShifts as jest.Mock).mockResolvedValue({ success: true });

      const response = await request(app).delete('/api/shifts/shift-1');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('シフトを削除しました');
      expect(ShiftModel.delete).toHaveBeenCalledWith('shift-1');
    });

    test('シフトが存在しない場合は404エラー', async () => {
      (ShiftModel.getByUuid as jest.Mock).mockReturnValue(null);

      const response = await request(app).delete('/api/shifts/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('指定されたシフトが見つかりません');
    });

    test('シフト削除失敗時は500エラー', async () => {
      const mockShift = {
        uuid: 'shift-1',
        user_id: 'user-1',
        date: '2026-02-15',
        time_slot: '13:00-13:30'
      };

      (ShiftModel.getByUuid as jest.Mock).mockReturnValue(mockShift);
      (ShiftModel.delete as jest.Mock).mockReturnValue(false);

      const response = await request(app).delete('/api/shifts/shift-1');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('シフトの削除に失敗しました');
    });
  });

  describe('POST /api/shifts/delete-multiple', () => {
    test('複数シフトを一括削除', async () => {
      const mockShift1 = {
        uuid: 'shift-1',
        user_id: 'user-1',
        date: '2026-02-15',
        time_slot: '13:00-13:30',
        calendar_event_id: 'event-1'
      };

      const mockShift2 = {
        uuid: 'shift-2',
        user_id: 'user-1',
        date: '2026-02-15',
        time_slot: '14:00-14:30',
        calendar_event_id: 'event-2'
      };

      (ShiftModel.getByUuid as jest.Mock)
        .mockReturnValueOnce(mockShift1)
        .mockReturnValueOnce(mockShift2);
      (ShiftModel.deleteMultiple as jest.Mock).mockReturnValue({
        success: 2,
        failed: 0
      });
      (CalendarService.deleteCalendarEvent as jest.Mock).mockResolvedValue({ success: true });
      (CalendarService.syncShiftsForUserAndDate as jest.Mock).mockResolvedValue({ success: true });

      const response = await request(app)
        .post('/api/shifts/delete-multiple')
        .send({
          uuids: ['shift-1', 'shift-2']
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.deletedCount).toBe(2);
      expect(response.body.message).toContain('2件');
    });

    test('UUIDの配列が必要な場合は400エラー', async () => {
      const response = await request(app)
        .post('/api/shifts/delete-multiple')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('UUIDの配列が必要です');
    });
  });
});
