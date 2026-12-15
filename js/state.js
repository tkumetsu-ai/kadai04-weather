//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//画面の状態（いま選んでいるもの・取得した天気）
//  複数のファイルから使うものだけをここに置く
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

let selectedTripId  = null;     // 選択中の旅行
let selectedDay     = null;     // 選択中の日（"YYYY-MM-DD"）
let selectedPlaceId = null;     // 選択中の訪問先
let weatherResults  = {};       // 訪問先のid → 天気の取得結果 { data, visitItems（訪問日の日中の予報。なければ null）, error, badKey }

function currentTrip(){
    return getTrip(selectedTripId);
}
// 訪問日の日中の予報。まだ届いていない・予報がないときは null
function visitItemsOf(place){
    const result = weatherResults[place.id];
    return (result && result.visitItems) || null;
}
