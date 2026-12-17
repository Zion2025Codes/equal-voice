/* ==========================================================================
   EQUAL VOICE — shared script (index.html + take-action.html)
   Every feature checks that its elements exist, so one file serves both pages.
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  document.documentElement.classList.add('js');

  /* Offline app shell: service workers require HTTPS or localhost. */
  if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('service-worker.js').catch(function (err) { console.warn('Offline support registration failed:', err); }); }); }


  /* ---- Button click sound: retained and enabled on both pages ------- */
  var audioCtx;
  function playClick() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var t = audioCtx.currentTime, osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.035);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(t + 0.035);
    } catch (e) {}
  }
  document.addEventListener('click', function (e) {
    /* Every <button>, .btn link, button-like role, checkbox (checklist/pledge),
       <summary> toggle and nav link. Checkboxes are matched on the input itself so
       a click on its <label> (which re-fires on the input) sounds only once. */
    if (e.target.closest('button, .btn, [role="button"], summary, .site-nav a, input[type="checkbox"]')) playClick();
  }, true); /* capture phase: runs before handlers that rewrite the clicked button (e.g. theme toggle) */

  /* ---- Theme (saved choice, else the visitor's system setting) --------- */
  var themeBtn = $('#theme-toggle');
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme(theme) {
    var dark = theme === 'dark';
    document.documentElement.dataset.theme = theme;
    if (!themeBtn) return;
    themeBtn.setAttribute('aria-pressed', String(dark));
    themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    themeBtn.innerHTML = dark ? '<span aria-hidden="true">☀</span> <span class="t-label">Light mode</span>'
                              : '<span aria-hidden="true">☾</span> <span class="t-label">Dark mode</span>';
  }
  var savedTheme = store.get('equal-voice-theme');
  applyTheme(savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : (darkQuery.matches ? 'dark' : 'light'));
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next); store.set('equal-voice-theme', next);
  });
  var onSystemChange = function (e) { if (!store.get('equal-voice-theme')) applyTheme(e.matches ? 'dark' : 'light'); };
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', onSystemChange);

  /* ---- Mobile menu ------------------------------------------------------ */
  var menuBtn = $('#menu'), siteNav = $('#navigation');
  function closeMenu() {
    if (!siteNav) return;
    siteNav.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
  }
  if (menuBtn && siteNav) {
    menuBtn.addEventListener('click', function () {
      var open = siteNav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    $$('a', siteNav).forEach(function (a) { a.addEventListener('click', closeMenu); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && siteNav.classList.contains('open')) { closeMenu(); menuBtn.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.site-header')) closeMenu();
    });
  }

  /* ---- Scroll progress bar + back-to-top -------------------------------- */
  var bar = $('#progress'), backTop = $('#back-top'), ticking = false;
  function onScroll() {
    var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, h.scrollTop / max) : 0) + ')';
    if (backTop) backTop.classList.toggle('show', h.scrollTop > 700);
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();
  if (backTop) backTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    var skip = $('.skip'); if (skip) skip.focus({ preventScroll: true });
  });

  /* ---- Scroll reveal ----------------------------------------------------- */
  var revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); ro.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { ro.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---- Active nav link (home page sections) ------------------------------ */
  var sectionLinks = $$('.site-nav a[href^="#"]').map(function (a) {
    var id = a.getAttribute('href').split('#')[1];
    return { a: a, el: id ? document.getElementById(id) : null };
  }).filter(function (x) { return x.el; });
  if (sectionLinks.length && 'IntersectionObserver' in window) {
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        sectionLinks.forEach(function (x) { x.a.classList.toggle('active', x.el === en.target); });
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    sectionLinks.forEach(function (x) { so.observe(x.el); });
  }

  /* ---- Myth vs Fact: reveal cards --------------------------------------- */
  var mythCards = $$('.myth-card');
  if (mythCards.length) {
    var revealAll = $('#myth-all'), mythCount = $('#myth-count');
    var setMyth = function (card, open) {
      card.classList.toggle('open', open);
      var b = $('.myth-toggle', card);
      b.setAttribute('aria-expanded', String(open));
      $('.t', b).textContent = open ? 'Hide the fact' : 'Reveal the fact';
    };
    var updateMyth = function () {
      var n = mythCards.filter(function (c) { return c.classList.contains('open'); }).length;
      if (mythCount) mythCount.textContent = n + ' of ' + mythCards.length + ' facts revealed';
      if (revealAll) revealAll.textContent = n === mythCards.length ? 'Hide all' : 'Reveal all';
    };
    mythCards.forEach(function (card) {
      $('.myth-toggle', card).addEventListener('click', function () {
        setMyth(card, !card.classList.contains('open')); updateMyth();
      });
    });
    if (revealAll) revealAll.addEventListener('click', function () {
      var open = !mythCards.every(function (c) { return c.classList.contains('open'); });
      mythCards.forEach(function (c) { setMyth(c, open); }); updateMyth();
    });
    updateMyth();
  }

  /* ---- Scenarios ---------------------------------------------------------- */
  var scenarioDetail = $('#scenario-detail');
  if (scenarioDetail) {
    var scenarios = [
      { title: 'Whose idea gets heard?',
        text: 'During a class project, one student’s suggestions are repeatedly overlooked, while another student receives praise for repeating the same ideas.',
        best: { t: 'Make sure everyone gets a chance to share and receive credit.', why: 'Inviting everyone to contribute, naming who shared each idea and agreeing on a fair way to decide keeps good ideas from being lost.' },
        others: [
          { t: 'Stay quiet because it is not your problem.', why: 'Silence lets the pattern continue. You can help by respectfully bringing attention back to the overlooked contribution.' },
          { t: 'Let the loudest person make all the decisions.', why: 'Volume is not the same as quality. Shared discussion rules give every person a fair chance to contribute.' }] },
      { title: 'Are assumptions shaping the shortlist?',
        text: 'A hiring team makes assumptions about a candidate’s suitability for a role based on gender rather than skills and experience.',
        best: { t: 'Use the same job-related criteria for every candidate.', why: 'Transparent, consistent criteria make the decision about evidence of skills and experience, not stereotypes.' },
        others: [
          { t: 'Choose based on assumptions about who might fit the role.', why: 'Assumptions are where bias hides. Ask whether the decision rests on evidence or on a stereotype.' },
          { t: 'Ignore the candidate’s relevant experience.', why: 'Relevant qualifications and experience should be considered fairly for every applicant.' }] },
      { title: 'Who is expected to do the caring?',
        text: 'At home or in a group, one person is automatically expected to organise, clean or care for others because of their gender.',
        best: { t: 'Discuss the tasks and divide them fairly.', why: 'An open conversation about availability and preferences, not stereotypes, makes invisible work visible and shares it fairly.' },
        others: [
          { t: 'Assume the same person should always do them.', why: 'Caring and household work are shared human responsibilities, not assigned by gender.' },
          { t: 'Avoid discussing how the work is shared.', why: 'Avoiding the conversation keeps the unfair arrangement in place. A respectful chat can change it.' }] },
      { title: 'Who gets to join the activity?',
        text: 'A school club assumes that certain sports, arts or technical activities are suitable only for students of a particular gender.',
        best: { t: 'Encourage everyone to choose based on their interests.', why: 'Letting interest, not gender, guide participation makes activities welcoming and helps everyone develop their abilities.' },
        others: [
          { t: 'Keep the restriction because it is tradition.', why: 'Traditions can be reviewed when they unfairly exclude people.' },
          { t: 'Ask students to choose only activities expected of their gender.', why: 'Everyone deserves the freedom to explore their interests and grow their skills.' }] },
      { title: 'Whose voice is heard in a meeting?',
        text: 'In a team meeting, some people are frequently interrupted, while others are given more time to speak.',
        best: { t: 'Set respectful turn-taking and invite contributions from everyone.', why: 'Inclusive meeting practices acknowledge contributions and give everyone a fair opportunity to speak.' },
        others: [
          { t: 'Assume interruptions are just how meetings work.', why: 'Respectful discussion is a shared responsibility; repeated interruptions can silence valuable perspectives.' },
          { t: 'Only invite the most senior voices to speak.', why: 'Seniority should not erase other people’s knowledge. Invite input across the team.' }] }
    ];

    var sc = { current: 0, done: {}, firstTry: {} };   // done[i]=true once answered; firstTry[i]=true if best on first answer
    var listEl = $('#scenario-list'), meterText = $('#meter-text'), meterBar = $('#meter-bar');
    var numEl = $('#scenario-number'), titleEl = $('#scenario-title'), textEl = $('#scenario-text');
    var qEl = $('#scenario-question'), choiceList = $('#choice-list'), fb = $('#choice-feedback'), actions = $('#scenario-actions');
    var normal = $('#scenario-normal'), summary = $('#scenario-summary');
    var listBtns = $$('.scenario-btn', listEl);

    var shuffle = function (a) {
      a = a.slice();
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    };
    var doneCount = function () { return Object.keys(sc.done).length; };
    var updateMeter = function () {
      var n = doneCount(), total = scenarios.length;
      meterText.textContent = n + ' of ' + total + ' completed';
      meterBar.style.width = (n / total * 100) + '%';
      listBtns.forEach(function (b, i) { b.classList.toggle('done', !!sc.done[i]); });
    };
    var mk = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };

    function showScenario(i) {
      sc.current = i;
      var s = scenarios[i], answered = false;
      normal.hidden = false; summary.hidden = true;
      listBtns.forEach(function (b, k) { b.setAttribute('aria-pressed', String(k === i)); });
      numEl.textContent = 'Scenario ' + String(i + 1).padStart(2, '0');
      titleEl.textContent = s.title; textEl.textContent = s.text;
      fb.className = 'choice-feedback'; fb.textContent = '';
      actions.className = 'scenario-actions'; actions.innerHTML = '';
      choiceList.innerHTML = '';

      var options = shuffle([{ t: s.best.t, why: s.best.why, ok: true }].concat(s.others.map(function (o) { return { t: o.t, why: o.why, ok: false }; })));
      var btns = options.map(function (o, k) {
        var b = mk('button', 'choice-btn');
        b.type = 'button';
        b.appendChild(mk('span', '', String.fromCharCode(65 + k) + '. ' + o.t));
        b.addEventListener('click', function () { choose(o, b); });
        choiceList.appendChild(b);
        return b;
      });

      function choose(picked, pickedBtn) {
        if (answered) return; answered = true;
        if (!sc.done[i]) sc.firstTry[i] = picked.ok;
        sc.done[i] = true;
        btns.forEach(function (b, k) {
          b.disabled = true;
          var o = options[k];
          if (o.ok) { b.classList.add('correct'); b.appendChild(mk('span', 'choice-tag', '✓ Best response')); }
          else if (b === pickedBtn) { b.classList.add('wrong'); b.appendChild(mk('span', 'choice-tag', '✕ Not the best fit')); }
          else b.classList.add('dim');
        });
        fb.textContent = '';
        if (!picked.ok) {
          var p1 = mk('p'); p1.appendChild(mk('span', 'fb-label', 'Why that falls short')); p1.appendChild(document.createTextNode(picked.why));
          fb.appendChild(p1);
        }
        var p2 = mk('p'); p2.appendChild(mk('span', 'fb-label', picked.ok ? 'Why this works' : 'Why the best response works'));
        p2.appendChild(document.createTextNode(s.best.why)); fb.appendChild(p2);
        fb.classList.add('show');

        if (!picked.ok) {
          var retry = mk('button', 'btn ghost small', 'Try again'); retry.type = 'button';
          retry.addEventListener('click', function () { showScenario(i); choiceList.querySelector('button').focus(); });
          actions.appendChild(retry);
        }
        var last = doneCount() === scenarios.length;
        var nextIdx = nextUnfinished(i);
        var next = mk('button', 'btn primary small', last ? 'See my summary →' : 'Next scenario →'); next.type = 'button';
        next.addEventListener('click', function () { last ? showSummary() : (showScenario(nextIdx), titleEl.scrollIntoView({ block: 'nearest' })); });
        actions.appendChild(next);
        actions.classList.add('show');
        updateMeter();
        next.focus({ preventScroll: true });
      }
    }

    function nextUnfinished(from) {
      for (var k = 1; k <= scenarios.length; k++) {
        var idx = (from + k) % scenarios.length;
        if (!sc.done[idx]) return idx;
      }
      return (from + 1) % scenarios.length;
    }

    function showSummary() {
      var good = Object.keys(sc.firstTry).filter(function (k) { return sc.firstTry[k]; }).length;
      normal.hidden = true; summary.hidden = false;
      listBtns.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
      $('#summary-score').textContent = good + ' / ' + scenarios.length;
      $('#summary-text').textContent = good === scenarios.length
        ? 'You picked the fairest response every time on your first try. Keep bringing that habit into classrooms, teams and homes.'
        : 'You chose the best response first time on ' + good + ' of ' + scenarios.length + '. Fairness is a skill we practise, so replay any scenario to see the other perspectives.';
      $('#summary-restart').focus({ preventScroll: true });
    }

    listBtns.forEach(function (b) {
      b.addEventListener('click', function () { showScenario(Number(b.dataset.scenario)); });
    });
    $('#summary-restart').addEventListener('click', function () {
      sc.done = {}; sc.firstTry = {}; updateMeter(); showScenario(0);
    });
    updateMeter(); showScenario(0);
  }

  /* ---- Q&A -------------------------------------------------------------- */
  var qaForm = $('#qa-form');
  if (qaForm) {
    var qaInput = $('#question'), qaOut = $('#answer'), qaLive = $('#answer-live'), qaChips = $$('#qa-chips .chip');
    var qaData = [
      { q: 'What is gender equality?', keys: ['what is', 'gender equality', 'meaning', 'define', 'equality mean'],
        a: 'Gender equality means that people of all genders have equal rights, responsibilities and opportunities. It does not mean everyone is the same; it means gender should not limit someone’s choices, safety or participation.' },
      { q: 'How do I challenge a stereotype?', keys: ['stereotype', 'assumption', 'assume', 'challenge', 'bias'],
        a: 'A gender stereotype is a generalised belief about how people of a particular gender are or should behave. To challenge one, ask whether it is based on evidence about an individual or simply an assumption. Make room for people to choose their own interests and roles, and question it respectfully rather than with blame.' },
      { q: 'How can I help at school?', keys: ['school', 'class', 'student', 'teacher', 'education', 'learn'],
        a: 'Encourage everyone to take part in every subject and activity, share classroom responsibilities fairly, and speak up when someone is excluded or stereotyped. Teachers and students can build a respectful environment together.' },
      { q: 'What makes a workplace fair?', keys: ['work', 'job', 'pay', 'hire', 'hiring', 'career', 'promotion', 'boss', 'office'],
        a: 'Fair workplaces use transparent hiring, promotion and pay practices; evaluate people by their skills and contributions; prevent harassment; and make opportunities accessible. Clear policies and accountability turn equality into practice.' },
      { q: 'How do I be more inclusive?', keys: ['pronoun', 'respect', 'include', 'inclusive', 'inclusion', 'welcome'],
        a: 'Start by listening and treating people as individuals. Use the name and terms someone asks you to use, avoid assumptions, and make space for different experiences. If you make a mistake, acknowledge it briefly and do better.' },
      { q: 'Why does sharing chores matter?', keys: ['chore', 'house', 'home', 'care', 'caring', 'family', 'parent', 'share', 'domestic'],
        a: 'Care and household work keep everyone going, yet they often fall unfairly on one person. Talk openly about who has time and what people are good at, share tasks on purpose, and notice invisible work such as planning and remembering.' },
      { q: 'What can I do if I see unfair treatment?', keys: ['harass', 'unfair', 'witness', 'bystander', 'speak up', 'see someone', 'bully', 'discriminat'],
        a: 'If it is safe, check in with the person affected, name the behaviour calmly, or interrupt it. You can also tell a trusted adult, teacher, manager or a support service. Reporting early helps, and the person affected should be able to decide what support they want.' },
      { q: 'Do stereotypes affect boys and men too?', keys: ['boys', 'men', 'man', 'male', 'masculin', 'emotion', 'cry'],
        a: 'Yes. Stereotypes can pressure people of every gender, for example by discouraging boys from showing emotions or asking for help. The barriers can differ for different groups, but everyone benefits when people can choose freely.' },
      { q: 'Why does girls’ education matter?', keys: ['girl', 'girls', 'women', 'woman', 'leader', 'leadership'],
        a: 'When girls can stay in school and women can lead, families, economies and communities benefit. Removing barriers such as cost, safety and stereotypes helps talent be recognised wherever it appears.' },
      { q: 'Where can I learn more?', keys: ['resource', 'more', 'source', 'read', 'organisation', 'organization', 'un women', 'sdg'],
        a: 'The United Nations’ Sustainable Development Goal 5 page explains the global targets, and UN Women, UNICEF and HeForShe publish guides and campaigns. You can also explore real initiatives on the Take Action page.' }
    ];
    var fallback = 'A useful starting point is to identify the assumption or barrier involved, listen to the people affected, and consider what a fair and inclusive response would look like. Try one of the suggested questions above, or explore the real initiatives on the Take Action page.';

    qaChips.forEach(function (c, i) {
      c.textContent = qaData[i] ? qaData[i].q : c.textContent;
      c.addEventListener('click', function () {
        qaInput.value = c.textContent;
        qaChips.forEach(function (x) { x.setAttribute('aria-pressed', String(x === c)); });
        answer(qaData[i]);
      });
    });

    var typingTimer, dotsTimer;
    function bestMatch(q) {
      var best = null, score = 0;
      qaData.forEach(function (d) {
        var s = d.keys.reduce(function (n, k) { return n + (q.indexOf(k) > -1 ? 1 : 0); }, 0);
        if (s > score) { score = s; best = d; }
      });
      return best;
    }
    function answer(entry) {
      clearTimeout(typingTimer); clearTimeout(dotsTimer);
      var text = entry ? entry.a : fallback;
      qaOut.classList.add('show'); qaOut.textContent = ''; qaLive.textContent = '';
      var vis = document.createElement('span'); vis.setAttribute('aria-hidden', 'true');
      if (reduceMotion) { vis.textContent = text; qaOut.appendChild(vis); qaLive.textContent = text; return; }
      var dots = document.createElement('span'); dots.className = 'dots'; dots.setAttribute('aria-hidden', 'true');
      dots.innerHTML = '<i></i><i></i><i></i>'; qaOut.appendChild(dots);
      dotsTimer = setTimeout(function () {
        qaOut.textContent = ''; qaOut.appendChild(vis);
        var i = 0;
        (function tick() {
          i = Math.min(text.length, i + 3);
          vis.textContent = text.slice(0, i);
          if (i < text.length) typingTimer = setTimeout(tick, 16);
          else qaLive.textContent = text;       // screen readers hear the full answer once
        })();
      }, 650);
    }
    qaForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = qaInput.value.trim().toLowerCase();
      qaChips.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
      if (!q) { clearTimeout(typingTimer); clearTimeout(dotsTimer); qaOut.classList.add('show'); qaOut.textContent = 'Please type a question or pick one above.'; qaLive.textContent = qaOut.textContent; return; }
      answer(bestMatch(q));
    });
  }

  /* ---- Pledge card (canvas) --------------------------------------------- */
  var pledgeForm = $('#pledge-form');
  if (pledgeForm) {
    var canvas = $('#pledge-canvas'), result = $('#pledge-result'), shareStatus = $('#share-status');
    var PLEDGE = 'I will listen, include, respect and speak up when I see unfair treatment.';

    var wrapText = function (ctx, text, x, y, maxW, lh) {
      var words = text.split(' '), line = '';
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lh; } else line = test;
      });
      ctx.fillText(line, x, y); return y;
    };

    function drawCard(name) {
      var W = 1200, H = 630, ctx = canvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      var fontStack = '"Nunito","Century Gothic","Trebuchet MS","Segoe UI",sans-serif';
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#fde9e6'); g.addColorStop(1, '#e6d9f6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(239,64,45,.16)'; ctx.beginPath(); ctx.arc(1080, 90, 230, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(205,187,233,.5)'; ctx.beginPath(); ctx.arc(80, 600, 200, 0, 7); ctx.fill();
      ctx.fillStyle = '#c82f1d'; ctx.fillRect(70, 70, 70, 8);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#20233a'; ctx.font = '800 34px ' + fontStack; ctx.fillText('EQUAL', 70, 135);
      var ew = ctx.measureText('EQUAL ').width;
      ctx.fillStyle = '#ef402d'; ctx.fillText('VOICE', 70 + ew, 135);
      ctx.fillStyle = '#565b70'; ctx.font = '700 22px ' + fontStack; ctx.fillText('MY PLEDGE FOR GENDER EQUALITY', 70, 200);
      ctx.fillStyle = '#20233a'; ctx.font = '800 56px ' + fontStack;
      var endY = wrapText(ctx, '“' + PLEDGE + '”', 70, 290, 1040, 70);
      ctx.fillStyle = '#c82f1d'; ctx.font = '800 38px ' + fontStack;
      ctx.fillText('— ' + (name || 'An Equal Voice supporter'), 70, Math.max(endY + 80, 480));
      ctx.fillStyle = '#565b70'; ctx.font = '600 22px ' + fontStack;
      ctx.fillText('#EqualVoice · Inspired by UN Sustainable Development Goal 5', 70, 585);
    }

    pledgeForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!$('#pledge-check').checked) return;
      var name = $('#pledge-name').value.trim().slice(0, 40);
      var render = function () {
        drawCard(name);
        result.classList.add('show'); shareStatus.textContent = '';
        canvas.setAttribute('aria-label', 'Pledge card: ' + PLEDGE + ' ' + (name ? 'Signed ' + name + '.' : ''));
        $('#pledge-success').focus({ preventScroll: false });
      };
      (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(render, render);
    });

    var toBlob = function () { return new Promise(function (res) { canvas.toBlob(res, 'image/png'); }); };

    $('#pledge-download').addEventListener('click', function () {
      toBlob().then(function (blob) {
        if (!blob) { shareStatus.textContent = 'Sorry, your browser could not create the image.'; return; }
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = 'equal-voice-pledge.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        shareStatus.textContent = 'Pledge card downloaded.';
      });
    });

    $('#pledge-share').addEventListener('click', function () {
      var text = 'I took the Equal Voice pledge for gender equality. ' + PLEDGE + ' #EqualVoice';
      var url = location.href.split('#')[0];
      toBlob().then(function (blob) {
        var file = blob && window.File ? new File([blob], 'equal-voice-pledge.png', { type: 'image/png' }) : null;
        if (navigator.canShare && file && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], text: text, url: url });
        }
        if (navigator.share) return navigator.share({ text: text, url: url });
        if (navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(text + ' ' + url).then(function () { shareStatus.textContent = 'Text copied. Paste it anywhere to share.'; });
        }
        shareStatus.textContent = 'Sharing is not supported here. Download the card instead.';
      }).catch(function (err) {
        if (err && err.name !== 'AbortError') shareStatus.textContent = 'Could not share. Try downloading the card instead.';
      });
    });
  }

  /* ---- Take Action: filters ---------------------------------------------- */
  var filterBar = $('#filters');
  if (filterBar) {
    var items = $$('.initiative'), fChips = $$('.chip', filterBar), fStatus = $('#filter-status');
    var applyFilter = function (tag) {
      var shown = 0;
      items.forEach(function (it) {
        var match = tag === 'all' || (it.dataset.tags || '').split(' ').indexOf(tag) > -1;
        it.hidden = !match; if (match) shown++;
      });
      fChips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.filter === tag)); });
      fStatus.textContent = 'Showing ' + shown + ' of ' + items.length + ' initiatives';
    };
    fChips.forEach(function (c) { c.addEventListener('click', function () { applyFilter(c.dataset.filter); }); });
    applyFilter('all');
  }

  /* ---- Take Action: image fallback ---------------------------------------- */
  $$('.card-media img').forEach(function (img) {
    var fail = function () { img.parentNode.classList.add('img-fail'); };
    img.addEventListener('error', fail);
    if (img.complete && img.naturalWidth === 0) fail();
  });

  /* ---- Take Action: personal checklist (saved in this browser) ------------- */
  var checklist = $('#checklist');
  if (checklist) {
    var boxes = $$('input[type="checkbox"]', checklist), KEY = 'equal-voice-checklist';
    var saved = []; try { saved = JSON.parse(store.get(KEY) || '[]'); } catch (e) {}
    boxes.forEach(function (b) { b.checked = saved.indexOf(b.value) > -1; });
    var cText = $('#check-text'), cBar = $('#check-bar'), cDone = $('#check-done');
    var updateChecks = function () {
      var n = boxes.filter(function (b) { return b.checked; }).length;
      cText.textContent = n + ' of ' + boxes.length + ' done';
      cBar.style.width = (n / boxes.length * 100) + '%';
      cDone.classList.toggle('show', n === boxes.length);
    };
    boxes.forEach(function (b) {
      b.addEventListener('change', function () {
        store.set(KEY, JSON.stringify(boxes.filter(function (x) { return x.checked; }).map(function (x) { return x.value; })));
        updateChecks();
      });
    });
    $('#check-reset').addEventListener('click', function () {
      boxes.forEach(function (b) { b.checked = false; }); store.set(KEY, '[]'); updateChecks();
    });
    updateChecks();
  }
  /* ---- Hero background animation: pause / play ----------------------------
     A GIF cannot be paused natively, so pausing copies the frame currently on
     screen into a <canvas> that sits exactly over the image; playing hides it
     again. Visitors who prefer reduced motion start paused on the first frame. */
  var heroGif = $('#hero-gif'), heroStill = $('#hero-still'), heroBtn = $('#hero-toggle');
  if (heroGif && heroStill && heroBtn) {
    var setHero = function (paused) {
      if (paused) {
        try {
          heroStill.width = heroGif.naturalWidth || 960;
          heroStill.height = heroGif.naturalHeight || 540;
          heroStill.getContext('2d').drawImage(heroGif, 0, 0, heroStill.width, heroStill.height);
          heroStill.hidden = false;
        } catch (e) { return; }
      } else {
        heroStill.hidden = true;
      }
      heroBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      heroBtn.setAttribute('aria-label', paused ? 'Play background animation' : 'Pause background animation');
    };
    heroBtn.addEventListener('click', function () { setHero(heroStill.hidden); });
    if (reduceMotion) {
      if (heroGif.complete && heroGif.naturalWidth) setHero(true);
      else heroGif.addEventListener('load', function () { setHero(true); }, { once: true });
    }
  }
})();
