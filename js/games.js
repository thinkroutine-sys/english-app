/* 학습 활동. 각 함수는 root 안에 화면을 그리고, 끝나면 done(맞은수, 전체수) 를 부릅니다.
   데이터 형식만 맞으면 어떤 트랙에서든 그대로 씁니다. */

import { el, esc, shuffle, speak, speakBtn, normalize } from './ui.js';

/* ---------- 1. 단어 순서 맞추기 ---------- */
export function wordOrder(root, exp, onResult) {
  root.append(el('<span class="omlabel">영어 순서대로 놓아보세요</span>'));
  root.append(el(`<h1 class="ko-q">${esc(exp.ko)}</h1>`));

  const answer = exp.chunks.map((c) => c.en);
  const slot = el('<div class="slot"></div>');
  const pool = el('<div class="tokens"></div>');
  const fb = el('<div class="feedback"></div>');
  const picked = [];

  shuffle(answer.map((w, i) => ({ w, i }))).forEach(({ w, i }) => {
    const t = el(`<button class="token">${esc(w)}</button>`);
    t.onclick = () => {
      t.disabled = true;
      picked.push(i);
      const chip = el(`<span class="token">${esc(w)}</span>`);
      chip.onclick = () => { chip.remove(); t.disabled = false; picked.splice(picked.indexOf(i), 1); check(); };
      slot.append(chip);
      check();
    };
    pool.append(t);
  });

  const card = el('<div class="card"></div>');
  card.append(slot, pool, fb);
  root.append(card);

  function check() {
    if (picked.length < answer.length) { slot.className = 'slot'; fb.className = 'feedback'; fb.textContent = ''; return; }
    const ok = picked.every((v, k) => v === k);
    slot.className = 'slot ' + (ok ? 'ok' : 'no');
    fb.className = 'feedback ' + (ok ? 'ok' : 'no');
    fb.textContent = ok ? '맞아요.' : `정답은 "${answer.join(' ')}" 예요.`;
    if (ok) speak(exp.en);
    pool.querySelectorAll('button').forEach((b) => (b.disabled = true));
    onResult(ok);
  }
}

/* ---------- 2. 뜻 고르기 ---------- */
export function meaningChoice(root, exp, others, onResult) {
  root.append(el('<span class="omlabel">뜻을 골라보세요</span>'));
  const head = el('<div class="card row-card"></div>');
  head.append(el(`<div class="en-text" style="font-size:21px">${esc(exp.en)}</div>`), speakBtn(exp.en));
  root.append(head);
  speak(exp.en);

  const wrong = shuffle(others.filter((o) => o.id !== exp.id)).slice(0, 3).map((o) => o.ko);
  const opts = shuffle([exp.ko, ...wrong]);
  const fb = el('<div class="feedback"></div>');
  const list = el('<div class="choices"></div>');

  opts.forEach((o) => {
    const b = el(`<button class="choice">${esc(o)}</button>`);
    b.onclick = () => {
      const ok = o === exp.ko;
      list.querySelectorAll('button').forEach((x) => {
        x.disabled = true;
        if (x.textContent === exp.ko) x.classList.add('ok');
      });
      if (!ok) b.classList.add('no');
      fb.className = 'feedback ' + (ok ? 'ok' : 'no');
      fb.textContent = ok ? '맞아요.' : '정답을 초록으로 표시했어요.';
      onResult(ok);
    };
    list.append(b);
  });
  root.append(list, fb);
}

/* ---------- 3. 짝맞추기 (한 판에 여러 개) ---------- */
export function matchPairs(root, items, onDone) {
  root.append(el('<span class="omlabel">영어와 뜻을 짝지어 주세요</span>'));
  const pairs = items.slice(0, 5);
  const board = el('<div class="board"></div>');
  const fb = el('<div class="feedback"></div>');
  let picked = null, done = 0, misses = 0;

  const cells = shuffle([
    ...pairs.map((p) => ({ id: p.id, text: p.en, side: 'en' })),
    ...pairs.map((p) => ({ id: p.id, text: p.ko, side: 'ko' })),
  ]);

  cells.forEach((c) => {
    const b = el(`<button class="cell ${c.side}">${esc(c.text)}</button>`);
    b.dataset.id = c.id;
    b.onclick = () => {
      if (b.classList.contains('matched')) return;
      if (c.side === 'en') speak(c.text);
      if (!picked) { picked = b; b.classList.add('sel'); return; }
      if (picked === b) { picked.classList.remove('sel'); picked = null; return; }
      if (picked.dataset.id === b.dataset.id) {
        [picked, b].forEach((x) => { x.classList.remove('sel'); x.classList.add('matched'); x.disabled = true; });
        done += 1;
        fb.className = 'feedback ok';
        fb.textContent = `${done} / ${pairs.length}`;
        if (done === pairs.length) onDone(Math.max(pairs.length - misses, 0), pairs.length);
      } else {
        misses += 1;
        const a = picked;
        [a, b].forEach((x) => x.classList.add('miss'));
        setTimeout(() => [a, b].forEach((x) => x.classList.remove('miss', 'sel')), 450);
        fb.className = 'feedback no';
        fb.textContent = '짝이 아니에요.';
      }
      picked = null;
    };
    board.append(b);
  });
  root.append(board, fb);
}

