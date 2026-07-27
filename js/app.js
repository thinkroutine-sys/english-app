import * as S from './storage.js';
import { grade, dueQueue, weakest } from './srs.js';
import * as G from './games.js';
import { $, el, esc, shuffle, speak, speakBtn, orderMap, whyBox, walkthrough, progressBar, emptyState } from './ui.js';

const D = { curriculum: null, vocab: null, principles: null, topics: null, topicData: {} };
let P = {};        // 원리 id -> 원리
let ALL = [];      // 모든 트랙의 표현을 모은 것 (복습·원리 인덱스용)
let tab = 'today';

/* ---------- 데이터 헬퍼 ---------- */
const dayData = (n) => D.curriculum.days.find((d) => d.day === n);
const vocabFor = (n) => D.vocab.days.find((d) => d.day === n)?.words ?? [];

function currentDay() {
  const total = D.curriculum.days.length;
  const n = S.daysBetween(S.load().startedAt, S.today()) + 1;
  return ((n - 1) % total) + 1;
}

function collectAll() {
  const out = [...D.curriculum.days.flatMap((d) => d.expressions)];
  Object.values(D.topicData).forEach((t) => {
    if (!t) return;
    (t.situations ?? []).forEach((s) => out.push(...(s.expressions ?? [])));
    (t.issues ?? []).forEach((i) => out.push(...(i.expressions ?? [])));
  });
  return out;
}

/* ---------- 학습 세션 ---------- */
/* 표현 카드 → 순서맞추기 → 뜻고르기 → 짝맞추기 → 문장쓰기 → 보카 → 결과 */
function session({ title, expressions, vocab = [], dayNo = null, onExit }) {
  const items = expressions;
  const phases = [];

  items.forEach((e) => phases.push({ kind: 'card', exp: e }));
  items.forEach((e) => phases.push({ kind: 'order', exp: e }));
  items.forEach((e) => phases.push({ kind: 'choice', exp: e }));
  if (items.length >= 3) phases.push({ kind: 'match' });
  shuffle(items).slice(0, 3).forEach((e) => phases.push({ kind: 'write', exp: e }));
  vocab.slice(0, 4).forEach((w) => phases.push({ kind: 'vcard', word: w }));
  vocab.slice(0, 4).forEach((w) => phases.push({ kind: 'spell', word: w }));

  let i = 0, correct = 0, asked = 0;
  const root = $('#app');

  function result(ok, exp) {
    asked += 1;
    if (ok) { correct += 1; S.addXp(10); }
    if (exp) grade(exp.id, ok);
    next.disabled = false;
  }

  const next = el('<button class="wide">다음</button>');
  next.onclick = () => { i += 1; render(); };

  function render() {
    if (i >= phases.length) return finish();
    root.innerHTML = '';
    root.append(progressBar(i, phases.length));

    const bar = el('<div class="row sess-head"></div>');
    bar.append(el(`<span class="eyebrow">${esc(title)}</span>`));
    const x = el('<button class="ghost sm-btn">그만하기</button>');
    x.onclick = onExit;
    bar.append(x);
    root.append(bar);

    const p = phases[i];
    const stage = el('<div></div>');
    root.append(stage);
    next.disabled = false;
    next.textContent = '다음';

    if (p.kind === 'card') expressionCard(stage, p.exp);
    else if (p.kind === 'vcard') vocabCard(stage, p.word);
    else if (p.kind === 'order') { next.disabled = true; G.wordOrder(stage, p.exp, (ok) => result(ok, p.exp)); }
    else if (p.kind === 'choice') { next.disabled = true; G.meaningChoice(stage, p.exp, items, (ok) => result(ok, p.exp)); }
    else if (p.kind === 'match') {
      next.disabled = true;
      G.matchPairs(stage, items, (c, t) => { correct += c; asked += t; S.addXp(c * 10); next.disabled = false; });
    } else if (p.kind === 'write') {
      next.disabled = true;
      const lv = Math.min(S.getItem(p.exp.id).box, 2);
      G.writing(stage, p.exp, lv, (ok) => result(ok, p.exp));
    } else if (p.kind === 'spell') {
      next.disabled = true;
      G.spelling(stage, p.word, (ok) => result(ok, null));
    }

    root.append(next);
  }

  function finish() {
    const rate = asked ? correct / asked : 1;
    const stars = rate >= 0.9 ? 3 : rate >= 0.6 ? 2 : 1;
    if (dayNo) S.completeDay(dayNo, stars);
    S.touchStreak();
    S.addXp(stars * 20);
    root.innerHTML = '';
    root.append(el(`<div class="card done-card">
      <div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <h1>${asked}문제 중 ${correct}개 정답</h1>
      <p class="sub">틀린 것은 복습 목록에 자동으로 들어갔어요.</p>
    </div>`));
    const b = el('<button class="wide">끝내기</button>');
    b.onclick = onExit;
    root.append(b);
  }

  render();
}

