//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//Tour Planner：画面全体の表示と、最初の処理
//  先に読み込むファイル（index.html の順番）
//   utils.js          … 日付の計算などの便利関数
//   storage.js        … 旅行とAPIキーの保存・読み込み
//   state.js          … いま選んでいる旅行・日・訪問先と、取得した天気
//   weather-api.js    … 天気予報の取得
//   place-search.js   … 場所・住所の検索
//   weather-icons.js  … 天気のアイコンとイラスト
//   checklist.js      … 持ち物を決める
//   message.js        … 画面上部の一言を決める
//   ui.js             … ボタン・お知らせ・ダイアログなどの共通部品
//   suggest.js        … 入力欄の下に候補を出す部品
//   map.js            … 地図
//   hero.js           … 空色の部分（一言と大きな天気）
//   timeline.js       … 旅程の表示
//   schedule.js       … 日程の変更（ドラッグ・メニュー）
//   pack.js           … 持ち物の表示
//   spots.js          … 周辺の観光地
//   places.js         … 訪問先の追加・編集・削除
//   trips.js          … 旅行の作成・切り替え・削除
//   api-key.js        … 天気の設定（APIキー）の画面
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// keepSpots：観光地の一覧を作り直さない（一覧から続けて追加できるようにする）
function renderTrip(keepSpots){
    const trip = currentTrip();
    $("#trip-label").text(trip ? trip.name : "");
    $("#open-trips").attr("aria-label", trip ? `旅行プランをえらぶ（今は「${trip.name}」）` : null);
    // プランが1つもないときは、ロゴと「旅行プランを作る」だけの画面にする
    const wasEmpty = $("body").hasClass("no-trips");
    $("body").toggleClass("no-trips", !trip);
    if(wasEmpty && trip) map.invalidateSize({ pan: false });   // 隠れていた地図の大きさを測り直す

    if(trip){
        // 選択中の日や訪問先がなくなっていたら選び直す（今日以降でいちばん早い日）
        const days = tripDays(trip);
        if(!days.includes(selectedDay)) selectedDay = days.find(d => d >= todayString()) || days[0];
        if(!findPlace(trip, selectedPlaceId)){
            const first = trip.places.find(p => p.date === selectedDay);
            selectedPlaceId = first ? first.id : null;
        }
        $("#add-date").val(selectedDay);
    }
    renderMap(trip);
    loadWeather(trip);   // 一言・旅程・持ち物は、天気がそろったら表示し直す
    if(keepSpots) updateSpotButtons();
    else loadSpots(trip);
}

function renderWeatherParts(trip){
    if(!trip) return;   // プランが1つもないときは、この部分は隠れている
    renderHero(trip);
    renderTimeline(trip);
    renderChecklist(trip);
}

// ＝＝＝ 天気の取得 ＝＝＝
let weatherRequestId = 0;       // 連続で切り替えたとき、古い結果で上書きしないための番号
// 旅行の全訪問先の天気を取得して、一言・旅程・持ち物を表示する
function loadWeather(trip){
    const requestId = ++weatherRequestId;
    if(trip && !getApiKey()){   // キーがないときは、天気なしで表示する
        weatherResults = {};
        trip.places.forEach(p => { weatherResults[p.id] = { visitItems: null }; });
        renderWeatherParts(trip);
        return;
    }
    renderWeatherParts(trip);   // 先に今ある情報で表示しておく
    if(!trip || trip.places.length === 0) return;

    Promise.allSettled(trip.places.map(p => fetchForecast(p.lat, p.lon))).then(function(responses){
        if(requestId !== weatherRequestId) return;   // もっと新しい表示があるので捨てる
        weatherResults = {};
        trip.places.forEach(function(place, i){
            if(responses[i].status === "rejected"){
                weatherResults[place.id] = { error: true, badKey: isBadKey(responses[i].reason), visitItems: null };
                return;
            }
            const data = responses[i].value;
            const items = groupByDay(data)[place.date];
            weatherResults[place.id] = { data: data, visitItems: items ? visitHours(items, data) : null };
        });
        renderWeatherParts(trip);
    });
}

// ＝＝＝ スマホの画面切り替え ＝＝＝
function showTab(name){
    $("body").attr("data-tab", name);
    $("#tabs button").removeAttr("aria-current").filter(`[data-go=${name}]`).attr("aria-current", "page");
    if(name === "map"){   // 隠れている間は地図の大きさが分からないので、表示したときに合わせ直す
        map.invalidateSize();
        fitMap(currentTrip());
    }
}
$("#tabs button").on("click", function(){
    const go = $(this).data("go");
    if(go === "add"){
        showTab("plan");
        $("#add-query").trigger("focus")[0].scrollIntoView({ block: "center" });
        return;
    }
    showTab(go);
    $("main")[0].scrollIntoView({ block: "start" });
});
$("#pack-banner").on("click", function(){
    showTab("pack");
    $("main")[0].scrollIntoView({ block: "start" });
});

// ＝＝＝ 最初の処理 ＝＝＝
$("#first-marks").html(wxMarks());
showTab("plan");
selectFirstTrip();
