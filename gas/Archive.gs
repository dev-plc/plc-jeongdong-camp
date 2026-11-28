/**
 * ────────────────────────────────────────────────────────────────
 * Archive.gs · v27 · 2026-11-28
 * ────────────────────────────────────────────────────────────────
 * 변경 이력 (최근 5건 — 전체는 docs-dev/spec/DECISIONS.md · git log)
 *  v27   2026-11-28  캠프 보관함 — 링크 하나로 보는 폴라로이드 앨범(스냅샷·키·사진 대체 경로) (D-092)
 *
 * 버전: vN = GAS 배포 번호. vN.k = 서버는 vN 그대로 두고 앱·도구만 고친 k번째.
 * 🔴 이 파일을 고치면 맨 위 줄(이름·버전·날짜)과 이력을 함께 고친다 (CLAUDE.md).
 * ────────────────────────────────────────────────────────────────
 */
var VERSION_ARCHIVE = 'v27';   // 헤더의 버전과 같아야 한다. health 가 이 값을 알려 준다.

/**
 * Archive.gs — 캠프 보관함 (D-092)
 *
 * 운영자가 시트 메뉴로 **스냅샷**을 만들고, 참가자는 링크(`album.html#k=키`) 하나로 폴라로이드 앨범을 본다.
 *
 * 🔴 스냅샷에 싣는 것: 조(이름·색·대상·진행자 이름/역할·인원 **수**·코스·지점별 시각/점수),
 *    **승인된** 일지(작성자 이름·지점·글·시각·사진 ID·★), 지점 이름, 일정표.
 *    **싣지 않는 것: 연락처·조원 이름·회비·보험·나이.** 링크는 단톡방에 돌아간다(운영자 결정).
 * 🔴 키를 아는 사람은 누구나 본다. 끊으려면 메뉴 `보관함 링크 끊기` — 키가 지워지면 옛 링크는 닫힌다.
 * 🔴 `album.photo` 는 **스냅샷에 든 사진만** 읽는다. 아무 드라이브 파일이나 꺼내는 통로가 되면 안 된다.
 *
 * 스냅샷은 사진 폴더(`DRIVE_FOLDER_ID`)의 JSON 파일 하나다. 웹앱이 사진을 쓰는 폴더라
 * 배포 계정이 반드시 읽을 수 있다. 파일 ID 는 스크립트 속성 `ALBUM_FILE`, 키는 `ALBUM_KEY`.
 */

var ALBUM_FILE_NAME = '정동캠프 보관함 데이터.json';
/** 사진 대체 경로가 주는 크기. 이 밖의 값은 가까운 쪽으로. */
var ALBUM_PHOTO_SIZES = [800, 1600];
/** 썸네일을 못 받을 때 원본을 그대로 보내도 되는 상한(바이트). base64 로 1.33 배가 된다. */
var ALBUM_ORIGINAL_MAX = 3500000;
/** CacheService 한 값의 상한은 100KB — 그보다 작은 사진만 담아 둔다. */
var ALBUM_CACHE_MAX = 95000;

// ---------------------------------------------------------------- 메뉴

