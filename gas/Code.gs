/**
 * ────────────────────────────────────────────────────────────────
 * Code.gs · v27 · 2026-11-28
 * ────────────────────────────────────────────────────────────────
 * 변경 이력 (최근 5건 — 전체는 docs-dev/spec/DECISIONS.md · git log)
 *  v27   2026-11-28  보관함 공개 액션 album.get·album.photo · health 에 Archive.gs (D-092)
 *  v26   2026-11-10  지점 점수 스위치 SCORE_INPUT(끔·스태프·캠티·둘 다) · 캠티 기록 출처 · 진행자 역할(leaderRole) (D-090)
 *  v25   2026-11-07  다음 지점에 도착하면 머물던 지점은 완료(AUTO_COMPLETE_PREV) · 스태프 보드에 직전 지점 시각 (D-087)
 *  v25   2026-11-06  첫 기록 유지 — 같거나 앞선 상태면 손대지 않는다 · 완료 취소는 완료 시각을 지운다 (D-082)
 *  v24   2026-11-06  조원도 도착·완료(MEMBER_PROGRESS) · 낡은 화면은 앞으로만 · 쓴 뒤 다시 읽어 확인 (D-081·079)
 *
 * 버전: vN = GAS 배포 번호. vN.k = 서버는 vN 그대로 두고 앱·도구만 고친 k번째.
 *       — 는 버전 기록을 시작하기 전(v12 이전)의 변경.
 * 🔴 이 파일을 고치면 맨 위 줄(이름·버전·날짜)과 이력을 함께 고친다 (CLAUDE.md).
 * ────────────────────────────────────────────────────────────────
 */
var VERSION_CODE = 'v27';   // 헤더의 버전과 같아야 한다. health 가 이 값을 알려 준다.

/**
 * Code.gs — 웹앱 진입점 및 라우팅
 *
 * PLC 정동 가을캠프 · 신앙탐험대
 * 명세: docs-dev/spec/API.md
 *
 * 배포: 새 배포 → 웹 앱 → 실행 계정 "나" / 액세스 권한 "모든 사용자"
 *
 * CORS 주의: GAS 는 응답 헤더를 지정할 수 없어 preflight 를 통과시킬 수 없다.
 * 프론트는 반드시 Content-Type: text/plain 으로 POST 해야 한다(단순 요청 → preflight 없음).
 */

// ---------------------------------------------------------------- 진입점

function doGet(e) {
  var params = (e && e.parameter) || {};
  __reqStart = Date.now();
  try {
    if (params.action === 'bootstrap' || !params.action) {
      return jsonOk_(bootstrap_());
    }
    if (params.action === 'health') {
      var versions = fileVersions_();
      var ends = fileEnds_();
      return jsonOk_({ ok: true, serverTime: nowIso_(), versions: versions, ends: ends,
                       problems: fileProblems_(versions, ends) });
    }
    throw new AppError('BAD_REQUEST', 'GET 으로는 지원하지 않는 액션입니다: ' + params.action);
  } catch (err) {
    return jsonErr_(err);
  }
}

function doPost(e) {
  var body;
  __reqStart = Date.now();
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (parseErr) {
    return jsonErr_(new AppError('BAD_REQUEST', '요청 형식이 올바르지 않습니다.'));
  }
  try {
    return jsonOk_(route_(str_(body.action), body));
  } catch (err) {
    return jsonErr_(err);
  }
}

/**
 * 붙여넣은 `.gs` 파일들의 버전 (D-049).
 *
 * 🔴 **파일 하나를 빠뜨리고 배포하는 일을 잡으려고 둔다.** v13 은 `Sheets.gs` 가 빠진 채
 * 나갔고, 공지 삭제만 `deleteRow_ is not defined` 로 터질 뻔했다 — 나머지는 멀쩡해서
 * 늦게 발견되는 종류다. 배포 뒤 `?action=health` 를 열면 파일마다 버전이 보인다.
 *
 * 값이 `null` 이면 그 파일은 **버전 표시가 생기기 전의 옛 파일**이다. 다시 붙여넣는다.
 * `typeof` 로 묻는 이유: 옛 파일에는 상수 자체가 없어 그냥 읽으면 여기서 터진다.
 */
function fileVersions_() {
  return {
    'Archive.gs':    typeof VERSION_ARCHIVE    !== 'undefined' ? VERSION_ARCHIVE    : null,
    'Auth.gs':       typeof VERSION_AUTH       !== 'undefined' ? VERSION_AUTH       : null,
    'Code.gs':       typeof VERSION_CODE       !== 'undefined' ? VERSION_CODE       : null,
    'Journal.gs':    typeof VERSION_JOURNAL    !== 'undefined' ? VERSION_JOURNAL    : null,
    'MasterSync.gs': typeof VERSION_MASTERSYNC !== 'undefined' ? VERSION_MASTERSYNC : null,
    'Mirror.gs':     typeof VERSION_MIRROR     !== 'undefined' ? VERSION_MIRROR     : null,
    'Setup.gs':      typeof VERSION_SETUP      !== 'undefined' ? VERSION_SETUP      : null,
    'Sheets.gs':     typeof VERSION_SHEETS     !== 'undefined' ? VERSION_SHEETS     : null
  };
}

/**
 * 파일마다 **맨 마지막 줄**의 끝 표시(`var END_X = 'vN'`) (D-054).
 *
 * 🔴 v16 때 `Setup.gs` 가 **함수 경계에서** 잘려 붙었다. GitHub 코드 화면에서 전체 선택하면
 * 긴 파일은 보이는 부분만 복사된다. 문법이 멀쩡해 저장·배포가 되고, 버전 상수는 맨 위라
 * `versions` 도 v16 이었다 — 끝에 있던 `onOpen` 만 빠져 시트 메뉴가 사라졌다.
 * 끝 표시가 없으면(null) 그 파일은 끝까지 안 붙은 것이다.
 */
function fileEnds_() {
  return {
    'Archive.gs':    typeof END_ARCHIVE    !== 'undefined' ? END_ARCHIVE    : null,
    'Auth.gs':       typeof END_AUTH       !== 'undefined' ? END_AUTH       : null,
    'Code.gs':       typeof END_CODE       !== 'undefined' ? END_CODE       : null,
    'Journal.gs':    typeof END_JOURNAL    !== 'undefined' ? END_JOURNAL    : null,
    'MasterSync.gs': typeof END_MASTERSYNC !== 'undefined' ? END_MASTERSYNC : null,
    'Mirror.gs':     typeof END_MIRROR     !== 'undefined' ? END_MIRROR     : null,
    'Setup.gs':      typeof END_SETUP      !== 'undefined' ? END_SETUP      : null,
    'Sheets.gs':     typeof END_SHEETS     !== 'undefined' ? END_SHEETS     : null
  };
}

/**
 * 배포 확인에서 볼 것. **비어 있으면** 여덟 파일이 모두 끝까지, 같은 버전으로 붙었다.
 * 사람이 JSON 을 대조하지 않아도 되게 문장으로 준다.
 */
function fileProblems_(versions, ends) {
  var out = [];
  Object.keys(versions).forEach(function (f) {
    var v = versions[f], e = ends[f];
    if (v === null) {
      out.push(f + ': 버전 표시가 없습니다 — 빠졌거나 옛 파일입니다. Raw 에서 다시 붙여넣으세요');
    } else if (e === null) {
      out.push(f + ': 끝이 잘렸습니다(파일 끝 표시 없음) — Raw 에서 다시 붙여넣으세요');
    } else if (e !== v) {
      out.push(f + ': 앞(' + v + ')과 끝(' + e + ')의 버전이 다릅니다 — 섞여 붙었습니다. 다시 붙여넣으세요');
    }
  });
  return out;
}

// ---------------------------------------------------------------- 라우팅