function expressionCard(stage, exp) {
  const front = el(`<div class="card tap flash" tabindex="0">
    <div class="row"><div class="en-text big">${esc(exp.en)}</div></div>
    <p class="sub">탭하면 뜻과 어순이 열려요</p></div>`);
  front.querySelector('.row').append(speakBtn(exp.en));
  const open = () => {
    stage.innerHTML = '';
    const c = el('<div class="card"></div>');
    c.append(el(`<div class="en-text big">${esc(exp.en)}</div>`));
    c.append(el(`<div class="ko-line">${esc(exp.ko)}</div>`));
    const tbl = el('<table class="gloss"></table>');
    exp.chunks.forEach((ch) => {
      const tr = el(`<tr><td>${esc(ch.en)}</td><td>${esc(ch.ko)}</td><td></td></tr>`);
      tr.lastElementChild.append(speakBtn(ch.en, true));
      tbl.append(tr);
    });
    c.append(tbl, orderMap(exp), whyBox(exp, P));
    stage.append(c);
  };
  front.onclick = open;
  front.onkeydown = (e) => { if (e.key === 'Enter') open(); };
  stage.append(front);
  speak(exp.en);
}

function vocabCard(stage, w) {
  const c = el('<div class="card tap flash" tabindex="0"></div>');
  const row = el(`<div class="row"><div class="en-text big">${esc(w.w)}</div></div>`);
  row.append(speakBtn(w.w));
  c.append(row, el('<p class="sub">탭하면 뜻과 예문이 열려요</p>'));
  c.onclick = () => {
    c.innerHTML = '';
    const r = el(`<div class="row"><div class="en-text big">${esc(w.w)}</div></div>`);
    r.append(speakBtn(w.w));
    c.append(r);
    c.append(el(`<div class="ko-line">${esc(w.ko)} <span class="pill">${esc(w.pos)}</span></div>`));
    const ex = el(`<div class="exbox"><div class="en-text">${esc(w.ex)}</div><div class="sub">${esc(w.exKo)}</div></div>`);
    ex.append(speakBtn(w.ex, true));
    c.append(ex);
  };
  stage.append(c);
  speak(w.w);
}

/* ---------- 탭 1: 오늘 ---------- */
function screenToday() {
  const root = $('#app');
  root.innerHTML = '';
  const s = S.load();
  const day = currentDay();
  const d = dayData(day);

  root.append(el(`<span class="eyebrow">트랙 A · 정석 커리큘럼</span>`));
  const c = el(`<div class="card tap hero" tabindex="0">
    <span class="pill">DAY ${String(day).padStart(2, '0')} / ${D.curriculum.days.length}</span>
    <h1>${esc(d.theme)}</h1>
    <p class="sub">표현 ${d.expressions.length}개 · 단어 ${vocabFor(day).length}개 ${S.isDayDone(day) ? '· <span class="done">오늘 완료</span>' : ''}</p>
  </div>`);
  c.onclick = () => session({
    title: d.theme, expressions: d.expressions, vocab: vocabFor(day), dayNo: day, onExit: () => go('today'),
  });
  root.append(c);

  root.append(el('<span class="eyebrow sect">트랙 B · 주제별 큐레이션</span>'));
  D.topics.topics.forEach((t) => {
    const data = D.topicData[t.id];
    const fresh = t.kind === 'news' ? (data?.issues?.length ?? 0) : (data?.situations?.length ?? 0);
    const card = el(`<div class="card tap" tabindex="0">
      <div class="row"><div>
        <h2>${esc(t.name)}</h2><p class="sub">${esc(t.desc)}</p>
      </div><span class="pill${fresh ? '' : ' muted'}">${t.kind === 'news' ? (fresh ? '오늘 도착' : '준비 중') : `${fresh}개 상황`}</span></div>
    </div>`);
    card.onclick = () => (t.kind === 'news' ? screenNews(t) : screenFixed(t));
    root.append(card);
  });
}

