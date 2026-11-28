/**
 * 캠프 보관함 (D-092, GAS v27) — 메뉴가 스냅샷과 키를 만들고, 링크(album.html#k=키)로 누구나 본다.
 *   싣는 것: 고른 회차 · 승인 일지(작성자·지점·글·시각·사진·★) · 조(진행자 이름/역할·인원 수·시각·색) · 일정표.
 *   싣지 않는 것: 연락처 · 조원 이름 · 회비. 글 속 휴대폰 번호는 가린다.
 *   album.photo 는 스냅샷에 든 사진만 — 드라이브 썸네일(배포 계정 토큰), 안 되면 원본.
 * 가짜 이름·가짜 번호만.
 */
const { camp } = require('../lib/gas');
const { ok, section, done } = require('../lib/check');

const S1 = '10/31(토)';
const S2 = '11/07(토)';
const PRE = '사전답사(10/17)';

// UrlFetch 응답을 경우마다 바꾼다
let fetchMode = 'thumb';
const G = camp({
  fetch(url) {
    if (/googleapis\.com\/drive\/v3\/files\//.test(url)) {
      if (fetchMode === 'thumb') return { code: 200, body: JSON.stringify({ thumbnailLink: 'https://lh3.googleusercontent.com/drive-storage/abc=s220' }) };
      return { code: 404, body: '{}' };
    }
    if (/lh3\.googleusercontent\.com/.test(url)) return { code: 200, bytes: [9, 9, 9], headers: { 'Content-Type': 'image/jpeg' } };
    return { code: 200, body: '[]' };
  }
});
const { post, run } = G;

run(`configSet_({isAdmin:true}, {key:'SESSION_3', value:${JSON.stringify(PRE)}, allowNew:true});
     configSet_({isAdmin:true}, {key:'SESSION_3_DATE', value:'2026-10-17', allowNew:true}); clearConfigCache();`);

// [참여 일자, 이름, 조, 역할, 연락처, 담당 지점, 코스]
G.addPeople([
  [S1, '가조장', '1조', '조장', '010-1000-1001', '', 'A코스(배재 시작)'],
  [S1, '나조원', '1조', '일반', '010-1000-1002', '', 'A코스(배재 시작)'],
  [S1, '라조원', '1조', '일반', '010-1000-1003', '', 'A코스(배재 시작)'],
  [S1, '다조장', '2조', '조장', '010-1000-2001', '', 'B코스(러시아 시작)'],
  [S2, '마조장', '1조', '조장', '010-2000-1001', '', 'A코스(배재 시작)'],
  [S2, '바캠티', '2조', '캠티', '010-2000-2009', '', 'B코스(러시아 시작)'],
  [S2, '사조장', '2조', '조장', '010-2000-2001', '', 'B코스(러시아 시작)'],
  [S2, '아조원', '2조', '일반', '010-2000-2002', '', 'B코스(러시아 시작)'],
  [PRE, '자조장', '1조', '조장', '010-1000-9001', '', 'A코스(배재 시작)']
]);

const route = JSON.parse(run('JSON.stringify(routeFor_("A코스(배재 시작)"))'));

// 일지 — 승인·대기·반려·삭제가 섞여 있다
const J = [
  // [ID, 회차, 조, 작성자명, 지점, 내용, 사진ID, 상태, 작성일시, 수상]
  ['J1', S1, '1조', '나조원', route[0], '배재학당에서! 010-1000-1002 로 연락 </script><script>alert(1)</script>', 'PH1,PH2', '승인', '2026-10-31T13:10:00+09:00', 'PH2'],
  ['J2', S1, '1조', '가조장', route[1], '대기 중인 글', 'PH3', '대기', '2026-10-31T13:20:00+09:00', ''],
  ['J3', S1, '2조', '다조장', route[0], '반려된 글', 'PH5', '반려', '2026-10-31T13:30:00+09:00', ''],
  ['J4', S1, '2조', '다조장', route[0], '지운 글', 'PH6', '삭제', '2026-10-31T13:40:00+09:00', ''],
  ['J5', S1, '2조', '다조장', route[2], '사진 없이 메모만', '', '승인', '2026-10-31T13:05:00+09:00', ''],
  ['J6', S2, '2조', '바캠티 2009', route[0], '11월 7일 첫 지점', 'PH4', '승인', '2026-11-07T14:00:00+09:00', ''],
  ['J9', PRE, '1조', '자조장', route[0], '리허설 글', 'PH9', '승인', '2026-10-17T14:00:00+09:00', '']
];
run(`${JSON.stringify(J)}.forEach(function (j) {
  var o = { '일지ID': j[0], '참가자ID': 'P', '작성자명': j[3], '지점코드': j[4], '내용': j[5], '사진ID': j[6],
            '사진URL': '', '상태': j[7], '작성일시': j[8], '수상': j[9] };
  o[COL.SESSION] = j[1]; o[COL.GROUP] = j[2];
  appendRow_(SHEETS.JOURNAL, o);
});`);

