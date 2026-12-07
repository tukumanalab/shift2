// state.js - グローバル状態管理モジュール

// アプリケーション状態
const AppState = {
    // ユーザー情報
    currentUser: null,
    currentUserProfile: null,
    isAdminUser: false,

    // シフト関連
    currentUserShifts: [],
    scrollToShiftAfterLoad: null,

    // シフト申請関連
    currentShiftCapacity: 0,
    currentShiftCounts: {},

    // 日付詳細モーダル関連
    currentDetailDateKey: null,
    selectedSpecialRanges: {},   // 特別シフトの申請時間帯（specialShiftUuid → "HH:MM-HH:MM"）
    selectedRegularRange: null,  // 通常シフトの申請時間帯（"HH:MM-HH:MM"）

    // 特別シフト
    specialShifts: [],

    // 全シフトデータ（管理者用）
    allShiftsData: []
};

// Getter/Setter関数
function getCurrentUser() {
    return AppState.currentUser;
}

function setCurrentUser(user) {
    AppState.currentUser = user;
    // グローバルに保存（特別シフト機能で使用）
    window.currentUser = user;
}

function getCurrentUserProfile() {
    return AppState.currentUserProfile;
}

function setCurrentUserProfile(profile) {
    AppState.currentUserProfile = profile;
}

function isAdmin() {
    return AppState.isAdminUser;
}

function setIsAdmin(value) {
    AppState.isAdminUser = value;
}

function getCurrentUserShifts() {
    return AppState.currentUserShifts;
}

function setCurrentUserShifts(shifts) {
    AppState.currentUserShifts = shifts;
}

function getScrollToShiftAfterLoad() {
    return AppState.scrollToShiftAfterLoad;
}

function setScrollToShiftAfterLoad(scrollInfo) {
    AppState.scrollToShiftAfterLoad = scrollInfo;
}

function getCurrentShiftCapacity() {
    return AppState.currentShiftCapacity;
}

function setCurrentShiftCapacity(capacity) {
    AppState.currentShiftCapacity = capacity;
}

function getCurrentShiftCounts() {
    return AppState.currentShiftCounts;
}

function setCurrentShiftCounts(counts) {
    AppState.currentShiftCounts = counts;
}

function getCurrentDetailDateKey() {
    return AppState.currentDetailDateKey;
}

function setCurrentDetailDateKey(dateKey) {
    AppState.currentDetailDateKey = dateKey;
}

function getSelectedSpecialRanges() {
    return AppState.selectedSpecialRanges;
}

function setSelectedSpecialRanges(ranges) {
    AppState.selectedSpecialRanges = ranges;
}

/**
 * 特別シフト 1 件分の申請時間帯を設定する（null なら選択解除）
 */
function setSelectedSpecialRange(specialShiftUuid, range) {
    const next = { ...AppState.selectedSpecialRanges };
    if (range) {
        next[specialShiftUuid] = range;
    } else {
        delete next[specialShiftUuid];
    }
    AppState.selectedSpecialRanges = next;
}

function getSelectedRegularRange() {
    return AppState.selectedRegularRange;
}

function setSelectedRegularRange(range) {
    AppState.selectedRegularRange = range;
}

function getSpecialShifts() {
    return AppState.specialShifts;
}

function setSpecialShifts(shifts) {
    AppState.specialShifts = shifts;
}

function getAllShiftsData() {
    return AppState.allShiftsData;
}

function setAllShiftsData(shifts) {
    AppState.allShiftsData = shifts;
    // グローバルに保存（カレンダー機能で使用）
    window.allShiftsData = shifts;
}

function getGoogleClientId() {
    return config.GOOGLE_CLIENT_ID;
}

function getAuthorizedEmails() {
    return config.AUTHORIZED_EMAILS.split(',').map(email => email.trim());
}

function resetState() {
    AppState.currentUser = null;
    AppState.currentUserProfile = null;
    AppState.isAdminUser = false;
    AppState.currentUserShifts = [];
    AppState.scrollToShiftAfterLoad = null;
    AppState.currentShiftCapacity = 0;
    AppState.currentShiftCounts = {};
    AppState.currentDetailDateKey = null;
    AppState.selectedSpecialRanges = {};
    AppState.selectedRegularRange = null;
    AppState.specialShifts = [];
    AppState.allShiftsData = [];
    window.currentUser = null;
    window.allShiftsData = [];
}
