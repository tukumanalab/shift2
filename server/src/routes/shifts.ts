import express from 'express';
import { ShiftModel } from '../models/Shift';
import { CapacitySettingModel } from '../models/CapacitySetting';
import { CalendarService } from '../services/CalendarService';
import db from '../database/db';
import { isValidRegularShiftRange, rangesOverlap, getMaxConcurrentInRange } from '../utils/timeRange';

const router = express.Router();

/**
 * 曜日に基づくデフォルトの人数制限を取得
 */
function getDefaultCapacity(dayOfWeek: number): number {
  switch (dayOfWeek) {
    case 0: // 日曜日
    case 6: // 土曜日
      return 0;
    case 3: // 水曜日
      return 2;
    default: // 月火木金
      return 3;
  }
}

/**
 * 指定日付の人数制限を取得（capacity_settings優先、なければデフォルト）
 */
function getCapacityForDate(date: string): number {
  const setting = CapacitySettingModel.getByDate(date);
  if (setting) {
    return setting.capacity;
  }
  const dayOfWeek = new Date(date).getDay();
  return getDefaultCapacity(dayOfWeek);
}

interface ClassifiedSlots {
  capacity: number;
  available: string[];
  duplicates: string[];
  capacityExceeded: string[];
}

/**
 * 申請された時間帯を「作成可能 / 自分の既存シフトと重複 / 人数超過」に振り分ける
 * - 重複: 同じユーザーの既存シフト（または同じ申請内の先行時間帯）と時間が重なる
 * - 人数超過: 時間帯のどこか一時点でも、同時に入っている人数が容量に達している
 */
function classifyRequestedSlots(userId: string, date: string, timeSlots: string[]): ClassifiedSlots {
  const capacity = getCapacityForDate(date);
  const existing = ShiftModel.getByDate(date);
  const occupiedSlots = existing.map(s => s.time_slot);
  const mySlots = existing.filter(s => s.user_id === userId).map(s => s.time_slot);

  const available: string[] = [];
  const duplicates: string[] = [];
  const capacityExceeded: string[] = [];

  for (const slot of timeSlots) {
    if (mySlots.some(mine => rangesOverlap(mine, slot))) {
      duplicates.push(slot);
    } else if (getMaxConcurrentInRange(occupiedSlots, slot) >= capacity) {
      capacityExceeded.push(slot);
    } else {
      available.push(slot);
      mySlots.push(slot);
      occupiedSlots.push(slot);
    }
  }

  return { capacity, available, duplicates, capacityExceeded };
}

/**
 * GET /api/shifts
 * すべてのシフトを取得
 * クエリパラメータ:
 *   - userId: 特定のユーザーのシフトを取得
 *   - date: 特定の日付のシフトを取得
 *   - userId + date: 特定のユーザーの特定の日付のシフトを取得
 *   - startDate, endDate: 日付範囲で取得
 */