// 진행 — 10/31 1조는 네 곳 모두 완료, 2조는 한 곳만
const T = (hm) => '2026-10-31T' + hm + ':00+09:00';
const P = [
  ['1조', route[0], '완료', T('13:00'), T('13:20'), 90],
  ['1조', route[1], '완료', T('13:30'), T('13:50'), ''],
  ['1조', route[2], '완료', T('14:00'), T('14:20'), ''],
  ['1조', route[3], '완료', T('14:30'), T('14:55'), ''],
  ['2조', route[0], '도착', T('13:05'), '', '']
];
run(`${JSON.stringify(P)}.forEach(function (p, i) {
  var o = { '기록ID': 'R' + i, '지점코드': p[1], '상태': p[2], '도착시각': p[3], '완료시각': p[4], '퀴즈점수': p[5] };
  o[COL.SESSION] = ${JSON.stringify(S1)}; o[COL.GROUP] = p[0];
  appendRow_(SHEETS.PROGRESS, o);
});
readTable_(SHEETS.TEAMS).forEach(function (r) {
  if (rowTeamKey_(r) === teamKey_(${JSON.stringify(S1)}, '1조')) updateRow_(SHEETS.TEAMS, r.__row, { '색상': '#e11d48' });
});`);

const lastAlert = () => { const a = G.UI.filter(x => x.alert); return a.length ? a[a.length - 1].alert : ''; };
const lastPrompt = () => { const a = G.UI.filter(x => x.prompt); return a.length ? a[a.length - 1].prompt : ''; };
const build = (answer) => { G.answers.push(answer); G.fresh(); return JSON.parse(run('JSON.stringify(buildAlbumLink())') || 'null'); };
const snapFile = () => G.DRIVE.files.find(f => f.name === '정동캠프 보관함 데이터.json');
const snap = () => JSON.parse(snapFile().content);

// ------------------------------------------------------------------
section('메뉴 — 회차 고르기');

let r = build('1,2');
const prompt = lastPrompt();
ok('회차 목록에 셋(기록 있는 회차) — 번호와 승인 일지·사진·조 수',
  /1\) 10\/31\(토\) — 승인 일지 2 · 사진 2 · 조 2/.test(prompt) &&
  /2\) 11\/07\(토\) — 승인 일지 1 · 사진 1 · 조 2/.test(prompt) &&
  /3\) 사전답사\(10\/17\) — 승인 일지 1 · 사진 1 · 조 1/.test(prompt), prompt);
ok('새 키: 32자 16진수', r && /^[0-9a-f]{32}$/.test(r.key), r);
ok('스크립트 속성 ALBUM_KEY · ALBUM_FILE', G.props.get('ALBUM_KEY') === r.key && G.props.get('ALBUM_FILE') === r.fileId);
ok('링크 = jdcamp.plch.kr/album.html#k=키', r.link === 'https://jdcamp.plch.kr/album.html#k=' + r.key, r.link);
ok('결과 창에 링크와 수', lastAlert().indexOf(r.link) >= 0 && /승인 일지 3 · 사진 3 · 조 4/.test(lastAlert()), lastAlert());
ok('스냅샷 파일은 사진 폴더에 JSON 으로', snapFile() && snapFile().mime === 'application/json');

let s = snap();
ok('고른 두 회차만, Config 순서대로', JSON.stringify(s.sessions.map(x => x.label)) === JSON.stringify([S1, S2]), s.sessions.map(x => x.label));
const s1 = s.sessions[0], s2 = s.sessions[1];
ok('승인만 — 10/31 은 J5(13:05)·J1(13:10) 시각 순, 대기·반려·삭제 없음',
  JSON.stringify(s1.journals.map(j => j.id)) === JSON.stringify(['J5', 'J1']), s1.journals.map(j => j.id));
ok('11/07 은 J6', JSON.stringify(s2.journals.map(j => j.id)) === JSON.stringify(['J6']));
const j1 = s1.journals.find(j => j.id === 'J1');
ok('사진 ID 와 ★ — PH2 만 수상', JSON.stringify(j1.photos) === JSON.stringify([{ id: 'PH1', award: false }, { id: 'PH2', award: true }]), j1.photos);
ok('사진 없는 일지는 빈 배열', JSON.stringify(s1.journals[0].photos) === '[]');
ok('작성자 이름에서 뒷자리 숫자를 뗀다', s2.journals[0].author === '바캠티', s2.journals[0].author);
ok('글 속 휴대폰 번호는 가린다', j1.text.indexOf('010-1000-1002') < 0 && j1.text.indexOf('(연락처 생략)') >= 0, j1.text);
ok('글의 </script> 는 데이터 그대로(화면이 글자로 다룬다)', j1.text.indexOf('</script>') >= 0);

