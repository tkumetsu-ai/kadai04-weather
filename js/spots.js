//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//周辺の観光地（Wikipedia 位置検索API：キー不要）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

const SPOTS_FIRST = 3;          // 観光地を最初に表示する件数
// 観光地ではない記事を除外するためのルール
const EXCLUDE_TITLE   = /(駅|警察署|消防署|郵便局|交番|学校|病院|区役所|市役所|町役場|村役場|出張所|変電所|インターチェンジ|ジャンクション|交差点)$/;
const EXCLUDE_EXTRACT = /^(株式会社|有限会社|一般社団法人|公益財団法人|公益社団法人|一般財団法人)/;

let spotsRequestId  = 0;     // 連続で切り替えたとき、古い結果で上書きしないための番号

// ＝＝＝ 検索 ＝＝＝
// 選択中の訪問先の周辺を探す
function loadSpots(trip){
    const place = trip && findPlace(trip, selectedPlaceId);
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

// ＝＝＝ 一覧と地図への表示 ＝＝＝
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