router.get('/', (req, res) => {
  try {
    const { userId, date, startDate, endDate } = req.query;

    let shifts;
    if (userId && date && typeof userId === 'string' && typeof date === 'string') {
      // userIdとdateの両方が指定された場合
      shifts = ShiftModel.getByUserIdAndDate(userId, date);
    } else if (userId && typeof userId === 'string') {
      shifts = ShiftModel.getByUserId(userId);
    } else if (date && typeof date === 'string') {
      shifts = ShiftModel.getByDate(date);
    } else if (startDate && endDate && typeof startDate === 'string' && typeof endDate === 'string') {
      shifts = ShiftModel.getByDateRange(startDate, endDate);
    } else {
      shifts = ShiftModel.getAll();
    }

    res.json({
      success: true,
      data: shifts
    });
  } catch (error) {
    console.error('Error getting shifts:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * GET /api/shifts/counts
 * シフト申請数を取得（日付と時間枠ごと）
 * クエリパラメータ:
 *   - date: 特定の日付のカウントのみを取得
 */
router.get('/counts', (req, res) => {
  try {
    const { date } = req.query;

    let counts;
    if (date && typeof date === 'string') {
      const dateCounts = ShiftModel.getShiftCountsByDate(date);
      counts = { [date]: dateCounts };
    } else {
      counts = ShiftModel.getShiftCounts();
    }

    res.json({
      success: true,
      data: counts
    });
  } catch (error) {
    console.error('Error getting shift counts:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * GET /api/shifts/:uuid
 * 特定のシフトを取得
 */
router.get('/:uuid', (req, res) => {
  try {
    const uuid = req.params.uuid as string;
    const shift = ShiftModel.getByUuid(uuid);

    if (!shift) {
      return res.status(404).json({
        success: false,
        error: '指定されたシフトが見つかりません'
      });
    }

    res.json({
      success: true,
      data: shift
    });
  } catch (error) {
    console.error('Error getting shift:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * POST /api/shifts/check-duplicate
 * 重複チェック（単一時間枠）
 */
router.post('/check-duplicate', (req, res) => {
  try {
    const { userId, date, timeSlot } = req.body;

    if (!userId || !date || !timeSlot) {
      return res.status(400).json({
        success: false,
        error: 'userId, date, timeSlotは必須です'
      });
    }

    const isDuplicate = ShiftModel.checkDuplicate(userId, date, timeSlot);

    res.json({
      success: true,
      isDuplicate
    });
  } catch (error) {
    console.error('Error checking duplicate:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * POST /api/shifts/check-multiple-duplicates
 * 複数時間枠の重複チェック
 */
router.post('/check-multiple-duplicates', (req, res) => {
  try {
    const { userId, date, timeSlots } = req.body;

    if (!userId || !date || !Array.isArray(timeSlots)) {
      return res.status(400).json({
        success: false,
        error: 'userId, date, timeSlotsは必須です'
      });
    }

    const duplicates = ShiftModel.checkMultipleDuplicates(userId, date, timeSlots);

    res.json({
      success: true,
      duplicates
    });
  } catch (error) {
    console.error('Error checking multiple duplicates:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * POST /api/shifts
 * シフトを作成
 */
router.post('/', async (req, res) => {
  try {
    const { user_id, user_name, date, time_slot } = req.body;

    // バリデーション
    if (!user_id || !user_name || !date || !time_slot) {
      return res.status(400).json({
        success: false,
        error: '必須フィールドが不足しています'
      });
    }

    if (!isValidRegularShiftRange(time_slot)) {
      return res.status(400).json({
        success: false,
        error: 'invalid_time_slot',
        message: '時間帯は 13:00〜18:00 の範囲で、5 分刻みで指定してください。'
      });
    }

    // 重なり・人数のチェックと作成をひとつの IMMEDIATE トランザクションで行い、
    // 同時に届いた申請がどちらもチェックを通って保存されるのを防ぐ
    const { capacity, duplicates, capacityExceeded, shift } = db.transaction(() => {
      const classified = classifyRequestedSlots(user_id, date, [time_slot]);
      const created = classified.available.length > 0
        ? ShiftModel.create({ user_id, user_name, date, time_slot })
        : null;
      return { ...classified, shift: created };
    }).immediate();

    if (duplicates.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'duplicate',
        message: `${date}の${time_slot}は既に申請済みの時間帯と重なっています。`
      });
    }

    if (capacityExceeded.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'capacity_exceeded',
        message: `${date}の${time_slot}は人数制限（${capacity}人）に達している時間があります。`
      });
    }

    if (!shift) {
      return res.status(500).json({
        success: false,
        error: 'シフトの作成に失敗しました'
      });
    }

    // カレンダーに同期（同期的に実行）
    let calendarSyncResult = null;
    if (shift.uuid) {
      calendarSyncResult = await CalendarService.addShiftToCalendar({
        uuid: shift.uuid,
        user_id,
        date,
        time_slot,
        type: 'shift'
      });

      if (!calendarSyncResult.success) {
        console.error('カレンダー同期エラー:', calendarSyncResult.error);
      }
    }

    res.status(201).json({
      success: true,
      data: shift,
      calendarSync: calendarSyncResult ? (calendarSyncResult.success ? 'success' : 'failed') : 'skipped',
      calendarError: calendarSyncResult?.error
    });
  } catch (error) {
    console.error('Error creating shift:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * POST /api/shifts/multiple
 * 複数シフトを一括作成
 */
router.post('/multiple', async (req, res) => {
  try {
    const { user_id, user_name, date, time_slots } = req.body;

    // バリデーション
    if (!user_id || !user_name || !date || !Array.isArray(time_slots) || time_slots.length === 0) {
      return res.status(400).json({
        success: false,
        error: '必須フィールドが不足しています'
      });
    }

    const invalidSlots = time_slots.filter((slot: string) => !isValidRegularShiftRange(slot));
    if (invalidSlots.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'invalid_time_slot',
        invalid: invalidSlots,
        message: '時間帯は 13:00〜18:00 の範囲で、5 分刻みで指定してください。'
      });
    }

    // 重なり・人数のチェックと作成をひとつの IMMEDIATE トランザクションで行う（同時申請対策）
    const {
      available: availableSlots,
      duplicates: duplicateSlots,
      capacityExceeded: capacityExceededSlots,
      result
    } = db.transaction(() => {
      const classified = classifyRequestedSlots(user_id, date, time_slots);
      // 人数制限内の時間枠のみを作成
      const created = ShiftModel.bulkCreate(
        classified.available.map(time_slot => ({ user_id, user_name, date, time_slot }))
      );
      return { ...classified, result: created };
    }).immediate();

    // カレンダーに同期（同期的に実行）
    // 作成されたシフトの(user_id, date)の組み合わせを収集
    let calendarSyncSuccess = 0;
    let calendarSyncFailed = 0;
    const calendarErrors: string[] = [];

    if (result.created && result.created.length > 0) {
      const affectedUserDates = new Set<string>();
      for (const shift of result.created) {
        affectedUserDates.add(`${shift.user_id}:${shift.date}`);
      }

      // 各(user_id, date)について1回だけ同期
      for (const userDate of affectedUserDates) {
        const [userId, date] = userDate.split(':');
        const syncResult = await CalendarService.syncShiftsForUserAndDate(userId, date);

        if (syncResult.success) {
          calendarSyncSuccess++;
        } else {
          calendarSyncFailed++;
          if (syncResult.error) {
            calendarErrors.push(`${date}: ${syncResult.error}`);
          }
          console.error('カレンダー同期エラー:', syncResult.error);
        }
      }
    }

    res.json({
      success: true,
      processed: availableSlots,
      duplicates: duplicateSlots,
      capacityExceeded: capacityExceededSlots,
      result: {
        success: result.success,
        failed: result.failed,
        duplicates: result.duplicates
      },
      calendarSync: {
        success: calendarSyncSuccess,
        failed: calendarSyncFailed,
        errors: calendarErrors.length > 0 ? calendarErrors : undefined
      },
      message: `${result.success}件のシフトを作成しました`
    });
  } catch (error) {
    console.error('Error creating multiple shifts:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * DELETE /api/shifts/:uuid
 * シフトを削除
 */
router.delete('/:uuid', async (req, res) => {
  try {
    const uuid = req.params.uuid as string;

    // シフトが存在するか確認し、情報を保存
    const shift = ShiftModel.getByUuid(uuid);
    if (!shift) {
      return res.status(404).json({
        success: false,
        error: '指定されたシフトが見つかりません'
      });
    }

    const { user_id, date, calendar_event_id } = shift;

    // 同じcalendar_event_idを持つ他のシフトを取得（削除前に）
    const relatedShifts = calendar_event_id
      ? db
          .prepare(
            'SELECT uuid, user_id, date, time_slot FROM shifts WHERE calendar_event_id = ? AND uuid != ?'
          )
          .all(calendar_event_id, uuid) as Array<{
          uuid: string;
          user_id: string;
          date: string;
          time_slot: string;
        }>
      : [];

    console.log(`[Shift Delete] 削除対象: ${uuid} (${date} ${shift.time_slot})`);
    console.log(`[Shift Delete] 同じカレンダーイベントの関連シフト数: ${relatedShifts.length}`);

    // データベースから削除
    const success = ShiftModel.delete(uuid);

    if (!success) {
      return res.status(500).json({
        success: false,
        error: 'シフトの削除に失敗しました'
      });
    }

    // カレンダーイベントの処理
    let calendarResult = { success: true };

    if (calendar_event_id) {
      // カレンダーイベントを削除
      await CalendarService.deleteCalendarEvent(calendar_event_id);

      // 関連する他のシフトがある場合のみ再作成
      if (relatedShifts.length > 0) {
        console.log(`[Shift Delete] 関連シフトのカレンダーイベントを再作成`);

        // 関連シフトのcalendar_event_idをクリア
        const clearStmt = db.prepare('UPDATE shifts SET calendar_event_id = NULL WHERE uuid = ?');
        for (const relatedShift of relatedShifts) {
          clearStmt.run(relatedShift.uuid);
        }

        // 関連シフトだけで新しいカレンダーイベントを作成（他のシフトには影響しない）
        const relatedUuids = relatedShifts.map(s => s.uuid);
        calendarResult = await CalendarService.createEventForShifts(relatedUuids);
      } else {
        console.log(`[Shift Delete] 関連シフトがないため、再作成なし`);
      }
    }

    res.json({
      success: true,
      message: 'シフトを削除しました',
      calendarSync: calendarResult.success ? 'success' : 'failed',
      calendarError: calendarResult.success ? undefined : (calendarResult as any).error
    });
  } catch (error) {
    console.error('Error deleting shift:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

/**
 * POST /api/shifts/delete-multiple
 * 複数シフトを一括削除
 */
router.post('/delete-multiple', async (req, res) => {
  try {
    const { uuids } = req.body;

    if (!Array.isArray(uuids) || uuids.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'UUIDの配列が必要です'
      });
    }

    // 削除前にシフト情報を収集（影響を受けるuser_idとdateの組み合わせ、カレンダーイベントID）
    const affectedUserDates = new Set<string>();
    const calendarEventIdsToDelete = new Set<string>();
    for (const uuid of uuids) {
      const shift = ShiftModel.getByUuid(uuid);
      if (shift) {
        affectedUserDates.add(`${shift.user_id}:${shift.date}`);
        if (shift.calendar_event_id) {
          calendarEventIdsToDelete.add(shift.calendar_event_id);
        }
      }
    }

    // データベースから削除
    const result = ShiftModel.deleteMultiple(uuids);

    // 削除されたシフトのカレンダーイベントを明示的に削除
    for (const eventId of calendarEventIdsToDelete) {
      await CalendarService.deleteCalendarEvent(eventId);
    }

    // 削除後、影響を受けた各(user_id, date)について再同期
    let calendarSyncSuccess = 0;
    let calendarSyncFailed = 0;
    for (const userDate of affectedUserDates) {
      const [userId, date] = userDate.split(':');
      const calendarResult = await CalendarService.syncShiftsForUserAndDate(userId, date);
      if (calendarResult.success) {
        calendarSyncSuccess++;
      } else {
        calendarSyncFailed++;
        console.error('カレンダー同期エラー:', calendarResult.error);
      }
    }

    res.json({
      success: true,
      deletedCount: result.success,
      failedCount: result.failed,
      calendarSync: {
        success: calendarSyncSuccess,
        failed: calendarSyncFailed
      },
      message: `${result.success}件のシフトを削除しました`
    });
  } catch (error) {
    console.error('Error deleting multiple shifts:', error);
    res.status(500).json({
      success: false,
      error: 'サーバーエラーが発生しました'
    });
  }
});

export default router;
