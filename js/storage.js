//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//データの保存・読み込み（localStorage）
//  旅行：{ id, name, date（出発日）, places: [訪問先], checked: { 持ち物のkey: true } }
//  訪問先：{ id, name, address, title（検索結果の住所）, lat, lon, date（訪問日） }
//  places は訪問日の順。同じ日の中では、訪問する順に並んでいる
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

const STORAGE_KEY = "weather-trips";    // 旅行計画を保存する localStorage のキー
const KEY_STORAGE = "openweather-key";  // OpenWeatherのAPIキーを保存する localStorage のキー

// ＝＝＝ 旅行 ＝＝＝
function loadTrips(){
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]").map(migrateTrip);
}
// 以前の形式（1つの旅行に住所が1つ）で保存されたデータを、今の形式に直す
function migrateTrip(trip){
    if(!trip.places){
        trip.places = trip.lat === undefined ? [] : [{
            id: trip.id, name: trip.title, address: trip.address, title: trip.title,
            lat: trip.lat, lon: trip.lon, date: trip.date
        }];
    }
    if(!trip.checked) trip.checked = {};
    trip.places.sort(byDate);
    return trip;
}
function saveTrips(trips){
    trips.sort(byDate);   // 出発日の早い順
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
}
function getTrip(id){
    return loadTrips().find(t => t.id === id);
}
function updateTrip(trip){
    trip.places.sort(byDate);
    saveTrips(loadTrips().map(t => t.id === trip.id ? trip : t));
}
// 旅行の中の訪問先を1つ探す（なければ undefined）
// 画面の data-id から読んだ id は文字列なので、文字列にそろえて比べる
function findPlace(trip, placeId){
    return trip.places.find(p => String(p.id) === String(placeId));
}
// 旅行に含まれる日（訪問先がある日。なければ出発日）
function tripDays(trip){
    return trip.places.length ? [...new Set(trip.places.map(p => p.date))] : [trip.date];
}

// ＝＝＝ OpenWeatherのAPIキー（使う人が入力し、このブラウザの中だけに保存する）＝＝＝
function getApiKey(){
    return localStorage.getItem(KEY_STORAGE) || "";
}
// 空文字を渡すと削除する
function saveApiKey(value){
    if(value) localStorage.setItem(KEY_STORAGE, value);
    else localStorage.removeItem(KEY_STORAGE);
}
