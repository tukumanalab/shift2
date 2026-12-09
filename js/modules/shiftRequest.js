// shiftRequest.js - シフト申請関連モジュール

/**
 * シフト申請フォームを読み込む関数
 * 人数設定データとシフト申請数を並行して読み込み、カレンダーを生成する
 */
async function loadShiftRequestForm() {
    const container = document.getElementById('shiftRequestContent');
    if (!container) return;

    // ローディング表示
    container.innerHTML = `
        <div class="loading-container">
            <div class="loading-spinner"></div>
            <div class="loading-text">シフト申請フォームを読み込み中...</div>
        </div>
    `;

    try {
        // 人数設定データ、シフト申請数、全シフトデータを並行して読み込み
        const [capacityData, shiftCounts, allShiftsResult, allSpecialAppsResult] = await Promise.all([
            fetchCapacitySettings(),
            fetchShiftCounts(),
            API.getAllShifts(),
            API.getAllSpecialShiftApplications()
        ]);

        // グローバル変数に保存
        setCurrentShiftCounts(shiftCounts);
        window.currentCapacityData = capacityData;

        // コンテナをクリアしてカレンダーを生成
        container.innerHTML = '<div id="shiftRequestCalendarContainer" class="calendar-container"></div>';

        // カレンダーを生成（シフト申請モード）
        generateCalendar('shiftRequestCalendarContainer', false, true);

        // 人数データとシフト申請数をカレンダーに反映
        if (capacityData && capacityData.length > 0) {
            displayCapacityWithCountsOnCalendar(capacityData, shiftCounts);
        }

        // 全シフトデータをカレンダーに表示
        displayShiftsOnRequestCalendar(
            allShiftsResult.success ? allShiftsResult.data : [],
            allSpecialAppsResult.success ? allSpecialAppsResult.data : []
        );

    } catch (error) {
        console.error('シフト申請フォームの読み込みに失敗しました:', error);
        container.innerHTML = '<p>シフト申請フォームの読み込みに失敗しました。</p>';
    }
}

// fetchCapacitySettings, fetchShiftCounts は capacity.js で定義

/**
 * シフト申請数を再取得する関数（申請後のカレンダー更新用）
 * @returns {Promise<Object>} シフト申請数のマップ
 */
async function refetchShiftCounts() {
    const currentUser = getCurrentUser();
    if (!currentUser) {
        return {};
    }

    try {
        const response = await fetch(`${config.API_BASE_URL}/shifts/counts`);
        const result = await response.json();

        if (result.success) {
            return result.data || {};
        } else {
            console.error('シフト申請数の読み込みに失敗:', result.error);
            return {};
        }
    } catch (error) {
        console.error('シフト申請数の読み込みに失敗しました:', error);
        return {};
    }
}

/**
 * 人数設定とシフト申請数をカレンダーに表示する関数
 * @param {Array} capacityData - 人数設定データ
 * @param {Object} shiftCounts - シフト申請数のマップ
 */
function displayCapacityWithCountsOnCalendar(capacityData, shiftCounts = {}) {
    // 人数設定データを日付をキーとするマップに変換
    const capacityMap = {};
    const memoMap = {};
    capacityData.forEach(item => {
        if (item.date && item.date !== '') {
            capacityMap[item.date] = item.capacity;
            memoMap[item.date] = item.memo || '';
        }
    });

    // 表示されているすべての日付の容量を更新
    const allDateElements = document.querySelectorAll('[data-date]');
    allDateElements.forEach(element => {
        const dateKey = element.getAttribute('data-date');
        if (dateKey) {
            // 日付全体の表示を更新
            const capacityElement = document.getElementById(`capacity-${dateKey}`);
            if (capacityElement) {
                // その日付の最大容量を取得
                let maxCapacityForDate = capacityMap[dateKey];
                if (maxCapacityForDate === undefined) {
                    const date = new Date(dateKey);
                    const dayOfWeek = date.getDay();
                    maxCapacityForDate = getDefaultCapacity(dayOfWeek);
                }

                // その日に設定されているシフト人数のみを表示（0人の場合は表示しない）
                if (maxCapacityForDate > 0) {
                    capacityElement.innerHTML = `<span class="capacity-number">${maxCapacityForDate}</span><span class="capacity-unit">人</span>`;
                } else {
                    capacityElement.innerHTML = '';
                }

                // メモ表示エリアも更新
                const memoDisplayElement = document.getElementById(`request-memo-${dateKey}`);
                if (memoDisplayElement) {
                    const memo = memoMap[dateKey] || '';
                    memoDisplayElement.textContent = memo;

                    // メモがある場合は表示、ない場合は非表示
                    if (memo.trim()) {
                        memoDisplayElement.style.display = 'block';
                        memoDisplayElement.style.backgroundColor = '#fff3cd';
                        memoDisplayElement.style.border = '1px solid #ffeaa7';
                    } else {
                        memoDisplayElement.style.display = 'none';
                    }
                }

                // 申請ボタンの表示/非表示を更新
                const requestInfo = document.getElementById(`request-${dateKey}`);
                if (requestInfo) {
                    const existingButton = requestInfo.querySelector('.inline-apply-btn');

                    // 申請可能日かチェック
                    const cellDate = new Date(dateKey);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const isValidRequestDate = isDateAvailableForRequest(cellDate, today);

                    const hasSpecialShifts = checkHasSpecialShifts(dateKey);
                    const hasAvailableSlots = maxCapacityForDate > 0 || hasSpecialShifts;
                    const shouldShowButton = hasAvailableSlots && isValidRequestDate && cellDate >= today;

                    if (shouldShowButton && !existingButton) {
                        // 容量または特別シフトがあり、申請可能日の場合はボタンを追加
                        const applyButton = document.createElement('button');
                        applyButton.className = 'inline-apply-btn';
                        applyButton.textContent = '申請';
                        applyButton.onclick = (e) => {
                            e.stopPropagation();
                            openDateDetailModal(dateKey);
                        };
                        requestInfo.appendChild(applyButton);
                    } else if (!shouldShowButton && existingButton) {
                        // 申請不可の場合はボタンを削除
                        existingButton.remove();
                    }
                }
            }
        }
    });
}