/* ---------- 주제: 고정형 (여행·일상) ---------- */
function screenFixed(topic) {
  const root = $('#app');
  root.innerHTML = '';
  root.append(backBtn(), el(`<h1>${esc(topic.name)}</h1>`));
  root.append(el('<p class="sub sect-sub">순서 없이 필요한 상황부터 골라 학습하세요.</p>'));

  const data = D.topicData[topic.id];
  const sits = data?.situations ?? [];
  if (!sits.length) {
    root.append(emptyState('아직 상황이 없어요', `data/${topic.id}.json 의 situations 에 상황을 추가하면 여기에 나타납니다.`));
    return;
  }
  sits.forEach((sit) => {
    const c = el(`<div class="card tap" tabindex="0"><div class="row">
      <div><h2>${esc(sit.name)}</h2><p class="sub">표현 ${sit.expressions.length}개</p></div>
      <span class="pill">→</span></div></div>`);
    c.onclick = () => session({
      title: `${topic.name} · ${sit.name}`,
      expressions: sit.expressions,
      vocab: sit.vocab ?? [],
      onExit: () => screenFixed(topic),
    });
    root.append(c);
  });
}

/* ---------- 주제: 뉴스형 (AI·경제) ---------- */
function screenNews(topic) {
  const root = $('#app');
  root.innerHTML = '';
  root.append(backBtn(), el(`<h1>${esc(topic.name)}</h1>`));

  const data = D.topicData[topic.id];
  const issues = data?.issues ?? [];

  if (!issues.length) {
    root.append(emptyState(
      '아직 콘텐츠가 없어요',
      '이 트랙은 매일 아침 뉴스에서 학습 카드가 자동으로 만들어집니다. 자동 생성이 연결되면 여기에 그날의 헤드라인과 문장이 들어와요.'
    ));
    root.append(el(`<div class="card ghost-card">
      <span class="omlabel">들어올 내용</span>
      <ul class="plan">
        <li>오늘의 헤드라인과 한국어 뜻</li>
        <li>이게 왜 뉴스인지 배경 두 문장</li>
        <li>초보자용으로 다시 쓴 핵심 문장 3개</li>
        <li>끊어읽기 5단계 워크스루 1개</li>
        <li>주제 어휘 6개</li>
        <li>원문 문장과 출처 링크</li>
      </ul>
    </div>`));
    return;
  }

  issues.slice().reverse().forEach((iss) => {
    const c = el(`<div class="card tap" tabindex="0">
      <span class="pill">${esc(iss.date)}</span>
      <div class="en-text big" style="margin-top:8px">${esc(iss.headline)}</div>
      <div class="ko-line">${esc(iss.headlineKo)}</div>
    </div>`);
    c.onclick = () => screenIssue(topic, iss);
    root.append(c);
  });
}

function screenIssue(topic, iss) {
  const root = $('#app');
  root.innerHTML = '';
  const back = el('<button class="ghost sm-btn">← 목록</button>');
  back.onclick = () => screenNews(topic);
  root.append(back);

  root.append(el(`<span class="eyebrow">${esc(iss.date)}</span>`));
  root.append(el(`<h1 class="en-text">${esc(iss.headline)}</h1>`));
  root.append(el(`<div class="ko-line big">${esc(iss.headlineKo)}</div>`));
  if (iss.background) root.append(el(`<div class="card bg-note"><p>${esc(iss.background)}</p></div>`));

  const wt = (iss.expressions ?? []).find((e) => e.id === iss.walkthroughId) ?? iss.expressions?.[0];
  if (wt) root.append(walkthrough(wt));

  if (iss.original) {
    root.append(el(`<div class="card orig"><span class="omlabel">원문은 이렇게 생겼어요</span>
      <div class="en-text">${esc(iss.original)}</div>
      <p class="sub">길어져도 구조는 같습니다. 위에서 익힌 순서 그대로 끊어 읽어보세요.</p></div>`));
  }

  const start = el('<button class="wide">학습 시작</button>');
  start.onclick = () => session({
    title: topic.name,
    expressions: iss.expressions ?? [],
    vocab: iss.vocab ?? [],
    onExit: () => screenIssue(topic, iss),
  });
  root.append(start);

  if (iss.source?.url) {
    root.append(el(`<p class="sub src">출처: <a href="${esc(iss.source.url)}" target="_blank" rel="noopener">${esc(iss.source.name ?? '원문 보기')}</a></p>`));
  }
}