function route_(action, body) {
  switch (action) {
    // ---- 공개
    case 'bootstrap':      return bootstrap_();
    case 'auth.login':     return login_(body);
    case 'admin.login':    return adminLogin_(body);
    // 보관함(D-092) — 로그인 없이 **키**로. 키는 메뉴가 만들고 끊는다(Archive.gs)
    case 'album.get':      return albumGet_(body);
    case 'album.photo':    return albumPhoto_(body);

    // ---- 참가자
    case 'me':             return meHandler_(body);
    case 'progress.list':  return progressList_(requireUser_(body));
    case 'progress.set':   return progressSet_(requireUser_(body), body);
    case 'journal.list':   return journalList_(requireUser_(body), body);
    case 'journal.create': return journalCreate_(requireUser_(body), body);
    case 'journal.update': return journalUpdate_(requireUser_(body), body);
    case 'journal.delete': return journalDelete_(requireUser_(body), body);
    case 'fee.status':     return feeStatus_(requireUser_(body));
    case 'station.board':  return stationBoard_(requireUser_(body));
    case 'station.set':    return stationSet_(requireUser_(body), body);
    case 'ops.board':      return opsBoard_(requireUser_(body));

    // ---- 관리자
    case 'admin.journal.pending': return journalPending_(requireAdmin_(body));
    case 'admin.journal.list':    return journalAll_(requireAdmin_(body));
    case 'admin.journal.review':  return journalReview_(requireAdmin_(body), body);
    case 'admin.journal.update':  return journalUpdate_(requireAdmin_(body), body);
    case 'admin.journal.delete':  return journalDelete_(requireAdmin_(body), body);
    case 'admin.journal.reviewBatch': return journalReviewBatch_(requireAdmin_(body), body);
    case 'admin.journal.award':   return journalAward_(requireAdmin_(body), body);
    case 'admin.notice.list':     return noticeAll_(requireAdmin_(body));
    case 'admin.notice.save':     return noticeSave_(requireAdmin_(body), body);
    case 'admin.notice.delete':   return noticeDelete_(requireAdmin_(body), body);
    case 'admin.progress.board':  return progressBoard_(requireAdmin_(body));
    case 'admin.progress.set':    return adminProgressSet_(requireAdmin_(body), body);
    case 'admin.fee.board':       return feeBoard_(requireAdmin_(body));
    case 'admin.config.set':      return configSet_(requireAdmin_(body), body);

    default:
      throw new AppError('BAD_REQUEST', '알 수 없는 요청입니다: ' + action);
  }
}

// ---------------------------------------------------------------- 응답
//
// 🔴 응답에 **서버가 실제로 쓴 시간(ms)** 을 싣는다.
//
// 실측(D-030)은 브라우저에서 잰 왕복 시간뿐이라, 30초가 걸렸을 때 서버가 30초를 쓴
// 것인지 대기열에서 기다린 것인지 **구분할 방법이 없었다.** 둘은 고치는 곳이 다르다.
// 값 하나를 얹는 비용으로 그 구분이 생긴다.

var __reqStart = 0;

/** 이 실행이 시작된 뒤 지난 시간(ms). 진입점 밖에서 불리면 null. */
function elapsedMs_() {
  return __reqStart ? (Date.now() - __reqStart) : null;
}

function jsonOk_(data) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, data: data, ms: elapsedMs_() }))
    .setMimeType(ContentService.MimeType.JSON);
}

