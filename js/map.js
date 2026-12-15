//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//地図（Leaflet + OpenStreetMap）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

const DEFAULT_LAT = 35.713456;    // 初期表示の緯度
const DEFAULT_LON = 139.663682;   // 初期表示の経度

const map = L.map("map").setView([DEFAULT_LAT, DEFAULT_LON], 10);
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

// ＝＝＝ 地図を押したときの吹き出し ＝＝＝
// 地図を押す：その地点の今日の天気を吹き出しで表示し、旅程に追加もできる
map.on("click", async function(e){
    const pos = e.latlng.wrap();   // 経度を -180〜180 に収める
    const $box = $("<div>").addClass("map-popup").text("確認しています...");
    const popup = L.popup({ minWidth: 200 }).setLatLng(e.latlng).setContent($box[0]).openOn(map);
    const [address, forecast] = await Promise.allSettled([reverseGeocode(pos.lat, pos.lng), fetchForecast(pos.lat, pos.lng)]);
    const title = address.value || `緯度${pos.lat.toFixed(3)} 経度${pos.lng.toFixed(3)}`;

    $box.empty().append($("<b>").text(title));
    if(forecast.status === "fulfilled") appendPopupWeather($box, forecast.value);
    else appendPopupWeatherError($box, forecast.reason);
    if(currentTrip()) appendPopupActions($box, title, pos);
    popup.update();
});

// 今日の天気
function appendPopupWeather($box, data){
    const items = visitHours(Object.values(groupByDay(data))[0], data);
    const s = weatherStats(items);
    $box.append($("<div>").addClass("popup-weather").append(
        wxIcon(wxWorst(items), 52), $("<span>").text(`今日 ${s.maxTemp}°/${s.minTemp}°、雨 ${s.maxPop}%`)));
}
// 天気を取得できなかった理由。キーが原因なら、設定を開くボタンも出す
function appendPopupWeatherError($box, error){
    const noKey = !getApiKey();
    const text = noKey ? "天気を見るには、APIキーの設定が必要です。"
        : isBadKey(error) ? "APIキーが正しくないため、天気を取得できませんでした。"
        : "天気を取得できませんでした。";
    $box.append($("<span>").text(text));
    if(noKey || isBadKey(error)){
        $box.append(makeButton("天気の設定", "pill", function(){
            map.closePopup();
            openKeyDialog();
        }));
    }
}
// 旅程に追加・近くの観光地を見る
function appendPopupActions($box, title, pos){
    $box.append(
        makeButton("旅程に追加", "button", function(){
            map.closePopup();
            addFromCandidate({ name: title, address: title, lat: pos.lat, lon: pos.lng });
        }),
        makeButton("近くの観光地を見る", "pill", function(){
            map.closePopup();
            setMapOpen(false);
            getSpots(pos.lat, pos.lng, title);
            showTab("plan");
            $("#nearby")[0].scrollIntoView({ block: "start" });
        })
    );
}
