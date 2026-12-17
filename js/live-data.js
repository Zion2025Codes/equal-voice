(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  if (!$('body.live-data-page')) return;

  var INDICATORS = {
    'female-lfp': { name: 'Female labour-force participation', code: 'SL.TLF.CACT.FE.ZS', unit: '%', description: 'Female labour-force participation rate, ages 15+ (% of female population).' },
    'male-lfp': { name: 'Male labour-force participation', code: 'SL.TLF.CACT.MA.ZS', unit: '%', description: 'Male labour-force participation rate, ages 15+ (% of male population).' },
    'parliament': { name: 'Women in national parliament', code: 'SG.GEN.PARL.ZS', unit: '%', description: 'Proportion of seats held by women in national parliaments (%).' },
    'education': { name: 'Tertiary enrolment gender parity', code: 'SE.ENR.TERT.FM.ZS', unit: 'index', description: 'Female-to-male ratio of gross enrolment in tertiary education. A value of 1 indicates parity in this measure.' }
  };
  var COUNTRY_NAMES = { SG:'Singapore', US:'United States', JP:'Japan', AU:'Australia', GB:'United Kingdom', IN:'India', ZA:'South Africa', BR:'Brazil', WLD:'World' };
  var chart = null, compareChart = null, currentMode = 'global';
  var cache = new Map();
  var DB_NAME = 'equal-voice-offline-data', DB_VERSION = 1, STORE_NAME = 'world-bank-series';
  var offlineFallbackUsed = false;
  function openDataDB() {
    return new Promise(function(resolve,reject){
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
      var req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=function(){var db=req.result;if(!db.objectStoreNames.contains(STORE_NAME))db.createObjectStore(STORE_NAME,{keyPath:'key'});};
      req.onsuccess=function(){resolve(req.result);}; req.onerror=function(){reject(req.error||new Error('IndexedDB error'));};
    });
  }
  async function saveSeries(key,rows){if(!rows||!rows.length)return;var db=await openDataDB();await new Promise(function(resolve,reject){var tx=db.transaction(STORE_NAME,'readwrite');tx.objectStore(STORE_NAME).put({key:key,rows:rows,savedAt:new Date().toISOString()});tx.oncomplete=resolve;tx.onerror=function(){reject(tx.error);};});db.close();}
  async function readSeries(key){var db=await openDataDB();var item=await new Promise(function(resolve,reject){var req=db.transaction(STORE_NAME,'readonly').objectStore(STORE_NAME).get(key);req.onsuccess=function(){resolve(req.result||null);};req.onerror=function(){reject(req.error);};});db.close();return item;}
  var lastRetrieved = null;
  var palette = { red:'#ef402d', muted:'#9a9a9a', blue:'#5077a8' };

  function setStatus(message, state) {
    $('#status-text').textContent = message;
    $('#status-dot').className = 'status-dot' + (state ? ' ' + state : '');
  }
  function formatValue(value, unit) {
    if (value === null || value === undefined || !isFinite(value)) return 'No data';
    var n = Number(value);
    return (unit === 'index' ? n.toFixed(2) : n.toFixed(1) + '%');
  }
  function yearOf(row) { return Number(row.date || row.time || row.year); }
  function cleanRows(payload) {
    var rows = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
    return rows.filter(function (r) { return r && r.value !== null && r.value !== undefined && isFinite(Number(r.value)); })
      .map(function (r) { return { year: yearOf(r), value: Number(r.value) }; })
      .filter(function (r) { return isFinite(r.year) && r.year > 1900; })
      .sort(function (a,b) { return a.year - b.year; });
  }
  async function fetchWorldBank(country, indicator) {
    var key = country + ':' + indicator;
    if (cache.has(key)) return cache.get(key);
    var url = 'https://api.worldbank.org/v2/country/' + encodeURIComponent(country) + '/indicator/' + encodeURIComponent(indicator) + '?format=json&per_page=100';
    try {
      var response=await fetch(url,{headers:{'Accept':'application/json'},cache:'no-store'});
      if(!response.ok)throw new Error('World Bank request failed ('+response.status+')');
      var payload=await response.json(),rows=cleanRows(payload);
      if(!rows.length)throw new Error('World Bank returned no usable observations');
      cache.set(key,rows);try{await saveSeries(key,rows);}catch(e){console.warn('Could not save offline data:',e);}return rows;
    } catch(networkError) {
      var saved=null;try{saved=await readSeries(key);}catch(e){console.warn('Could not read offline data:',e);}
      if(saved&&Array.isArray(saved.rows)&&saved.rows.length){cache.set(key,saved.rows);offlineFallbackUsed=true;return saved.rows;}
      throw networkError;
    }
  }
  function latest(rows) { return rows.length ? rows[rows.length - 1] : null; }
  function previous(rows) { return rows.length > 1 ? rows[rows.length - 2] : null; }
  function chartColors() {
    var dark = document.documentElement.dataset.theme === 'dark';
    return { text: dark ? '#e9e5e3' : '#565b70', grid: dark ? 'rgba(255,255,255,.10)' : 'rgba(30,30,30,.09)' };
  }
  function drawTrend(rows, label, unit) {
    var ctx = $('#trend-chart').getContext('2d'), colors = chartColors();
    if (chart) chart.destroy();
    chart = new Chart(ctx, {
      type:'line',
      data:{ labels:rows.map(function(r){return r.year;}), datasets:[{
        label:label, data:rows.map(function(r){return r.value;}), borderColor:palette.red,
        backgroundColor:'rgba(239,64,45,.12)', fill:true, tension:.28, pointRadius:2.5,
        pointHoverRadius:5, borderWidth:3, spanGaps:false
      }]},
      options:{ responsive:true, maintainAspectRatio:false, interaction:{mode:'index',intersect:false},
        plugins:{ legend:{labels:{color:colors.text}}, tooltip:{callbacks:{label:function(c){return ' '+formatValue(c.parsed.y,unit);}}}},
        scales:{x:{ticks:{color:colors.text},grid:{color:colors.grid}},y:{beginAtZero:false,ticks:{color:colors.text,callback:function(v){return unit==='index'?v:Number(v)+'%';}},grid:{color:colors.grid}}}}
    });
  }
  async function updateMain() {
    var indicatorKey = $('#indicator-select').value, indicator = INDICATORS[indicatorKey];
    var country = currentMode === 'global' ? 'WLD' : (currentMode === 'singapore' ? 'SG' : $('#country-select').value);
    $('#country-control').style.display = currentMode === 'global' ? 'none' : '';
    $('#trend-title').textContent = indicator.name + ' over time';
    $('#trend-subtitle').textContent = (COUNTRY_NAMES[country] || country) + ' · ' + indicator.description;
    setStatus('Retrieving World Bank observations…', '');
    $('#stat-value-1').textContent = 'Loading…';
    try {
      var rows = await fetchWorldBank(country, indicator.code), last = latest(rows), prev = previous(rows);
      if (!last) {
        $('#stat-value-1').textContent = 'Unavailable';
        $('#stat-meta-1').textContent = 'No observation returned for this country and indicator.';
        $('#stat-value-2').textContent = '—'; $('#stat-meta-2').textContent = 'No earlier observation available';
        $('#stat-value-3').textContent = '0 observations';
        drawTrend([], indicator.name, indicator.unit);
        setStatus('No observations available from World Bank', 'error');
      } else {
        $('#stat-label-1').textContent = indicator.name;
        $('#stat-value-1').textContent = formatValue(last.value, indicator.unit);
        $('#stat-meta-1').textContent = 'Latest available observation · ' + last.year;
        $('#stat-label-2').textContent = 'Previous observation';
        $('#stat-value-2').textContent = prev ? formatValue(prev.value, indicator.unit) : '—';
        $('#stat-meta-2').textContent = prev ? 'Observation year · ' + prev.year : 'No earlier observation returned';
        $('#stat-value-3').textContent = rows.length + ' years';
        $('#stat-meta-3').textContent = 'Available observations in returned series';
        drawTrend(rows, indicator.name, indicator.unit);
        if(offlineFallbackUsed||!navigator.onLine){var savedRecord=null;try{savedRecord=await readSeries(country+':'+indicator.code);}catch(e){}var savedDate=savedRecord&&savedRecord.savedAt?new Date(savedRecord.savedAt).toLocaleString():'an earlier session';setStatus('Offline · showing saved data (cached '+savedDate+')','');$('#retrieved-at').textContent='Cached '+savedDate;$('#chart-note').textContent+=' Offline copy; last saved '+savedDate+'.';}else{setStatus('World Bank data loaded · '+rows.length+' observations','ok');}
      }
      $('#chart-note').textContent = 'Source: World Bank indicator ' + indicator.code + '. Latest observation year: ' + (last ? last.year : 'not available') + '. Retrieved ' + new Date().toLocaleString() + '.';
      lastRetrieved = new Date(); $('#retrieved-at').textContent = lastRetrieved.toLocaleString();
    } catch (err) {
      $('#stat-value-1').textContent = 'Unavailable';
      $('#stat-meta-1').textContent = 'Could not retrieve data. Check your connection and try again.';
      $('#stat-value-2').textContent = '—'; $('#stat-value-3').textContent = 'Offline';
      setStatus('Could not connect to World Bank API', 'error');
      $('#chart-note').textContent = 'No saved observation is available for this selection. Try again when the data service is reachable.';
      if (chart) { chart.destroy(); chart = null; }
    }
  }
  async function updateComparison() {
    var key = $('#compare-indicator').value, indicator = INDICATORS[key];
    var a = $('#country-a').value, b = $('#country-b').value;
    $('#compare-name-a').textContent = COUNTRY_NAMES[a] || a;
    $('#compare-name-b').textContent = COUNTRY_NAMES[b] || b;
    $('#compare-value-a').textContent = $('#compare-value-b').textContent = 'Loading…';
    try {
      var results = await Promise.all([fetchWorldBank(a,indicator.code),fetchWorldBank(b,indicator.code)]);
      var va = latest(results[0]), vb = latest(results[1]);
      $('#compare-value-a').textContent = va ? formatValue(va.value,indicator.unit) : 'Unavailable';
      $('#compare-value-b').textContent = vb ? formatValue(vb.value,indicator.unit) : 'Unavailable';
      $('#compare-year-a').textContent = va ? 'Observation year · '+va.year : 'No observation available';
      $('#compare-year-b').textContent = vb ? 'Observation year · '+vb.year : 'No observation available';
      var colors = chartColors();
      if (compareChart) compareChart.destroy();
      compareChart = new Chart($('#compare-chart').getContext('2d'), {
        type:'bar',
        data:{labels:[COUNTRY_NAMES[a]||a,COUNTRY_NAMES[b]||b],datasets:[{label:indicator.name,data:[va?va.value:null,vb?vb.value:null],backgroundColor:[palette.red,palette.blue],borderRadius:8}]},
        options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:function(c){return ' '+formatValue(c.parsed.y,indicator.unit);}}}},
          scales:{x:{ticks:{color:colors.text},grid:{display:false}},y:{beginAtZero:true,ticks:{color:colors.text,callback:function(v){return indicator.unit==='index'?v:Number(v)+'%';}},grid:{color:colors.grid}}}}
      });
      $('#compare-note').textContent = 'Indicator: '+indicator.name+'. '+(va?' '+(COUNTRY_NAMES[a]||a)+' year '+va.year+'.':'')+(vb?' '+(COUNTRY_NAMES[b]||b)+' year '+vb.year+'.':'')+' Values may refer to different observation years.'+(offlineFallbackUsed||!navigator.onLine?' Offline: saved observations are being displayed.':'');
    } catch (err) {
      $('#compare-value-a').textContent = $('#compare-value-b').textContent = 'Unavailable';
      $('#compare-year-a').textContent = $('#compare-year-b').textContent = 'Could not retrieve source data';
      $('#compare-note').textContent = 'Comparison unavailable because the data service could not be reached.';
      if (compareChart) { compareChart.destroy(); compareChart = null; }
    }
  }

  $$('.mode-tab').forEach(function(btn){btn.addEventListener('click',function(){
    currentMode=btn.dataset.mode;
    $$('.mode-tab').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn));});
    if(currentMode==='compare') $('#comparison').scrollIntoView({behavior:'smooth',block:'start'});
    updateMain();
  });});
  $('#indicator-select').addEventListener('change',updateMain);
  $('#country-select').addEventListener('change',updateMain);
  ['compare-indicator','country-a','country-b'].forEach(function(id){$('#'+id).addEventListener('change',updateComparison);});

  // Re-render charts when the shared theme toggle changes.
  var themeButton=$('#theme-toggle');
  if(themeButton) themeButton.addEventListener('click',function(){setTimeout(function(){updateMain();updateComparison();},80);});

  window.addEventListener('offline',function(){setStatus('Offline · saved data will be used when available','');});
  window.addEventListener('online',function(){offlineFallbackUsed=false;setStatus('Connection restored · refreshing data…','');updateMain();updateComparison();});
  updateMain();
  updateComparison();
})();