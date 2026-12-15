//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//旅行の切り替え・作成・編集・削除
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

let editingTripId = null;   // 編集中の旅行（null なら新しく作る）
let firstPlace    = null;   // 新しく作った旅行に、最初に入れる場所 { found, date }

// ＝＝＝ 一覧 ＝＝＝
// 右上のプラン名：保存した旅行の一覧を開く
$("#open-trips").on("click", function(){
    $("#trips-heading").text("旅行プランをえらぶ");
    $("#trip-form").hide();
    $("#trip-picker").show();
    renderTripList();
    openDialog("#trips-dialog");
});

function renderTripList(){
    const $list = $("#trip-list").empty();
    loadTrips().forEach(function(trip){
        const days = tripDays(trip);
        const last = days.at(-1);
        const range = formatDay(days[0]) + (last !== days[0] ? "〜" + formatDay(last) : "");
        $("<li>").toggleClass("selected", trip.id === selectedTripId).append(
            $("<button>").attr("type", "button").addClass("stop-name")
                .append($("<b>").text(trip.name), $("<span>").text(`${range}、${trip.places.length}か所`))
                .on("click", function(){
                    selectTrip(trip.id);
                    closeDialog("#trips-dialog");
                }),
            $("<button>").attr({ type: "button", "aria-label": `${trip.name}を編集` }).addClass("text-button").text("編集")
                .on("click", () => openTripForm(trip)),
            $("<button>").attr({ type: "button", "aria-label": `${trip.name}を削除` }).addClass("text-button").text("削除")
                .on("click", () => deleteTrip(trip))
        ).appendTo($list);
    });
}

// ＝＝＝ 作成・編集のフォーム ＝＝＝
// 「旅行プランを作る」（最初の1件）と「＋ 新しいプラン」：新規作成のフォームを開く
$("#create-first, #new-trip").on("click", () => openTripForm(null));

// trip を渡すと編集、null なら新規作成
// first：{ found: 場所, date: 日付 } を渡すと、作ったプランにその場所を入れる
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
    openDialog("#trips-dialog");
    $("#trip-name").trigger("focus");
}
$("#cancel-trip-edit").on("click", () => closeDialog("#trips-dialog"));

$("#trip-form").on("submit", function(e){
    e.preventDefault(); // フォーム送信でページが再読み込みされるのを止める
    const name = $("#trip-name").val().trim();
    const date = $("#trip-date").val();
    if(!name || !date) return;
    if(editingTripId) editTrip(editingTripId, name, date);
    else createTrip(name, date);
});

function editTrip(id, name, date){
    const trip = getTrip(id);
    if(!trip) return;
    // 出発日を変えたら、訪問日も同じ日数だけずらす
    const diff = daysBetween(trip.date, date);
    trip.places.forEach(p => { p.date = shiftDay(p.date, diff); });
    trip.name = name;
    trip.date = date;
    updateTrip(trip);
    selectTrip(trip.id);
    closeDialog("#trips-dialog");
}

function createTrip(name, date){
    const trip = { id: newId(), name: name, date: date, places: [], checked: {} };
    saveTrips([...loadTrips(), trip]);
    closeDialog("#trips-dialog");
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
}

// ＝＝＝ 削除 ＝＝＝
function deleteTrip(trip){
    saveTrips(loadTrips().filter(t => t.id !== trip.id));
    if(trip.id === selectedTripId) selectFirstTrip();
    closeDialog("#trips-dialog");
    showToast(`「${trip.name}」を削除しました`, function(){
        saveTrips([...loadTrips(), trip]);
        selectTrip(trip.id);
    });
}

// ＝＝＝ 切り替え ＝＝＝
// これから行く旅行のうち一番近いもの（なければ最初の旅行）を選ぶ
function selectFirstTrip(){
    const trips = loadTrips();
    const next = trips.find(t => tripDays(t).at(-1) >= todayString()) || trips[0];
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