const t11 = s1.teams.find(t => t.group === '1조');
const t22 = s2.teams.find(t => t.group === '2조');
ok('조: 진행자 이름·역할·인원 수·코스·색', t11.leaderName === '가조장' && t11.leaderRole === '조장' && t11.memberCount === 3 &&
  JSON.stringify(t11.route) === JSON.stringify(route) && t11.color === '#e11d48', t11);
ok('진행자는 캠티 우선(조장과 함께 있어도)', t22.leaderName === '바캠티' && t22.leaderRole === '캠티', t22);
ok('지점별 상태·도착·완료, 점수는 있을 때만', t11.cells[route[0]].status === '완료' && t11.cells[route[0]].arrivedAt === T('13:00') &&
  t11.cells[route[3]].completedAt === T('14:55') && t11.cells[route[0]].score === 90 && !('score' in t11.cells[route[1]]), t11.cells);
ok('지점 이름', s.checkpoints.length >= 4 && s.checkpoints.every(c => c.code && c.name));
ok('일정표가 회차별로', s1.timeline.length > 0 && s1.timeline[0].title, s1.timeline[0]);

const raw = snapFile().content;
ok('🔴 연락처가 없다(010-)', !/010-\d/.test(raw), (raw.match(/010-\d[\d-]*/g) || []));
ok('🔴 조원 이름이 없다(작성자·진행자가 아닌 사람)', ['라조원', '아조원'].every(n => raw.indexOf(n) < 0));
ok('🔴 회비·보험 값이 없다', !/미납|완납|면제/.test(raw));
ok('리허설 회차의 글·사람이 없다', raw.indexOf('리허설') < 0 && raw.indexOf('자조장') < 0);

// ------------------------------------------------------------------
section('메뉴 — 다시 누르기 · 취소 · 잘못된 번호');

const key1 = r.key, file1 = r.fileId;
r = build('1');
ok('다시 누르면 키는 그대로(돌린 링크가 산다)', r.key === key1 && r.isNew === false);
ok('같은 파일의 내용만 바꾼다', r.fileId === file1 && snapFile().writes === 1 &&
  G.DRIVE.files.filter(f => f.name === '정동캠프 보관함 데이터.json').length === 1);
ok('새 내용은 10/31 하나', JSON.stringify(snap().sessions.map(x => x.label)) === JSON.stringify([S1]));
ok('결과 창: 링크는 그대로', /링크는 그대로입니다/.test(lastAlert()));

const before = snapFile().content;
r = build('CANCEL');
ok('취소하면 아무것도 안 한다', r === null && snapFile().content === before);
r = build('');
ok('빈 입력도 취소', r === null && snapFile().content === before);
r = build('9');
ok('없는 번호는 알리고 그만', r === null && /알아보지 못했습니다/.test(lastAlert()) && snapFile().content === before);
r = build('1,x');
ok('숫자가 아닌 것이 섞이면 그만', r === null && snapFile().content === before);
r = build('2, 1 ,1');
ok('겹친 번호·공백은 정리, 순서는 Config 순', r && JSON.stringify(r.sessions) === JSON.stringify([S1, S2]), r && r.sessions);

// ------------------------------------------------------------------
section('album.get — 키로만');

let g = post({ action: 'album.get', key: key1 });
ok('맞는 키 → 스냅샷', g.ok && g.data.sessions.length === 2 && g.data.v === 1, g.error);
g = post({ action: 'album.get', key: key1.slice(0, -1) + (key1.slice(-1) === 'a' ? 'b' : 'a') });
ok('틀린 키 → FORBIDDEN', !g.ok && g.error.code === 'FORBIDDEN' && /닫혔거나 잘못된/.test(g.error.message), g);
g = post({ action: 'album.get' });
ok('키 없이 → FORBIDDEN', !g.ok && g.error.code === 'FORBIDDEN');
ok('실패는 Log 에(키 앞 4자만)', G.sheet('Log').some(row => row[1] === 'album.get' && row[4] === 'FORBIDDEN'));
ok('Log 에 키 전체를 남기지 않는다', !JSON.stringify(G.sheet('Log')).includes(key1));

// ------------------------------------------------------------------
section('album.photo — 스냅샷에 든 사진만');

G.DRIVE.photos.PH1 = { bytes: Buffer.from([1, 2, 3]), mime: 'image/jpeg' };
G.DRIVE.photos.PH2 = { bytes: Buffer.alloc(4000000, 1), mime: 'image/jpeg' };
const fetchCount = () => G.FETCH.length;