/* ---------- 4. 철자 맞추기 (보카용) ---------- */
export function spelling(root, word, onResult) {
  root.append(el('<span class="omlabel">철자를 완성해 주세요</span>'));
  root.append(el(`<h1 class="ko-q">${esc(word.ko)}</h1>`));
  root.append(el(`<p class="sub">${esc(word.pos)} · ${word.w.length}글자</p>`));

  const card = el('<div class="card"></div>');
  const input = el(`<input class="typing" type="text" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="${esc(word.w[0])}${'_'.repeat(word.w.length - 1)}">`);
  const fb = el('<div class="feedback"></div>');
  const btn = el('<button class="wide">확인</button>');

  btn.onclick = () => {
    const ok = normalize(input.value) === normalize(word.w);
    fb.className = 'feedback ' + (ok ? 'ok' : 'no');
    fb.textContent = ok ? '맞아요.' : `정답은 "${word.w}" 예요.`;
    input.disabled = true;
    btn.disabled = true;
    speak(word.w);
    onResult(ok);
  };
  input.onkeydown = (e) => { if (e.key === 'Enter' && !btn.disabled) btn.onclick(); };

  card.append(input, fb, btn);
  root.append(card);
  setTimeout(() => input.focus(), 50);
}

/* ---------- 5. 문장쓰기 (3단계) ---------- */
/* level 0: 빈칸 한 개 / level 1: 첫 글자 힌트 / level 2: 한국어만 보고 통문장 */
export function writing(root, exp, level, onResult) {
  const labels = ['빈칸을 채워보세요', '힌트를 보고 문장을 써보세요', '한국어를 보고 영어로 써보세요'];
  root.append(el(`<span class="omlabel">문장쓰기 · ${level + 1}단계</span>`));
  root.append(el(`<p class="sub" style="margin-bottom:8px">${labels[level]}</p>`));
  root.append(el(`<h1 class="ko-q">${esc(exp.ko)}</h1>`));

  const card = el('<div class="card"></div>');
  const fb = el('<div class="feedback"></div>');
  const btn = el('<button class="wide">확인</button>');
  let check;

  if (level === 0) {
    const blankAt = Math.floor(Math.random() * exp.chunks.length);
    const shown = exp.chunks.map((c, i) => (i === blankAt ? '____' : c.en)).join(' ');
    card.append(el(`<div class="en-text" style="font-size:19px;margin-bottom:12px">${esc(shown)}</div>`));
    const input = el('<input class="typing" type="text" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="빈칸에 들어갈 말">');
    card.append(input);
    check = () => normalize(input.value) === normalize(exp.chunks[blankAt].en);
    card.append(el(`<p class="sub" style="margin-top:8px">힌트: ${esc(exp.chunks[blankAt].ko)}</p>`));
    setTimeout(() => input.focus(), 50);
  } else {
    if (level === 1) {
      const hint = exp.en.split(' ').map((w) => w[0] + '_'.repeat(Math.max(w.length - 1, 0))).join(' ');
      card.append(el(`<div class="hint">${esc(hint)}</div>`));
    }
    const input = el('<textarea class="typing" rows="2" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="영어로 써보세요"></textarea>');
    card.append(input);
    check = () => normalize(input.value) === normalize(exp.en);
    setTimeout(() => input.focus(), 50);
  }

  btn.onclick = () => {
    const ok = check();
    fb.className = 'feedback ' + (ok ? 'ok' : 'no');
    fb.innerHTML = ok ? '맞아요.' : `정답: <b>${esc(exp.en)}</b>`;
    card.querySelectorAll('.typing').forEach((i) => (i.disabled = true));
    btn.disabled = true;
    speak(exp.en);
    onResult(ok);
  };
  card.append(fb, btn);
  root.append(card);
}