/** 메뉴: 보관함 링크 만들기·새로 고침. 키가 있으면 그대로 두고 스냅샷만 바꾼다. */
function buildAlbumLink() {
  var ui;
  try {
    ui = SpreadsheetApp.getUi();
  } catch (e) {
    throw new Error('이 기능은 시트 메뉴에서 실행해 주세요.');
  }

  var stats = albumSessionStats_();
  if (!stats.length) {
    ui.alert('보관함에 넣을 회차가 없습니다.\n승인된 탐험일지나 조가 있는 회차가 하나도 없습니다.');
    return null;
  }

  var list = stats.map(function (s, i) {
    return (i + 1) + ') ' + s.label + ' — 승인 일지 ' + s.journals + ' · 사진 ' + s.photos + ' · 조 ' + s.teams;
  }).join('\n');
  var res = ui.prompt('📸 보관함에 넣을 회차',
    list + '\n\n넣을 회차 번호를 쉼표로 적어 주세요 (예: 1,2).\n사전답사·리허설 회차는 빼는 것을 권합니다.',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return null;

  var picked = albumPickSessions_(res.getResponseText(), stats);
  if (picked === null) {
    ui.alert('회차 번호를 알아보지 못했습니다. 1~' + stats.length + ' 사이 번호를 쉼표로 적어 주세요.');
    return null;
  }
  if (!picked.length) return null;

  var snap = albumSnapshot_(picked);
  var fileId = albumSaveSnapshot_(snap);

  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('ALBUM_KEY');
  var isNew = !key;
  if (isNew) {
    key = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('ALBUM_KEY', key);
  }
  props.setProperty('ALBUM_FILE', fileId);
  logEvent_('album.build', 'ADMIN', picked.join(','), 'OK', albumCounts_(snap));

  var link = albumLink_(key);
  var c = albumCountsOf_(snap);
  ui.alert('📸 보관함 링크',
    (isNew ? '✅ 보관함 링크를 만들었습니다.' : '✅ 보관함 내용을 새로 고쳤습니다. 링크는 그대로입니다.') + '\n\n' +
    link + '\n\n' +
    '회차: ' + picked.join(', ') + '\n' +
    '승인 일지 ' + c.journals + ' · 사진 ' + c.photos + ' · 조 ' + c.teams + '\n\n' +
    '· 링크를 아는 사람은 누구나 봅니다(로그인 없음). 연락처·조원 명단은 들어가지 않습니다.\n' +
    '· 먼저 시크릿 창에서 열어 보고 단톡방에 공유하세요.\n' +
    '· 일지를 고치거나 더 승인했으면 이 메뉴를 다시 누르세요 — 링크는 그대로입니다.\n' +
    '· 링크를 닫으려면 "보관함 링크 끊기".',
    ui.ButtonSet.OK);
  return { key: key, link: link, sessions: picked, fileId: fileId, isNew: isNew };
}

/** 메뉴: 보관함 링크 끊기. 키를 지운다 — 옛 링크는 "닫힌 보관함" 이 된다. 스냅샷 파일은 둔다. */
function closeAlbumLink() {
  var ui = null;
  try { ui = SpreadsheetApp.getUi(); } catch (e) { /* 트리거·테스트 */ }
  var props = PropertiesService.getScriptProperties();
  var had = !!props.getProperty('ALBUM_KEY');
  if (ui && had) {
    var ans = ui.alert('보관함 링크 끊기',
      '돌린 보관함 링크가 모두 닫힙니다. 다시 만들면 새 링크가 생깁니다.\n끊을까요?', ui.ButtonSet.YES_NO);
    if (ans !== ui.Button.YES) return false;
  }
  props.deleteProperty('ALBUM_KEY');
  CacheService.getScriptCache().remove('album_snapshot');
  if (had) logEvent_('album.close', 'ADMIN', '', 'OK', '');
  if (ui) ui.alert(had ? '✅ 보관함 링크를 끊었습니다.' : '열려 있는 보관함 링크가 없습니다.');
  return had;
}

/** 앨범 주소. 키는 해시(#)에 둔다 — 서버 로그·Referer 에 남지 않는다. */
function albumLink_(key) {
  var base = str_(confStr_('APP_URL', 'https://jdcamp.plch.kr/'));
  if (!/\/$/.test(base)) base += '/';
  return base + 'album.html#k=' + key;
}

/**
 * 메뉴에 보여 줄 회차 목록 — 승인 일지나 조가 있는 회차만, Config 의 회차 순서대로.
 * @return {Array<{label:string, date:string, journals:number, photos:number, teams:number}>}
 */
function albumSessionStats_() {
  var by = {};
  sessions_().forEach(function (s) { by[s.label] = { label: s.label, date: s.date, journals: 0, photos: 0, teams: 0 }; });

  readTable_(SHEETS.JOURNAL).forEach(function (r) {
    var s = by[str_(r[COL.SESSION])];
    if (!s || str_(r['상태']) !== '승인') return;
    s.journals++;
    s.photos += journalPhotos_(r).filter(function (ph) { return ph.id; }).length;
  });
  readTable_(SHEETS.TEAMS).forEach(function (r) {
    var s = by[str_(r[COL.SESSION])];
    if (s && str_(r[COL.GROUP])) s.teams++;
  });

  return sessions_().map(function (s) { return by[s.label]; })
    .filter(function (s) { return s.journals > 0 || s.teams > 0; });
}

/**
 * "1, 3" → 회차 라벨 배열. 빈 입력은 [] (취소). 알아볼 수 없으면 null.
 */
function albumPickSessions_(text, stats) {
  var raw = str_(text);
  if (!raw) return [];
  var parts = raw.split(/[,\s]+/).filter(String);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    if (!/^\d+$/.test(parts[i])) return null;
    var n = parseInt(parts[i], 10);
    if (n < 1 || n > stats.length) return null;
    var label = stats[n - 1].label;
    if (out.indexOf(label) < 0) out.push(label);
  }
  // Config 의 회차 순서를 따른다(적은 순서가 아니라)
  return stats.map(function (s) { return s.label; }).filter(function (l) { return out.indexOf(l) >= 0; });
}

