//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//旅程（日ごとの訪問先）の表示
//  順番や日にちを変える操作は schedule.js
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// 旅程に出す日：出発日から最後の訪問日まで（訪問先がない日も含む）＋次の日
// 訪問先がない日も出しておくと、そこへドラッグして移せる
function timelineDays(trip){
    const days = tripDays(trip);
    const first = trip.date < days[0] ? trip.date : days[0];
    const last = days.at(-1);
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

// ＝＝＝ 訪問先1件 ＝＝＝
// 右側の天気の欄（予報がなければ、その理由を短く出す）
function buildStopWeather(place){
    const $weather = $("<div>").addClass("stop-weather");
    const result = weatherResults[place.id];
    const items = visitItemsOf(place);
    if(items){
        const s = weatherStats(items);
        return $weather.append(wxIcon(wxWorst(items), 52), $("<div>").addClass("stop-temp").append(
            $("<b>").text(`${s.maxTemp}°/${s.minTemp}°`), document.createTextNode(`${s.hasSnow ? "雪" : "雨"} ${s.maxPop}%`)));
    }
    let text = "予報はまだ";
    if(!result)                          text = "確認中";
    else if(result.error)                text = "取得できません";
    else if(place.date < todayString())  text = "終了";
    else if(!getApiKey())                text = "未設定";
    return $weather.append($("<div>").addClass("stop-temp").text(text));
}

function buildStop(place, number){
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
                buildStopWeather(place),
                $("<button>").attr({ type: "button", "aria-label": `${place.name}のメニュー`, "aria-haspopup": "menu" }).addClass("round edit-stop").text("…")
                    .on("click", function(){ openStopMenu(this, place.id); })
            ),
            visitItemsOf(place) ? buildHours(weatherResults[place.id]) : null
        )
    );
}

// 3時間ごとの予報（押すと開く）
function buildHours(result){
    const tz = result.data.city.timezone;
    const $list = $("<ul>").addClass("hours");
    result.visitItems.forEach(function(item){   // 6時〜21時の分（DAYTIME）
        $("<li>").append(
            $("<span>").text(localHour(item, tz) + "時"),
            wxIcon(wxType(item), 40),
            $("<b>").text(Math.round(item.main.temp) + "°"),
            $("<span>").text(`${Math.round(item.pop * 100)}%`),
            $("<span>").text(`風 ${Math.round(item.wind.speed)}m`)
        ).appendTo($list);
    });
    // 予報の最終日は、途中の時刻までしか届かない
    const lastHour = localHour(result.visitItems.at(-1), tz);
    const partial = lastHour < DAYTIME[1] ? `この日は、まだ${lastHour}時までの予報です。` : "";
    // 日の出・日の入りはAPIが「今日」の分しか返さないので、目安として表示する
    const sun = (t) => localTime(t, tz).slice(11, 16);
    return $("<details>").append($("<summary>").text("時間ごとの予報"), $list,
        $("<p>").addClass("note").text(`${partial}日の出 ${sun(result.data.city.sunrise)}ごろ、日の入 ${sun(result.data.city.sunset)}ごろ`));
}

// 訪問先を選ぶ：地図をその場所へ移動し、周辺の観光地を切り替える
function selectPlace(id){
    const trip = currentTrip();
    const place = trip && findPlace(trip, id);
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
