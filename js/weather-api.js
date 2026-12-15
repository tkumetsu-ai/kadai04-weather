//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//OpenWeatherAPI（天気情報を取得）5DAY/3hour
//  予報の取得と、予報データの整理
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

const DAYTIME = [6, 21];        // 訪問時間とみなす時間帯（6時〜21時）。一言と持ち物の判断に使う
const CACHE_MINUTES = 10;       // 同じ場所の天気を再取得しない時間（分）

let forecastCache = {};   // "緯度,経度" → { data, time }

function isBadKey(error){
    return !!error && error.status === 401;   // 401：キーが間違っている、または有効になっていない
}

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
function clearForecastCache(){
    forecastCache = {};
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
        const hour = localHour(i, data.city.timezone);
        return hour >= DAYTIME[0] && hour <= DAYTIME[1];
    });
    return daytime.length ? daytime : items;
}

// 3時間分の降水量（雨＋雪、mm）
function precipitation(item){
    return ((item.rain && item.rain["3h"]) || 0) + ((item.snow && item.snow["3h"]) || 0);
}
