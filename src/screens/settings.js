import { h, clear } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { go } from '../router.js';
import { settings, setSetting, exportData, importData, resetAll } from '../core/store.js';
import { englishVoices, hasSpeechSynthesis, speak, canCacheAudio, cachedAudioCount, prefetchAudio, isPrefetching, audioUrlsFor } from '../core/speech.js';
import { BANK } from '../core/words.js';
import { toast, confirmDialog, muteButton } from '../core/ui.js';

export function renderSettings() {
  const s = settings();
  const body = h('div.plain-body.allow-scroll');

  const row = (label, desc, control) => h('div.setting-row', h('div.grow', h('label', label), desc ? h('div.desc', desc) : null), control);

  const toggle = (key, onChange) => {
    const inp = h('input', { type: 'checkbox', checked: !!s[key], style: { width: '1.6rem', height: '1.6rem' } });
    inp.addEventListener('change', () => {
      setSetting(key, inp.checked);
      onChange && onChange(inp.checked);
    });
    return inp;
  };

  const slider = (key, min, max, step, fmt) => {
    const val = h('b', { style: { minWidth: '3.5rem', textAlign: 'right' } }, fmt ? fmt(s[key]) : String(s[key]));
    const r = h('input', { type: 'range', min, max, step, value: s[key] });
    r.addEventListener('input', () => {
      const v = parseFloat(r.value);
      setSetting(key, v);
      val.textContent = fmt ? fmt(v) : String(v);
    });
    return h('div', { style: { display: 'flex', alignItems: 'center', gap: '0.6rem' } }, r, val);
  };

  // sound
  body.append(
    h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)' } }, emo('🔊'), ' 聲音'),
    row('全部聲音', '音效與單字發音一起開關（畫面上的大按鈕同一個開關）', muteButton()),
    row('音效音量', null, slider('sfxVolume', 0, 1, 0.1, (v) => `${Math.round(v * 100)}%`)),
    row('發音音量', '英文單字發音的音量', slider('speechVolume', 0, 1, 0.1, (v) => `${Math.round(v * 100)}%`)),
  );

  // speech
  const voiceSel = h('select.text-input');
  function fillVoices() {
    clear(voiceSel);
    const vs = englishVoices();
    voiceSel.appendChild(h('option', { value: '' }, '自動選擇最佳語音'));
    vs.forEach((v) => voiceSel.appendChild(h('option', { value: v.voiceURI, selected: v.voiceURI === s.voiceURI }, `${v.name}（${v.lang}）`)));
    if (!vs.length) voiceSel.appendChild(h('option', '（此裝置沒有英文語音，將使用內建錄音）'));
  }
  fillVoices();
  if (hasSpeechSynthesis()) window.speechSynthesis.addEventListener?.('voiceschanged', fillVoices);
  voiceSel.addEventListener('change', () => setSetting('voiceURI', voiceSel.value));

  body.append(
    h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', marginTop: '0.8rem' } }, emo('🗣️'), ' 發音'),
    row('優先使用內建錄音', '離線也能發音；關閉則改用系統語音（Web Speech）', toggle('preferRecorded')),
    row('正常語速', null, slider('rateNormal', 0.5, 1.2, 0.05, (v) => v.toFixed(2))),
    row('慢速', '低年級或聽寫時使用', slider('rateSlow', 0.4, 1.0, 0.05, (v) => v.toFixed(2))),
    row('系統語音', '僅在使用 Web Speech 時有效', voiceSel),
    row('試聽', null, h('button.btn.small', { onclick: () => speak(BANK.find((w) => w.en === 'apple') || BANK[0]) }, emo('🔊'), h('span', ' 播放 apple'))),
  );

  // offline audio
  if (canCacheAudio()) {
    const totalFiles = audioUrlsFor(BANK).length;
    const status = h('b', '…');
    const msg = h('span.audio-pack-msg');
    const dl = h('button.btn.small', '下載');
    const pack = h('div.audio-pack', { dataset: { state: 'idle' } }, dl, msg);
    const setPack = (state, text, label) => {
      pack.dataset.state = state;
      msg.textContent = text;
      if (label) dl.textContent = label;
      dl.disabled = state === 'downloading';
    };
    const refreshCount = () =>
      cachedAudioCount().then((n) => {
        status.textContent = `${n} / ${totalFiles} 個`;
        return n;
      });
    // Honest end state: only files that were read back from the cache count. complete / partial (retry the rest) / failed.
    const report = (res) => {
      if (!res) {
        setPack('failed', '下載失敗：發生錯誤，沒有檔案存進裝置。請稍後按「重試」。', '重試');
        toast('發音下載失敗，請重試');
      } else if (res.complete) {
        setPack('complete', `已下載並確認 ${res.ok} / ${res.total} 個發音檔，可離線使用`, '重新檢查');
        toast('發音下載完成，可離線使用');
      } else if (res.ok === 0) {
        setPack('failed', `下載失敗：0 / ${res.total} 個檔案存進裝置（網路不通或伺服器沒有回應）。請確認網路後按「重試」。`, '重試');
        toast('發音下載失敗，請確認網路後重試');
      } else {
        setPack('partial', `只完成 ${res.ok} / ${res.total} 個，還有 ${res.failed.length} 個沒下載成功。請按「重試」補下載。`, '重試');
        toast(`發音只下載了一部分（${res.ok} / ${res.total}），請重試`);
      }
    };
    const progress = (p) => setPack('downloading', `下載中 ${p.processed} / ${p.total}（成功 ${p.ok}，失敗 ${p.failed}）`);
    const run = async () => {
      if (navigator.onLine === false) {
        setPack('offline', '目前沒有網路連線，連上網路後再按「重試」。', '重試');
        return;
      }
      setPack('downloading', `下載中 0 / ${totalFiles}`);
      let res = null;
      try {
        res = await prefetchAudio(BANK, progress);
      } catch (e) {
        console.warn('離線發音下載失敗', e);
      }
      await refreshCount();
      report(res);
    };
    dl.addEventListener('click', run);
    refreshCount().then((n) => {
      if (isPrefetching()) { setPack('downloading', '背景下載中…'); prefetchAudio(BANK, progress).then(async (res) => { await refreshCount(); report(res); }); }
      else if (n >= totalFiles) setPack('complete', `已有 ${n} / ${totalFiles} 個發音檔，可離線使用`, '重新檢查');
    });
    body.append(
      h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', marginTop: '0.8rem' } }, emo('📥'), ' 離線發音'),
      row('已快取發音', '安裝成 App 後可完全離線使用', status),
      row('立即下載全部發音', '約 14 MB，建議在有網路時先下載。完成後會顯示實際存進裝置的檔案數', pack),
    );
  }

  // display
  body.append(
    h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', marginTop: '0.8rem' } }, emo('🖥️'), ' 畫面'),
    row('整體縮放', '覺得字太小或太大時調整（適應不同尺寸的白板）', slider('uiScale', 0.8, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`)),
    row('減少動畫', '若動畫會讓人不適可開啟', toggle('reduceMotion')),
    row('把分數累積到闖關地圖', '關閉後遊戲分數不會加到班級地圖', toggle('addToMap')),
  );

  // data
  body.append(
    h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', marginTop: '0.8rem' } }, emo('💾'), ' 資料'),
    row('備份', '把班級、分數、自訂單字表存成檔案', h('button.btn.small', { onclick: doExport }, '匯出備份')),
    row('還原', '從備份檔還原（會覆蓋目前資料）', h('button.btn.small', { onclick: doImport }, '匯入備份')),
    row('重設', '清除所有班級與設定，恢復初始狀態', h('button.btn.small.danger', { onclick: doReset }, '全部重設')),
  );

  function doExport() {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `天睿單字遊戲備份-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('已匯出備份');
  }
  function doImport() {
    const inp = h('input', { type: 'file', accept: '.json,application/json' });
    inp.addEventListener('change', () => {
      const f = inp.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          importData(r.result);
          toast('已匯入，重新整理中…');
          setTimeout(() => go('home', {}, { replace: true }), 600);
        } catch (e) {
          toast('匯入失敗：檔案格式不正確');
        }
      };
      r.readAsText(f);
    });
    inp.click();
  }
  async function doReset() {
    if (await confirmDialog('確定要清除所有資料並恢復初始狀態嗎？此動作無法復原。', { danger: true, ok: '全部重設' })) {
      resetAll();
      go('home', {}, { replace: true });
    }
  }

  const el = h('div.screen.plain-screen', h('header.plain-header', h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'), h('h2', emo('⚙️'), '設定')), body);
  return { el };
}
