//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//天気の設定：OpenWeatherのAPIキーの入力画面
//  保存と読み出しは storage.js
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

function openKeyDialog(){
    const saved = getApiKey();
    $("#key-input").val("");
    showMessage("#key-message", "");
    $("#key-status").text(saved ? `設定済みです（最後の4文字：${saved.slice(-4)}）。変えるときは、新しいキーを入力してください。` : "まだ設定されていません。");
    $("#key-delete").toggle(!!saved);
    closeDialog("#trips-dialog");
    openDialog("#key-dialog");
    $("#key-input").trigger("focus");
}
// キーが変わったら、天気を取り直す
function applyApiKey(value){
    saveApiKey(value);
    clearForecastCache();
    weatherResults = {};
    closeDialog("#key-dialog");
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
    showMessage("#key-message", "キーを確認しています...");
    await withSubmitLock(this, () => checkAndSaveKey(value));
});
// 保存する前に、実際に使えるか試す
async function checkAndSaveKey(value){
    try{
        await requestForecast(DEFAULT_LAT, DEFAULT_LON, value);
        if(!isDialogOpen("#key-dialog") || $("#key-input").val().trim() !== value) return;   // 途中で閉じた・書き換えた
        applyApiKey(value);
        showToast("APIキーを保存しました");
    }catch(error){
        showMessage("#key-message", isBadKey(error)
            ? "このキーは使えませんでした。入力を確認してください。作ったばかりのキーは、使えるまで時間がかかることがあります。"
            : "キーを確認できませんでした。通信の状態を確認して、もう一度試してください。", true);
    }
}