/**
 * 日付詳細モーダルを開く関数
 * @param {string} dateKey - 日付キー（YYYY-MM-DD形式）
 */
async function openDateDetailModal(dateKey) {
    const modal = document.getElementById('dateDetailModal');
    const title = document.getElementById('dateDetailTitle');
    const container = document.getElementById('dateDetailContainer');

    // 日付を表示用にフォーマット
    const dateObj = new Date(dateKey);
    const year = dateObj.getFullYear();
    const month = dateObj.getMonth() + 1;
    const day = dateObj.getDate();
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const weekday = weekdays[dateObj.getDay()];

    // 特別シフトがある日付かチェック（容量チェックより先に行う）
    const hasSpecialShifts = checkHasSpecialShifts(dateKey);

    // その日付の最大容量を取得
    let maxCapacityForDate = 0;
    if (typeof getDefaultCapacity === 'function') {
        const dayOfWeek = dateObj.getDay();
        maxCapacityForDate = getDefaultCapacity(dayOfWeek);
    }

    // グローバルな人数設定があれば上書き
    if (window.currentCapacityData) {
        const capacityItem = window.currentCapacityData.find(item => item.date === dateKey);
        if (capacityItem) {
            maxCapacityForDate = capacityItem.capacity;
        }
    }

    // 特別シフトがない場合のみ、人数枠0人チェックを行う
    if (!hasSpecialShifts && maxCapacityForDate === 0) {
        return;
    }

    // グローバル変数を設定
    setCurrentDetailDateKey(dateKey);
    setSelectedSpecialRanges({});
    setSelectedRegularRange(null);

    title.textContent = `${year}年${month}月${day}日 (${weekday}) のシフト枠`;

    const currentUser = getCurrentUser();

    // コンテナをクリア
    container.innerHTML = '';

    // --- 特別シフトセクション ---
    if (hasSpecialShifts) {
        await openSpecialShiftApplicationModal(dateKey, currentUser, container, modal, title);
    }

    // --- 通常シフトセクション（capacity > 0 の場合） ---
    if (maxCapacityForDate > 0) {
        // 両方ある場合はセクション見出しを追加
        if (hasSpecialShifts) {
            const sectionHeading = document.createElement('div');
            sectionHeading.className = 'regular-shift-heading';
            sectionHeading.textContent = '通常シフト申請';
            sectionHeading.style.cssText = 'font-size: 13px; color: #666; margin: 16px 0 8px; font-weight: bold; border-top: 1px solid #eee; padding-top: 12px;';
            container.appendChild(sectionHeading);
        }

        // その日の全員の通常シフトを取得（重複・残り枠の判定に使う）。
        // 取得できないまま空として扱うと満員の時間帯も空いて見えるため、選択 UI は出さない
        const shiftsForDate = await fetchListOrNull(() => API.getShiftsByDate(dateKey), 'シフト情報の取得エラー:');
        container.appendChild(
            shiftsForDate
                ? createRegularRangePicker(shiftsForDate, currentUser ? currentUser.sub : null, maxCapacityForDate)
                : createLoadErrorMessage('通常シフト')
        );
    }

    // submit ボタンの表示制御（特別シフト or 通常シフトのいずれかがあれば表示）
    const submitBtn = modal.querySelector('.submit-btn');
    if (submitBtn) {
        submitBtn.style.display = (maxCapacityForDate > 0 || hasSpecialShifts) ? '' : 'none';
    }
    updateSubmitButton();

    modal.style.display = 'flex';
}

