/* 화면 어디서나 쓰는 공용 도구들. 여기 있는 함수는 데이터를 모릅니다. */

export const $ = (sel) => document.querySelector(sel);

export const el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};

export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const shuffle = (a) =>
  a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((p) => p[1]);

/** 채점용. 대소문자·문장부호·중복 공백을 무시하고 비교합니다. */
export const normalize = (s) =>
  String(s).toLowerCase().replace(/[.,!?'"’]/g, '').replace(/\s+/g, ' ').trim();

export function speak(text, rate = 0.85) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = rate;
  speechSynthesis.speak(u);
}

export function speakBtn(text, small = false) {
  const b = el(`<button class="speak${small ? ' sm' : ''}" aria-label="발음 듣기">▶</button>`);
  b.onclick = (e) => { e.stopPropagation(); speak(text); };
  return b;
}

export function progressBar(done, total) {
  return el(`<div class="bar"><span style="width:${(done / total) * 100}%"></span></div>`);
}

export function emptyState(title, body) {
  return el(`<div class="card empty"><h2>${esc(title)}</h2><p class="sub">${esc(body)}</p></div>`);
}

/* ---------- 어순 매핑: 이 앱의 중심 화면 ---------- */
export function orderMap(exp) {
  const box = el('<div class="ordermap"><svg aria-hidden="true"></svg></div>');

  const enRow = el('<div><span class="omlabel">ENGLISH — 말하는 순서</span><div class="omrow"></div></div>');
  exp.chunks.forEach((c, i) => {
    enRow.querySelector('.omrow').append(
      el(`<span class="chunk en" data-i="${i}"><span class="n">${i + 1}</span>${esc(c.en)}</span>`)
    );
  });

  const koRow = el('<div style="margin-top:30px"><span class="omlabel">한국어 — 같은 뜻, 다른 순서</span><div class="omrow"></div></div>');
  exp.koOrder.forEach((idx) => {
    koRow.querySelector('.omrow').append(
      el(`<span class="chunk ko" data-i="${idx}"><span class="n">${idx + 1}</span>${esc(exp.chunks[idx].ko)}</span>`)
    );
  });

  box.append(enRow, koRow);

  requestAnimationFrame(() => {
    const svg = box.querySelector('svg');
    const base = box.getBoundingClientRect();
    if (!base.width) return;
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

export function whyBox(exp, principles) {
  const p = principles[exp.principleId];
  if (!p) return el('<div></div>');
  return el(`<div class="why">
    <span class="tag">원리 ${p.no} · ${esc(p.short)}</span>
    <h3>${esc(p.name)}</h3>
    <p>${esc(p.why)}</p>
    ${exp.note ? `<p class="trap">${esc(exp.note)}</p>` : ''}
  </div>`);
}

/* ---------- 끊어읽기 5단계 워크스루 ---------- */
export const READING_STEPS = [
  { n: 1, name: '동사 찾기', how: '문장의 중심축입니다. 여기부터 잡아야 나머지 자리가 정해져요.' },
  { n: 2, name: '주어 찾기', how: '동사 바로 앞이 주어예요. 뜻이 아니라 자리로 찾습니다.' },
  { n: 3, name: '덩어리로 끊기', how: '단어 하나씩이 아니라 뜻이 끊기는 단위로 자릅니다.' },
  { n: 4, name: '꼬리 떼어내기', how: '전치사구처럼 뒤에 붙은 부연은 일단 괄호 치고 빼둡니다.' },
  { n: 5, name: '뒤에서 앞으로', how: '한국어 어순으로 재조립합니다. 순서가 뒤집히는 지점이 핵심이에요.' },
];

export function walkthrough(exp) {
  const box = el('<div class="card walk"><span class="omlabel">끊어읽기 5단계</span></div>');
  box.append(el(`<div class="en-text" style="font-size:19px;margin:6px 0 14px">${esc(exp.en)}</div>`));
  READING_STEPS.forEach((s) => {
    box.append(el(`<div class="step">
      <span class="stepn">${s.n}</span>
      <div><b>${esc(s.name)}</b><p class="sub">${esc(s.how)}</p></div>
    </div>`));
  });
  box.append(orderMap(exp));
  return box;
}