/* ---------- 탭 2: 복습 ---------- */
function screenReview() {
  const root = $('#app');
  root.innerHTML = '';
  root.append(el('<span class="eyebrow">REVIEW</span><h1>복습</h1>'));

  let q = dueQueue(ALL, 10);
  let why = '오늘 다시 볼 차례가 된 표현이에요.';
  if (!q.length) { q = weakest(ALL, 10); why = '복습일은 아직이지만 자주 틀린 표현이에요.'; }

  if (!q.length) {
    root.append(emptyState('복습할 표현이 아직 없어요',
      '학습을 마치면 하루 뒤, 사흘 뒤, 일주일 뒤 순서로 다시 나타납니다.'));
    return;
  }

  root.append(el(`<p class="sub sect-sub">${esc(why)}</p>`));
  const c = el(`<div class="card tap hero" tabindex="0">
    <h1>${q.length}개</h1><p class="sub">지금 복습하기</p></div>`);
  c.onclick = () => session({ title: '복습', expressions: q, onExit: () => go('review') });
  root.append(c);

  const wrong = ALL.filter((e) => S.getItem(e.id).wrong >= 2);
  if (wrong.length) {
    root.append(el('<span class="eyebrow sect">오답 노트</span>'));
    wrong.slice(0, 10).forEach((e) => {
      const it = S.getItem(e.id);
      const row = el(`<div class="card"><div class="row"><div>
        <div class="en-text">${esc(e.en)}</div><div class="sub">${esc(e.ko)}</div></div>
        <span class="pill no-pill">${it.wrong}회</span></div></div>`);
      row.querySelector('.row').insertBefore(speakBtn(e.en, true), row.querySelector('.pill'));
      root.append(row);
    });
  }
}

/* ---------- 탭 3: 원리 ---------- */
function screenPrinciples() {
  const root = $('#app');
  root.innerHTML = '';
  root.append(el('<span class="eyebrow">PRINCIPLES</span><h1>원리로 보기</h1>'));
  root.append(el('<p class="sub sect-sub">문장을 외우는 대신, 규칙 하나가 어떤 문장들에서 반복되는지 확인해 보세요.</p>'));

  D.principles.principles.forEach((p) => {
    const used = ALL.filter((e) => e.principleId === p.id);
    const seen = used.filter((e) => S.getItem(e.id).seen > 0);
    const wrong = seen.reduce((a, e) => a + S.getItem(e.id).wrong, 0);
    const tries = seen.reduce((a, e) => a + S.getItem(e.id).seen, 0);
    const acc = tries ? Math.round(((tries - wrong) / tries) * 100) : null;

    const c = el(`<div class="card tap" tabindex="0"><div class="row">
      <div><span class="eyebrow">${p.no}</span><h2>${esc(p.name)}</h2><p class="sub">${esc(p.short)}</p></div>
      <div class="right">
        <span class="pill">${used.length}</span>
        ${acc !== null ? `<span class="acc ${acc < 70 ? 'low' : ''}">${acc}%</span>` : ''}
      </div></div></div>`);
    c.onclick = () => screenPrincipleDetail(p, used);
    root.append(c);
  });
}

function screenPrincipleDetail(p, used) {
  const root = $('#app');
  root.innerHTML = '';
  const back = el('<button class="ghost sm-btn">← 원리 목록</button>');
  back.onclick = screenPrinciples;
  root.append(back);
  root.append(el(`<span class="eyebrow">원리 ${p.no}</span><h1>${esc(p.name)}</h1>`));
  root.append(el(`<div class="why"><p>${esc(p.why)}</p><p class="trap">${esc(p.trap)}</p></div>`));

  const ex = el('<div class="card"></div>');
  ex.append(el('<span class="omlabel">대표 예문</span>'));
  const r = el(`<div class="row"><div><div class="en-text big">${esc(p.example.en)}</div><div class="ko-line">${esc(p.example.ko)}</div></div></div>`);
  r.append(speakBtn(p.example.en));
  ex.append(r);
  root.append(ex);

  root.append(el(`<span class="eyebrow sect">이 원리가 쓰인 표현 ${used.length}개</span>`));
  used.forEach((e) => {
    const c = el(`<div class="card"><div class="row">
      <div><div class="en-text">${esc(e.en)}</div><div class="sub">${esc(e.ko)}</div></div></div></div>`);
    c.querySelector('.row').append(speakBtn(e.en, true));
    root.append(c);
  });
}