// ---------------------------------------------------------------- 스냅샷

/** 글에 적힌 휴대폰 번호는 가린다 — 링크가 단톡방에 돈다. */
function albumMaskPhones_(text) {
  return str_(text).replace(/01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/g, '(연락처 생략)');
}

/**
 * 고른 회차의 스냅샷. 🔴 명단에서는 **진행자 이름과 인원 수만** 나온다(`progressBoardData_`).
 * 연락처·조원 이름·회비 칸은 여기서 읽지 않는다.
 */
function albumSnapshot_(labels) {
  var want = {};
  labels.forEach(function (l) { want[l] = true; });

  var board = progressBoardData_();
  var colorByKey = {};
  readTable_(SHEETS.TEAMS).forEach(function (r) { colorByKey[rowTeamKey_(r)] = str_(r['색상']); });

  var cps = checkpoints_().map(function (c) {
    return { code: c.code, name: c.name, summary: c.summary };
  });

  var dateOf = {};
  sessions_().forEach(function (s) { dateOf[s.label] = s.date; });

  var timeline = {};
  labels.forEach(function (l) { timeline[l] = []; });
  readTable_(SHEETS.TIMELINE)
    .filter(function (r) { return want[str_(r[COL.SESSION])]; })
    .sort(function (a, b) { return (parseInt(a['순번'], 10) || 0) - (parseInt(b['순번'], 10) || 0); })
    .forEach(function (r) {
      timeline[str_(r[COL.SESSION])].push({
        start: toHm_(r['시작']), end: toHm_(r['종료']), title: str_(r['내용']), place: str_(r['장소'])
      });
    });

  var journals = {};
  labels.forEach(function (l) { journals[l] = []; });
  readTable_(SHEETS.JOURNAL)
    .filter(function (r) { return want[str_(r[COL.SESSION])] && str_(r['상태']) === '승인'; })
    .sort(function (a, b) { return toIso_(a['작성일시']).localeCompare(toIso_(b['작성일시'])); })
    .forEach(function (r) {
      var photos = journalPhotos_(r).filter(function (ph) { return ph.id; });
      var starred = awardedIds_(r, photos);
      journals[str_(r[COL.SESSION])].push({
        id: str_(r['일지ID']),
        group: str_(r[COL.GROUP]),
        author: displayName_(r['작성자명']),
        checkpoint: str_(r['지점코드']),
        text: albumMaskPhones_(r['내용']),
        createdAt: toIso_(r['작성일시']),
        photos: photos.map(function (ph) { return { id: ph.id, award: starred.indexOf(ph.id) >= 0 }; })
      });
    });

  var teams = {};
  labels.forEach(function (l) { teams[l] = []; });
  board.teams.forEach(function (t) {
    if (!want[t.session]) return;
    var cells = {};
    Object.keys(t.cells || {}).forEach(function (code) {
      var c = t.cells[code];
      cells[code] = { status: c.status, arrivedAt: c.arrivedAt, completedAt: c.completedAt };
      if (c.score !== null && c.score !== undefined && !isNaN(c.score)) cells[code].score = c.score;
    });
    teams[t.session].push({
      group: t.group,
      name: t.name,
      color: colorByKey[teamKey_(t.session, t.group)] || '',
      audience: t.audience || '',
      leaderName: t.leaderName,
      leaderRole: t.leaderRole,
      memberCount: t.memberCount,
      route: t.route,
      cells: cells
    });
  });

  return {
    v: 1,
    title: confStr_('CAMP_NAME', '정동, 신앙탐험대'),
    subtitle: confStr_('CAMP_SUBTITLE', 'PLC 성경적세계관 캠프'),
    generatedAt: nowIso_(),
    checkpoints: cps,
    sessions: labels.map(function (l) {
      return { label: l, date: dateOf[l] || '', timeline: timeline[l], teams: teams[l], journals: journals[l] };
    })
  };
}