/**
 * 開始・終了時刻を選ぶ UI（セレクト 2 つ + 判定結果の表示）を生成する
 * @param {Object} options
 * @param {string} options.windowStart - 選べる最も早い時刻（HH:MM）
 * @param {string} options.windowEnd - 選べる最も遅い時刻（HH:MM）
 * @param {Array<{user_id: string, time_slot: string}>} options.shifts - 判定に使う既存の申請
 * @param {string|null} options.userId - ログインユーザーID
 * @param {number|null} options.capacity - 人数設定（null なら人数制限なし）
 * @param {function(string|null): void} options.onSelect - 申請できる時間帯 "HH:MM-HH:MM"（できなければ null）を受け取る
 * @returns {HTMLElement}
 */
function createTimeRangePicker({ windowStart, windowEnd, shifts, userId, capacity, onSelect }) {
    const picker = document.createElement('div');
    picker.className = 'time-range-picker';

    // 開始・終了はそれぞれ「時」と「分」を別々に選ぶ（長い時刻リストから探さずに済むように）
    const times = buildTimeOptions(windowStart, windowEnd);
    const endTimesAfter = (start) => (start ? times.filter(t => t > start) : times.slice(1));
    const startSelect = createHourMinuteSelect({
        times: times.slice(0, -1),
        label: '開始時刻',
        className: 'time-range-start',
        onChange: (start) => {
            // 終了は開始より後の時刻だけ選べるようにする（選択中の終了が範囲外になれば未選択に戻る）
            endSelect.setTimes(endTimesAfter(start));
            update();
        },
    });
    const endSelect = createHourMinuteSelect({
        times: endTimesAfter(''),
        label: '終了時刻',
        className: 'time-range-end',
        onChange: () => update(),
    });

    const row = document.createElement('div');
    row.className = 'time-range-row';
    const startLabel = document.createElement('label');
    startLabel.append('開始 ', startSelect);
    const separator = document.createElement('span');
    separator.textContent = '〜';
    const endLabel = document.createElement('label');
    endLabel.append('終了 ', endSelect);
    row.append(startLabel, separator, endLabel);

    const status = document.createElement('div');
    status.className = 'time-range-status';

    picker.append(row, status);

    // 満員の時間帯: 時刻を選ぶ前に目に入るよう、選択欄の上に目立つ枠で表示する（人数制限のある通常シフトのみ）
    const fullRanges = capacity === null ? [] : findFullTimeRanges(shifts, capacity);
    if (fullRanges.length > 0) {
        picker.insertBefore(createFullRangesNotice(fullRanges), row);
    }

    // 参考情報: 自分の申請済み時間帯
    const mySlots = mergeConsecutiveTimeSlots(shifts.filter(s => s.user_id === userId).map(s => s.time_slot));
    if (mySlots.length > 0) {
        const info = document.createElement('div');
        info.className = 'time-range-info';
        info.textContent = `あなたの申請済み: ${mySlots.join('、')}`;
        picker.appendChild(info);
    }

    const messages = {
        incomplete: '開始と終了の時刻を選んでください（5 分単位）',
        invalid: '終了時刻は開始時刻より後にしてください',
        duplicate: '申請済みの時間帯と重なっています',
        full: '満員の時間帯が含まれているため申請できません',
    };

    const update = () => {
        const start = startSelect.getValue();
        const end = endSelect.getValue();
        const result = evaluateTimeRange(shifts, userId, capacity, start, end);

        onSelect(result.ok ? `${start}-${end}` : null);
        status.classList.toggle('ok', result.ok);
        status.classList.toggle('error', !result.ok && result.reason !== 'incomplete');

        if (result.ok) {
            const duration = formatMinutesAsJapaneseDuration(timeToMinutes(end) - timeToMinutes(start));
            const remaining = result.remaining === null ? '' : `・残り枠 ${result.remaining} 人`;
            status.textContent = `${start}〜${end}（${duration}）${remaining}`;
        } else {
            status.textContent = messages[result.reason];
        }
        updateSubmitButton();
    };

    status.textContent = messages.incomplete;
    return picker;
}

/**
 * 満員の時間帯の表示（見出し + 時間帯ごとのラベル）
 * @param {string[]} ranges - 満員の時間帯 "HH:MM-HH:MM"
 * @returns {HTMLElement}
 */
