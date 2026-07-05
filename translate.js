// translate.js
(function(){
  var ENDPOINT = 'http://localhost:3001/translate';
  var currentLang = localStorage.getItem('civitas_lang') || 'en';
  var originalMap = new WeakMap();
  var busy = false;

  function isExcluded(node){
    if (!node) return true;
    if (node.nodeType === 3) return isExcluded(node.parentNode);
    if (node.nodeType !== 1) return false;
    var tag = node.tagName;
    if (['SCRIPT','STYLE','CODE','PRE','NOSCRIPT','IFRAME'].includes(tag)) return true;
    if (node.hasAttribute && node.hasAttribute('data-translate-exclude')) return true;
    return false;
  }

  function collectTextNodes(root){
    var walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function(node){
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        var text = node.nodeValue.trim();
        if (!text) return NodeFilter.FILTER_REJECT;
        if (isExcluded(node)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    return nodes;
  }

  function uniqueBatch(nodes){
    var texts = [], map = [];
    nodes.forEach(function(node){
      var text = node.nodeValue;
      if (!originalMap.has(node)) originalMap.set(node, text);
      texts.push(text);
      map.push(node);
    });
    return { texts: texts, nodes: map };
  }

  async function translateBatch(texts, target){
    if (!texts.length || target === 'en') return texts;
    var out = new Array(texts.length);
    var size = 100;
    for (var i=0; i<texts.length; i+=size){
      var chunk = texts.slice(i, i+size);
      var r = await fetch(ENDPOINT, {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ q: chunk, target })
      });
      var json = await r.json();
      if (!r.ok) throw new Error(json.error?.message || 'Translate error');
      var translated = json.translations || [];
      for (var j=0; j<translated.length; j++){
        out[i+j] = translated[j];
      }
    }
    return out;
  }

  async function applyLanguage(lang){
    if (busy) return;
    busy = true;
    try {
      currentLang = lang || 'en';
      localStorage.setItem('civitas_lang', currentLang);
      document.documentElement.setAttribute('lang', currentLang);

      var nodes = collectTextNodes(document.body);
      if (currentLang === 'en'){
        nodes.forEach(function(node){
          var orig = originalMap.get(node);
          if (typeof orig === 'string') node.nodeValue = orig;
        });
        busy = false; return;
      }

      var batch = uniqueBatch(nodes);
      var translated = await translateBatch(batch.texts, currentLang);
      for (var i=0; i<batch.nodes.length; i++){
        if (translated[i] != null) batch.nodes[i].nodeValue = translated[i];
      }
    } catch (e){ console.error('Translation failed:', e);
    } finally { busy = false; }
  }

  async function translateAttributes(lang){
    if (lang === 'en') return;
    var els = Array.prototype.slice.call(document.querySelectorAll('input[placeholder], textarea[placeholder], [title]'));
    var values = [], targets = [];
    els.forEach(function(el){
      if (el.placeholder){ targets.push({ el: el, attr:'placeholder' }); values.push(el.placeholder); }
      else if (el.title){ targets.push({ el: el, attr:'title' }); values.push(el.title); }
    });
    if (!values.length) return;
    var trs = await translateBatch(values, lang);
    trs.forEach(function(t, idx){
      var target = targets[idx];
      if (!target) return;
      target.el[target.attr] = t;
    });
  }

  var mo = new MutationObserver(function(mutations){
    var lang = currentLang;
    if (lang === 'en') return;
    var roots = [];
    mutations.forEach(function(m){
      if (m.addedNodes && m.addedNodes.length){
        m.addedNodes.forEach(function(node){
          if (node.nodeType === 1 && !isExcluded(node)) roots.push(node);
        });
      }
    });
    if (!roots.length) return;
    clearTimeout(mo._t);
    mo._t = setTimeout(function(){
      Promise.all(roots.map(function(root){
        var nodes = collectTextNodes(root);
        if (!nodes.length) return;
        var batch = uniqueBatch(nodes);
        return translateBatch(batch.texts, currentLang).then(function(trs){
          for (var i=0;i<batch.nodes.length;i++){
            if (trs[i] != null) batch.nodes[i].nodeValue = trs[i];
          }
        });
      })).catch(console.error);
    }, 120);
  });

  function attachLanguageButtons(){
    document.querySelectorAll('[data-set-lang]').forEach(function(btn){
      btn.addEventListener('click', function(e){
        e.preventDefault();
        var lang = btn.getAttribute('data-set-lang') || 'en';
        applyLanguage(lang).then(function(){ translateAttributes(lang); });
      });
    });
  }

  function init(){
    attachLanguageButtons();
    applyLanguage(currentLang).then(function(){ translateAttributes(currentLang); });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