let n0 = fetchCount();
let ph = post({ action: 'album.photo', key: key1, id: 'PH1', size: 800 });
ok('썸네일 → base64', ph.ok && ph.data.dataBase64 === Buffer.from([9, 9, 9]).toString('base64') && ph.data.mime === 'image/jpeg', ph);
const thumbReq = G.FETCH.slice(n0).find(f => /lh3/.test(f.url));
ok('크기 800 으로 바꿔 받는다', thumbReq && /=s800$/.test(thumbReq.url), thumbReq && thumbReq.url);
ok('배포 계정 토큰으로 읽는다', G.FETCH.slice(n0).every(f => f.headers.Authorization === 'Bearer TOKEN-OWNER'));

n0 = fetchCount();
ph = post({ action: 'album.photo', key: key1, id: 'PH1', size: 800 });
ok('같은 사진·크기는 캐시에서(다시 안 받는다)', ph.ok && fetchCount() === n0);
ph = post({ action: 'album.photo', key: key1, id: 'PH1', size: 2000 });
ok('큰 크기는 1600 으로', ph.ok && /=s1600$/.test(G.FETCH[G.FETCH.length - 1].url), G.FETCH[G.FETCH.length - 1].url);

n0 = fetchCount();
ph = post({ action: 'album.photo', key: key1, id: 'PH3', size: 800 });
ok('🔴 승인 안 된 글의 사진(PH3)은 거절', !ph.ok && ph.error.code === 'NOT_FOUND' && fetchCount() === n0, ph);
ph = post({ action: 'album.photo', key: key1, id: '1gqANYDRIVEFILE', size: 800 });
ok('🔴 아무 드라이브 파일 ID 도 거절(읽지도 않는다)', !ph.ok && ph.error.code === 'NOT_FOUND' && fetchCount() === n0);
ph = post({ action: 'album.photo', key: 'nope', id: 'PH1', size: 800 });
ok('틀린 키는 거절', !ph.ok && ph.error.code === 'FORBIDDEN');

fetchMode = 'no-thumb';
G.cache.clear();
ph = post({ action: 'album.photo', key: key1, id: 'PH1', size: 800 });
ok('썸네일이 안 되면 원본', ph.ok && ph.data.dataBase64 === Buffer.from([1, 2, 3]).toString('base64'), ph);
ph = post({ action: 'album.photo', key: key1, id: 'PH2', size: 800 });
ok('원본이 너무 크면 NOT_FOUND(화면은 자리표시)', !ph.ok && ph.error.code === 'NOT_FOUND', ph);
G.DRIVE.missing.push('PH4');
ph = post({ action: 'album.photo', key: key1, id: 'PH4', size: 800 });
ok('지워진 사진은 NOT_FOUND', !ph.ok && ph.error.code === 'NOT_FOUND', ph);
fetchMode = 'thumb';

// ------------------------------------------------------------------
section('끊기 · 다시 만들기');

G.answers.push('YES');
G.fresh();
ok('끊기 → true', run('closeAlbumLink()') === true);
ok('키가 지워진다', !G.props.has('ALBUM_KEY'));
g = post({ action: 'album.get', key: key1 });
ok('옛 링크는 닫힌다', !g.ok && g.error.code === 'FORBIDDEN');
ph = post({ action: 'album.photo', key: key1, id: 'PH1', size: 800 });
ok('옛 링크로 사진도 못 받는다', !ph.ok && ph.error.code === 'FORBIDDEN');
r = build('1');
ok('다시 만들면 새 키', r.isNew === true && r.key !== key1 && /^[0-9a-f]{32}$/.test(r.key));
ok('스냅샷 파일은 그대로 다시 쓴다', r.fileId === file1);
g = post({ action: 'album.get', key: r.key });
ok('새 키로 열린다', g.ok && g.data.sessions.length === 1);

G.answers.push('NO');
G.fresh();
ok('끊기를 물으면 아니오 → 그대로', run('closeAlbumLink()') === false && G.props.get('ALBUM_KEY') === r.key);

section('스냅샷 파일이 지워졌으면');
G.DRIVE.missing.push(file1);
G.cache.clear();
g = post({ action: 'album.get', key: r.key });
ok('album.get → NOT_FOUND', !g.ok && g.error.code === 'NOT_FOUND', g);
r = build('1');
ok('다시 누르면 새 파일을 만든다', r.fileId !== file1 && G.props.get('ALBUM_FILE') === r.fileId);
g = post({ action: 'album.get', key: r.key });
ok('그 뒤 다시 열린다', g.ok);

section('트리거·웹앱 맥락(getUi 없음)');
const G2 = camp({ ui: false });
G2.fresh();
let threw = '';
try { G2.run('buildAlbumLink()'); } catch (e) { threw = String(e.message); }
ok('시트 메뉴에서만', /시트 메뉴에서 실행/.test(threw), threw);

done();