function createFullRangesNotice(ranges) {
    const notice = document.createElement('div');
    notice.className = 'time-range-full';

    const label = document.createElement('span');
    label.className = 'time-range-full-label';
    label.textContent = '満員の時間帯';
    notice.appendChild(label);

    ranges.forEach(range => {
        const chip = document.createElement('span');
        chip.className = 'time-range-full-chip';
        chip.textContent = range;
        notice.appendChild(chip);
    });
    return notice;
}

/**
 * 通常シフトの時間帯選択 UI（13:00〜18:00、人数制限あり）
 * @param {Array} shiftsForDate - その日の全員の通常シフト
 * @param {string|null} userId - ログインユーザーID
 * @param {number} capacity - その日の人数設定
 * @returns {HTMLElement}
 */
function createRegularRangePicker(shiftsForDate, userId, capacity) {
    return createTimeRangePicker({
        windowStart: REGULAR_SHIFT_START_TIME,
        windowEnd: REGULAR_SHIFT_END_TIME,
        shifts: shiftsForDate,
        userId,
        capacity,
        onSelect: setSelectedRegularRange,
    });
}

/**
 * 特別シフトの時間帯選択 UI（特別シフトの時間内、人数制限なし）
 * @param {Object} specialShift - 特別シフト（uuid, start_time, end_time）
 * @param {Array} applications - その特別シフトへの全員の申請
 * @param {string|null} userId - ログインユーザーID
 * @returns {HTMLElement}
 */
function createSpecialRangePicker(specialShift, applications, userId) {
    return createTimeRangePicker({
        windowStart: normalizeTimeOfDay(specialShift.start_time),
        windowEnd: normalizeTimeOfDay(specialShift.end_time),
        shifts: applications,
        userId,
        capacity: null,
        onSelect: range => setSelectedSpecialRange(specialShift.uuid, range),
    });
}

/**
 * 特別シフトが存在するかチェックする関数
 * @param {string} dateKey - 日付キー（YYYY-MM-DD形式）
 * @returns {boolean} 特別シフトが存在する場合true
 */
function checkHasSpecialShifts(dateKey) {
    const specialShifts = getSpecialShifts();
    if (!Array.isArray(specialShifts) || specialShifts.length === 0) {
        return false;
    }
    return specialShifts.some(shift => normalizeShiftDate(shift.date) === dateKey);
}

/**
 * 申請ボタンの有効/無効を更新する関数
 */
function updateSubmitButton() {
    const submitBtn = document.querySelector('#dateDetailModal .submit-btn');
    if (!submitBtn) return;

    // 通常シフトの時間帯（最大 1 件）と特別シフトの時間帯（特別シフトごとに最大 1 件）をあわせて数える
    const count = Object.keys(getSelectedSpecialRanges()).length + (getSelectedRegularRange() ? 1 : 0);

    if (count > 0) {
        submitBtn.disabled = false;
        submitBtn.textContent = `選択した${count}件で申請`;
    } else {
        submitBtn.disabled = true;
        submitBtn.textContent = '時間帯を選択してください';
    }
}

/**
 * 日付詳細モーダルを閉じる関数
 */
function closeDateDetailModal() {
    const modal = document.getElementById('dateDetailModal');
    modal.style.display = 'none';

    // 選択状態をリセット
    setCurrentDetailDateKey(null);
    setSelectedSpecialRanges({});
    setSelectedRegularRange(null);

    // 通常シフト用のsubmitボタンを元に戻す
    const submitBtn = modal.querySelector('.submit-btn');
    if (submitBtn) {
        submitBtn.style.display = '';
    }
}

/**
 * 日付詳細モーダルでシフト申請を送信する関数
 */
