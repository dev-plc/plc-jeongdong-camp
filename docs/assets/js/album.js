/**
 * ────────────────────────────────────────────────────────────────
 * album.js · v27 · 2026-11-28
 * ────────────────────────────────────────────────────────────────
 * 변경 이력 (최근 5건 — 전체는 docs-dev/spec/DECISIONS.md · git log)
 *  v27   2026-11-28  캠프 보관함 — 폴라로이드 사진 벽 · 조별 기록 · 크게 보기 · 사진 대체 경로 (D-092)
 *
 * 버전: vN = GAS 배포 번호. vN.k = 서버는 vN 그대로 두고 앱·도구만 고친 k번째.
 * 🔴 이 파일을 고치면 맨 위 줄(이름·버전·날짜)과 이력을 함께 고친다 (CLAUDE.md).
 * ────────────────────────────────────────────────────────────────
 */

/**
 * album.js — 캠프 보관함 화면 (album.html, D-092)
 *
 * 링크 `album.html#k=<키>` 로 연다. 로그인도 Supabase 도 쓰지 않는다 — 서버(GAS)의 `album.get` 하나.
 * 키는 해시(#)에 있어 서버·Cloudflare 로그와 Referer 에 남지 않는다.
 *
 * 사진: 먼저 드라이브 썸네일 주소로 바로 띄우고, 못 읽으면(드라이브 공유가 좁혀진 경우) 그 사진만
 * `album.photo` 로 받아 data URL 로 바꾼다. 그것도 안 되면 "사진을 찾을 수 없습니다".
 *
 * 🔴 글·이름은 전부 esc() 를 거친다. 일지 글은 참가자가 쓴 것이다.
 */