function albumCountsOf_(snap) {
  var c = { journals: 0, photos: 0, teams: 0 };
  snap.sessions.forEach(function (s) {
    c.teams += s.teams.length;
    c.journals += s.journals.length;
    s.journals.forEach(function (j) { c.photos += j.photos.length; });
  });
  return c;
}

function albumCounts_(snap) {
  var c = albumCountsOf_(snap);
  return '일지 ' + c.journals + ' · 사진 ' + c.photos + ' · 조 ' + c.teams;
}

/** 스냅샷을 사진 폴더의 JSON 파일에 쓴다. 있던 파일이면 내용만 바꾼다(ID 유지). @return 파일 ID */
function albumSaveSnapshot_(snap) {
  var json = JSON.stringify(snap);
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('ALBUM_FILE');
  if (id) {
    try {
      var f = DriveApp.getFileById(id);
      if (!f.isTrashed()) {
        f.setContent(json);
        CacheService.getScriptCache().remove('album_snapshot');
        return id;
      }
    } catch (e) { /* 지워졌거나 못 읽음 → 새로 만든다 */ }
  }
  var file = getDriveFolder_().createFile(ALBUM_FILE_NAME, json, 'application/json');
  CacheService.getScriptCache().remove('album_snapshot');
  return file.getId();
}

// ---------------------------------------------------------------- 공개 액션

/** 키를 확인한다. 틀리면 FORBIDDEN — 같은 말로(닫힌 것과 틀린 것을 가르지 않는다). */
function albumCheckKey_(body, action) {
  var expected = PropertiesService.getScriptProperties().getProperty('ALBUM_KEY');
  var given = str_(body && body.key);
  if (!expected || !given || !safeEquals_(given, expected)) {
    logEvent_(action, 'ANON', '', 'FORBIDDEN', given ? given.slice(0, 4) + '…' : '(키 없음)');
    throw new AppError('FORBIDDEN', '닫혔거나 잘못된 보관함 링크입니다.\n운영진에게 새 링크를 받아 주세요.');
  }
}

/** 스냅샷 읽기. 작으면 캐시에 둔다(100KB 상한). */
function albumReadSnapshot_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('album_snapshot');
  if (hit) return JSON.parse(hit);

  var id = PropertiesService.getScriptProperties().getProperty('ALBUM_FILE');
  if (!id) throw new AppError('NOT_FOUND', '보관함 자료가 아직 없습니다. 운영진에게 문의해 주세요.');
  var text;
  try {
    text = DriveApp.getFileById(id).getBlob().getDataAsString();
  } catch (e) {
    throw new AppError('NOT_FOUND', '보관함 자료를 찾지 못했습니다. 운영진에게 문의해 주세요.');
  }
  if (text.length < ALBUM_CACHE_MAX) {
    try { cache.put('album_snapshot', text, 600); } catch (e) { /* 캐시 실패는 무시 */ }
  }
  return JSON.parse(text);
}