async function submitDateDetailShiftRequest() {
    const currentUser = getCurrentUser();
    if (!currentUser) {
        alert('ログインが必要です。');
        return;
    }

    const currentDetailDateKey = getCurrentDetailDateKey();
    const selectedSpecialRanges = Object.entries(getSelectedSpecialRanges());
    const selectedRegularRange = getSelectedRegularRange();

    if (!currentDetailDateKey || (selectedSpecialRanges.length === 0 && !selectedRegularRange)) {
        alert('時間帯を選択してください。');
        return;
    }

    // ボタンを無効化してローディング表示
    const modal = document.getElementById('dateDetailModal');
    const submitBtn = modal.querySelector('.submit-btn');
    const cancelBtn = modal.querySelector('.cancel-btn');

    if (!submitBtn || !cancelBtn) {
        console.error('ボタンが見つかりません');
        return;
    }

    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    cancelBtn.disabled = true;
    submitBtn.innerHTML = '<span style="display: inline-block; margin-right: 5px;">⏳</span>申請中...';

    try {
        // 通常シフト・特別シフトはそれぞれ独立して送信する。
        // 一部が断られても保存できた分は保存されているので、全体を「失敗」にはせず、
        // 断られた時間帯とその理由をまとめて知らせる
        const successSlots = [];
        const failures = [];
        const reasonFor = (result, fallback) => {
            if (result && result.error === 'duplicate') return '申請済みの時間帯と重なっているため、申請できませんでした。';
            return (result && result.message) || fallback;
        };

        if (selectedRegularRange) {
            try {
                const results = await API.createMultipleShifts({
                    user_id: currentUser.sub,
                    user_name: currentUser.name,
                    date: currentDetailDateKey,
                    time_slots: [selectedRegularRange]
                });
                if (!results.success) {
                    failures.push(`${selectedRegularRange}: ${reasonFor(results, '申請に失敗しました。')}`);
                } else {
                    successSlots.push(...(results.processed || []));
                    if ((results.capacityExceeded || []).length > 0) {
                        failures.push(`${selectedRegularRange} は他の方の申請で満員の時間ができたため、申請できませんでした。時間帯を選び直してください。`);
                    } else if ((results.duplicates || []).length > 0) {
                        failures.push(`${selectedRegularRange} は申請済みの時間帯と重なっているため、申請できませんでした。`);
                    }
                }
            } catch (error) {
                console.error('通常シフト申請に失敗しました:', error);
                failures.push(`${selectedRegularRange}: 通信エラーのため申請できませんでした。`);
            }
        }

        // 特別シフト申請（特別シフトごとに選んだ 1 つの時間帯を送信）
        for (const [specialShiftUuid, range] of selectedSpecialRanges) {
            try {
                const result = await API.applyForSpecialShift(specialShiftUuid, {
                    user_id: currentUser.sub,
                    user_name: currentUser.name,
                    time_slot: range
                });
                if (result.success) {
                    successSlots.push(range);
                } else {
                    failures.push(`${range}: ${reasonFor(result, '特別シフトの申請に失敗しました。')}`);
                }
            } catch (error) {
                console.error('特別シフト申請に失敗しました:', error);
                failures.push(`${range}: 通信エラーのため申請できませんでした。`);
            }
        }

        if (failures.length > 0) {
            alert(failures.join('\n'));
        }

        // 申請した日付を保存（モーダルを閉じる前に）
        const appliedDateKey = currentDetailDateKey;

        // モーダルを閉じる
        closeDateDetailModal();

        // 申請成功した場合、スクロール情報を保存
        if (successSlots.length > 0) {
            setScrollToShiftAfterLoad({
                date: appliedDateKey,
                timeSlots: successSlots
            });

            // 自分のシフト一覧タブに切り替え
            switchToTab('my-shifts');
        } else {
            // 成功した時間枠がない場合は通常の処理
            const shiftCounts = await refetchShiftCounts();
            setCurrentShiftCounts(shiftCounts);
            updateSingleDateCapacity(appliedDateKey, window.currentCapacityData || []);
        }

    } catch (error) {
        console.error('シフト申請の保存に失敗しました:', error);
        alert('シフト申請の保存に失敗しました。再度お試しください。');
    } finally {
        submitBtn.disabled = false;
        cancelBtn.disabled = false;
        submitBtn.textContent = originalText;
    }
}

/**
 * 特定の日付のみの容量データを更新する関数
 * @param {string} dateKey - 日付キー（YYYY-MM-DD形式）
 * @param {Array} capacityData - 人数設定データ
 */
function updateSingleDateCapacity(dateKey, capacityData) {
    // 人数設定データを日付をキーとするマップに変換
    const capacityMap = {};
    capacityData.forEach(item => {
        if (item.date && item.date !== '') {
            capacityMap[item.date] = item.capacity;
        }
    });

    // 容量表示を更新（シフト申請画面用）
    const capacityElement = document.getElementById(`capacity-${dateKey}`);
    if (capacityElement) {
        // その日付の最大容量を取得
        let maxCapacityForDate = capacityMap[dateKey];
        if (maxCapacityForDate === undefined) {
            const date = new Date(dateKey);
            const dayOfWeek = date.getDay();
            maxCapacityForDate = getDefaultCapacity(dayOfWeek);
        }

        // その日に設定されているシフト人数のみを表示（0人の場合は表示しない）
        if (maxCapacityForDate > 0) {
            capacityElement.innerHTML = `<span class="capacity-number">${maxCapacityForDate}</span><span class="capacity-unit">人</span>`;
        } else {
            capacityElement.innerHTML = '';
        }

        // 申請ボタンの表示/非表示を更新
        const requestInfo = document.getElementById(`request-${dateKey}`);
        if (requestInfo) {
            const existingButton = requestInfo.querySelector('.inline-apply-btn');
            const hasSpecialShifts = checkHasSpecialShifts(dateKey);

            if ((maxCapacityForDate > 0 || hasSpecialShifts) && !existingButton) {
                // ボタンがなくて容量または特別シフトがある場合は追加
                const applyButton = document.createElement('button');
                applyButton.className = 'inline-apply-btn';
                applyButton.textContent = '申請';
                applyButton.onclick = (e) => {
                    e.stopPropagation();
                    openDateDetailModal(dateKey);
                };
                requestInfo.appendChild(applyButton);
            } else if (maxCapacityForDate === 0 && !hasSpecialShifts && existingButton) {
                // ボタンがあって容量も特別シフトもない場合は削除
                existingButton.remove();
            }
        }
    }
}

