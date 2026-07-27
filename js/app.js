import * as S from './storage.js';
import { grade, dueQueue, weakest } from './srs.js';

const $ = (sel) => document.querySelector(sel);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((p) => p[1]);

let DATA = { curriculum: null, vocab: null, principles: null };
let P = {};            // principleId -> principle
let ALL = [];          // 전체 표현 평면 배열

/* ---------- 발음 ---------- */
function speak(text) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.85;
  speechSynthesis.speak(u);
}

/* ---------- 오늘의 일차 ---------- */
function currentDay() {
  const s = S.load();
  const total = DATA.curriculum.days.length;
  const n = S.daysBetween(s.startedAt, S.today()) + 1;
  return ((n - 1) % total) + 1;   // 커리큘럼을 다 돌면 처음부터 다시
}

const dayData = (n) => DATA.curriculum.days.find((d) => d.day === n);

/* ---------- 어순 매핑 (핵심 화면) ---------- */
function orderMap(exp) {
  const box = el('<div class="ordermap"><svg aria-hidden="true"></svg></div>');

  const enRow = el('<div><span class="omlabel">ENGLISH — 말하는 순서</span><div class="omrow en"></div></div>');
  exp.chunks.forEach((c, i) => {
    enRow.querySelector('.omrow').append(
      el(`<span class="chunk en" data-i="${i}"><span class="n">${i + 1}</span>${esc(c.en)}</span>`)
    );
  });

  const koRow = el('<div><span class="omlabel">한국어 — 같은 뜻, 다른 순서</span><div class="omrow ko"></div></div>');
  koRow.querySelector('.omrow').classList.remove('ko');
  exp.koOrder.forEach((idx) => {
    koRow.querySelector('.omrow').append(
      el(`<span class="chunk ko" data-i="${idx}"><span class="n">${idx + 1}</span>${esc(exp.chunks[idx].ko)}</span>`)
    );
  });
  koRow.style.marginTop = '30px';

  box.append(enRow, koRow);

  // 같은 번호끼리 선으로 잇습니다. 순서가 뒤집히는 게 눈에 보이는 게 요점이에요.
  requestAnimationFrame(() => {
    const svg = box.querySelector('svg');
    const base = box.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${base.width} ${base.height}`);
    let paths = '';
    exp.chunks.forEach((_, i) => {
      const a = box.querySelector(`.chunk.en[data-i="${i}"]`)?.getBoundingClientRect();
      const b = box.querySelector(`.chunk.ko[data-i="${i}"]`)?.getBoundingClientRect();
      if (!a || !b) return;
      const x1 = a.left - base.left + a.width / 2, y1 = a.bottom - base.top;
      const x2 = b.left - base.left + b.width / 2, y2 = b.top - base.top;
      const my = (y1 + y2) / 2;
      paths += `<path d="M${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}" fill="none" stroke="#a9b2ae" stroke-width="1.2" stroke-dasharray="3 3"/>`;
    });
    svg.innerHTML = paths;
  });

  return box;
}

function whyBox(exp) {
  const p = P[exp.principleId];
  if (!p) return el('<div></div>');
  return el(`<div class="why">
    <span class="tag">원리 ${p.no} · ${esc(p.short)}</span>
    <h3>${esc(p.name)}</h3>
    <p>${esc(p.why)}</p>
    ${exp.note ? `<p class="trap">${esc(exp.note)}</p>` : ''}
  </div>`);
}

/* ---------- 화면: 홈 ---------- */
function home() {
  const s = S.load();
  const day = currentDay();
  const d = dayData(day);
  const due = dueQueue(ALL, 10);
  const root = $('#app');
  root.innerHTML = '';

  root.append(el(`<div>
    <span class="eyebrow">DAY ${String(day).padStart(2, '0')} / ${DATA.curriculum.days.length}</span>
    <h1>${esc(d.theme)}</h1>
    <p class="sub">오늘 배울 표현 ${d.expressions.length}개</p>
  </div>`));

  const start = el(`<button class="wide" style="margin-top:16px">오늘 학습 시작</button>`);
  start.onclick = () => study(day);
  root.append(start);

  const rv = el(`<div class="card tap" tabindex="0" style="margin-top:24px">
    <div class="row"><div><h2 style="margin:0">복습하기</h2>
    <p class="sub">${due.length ? `오늘 다시 볼 표현 ${due.length}개` : '아직 복습할 표현이 없어요'}</p></div>
    <span class="pill">${due.length}</span></div></div>`);
  rv.onclick = review;
  root.append(rv);

  const pr = el(`<div class="card tap" tabindex="0">
    <div class="row"><div><h2 style="margin:0">원리로 보기</h2>
    <p class="sub">문장 말고 규칙부터. 8가지 원리</p></div><span class="pill">08</span></div></div>`);
  pr.onclick = principleIndex;
  root.append(pr);

  $('#stats').innerHTML = `XP <b>${s.xp}</b> · 연속 <b>${s.streak}</b>일`;
}

/* ---------- 화면: 학습 ---------- */
function study(day, list = null, title = null) {
  const d = dayData(day);
  const items = list ?? d.expressions;
  let i = 0, correct = 0;

  function card() {
    const exp = items[i];
    const root = $('#app');
    root.innerHTML = '';
    root.append(el(`<div class="bar"><span style="width:${(i / items.length) * 100}%"></span></div>`));
    root.append(el(`<span class="eyebrow">${esc(title ?? d.theme)} — ${i + 1} / ${items.length}</span>`));

    const front = el(`<div class="card tap" tabindex="0" style="margin-top:10px">
      <div class="row">
        <div class="en-text" style="font-size:22px;line-height:1.35">${esc(exp.en)}</div>
      </div>
      <p class="sub" style="margin-top:12px">탭하면 뜻과 어순이 열려요</p>
    </div>`);
    const sp = el('<button class="speak" aria-label="발음 듣기">▶</button>');
    sp.onclick = (e) => { e.stopPropagation(); speak(exp.en); };
    front.querySelector('.row').append(sp);
    front.onclick = () => back();
    front.onkeydown = (e) => { if (e.key === 'Enter') back(); };
    root.append(front);
    speak(exp.en);

    function back() {
      root.innerHTML = '';
      root.append(el(`<div class="bar"><span style="width:${((i + 0.5) / items.length) * 100}%"></span></div>`));
      const c = el('<div class="card"></div>');
      c.append(el(`<div class="en-text" style="font-size:21px">${esc(exp.en)}</div>`));
      c.append(el(`<div style="font-size:17px;color:var(--ko);font-weight:600;margin-top:4px">${esc(exp.ko)}</div>`));

      const tbl = el('<table class="gloss"></table>');
      exp.chunks.forEach((ch) => {
        const tr = el(`<tr><td>${esc(ch.en)}</td><td>${esc(ch.ko)}</td><td></td></tr>`);
        const b = el('<button class="speak sm" aria-label="발음 듣기">▶</button>');
        b.onclick = () => speak(ch.en);
        tr.lastElementChild.append(b);
        tbl.append(tr);
      });
      c.append(tbl);
      c.append(orderMap(exp));
      c.append(whyBox(exp));
      root.append(c);

      const next = el('<button class="wide">문제 풀기</button>');
      next.onclick = game;
      root.append(next);
    }
  }

  /* 단어 순서 맞추기 */
  function game() {
    const exp = items[i];
    const root = $('#app');
    root.innerHTML = '';
    root.append(el(`<div class="bar"><span style="width:${((i + 0.8) / items.length) * 100}%"></span></div>`));
    root.append(el(`<span class="eyebrow">순서 맞추기</span>`));
    root.append(el(`<h1 style="color:var(--ko);font-size:20px">${esc(exp.ko)}</h1>`));

    const answer = exp.chunks.map((c) => c.en);
    const slot = el('<div class="slot"></div>');
    const pool = el('<div class="tokens"></div>');
    const fb = el('<div class="feedback"></div>');
    const picked = [];

    shuffle(answer.map((w, idx) => ({ w, idx }))).forEach(({ w, idx }) => {
      const t = el(`<button class="token">${esc(w)}</button>`);
      t.onclick = () => {
        if (t.disabled) return;
        t.disabled = true;
        picked.push(idx);
        const chip = el(`<span class="token">${esc(w)}</span>`);
        chip.onclick = () => { chip.remove(); t.disabled = false; picked.splice(picked.indexOf(idx), 1); check(); };
        slot.append(chip);
        check();
      };
      pool.append(t);
    });

    const root2 = el('<div class="card"></div>');
    root2.append(el('<span class="omlabel">영어 순서대로 놓아보세요</span>'), slot, pool, fb);
    root.append(root2);

    const nextBtn = el('<button class="wide" disabled>다음</button>');
    nextBtn.onclick = () => {
      i += 1;
      if (i < items.length) card();
      else finish();
    };
    root.append(nextBtn);

    function check() {
      if (picked.length < answer.length) { slot.className = 'slot'; fb.className = 'feedback'; fb.textContent = ''; return; }
      const ok = picked.every((v, k) => v === k);
      slot.className = 'slot ' + (ok ? 'ok' : 'no');
      fb.className = 'feedback ' + (ok ? 'ok' : 'no');
      if (ok) {
        fb.textContent = '맞아요. ' + (P[exp.principleId]?.short ?? '');
        correct += 1;
        S.addXp(10);
        speak(exp.en);
      } else {
        fb.textContent = `정답은 "${answer.join(' ')}" 예요. 조각을 다시 눌러 빼낼 수 있어요.`;
      }
      grade(exp.id, ok);
      nextBtn.disabled = false;
      pool.querySelectorAll('button').forEach((b) => (b.disabled = true));
    }
  }

  function finish() {
    const rate = correct / items.length;
    const stars = rate >= 0.9 ? 3 : rate >= 0.6 ? 2 : 1;
    if (!list) S.completeDay(day, stars);
    S.touchStreak();
    S.addXp(stars * 20);
    const root = $('#app');
    root.innerHTML = '';
    root.append(el(`<div class="card" style="text-align:center;padding:34px 18px">
      <div style="font-size:30px;letter-spacing:6px" class="done">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <h1 style="margin-top:10px">${items.length}개 중 ${correct}개 정답</h1>
      <p class="sub">틀린 표현은 복습 목록에 자동으로 들어갔어요.</p>
    </div>`));
    const b = el('<button class="wide">홈으로</button>');
    b.onclick = home;
    root.append(b);
  }

  card();
}

/* ---------- 화면: 복습 ---------- */
function review() {
  let q = dueQueue(ALL, 10);
  if (!q.length) q = weakest(ALL, 10);
  if (!q.length) {
    const root = $('#app');
    root.innerHTML = '';
    root.append(el(`<div class="card"><h2>복습할 표현이 아직 없어요</h2>
      <p class="sub">오늘 학습을 마치면 하루 뒤, 사흘 뒤, 일주일 뒤 순서로 다시 나타납니다.</p></div>`));
    const b = el('<button class="wide">홈으로</button>');
    b.onclick = home;
    root.append(b);
    return;
  }
  study(currentDay(), q, '복습');
}

/* ---------- 화면: 원리 인덱스 ---------- */
function principleIndex() {
  const root = $('#app');
  root.innerHTML = '';
  root.append(el(`<span class="eyebrow">PRINCIPLES</span><h1>원리로 보기</h1>`));
  root.append(el(`<p class="sub" style="margin-bottom:18px">문장을 외우는 대신, 규칙 하나가 어떤 문장들에서 반복되는지 확인해 보세요.</p>`));

  DATA.principles.principles.forEach((p) => {
    const used = ALL.filter((e) => e.principleId === p.id);
    const c = el(`<div class="card tap" tabindex="0">
      <div class="row">
        <div><span class="eyebrow">${p.no}</span><h2 style="margin:2px 0 2px">${esc(p.name)}</h2>
        <p class="sub">${esc(p.short)}</p></div>
        <span class="pill">${used.length}</span>
      </div></div>`);
    c.onclick = () => principleDetail(p, used);
    root.append(c);
  });

  const b = el('<button class="ghost wide" style="margin-top:14px">홈으로</button>');
  b.onclick = home;
  root.append(b);
}

function principleDetail(p, used) {
  const root = $('#app');
  root.innerHTML = '';
  root.append(el(`<span class="eyebrow">원리 ${p.no}</span><h1>${esc(p.name)}</h1>`));
  root.append(el(`<div class="why"><p>${esc(p.why)}</p><p class="trap">${esc(p.trap)}</p></div>`));

  const ex = el('<div class="card" style="margin-top:16px"></div>');
  ex.append(el(`<span class="omlabel">대표 예문</span>`));
  ex.append(el(`<div class="en-text" style="font-size:19px">${esc(p.example.en)}</div>`));
  ex.append(el(`<div style="color:var(--ko);font-weight:600">${esc(p.example.ko)}</div>`));
  root.append(ex);

  root.append(el(`<h2 style="margin-top:22px">이 원리가 쓰인 표현 ${used.length}개</h2>`));
  used.forEach((e) => {
    const c = el(`<div class="card"><div class="row">
      <div><div class="en-text">${esc(e.en)}</div><div class="sub">${esc(e.ko)}</div></div>
    </div></div>`);
    const b = el('<button class="speak sm" aria-label="발음 듣기">▶</button>');
    b.onclick = () => speak(e.en);
    c.querySelector('.row').append(b);
    root.append(c);
  });

  const back = el('<button class="ghost wide" style="margin-top:14px">원리 목록으로</button>');
  back.onclick = principleIndex;
  root.append(back);
}

/* ---------- 시작 ---------- */
async function boot() {
  const [c, v, p] = await Promise.all([
    fetch('data/curriculum.json').then((r) => r.json()),
    fetch('data/vocab.json').then((r) => r.json()),
    fetch('data/principles.json').then((r) => r.json()),
  ]);
  DATA = { curriculum: c, vocab: v, principles: p };
  p.principles.forEach((x) => (P[x.id] = x));
  ALL = c.days.flatMap((d) => d.expressions);
  S.load();
  home();
}

boot().catch((e) => {
  $('#app').innerHTML = `<div class="card"><h2>학습 데이터를 불러오지 못했어요</h2>
  <p class="sub">파일을 직접 열면 브라우저가 데이터 읽기를 막습니다. 로컬에서 확인하려면 폴더에서 <code>npx serve</code> 를 실행한 뒤 열어주세요.</p></div>`;
  console.error(e);
});
