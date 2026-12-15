//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//日程の変更（ドラッグ＆ドロップ・矢印キー・「…」メニュー・日付の指定）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// 並びは order = [{ id, date }, ...] の形で受け渡す（id は文字列）
// 保存してある並び
function savedOrder(trip){
    return trip.places.map(p => ({ id: String(p.id), date: p.date }));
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
    const before = savedOrder(trip);
    if(JSON.stringify(before) === JSON.stringify(order)){
        renderTimeline(trip);
        return;
    }
    applySchedule(tripId, order);
    const place = findPlace(currentTrip(), movedId);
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

// ＝＝＝ ドラッグ＆ドロップ（SortableJS）＝＝＝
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
    if(!findPlace(currentTrip(), id)) return;
    if(action === "date")   openDateDialog(id);
    if(action === "up")     moveByKey(String(id), -1, ".edit-stop");
    if(action === "down")   moveByKey(String(id), 1, ".edit-stop");
    if(action === "edit")   openPlaceDialog(id);
    if(action === "delete") deletePlace(id);
});

// ＝＝＝ 日付の変更 ＝＝＝
// 日付を選んで移す（その日の最後に入る）
let movingPlaceId = null;
function openDateDialog(id){
    const place = findPlace(currentTrip(), id);
    movingPlaceId = id;
    $("#date-label").text(`「${place.name}」に行く日`);
    $("#move-date").val(place.date);
    openDialog("#date-dialog");
}
$("#date-form").on("submit", function(e){
    e.preventDefault();
    const date = $("#move-date").val();
    const id = String(movingPlaceId);
    closeDialog("#date-dialog");
    const order = savedOrder(currentTrip());
    const item = order.find(o => o.id === id);
    if(!item || item.date === date) return;
    const others = order.filter(o => o !== item);
    changeSchedule([...others, { id: id, date: date }].sort(byDate), id);
    focusStop(id, ".edit-stop");
});
