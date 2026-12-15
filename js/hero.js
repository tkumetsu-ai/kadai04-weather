//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//空色の部分：一言メッセージと大きな天気
//  一言の中身を決めるのは message.js
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// 空色の部分の文言とイラストを入れ替える
function showHero(date, title, note, scene, prop){
    $("#hero-date").text(date);
    $("#hero-title").empty().append(title.map(line => $("<span>").text(line)));
    $("#hero-note").empty().append(splitPhrases(note).map(p => $("<span>").text(p)));
    $("#hero-scene").html(wxScene(scene, prop));
}
// 「、」「。」の後で文を区切る。区切りごとにまとめて表示し、言葉の途中で改行されないようにする
function splitPhrases(text){
    return text.match(/[^、。]+[、。]*/g) || [];
}
function addHeroButton(label, onClick){
    $("#hero-note").append($("<br>"), makeButton(label, "button", onClick).css("margin-top", "12px"));
}

function renderHero(trip){
    $("#hero-temp, #day-chips").empty();
    if(trip.places.length === 0){
        showHero(formatDay(trip.date) + "出発", ["どこへ行こう？", "行き先を追加してね"], "場所の名前か住所で探せます。", "sunny", "hat");
        return;
    }

    renderDayChips(trip);
    const date = formatDay(selectedDay) + "のお天気";
    if(!getApiKey() && selectedDay >= todayString()){
        showHero(date, ["お天気を", "表示しよう"], "OpenWeatherのAPIキーを設定すると、予報と持ち物が出てきます。", "sunny", "hat");
        addHeroButton("天気の設定をする", openKeyDialog);
        return;
    }
    const results = trip.places.filter(p => p.date === selectedDay).map(p => weatherResults[p.id]);
    const ready = results.filter(r => r && r.visitItems);

    if(ready.length){
        showHeroForecast(date, ready);
    }else if(results.some(r => !r)){
        showHero(date, ["お天気を", "確認しています"], "", "cloudy");
    }else if(results.some(r => r.badKey)){
        showHero(date, ["APIキーを", "確認してください"], "設定されているキーでは、天気を取得できませんでした。", "cloudy");
        addHeroButton("天気の設定を開く", openKeyDialog);
    }else if(results.some(r => r.error)){
        showHero(date, ["お天気を", "取得できませんでした"], "通信の状態を確認してください。", "cloudy");
        addHeroButton("もう一度試す", () => loadWeather(currentTrip()));
    }else if(selectedDay < todayString()){
        showHero(date, ["おつかれさま。", "楽しい旅だったかな"], "この日は過ぎているので、予報はありません。", "sunny", "hat");
    }else{
        showHero(date, ["天気予報は", "もう少し待ってね"], `予報が見られるのは5日前からです。${formatDay(shiftDay(selectedDay, -5))}ごろにまた見に来てください。`, "cloudy");
    }
}

// 予報がある日：その日のすべての訪問先の予報をまとめて、一言を決める
function showHeroForecast(date, results){
    const slots = results.flatMap(r => r.visitItems.map(item =>
        ({ hour: localHour(item, r.data.city.timezone), item: item })
    )).sort((a, b) => a.hour - b.hour);
    const m = buildMessage(slots);
    const s = weatherStats(slots.map(x => x.item));
    showHero(date, m.title, m.text, m.scene, m.prop);
    $("#hero-temp").append(
        $("<b>").text(s.maxTemp + "°"),
        $("<span>").text(`最低 ${s.minTemp}°`),
        $("<span>").text(`${s.hasSnow ? "雪" : "雨"} ${s.maxPop}%`)
    );
}

// ＝＝＝ 日付のボタン ＝＝＝
function renderDayChips(trip){
    tripDays(trip).forEach(function(day){
        const items = trip.places.filter(p => p.date === day).flatMap(p => visitItemsOf(p) || []);
        const $chip = $("<button>").attr({ type: "button", "aria-pressed": String(day === selectedDay) });
        if(items.length) $chip.append(wxIcon(wxWorst(items), 34));
        $chip.append($("<span>").text(formatShortDay(day)));
        $chip.on("click", () => selectDay(day)).appendTo("#day-chips");
    });
}

function selectDay(day){
    selectedDay = day;
    const trip = currentTrip();
    $("#add-date").val(day);
    renderHero(trip);
    const first = trip.places.find(p => p.date === day);
    if(first) selectPlace(first.id);
}