/** album.get {key} → 스냅샷 */
function albumGet_(body) {
  albumCheckKey_(body, 'album.get');
  return albumReadSnapshot_();
}

/**
 * album.photo {key, id, size} → {id, mime, dataBase64}
 * 드라이브 공유가 좁혀져 익명이 사진 링크를 못 열 때의 대체 경로다.
 * 🔴 스냅샷에 든 사진 ID 만 받는다.
 */
function albumPhoto_(body) {
  albumCheckKey_(body, 'album.photo');
  var id = str_(body.id);
  var snap = albumReadSnapshot_();
  var known = false;
  snap.sessions.forEach(function (s) {
    s.journals.forEach(function (j) {
      j.photos.forEach(function (ph) { if (ph.id === id) known = true; });
    });
  });
  if (!id || !known) throw new AppError('NOT_FOUND', '보관함에 없는 사진입니다.');

  var size = Number(body.size) > ALBUM_PHOTO_SIZES[0] ? ALBUM_PHOTO_SIZES[1] : ALBUM_PHOTO_SIZES[0];
  var cache = CacheService.getScriptCache();
  var ckey = 'album_ph_' + size + '_' + id;
  var hit = cache.get(ckey);
  if (hit) return JSON.parse(hit);

  var got = albumPhotoBytes_(id, size);
  var out = { id: id, mime: got.mime || 'image/jpeg', dataBase64: Utilities.base64Encode(got.bytes) };
  var text = JSON.stringify(out);
  if (text.length < ALBUM_CACHE_MAX) {
    try { cache.put(ckey, text, 21600); } catch (e) { /* 무시 */ }
  }
  return out;
}

/**
 * 사진 바이트. Drive API 썸네일(크기 조절)을 먼저, 안 되면 원본(상한 안에서).
 * 배포 계정의 토큰으로 읽는다 — 그 계정은 사진 폴더 주인이라 공유 설정과 상관없이 읽힌다.
 */
function albumPhotoBytes_(id, size) {
  var token = ScriptApp.getOAuthToken();
  var auth = { Authorization: 'Bearer ' + token };
  try {
    var meta = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) +
      '?fields=thumbnailLink&supportsAllDrives=true', { headers: auth, muteHttpExceptions: true });
    if (meta.getResponseCode() === 200) {
      var link = str_(JSON.parse(meta.getContentText()).thumbnailLink);
      if (link) {
        var url = link.replace(/=s\d+(-[a-z0-9-]*)?$/i, '') + '=s' + size;
        var img = UrlFetchApp.fetch(url, { headers: auth, muteHttpExceptions: true });
        if (img.getResponseCode() === 200) {
          var headers = img.getHeaders() || {};
          var mime = str_(headers['Content-Type'] || headers['content-type']).split(';')[0] || 'image/jpeg';
          if (/^image\//.test(mime)) return { mime: mime, bytes: img.getContent() };
        }
      }
    }
  } catch (e) { /* 원본으로 */ }

  var file;
  try {
    file = DriveApp.getFileById(id);
  } catch (e) {
    throw new AppError('NOT_FOUND', '사진을 찾을 수 없습니다.');
  }
  if (file.getSize() > ALBUM_ORIGINAL_MAX) throw new AppError('NOT_FOUND', '사진을 불러오지 못했습니다.');
  var blob = file.getBlob();
  return { mime: blob.getContentType() || 'image/jpeg', bytes: blob.getBytes() };
}

// 🔴 파일 끝 표시 (D-054) — **맨 마지막 줄로 둔다.** 이 줄까지 붙여넣어야 health 의 ends 에 버전이 뜬다.
var END_ARCHIVE = 'v27';