/**
 * シフト申請カレンダーに全員のシフト情報を表示する関数
 * @param {Array} allShifts - 通常シフトデータ
 * @param {Array} allSpecialApps - 特別シフト申請データ
 */
function displayShiftsOnRequestCalendar(allShifts, allSpecialApps) {
    // 通常シフトを整形
    const regularShifts = (allShifts || []).map(shift => ({
        shiftDate: shift.date,
        timeSlot: shift.time_slot,
        userId: shift.user_id,
        userName: shift.user_name,
        nickname: shift.nickname,
        realName: shift.real_name,
        isSpecial: false
    }));

    // 特別シフト申請を整形
    const specialShifts = (allSpecialApps || []).map(app => ({
        shiftDate: app.date,
        timeSlot: app.time_slot,
        userId: app.user_id,
        userName: app.user_name,
        nickname: app.nickname,
        realName: app.real_name,
        isSpecial: true,
        shiftName: app.shift_name || null
    }));

    const shifts = [...regularShifts, ...specialShifts];

    // 日付ごとにグループ化
    const shiftsByDate = {};
    shifts.forEach(shift => {
        if (!shiftsByDate[shift.shiftDate]) {
            shiftsByDate[shift.shiftDate] = [];
        }
        shiftsByDate[shift.shiftDate].push(shift);
    });

    // 各日付のシフト情報を表示
    Object.keys(shiftsByDate).forEach(dateKey => {
        const container = document.getElementById(`request-shifts-${dateKey}`);
        if (!container) return;

        const shiftsForDate = shiftsByDate[dateKey];

        // 個人ごとに連続する時間帯をマージ
        const mergedShifts = mergeShiftsByPerson(shiftsForDate);

        // 時間帯ごとにグループ化
        const timeSlotGroups = {};
        mergedShifts.forEach(shift => {
            if (!timeSlotGroups[shift.timeSlot]) {
                timeSlotGroups[shift.timeSlot] = [];
            }
            timeSlotGroups[shift.timeSlot].push(shift);
        });

        // 時間帯順にソート
        const sortedTimeSlots = Object.keys(timeSlotGroups).sort();

        sortedTimeSlots.forEach(timeSlot => {
            const timeSlotDiv = document.createElement('div');
            timeSlotDiv.className = 'shift-time-slot';

            const timeLabel = document.createElement('div');
            timeLabel.className = 'shift-time-label';
            timeLabel.textContent = timeSlot;
            timeSlotDiv.appendChild(timeLabel);

            const peopleDiv = document.createElement('div');
            peopleDiv.className = 'shift-people';

            timeSlotGroups[timeSlot].forEach(shift => {
                const personDiv = document.createElement('div');
                personDiv.className = 'shift-person' + (shift.isSpecial ? ' shift-person--special' : '');
                const displayName = getShiftDisplayName(shift);
                personDiv.title = displayName;

                if (shift.isSpecial) {
                    const badge = document.createElement('span');
                    badge.className = 'special-badge';
                    badge.textContent = '特別';
                    personDiv.appendChild(badge);
                }

                const nameSpan = document.createElement('span');
                nameSpan.textContent = displayName;
                personDiv.appendChild(nameSpan);

                peopleDiv.appendChild(personDiv);
            });

            timeSlotDiv.appendChild(peopleDiv);
            container.appendChild(timeSlotDiv);
        });
    });
}

// switchToTab 関数は ui.js で定義されているため、ここでは定義しない

/**
 * 時刻文字列（HH:MM）を分数に変換する
 * @param {string} time - HH:MM形式の時刻
 * @returns {number} 分数（不正な入力の場合はNaN）
 */
