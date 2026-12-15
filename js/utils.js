//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//便利関数（日付の計算など。画面や保存データには触らない）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// 今日の日付を "YYYY-MM-DD"（パソコンの現地時間）で返す
function todayString(){
    return new Date().toLocaleDateString("sv-SE");
}
function newId(){
    return Date.now() + "-" + Math.random().toString(36).slice(2, 7);
}
// "2026-12-24" → "12月24日（木）"
function formatDay(day){
    const d = new Date(day + "T00:00:00Z");
    const week = ["日", "月", "火", "水", "木", "金", "土"][d.getUTCDay()];
    return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${week}）`;
}
// "2027-02-01" → "2/1（月）"
function formatShortDay(day){
    return formatDay(day).replace("月", "/").replace("日（", "（");
}
// 日付を days 日ずらす
function shiftDay(day, days){
    return new Date(Date.parse(day + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
}
function daysBetween(from, to){
    return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

// UNIX時刻（秒）＋タイムゾーンのずれ（秒）→ 現地時間の "YYYY-MM-DDTHH:MM..." 文字列
function localTime(unixSec, tz){
    return new Date((unixSec + tz) * 1000).toISOString();
}
// 予報1件の現地時間の「時」（0〜23）。tz：タイムゾーンのずれ（秒）
function localHour(item, tz){
    return Number(localTime(item.dt, tz).slice(11, 13));
}
// 訪問日の早い順・出発日の早い順に並べるための比較（sort に渡す）
function byDate(a, b){
    return a.date.localeCompare(b.date);
}