/* ---------- 탭 4: 기록 ---------- */
function screenStats() {
  const root = $('#app');
  root.innerHTML = '';
  const s = S.load();
  root.append(el('<span class="eyebrow">STATS</span><h1>내 기록</h1>'));

  const seen = ALL.filter((e) => S.getItem(e.id).seen > 0).length;
  root.append(el(`<div class="grid4">
    <div class="stat"><b>${s.streak}</b><span>연속 학습일</span></div>
    <div class="stat"><b>${s.xp}</b><span>총 XP</span></div>
    <div class="stat"><b>${seen}</b><span>익힌 표현</span></div>
    <div class="stat"><b>${Object.keys(s.days).length}</b><span>완료한 일차</span></div>
  </div>`));

  root.append(el('<span class="eyebrow sect">원리별 정답률</span>'));
  const chart = el('<div class="card"></div>');
  let any = false;
  D.principles.principles.forEach((p) => {
    const used = ALL.filter((e) => e.principleId === p.id && S.getItem(e.id).seen > 0);
    const tries = used.reduce((a, e) => a + S.getItem(e.id).seen, 0);
    if (!tries) return;
    any = true;
    const wrong = used.reduce((a, e) => a + S.getItem(e.id).wrong, 0);
    const acc = Math.round(((tries - wrong) / tries) * 100);
    chart.append(el(`<div class="prow">
      <span class="plabel">${p.no} ${esc(p.short)}</span>
      <span class="ptrack"><span class="pfill ${acc < 70 ? 'low' : ''}" style="width:${acc}%"></span></span>
      <span class="pval">${acc}%</span>
    </div>`));
  });
  if (!any) chart.append(el('<p class="sub">학습을 시작하면 원리별로 약한 부분이 여기에 표시돼요.</p>'));
  root.append(chart);

  root.append(el('<span class="eyebrow sect">학습 이력</span>'));
  const days = Object.entries(s.days).sort((a, b) => a[0] - b[0]);
  if (!days.length) root.append(emptyState('아직 완료한 일차가 없어요', '오늘 탭에서 학습을 시작해 보세요.'));
  days.forEach(([n, v]) => {
    const d = dayData(Number(n));
    const c = el(`<div class="card tap" tabindex="0"><div class="row">
      <div><span class="pill">DAY ${String(n).padStart(2, '0')}</span>
      <h2>${esc(d?.theme ?? '')}</h2><p class="sub">${esc(v.doneAt)}</p></div>
      <span class="stars sm">${'★'.repeat(v.stars)}${'☆'.repeat(3 - v.stars)}</span></div></div>`);
    c.onclick = () => d && session({
      title: d.theme, expressions: d.expressions, vocab: vocabFor(Number(n)), onExit: () => go('stats'),
    });
    root.append(c);
  });

  const reset = el('<button class="ghost wide danger" style="margin-top:20px">기록 초기화</button>');
  reset.onclick = () => { if (confirm('학습 기록을 모두 지울까요? 되돌릴 수 없어요.')) { S.reset(); go('stats'); } };
  root.append(reset);
}

/* ---------- 라우팅 ---------- */
function backBtn() {
  const b = el('<button class="ghost sm-btn">← 오늘</button>');
  b.onclick = () => go('today');
  return b;
}

const SCREENS = { today: screenToday, review: screenReview, principles: screenPrinciples, stats: screenStats };

function go(name) {
  tab = name;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  SCREENS[name]();
  const s = S.load();
  $('#stats').innerHTML = `XP <b>${s.xp}</b> · 연속 <b>${s.streak}</b>일`;
  window.scrollTo(0, 0);
}

/* ---------- 시작 ---------- */
async function boot() {
  const j = (u) => fetch(u).then((r) => r.json());
  const [c, v, p, t] = await Promise.all([
    j('data/curriculum.json'), j('data/vocab.json'), j('data/principles.json'), j('data/topics.json'),
  ]);
  D.curriculum = c; D.vocab = v; D.principles = p; D.topics = t;
  p.principles.forEach((x) => (P[x.id] = x));

  await Promise.all(t.topics.map(async (tp) => {
    try { D.topicData[tp.id] = await j(tp.file); } catch { D.topicData[tp.id] = null; }
  }));

  ALL = collectAll();
  S.load();

  document.querySelectorAll('.tabbar button').forEach((b) => (b.onclick = () => go(b.dataset.tab)));
  go('today');
}

boot().catch((e) => {
  $('#app').innerHTML = `<div class="card"><h2>학습 데이터를 불러오지 못했어요</h2>
  <p class="sub">파일을 직접 열면 브라우저가 데이터 읽기를 막습니다. 배포된 주소로 열거나, 폴더에서 <code>npx serve</code> 를 실행해 주세요.</p></div>`;
  console.error(e);
});