function jsonErr_(err) {
  var code = (err && err.code) || 'SERVER_ERROR';
  var message = (err && err.message) || '알 수 없는 오류가 발생했습니다.';
  if (code === 'SERVER_ERROR') console.error(err && err.stack ? err.stack : err);
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: false, error: { code: code, message: message }, ms: elapsedMs_()
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- bootstrap

/**
 * 앱 초기 로딩용 공개 데이터. 개인정보는 포함하지 않는다.
 *
 * 가장 자주 불리는 요청이면서 시트 4개(Checkpoints·Notices·Timeline·Config)를 읽는다.
 * 개인정보가 없어 사용자별로 다를 것이 없으므로 **요청 간 5분 캐시**를 둔다.
 * `serverTime` 만 캐시 밖에서 매번 새로 채운다 — 캐시된 시각을 내려보내면 안 된다.
 *
 * 공지·타임라인을 고친 뒤 즉시 반영하려면 메뉴 → "설정 캐시 비우기".
 * `admin.config.set` 은 이 캐시도 함께 비운다(clearConfigCache).
 */
function bootstrap_() {
  var cached = cacheGet_('bootstrap_v1');
  if (cached) {
    cached.serverTime = nowIso_();
    return cached;
  }

  var data = {
    config: publicConfig_(),
    labels: labels_(),
    sessions: sessions_(),
    checkpoints: checkpoints_(),
    notices: activeNotices_(),
    timeline: timeline_(),
    serverTime: nowIso_()
  };
  cachePut_('bootstrap_v1', data, 300);
  return data;
}

/**
 * 화면에 쓰는 항목 이름을 마스터시트 헤더 그대로 내려보낸다.
 * 행정팀이 시트에서 부르는 이름과 앱에서 보는 이름을 일치시키기 위해서다.
 * 헤더를 바꾸면(= Sheets.gs 의 COL 을 고치면) 앱 문구도 자동으로 따라간다.
 */
function labels_() {
  // 별칭이 걸린 열은 **시트에 실제로 적힌 이름**을 내려보낸다.
  // 명단에 '핸드폰' 이라 적혀 있으면 화면에도 '핸드폰' 이라고 떠야
  // 행정팀과 참가자가 같은 말을 쓰게 된다.
  var h = function (canonical) { return actualHeader_(SHEETS.PARTICIPANTS, canonical); };
  return {
    audience: COL.AUDIENCE,
    session: COL.SESSION,
    name: COL.NAME,
    gender: COL.GENDER,
    age: h(COL.AGE),
    phone: h(COL.PHONE),
    feeAmount: COL.FEE_AMOUNT,
    feeStatus: COL.FEE_STATUS,
    group: COL.GROUP,
    role: COL.ROLE,
    insurance: COL.INSURANCE,
    course: COL.COURSE,
    note: COL.NOTE
  };
}

/** Config 중 프론트에 내려도 되는 값만 화이트리스트로 추린다. */
function publicConfig_() {
  return {
    CAMP_NAME: confStr_('CAMP_NAME', '정동, 신앙탐험대'),
    CAMP_SUBTITLE: confStr_('CAMP_SUBTITLE', 'PLC 성경적세계관 캠프'),
    GALLERY_SCOPE: confStr_('GALLERY_SCOPE', 'ALL').toUpperCase(),
    JOURNAL_REQUIRE_APPROVAL: confBool_('JOURNAL_REQUIRE_APPROVAL', true),
    JOURNAL_OPEN: confBool_('JOURNAL_OPEN', true),
    PROGRESS_OPEN: confBool_('PROGRESS_OPEN', true),
    // 조원도 우리 조 도착·완료를 기록한다 (D-081). 앱은 이 키가 true 일 때만 조원에게 버튼을 그린다 —
    // 옛 서버는 키가 없으므로 앱이 먼저 나가도 조원이 "조장만" 오류를 보지 않는다.
    MEMBER_PROGRESS: confBool_('MEMBER_PROGRESS', true),
    // 다음 지점에 도착하면 머물던 지점을 완료로 (D-087). 앱은 true 일 때만 화면에서 미리 바꾼다 — 옛 서버엔 키가 없다.
    AUTO_COMPLETE_PREV: confBool_('AUTO_COMPLETE_PREV', true),
    // 지점 점수를 누가 넣나 (D-090) — OFF·STAFF·CAMTI·BOTH. 앱은 OFF 가 아닐 때만 점수를 그린다(옛 서버엔 키가 없다).
    SCORE_INPUT: scoreInput_(),
    SHOW_FEE: confBool_('SHOW_FEE', true),
    PHOTO_MAX_COUNT: photoMaxCount_(),   // 일지 한 편의 사진 수 (D-064)
    NOTICE_TICKER: confStr_('NOTICE_TICKER', '')
  };
}

/**
 * 지점 점수(0~100)를 누가 넣나 (D-090). 기획이 정해지기 전이라 **기본은 끔**이다.
 *   OFF   — 아무도. 앱은 점수 칸·표시를 그리지 않는다(D-056 과 같다)
 *   STAFF — 거점 스태프 "내 지점"
 *   CAMTI — 역할 '캠티' 인 진행자가 자기 조 코스에서 (조장이 진행하는 회차엔 캠티가 없다)
 *   BOTH  — 둘 다. 스태프 점수가 우선(writeProgress_)
 * 모르는 값은 OFF — 오타로 켜지지 않게.
 */
function scoreInput_() {
  var v = confStr_('SCORE_INPUT', 'OFF').toUpperCase();
  return ['STAFF', 'CAMTI', 'BOTH'].indexOf(v) >= 0 ? v : 'OFF';
}

function checkpoints_() {
  return readTable_(SHEETS.CHECKPOINTS)
    .filter(function (r) { return str_(r['지점코드']); })
    .sort(function (a, b) { return (parseInt(a['기본순번'], 10) || 0) - (parseInt(b['기본순번'], 10) || 0); })
    .map(function (r) {
      return {
        code: str_(r['지점코드']),
        order: parseInt(r['기본순번'], 10) || 0,
        name: str_(r['지점명']),
        address: str_(r['주소']),
        lat: parseFloat(r['위도']) || null,
        lng: parseFloat(r['경도']) || null,
        stayMinutes: parseInt(r['체류시간분'], 10) || null,
        summary: str_(r['한줄소개']),
        description: str_(r['현장설명']),
        mission: str_(r['미션']),
        quizUrl: str_(r['퀴즈URL']),
        photoUrl: str_(r['사진URL']),
        openHours: str_(r['운영시간'])
      };
    });
}

function activeNotices_() {
  var now = new Date();
  return readTable_(SHEETS.NOTICES)
    .filter(function (r) {
      if (!str_(r['제목']) && !str_(r['내용'])) return false;
      var from = r['게시일시'] ? new Date(toIso_(r['게시일시'])) : null;
      var to = r['종료일시'] ? new Date(toIso_(r['종료일시'])) : null;
      if (from && !isNaN(from) && from > now) return false;
      if (to && !isNaN(to) && to < now) return false;
      return true;
    })
    .map(function (r) {
      return {
        id: str_(r['공지ID']),
        target: str_(r['대상']) || '전체',
        title: str_(r['제목']),
        body: str_(r['내용']),
        pinned: bool_(r['고정']),
        publishedAt: toIso_(r['게시일시'])
      };
    })
    .sort(function (a, b) {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.publishedAt.localeCompare(a.publishedAt);
    });
}

// ---------------------------------------------------------------- 공지 관리 (D-048)
//
// `activeNotices_` 는 **지금 보이는 것만** 준다. 운영콘솔은 예약·종료된 것까지 봐야
// 고치고 지울 수 있다 — `journalPending_` 과 `journalAll_` 의 관계와 같다 (D-046).

/** 공지 하나를 앱이 쓰는 모양으로. `activeNotices_` 와 같은 칸을 쓴다. */
function serializeNotice_(r, now) {
  var from = r['게시일시'] ? new Date(toIso_(r['게시일시'])) : null;
  var to = r['종료일시'] ? new Date(toIso_(r['종료일시'])) : null;

  // 상태는 **서버가 정한다.** 화면이 날짜를 다시 해석하면 둘이 어긋난다.
  var status = '게시중';
  if (from && !isNaN(from) && from > now) status = '예약';
  else if (to && !isNaN(to) && to < now) status = '종료';

  return {
    id: str_(r['공지ID']),
    target: str_(r['대상']) || '전체',
    title: str_(r['제목']),
    body: str_(r['내용']),
    pinned: bool_(r['고정']),
    publishedAt: toIso_(r['게시일시']),
    endsAt: toIso_(r['종료일시']),
    status: status
  };
}

/** 앱에서 고를 수 있는 대상. 시트 드롭다운(`applyValidation_`)과 **같은 목록**이다. */
function noticeTargets_() {
  return ['전체'].concat(ENUM.AUDIENCE).concat(sessionLabels_());
}

function noticeAll_(ctx) {
  var now = new Date();
  var items = readTable_(SHEETS.NOTICES)
    .filter(function (r) { return str_(r['제목']) || str_(r['내용']); })
    .map(function (r) { return serializeNotice_(r, now); })
    .sort(function (a, b) {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.publishedAt.localeCompare(a.publishedAt);
    });
  return { items: items, total: items.length, targets: noticeTargets_() };
}

/** `id` 가 없으면 새로 만들고, 있으면 고친다. */
function noticeSave_(ctx, body) {
  var title = str_(body.title);
  var text = str_(body.body);
  // 제목도 내용도 없으면 `activeNotices_` 가 걸러 버려 **보이지 않는 유령 행**이 된다.
  if (!title && !text) throw new AppError('BAD_REQUEST', '제목이나 내용 중 하나는 있어야 합니다.');

  var target = str_(body.target) || '전체';
  if (noticeTargets_().indexOf(target) < 0) {
    throw new AppError('BAD_REQUEST', '대상이 올바르지 않습니다: ' + target);
  }

  var id = str_(body.id);
  var patch = {
    '대상': target,
    '제목': title,
    '내용': text,
    '고정': body.pinned ? 'TRUE' : 'FALSE'
  };
  // 🔴 `종료일시` 는 **보냈을 때만** 건드린다. 안 보낸 키를 덮어쓰지 않는 규칙 그대로다
  //    (D-037). 빈 문자열은 "무기한으로 되돌린다" 는 뜻이라 그대로 넣는다.
  if (body.endsAt !== undefined) {
    patch['종료일시'] = str_(body.endsAt) ? new Date(str_(body.endsAt)) : '';
  }

  var saved = withLock_(function () {
    if (id) {
      var row = null;
      readTable_(SHEETS.NOTICES).forEach(function (r) { if (str_(r['공지ID']) === id) row = r; });
      if (!row) throw new AppError('NOT_FOUND', '해당 공지를 찾을 수 없습니다.');
      // `게시일시` 는 패치에 없다 → 시트에 넣어 둔 예약 시각이 그대로 남는다.
      updateRow_(SHEETS.NOTICES, row.__row, patch);
      logEvent_('admin.notice.save', 'ADMIN', id, 'UPDATE', title);
    } else {
      id = nextId_(SHEETS.NOTICES, '공지ID', 'N', 3);
      patch['공지ID'] = id;
      patch['게시일시'] = nowStamp_();      // 만들면 바로 게시다. 예약은 시트에서.
      appendRow_(SHEETS.NOTICES, patch);
      logEvent_('admin.notice.save', 'ADMIN', id, 'CREATE', title);
    }
    // 🔴 `bootstrap_` 은 300초 캐시다. 이걸 안 비우면 **낡은 사본을 밀어 버린다** —
    //    테스트가 빈 공지 목록이 나가는 것을 잡았다 (D-047 과 같은 실수).
    clearConfigCache();
    var out = null;
    readTable_(SHEETS.NOTICES).forEach(function (r) { if (str_(r['공지ID']) === id) out = r; });
    return serializeNotice_(out, new Date());
  });

  // 🔴 공지는 bootstrap 에 실려 간다. 안 밀면 참가자 화면은 최대 26시간 옛 공지를
  //    본다 (D-047). 락 **밖**이다 (D-044).
  mirrorPush();
  return saved;
}

function noticeDelete_(ctx, body) {
  var id = str_(body.id);
  if (!id) throw new AppError('BAD_REQUEST', '공지를 지정해 주세요.');

  var out = withLock_(function () {
    var row = null;
    readTable_(SHEETS.NOTICES).forEach(function (r) { if (str_(r['공지ID']) === id) row = r; });
    if (!row) throw new AppError('NOT_FOUND', '해당 공지를 찾을 수 없습니다.');
    // 일지와 달리 소프트 삭제가 아니다 — `Notices` 에는 `상태` 칸이 없고,
    // 잘못 올린 공지가 흔적으로 남을 이유도 없다.
    deleteRow_(SHEETS.NOTICES, row.__row);
    clearConfigCache();        // 낡은 bootstrap 을 밀지 않는다 (D-047)
    logEvent_('admin.notice.delete', 'ADMIN', id, 'OK', str_(row['제목']));
    return { id: id };
  });

  mirrorPush();          // 락 밖 (D-047)
  return out;
}

/** 참여 일자별 타임라인. { '10/31(토)': [...], '11/07(토)': [...] } */
function timeline_() {
  var out = {};
  // 비활성 회차는 앱 입장에서 없는 회차다. 일정표도 내려보내지 않는다 (D-031).
  activeSessionLabels_().forEach(function (label) { out[label] = []; });

  readTable_(SHEETS.TIMELINE)
    .filter(function (r) { return out.hasOwnProperty(str_(r[COL.SESSION])); })
    .sort(function (a, b) { return (parseInt(a['순번'], 10) || 0) - (parseInt(b['순번'], 10) || 0); })
    .forEach(function (r) {
      out[str_(r[COL.SESSION])].push({
        order: parseInt(r['순번'], 10) || 0,
        start: toHm_(r['시작']),
        end: toHm_(r['종료']),
        title: str_(r['내용']),
        place: str_(r['장소']),
        note: str_(r['비고'])
      });
    });
  return out;
}

// ---------------------------------------------------------------- me

function meHandler_(body) {
  var ctx = requireUser_(body);
  if (ctx.isAdmin) return { participant: null, team: null, isLeader: true, isAdmin: true, members: [] };
  var me = buildMe_(ctx.row);
  me.isAdmin = false;
  // 캠프 모드 전에 로그인해 둔 사람은 옛 토큰이라 사본(`camp_me`)이 못 찾는다 — 사본 토큰을 건네
  // 앱이 바꿔 들게 한다 (D-068). 사본의 me 모양(D-055)은 그대로다: 이 칸은 GAS 응답에만 붙는다.
  if (inPeopleMirror_(ctx.row)) {
    var camp = campToken_(ctx.pid).token;
    if (body.token !== camp && body.token !== campToken_(ctx.pid, 1).token) me.campToken = camp;
  }
  return me;
}

// ---------------------------------------------------------------- 진행 (조 단위, 조장 기록)

function progressList_(ctx) {
  if (ctx.isAdmin) throw new AppError('BAD_REQUEST', '관리자는 admin.progress.board 를 사용하세요.');
  if (!ctx.group) {
    throw new AppError('NOT_FOUND', (ctx.mode === 'station' || ctx.mode === 'ops')
      ? '스태프·교역자는 코스 대신 "내 지점"·"진행" 화면을 씁니다.'
      : '배정된 조가 없습니다. 운영진에게 문의해 주세요.');
  }
  return progressListFor_(ctx.session, ctx.group, ctx.row);
}

/**
 * 한 조의 코스 순서대로 진행. 조장 화면·사본 푸시·지점 기록이 같이 쓴다.
 * fallbackRow 는 조원 중 누구도 코스가 비어 있을 때 쓰는 본인 행(조장 화면)이다.
 */
function progressListFor_(session, group, fallbackRow) {
  var members = teamMembers_(session, group);
  var route = routeFor_(courseNameOf_(members, fallbackRow));
  var key = teamKey_(session, group);

  var byCp = {};
  readTable_(SHEETS.PROGRESS).forEach(function (r) {
    if (rowTeamKey_(r) === key) byCp[str_(r['지점코드'])] = r;
  });

  return route.map(function (code, i) {
    var r = byCp[code];
    return {
      checkpoint: code,
      visitOrder: i + 1,
      status: r ? (str_(r['상태']) || '대기') : '대기',
      arrivedAt: r ? toIso_(r['도착시각']) : '',
      completedAt: r ? toIso_(r['완료시각']) : '',
      score: r && r['퀴즈점수'] !== '' ? Number(r['퀴즈점수']) : null,
      // 점수를 넣은 쪽 (D-052). 조장 화면은 '스태프' 면 칸을 잠근다.
      // 🔴 사본(progress_cache)에는 이 열이 없다 — Supabase 스키마를 건드리지 않으려고.
      scoreSource: r ? str_(r['점수출처']) : '',
      memo: r ? str_(r['메모']) : ''
    };
  });
}

/**
 * 한 건의 변경을 검증해 정규화한다. **배치의 한 항목**도 이걸 거친다.
 *
 * 🔴 한 건이라도 걸리면 배치 전체를 거절한다(호출부에서 던진다). 일부만 들어가면
 * 화면과 시트가 어긋나고, 그걸 되돌릴 방법이 없다.
 *
 * statusOptional — 스태프·관리자는 **점수만** 고칠 수 있다(상태는 그대로).
 */
function normalizeProgressItem_(item, statusOptional) {
  var status = str_(item.status);
  if (status || !statusOptional) {
    if (ENUM.PROGRESS.indexOf(status) < 0) {
      throw new AppError('BAD_REQUEST', '상태는 대기/도착/완료 중 하나여야 합니다.');
    }
  }
  var code = statusOptional && item.checkpoint === undefined ? '' : normalizeCheckpoint_(item.checkpoint);
  if (!code && !statusOptional) throw new AppError('BAD_REQUEST', '지점을 선택해 주세요.');

  // 🔴 **안 보냄 ≠ 비우기** (D-039).
  //
  // 앱은 상태만 보내고, JSON 은 값이 undefined 인 키를 싣지 않는다. 예전 코드는
  // 안 보낸 경우에도 퀴즈점수·메모를 '' 로 덮어, 조장이 상태를 누를 때마다
  // 운영진이 시트에 적어 둔 값이 지워졌다. 키가 없으면 손대지 않는다.
  var hasScore = item.score !== undefined;
  var hasMemo = item.memo !== undefined;

  var score = '';
  if (hasScore && item.score !== null && item.score !== '') {
    var n = Number(item.score);
    if (isNaN(n) || n < 0 || n > 100) throw new AppError('BAD_REQUEST', '점수는 0~100 사이여야 합니다.');
    score = n;
  }
  if (!status && !hasScore && !hasMemo) throw new AppError('BAD_REQUEST', '바꿀 내용이 없습니다.');
  return { code: code, status: status, hasScore: hasScore, score: score,
           hasMemo: hasMemo, memo: str_(item.memo) };
}

/**
 * 진행 행을 쓴다 — 조장·스태프·관리자가 **같은 규칙**으로 (D-052).
 * entries: [{ session, group, code, status?, hasScore, score, hasMemo, memo }]
 * actor:   '조장' | '캠티' | '조원' | '스태프' | '관리자' — 점수를 넣으면 `점수출처` 에 남는다.
 *
 * 🔴 **스태프 점수가 우선이다.** 조장이 스태프가 넣은 점수를 바꾸려 하면 **점수만** 무시하고
 *    상태는 기록한다. 거절(throw)하면 같은 배치로 보낸 도착·완료까지 날아간다 — 배치는
 *    전부 아니면 전무다(D-045). 무시한 지점코드를 돌려주고, 응답 목록의 점수·출처로
 *    앱이 칸을 잠근다.
 *
 * 락은 **행의 읽고-고치고-쓰기만** 잡는다. 목록·사본은 호출부가 락 밖에서 한다 (D-044).
 */
function writeProgress_(actor, pid, entries, T) {
  var t0 = Date.now();
  var ignored = [];

  withLock_(function () {
    var tLock = Date.now();
    T.lock = tLock - t0;

    // 🔴 `점수출처` 열이 없으면 updateRow_ 가 **조용히 버린다** → 스태프 우선이 깨진다.
    //    배포 뒤 `초기 세팅 실행` 을 안 돌린 상태다. 점수 쓰기만 막고 알린다.
    if (!headerIndex_(SHEETS.PROGRESS)['점수출처'] &&
        entries.some(function (e) { return e.hasScore; })) {
      throw new AppError('SERVER_ERROR',
        'Progress 탭에 "점수출처" 열이 없습니다. 운영진이 메뉴 "초기 세팅 실행" 을 다시 실행해야 합니다.');
    }

    var rows = readTable_(SHEETS.PROGRESS);
    var existingByKey = {};
    rows.forEach(function (r) {
      existingByKey[rowTeamKey_(r) + '#' + str_(r['지점코드'])] = r;
    });
    // 🔴 번호는 **이미 읽은 행에서** 한 번만 구한다.
    //    `nextId_` 는 시트를 다시 읽고, `appendRow_` 가 캐시를 비우므로,
    //    루프 안에서 부르면 새 행마다 **락을 쥔 채** 전량 재읽기가 생긴다 (D-044).
    var seq = maxIdNumber_(rows, '기록ID', 'PR');
    T.read = Date.now() - tLock;

    var tWrite = Date.now();
    var now = nowStamp_();

    entries.forEach(function (e) {
      var existing = existingByKey[teamKey_(e.session, e.group) + '#' + e.code];

      // 🔴 **첫 기록 유지** (D-081·082). 여럿이 누르므로, 이미 **같거나 앞선** 상태면 그 행을 건드리지 않는다 —
      //    뒤에 누른 사람이 기록자·수정일시를 덮지 않고, 오래 켜 둔 폰의 "도착했어요" 가 완료를 내리지도 않는다.
      //    되돌리는 것은 확인 창을 거친 취소(undo:true)뿐이다. 키가 없으면(옛 앱) 앞으로만으로 친다 — 기록이 안전한 쪽.
      if (e.status && e.forwardOnly && existing &&
          ENUM.PROGRESS.indexOf(str_(existing['상태']) || '대기') >= ENUM.PROGRESS.indexOf(e.status)) {
        e.held = true;
        if (!e.hasScore && !e.hasMemo) return;
      }

      // `updateRow_` 는 현재 행을 먼저 읽고 patch 에 있는 키만 덮어쓴다.
      // 그래서 **키를 빼면 기존 값이 그대로 남는다.**
      var patch = { '기록자ID': pid, '수정일시': now };
      if (e.status && !e.held) {
        patch['상태'] = e.status;
        // 앞으로 갈 때는 최초 시각만 남긴다. **취소로 뒤로 가면 그 단계의 시각을 지운다** (D-082) —
        // 완료 취소 뒤 다시 완료하면 새 시각이 들어간다(예전엔 지운 완료의 옛 시각이 되살아났다).
        if (e.status === '도착' || e.status === '완료') {
          if (!existing || !str_(existing['도착시각'])) patch['도착시각'] = now;
        }
        if (e.status === '완료') {
          if (!existing || !str_(existing['완료시각'])) patch['완료시각'] = now;
        }
        if (e.status === '도착' && existing && str_(existing['완료시각'])) {
          patch['완료시각'] = '';
        }
        if (e.status === '대기') {
          patch['도착시각'] = '';
          patch['완료시각'] = '';
        }
      }
      if (e.hasScore) {
        if ((actor === '조장' || actor === '조원' || actor === '캠티') && existing && str_(existing['점수출처']) === '스태프') {
          ignored.push(e.code);
        } else {
          patch['퀴즈점수'] = e.score;
          patch['점수출처'] = e.score === '' ? '' : actor;
        }
      }
      if (e.hasMemo) patch['메모'] = e.memo;

      if (existing) {
        updateRow_(SHEETS.PROGRESS, existing.__row, patch);
      } else {
        if (!patch['상태']) patch['상태'] = '대기';     // 점수만 먼저 들어온 지점
        patch['기록ID'] = padId_('PR', ++seq, 4);
        patch[COL.SESSION] = e.session;
        patch[COL.GROUP] = e.group;
        patch['지점코드'] = e.code;
        appendRow_(SHEETS.PROGRESS, patch);
      }
    });

    // 🔴 **다음 지점에 도착하면 머물던 지점은 완료** (D-087, 운영자 요청 11/07).
    //    한 조는 한 곳에만 있다 — 새 지점에 '도착' 이 실제로 들어가면(그대로 둔 것·취소는 빼고), 그 조의
    //    다른 '도착' 지점은 떠난 것이다. 완료를 안 누르고 이동해 "도착" 으로 남던 칸을 닫는다.
    //    완료 시각은 지금(다음 지점 도착 시각) — 그 지점 체류에 이동 시간이 섞인다. 코스 순서가 아니라
    //    **상태로** 찾는다: 순서를 바꿔 가도 맞고, 아직 안 간(대기) 지점은 건드리지 않는다.
    //    같은 묶음에 그 지점이 따로 와 있으면 그쪽을 따른다. 콘솔 정정(adminProgressSet_)은 cascade 를 켜지 않는다.
    var closed = {};                       // 한 묶음에 도착이 둘이어도 같은 행을 두 번 닫지 않는다
    entries.forEach(function (e) {
      if (!e.cascade || e.held || e.status !== '도착') return;
      var tk = teamKey_(e.session, e.group);
      var inBatch = {};
      entries.forEach(function (o) { if (teamKey_(o.session, o.group) === tk) inBatch[o.code] = true; });
      rows.forEach(function (r) {
        var code = str_(r['지점코드']);
        if (rowTeamKey_(r) !== tk || inBatch[code] || closed[tk + '#' + code] || str_(r['상태']) !== '도착') return;
        closed[tk + '#' + code] = true;
        var patch = { '상태': '완료', '기록자ID': pid, '수정일시': now };
        if (!str_(r['완료시각'])) patch['완료시각'] = now;
        updateRow_(SHEETS.PROGRESS, r.__row, patch);
        (e.autoDone = e.autoDone || []).push(code);
      });
    });
    T.write = Date.now() - tWrite;
  });

  // 🔴 쓴 것을 **다시 읽어 확인한다** (D-079). 10/31 저녁 관리자 정정 11건의 새 행이 시트에 남지 않았는데
  //    성공을 돌려줘, "저장했습니다" 를 보고 11번을 다시 눌렀다. 원인은 못 잡았다 — 또 생기면 거짓 성공 대신 오류로 드러난다.
  // 락 밖에서 읽는다(D-044) — 쓰기가 표 캐시를 비웠으므로 어차피 뒤의 목록·사본·보드가 할 읽기를 앞당겨 한 번만 한다.
  var tVerify = Date.now();
  var after = {};
  readTable_(SHEETS.PROGRESS).forEach(function (r) {
    after[rowTeamKey_(r) + '#' + str_(r['지점코드'])] = r;
  });
  var lost = entries.filter(function (e) {
    var r = after[teamKey_(e.session, e.group) + '#' + e.code];
    return !r || (e.status && !e.held && str_(r['상태']) !== e.status);
  });
  T.verify = Date.now() - tVerify;
  if (lost.length) {
    throw new AppError('SERVER_ERROR', 'Progress 탭에 기록이 들어가지 않았습니다(' +
      lost.map(function (e) { return e.group + ' ' + e.code; }).join(', ') +
      '). 다시 저장해 보세요. 계속되면 Progress 탭을 확인해 주세요.');
  }
  return ignored;
}

/**
 * 우리 조 기록 — 조장, 그리고 MEMBER_PROGRESS 가 켜져 있으면 조원도 (D-081). (참여 일자, 조 배정, 지점코드) 당 1행을 upsert 한다.
 * 진행은 조 단위 한 벌이라, 누가 누르든 같은 행에 쓰이고 사본도 조마다 민다 — 조 전체에 공유된다.
 *
 * 🔴 **여러 건을 한 번에 받는다** (D-045).
 *
 * 예전에는 지점 하나 누를 때마다 한 요청이었다. 실측에서 연타하면 `lock` 이
 * 126 → 1,464 → 2,978 → 4,541ms 로 **쌓였다** — 각 요청이 락을 쥔 만큼 다음이
 * 줄을 선다. 그리고 요청당 고정비(스프레드시트 열기·인증·읽기·목록)가 2.5~4초라,
 * 그걸 **N번 내는 것**이 진짜 비용이었다.
 *
 * 묶으면 그 고정비를 한 번만 낸다. Classfinder 의 `batch` 와 같은 생각이다.
 * 단건 `{checkpoint, status}` 도 그대로 받는다 — 옛 앱이 새 서버에 붙어도 돈다.
 */
function progressSet_(ctx, body) {
  if (!confBool_('PROGRESS_OPEN', true)) {
    throw new AppError('CLOSED', '진행 기록이 마감되었습니다.');
  }
  var member = ctx.mode === 'member';
  if (!ctx.isLeader && !member) throw new AppError('FORBIDDEN', '조에 속한 조장·조원만 기록할 수 있습니다.');
  if (!ctx.isLeader && !confBool_('MEMBER_PROGRESS', true)) {
    throw new AppError('FORBIDDEN', '지금은 조장만 기록할 수 있습니다.');
  }
  if (!ctx.group) throw new AppError('NOT_FOUND', '배정된 조가 없습니다.');

  var raw = Array.isArray(body.items) ? body.items : [body];
  if (!raw.length) throw new AppError('BAD_REQUEST', '기록할 지점이 없습니다.');

  // 🔴 **전부 먼저 검증한다.** 쓰기 중간에 던지면 일부만 들어간 채로 끝난다.
  var auto = confBool_('AUTO_COMPLETE_PREV', true);
  // 점수는 스위치가 CAMTI·BOTH 이고 **역할 '캠티'** 인 진행자만 (D-090). 참가자 조장·조원은 상태만.
  var scoreMode = scoreInput_();
  var canScore = ctx.isLeader && ctx.role === '캠티' && (scoreMode === 'CAMTI' || scoreMode === 'BOTH');
  var items = raw.map(function (it) {
    var scoreOnly = it.score !== undefined && !str_(it.status);   // 캠티가 점수만 넣는 경우 — 지점은 있어야 한다
    var n = normalizeProgressItem_(it, scoreOnly);
    if (scoreOnly && !n.code) throw new AppError('BAD_REQUEST', '지점을 선택해 주세요.');
    if (n.hasScore && !canScore) {
      throw new AppError('FORBIDDEN', scoreMode === 'OFF' ? '지금은 점수를 받지 않습니다.' :
        scoreMode === 'STAFF' ? '점수는 거점 스태프가 넣습니다.' : '점수는 캠티만 넣을 수 있습니다.');
    }
    n.forwardOnly = it.undo !== true;      // 취소(undo:true)만 되돌린다 — 키가 없어도 앞으로만 (D-082)
    n.cascade = auto && n.forwardOnly;     // 도착하면 머물던 지점은 완료 (D-087)
    return n;
  });

  // 같은 지점이 두 번 오면 **마지막이 이긴다.** 앱의 큐도 같은 규칙이다.
  var byCode = {};
  items.forEach(function (it) { byCode[it.code] = it; });
  var codes = Object.keys(byCode);
  var entries = codes.map(function (code) {
    return Object.assign({ session: ctx.session, group: ctx.group }, byCode[code]);
  });

  var T = { auth: __authMs, n: codes.length };
  var t0 = Date.now();

  // 🔴 시트가 먼저, DB 가 나중 (D-038).
  // 기록 출처 — 캠티는 '캠티' (점수출처에도 그대로 남는다, D-090)
  var actor = !ctx.isLeader ? '조원' : ctx.role === '캠티' ? '캠티' : '조장';
  var ignored = writeProgress_(actor, ctx.pid, entries, T);
  var held = entries.filter(function (e) { return e.held; }).map(function (e) { return e.code; });
  var autoDone = [];
  entries.forEach(function (e) { (e.autoDone || []).forEach(function (c) { autoDone.push(c); }); });

  // 목록 만들기는 그냥 읽기다 — 락이 지켜야 할 것이 아니다 (D-044).
  var tList = Date.now();
  var list = progressList_(ctx);
  T.list = Date.now() - tList;

  // 사본. **실패해도 여기서 끝나지 않는다** — 원장(시트)에는 이미 들어갔고,
  // 주기 동기화가 맞춘다. mirrorProgressPush_ 는 절대 던지지 않는다.
  // 🔴 배치당 **한 번**이다. 건별로 밀면 배치의 이득이 사라진다.
  var tMirror = Date.now();
  mirrorProgressPush_(ctx.session, ctx.group, list);
  T.mirror = Date.now() - tMirror;
  // 그대로 둔 지점을 앱에 알린다 (D-082) — "다른 사람이 먼저 기록했습니다 · 14:00". 사본에는 안 가는 칸이다.
  list.forEach(function (p) {
    if (held.indexOf(p.checkpoint) >= 0) p.held = true;
    if (autoDone.indexOf(p.checkpoint) >= 0) p.autoDone = true;   // 앱이 "○○ 완료로 바꿨습니다" 를 알린다 (D-087)
  });

  // 🔴 기록도 락 **밖에서** 한다. 로그 쓰기도 시트 쓰기라, 락 안에 두면
  //    다른 조장이 그만큼 더 기다린다 (D-038 과 같은 이유).
  T.total = Date.now() - t0;
  logEvent_('progress.set', ctx.pid, ctx.teamKey + '/' + codes.join(','),
    (codes.length === 1 ? (byCode[codes[0]].status || '점수') : codes.length + '건') +
      (ignored.length ? ' · 스태프 점수 유지 ' + ignored.join(',') : '') +
      (held.length ? ' · 앞선 기록 유지 ' + held.join(',') : '') +
      (autoDone.length ? ' · 머물던 지점 완료 ' + autoDone.join(',') : ''),
    timingText_(T));

  return list;
}

// ---------------------------------------------------------------- 거점 스태프 (D-051·052)

/** 담당 지점. 지점코드가 틀렸으면 명확히 알린다 — 조용히 빈 화면이면 현장에서 못 고친다. */
function stationCheckpoint_(ctx) {
  if (ctx.mode !== 'station') {
    throw new AppError('FORBIDDEN', '담당 지점이 있는 스태프만 쓸 수 있습니다.');
  }
  var cp = checkpoints_().filter(function (c) { return c.code === ctx.station; })[0];
  if (!cp) {
    throw new AppError('BAD_REQUEST', '담당 지점 "' + ctx.station + '" 이 지점 목록에 없습니다. 운영진에게 문의해 주세요.');
  }
  return cp;
}

function naturalGroupCmp_(a, b) {
  var na = parseInt(a, 10), nb = parseInt(b, 10);
  if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

/**
 * 내 지점 기준 — 내 회차의 **이 지점을 지나는 모든 조**를, 이 지점에 오는 순서대로.
 * 직전 지점 상태를 같이 준다: 직전 지점을 끝냈으면 "오는 중" 이다.
 */
function stationBoard_(ctx) {
  var cp = stationCheckpoint_(ctx);
  var board = progressBoardData_();
  var nameOf = {};
  board.checkpoints.forEach(function (c) { nameOf[c.code] = c.name; });

  var teams = board.teams
    .filter(function (t) { return t.session === ctx.session && t.route.indexOf(cp.code) >= 0; })
    .map(function (t) {
      var i = t.route.indexOf(cp.code);
      var cell = t.cells[cp.code] || {};
      var prevCode = i > 0 ? t.route[i - 1] : '';
      var prev = prevCode ? (t.cells[prevCode] || {}) : {};
      return {
        group: t.group,
        name: t.name,
        leaderName: t.leaderName,
        leaderRole: t.leaderRole || '조장',
        memberCount: t.memberCount,
        visitOrder: i + 1,
        prevName: prevCode ? (nameOf[prevCode] || prevCode) : '',
        prevStatus: prevCode ? (prev.status || '대기') : '',
        // 직전 지점 시각 (D-087) — 스태프가 "언제 기록된 상태인지" 보고 낡은 화면을 알아챈다
        prevArrivedAt: prev.arrivedAt || '',
        prevCompletedAt: prev.completedAt || '',
        status: cell.status || '대기',
        arrivedAt: cell.arrivedAt || '',
        completedAt: cell.completedAt || '',
        score: cell.score === undefined ? null : cell.score,
        scoreSource: cell.scoreSource || ''
      };
    })
    .sort(function (a, b) {
      return (a.visitOrder - b.visitOrder) || naturalGroupCmp_(a.group, b.group);
    });

  return {
    session: ctx.session,
    checkpoint: { code: cp.code, name: cp.name, mission: cp.mission, quizUrl: cp.quizUrl },
    teams: teams
  };
}

/**
 * 스태프 기록. 지점·회차는 **로그인한 사람에게서** 정한다 — 요청이 다른 지점을 말해도 무시한다.
 * items: [{ group, status?, score? }]
 */
function stationSet_(ctx, body) {
  if (!confBool_('PROGRESS_OPEN', true)) {
    throw new AppError('CLOSED', '진행 기록이 마감되었습니다.');
  }
  var cp = stationCheckpoint_(ctx);
  var raw = Array.isArray(body.items) ? body.items : [body];
  if (!raw.length) throw new AppError('BAD_REQUEST', '기록할 조가 없습니다.');
  var auto = confBool_('AUTO_COMPLETE_PREV', true);
  var scoreMode = scoreInput_();             // 스태프 점수는 STAFF·BOTH 일 때만 (D-090)

  // 🔴 이 지점을 지나는 **내 회차** 조만. 다른 회차·코스에 없는 조는 거절한다.
  var mine = {};
  progressBoardData_().teams.forEach(function (t) {
    if (t.session === ctx.session && t.route.indexOf(cp.code) >= 0) mine[t.group] = true;
  });

  var byGroup = {};
  raw.forEach(function (it) {
    var group = str_(it.group);
    if (!mine[group]) {
      throw new AppError('FORBIDDEN', group + ' 은(는) ' + ctx.session + ' 에 이 지점(' + cp.name + ')을 지나는 조가 아닙니다.');
    }
    var n = normalizeProgressItem_({ status: it.status, score: it.score, memo: it.memo }, true);
    if (n.hasScore && scoreMode !== 'STAFF' && scoreMode !== 'BOTH') {
      throw new AppError('FORBIDDEN', scoreMode === 'OFF' ? '지금은 점수를 받지 않습니다.' : '점수는 캠티가 넣습니다.');
    }
    n.code = cp.code;
    n.forwardOnly = it.undo !== true;      // 스태프도 첫 기록 유지 — 취소만 되돌린다 (D-082)
    n.cascade = auto && n.forwardOnly;     // "도착 확인" 하면 그 조가 머물던 지점은 완료 (D-087)
    byGroup[group] = Object.assign({ session: ctx.session, group: group }, n);
  });
  var groups = Object.keys(byGroup);
  var entries = groups.map(function (g) { return byGroup[g]; });

  var T = { auth: __authMs, n: groups.length };
  var t0 = Date.now();
  writeProgress_('스태프', ctx.pid, entries, T);
  var autoDone = {};                       // 조 → 완료로 바꾼 지점들. 앱이 알린다 (D-087)
  entries.forEach(function (e) { if (e.autoDone) autoDone[e.group] = e.autoDone; });

  // 조장 화면은 사본에서 읽는다(D-042) — 스태프가 쓴 것도 **조마다** 밀어 둔다.
  groups.forEach(function (g) {
    mirrorProgressPush_(ctx.session, g, progressListFor_(ctx.session, g, null));
  });
  T.total = Date.now() - t0;
  var stHeld = entries.filter(function (e) { return e.held; }).map(function (e) { return e.group; });
  var autoText = Object.keys(autoDone).map(function (g) { return g + ':' + autoDone[g].join('+'); });
  logEvent_('station.set', ctx.pid, ctx.session + '/' + cp.code + '/' + groups.join(','),
    (groups.length === 1 ? (entries[0].status || '점수') : groups.length + '건') +
      (stHeld.length ? ' · 앞선 기록 유지 ' + stHeld.join(',') : '') +
      (autoText.length ? ' · 머물던 지점 완료 ' + autoText.join(',') : ''), timingText_(T));

  var board = stationBoard_(ctx);
  board.held = stHeld;                     // 그대로 둔 조 — 앱이 "먼저 기록된 것을 그대로" 를 알린다
  board.autoDone = autoDone;
  return board;
}

/** 교역자·스태프 — 내 회차 전체 진행을 **읽기만** (D-051). 관리 기능은 운영 콘솔(PIN). */
function opsBoard_(ctx) {
  if (ctx.mode !== 'ops' && ctx.mode !== 'station') {
    throw new AppError('FORBIDDEN', '교역자·스태프만 볼 수 있습니다.');
  }
  var board = progressBoardData_();
  return {
    session: ctx.session,
    checkpoints: board.checkpoints,
    teams: board.teams.filter(function (t) { return t.session === ctx.session; })
  };
}

/**
 * 운영 콘솔에서 칸 하나를 고친다 (D-052). 시트를 직접 고치면 사본에 안 가서(캠프 모드가 필요했다)
 * 여기서 고치면 **사본까지** 밀린다. body: { session, group, checkpoint, status?, score? }
 */
function adminProgressSet_(ctx, body) {
  var session = str_(body.session);
  var group = str_(body.group);
  var exists = allTeams_().some(function (t) { return t.session === session && t.group === group; });
  if (!exists) throw new AppError('NOT_FOUND', '명단에 없는 조입니다: ' + session + ' ' + group);

  var n = normalizeProgressItem_(body, true);
  if (!n.code) throw new AppError('BAD_REQUEST', '지점을 선택해 주세요.');
  var entry = Object.assign({ session: session, group: group }, n);

  var T = { n: 1 };
  writeProgress_('관리자', 'ADMIN', [entry], T);
  mirrorProgressPush_(session, group, progressListFor_(session, group, null));
  logEvent_('admin.progress.set', 'ADMIN', session + '|' + group + '/' + n.code,
    (n.status || '') + (n.hasScore ? ' 점수=' + n.score : ''), timingText_(T));
  return progressBoardData_();
}

// ---------------------------------------------------------------- 회비 (읽기 전용, D-005)

function feeStatus_(ctx) {
  if (!confBool_('SHOW_FEE', true)) throw new AppError('CLOSED', '회비 조회가 닫혀 있습니다.');
  if (ctx.isAdmin) throw new AppError('BAD_REQUEST', '관리자는 admin.fee.board 를 사용하세요.');

  var out = { me: { status: str_(ctx.row[COL.FEE_STATUS]) || '미납' }, members: [] };
  if (ctx.isLeader && ctx.group) {
    out.members = teamMembers_(ctx.session, ctx.group).map(function (r) {
      // 금액·납부일은 내려보내지 않는다.
      return {
        id: str_(r['참가자ID']),
        name: displayName_(r[COL.NAME]),
        status: str_(r[COL.FEE_STATUS]) || '미납'
      };
    });
  }
  return out;
}

// ---------------------------------------------------------------- 관리자 보드

/**
 * 조는 Teams 시트가 아니라 **명단에 실제로 존재하는 (참여 일자, 조 배정) 조합**에서 뽑는다.
 * 행정팀이 Teams 를 안 채워도 보드가 비지 않게 하기 위해서다.
 */
function allTeams_() {
  var byKey = {};
  readTable_(SHEETS.PARTICIPANTS).forEach(function (r) {
    var session = str_(r[COL.SESSION]);
    var group = str_(r[COL.GROUP]);
    if (!session || !group) return;

    var key = teamKey_(session, group);
    if (!byKey[key]) byKey[key] = { key: key, session: session, group: group, audiences: {} };

    var audience = str_(r[COL.AUDIENCE]);
    if (audience) byKey[key].audiences[audience] = (byKey[key].audiences[audience] || 0) + 1;
  });

  return Object.keys(byKey).sort().map(function (key) {
    var t = byKey[key];
    return { key: t.key, session: t.session, group: t.group, audience: dominantAudience_(t.audiences) };
  });
}

/**
 * 조의 대표 부서. 원칙은 부서=일자 1:1 이지만 예외 인원이 섞일 수 있어(D-016),
 * 다수 부서를 대표로 쓰고 실제로 섞였으면 `혼합` 으로 표시한다.
 */
function dominantAudience_(counts) {
  var names = Object.keys(counts);
  if (!names.length) return '';
  if (names.length === 1) return names[0];

  names.sort(function (a, b) { return counts[b] - counts[a]; });
  return counts[names[0]] === counts[names[1]] ? '혼합' : names[0] + ' 외';
}

/**
 * 전 조 진행 현황.
 *
 * 조마다 teamMembers_·findTeam_·routeFor_ 를 다시 부르면 조 수 × 명단 크기만큼
 * 훑게 된다(조 32개면 O(N×M)). 그래서 **참가자·Teams·Progress 를 각각 한 번만 훑어
 * 인덱스로 만든 뒤** 조회한다.
 */
function progressBoard_(ctx) { return progressBoardData_(); }

function progressBoardData_() {
  var codes = defaultRoute_();
  var names = {};
  checkpoints_().forEach(function (c) { names[c.code] = c.name; });

  // --- 한 번씩만 훑어 인덱스를 만든다
  var membersByTeam = {};
  readTable_(SHEETS.PARTICIPANTS).forEach(function (r) {
    var key = rowTeamKey_(r);
    (membersByTeam[key] = membersByTeam[key] || []).push(r);
  });

  var teamRowByKey = {};
  readTable_(SHEETS.TEAMS).forEach(function (r) { teamRowByKey[rowTeamKey_(r)] = r; });

  var cellsByTeam = {};
  readTable_(SHEETS.PROGRESS).forEach(function (r) {
    var key = rowTeamKey_(r);
    (cellsByTeam[key] = cellsByTeam[key] || {})[str_(r['지점코드'])] = {
      status: str_(r['상태']) || '대기',
      arrivedAt: toIso_(r['도착시각']),
      completedAt: toIso_(r['완료시각']),
      score: r['퀴즈점수'] !== '' ? Number(r['퀴즈점수']) : null,
      scoreSource: str_(r['점수출처'])
    };
  });

  // 같은 코스명은 방문 순서 변환을 한 번만 한다
  var routeByCourse = {};
  function routeCached_(course) {
    if (!(course in routeByCourse)) routeByCourse[course] = routeFor_(course);
    return routeByCourse[course];
  }

  return {
    checkpoints: codes.map(function (c) { return { code: c, name: names[c] || c }; }),
    teams: allTeams_().map(function (t) {
      var members = membersByTeam[t.key] || [];
      var teamRow = teamRowByKey[t.key];
      var course = courseNameOf_(members, null);
      return {
        session: t.session,
        group: t.group,
        audience: t.audience,
        name: teamRow ? (str_(teamRow['조이름']) || t.group) : t.group,
        leaderName: leaderNameOf_(members),
        leaderRole: leaderRoleOf_(members),     // '캠티' | '조장' (D-090)
        memberCount: members.length,
        course: course,
        route: routeCached_(course),
        cells: cellsByTeam[t.key] || {}
      };
    })
  };
}

function feeBoard_(ctx) {
  var rows = readTable_(SHEETS.PARTICIPANTS);
  var summary = { 미납: 0, 완납: 0, 면제: 0, 합계: 0, 예상수입: 0, 수납액: 0 };
  var byTeam = {};

  rows.forEach(function (r) {
    if (!str_(r[COL.NAME])) return;

    var st = str_(r[COL.FEE_STATUS]) || '미납';
    if (summary[st] === undefined) summary[st] = 0;
    summary[st]++;
    summary['합계']++;

    var amount = parseInt(String(r[COL.FEE_AMOUNT]).replace(/\D/g, ''), 10) || 0;
    if (st !== '면제') summary['예상수입'] += amount;
    if (st === '완납') summary['수납액'] += amount;

    // 조 없는 교역자·스태프는 '미배정' 이 아니라 운영진이다 (D-051)
    var ops = !str_(r[COL.GROUP]) && isOpsRole_(r[COL.ROLE]);
    var session = str_(r[COL.SESSION]) || (ops ? '전 회차' : '(일자 미정)');
    var group = str_(r[COL.GROUP]) || (ops ? '운영진' : '(조 미배정)');
    var key = session + ' ' + group;
    if (!byTeam[key]) {
      byTeam[key] = {
        label: key, session: session, group: group,
        audience: str_(r[COL.AUDIENCE]),
        미납: 0, 완납: 0, 면제: 0, unpaid: [], 미가입: 0
      };
    }
    if (byTeam[key][st] === undefined) byTeam[key][st] = 0;
    byTeam[key][st]++;
    if (st === '미납') byTeam[key].unpaid.push(displayName_(r[COL.NAME]));
    if (str_(r[COL.INSURANCE]) !== '가입완료') byTeam[key]['미가입']++;
  });

  return {
    summary: summary,
    teams: Object.keys(byTeam).sort().map(function (k) { return byTeam[k]; })
  };
}

/** 대소문자·언더스코어를 무시하고 가장 비슷한 기존 키를 찾는다. 없으면 빈 문자열. */
function nearestKey_(key, known) {
  var norm = function (v) { return String(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var target = norm(key);
  var best = '';
  var bestScore = 0;
  known.forEach(function (k) {
    var c = norm(k);
    if (c === target) { best = k; bestScore = 999; return; }
    // 부분문자열 비교로는 **한 글자 누락**(PROGRES_OPEN ← PROGRESS_OPEN)을 못 잡는다.
    // 가장 흔한 오타가 그것이므로 편집 거리를 쓴다.
    var d = editDistance_(c, target);
    var score = 100 - d;
    if (d <= 2 && score > bestScore) { best = k; bestScore = score; }
  });
  return best;
}

/** 레벤슈타인 거리. 설정 키는 짧아서 이 정도면 충분하다. */
function editDistance_(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  var prev = [];
  for (var j = 0; j <= b.length; j++) prev[j] = j;

  for (var i = 1; i <= a.length; i++) {
    var cur = [i];
    for (var k = 1; k <= b.length; k++) {
      cur[k] = Math.min(
        prev[k] + 1,                                        // 삭제
        cur[k - 1] + 1,                                     // 삽입
        prev[k - 1] + (a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1)  // 치환
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

function configSet_(ctx, body) {
  var key = str_(body.key);
  if (!key) throw new AppError('BAD_REQUEST', '키를 입력해 주세요.');

  var out = withLock_(function () {
    var rows = readTable_(SHEETS.CONFIG);
    var target = null;
    rows.forEach(function (r) { if (str_(r['키']) === key) target = r; });

    // 오타로 새 키가 조용히 생기는 것을 막는다.
    // PROGRESS_OPEN 을 PROGRES_OPEN 으로 잘못 치면 에러 없이 새 행이 생기고
    // 원래 설정은 그대로 남는다 — "분명히 껐는데 왜 안 꺼지지?" 가 된다.
    // 일부러 새 키를 넣을 때만 allowNew 로 뚫는다.
    if (!target && !body.allowNew) {
      var known = rows.map(function (r) { return str_(r['키']); }).filter(String);
      var hint = nearestKey_(key, known);
      throw new AppError('BAD_REQUEST',
        '없는 설정 키입니다: ' + key +
        (hint ? '\n혹시 "' + hint + '" 를 찾으셨나요?' : '') +
        '\n새 키를 정말 추가하려면 allowNew 를 함께 보내세요.');
    }

    if (target) {
      updateRow_(SHEETS.CONFIG, target.__row, { '값': str_(body.value) });
    } else {
      appendRow_(SHEETS.CONFIG, { '키': key, '값': str_(body.value), '설명': str_(body.note) });
    }
    clearConfigCache();
    logEvent_('admin.config.set', 'ADMIN', key, 'OK', str_(body.value));
    return publicConfig_();
  });

  // 🔴 **사본도 함께 민다** (D-047).
  //
  // 앱은 bootstrap 을 **미러 → GAS** 순으로 읽는다. 시트 쪽 캐시만 비우면
  // 참가자 화면은 최대 26시간 동안 옛 설정을 그린다 — 일지를 닫았는데 화면엔
  // 작성 폼이 그대로 있고, 올리면 그제서야 `CLOSED` 가 뜬다.
  //
  // 락 **밖**이다. `withLock_` 은 스크립트 전체를 직렬화하므로 그 안에서
  // 네트워크를 기다리면 다른 사람이 그만큼 줄을 선다 (D-044).
  mirrorPush();

  return out;
}

// 🔴 파일 끝 표시 (D-054) — **맨 마지막 줄로 둔다.** 이 줄까지 붙여넣어야 health 의 ends 에 버전이 뜬다.
var END_CODE = 'v27';