(function (global) {
  'use strict';

  var CFG = global.APP_CONFIG || {};
  var PROXY_CONCURRENCY = 3;

  var state = {
    key: '',
    data: null,
    session: 0,
    view: 'wall',       // 'wall' | 'teams'
    group: '',
    cp: '',
    star: false,
    lb: null            // { list, index, opener }
  };

  // ---------------------------------------------------------------- 작은 도구

  function $(sel, root) { return (root || document).querySelector(sel); }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function keyFromHash() {
    var m = /(?:^#|[#&])k=([0-9A-Za-z_-]+)/.exec(global.location.hash || '');
    return m ? m[1] : '';
  }

  /** 서버 시각 문자열('2026-10-31T13:10:00+09:00')에서 그대로 꺼낸다 — 기기 시간대와 무관하게 서울 시각. */
  function hm(iso) { var m = /T(\d{2}:\d{2})/.exec(String(iso || '')); return m ? m[1] : ''; }
  function md(iso) { var m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[1] + '.' + m[2] : ''; }
  function minutesBetween(a, b) {
    var x = new Date(a).getTime(), y = new Date(b).getTime();
    return (isNaN(x) || isNaN(y)) ? null : Math.round((y - x) / 60000);
  }
  function durText(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return (h ? h + '시간 ' : '') + m + '분';
  }

  /** 카드 기울기 −3°~3° — 일지ID 에서 계산하므로 열 때마다 같다. */
  function tilt(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return ((Math.abs(h) % 61) - 30) / 10;
  }

  /** 조 색은 #rgb·#rrggbb·영문 이름만 받는다(스타일 속성에 그대로 들어간다). */
  function safeColor(c) {
    c = String(c || '').trim();
    return /^#[0-9a-f]{3,8}$/i.test(c) || /^[a-z]{3,20}$/i.test(c) ? c : '';
  }

  function photoUrl(id, size) {
    return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + size;
  }

  function session() { return state.data.sessions[state.session] || { teams: [], journals: [], timeline: [] }; }

  function cpName(code) {
    var cps = state.data.checkpoints || [];
    for (var i = 0; i < cps.length; i++) if (cps[i].code === code) return cps[i].name || code;
    return code || '';
  }

  function teamOf(group) {
    var ts = session().teams;
    for (var i = 0; i < ts.length; i++) if (ts[i].group === group) return ts[i];
    return null;
  }

  /** "1조 독수리". 조이름이 이미 "1조 …" 로 시작하면 그대로(겹쳐 쓰지 않는다). */
  function teamLabel(group) {
    var t = teamOf(group);
    if (t && t.name && t.name !== group) return t.name.indexOf(group) === 0 ? t.name : group + ' ' + t.name;
    return group || '';
  }

  // ---------------------------------------------------------------- 기록 계산

  /**
   * 첫 지점 도착 → 마지막 지점 완료. **코스 전부 완료한 조만** — 콘솔 시상(admin.js timeRanking)과 같은 식.
   */
  function teamTime(t) {
    var first = '', last = '', done = 0;
    (t.route || []).forEach(function (code) {
      var c = (t.cells || {})[code] || {};
      if (c.status === '완료') done++;
      if (c.arrivedAt && (!first || c.arrivedAt < first)) first = c.arrivedAt;
      if (c.completedAt && c.completedAt > last) last = c.completedAt;
    });
    var ok = t.route && t.route.length > 0 && done === t.route.length && first && last;
    var min = ok ? minutesBetween(first, last) : null;
    return { min: (min !== null && min >= 0) ? min : null, done: done, total: (t.route || []).length };
  }

  /** 소요 시간 순위 { 조: 순위 }. 같은 시간은 같은 순위(콘솔 withRanks 와 같다). */
  function ranks(teams) {
    var list = teams.map(function (t) { return { group: t.group, min: teamTime(t).min }; })
      .filter(function (x) { return x.min !== null; })
      .sort(function (a, b) { return a.min - b.min; });
    var out = {}, rank = 0, prev = null;
    list.forEach(function (x, i) {
      if (prev === null || x.min !== prev) { rank = i + 1; prev = x.min; }
      out[x.group] = rank;
    });
    return out;
  }

  function scoreSum(t) {
    var sum = 0, n = 0;
    (t.route || []).forEach(function (code) {
      var c = (t.cells || {})[code];
      if (c && typeof c.score === 'number') { sum += c.score; n++; }
    });
    return n ? { sum: sum, n: n } : null;
  }

  /** 일지 → 카드 목록. 사진마다 한 장, 사진 없는 글은 메모지 한 장. */
  function items() {
    var out = [];
    session().journals.forEach(function (j) {
      var base = { journal: j, group: j.group, cp: j.checkpoint, when: j.createdAt, author: j.author, text: j.text };
      if (j.photos && j.photos.length) {
        j.photos.forEach(function (ph, k) {
          out.push(Object.assign({}, base, { photo: ph, award: !!ph.award, key: j.id + ':' + k, n: k + 1, of: j.photos.length }));
        });
      } else {
        out.push(Object.assign({}, base, { photo: null, award: false, key: j.id, n: 0, of: 0 }));
      }
    });
    return out;
  }

  function filtered() {
    return items().filter(function (it) {
      if (state.group && it.group !== state.group) return false;
      if (state.cp && it.cp !== state.cp) return false;
      if (state.star && !it.award) return false;
      return true;
    });
  }

  // ---------------------------------------------------------------- 사진 (대체 경로)

  var proxyCache = {};
  var queue = [];
  var active = 0;

  function viaProxy(id, size) {
    var k = id + '@' + size;
    if (!proxyCache[k]) {
      proxyCache[k] = new Promise(function (resolve, reject) {
        queue.push({ id: id, size: size, resolve: resolve, reject: reject });
        pump();
      });
    }
    return proxyCache[k];
  }

  function pump() {
    while (active < PROXY_CONCURRENCY && queue.length) start(queue.shift());
  }

  function start(job) {
    active++;
    global.API.call('album.photo', { key: state.key, id: job.id, size: job.size }, { anonymous: true })
      .then(function (d) {
        if (!d || !d.dataBase64) throw new Error('empty');
        job.resolve('data:' + (d.mime || 'image/jpeg') + ';base64,' + d.dataBase64);
      })
      .catch(function (e) { job.reject(e); })
      .then(function () { active--; pump(); });
  }

  function markMissing(img) {
    var box = img.parentNode;
    img.hidden = true;
    if (box) box.classList.add('is-missing');
  }

  /** 문서 전체에서 사진 오류를 잡는다(error 는 버블되지 않아 capture 로). */
  function onImgError(e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.hasAttribute('data-photo')) return;
    if (img.getAttribute('data-tried') === 'proxy') { markMissing(img); return; }
    img.setAttribute('data-tried', 'proxy');
    viaProxy(img.getAttribute('data-photo'), Number(img.getAttribute('data-size')) || 800)
      .then(function (src) { img.src = src; }, function () { markMissing(img); });
  }

  /** ph.src 는 데모 전용(가짜 사진). 실제 스냅샷엔 없고 드라이브 주소를 만든다. */
  function imgHtml(ph, size, alt, eager) {
    var id = ph.id;
    return '<img src="' + esc(ph.src || photoUrl(id, size)) + '" data-photo="' + esc(id) + '" data-size="' + size + '"' +
      ' alt="' + esc(alt) + '"' + (eager ? '' : ' loading="lazy"') + ' decoding="async">';
  }

  // ---------------------------------------------------------------- 그리기

  function root() { return document.getElementById('album') || document.getElementById('view'); }

  function paintMessage(icon, title, body, retry) {
    root().innerHTML =
      '<section class="album-msg">' +
        '<p class="album-msg__icon" aria-hidden="true">' + icon + '</p>' +
        '<h2 class="album-msg__title">' + esc(title) + '</h2>' +
        '<p class="album-msg__body">' + esc(body) + '</p>' +
        (retry ? '<button type="button" class="btn btn--primary" data-act="retry">다시 시도</button>' : '') +
      '</section>';
  }

  function paint() {
    var d = state.data;
    var s = session();
    var t = $('#albumTitle');
    if (t && d.title) t.textContent = d.title;

    var tabs = d.sessions.length > 1
      ? '<nav class="album-tabs" aria-label="회차">' + d.sessions.map(function (x, i) {
          return '<button type="button" class="album-tab' + (i === state.session ? ' is-on' : '') + '" data-session="' + i + '"' +
            ' aria-pressed="' + (i === state.session) + '">' + esc(x.label) + '</button>';
        }).join('') + '</nav>'
      : '<p class="album-one">' + esc(s.label) + '</p>';

    var switcher =
      '<div class="album-switch" role="group" aria-label="보기">' +
        '<button type="button" data-view="wall" class="' + (state.view === 'wall' ? 'is-on' : '') + '" aria-pressed="' + (state.view === 'wall') + '">📸 사진 벽</button>' +
        '<button type="button" data-view="teams" class="' + (state.view === 'teams' ? 'is-on' : '') + '" aria-pressed="' + (state.view === 'teams') + '">🧭 조별 기록</button>' +
      '</div>';

    root().innerHTML =
      '<section class="album-head">' + tabs + switcher + '</section>' +
      (state.view === 'wall' ? wallHtml() : teamsHtml()) +
      timelineHtml(s) +
      '<p class="album-foot">' + esc((d.subtitle ? d.subtitle + ' · ' : '') + '만든 때 ' + md(d.generatedAt) + ' ' + hm(d.generatedAt)) + '</p>';
  }

  function filtersHtml(all) {
    var s = session();
    var groups = [];
    all.forEach(function (it) { if (groups.indexOf(it.group) < 0) groups.push(it.group); });
    s.teams.forEach(function (t) { if (groups.indexOf(t.group) < 0) groups.push(t.group); });
    groups.sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || (a < b ? -1 : a > b ? 1 : 0); });
    var cps = [];
    all.forEach(function (it) { if (it.cp && cps.indexOf(it.cp) < 0) cps.push(it.cp); });
    var order = (state.data.checkpoints || []).map(function (c) { return c.code; });
    cps.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });

    return '<section class="album-filters">' +
      '<label class="album-filter"><span>조</span><select data-filter="group">' +
        '<option value="">전체</option>' +
        groups.map(function (g) {
          return '<option value="' + esc(g) + '"' + (g === state.group ? ' selected' : '') + '>' + esc(teamLabel(g)) + '</option>';
        }).join('') +
      '</select></label>' +
      '<label class="album-filter"><span>지점</span><select data-filter="cp">' +
        '<option value="">전체</option>' +
        cps.map(function (c) {
          return '<option value="' + esc(c) + '"' + (c === state.cp ? ' selected' : '') + '>' + esc(cpName(c)) + '</option>';
        }).join('') +
      '</select></label>' +
      '<label class="album-check"><input type="checkbox" data-filter="star"' + (state.star ? ' checked' : '') + '> ★ 수상만</label>' +
    '</section>';
  }

  function polHtml(it, idx, small) {
    var label = teamLabel(it.group) + (it.cp ? ' · ' + cpName(it.cp) : '');
    var meta = md(it.when) + ' ' + hm(it.when) + (it.author ? ' · ' + it.author : '');
    var star = it.award ? '<span class="pol__star" aria-label="수상작">★</span>' : '';
    var more = it.of > 1 ? '<span class="pol__count">' + it.n + '/' + it.of + '</span>' : '';
    var inner = it.photo
      ? '<span class="pol__photo">' + imgHtml(it.photo, 800, label, false) + more + '</span>'
      : '<span class="pol__memo">' + esc(it.text) + '</span>';
    return '<button type="button" class="pol' + (it.photo ? '' : ' pol--memo') + (small ? ' pol--small' : '') + '"' +
      ' data-open="' + idx + '" style="--tilt:' + tilt(it.key) + 'deg">' +
      star + inner +
      '<span class="pol__cap">' + esc(label) + '</span>' +
      (small ? '' : '<span class="pol__meta">' + esc(meta) + '</span>') +
    '</button>';
  }

  function wallHtml() {
    var all = items();
    var list = filtered();
    var photos = list.filter(function (it) { return it.photo; }).length;
    var body = list.length
      ? '<div class="album-wall" data-list="wall">' + list.map(function (it, i) { return polHtml(it, i, false); }).join('') + '</div>'
      : '<p class="album-empty">' + (all.length ? '고른 조건에 맞는 사진이 없습니다.' : '이 회차에는 승인된 탐험일지가 없습니다.') + '</p>';
    return filtersHtml(all) +
      '<p class="album-count">사진 ' + photos + '장 · 글 ' + uniqueJournals(list) + '편</p>' + body;
  }

  function uniqueJournals(list) {
    var seen = {};
    list.forEach(function (it) { seen[it.journal.id] = true; });
    return Object.keys(seen).length;
  }

  function teamsHtml() {
    var s = session();
    if (!s.teams.length) return '<p class="album-empty">이 회차의 조 기록이 없습니다.</p>';
    var rk = ranks(s.teams);
    var all = items();
    var teams = s.teams.slice().sort(function (a, b) {
      return (parseInt(a.group, 10) || 0) - (parseInt(b.group, 10) || 0) || (a.group < b.group ? -1 : a.group > b.group ? 1 : 0);
    });
    return '<div class="album-teams">' + teams.map(function (t) { return teamHtml(t, rk[t.group], all); }).join('') + '</div>';
  }

  function medal(rank) {
    return rank === 1 ? '🥇 1위' : rank === 2 ? '🥈 2위' : rank === 3 ? '🥉 3위' : rank + '위';
  }

  function teamHtml(t, rank, all) {
    var tm = teamTime(t);
    var color = safeColor(t.color);
    var who = (t.leaderName ? (t.leaderRole || '조장') + ' ' + t.leaderName + ' · ' : '') + (t.memberCount || 0) + '명';
    var route = (t.route || []).map(function (code) {
      var c = (t.cells || {})[code] || {};
      var line;
      if (c.arrivedAt && c.completedAt) {
        var stay = minutesBetween(c.arrivedAt, c.completedAt);
        line = hm(c.arrivedAt) + ' → ' + hm(c.completedAt) + (stay !== null && stay >= 0 ? ' · ' + stay + '분' : '');
      } else if (c.arrivedAt) {
        line = hm(c.arrivedAt) + ' 도착';
      } else {
        line = '기록 없음';
      }
      var score = typeof c.score === 'number' ? ' · ⭐ ' + c.score + '점' : '';
      return '<li class="team-rec__stop' + (c.status === '완료' ? ' is-done' : '') + '">' +
        '<b>' + esc(cpName(code)) + '</b><span>' + esc(line + score) + '</span></li>';
    }).join('');
    var total = tm.min !== null
      ? '⏱ 소요 ' + durText(tm.min) + (rank ? ' · ' + medal(rank) : '')
      : '코스 ' + tm.done + '/' + tm.total + '곳 완료 — 순위에 없음';
    var sc = scoreSum(t);
    var mine = [];
    all.forEach(function (it, i) { if (it.group === t.group && it.photo) mine.push(i); });
    var pics = mine.length
      ? '<div class="team-rec__pics" data-list="team" data-group="' + esc(t.group) + '">' +
          mine.slice(0, 8).map(function (i, k) { return polHtml(all[i], k, true); }).join('') +
          (mine.length > 8 ? '<span class="team-rec__more">+' + (mine.length - 8) + '</span>' : '') +
        '</div>'
      : '';
    return '<article class="team-rec"' + (color ? ' style="--team:' + color + '"' : '') + '>' +
      '<header class="team-rec__head">' +
        '<h3 class="team-rec__name">' + esc(teamLabel(t.group)) + '</h3>' +
        (t.audience ? '<span class="team-rec__aud">' + esc(t.audience) + '</span>' : '') +
        (rank && rank <= 3 && tm.min !== null ? '<span class="team-rec__medal">' + medal(rank).split(' ')[0] + '</span>' : '') +
      '</header>' +
      '<p class="team-rec__who">' + esc(who) + '</p>' +
      '<ol class="team-rec__route">' + route + '</ol>' +
      '<p class="team-rec__total">' + esc(total) + '</p>' +
      (sc ? '<p class="team-rec__score">⭐ 점수 합계 ' + sc.sum + '점 · ' + sc.n + '곳</p>' : '') +
      pics +
    '</article>';
  }

  function timelineHtml(s) {
    if (!s.timeline || !s.timeline.length) return '';
    return '<details class="album-tl"><summary>🗓 그날 일정표</summary><ol>' +
      s.timeline.map(function (x) {
        return '<li><span class="album-tl__time">' + esc(x.start + (x.end ? '–' + x.end : '')) + '</span>' +
          '<span>' + esc(x.title) + (x.place ? ' <small>' + esc(x.place) + '</small>' : '') + '</span></li>';
      }).join('') + '</ol></details>';
  }

  // ---------------------------------------------------------------- 크게 보기

  function lbList(from) {
    var holder = from.closest('[data-list]');
    if (holder && holder.getAttribute('data-list') === 'team') {
      var g = holder.getAttribute('data-group');
      return items().filter(function (it) { return it.group === g && it.photo; });
    }
    return filtered();
  }

  function openLightbox(list, index, opener) {
    state.lb = { list: list, index: index, opener: opener };
    var box = $('#lightbox');
    box.hidden = false;
    document.body.classList.add('lb-open');
    paintLightbox();
    var close = $('.lb__close', box);
    if (close) close.focus();
  }

  function closeLightbox() {
    var box = $('#lightbox');
    if (!state.lb) return;
    var opener = state.lb.opener;
    state.lb = null;
    box.hidden = true;
    box.innerHTML = '';
    document.body.classList.remove('lb-open');
    if (opener && document.body.contains(opener)) opener.focus();
  }

  function stepLightbox(d) {
    if (!state.lb) return;
    var n = state.lb.list.length;
    state.lb.index = (state.lb.index + d + n) % n;
    paintLightbox();
  }

  function paintLightbox() {
    var lb = state.lb;
    var it = lb.list[lb.index];
    var label = teamLabel(it.group) + (it.cp ? ' · ' + cpName(it.cp) : '');
    var stage = it.photo
      ? '<div class="lb__photo">' + imgHtml(it.photo, 1600, label, true) + '</div>'
      : '<div class="lb__memo">' + esc(it.text) + '</div>';
    var nav = lb.list.length > 1
      ? '<button type="button" class="lb__nav lb__nav--prev" data-lb="prev" aria-label="이전">‹</button>' +
        '<button type="button" class="lb__nav lb__nav--next" data-lb="next" aria-label="다음">›</button>'
      : '';
    $('#lightbox').innerHTML =
      '<button type="button" class="lb__close" data-lb="close" aria-label="닫기">✕</button>' +
      '<div class="lb__stage">' + stage + '</div>' + nav +
      '<div class="lb__info">' +
        '<p class="lb__cap">' + (it.award ? '<span class="lb__star">★ 수상작</span> ' : '') + esc(label) + '</p>' +
        '<p class="lb__meta">' + esc(md(it.when) + ' ' + hm(it.when) + (it.author ? ' · ' + it.author : '') +
          (it.of > 1 ? ' · 사진 ' + it.n + '/' + it.of : '')) +
          ' <span class="lb__pos">' + (lb.index + 1) + ' / ' + lb.list.length + '</span></p>' +
        (it.photo && it.text ? '<p class="lb__text">' + esc(it.text) + '</p>' : '') +
      '</div>';
  }

  // ---------------------------------------------------------------- 이벤트

  function onClick(e) {
    var t = e.target;
    var b;
    if ((b = t.closest('[data-lb]'))) {
      var a = b.getAttribute('data-lb');
      if (a === 'close') closeLightbox(); else stepLightbox(a === 'next' ? 1 : -1);
      return;
    }
    // 사진 밖(어두운 바탕)을 누르면 닫는다
    if (state.lb && (t.id === 'lightbox' || t.classList.contains('lb__stage'))) { closeLightbox(); return; }
    if ((b = t.closest('[data-open]'))) {
      openLightbox(lbList(b), Number(b.getAttribute('data-open')), b);
      return;
    }
    if ((b = t.closest('[data-session]'))) {
      state.session = Number(b.getAttribute('data-session'));
      state.group = ''; state.cp = ''; state.star = false;
      paint();
      return;
    }
    if ((b = t.closest('[data-view]'))) {
      state.view = b.getAttribute('data-view');
      paint();
      return;
    }
    if (t.closest('[data-act="retry"]')) load();
  }

  function onChange(e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-filter');
    if (!f) return;
    if (f === 'star') state.star = e.target.checked;
    else state[f] = e.target.value;
    paint();
  }

  function onKey(e) {
    if (!state.lb) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
  }

  var touchX = null;
  function onTouchStart(e) { if (state.lb && e.touches.length === 1) touchX = e.touches[0].clientX; }
  function onTouchEnd(e) {
    if (!state.lb || touchX === null) return;
    var dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 50) stepLightbox(dx < 0 ? 1 : -1);
  }

  // ---------------------------------------------------------------- 시작

  function load() {
    state.key = CFG.ALBUM_KEY || keyFromHash();
    if (!state.key) {
      paintMessage('🔗', '보관함 링크로 열어 주세요', '운영진이 나눠 준 보관함 링크(주소 끝에 #k=…)로 들어와야 보입니다.', false);
      return;
    }
    root().innerHTML = '<p class="loading">보관함을 여는 중…</p>';
    global.API.call('album.get', { key: state.key }, { anonymous: true }).then(function (data) {
      if (!data || !data.sessions || !data.sessions.length) {
        paintMessage('🗂', '보관함이 비어 있습니다', '운영진에게 문의해 주세요.', false);
        return;
      }
      state.data = data;
      state.session = 0;
      paint();
    }, function (err) {
      var code = err && err.code;
      if (code === 'FORBIDDEN') {
        paintMessage('🔒', '닫혔거나 잘못된 보관함 링크입니다', '운영진에게 새 링크를 받아 주세요.', false);
      } else if (code === 'NOT_FOUND') {
        paintMessage('🗂', '보관함 자료를 찾지 못했습니다', (err && err.message) || '운영진에게 문의해 주세요.', false);
      } else {
        paintMessage('📶', '보관함을 열지 못했습니다', (err && err.message) || '잠시 뒤 다시 시도해 주세요.', true);
      }
    });
  }

  function init() {
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKey);
    document.addEventListener('error', onImgError, true);
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd);
    global.addEventListener('hashchange', function () { if (keyFromHash() !== state.key) load(); });
    load();
  }

  global.Album = { teamTime: teamTime, ranks: ranks, tilt: tilt, safeColor: safeColor, esc: esc };

  document.addEventListener('DOMContentLoaded', init);
})(window);
