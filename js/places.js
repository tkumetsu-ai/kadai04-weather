//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//訪問先の追加・編集・削除
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

const FAR_DAYS = 14;            // 既存の訪問日からこの日数以上離れた日に追加するとき、確認を出す

// ＝＝＝ 追加 ＝＝＝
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
    openDialog("#far-dialog");
}
$("#far-add").on("click", function(){
    closeDialog("#far-dialog");
    commitAdd(farAdd.found, farAdd.date, farAdd.keepSpots);
});
$("#far-new").on("click", function(){
    closeDialog("#far-dialog");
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

// 候補を選ばずに「追加」を押したとき：先頭の候補を追加する
$("#add-form").on("submit", async function(e){
    e.preventDefault();
    const query = $("#add-query").val().trim();
    if(!query) return $("#add-query").trigger("focus");
    const shown = addSuggest.first();   // すでに候補が出ていれば、それを使う
    if(shown) return addFromCandidate(shown);
    addSuggest.close();
    showMessage("#add-message", "探しています...");
    await withSubmitLock(this, () => searchAndAdd(query));
});
async function searchAndAdd(query){
    const tripId = selectedTripId;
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
    }
}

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

// ＝＝＝ 編集 ＝＝＝
let editingPlaceId = null;
let pickedAddress  = null;   // 住所の候補から選んだもの（正確な緯度経度を持っている）

const placeSuggest = setupSuggest("#place-address", searchAddresses, function(item){
    pickedAddress = item;
    $("#place-address").val(item.address);
});

function openPlaceDialog(id){
    const place = findPlace(currentTrip(), id);
    editingPlaceId = id;
    pickedAddress = null;
    $("#place-name").val(place.name);
    $("#place-address").val(place.title);
    showMessage("#place-message", "");
    openDialog("#place-dialog");
}
$("#place-form").on("input", () => showMessage("#place-message", ""));

$("#place-form").on("submit", async function(e){
    e.preventDefault();
    const tripId  = selectedTripId;
    const placeId = editingPlaceId;
    const name    = $("#place-name").val().trim();
    const address = $("#place-address").val().trim();
    if(!name || !address) return;

    let found = null;
    if(address !== findPlace(getTrip(tripId), placeId).title){   // 住所が変わったときだけ、場所を探し直す
        if(pickedAddress && pickedAddress.address === address) found = pickedAddress;
        else found = await withSubmitLock(this, () => findEditedAddress(address, placeId));
        if(!found) return;
    }

    const trip = getTrip(tripId);
    const place = findPlace(trip, placeId);
    place.name = name;
    if(found) Object.assign(place, { address: found.address, title: found.address, lat: found.lat, lon: found.lon });
    updateTrip(trip);
    selectedPlaceId = placeId;
    selectedDay = place.date;
    closeDialog("#place-dialog");
    renderTrip();
});

// 手で入力された住所の場所を探す。1つに決まらなければ、文言や候補を出して null を返す
async function findEditedAddress(address, placeId){
    placeSuggest.close();
    showMessage("#place-message", "住所を探しています...");
    try{
        const results = await searchAddresses(address);
        if(editingPlaceId !== placeId || !isDialogOpen("#place-dialog")) return null;   // 途中で閉じた
        if(results.length === 1) return results[0];
        if(results.length > 1){
            showMessage("#place-message", "候補から選んでください。");
            placeSuggest.show(results);
        }else{
            showMessage("#place-message", "住所が見つかりませんでした。都道府県から入力してください。", true);
        }
    }catch(error){
        console.error(error);
        showMessage("#place-message", "住所の検索に失敗しました。", true);
    }
    return null;
}

// ＝＝＝ 削除 ＝＝＝
$("#place-delete").on("click", function(){
    closeDialog("#place-dialog");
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