/**
 * 保存されている時刻を "HH:MM" にそろえる（古いデータの "HH:MM:SS" や日時形式 "...T10:30:00.000Z" にも対応）
 * サーバー側の normalizeTimeOfDay（server/src/utils/timeRange.ts）と同じ扱い。読めなければそのまま返す
 * @param {string} time
 * @returns {string}
 */
function normalizeTimeOfDay(time) {
    const timePart = typeof time === 'string' && time.includes('T') ? time.split('T')[1] : (time || '');
    const match = /^(\d{1,2}):(\d{2})/.exec(timePart);
    return match ? `${match[1].padStart(2, '0')}:${match[2]}` : time;
}

function timeToMinutes(time) {
    const [h, m] = time.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return NaN;
    return h * 60 + m;
}

/**
 * 分数をHH:MM形式の時刻文字列に変換する
 * @param {number} mins - 分数
 * @returns {string} HH:MM形式の時刻
 */
function minutesToTime(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * シフトの日付をYYYY-MM-DD形式に正規化する
 * @param {string|Date} date - 日付（ISO文字列、YYYY-MM-DD、またはDateオブジェクト）
 * @returns {string} YYYY-MM-DD形式の日付文字列
 */
function normalizeShiftDate(date) {
    if (date instanceof Date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    if (typeof date === 'string' && date.includes('T')) {
        return date.split('T')[0];
    }
    return String(date);
}

/**
 * 指定日付の特別シフトを取得する
 * @param {string} dateKey - 日付キー（YYYY-MM-DD形式）
 * @returns {Array} 該当日の特別シフト配列
 */
function getSpecialShiftsForDate(dateKey) {
    return getSpecialShifts().filter(shift => normalizeShiftDate(shift.date) === dateKey);
}

/**
 * 特別シフト申請セクションを表示する関数（特別シフトごとに開始・終了時刻を選ぶ）
 * @param {string} dateKey - 日付キー（YYYY-MM-DD形式）
 * @param {Object} currentUser - 現在のユーザーオブジェクト
 * @param {HTMLElement} container - コンテナ要素
 * @param {HTMLElement} modal - モーダル要素
 * @param {HTMLElement} title - タイトル要素
 */
async function openSpecialShiftApplicationModal(dateKey, currentUser, container, modal, title) {
    const specialShifts = getSpecialShiftsForDate(dateKey);

    // 各特別シフトへの申請（全員分）を並行取得。取得できなかった特別シフトは null
    const applicationsList = await Promise.all(
        specialShifts.map(shift =>
            fetchListOrNull(() => API.getSpecialShiftApplications(shift.uuid), '特別シフト申請の取得エラー:')
        )
    );

    const heading = document.createElement('div');
    heading.className = 'special-shift-heading';
    heading.textContent = '特別シフト申請';
    heading.style.cssText = 'font-size: 13px; color: #666; margin: 0 0 8px; font-weight: bold;';
    container.appendChild(heading);

    specialShifts.forEach((shift, index) => {
        const applications = applicationsList[index];

        // 特別シフト名を表示
        if (shift.name) {
            const nameDiv = document.createElement('div');
            nameDiv.className = 'special-shift-name';
            nameDiv.textContent = shift.name;
            container.appendChild(nameDiv);
        }

        container.appendChild(
            applications
                ? createSpecialRangePicker(shift, applications, currentUser ? currentUser.sub : null)
                : createLoadErrorMessage(shift.name || '特別シフト')
        );
    });
}

/**
 * 一覧を返す API を呼び、成功すれば data（配列）を、失敗（通信エラー・success: false）なら null を返す
 * @param {function(): Promise<{success: boolean, data?: Array}>} request
 * @param {string} errorLabel - 失敗時のログの見出し
 * @returns {Promise<Array|null>}
 */
async function fetchListOrNull(request, errorLabel) {
    try {
        const result = await request();
        if (result && result.success) return result.data || [];
        console.error(errorLabel, result && result.error);
    } catch (error) {
        console.error(errorLabel, error);
    }
    return null;
}

/**
 * 申請状況を読み込めなかったときに、時間帯選択の代わりに表示するメッセージ
 * @param {string} label - 対象（"通常シフト" や特別シフト名）
 * @returns {HTMLElement}
 */
function createLoadErrorMessage(label) {
    const message = document.createElement('div');
    message.className = 'time-range-load-error';
    message.textContent = `${label}の申請状況を読み込めませんでした。時間をおいて開き直してください。`;
    return message;
}

// ---- 開始・終了時刻（5 分刻み）で申請するための共通処理 ----

const REGULAR_SHIFT_START_TIME = '13:00';
const REGULAR_SHIFT_END_TIME = '18:00';
const TIME_STEP_MINUTES = 5;

/**
 * 開始・終了時刻の選択肢（startTime〜endTime、5 分刻み）
 * @param {string} startTime - HH:MM
 * @param {string} endTime - HH:MM
 * @returns {string[]}
 */
function buildTimeOptions(startTime, endTime) {
    const options = [];
    const end = timeToMinutes(endTime);
    for (let m = timeToMinutes(startTime); m <= end; m += TIME_STEP_MINUTES) {
        options.push(minutesToTime(m));
    }
    return options;
}

/**
 * "HH:MM-HH:MM" を { start, end }（分）に変換する。不正なら null
 */
function parseTimeRangeToMinutes(timeSlot) {
    const parts = (timeSlot || '').split('-');
    if (parts.length !== 2) return null;
    const start = timeToMinutes(parts[0]);
    const end = timeToMinutes(parts[1]);
    if (isNaN(start) || isNaN(end) || start >= end) return null;
    return { start, end };
}

/**
 * 分数を「1時間30分」形式の文字列にする
 */
function formatMinutesAsJapaneseDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return `${hours > 0 ? `${hours}時間` : ''}${rest > 0 ? `${rest}分` : ''}`;
}

/**
 * 指定時刻（分）に入っているシフトの数を数える
 */
function countShiftsAt(ranges, minute) {
    return ranges.filter(r => r.start <= minute && minute < r.end).length;
}

/**
 * 選んだ時間帯が申請できるかを判定する
 * @param {Array<{user_id: string, time_slot: string}>} shiftsForDate - 判定に使う既存の申請（全員分）
 * @param {string} userId - 申請するユーザー
 * @param {number|null} capacity - 人数設定（null なら人数制限なし = 特別シフト）
 * @param {string} startTime - 開始（HH:MM）
 * @param {string} endTime - 終了（HH:MM）
 * @returns {{ok: boolean, reason: null|'incomplete'|'invalid'|'duplicate'|'full', remaining: number|null}}
 *   remaining は時間帯の中で最も空きが少ない時点の残り枠（人数制限なしなら null）
 */
function evaluateTimeRange(shiftsForDate, userId, capacity, startTime, endTime) {
    if (!startTime || !endTime) {
        return { ok: false, reason: 'incomplete', remaining: null };
    }
    const target = parseTimeRangeToMinutes(`${startTime}-${endTime}`);
    if (!target) {
        return { ok: false, reason: 'invalid', remaining: null };
    }

    const overlapping = [];
    for (const shift of shiftsForDate || []) {
        const range = parseTimeRangeToMinutes(shift.time_slot);
        if (range && range.start < target.end && target.start < range.end) {
            overlapping.push({ userId: shift.user_id, start: range.start, end: range.end });
        }
    }

    if (overlapping.some(r => r.userId === userId)) {
        return { ok: false, reason: 'duplicate', remaining: null };
    }

    if (capacity === null) {
        return { ok: true, reason: null, remaining: null };
    }

    let maxCount = 0;
    for (let m = target.start; m < target.end; m += TIME_STEP_MINUTES) {
        maxCount = Math.max(maxCount, countShiftsAt(overlapping, m));
    }
    const remaining = Math.max(0, capacity - maxCount);
    if (remaining === 0) {
        return { ok: false, reason: 'full', remaining };
    }
    return { ok: true, reason: null, remaining };
}

/**
 * 13:00〜18:00 のうち満員になっている時間帯を連続区間にまとめて返す
 * @param {Array<{time_slot: string}>} shiftsForDate
 * @param {number} capacity
 * @returns {string[]} 例: ['13:30-14:00']
 */
function findFullTimeRanges(shiftsForDate, capacity) {
    const ranges = (shiftsForDate || [])
        .map(s => parseTimeRangeToMinutes(s.time_slot))
        .filter(Boolean);
    const dayStart = timeToMinutes(REGULAR_SHIFT_START_TIME);
    const dayEnd = timeToMinutes(REGULAR_SHIFT_END_TIME);

    const result = [];
    let fullStart = null;
    for (let m = dayStart; m <= dayEnd; m += TIME_STEP_MINUTES) {
        const isFull = m < dayEnd && countShiftsAt(ranges, m) >= capacity;
        if (isFull && fullStart === null) {
            fullStart = m;
        } else if (!isFull && fullStart !== null) {
            result.push(`${minutesToTime(fullStart)}-${minutesToTime(m)}`);
            fullStart = null;
        }
    }
    return result;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        buildTimeOptions,
        evaluateTimeRange,
        findFullTimeRanges,
        createRegularRangePicker,
        createSpecialRangePicker,
        updateSubmitButton,
        submitDateDetailShiftRequest,
        openDateDetailModal,
        openSpecialShiftApplicationModal
    };
}
