/**
 * 캠프 보관함 화면 (album.html, D-092).
 *
 * 데이터는 **서버 모의(tests/lib/gas.js)로 만든 진짜 스냅샷**이다 — 메뉴(buildAlbumLink)가 만든 것을
 * album.get 응답으로 그대로 돌려준다. 화면과 서버가 같은 모양을 쓰는지 여기서 같이 본다.
 *
 * 사진 경로 셋:
 *   OK…   드라이브 썸네일이 바로 열린다
 *   PX…   드라이브가 막혀(403) → album.photo 대체 경로로 받는다
 *   GONE  드라이브도 대체 경로도 실패 → "사진을 찾을 수 없습니다"
 * 가짜 이름·가짜 번호만.
 */
const path = require('path');
const { camp } = require('../lib/gas');
const { withBrowser, noHScroll, smallText } = require('../lib/browser');
const { ok, section, done } = require('../lib/check');

const S1 = '10/31(토)';
const S2 = '11/07(토)';

// ------------------------------------------------------------------ 스냅샷 만들기 (서버 모의)

function buildSnapshot() {
  const G = camp();
  const { run } = G;
  G.addPeople([
    ['10/31(토)', '가조장', '1조', '조장', '010-1000-1001', '', 'A코스(배재 시작)'],
    ['10/31(토)', '나조원', '1조', '일반', '010-1000-1002', '', 'A코스(배재 시작)'],
    ['10/31(토)', '다조장', '2조', '조장', '010-1000-2001', '', 'B코스(러시아 시작)'],
    ['10/31(토)', '라조원', '2조', '일반', '010-1000-2002', '', 'B코스(러시아 시작)'],
    ['10/31(토)', '바캠티', '3조', '캠티', '010-1000-3009', '', 'C코스(보구여관 시작)'],
    ['10/31(토)', '사조원', '3조', '일반', '010-1000-3002', '', 'C코스(보구여관 시작)'],
    ['10/31(토)', '아조원', '3조', '일반', '010-1000-3003', '', 'C코스(보구여관 시작)'],
    ['10/31(토)', '자조원', '3조', '일반', '010-1000-3004', '', 'C코스(보구여관 시작)'],
    ['11/07(토)', '차조장', '1조', '조장', '010-2000-1001', '', 'A코스(배재 시작)'],
    ['11/07(토)', '카조원', '1조', '일반', '010-2000-1002', '', 'A코스(배재 시작)']
  ]);
  const routeOf = (c) => JSON.parse(run(`JSON.stringify(routeFor_(${JSON.stringify(c)}))`));
  const A = routeOf('A코스(배재 시작)'), B = routeOf('B코스(러시아 시작)'), C = routeOf('C코스(보구여관 시작)');

  const J = [
    // [ID, 회차, 조, 작성자, 지점, 내용, 사진ID, 상태, 작성일시, 수상]
    ['J01', S1, '1조', '나조원', A[0], '배재학당 앞에서 단체 사진!', 'OK1,PX1', '승인', '2026-10-31T13:10:00+09:00', 'PX1'],
    ['J02', S1, '1조', '가조장', A[1], '두 번째 지점', 'OK2', '승인', '2026-10-31T13:40:00+09:00', ''],
    ['J03', S1, '2조', '라조원', B[0], '러시아 공사관 탑', 'PX2', '승인', '2026-10-31T13:20:00+09:00', ''],
    ['J04', S1, '2조', '다조장', B[1], '사진 없이 쓴 메모 — 오늘 많이 걸었다.\n다리가 아프다', '', '승인', '2026-10-31T14:00:00+09:00', ''],
    ['J05', S1, '3조', '사조원', C[0], '<img src=x onerror="window.__pwned=1"> </script><b>굵게</b>', 'GONE', '승인', '2026-10-31T13:30:00+09:00', ''],
    ['J06', S1, '3조', '바캠티', C[1], '대기 글', 'OK9', '대기', '2026-10-31T13:50:00+09:00', ''],
    ['J07', S1, '2조', '라조원', B[2], '★ 받은 사진', 'OK3', '승인', '2026-10-31T14:30:00+09:00', 'OK3'],
    ['J08', S2, '1조', '카조원', A[0], '11월 7일', 'OK4', '승인', '2026-11-07T14:10:00+09:00', '']
  ];
  run(`${JSON.stringify(J)}.forEach(function (j) {
    var o = { '일지ID': j[0], '참가자ID': 'P', '작성자명': j[3], '지점코드': j[4], '내용': j[5], '사진ID': j[6],
              '사진URL': '', '상태': j[7], '작성일시': j[8], '수상': j[9] };
    o[COL.SESSION] = j[1]; o[COL.GROUP] = j[2];
    appendRow_(SHEETS.JOURNAL, o);
  });`);

  const T = (d, hm) => d + 'T' + hm + ':00+09:00';
  const D1 = '2026-10-31', D2 = '2026-11-07';
  const P = [
    // [회차, 조, 지점, 상태, 도착, 완료, 점수]
    [S1, '1조', A[0], '완료', T(D1, '13:00'), T(D1, '13:20'), 90],
    [S1, '1조', A[1], '완료', T(D1, '13:30'), T(D1, '13:55'), 80],
    [S1, '1조', A[2], '완료', T(D1, '14:05'), T(D1, '14:25'), ''],
    [S1, '1조', A[3], '완료', T(D1, '14:35'), T(D1, '14:55'), ''],
    [S1, '2조', B[0], '완료', T(D1, '13:05'), T(D1, '13:30'), ''],
    [S1, '2조', B[1], '완료', T(D1, '13:40'), T(D1, '14:05'), ''],
    [S1, '2조', B[2], '완료', T(D1, '14:15'), T(D1, '14:35'), ''],
    [S1, '2조', B[3], '완료', T(D1, '14:45'), T(D1, '15:05'), ''],
    [S1, '3조', C[0], '완료', T(D1, '13:25'), T(D1, '13:45'), ''],
    [S1, '3조', C[1], '도착', T(D1, '13:55'), '', ''],
    [S2, '1조', A[0], '완료', T(D2, '14:00'), T(D2, '14:20'), '']
  ];
  run(`${JSON.stringify(P)}.forEach(function (p, i) {
    var o = { '기록ID': 'R' + i, '지점코드': p[2], '상태': p[3], '도착시각': p[4], '완료시각': p[5], '퀴즈점수': p[6] };
    o[COL.SESSION] = p[0]; o[COL.GROUP] = p[1];
    appendRow_(SHEETS.PROGRESS, o);
  });
  readTable_(SHEETS.TEAMS).forEach(function (r) {
    if (rowTeamKey_(r) === teamKey_(${JSON.stringify(S1)}, '1조')) updateRow_(SHEETS.TEAMS, r.__row, { '색상': '#2563eb', '조이름': '독수리' });
    // 조이름을 "2조 정동" 처럼 조 번호까지 적은 경우 — 화면이 "2조 2조 정동" 으로 겹쳐 쓰면 안 된다
    if (rowTeamKey_(r) === teamKey_(${JSON.stringify(S1)}, '2조')) updateRow_(SHEETS.TEAMS, r.__row, { '조이름': '2조 정동' });
  });`);

  G.answers.push('1,2');
  G.fresh();
  const r = JSON.parse(run('JSON.stringify(buildAlbumLink())'));
  const file = G.DRIVE.files.find(f => f.name === '정동캠프 보관함 데이터.json');
  const cpNames = Object.fromEntries(JSON.parse(file.content).checkpoints.map(c => [c.code, c.name]));
  return { key: r.key, snap: JSON.parse(file.content), A, B, C, cpNames };
}

