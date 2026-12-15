//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//Tour Planner
//  先に読み込むファイル
//   weather-icons.js … 天気のアイコンとイラスト
//   checklist.js     … 持ち物を決める
//   message.js       … 画面上部の一言を決める
//   suggest.js       … 場所・住所の検索と入力候補
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//初期設定
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
const defaultLat = 35.713456;   //初期表示の緯度
const defaultLon = 139.663682;  //初期表示の経度
const STORAGE_KEY = "weather-trips";  //旅行計画を保存する localStorage のキー
const KEY_STORAGE = "openweather-key";  //OpenWeatherのAPIキーを保存する localStorage のキー
const DAYTIME = [6, 21];        //訪問時間とみなす時間帯（6時〜21時）。一言と持ち物の判断に使う
const CACHE_MINUTES = 10;       //同じ場所の天気を再取得しない時間（分）
const FAR_DAYS = 14;            //既存の訪問日からこの日数以上離れた日に追加するとき、確認を出す
const SPOTS_FIRST = 3;          //観光地を最初に表示する件数

let selectedTripId  = null;     // 選択中の旅行
let selectedDay     = null;     // 選択中の日（"YYYY-MM-DD"）
let selectedPlaceId = null;     // 選択中の訪問先
let weatherResults  = {};       // 訪問先のid → 天気の取得結果
let weatherRequestId = 0;       // 連続で切り替えたとき、古い結果で上書きしないための番号
let spotsRequestId  = 0;

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//便利関数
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
// 3時間分の降水量（雨＋雪、mm）
function precipitation(item){
    return ((item.rain && item.rain["3h"]) || 0) + ((item.snow && item.snow["3h"]) || 0);
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//旅行データの保存・読み込み（localStorage）
//  旅行：{ id, name, date（出発日）, places: [訪問先], checked: { 持ち物のkey: true } }
//  訪問先：{ id, name, address, title（検索結果の住所）, lat, lon, date（訪問日） }
//  places は訪問日の順。同じ日の中では、訪問する順に並んでいる
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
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
    trip.places.sort((a, b) => a.date.localeCompare(b.date));
    return trip;
}
function saveTrips(trips){
    trips.sort((a, b) => a.date.localeCompare(b.date));   // 出発日の早い順
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
}
function getTrip(id){
    return loadTrips().find(t => t.id === id);
}
function currentTrip(){
    return getTrip(selectedTripId);
}
function updateTrip(trip){
    trip.places.sort((a, b) => a.date.localeCompare(b.date));
    saveTrips(loadTrips().map(t => t.id === trip.id ? trip : t));
}
// 旅行に含まれる日（訪問先がある日。なければ出発日）
function tripDays(trip){
    return trip.places.length ? [...new Set(trip.places.map(p => p.date))] : [trip.date];
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//お知らせ（削除したあとの「元に戻す」）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
// 入力欄の下の文言。isError なら赤い文字とアイコンで出す
function showMessage(selector, text, isError){
    $(selector).toggleClass("error", !!isError).text(text);
}

let toastTimer = null;
function showToast(text, undo){
    clearTimeout(toastTimer);
    $("#toast span").text(text);
    $("#toast button").toggle(!!undo).off("click").on("click", function(){
        $("#toast").prop("hidden", true);
        undo();
    });
    $("#toast").prop("hidden", false);
    toastTimer = setTimeout(() => $("#toast").prop("hidden", true), 8000);
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//旅行の切り替え・作成・編集・削除
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
let editingTripId = null;   // 編集中の旅行（null なら新しく作る）

// 右上のプラン名：保存した旅行の一覧を開く
$("#open-trips").on("click", function(){
    $("#trips-heading").text("旅行プランをえらぶ");
    $("#trip-form").hide();
    $("#trip-picker").show();
    renderTripList();
    $("#trips-dialog")[0].showModal();
});
// 「旅行プランを作る」（最初の1件）と「＋ 新しいプラン」：新規作成のフォームを開く
$("#create-first, #new-trip").on("click", () => openTripForm(null));

// trip を渡すと編集、null なら新規作成
// first：{ found: 場所, date: 日付 } を渡すと、作ったプランにその場所を入れる
let firstPlace = null;
function openTripForm(trip, first){
    editingTripId = trip ? trip.id : null;
    firstPlace = first || null;
    $("#trips-heading").text(trip ? "旅行プランの編集" : "旅行プランを作る");
    $("#trip-picker").hide();
    $("#trip-form").show();
    $("#trip-name").val(trip ? trip.name : "");
    $("#trip-date").val(trip ? trip.date : first ? first.date : "");
    $("#trip-form button[type=submit]").text(trip ? "保存する" : "作る");
    $("#trip-form-note").toggle(!!trip || !!first)
        .text(first ? `作ったプランの出発日に「${first.found.name || first.found.address}」を入れます。` : "出発日を変えると、訪問日も同じ日数だけずれます。");
    const dialog = $("#trips-dialog")[0];
    if(!dialog.open) dialog.showModal();
    $("#trip-name").trigger("focus");
}
$("#cancel-trip-edit").on("click", () => $("#trips-dialog")[0].close());

$("[data-close]").on("click", function(){
    $(this).closest("dialog")[0].close();
});
// ダイアログの外側を押したら閉じる
$("dialog").on("mousedown", function(e){
    if(e.target !== this) return;
    const box = this.getBoundingClientRect();
    if(e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) this.close();
});

function renderTripList(){
    const $list = $("#trip-list").empty();
    loadTrips().forEach(function(trip){
        const days = tripDays(trip);
        const last = days[days.length - 1];
        const range = formatDay(days[0]) + (last !== days[0] ? "〜" + formatDay(last) : "");
        $("<li>").toggleClass("selected", trip.id === selectedTripId).append(
            $("<button>").attr("type", "button").addClass("stop-name")
                .append($("<b>").text(trip.name), $("<span>").text(`${range}、${trip.places.length}か所`))
                .on("click", function(){
                    selectTrip(trip.id);
                    $("#trips-dialog")[0].close();
                }),
            $("<button>").attr({ type: "button", "aria-label": `${trip.name}を編集` }).addClass("text-button").text("編集")
                .on("click", () => openTripForm(trip)),
            $("<button>").attr({ type: "button", "aria-label": `${trip.name}を削除` }).addClass("text-button").text("削除")
                .on("click", () => deleteTrip(trip))
        ).appendTo($list);
    });
}

$("#trip-form").on("submit", function(e){
    e.preventDefault(); // フォーム送信でページが再読み込みされるのを止める
    const name = $("#trip-name").val().trim();
    const date = $("#trip-date").val();
    if(!name || !date) return;

    if(editingTripId){
        const trip = getTrip(editingTripId);
        if(!trip) return;
        // 出発日を変えたら、訪問日も同じ日数だけずらす
        const diff = daysBetween(trip.date, date);
        trip.places.forEach(p => { p.date = shiftDay(p.date, diff); });
        trip.name = name;
        trip.date = date;
        updateTrip(trip);
        selectTrip(trip.id);
        $("#trips-dialog")[0].close();
        return;
    }
    const trip = { id: newId(), name: name, date: date, places: [], checked: {} };
    saveTrips([...loadTrips(), trip]);
    $("#trips-dialog")[0].close();
    setMapOpen(false);
    showTab("plan");
    if(firstPlace){
        const found = firstPlace.found;
        firstPlace = null;
        selectedTripId = trip.id;
        commitAdd(found, date);
        scrollTo(0, 0);   // 新しいプランに切り替わったことが分かるように、上から見せる
        return;
    }
    selectTrip(trip.id);
    $("#add-query").trigger("focus");   // 続けて訪問先を入力できるようにする
});

function deleteTrip(trip){
    saveTrips(loadTrips().filter(t => t.id !== trip.id));
    if(trip.id === selectedTripId) selectFirstTrip();
    $("#trips-dialog")[0].close();
    showToast(`「${trip.name}」を削除しました`, function(){
        saveTrips([...loadTrips(), trip]);
        selectTrip(trip.id);
    });
}

// これから行く旅行のうち一番近いもの（なければ最初の旅行）を選ぶ
function selectFirstTrip(){
    const trips = loadTrips();
    const days = (t) => tripDays(t);
    const next = trips.find(t => days(t)[days(t).length - 1] >= todayString()) || trips[0];
    selectTrip(next ? next.id : null);
}

function selectTrip(id){
    selectedTripId = id;
    selectedDay = null;
    selectedPlaceId = null;
    weatherResults = {};
    showMessage("#add-message", "");
    renderTrip();
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//画面全体の表示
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
        if(!trip.places.some(p => p.id === selectedPlaceId)){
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

// スマホの画面切り替え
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

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//空色の部分：一言メッセージと大きな天気
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
function renderHero(trip){
    $("#hero-temp, #day-chips").empty();
    const show = function(date, title, note, scene, prop){
        $("#hero-date").text(date);
        $("#hero-title").empty().append(title.map(line => $("<span>").text(line)));
        $("#hero-note").empty().append(splitPhrases(note).map(p => $("<span>").text(p)));
        $("#hero-scene").html(wxScene(scene, prop));
    };

    if(trip.places.length === 0){
        show(formatDay(trip.date) + "出発", ["どこへ行こう？", "行き先を追加してね"], "場所の名前か住所で探せます。", "sunny", "hat");
        return;
    }

    renderDayChips(trip);
    const date = formatDay(selectedDay) + "のお天気";
    if(!getApiKey() && selectedDay >= todayString()){
        show(date, ["お天気を", "表示しよう"], "OpenWeatherのAPIキーを設定すると、予報と持ち物が出てきます。", "sunny", "hat");
        addHeroButton("天気の設定をする", openKeyDialog);
        return;
    }
    const results = trip.places.filter(p => p.date === selectedDay).map(p => weatherResults[p.id]);
    const ready = results.filter(r => r && r.visitItems);

    if(ready.length){
        // その日のすべての訪問先の予報をまとめて、一言を決める
        const slots = ready.flatMap(r => r.visitItems.map(item =>
            ({ hour: Number(localTime(item.dt, r.data.city.timezone).slice(11, 13)), item: item })
        )).sort((a, b) => a.hour - b.hour);
        const m = buildMessage(slots);
        const s = weatherStats(slots.map(x => x.item));
        show(date, m.title, m.text, m.scene, m.prop);
        $("#hero-temp").append(
            $("<b>").text(s.maxTemp + "°"),
            $("<span>").text(`最低 ${s.minTemp}°`),
            $("<span>").text(`${s.hasSnow ? "雪" : "雨"} ${s.maxPop}%`)
        );
    }else if(results.some(r => !r)){
        show(date, ["お天気を", "確認しています"], "", "cloudy");
    }else if(results.some(r => r.badKey)){
        show(date, ["APIキーを", "確認してください"], "設定されているキーでは、天気を取得できませんでした。", "cloudy");
        addHeroButton("天気の設定を開く", openKeyDialog);
    }else if(results.some(r => r.error)){
        show(date, ["お天気を", "取得できませんでした"], "通信の状態を確認してください。", "cloudy");
        addHeroButton("もう一度試す", () => loadWeather(currentTrip()));
    }else if(selectedDay < todayString()){
        show(date, ["おつかれさま。", "楽しい旅だったかな"], "この日は過ぎているので、予報はありません。", "sunny", "hat");
    }else{
        show(date, ["天気予報は", "もう少し待ってね"], `予報が見られるのは5日前からです。${formatDay(shiftDay(selectedDay, -5))}ごろにまた見に来てください。`, "cloudy");
    }
}

// 「、」「。」の後で文を区切る。区切りごとにまとめて表示し、言葉の途中で改行されないようにする
function splitPhrases(text){
    return text.match(/[^、。]+[、。]*/g) || [];
}
function addHeroButton(label, onClick){
    $("#hero-note").append($("<br>"), $("<button>").attr("type", "button").addClass("button").css("margin-top", "12px")
        .text(label).on("click", onClick));
}

function renderDayChips(trip){
    tripDays(trip).forEach(function(day){
        const items = trip.places.filter(p => p.date === day)
            .flatMap(p => (weatherResults[p.id] && weatherResults[p.id].visitItems) || []);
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

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//旅程（日ごとの訪問先）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
// 旅程に出す日：出発日から最後の訪問日まで（訪問先がない日も含む）＋次の日
// 訪問先がない日も出しておくと、そこへドラッグして移せる
function timelineDays(trip){
    const days = tripDays(trip);
    const first = trip.date < days[0] ? trip.date : days[0];
    const last = days[days.length - 1];
    const length = daysBetween(first, last);
    const list = length <= 10   // 間が空きすぎる旅行では、訪問先がある日だけにする
        ? Array.from({ length: length + 1 }, (_, i) => shiftDay(first, i))
        : days;
    return [...list, shiftDay(last, 1)];
}

function renderTimeline(trip){
    if(isDragging) return;   // ドラッグ中に作り直すと操作が途切れるので、終わってから表示する
    // つまみや「…」をキーボードで操作中なら、作り直した後も選択したままにする
    const $focused = $(document.activeElement).filter(".grip, .edit-stop");
    const focusedId = $focused.closest(".stop").attr("data-id");
    const focusedPart = $focused.is(".grip") ? ".grip" : ".edit-stop";
    sortables.forEach(x => x.destroy());
    sortables = [];
    $("#plan-tools").toggle(trip.places.length > 0);
    $("#drag-hint").text(matchMedia("(pointer: coarse)").matches
            ? "長押ししてから動かすと、順番や日にちを変えられます。"
            : "ドラッグすると、順番や日にちを変えられます。");
    const $area = $("#timeline").empty();
    if(trip.places.length === 0){
        $("<p>").addClass("empty").text("上の欄から、行きたい場所を追加してください。").appendTo($area);
        return;
    }
    timelineDays(trip).forEach(function(day){
        const $list = $("<ol>").attr("data-day", day);
        trip.places.forEach(function(place, i){
            if(place.date === day) $list.append(buildStop(place, i + 1));
        });
        $("<section>").toggleClass("no-stops", !$list.children().length)
            .append($("<h2>").text(formatDay(day)), $list).appendTo($area);
    });
    setupDrag();
    if(focusedId) focusStop(focusedId, focusedPart);
}
// 訪問先のつまみ（".grip"）か「…」（".edit-stop"）にフォーカスする
function focusStop(id, part){
    $(".stop").filter((_, el) => el.dataset.id === id).find(part).trigger("focus");
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//ドラッグ＆ドロップで日程を変える（SortableJS）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
let sortables  = [];
let isDragging = false;

function setupDrag(){
    if(typeof Sortable === "undefined") return;   // ライブラリを読み込めなかったとき
    $("#timeline ol").each(function(){
        sortables.push(Sortable.create(this, {
            group: "timeline",            // 同じグループの日どうしで移動できる
            animation: 180,
            forceFallback: true,          // どのブラウザでも同じ見た目で動かす
            fallbackTolerance: 5,         // 少し動いただけなら、クリックとして扱う
            delay: 180,                   // スマホでは長押しで開始（画面のスクロールと区別する）
            delayOnTouchOnly: true,
            touchStartThreshold: 5,
            filter: "details, .edit-stop",   // ここからはドラッグを始めない
            preventOnFilter: false,
            ghostClass: "drag-ghost",
            fallbackClass: "drag-item",
            onStart: function(){
                isDragging = true;
                $("body").addClass("dragging");
            },
            onEnd: function(e){
                isDragging = false;
                $("body").removeClass("dragging");
                const order = readTimeline();
                const id = e.item.dataset.id;
                // ライブラリの後片付けが終わってから、画面を作り直す
                setTimeout(() => changeSchedule(order, id), 0);
            }
        }));
    });
}

// 画面の並びを読み取る → [{ id, date }, ...]
function readTimeline(){
    return $("#timeline .stop").map(function(){
        return { id: this.dataset.id, date: $(this).closest("ol").attr("data-day") };
    }).get();
}

// trip の訪問先を order の順番・日付にする
function applySchedule(tripId, order){
    const trip = getTrip(tripId);
    if(!trip) return;
    const rank = (p) => {
        const i = order.findIndex(o => o.id === String(p.id));
        return i < 0 ? order.length : i;
    };
    trip.places.sort((a, b) => rank(a) - rank(b));
    trip.places.forEach(function(p){
        const target = order.find(o => o.id === String(p.id));
        if(target) p.date = target.date;
    });
    updateTrip(trip);
}

// 並びを保存して表示し直す。movedId：動かした訪問先のid
function changeSchedule(order, movedId){
    const tripId = selectedTripId;
    const trip = currentTrip();
    const before = trip.places.map(p => ({ id: String(p.id), date: p.date }));
    if(JSON.stringify(before) === JSON.stringify(order)){
        renderTimeline(trip);
        return false;
    }
    applySchedule(tripId, order);
    const place = currentTrip().places.find(p => String(p.id) === movedId);
    const changedPlace = selectedPlaceId !== place.id;
    selectedPlaceId = place.id;
    selectedDay = place.date;
    renderTrip(!changedPlace);

    const oldDate = before.find(o => o.id === movedId).date;
    showToast(oldDate === place.date ? `「${place.name}」の順番を変えました` : `「${place.name}」を${formatDay(place.date)}に移しました`, function(){
        applySchedule(tripId, before);
        if(tripId !== selectedTripId) return;
        selectedDay = oldDate;
        renderTrip(true);
    });
    return true;
}

// 1つ上・下への移動（つまみを選んで ↑↓ キー、または「…」メニュー）。日の端まで行くと、となりの日に移る
function moveByKey(id, step, part){
    const days = timelineDays(currentTrip()).map(day => ({ day: day, ids: [] }));
    readTimeline().forEach(o => days.find(d => d.day === o.date).ids.push(o.id));
    const d = days.findIndex(x => x.ids.includes(id));
    const ids = days[d].ids;
    const i = ids.indexOf(id);
    const next = days[d + step];
    if(ids[i + step] !== undefined){
        [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    }else if(next){
        ids.splice(i, 1);
        if(step > 0) next.ids.unshift(id);
        else next.ids.push(id);
    }else return;
    changeSchedule(days.flatMap(x => x.ids.map(v => ({ id: v, date: x.day }))), id);
    focusStop(id, part);
}

// ＝＝＝ 訪問先の「…」メニュー ＝＝＝
const stopMenu = $("#stop-menu")[0];
let menuPlaceId = null;
let menuClosedAt = 0;

function openStopMenu(button, id){
    // 開いているときに同じ「…」を押したら、閉じるだけにする（外側を押した扱いで先に閉じている）
    if(menuPlaceId === id && Date.now() - menuClosedAt < 300) return;
    menuPlaceId = id;
    // いちばん上の訪問先は、それより上に動かせない
    const first = readTimeline()[0];
    const isTop = first.id === String(id) && first.date === timelineDays(currentTrip())[0];
    $(stopMenu).find("[data-menu=up]").prop("disabled", isTop);
    stopMenu.showPopover();
    // 「…」のすぐ下に出す。画面の下にはみ出すときは上に出す
    const at = button.getBoundingClientRect();
    const below = at.bottom + 4;
    const top = below + stopMenu.offsetHeight > innerHeight - 8 ? at.top - stopMenu.offsetHeight - 4 : below;
    $(stopMenu).css({ left: Math.max(8, at.right - stopMenu.offsetWidth) + "px", top: Math.max(8, top) + "px" });
    $(stopMenu).find("button").not(":disabled").first().trigger("focus");
}
stopMenu.addEventListener("beforetoggle", function(e){
    if(e.newState === "closed") menuClosedAt = Date.now();
});
// 画面を動かしたら、位置がずれるので閉じる
$(window).on("scroll resize", () => stopMenu.matches(":popover-open") && stopMenu.hidePopover());
$(stopMenu).on("keydown", function(e){
    if(e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const $items = $(this).find("button").not(":disabled");
    const next = $items.index(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
    $items.eq(next % $items.length).trigger("focus");
}).on("click", "button", function(){
    const id = menuPlaceId;
    const action = $(this).data("menu");
    stopMenu.hidePopover();
    menuClosedAt = 0;
    if(!currentTrip().places.some(p => p.id === id)) return;
    if(action === "date")   openDateDialog(id);
    if(action === "up")     moveByKey(String(id), -1, ".edit-stop");
    if(action === "down")   moveByKey(String(id), 1, ".edit-stop");
    if(action === "edit")   openPlaceDialog(id);
    if(action === "delete") deletePlace(id);
});

// 日付を選んで移す（その日の最後に入る）
let movingPlaceId = null;
function openDateDialog(id){
    const place = currentTrip().places.find(p => p.id === id);
    movingPlaceId = id;
    $("#date-label").text(`「${place.name}」に行く日`);
    $("#move-date").val(place.date);
    $("#date-dialog")[0].showModal();
}
$("#date-form").on("submit", function(e){
    e.preventDefault();
    const date = $("#move-date").val();
    const id = String(movingPlaceId);
    $("#date-dialog")[0].close();
    const order = currentTrip().places.map(p => ({ id: String(p.id), date: p.date }));
    const item = order.find(o => o.id === id);
    if(!item || item.date === date) return;
    const others = order.filter(o => o !== item);
    changeSchedule([...others, { id: id, date: date }].sort((a, b) => a.date.localeCompare(b.date)), id);
    focusStop(id, ".edit-stop");
});

function buildStop(place, number){
    const result = weatherResults[place.id];
    const $weather = $("<div>").addClass("stop-weather");
    let $details = null;

    if(result && result.visitItems){
        const s = weatherStats(result.visitItems);
        $weather.append(wxIcon(wxWorst(result.visitItems), 52), $("<div>").addClass("stop-temp").append(
            $("<b>").text(`${s.maxTemp}°/${s.minTemp}°`), document.createTextNode(`${s.hasSnow ? "雪" : "雨"} ${s.maxPop}%`)));
        $details = buildHours(result);
    }else{
        const text = !result ? "確認中" : result.error ? "取得できません" : place.date < todayString() ? "終了" : !getApiKey() ? "未設定" : "予報はまだ";
        $weather.append($("<div>").addClass("stop-temp").text(text));
    }

    return $("<li>").addClass("stop").attr("data-id", place.id).toggleClass("selected", place.id === selectedPlaceId).append(
        $("<button>").attr({ type: "button", title: "ドラッグで移動", "aria-label": `${place.name}を移動（上下の矢印キー）` }).addClass("grip")
            .html(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>`)
            .on("keydown", function(e){
                if(e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                e.preventDefault();
                moveByKey(String(place.id), e.key === "ArrowUp" ? -1 : 1, ".grip");
            }),
        // 番号も、名前と同じように押して選べる（キーボードでは名前のボタンを使う）
        $("<div>").addClass("stop-line").append($("<button>").attr({ type: "button", tabindex: -1, "aria-hidden": "true" }).addClass("num-button")
            .append($("<span>").addClass("num").text(number)).on("click", () => selectPlace(place.id))),
        $("<div>").addClass("stop-body").append(
            $("<div>").addClass("stop-row").append(
                $("<button>").attr("type", "button").addClass("stop-name")
                    .append($("<b>").text(place.name), $("<span>").text(place.title))
                    .on("click", () => selectPlace(place.id)),
                $weather,
                $("<button>").attr({ type: "button", "aria-label": `${place.name}のメニュー`, "aria-haspopup": "menu" }).addClass("round edit-stop").text("…")
                    .on("click", function(){ openStopMenu(this, place.id); })
            ),
            $details
        )
    );
}

// 3時間ごとの予報（押すと開く）
function buildHours(result){
    const tz = result.data.city.timezone;
    const $list = $("<ul>").addClass("hours");
    const hourOf = (item) => Number(localTime(item.dt, tz).slice(11, 13));
    result.visitItems.forEach(function(item){   // 6時〜21時の分（DAYTIME）
        $("<li>").append(
            $("<span>").text(hourOf(item) + "時"),
            wxIcon(wxType(item), 40),
            $("<b>").text(Math.round(item.main.temp) + "°"),
            $("<span>").text(`${Math.round(item.pop * 100)}%`),
            $("<span>").text(`風 ${Math.round(item.wind.speed)}m`)
        ).appendTo($list);
    });
    // 予報の最終日は、途中の時刻までしか届かない
    const lastHour = hourOf(result.visitItems[result.visitItems.length - 1]);
    const partial = lastHour < DAYTIME[1] ? `この日は、まだ${lastHour}時までの予報です。` : "";
    // 日の出・日の入りはAPIが「今日」の分しか返さないので、目安として表示する
    const sun = (t) => localTime(t, tz).slice(11, 16);
    return $("<details>").append($("<summary>").text("時間ごとの予報"), $list,
        $("<p>").addClass("note").text(`${partial}日の出 ${sun(result.data.city.sunrise)}ごろ、日の入 ${sun(result.data.city.sunset)}ごろ`));
}

// 訪問先を選ぶ：地図をその場所へ移動し、周辺の観光地を切り替える
function selectPlace(id){
    const trip = currentTrip();
    const place = trip && trip.places.find(p => p.id === id);
    if(!place) return;
    selectedPlaceId = id;
    if(place.date !== selectedDay){
        selectedDay = place.date;
        $("#add-date").val(selectedDay);
        renderHero(trip);
    }
    $(".stop").each(function(){
        $(this).toggleClass("selected", this.dataset.id === String(id));
    });
    map.setView([place.lat, place.lon], 14);
    loadSpots(trip);
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//訪問先の追加
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
const addSuggest = setupSuggest("#add-query", searchAny, addFromCandidate);

// 検索・地図から選んだ場所を追加する
function addFromCandidate(item){
    requestAdd(item, false);
}

// 追加の入口（検索・地図・周辺の観光地のすべてで使う）。日付が離れすぎていたら、先に確認する
// keepSpots：周辺の観光地の一覧を残す（一覧から続けて追加できるようにする）
let farAdd = null;   // 確認中の追加 { found, date, keepSpots }
function requestAdd(found, keepSpots){
    const trip = currentTrip();
    if(!trip) return;
    const date = $("#add-date").val() || selectedDay;
    const days = tripDays(trip);
    const nearest = days.reduce((a, b) => Math.abs(daysBetween(b, date)) < Math.abs(daysBetween(a, date)) ? b : a);
    const distance = Math.abs(daysBetween(nearest, date));
    if(distance < FAR_DAYS) return commitAdd(found, date, keepSpots);

    farAdd = { found: found, date: date, keepSpots: keepSpots };
    showMessage("#add-message", "");
    $("#far-text").text(`追加する日は${formatDay(date)}です。「${trip.name}」の${trip.places.length ? "いちばん近い予定" : "出発日"}（${formatDay(nearest)}）から${distance}日離れています。`);
    $("#far-dialog")[0].showModal();
}
$("#far-add").on("click", function(){
    $("#far-dialog")[0].close();
    commitAdd(farAdd.found, farAdd.date, farAdd.keepSpots);
});
$("#far-new").on("click", function(){
    $("#far-dialog")[0].close();
    openTripForm(null, farAdd);
});

function commitAdd(found, date, keepSpots){
    const place = addPlace(selectedTripId, found.name || found.address, found, date);
    if(!place) return;
    selectedDay = date;
    if(!keepSpots){
        addSuggest.close();
        $("#add-query").val("");
        showMessage("#add-message", "");
        selectedPlaceId = place.id;
    }
    renderTrip(keepSpots);
    showAddedToast(place);
}

// 入力や日付が変わったら、古い文言を消す
$("#add-form").on("input change", () => showMessage("#add-message", ""));
$("#place-form").on("input", () => showMessage("#place-message", ""));

// 候補を選ばずに「追加」を押したとき：先頭の候補を追加する
$("#add-form").on("submit", async function(e){
    e.preventDefault();
    const query = $("#add-query").val().trim();
    if(!query) return $("#add-query").trigger("focus");
    const shown = addSuggest.first();   // すでに候補が出ていれば、それを使う
    if(shown) return addFromCandidate(shown);
    const tripId = selectedTripId;
    const $button = $(this).find("button[type=submit]").prop("disabled", true);
    addSuggest.close();
    showMessage("#add-message", "探しています...");
    try{
        const results = await searchAny(query);
        // 探している間に、別の旅行へ切り替えた・入力を変えた
        if(tripId !== selectedTripId || $("#add-query").val().trim() !== query) return;
        if(results.length === 0){
            showMessage("#add-message", "見つかりませんでした。別の名前か、都道府県からの住所で試してください。", true);
        }else{
            addFromCandidate(results[0]);
        }
    }catch(error){
        console.error(error);
        showMessage("#add-message", "検索に失敗しました。少し待ってからもう一度試してください。", true);
    }finally{
        $button.prop("disabled", false);
    }
});

// 旅行に訪問先を加えて保存する（表示の更新は呼び出し側で行う）
function addPlace(tripId, name, found, date){
    const trip = getTrip(tripId);
    if(!trip || !date) return null;
    const place = {
        id: newId(), name: name, address: found.address, title: found.address,
        lat: found.lat, lon: found.lon, date: date
    };
    trip.places.push(place);
    updateTrip(trip);
    return place;
}

function showAddedToast(place){
    const tripId = selectedTripId;
    showToast(`「${place.name}」を${formatDay(place.date)}に追加しました`, () => removePlace(tripId, place.id));
}

function removePlace(tripId, placeId){
    const trip = getTrip(tripId);
    if(!trip) return;
    trip.places = trip.places.filter(p => p.id !== placeId);
    updateTrip(trip);
    if(tripId === selectedTripId) renderTrip();
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//訪問先の編集・削除
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
let editingPlaceId = null;
let pickedAddress  = null;   // 住所の候補から選んだもの（正確な緯度経度を持っている）

const placeSuggest = setupSuggest("#place-address", searchAddresses, function(item){
    pickedAddress = item;
    $("#place-address").val(item.address);
});

function openPlaceDialog(id){
    const place = currentTrip().places.find(p => p.id === id);
    editingPlaceId = id;
    pickedAddress = null;
    $("#place-name").val(place.name);
    $("#place-address").val(place.title);
    showMessage("#place-message", "");
    $("#place-dialog")[0].showModal();
}

$("#place-form").on("submit", async function(e){
    e.preventDefault();
    const tripId  = selectedTripId;
    const placeId = editingPlaceId;
    const name    = $("#place-name").val().trim();
    const address = $("#place-address").val().trim();
    if(!name || !address) return;

    const before = getTrip(tripId).places.find(p => p.id === placeId);
    let found = null;
    if(address !== before.title){   // 住所が変わったときだけ、場所を探し直す
        if(pickedAddress && pickedAddress.address === address){
            found = pickedAddress;
        }else{
            const $button = $(this).find("button[type=submit]").prop("disabled", true);
            placeSuggest.close();
            showMessage("#place-message", "住所を探しています...");
            try{
                const results = await searchAddresses(address);
                if(editingPlaceId !== placeId || !$("#place-dialog")[0].open) return;   // 途中で閉じた
                if(results.length > 1){
                    showMessage("#place-message", "候補から選んでください。");
                    placeSuggest.show(results);
                    return;
                }
                if(results.length === 0){
                    showMessage("#place-message", "住所が見つかりませんでした。都道府県から入力してください。", true);
                    return;
                }
                found = results[0];
            }catch(error){
                console.error(error);
                showMessage("#place-message", "住所の検索に失敗しました。", true);
                return;
            }finally{
                $button.prop("disabled", false);
            }
        }
    }

    const trip = getTrip(tripId);
    const place = trip.places.find(p => p.id === placeId);
    place.name = name;
    if(found) Object.assign(place, { address: found.address, title: found.address, lat: found.lat, lon: found.lon });
    updateTrip(trip);
    selectedPlaceId = placeId;
    selectedDay = place.date;
    $("#place-dialog")[0].close();
    renderTrip();
});

$("#place-delete").on("click", function(){
    $("#place-dialog")[0].close();
    deletePlace(editingPlaceId);
});
function deletePlace(id){
    const tripId = selectedTripId;
    const trip = currentTrip();
    const index = trip.places.findIndex(p => p.id === id);
    const place = trip.places[index];
    removePlace(tripId, place.id);
    showToast(`「${place.name}」を削除しました`, function(){
        const latest = getTrip(tripId);
        if(!latest) return;
        latest.places.splice(index, 0, place);   // 元の位置に戻す
        updateTrip(latest);
        if(tripId === selectedTripId) renderTrip();
    });
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//MAP表示処理（Leaflet + OpenStreetMap）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
const map = L.map("map").setView([defaultLat, defaultLon], 10);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
const tripLayer = L.layerGroup().addTo(map);   // 訪問先のピンと順路
const spotLayer = L.layerGroup().addTo(map);   // 観光地の丸

// 訪問先に番号付きのピンを立て、訪問順に線でつなぐ
function renderMap(trip){
    tripLayer.clearLayers();
    if(!trip) return;
    L.polyline(trip.places.map(p => [p.lat, p.lon]), { color: "#27405e", weight: 4, dashArray: "2 10" }).addTo(tripLayer);
    trip.places.forEach(function(place, i){
        L.marker([place.lat, place.lon], {
            icon: L.divIcon({ className: "num-marker", html: `<span class="num">${i + 1}</span>`, iconSize: [44, 44] }),   // 押せる範囲は44px、見た目は34px
            title: place.name
        }).bindTooltip($("<span>").text(place.name)[0], {
            permanent: isMapOpen(),   // 拡大表示のときは、名前をいつも出しておく
            // となり合うピンの名前が重なりにくいように、上と下に交互に出す
            direction: i % 2 ? "bottom" : "top", offset: [0, i % 2 ? 16 : -16]
        })
          .on("click", () => selectPlace(place.id))
          .addTo(tripLayer);
    });
    fitMap(trip);
}
function fitMap(trip){
    if(!trip || trip.places.length === 0) return;
    map.fitBounds(trip.places.map(p => [p.lat, p.lon]), {
        padding: isMapOpen() ? [80, 60] : [40, 40],   // 拡大表示では、名前が端で切れないように余白を広げる
        maxZoom: 14
    });
}

// ＝＝＝ 地図の拡大表示 ＝＝＝
let mapOpener = null;   // 閉じたあとに選択を戻すボタン

function isMapOpen(){
    return document.body.classList.contains("map-open");
}
function setMapOpen(open){
    if(open === isMapOpen()) return;
    const trip = currentTrip();
    if(open) mapOpener = document.activeElement;
    $("body").toggleClass("map-open", open);
    $(".hero, .col-main, #pack, #tabs").prop("inert", open);   // 後ろの画面を操作できないようにする
    $("#map-title").text(trip ? `${trip.name}の地図` : "地図");
    $("#map-area").attr(open ? { role: "dialog", "aria-modal": "true" } : { role: null, "aria-modal": null });
    map.closePopup();
    map.invalidateSize({ pan: false });   // 大きさが変わったことを地図に知らせる
    renderMap(trip);
    if(open) $("#close-map").trigger("focus");
    else if(mapOpener) mapOpener.focus();
}
$("#check-map, #expand-map").on("click", () => setMapOpen(true));
$("#close-map").on("click", () => setMapOpen(false));
$(document).on("keydown", function(e){
    if(e.key === "Escape") setMapOpen(false);
});

// 地図を押す：その地点の今日の天気を吹き出しで表示し、旅程に追加もできる
map.on("click", async function(e){
    const pos = e.latlng.wrap();   // 経度を -180〜180 に収める
    const $box = $("<div>").addClass("map-popup").text("確認しています...");
    const popup = L.popup({ minWidth: 200 }).setLatLng(e.latlng).setContent($box[0]).openOn(map);
    const [address, forecast] = await Promise.allSettled([reverseGeocode(pos.lat, pos.lng), fetchForecast(pos.lat, pos.lng)]);
    const title = address.value || `緯度${pos.lat.toFixed(3)} 経度${pos.lng.toFixed(3)}`;

    $box.empty().append($("<b>").text(title));
    if(forecast.status === "fulfilled"){
        const days = groupByDay(forecast.value);
        const items = visitHours(Object.values(days)[0], forecast.value);
        const s = weatherStats(items);
        $box.append($("<div>").addClass("popup-weather").append(
            wxIcon(wxWorst(items), 52), $("<span>").text(`今日 ${s.maxTemp}°/${s.minTemp}°、雨 ${s.maxPop}%`)));
    }else{
        $box.append($("<span>").text(
            !getApiKey() ? "天気を見るには、APIキーの設定が必要です。" :
            isBadKey(forecast.reason) ? "APIキーが正しくないため、天気を取得できませんでした。" : "天気を取得できませんでした。"));
        if(!getApiKey() || isBadKey(forecast.reason)){
            $box.append($("<button>").attr("type", "button").addClass("pill").text("天気の設定").on("click", function(){
                map.closePopup(popup);
                openKeyDialog();
            }));
        }
    }
    if(currentTrip()){
        $box.append(
            $("<button>").attr("type", "button").addClass("button").text("旅程に追加").on("click", function(){
                map.closePopup(popup);
                addFromCandidate({ name: title, address: title, lat: pos.lat, lon: pos.lng });
            }),
            $("<button>").attr("type", "button").addClass("pill").text("近くの観光地を見る").on("click", function(){
                map.closePopup(popup);
                setMapOpen(false);
                getSpots(pos.lat, pos.lng, title);
                showTab("plan");
                $("#nearby")[0].scrollIntoView({ block: "start" });
            })
        );
    }
    popup.update();
});

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//OpenWeatherAPI（天気情報を取得）5DAY/3hour
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
let forecastCache = {};   // "緯度,経度" → { data, time }

// ＝＝＝ APIキーの設定（使う人が入力し、このブラウザの中だけに保存する）＝＝＝
function getApiKey(){
    return localStorage.getItem(KEY_STORAGE) || "";
}
function isBadKey(error){
    return !!error && error.status === 401;   // 401：キーが間違っている、または有効になっていない
}
function openKeyDialog(){
    const saved = getApiKey();
    $("#key-input").val("");
    showMessage("#key-message", "");
    $("#key-status").text(saved ? `設定済みです（最後の4文字：${saved.slice(-4)}）。変えるときは、新しいキーを入力してください。` : "まだ設定されていません。");
    $("#key-delete").toggle(!!saved);
    if($("#trips-dialog")[0].open) $("#trips-dialog")[0].close();
    $("#key-dialog")[0].showModal();
    $("#key-input").trigger("focus");
}
// キーが変わったら、天気を取り直す
function applyApiKey(value){
    if(value) localStorage.setItem(KEY_STORAGE, value);
    else localStorage.removeItem(KEY_STORAGE);
    forecastCache = {};
    weatherResults = {};
    $("#key-dialog")[0].close();
    loadWeather(currentTrip());
}
$("#open-key").on("click", openKeyDialog);
$("#key-delete").on("click", function(){
    applyApiKey("");
    showToast("APIキーを削除しました");
});
$("#key-input").on("input", () => showMessage("#key-message", ""));
$("#key-form").on("submit", async function(e){
    e.preventDefault();
    const value = $("#key-input").val().trim();
    if(!value) return;
    const $button = $(this).find("button[type=submit]").prop("disabled", true);
    showMessage("#key-message", "キーを確認しています...");
    try{
        await requestForecast(defaultLat, defaultLon, value);   // 保存する前に、実際に使えるか試す
        if(!$("#key-dialog")[0].open || $("#key-input").val().trim() !== value) return;   // 途中で閉じた・書き換えた
        applyApiKey(value);
        showToast("APIキーを保存しました");
    }catch(error){
        showMessage("#key-message", isBadKey(error)
            ? "このキーは使えませんでした。入力を確認してください。作ったばかりのキーは、使えるまで時間がかかることがあります。"
            : "キーを確認できませんでした。通信の状態を確認して、もう一度試してください。", true);
    }finally{
        $button.prop("disabled", false);
    }
});

function requestForecast(lat, lon, apiKey){
    return Promise.resolve($.ajax({
        url: "https://api.openweathermap.org/data/2.5/forecast",
        type: "get",
        data: { lat: lat, lon: lon, appid: apiKey, lang: "ja", units: "metric" },
        dataType: "json",
        timeout: 15000
    }));
}

function fetchForecast(lat, lon){
    const apiKey = getApiKey();
    if(!apiKey) return Promise.reject(new Error("APIキーが設定されていません"));
    const cacheKey = lat.toFixed(3) + "," + lon.toFixed(3);
    const cached = forecastCache[cacheKey];
    if(cached && Date.now() - cached.time < CACHE_MINUTES * 60 * 1000) return Promise.resolve(cached.data);

    return requestForecast(lat, lon, apiKey).then(function(data){
        forecastCache[cacheKey] = { data: data, time: Date.now() };
        return data;
    });
}

// 3時間ごとの予報を、現地の日付ごとにまとめる → { "2026-12-24": [予報, ...], ... }
function groupByDay(data){
    const days = {};
    data.list.forEach(function(item){
        const day = localTime(item.dt, data.city.timezone).slice(0, 10);
        if(!days[day]) days[day] = [];
        days[day].push(item);
    });
    return days;
}

// 1日分の予報のうち、訪問時間帯（DAYTIME）のものだけにする。残っていなければ全部使う
function visitHours(items, data){
    const daytime = items.filter(function(i){
        const hour = Number(localTime(i.dt, data.city.timezone).slice(11, 13));
        return hour >= DAYTIME[0] && hour <= DAYTIME[1];
    });
    return daytime.length ? daytime : items;
}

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
            const days = groupByDay(data);
            const items = days[place.date];
            weatherResults[place.id] = { data: data, days: days, visitItems: items ? visitHours(items, data) : null };
        });
        renderWeatherParts(trip);
    });
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//持ち物チェックリストの表示（中身を決めるのは checklist.js）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
function renderChecklist(trip){
    const $list = $("#checklist").empty();
    $("#pack-note").text("");
    if(trip.places.length === 0){
        $("#pack-note").text("行き先を追加すると、天気にあわせた持ち物が出てきます。");
        updateProgress();
        return;
    }
    const results = trip.places.map(p => ({ place: p, visitItems: (weatherResults[p.id] || {}).visitItems || null }));

    // 予報がない訪問先は、リストに反映できていないことを知らせる
    const missing = trip.places.filter(p => weatherResults[p.id] && !weatherResults[p.id].visitItems && p.date >= todayString());
    if(missing.length && !getApiKey()) $("#pack-note").text("APIキーを設定すると、天気にあわせた持ち物も出てきます。");
    else if(missing.length) $("#pack-note").text(`${missing.map(p => p.name).join("、")}の天気は、まだ入っていません。`);

    const checked = getTrip(trip.id).checked;
    buildChecklist(results).forEach(function(item){
        const $box = $("<input>").attr("type", "checkbox").prop("checked", !!checked[item.key]).on("change", function(){
            // チェックの状態を旅行ごとに保存する
            const latest = getTrip(trip.id);
            if(!latest) return;
            if(this.checked) latest.checked[item.key] = true;
            else delete latest.checked[item.key];
            updateTrip(latest);
            updateProgress();
        });
        const $label = $("<span>").addClass("item").text(item.label);
        // 一部の訪問先だけで必要なものには、場所の名前を添える
        if(item.places.length && item.places.length < trip.places.length){
            const more = item.places.length > 2 ? `ほか${item.places.length - 2}か所` : "";
            $label.append($("<small>").text(item.places.slice(0, 2).join("、") + more));
        }
        $("<li>").append($("<label>").append($box, $label, item.badge ? $("<span>").addClass("badge").text(item.badge) : null)).appendTo($list);
    });
    updateProgress();
}

// 見出しを押して、折りたたむ・開く
$("#pack-toggle").on("click", function(){
    $(this).attr("aria-expanded", String($(this).attr("aria-expanded") !== "true"));
});

function updateProgress(){
    const $boxes = $("#checklist input");
    const left = $boxes.not(":checked").length;
    $(".pack-left").text($boxes.length === 0 ? "" : left === 0 ? "準備OK！" : `あと${left}つ`);
    $("#pack-banner").prop("hidden", $boxes.length === 0);
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//周辺の観光地（Wikipedia 位置検索API：キー不要）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
// 観光地ではない記事を除外するためのルール
const EXCLUDE_TITLE   = /(駅|警察署|消防署|郵便局|交番|学校|病院|区役所|市役所|町役場|村役場|出張所|変電所|インターチェンジ|ジャンクション|交差点)$/;
const EXCLUDE_EXTRACT = /^(株式会社|有限会社|一般社団法人|公益財団法人|公益社団法人|一般財団法人)/;

// 選択中の訪問先の周辺を探す
function loadSpots(trip){
    const place = trip && trip.places.find(p => p.id === selectedPlaceId);
    if(place){
        getSpots(place.lat, place.lon, place.name);
    }else{
        spotsRequestId++;   // 取得中の結果が後から表示されないようにする
        spotLayer.clearLayers();
        $("#spots").empty();
        $("#more-spots").hide();
        $("#spots-note").text("行き先を追加すると、近くの観光地が出てきます。");
    }
}

function getSpots(lat, lon, placeName){
    const requestId = ++spotsRequestId;
    spotLayer.clearLayers();
    $("#spots").empty();
    $("#more-spots").hide();
    $("#spots-note").text(`${placeName}の近くを探しています...`);
    fetchWikipediaPages(lat, lon).then(function(pages){
        if(requestId !== spotsRequestId) return;
        const spots = pages
            .filter(p => p.coordinates)
            .filter(p => !EXCLUDE_TITLE.test(p.title) && !EXCLUDE_EXTRACT.test(p.extract || ""))
            .map(p => {
                p.distance = map.distance([lat, lon], [p.coordinates[0].lat, p.coordinates[0].lon]);
                return p;
            })
            .filter(p => !(p.title === placeName && p.distance < 500))   // 訪問先そのものは除く
            .sort((a, b) => a.distance - b.distance)   // 近い順
            .slice(0, 20);
        renderSpots(spots, placeName);
    }).catch(function(error){
        console.error(error);
        if(requestId !== spotsRequestId) return;
        $("#spots-note").text("観光地を取得できませんでした。Wikipediaが混み合っている場合があります。 ").append(
            $("<button>").attr("type", "button").addClass("text-button").text("もう一度試す").on("click", () => getSpots(lat, lon, placeName)));
    });
}

// 座標の近くにあるWikipediaの記事を取得する
// 説明文などは1回に20件までしか返らないので、続き（continue）がなくなるまで繰り返して合体させる
async function fetchWikipediaPages(lat, lon){
    const params = {
        action:      "query",
        format:      "json",
        origin:      "*",                // 他サイトから呼び出すために必要
        generator:   "geosearch",        // 座標の近くにある記事を探す
        ggscoord:    lat + "|" + lon,
        ggsradius:   3000,               // 半径（メートル、最大10000）
        ggslimit:    50,
        prop:        "coordinates|pageimages|extracts|info",
        inprop:      "url",
        colimit:     50,
        exintro:     1,                  // 記事の冒頭だけ
        explaintext: 1,                  // HTMLではなくテキストで
        exsentences: 2,                  // 2文まで
        exlimit:     20,
        piprop:      "thumbnail",
        pithumbsize: 200,
        pilimit:     50
    };
    const pages = {};
    let next = {};
    let retries = 2;   // 混雑エラーのときに、待ってからやり直す回数
    for(let i = 0; i < 8 && next; i++){
        const data = await $.ajax({
            url: "https://ja.wikipedia.org/w/api.php",
            type: "get",
            dataType: "json",
            data: Object.assign({}, params, next)
        });
        if(data.error){   // 混雑時などは、通信は成功でも中身がエラーになっている
            if(retries-- === 0) throw new Error(data.error.info);
            await new Promise(resolve => setTimeout(resolve, 1500));
            continue;
        }
        Object.values((data.query && data.query.pages) || {}).forEach(p => {
            pages[p.pageid] = Object.assign(pages[p.pageid] || {}, p);
        });
        next = data.continue;
    }
    return Object.values(pages);
}

function renderSpots(spots, placeName){
    const $list = $("#spots").empty();
    $("#spots-note").text(spots.length ? `${placeName}の近く（Wikipediaより）` : "近くの観光地は見つかりませんでした。");
    spots.forEach(function(spot, i){
        const distance = spot.distance < 1000
            ? Math.round(spot.distance / 10) * 10 + "m"
            : (spot.distance / 1000).toFixed(1) + "km";
        const $detail = $("<div>");
        if(spot.thumbnail) $detail.append($("<img>").attr({ src: spot.thumbnail.source, alt: "", loading: "lazy" }));
        $detail.append($("<p>").text(spot.extract || ""),
            $("<a>").attr({ href: spot.fullurl, target: "_blank", rel: "noopener" }).text("Wikipediaで見る"));

        const $add = $("<button>").attr("type", "button").addClass("round").on("click", () => addSpot(spot));
        $("<li>").data("spot", spot).prop("hidden", i >= SPOTS_FIRST).append(
            $("<details>").append($("<summary>").append($("<b>").text(spot.title), $("<span>").text(`${distance}、くわしく`)), $detail),
            $add
        ).appendTo($list);
    });
    $("#more-spots").toggle(spots.length > SPOTS_FIRST);
    updateSpotButtons();
    renderSpotMarkers();
}
$("#more-spots").on("click", function(){
    $("#spots li").prop("hidden", false);
    $(this).hide();
    renderSpotMarkers();
});

// 一覧に出ている観光地を、地図にも表示する
function renderSpotMarkers(){
    spotLayer.clearLayers();
    $("#spots li").not("[hidden]").each(function(){
        const spot = $(this).data("spot");
        L.circleMarker([spot.coordinates[0].lat, spot.coordinates[0].lon], {
            radius: 7, color: "#27405e", weight: 2, fillColor: "#5fb3dc", fillOpacity: 1, bubblingMouseEvents: false
        }).bindPopup($("<b>").text(spot.title)[0]).addTo(spotLayer);
    });
}

function findSpotInTrip(trip, spot){
    const pos = spot.coordinates[0];
    return trip.places.find(p => p.name === spot.title && map.distance([p.lat, p.lon], [pos.lat, pos.lon]) < 500);
}
// 旅程に入っている観光地は、ボタンを「✓」にする
function updateSpotButtons(){
    const trip = currentTrip();
    $("#spots li").each(function(){
        const spot = $(this).data("spot");
        const added = !!(trip && findSpotInTrip(trip, spot));
        $(this).find(".round").prop("disabled", added).text(added ? "✓" : "＋")
            .attr("aria-label", added ? `${spot.title}は追加済み` : `${spot.title}を旅程に追加`);
    });
}

async function addSpot(spot){
    const tripId = selectedTripId;
    const pos = spot.coordinates[0];
    const address = await reverseGeocode(pos.lat, pos.lon).catch(() => "") || "住所不明（地図の位置で登録）";
    const trip = getTrip(tripId);
    if(!trip || findSpotInTrip(trip, spot)) return;   // 待っている間に削除・追加された場合
    if(tripId !== selectedTripId) return;
    requestAdd({ name: spot.title, address: address, lat: pos.lat, lon: pos.lon }, true);
}

//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//初期表示
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
$("#first-marks").html(wxMarks());
showTab("plan");
selectFirstTrip();
