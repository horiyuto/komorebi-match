/* こもれびマッチ - 進捗と設定の保存 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KSave = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function defaults() {
    return { v: 1, stars: {}, best: {}, bestChain: {}, settings: { sfx: true, bgm: true }, seenTips: {} };
  }

  function sanitizeMap(obj, integersOnly) {
    const out = {};
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach(function (k) {
        const n = Number(obj[k]);
        if (isFinite(n) && n > 0 && (!integersOnly || Number.isSafeInteger(n))) out[k] = n;
      });
    }
    return out;
  }

  function createSave(storage, key) {
    let data = load();

    function load() {
      try {
        const raw = storage && storage.getItem(key);
        if (!raw) return defaults();
        const d = JSON.parse(raw);
        if (!d || typeof d !== 'object') return defaults();
        const base = defaults();
        return {
          v: 1,
          stars: sanitizeMap(d.stars),
          best: sanitizeMap(d.best),
          bestChain: sanitizeMap(d.bestChain, true),
          settings: Object.assign(base.settings, d.settings && typeof d.settings === 'object' ? d.settings : {}),
          seenTips: Object.assign({}, d.seenTips)
        };
      } catch (e) {
        return defaults();
      }
    }

    function persist() {
      try { if (storage) storage.setItem(key, JSON.stringify(data)); } catch (e) { /* 保存できない環境では無視 */ }
    }

    const api = {
      get data() { return data; },
      stars: function (i) { return data.stars[i] || 0; },
      best: function (i) { return data.best[i] || 0; },
      bestChain: function (i) { return data.bestChain[i] || 0; },
      isUnlocked: function (i) { return i === 0 || (data.stars[i - 1] || 0) > 0; },
      highestUnlocked: function (n) {
        let h = 0;
        for (let i = 0; i < n; i++) if (api.isUnlocked(i)) h = i;
        return h;
      },
      totalStars: function () {
        return Object.keys(data.stars).reduce(function (a, k) { return a + data.stars[k]; }, 0);
      },
      recordResult: function (i, stars, score, chain) {
        const prevStars = data.stars[i] || 0;
        const prevBest = data.best[i] || 0;
        if (stars > prevStars) data.stars[i] = stars;
        const newBest = score > prevBest;
        if (newBest) data.best[i] = score;
        const chainImproved = stars > 0 && Number.isSafeInteger(chain) && chain > api.bestChain(i);
        if (chainImproved) data.bestChain[i] = chain;
        persist();
        return { newBest: newBest, chainImproved: chainImproved, starsImproved: stars > prevStars, firstClear: prevStars === 0 && stars > 0 };
      },
      setting: function (k) { return data.settings[k]; },
      setSetting: function (k, v) { data.settings[k] = v; persist(); },
      seenTip: function (k) { return !!data.seenTips[k]; },
      markTip: function (k) { data.seenTips[k] = true; persist(); },
      reset: function () {
        const settings = data.settings;
        data = defaults();
        data.settings = settings;
        persist();
      },
      reload: function () { data = load(); }
    };
    return api;
  }

  function memoryStorage() {
    const m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }

  return { createSave: createSave, memoryStorage: memoryStorage };
});