const FX = buildSnapshot();
const KEY = FX.key;
const API = /^https:\/\/script\.google\.com\//;

const svg = (label, color) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${color}"/>` +
  `<text x="200" y="210" font-size="40" text-anchor="middle" fill="#fff">${label}</text></svg>`);

const SHOTS = process.env.ALBUM_SHOTS;   // 사람이 볼 스크린샷 폴더(선택)

withBrowser(async ({ errors, base, browser, open }) => {

  /** album.html 을 연다. calls 에 서버 요청이 쌓인다. */
  async function openAlbum(o) {
    o = o || {};
    const ctx = await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, timezoneId: 'Asia/Seoul', deviceScaleFactor: o.dpr || 1 });
    const page = await ctx.newPage();
    const calls = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    await page.route('https://fonts.**', r => r.abort());
    await page.route('https://drive.google.com/**', r => {
      const id = new URL(r.request().url()).searchParams.get('id') || '';
      if (/^OK/.test(id)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg(id, '#3f7d5a') });
      return r.fulfill({ status: 403, contentType: 'text/html', body: 'forbidden' });
    });
    await page.route(API, async r => {
      const body = JSON.parse(r.request().postData() || '{}');
      calls.push(body);
      const reply = (o.reply && o.reply(body)) || defaultReply(body);
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reply) });
    });
    await page.goto(base + '/album.html' + (o.hash === undefined ? '#k=' + KEY : o.hash), { waitUntil: 'networkidle' });
    return { page, calls, ctx };
  }

  function defaultReply(body) {
    if (body.action === 'album.get') {
      return body.key === KEY ? { ok: true, data: FX.snap } : { ok: false, error: { code: 'FORBIDDEN', message: '닫혔거나 잘못된 보관함 링크입니다.' } };
    }
    if (body.action === 'album.photo') {
      if (body.key !== KEY) return { ok: false, error: { code: 'FORBIDDEN', message: 'x' } };
      if (/^PX/.test(body.id)) return { ok: true, data: { id: body.id, mime: 'image/svg+xml', dataBase64: svg(body.id, '#984534').toString('base64') } };
      return { ok: false, error: { code: 'NOT_FOUND', message: '사진을 찾을 수 없습니다.' } };
    }
    return { ok: false, error: { code: 'BAD_REQUEST', message: '?' } };
  }

  const count = (page, sel) => page.$$eval(sel, els => els.length);
  const texts = (page, sel) => page.$$eval(sel, els => els.map(e => e.textContent.trim()));
  const s1 = FX.snap.sessions[0];
  const approved1 = s1.journals;
  const expectCards = approved1.reduce((n, j) => n + Math.max(1, j.photos.length), 0);

  // ----------------------------------------------------------------
  section('열기 · 사진 벽');
  let { page, calls, ctx } = await openAlbum();
  await page.waitForSelector('.pol');
  ok('서버에 album.get 한 번 — 키를 실어', calls.filter(c => c.action === 'album.get').length === 1 && calls[0].key === KEY, calls);
  ok('토큰을 싣지 않는다(익명)', !('token' in calls[0]));
  ok('제목은 스냅샷의 캠프 이름', (await page.textContent('#albumTitle')) === FX.snap.title, await page.textContent('#albumTitle'));
  ok('회차 탭 둘', (await texts(page, '.album-tab')).join('|') === S1 + '|' + S2, await texts(page, '.album-tab'));
  ok('카드 수 = 사진마다 한 장 + 사진 없는 글 한 장(승인만)', (await count(page, '.album-wall .pol')) === expectCards, [await count(page, '.album-wall .pol'), expectCards]);
  ok('메모지 카드 하나(사진 없는 글)', (await count(page, '.album-wall .pol--memo')) === 1);
  ok('★ 스티커 둘(PX1·OK3)', (await count(page, '.album-wall .pol__star')) === 2);
  ok('대기 글(OK9)은 없다', !(await page.$('img[data-photo="OK9"]')));
  const firstCap = (await texts(page, '.album-wall .pol__cap'))[0];
  ok('캡션: 조(이름) · 지점', firstCap === '1조 독수리 · ' + FX.cpNames[FX.A[0]], firstCap);
  const firstMeta = (await texts(page, '.album-wall .pol__meta'))[0];
  ok('작게: 날짜 시각 · 작성자', firstMeta === '10.31 13:10 · 나조원', firstMeta);
  ok('여러 장이면 1/2 표시', (await texts(page, '.album-wall .pol__count')).includes('1/2'));
  ok('카드마다 기울기가 정해져 있다(같은 값 아님)', (await page.$$eval('.album-wall .pol', els => new Set(els.map(e => e.style.getPropertyValue('--tilt'))).size)) > 2);
  ok('개수 줄', /사진 6장 · 글 6편/.test(await page.textContent('.album-count')), await page.textContent('.album-count'));

  section('사진 — 바로 · 대체 경로 · 못 찾음');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForFunction(() => {
    const px = document.querySelector('img[data-photo="PX1"]');
    const gone = document.querySelector('[data-photo="GONE"]');
    return px && /^data:image\/svg\+xml;base64,/.test(px.src) && gone && gone.parentNode.classList.contains('is-missing');
  }, null, { timeout: 8000 }).catch(() => {});
  ok('OK 사진은 드라이브 주소 그대로', /drive\.google\.com\/thumbnail\?id=OK1&sz=w800/.test(await page.getAttribute('img[data-photo="OK1"]', 'src')));
  ok('막힌 사진(PX1)은 album.photo 로 받아 data URL', /^data:image\/svg\+xml;base64,/.test(await page.getAttribute('img[data-photo="PX1"]', 'src')));
  ok('못 찾는 사진(GONE)은 자리표시', await page.$eval('[data-photo="GONE"]', el => el.parentNode.classList.contains('is-missing') && el.hidden));
  const photoCalls = calls.filter(c => c.action === 'album.photo');
  ok('대체 경로는 막힌 사진에만(OK 는 안 부른다)', photoCalls.length > 0 && photoCalls.every(c => /^(PX|GONE)/.test(c.id)), photoCalls.map(c => c.id));
  ok('대체 경로는 키·크기 800 을 싣는다', photoCalls.every(c => c.key === KEY && c.size === 800));
  ok('같은 사진을 두 번 부르지 않는다', new Set(photoCalls.map(c => c.id + c.size)).size === photoCalls.length);

  section('글은 글자로');
  ok('일지 글의 HTML 이 실행되지 않는다', await page.evaluate(() => window.__pwned === undefined));
  ok('<b> 가 태그로 들어가지 않는다', !(await page.$('.album-wall b, #lightbox b')));

  section('거르기');
  await page.selectOption('select[data-filter="group"]', '2조');
  ok('2조만', (await texts(page, '.album-wall .pol__cap')).every(t => t.startsWith('2조 정동 · ')) && (await count(page, '.album-wall .pol')) === 3,
    await texts(page, '.album-wall .pol__cap'));
  await page.selectOption('select[data-filter="group"]', '');
  // "★ 수상만" 거르기는 뺐다(12/03 운영자 요청). ★ 스티커·크게 보기 "★ 수상작" 은 그대로(위·아래에서 본다).
  ok('거르기는 조·지점 둘뿐 — "수상만" 체크가 없다',
    !(await page.$('input[data-filter="star"]')) && !/수상만/.test(await page.textContent('.album-filters')) &&
    (await count(page, '.album-filters [data-filter]')) === 2, await page.textContent('.album-filters'));
  await page.selectOption('select[data-filter="cp"]', FX.A[0]);
  ok('지점 거르기', (await texts(page, '.album-wall .pol__cap')).every(t => t.endsWith(FX.cpNames[FX.A[0]])));
  await page.selectOption('select[data-filter="cp"]', '');
  ok('거르기를 풀면 전부', (await count(page, '.album-wall .pol')) === expectCards);

  section('크게 보기');
  const opener = await page.$('.album-wall .pol');
  await opener.click();
  await page.waitForSelector('#lightbox:not([hidden]) .lb__cap');
  ok('사진·캡션·위치', /1조 독수리/.test(await page.textContent('.lb__cap')) && /1 \/ 7/.test(await page.textContent('.lb__pos')),
    [await page.textContent('.lb__cap'), await page.textContent('.lb__pos')]);
  ok('크게 보기는 1600 크기', /sz=w1600/.test(await page.getAttribute('.lb__photo img', 'src') || ''));
  ok('사진과 함께 글 전체', /배재학당 앞에서 단체 사진/.test(await page.textContent('.lb__text')));
  ok('닫기 단추에 초점', await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('lb__close')));
  await page.keyboard.press('ArrowRight');
  ok('→ 다음', /2 \/ 7/.test(await page.textContent('.lb__pos')) && /★ 수상작/.test(await page.textContent('.lb__cap')));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  ok('← 처음에서 마지막으로 돈다', /7 \/ 7/.test(await page.textContent('.lb__pos')));
  ok('390px 크게 보기도 가로 넘침 없음', await noHScroll(page));
  await page.keyboard.press('Escape');
  ok('Esc 로 닫힌다', await page.$eval('#lightbox', el => el.hidden));
  ok('닫으면 누른 카드로 초점이 돌아간다', await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('pol')));
  // 메모지 카드 크게 보기 — 글자 그대로(줄바꿈 유지)
  await page.click('.album-wall .pol--memo');
  await page.waitForSelector('.lb__memo');
  ok('메모지는 글 전체를 크게', /다리가 아프다/.test(await page.textContent('.lb__memo')));
  await page.click('.lb__close');
  // 위험한 글도 크게 보기에서 글자로
  await page.click('.album-wall .pol:has([data-photo="GONE"])');
  await page.waitForSelector('.lb__text');
  ok('크게 보기에서도 HTML 이 글자로 보인다', (await page.textContent('.lb__text')).includes('<img src=x') && await page.evaluate(() => window.__pwned === undefined));
  await page.keyboard.press('Escape');

  section('390px');
  ok('사진 벽 가로 넘침 없음', await noHScroll(page));
  ok('13px 미만 글자 없음', (await smallText(page)).length === 0, await smallText(page));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'album-wall-390.png'), fullPage: false });

  section('조별 기록');
  await page.click('[data-view="teams"]');
  await page.waitForSelector('.team-rec');
  ok('조 카드 셋(10/31)', (await count(page, '.team-rec')) === 3);
  const cards = await page.$$eval('.team-rec', els => els.map(e => ({
    name: e.querySelector('.team-rec__name').textContent, who: e.querySelector('.team-rec__who').textContent,
    total: e.querySelector('.team-rec__total').textContent, score: (e.querySelector('.team-rec__score') || {}).textContent || '',
    stops: Array.from(e.querySelectorAll('.team-rec__stop')).map(li => li.textContent), color: e.style.getPropertyValue('--team'),
    pics: e.querySelectorAll('.pol--small').length
  })));
  const c1 = cards.find(c => c.name.startsWith('1조')), c2 = cards.find(c => c.name.startsWith('2조')), c3 = cards.find(c => c.name.startsWith('3조'));
  // 손계산: 1조 13:00 → 14:55 = 115분, 2조 13:05 → 15:05 = 120분, 3조 한 곳만 → 순위 없음
  ok('1조: 소요 1시간 55분 · 🥇 1위', c1.total === '⏱ 소요 1시간 55분 · 🥇 1위', c1.total);
  ok('2조: 소요 2시간 0분 · 🥈 2위', c2.total === '⏱ 소요 2시간 0분 · 🥈 2위', c2.total);
  ok('3조: 한 곳만 완료 — 순위에 없음(시각이 있어도)', c3.total === '코스 1/4곳 완료 — 순위에 없음', c3.total);
  ok('조이름에 조 번호가 있으면 겹쳐 쓰지 않는다', c2.name === '2조 정동', c2.name);
  ok('진행자·인원(조원 이름은 없다)', c1.who === '조장 가조장 · 2명' && c3.who === '캠티 바캠티 · 4명' && !/나조원|사조원/.test(c1.who + c3.who), [c1.who, c3.who]);
  ok('지점마다 도착 → 완료 · 머문 분', c1.stops[0] === FX.cpNames[FX.A[0]] + '13:00 → 13:20 · 20분 · ⭐ 90점', c1.stops[0]);
  ok('도착만 한 지점', c3.stops[1] === FX.cpNames[FX.C[1]] + '13:55 도착', c3.stops[1]);
  ok('기록 없는 지점', c3.stops[2] === FX.cpNames[FX.C[2]] + '기록 없음', c3.stops[2]);
  ok('점수가 있으면 합계', c1.score === '⭐ 점수 합계 170점 · 2곳' && c2.score === '', [c1.score, c2.score]);
  ok('조 색 띠', c1.color === '#2563eb', c1.color);
  ok('그 조의 사진(작게)', c1.pics === 3 && c3.pics === 1, cards.map(c => c.pics));
  await page.click('.team-rec .pol--small');
  await page.waitForSelector('#lightbox:not([hidden])');
  ok('작은 사진을 누르면 그 조 사진만 넘긴다', /1 \/ 3/.test(await page.textContent('.lb__pos')), await page.textContent('.lb__pos'));
  await page.keyboard.press('Escape');
  ok('조별 기록 가로 넘침 없음', await noHScroll(page));
  ok('조별 기록 13px 미만 없음', (await smallText(page)).length === 0, await smallText(page));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'album-teams-390.png'), fullPage: false });

  section('회차 바꾸기 · 일정표');
  await page.click('[data-view="wall"]');
  await page.click('.album-tab[data-session="1"]');
  ok('11/07 사진 하나', (await count(page, '.album-wall .pol')) === 1 && (await page.$('img[data-photo="OK4"]')) !== null);
  ok('일정표는 접혀 있다', await page.$eval('.album-tl', el => !el.open));
  await ctx.close();

  section('닫힌 링크 · 키 없음 · 연결 실패');
  ({ page, calls, ctx } = await openAlbum({ hash: '#k=0123456789abcdef0123456789abcdef' }));
  await page.waitForSelector('.album-msg');
  ok('닫힌 링크 안내', /닫혔거나 잘못된 보관함 링크입니다/.test(await page.textContent('.album-msg__title')));
  ok('다시 시도 단추 없음(다시 해도 같다)', !(await page.$('[data-act="retry"]')));
  await ctx.close();

  ({ page, calls, ctx } = await openAlbum({ hash: '' }));
  await page.waitForSelector('.album-msg');
  ok('키 없이 열면 안내만 — 서버를 부르지 않는다', /보관함 링크로 열어 주세요/.test(await page.textContent('.album-msg__title')) && calls.length === 0, calls);
  await ctx.close();

  let fail = true;
  ({ page, calls, ctx } = await openAlbum({ reply: (b) => (fail && b.action === 'album.get' ? { ok: false, error: { code: 'SERVER_ERROR', message: '서버가 잠시 응답하지 않았습니다.' } } : null) }));
  await page.waitForSelector('[data-act="retry"]');
  ok('연결 실패 → 다시 시도', /열지 못했습니다/.test(await page.textContent('.album-msg__title')));
  fail = false;
  await page.click('[data-act="retry"]');
  await page.waitForSelector('.album-wall .pol');
  ok('다시 시도하면 열린다', (await count(page, '.album-wall .pol')) === expectCards);
  await ctx.close();

  if (SHOTS) {
    const big = await openAlbum({ width: 1280, dpr: 2 });
    await big.page.waitForSelector('.pol');
    await big.page.waitForTimeout(800);
    await big.page.screenshot({ path: path.join(SHOTS, 'album-wall-1280.png') });
    await big.page.click('.album-wall .pol');
    await big.page.waitForTimeout(400);
    await big.page.screenshot({ path: path.join(SHOTS, 'album-lightbox-1280.png') });
    await big.ctx.close();
  }

  section('데모 — 보관함 모드 (가짜 데이터)');
  const demo = await open({ mode: 'album' });
  await demo.waitForSelector('.album-wall .pol');
  const demoCards = await count(demo, '.album-wall .pol');
  // 데모 10/31 승인 글: J0001(사진 1) · J0002(사진 없음) · J0003(사진 1) · J0005(사진 3) = 6장
  ok('데모 사진 벽 6장(승인 글만)', demoCards === 6, demoCards);
  ok('데모 사진은 가짜 사진 그대로(드라이브를 부르지 않는다)', await demo.$$eval('.album-wall img', els => els.every(i => /^data:image\/svg/.test(i.src))));
  ok('데모: 조이름이 겹쳐 쓰이지 않는다("1조 1조 배재" 아님)', !(await texts(demo, '.album-wall .pol__cap')).some(t => /1조 1조/.test(t)));
  ok('데모: 탭바 없음', await demo.$eval('#tabbar', el => el.hidden));
  await demo.click('[data-view="teams"]');
  await demo.waitForSelector('.team-rec');
  const demoTotals = await texts(demo, '.team-rec__total');
  // 데모 4조 13:40 → 15:18 = 98분, 3조는 세 곳만 → 순위 없음
  ok('데모 4조: 1시간 38분 🥇', demoTotals.some(t => t === '⏱ 소요 1시간 38분 · 🥇 1위'), demoTotals);
  ok('데모 조별 기록 390px 넘침 없음', await noHScroll(demo));
  await demo.context().close();

  ok('페이지 오류 없음', errors.length === 0, errors);
}).then(done, e => { console.error(e); process.exit(1); });
