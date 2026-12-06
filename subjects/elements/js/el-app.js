/* Elements — the app. A course nav bar on every page; the home page (choose a course, then the lectures and a
   scroll-driven story); course pages (units in order, lessons in order); lesson pages that lead through
   Watch → Learn → Practise. Routes: #home, #book/<course>, #frequency, #t/<lesson>[/watch|learn|practise]. */
(function () {
  const EL = window.EL, $ = EL.$, $$ = EL.$$, esc = EL.esc;
  /* every lesson has a lecture: three drawn by hand, the rest built from the lesson by el-lectkit.js (about 17 minutes each) */
  const HAND = { 'ig-quadratic': 18, 'ma-diff1': 17, 'fm-complex1': 17 };
  const LECTURES = (EL.lectureIds = EL.topics.map((t) => t.id));
  const LEN = new Proxy(HAND, { get: (o, k) => o[k] || 17 });
  const V = (EL.V = '16');

  /* written exercises for the lessons a generator cannot mark (proofs and constructions) */
  EL.written = {
    'ma-poly': [
      { q: 'Prove that the sum of any three consecutive integers is a multiple of 3.', a: 'Let the integers be $n, n + 1, n + 2$. Their sum is $3n + 3 = 3(n + 1)$, which is a multiple of 3 because $n + 1$ is an integer. ∎' },
      { q: 'Prove by contradiction that $\\sqrt 2$ is irrational.', a: 'Assume $\\sqrt2 = \\frac pq$ in lowest terms. Then $p^2 = 2q^2$, so $p^2$ is even, so $p$ is even: $p = 2k$. Then $4k^2 = 2q^2$, so $q^2 = 2k^2$ and $q$ is even. Both even contradicts lowest terms, so $\\sqrt 2$ is irrational. ∎' },
      { q: 'Disprove: "$n^2 + n + 41$ is prime for every positive integer $n$."', a: 'Counter-example: $n = 40$ gives $40^2 + 40 + 41 = 40(41) + 41 = 41^2$, which is not prime. One counter-example is enough.' },
      { q: 'Prove that the square of any odd number is one more than a multiple of 8.', a: '$(2n + 1)^2 = 4n^2 + 4n + 1 = 4n(n + 1) + 1$. One of $n, n + 1$ is even, so $n(n + 1) = 2m$ and the square is $8m + 1$. ∎' }
    ],
    'fm-proof': [
      { q: 'Prove by induction that $\\displaystyle\\sum_{r=1}^{n} r = \\tfrac12 n(n + 1)$.', a: 'Basis: $n = 1$: $1 = \\frac12(1)(2)$. Assume true for $n = k$. Then $\\sum_{r=1}^{k+1} r = \\frac12 k(k + 1) + (k + 1) = \\frac12(k + 1)(k + 2)$, the formula with $n = k + 1$. True for $n = 1$, and true for $k$ implies true for $k + 1$, so true for all $n \\in \\mathbb Z^+$. ∎' },
      { q: 'Prove by induction that $6^n - 1$ is divisible by 5 for all $n \\in \\mathbb Z^+$.', a: 'Basis: $6 - 1 = 5$. Assume $6^k - 1 = 5m$. Then $6^{k+1} - 1 = 6 \\cdot 6^k - 1 = 6(5m + 1) - 1 = 30m + 5 = 5(6m + 1)$. So true for all $n$ by induction. ∎' },
      { q: 'Prove by induction that $\\begin{pmatrix} 1 & 1 \\\\ 0 & 1 \\end{pmatrix}^n = \\begin{pmatrix} 1 & n \\\\ 0 & 1 \\end{pmatrix}$.', a: 'Basis: $n = 1$ is the matrix itself. Assume true for $k$; multiply by the matrix once more: $\\begin{pmatrix} 1 & k \\\\ 0 & 1 \\end{pmatrix}\\begin{pmatrix} 1 & 1 \\\\ 0 & 1 \\end{pmatrix} = \\begin{pmatrix} 1 & k + 1 \\\\ 0 & 1 \\end{pmatrix}$. True for all $n$. ∎' }
    ],
    'ig-construct': [
      { q: 'Using a ruler and compasses only, construct the perpendicular bisector of a line $AB$ of length 8 cm. Describe each step.', a: 'Open the compasses to more than half of $AB$ (say 5 cm). Draw arcs above and below $AB$ from $A$, then from $B$ with the same radius. Join the two crossing points with a straight line. Leave the arcs showing.' },
      { q: 'A ship sails on a bearing of $070^\\circ$. What bearing must it sail on to return?', a: 'Add $180^\\circ$: $070^\\circ + 180^\\circ = 250^\\circ$.' }
    ],
    'd1-algos': [
      { q: 'Explain why Kruskal’s algorithm never creates a cycle, and state what it finds.', a: 'Each step adds the shortest remaining arc that does not join two vertices already connected; an arc that would form a cycle is rejected. It finds a minimum spanning tree.' }
    ],
    'd1-route': [
      { q: 'A network has odd vertices $A, B, C, D$ with shortest distances $AB = 7$, $CD = 5$, $AC = 4$, $BD = 6$, $AD = 9$, $BC = 8$. Which pairing should be repeated for the route inspection problem?', a: 'Pairings: $AB + CD = 12$, $AC + BD = 10$, $AD + BC = 17$. Choose $AC$ and $BD$, adding 10 to the total weight.' }
    ]
  };

  /* ---------- loading lectures on demand ---------- */
  const loading = {};
  const script = EL.script;
  let kit = null;
  EL.loadLecture = (id) => {
    if (EL.lec.all[id]) return Promise.resolve(EL.lec.all[id]);
    if (!loading[id]) loading[id] = (HAND[id] ? Promise.resolve() : (kit = kit || script(`js/el-lectkit.js?v=${V}`))).then(() => script(`js/lectures/${id}.js?v=${V}`)).then(() => EL.lec.all[id]);
    return loading[id];
  };

  /* ---------- the entrance: a 3D dance of eight objects from higher dimensions, topology and special functions (el-journey.js) ----------
     Everyone sees the start screen once per browser session (and again from "Watch the opening film"). The flight
     plays behind it until Enter; its engine is loaded only for it, then stopped and let go of. Nothing moves behind
     the pages themselves. */
  let stage = null;
  const vis = () => { if (!stage || stage.supported === false) return; if (document.hidden) stage.stop(); else stage.play(); };
  function startFilm(box, shift) {
    const cv = $('#stage'); if (!cv || !EL.journey) return null;
    cv.hidden = false;
    stage = EL.journey.start(cv, { box, shift, light: EL.theme.get() === 'light' }); window.__elStage = stage; /* test hook */
    if (stage.supported !== false) document.addEventListener('visibilitychange', vis);
    return stage;
  }
  function endFilm() {
    if (stage && stage.end) stage.end();
    document.removeEventListener('visibilitychange', vis);
    const cv = $('#stage'); if (!cv) return;
    cv.classList.add('gone');
    setTimeout(() => { cv.hidden = true; try { const gl = cv.getContext('webgl2'), x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {} }, 700);
  }

  /* ---------- the start screen ---------- */
  function gate() {
    const g = $('#gate'); if (!g) return;
    let asked = false, seen = false;
    try { asked = sessionStorage.getItem('el-film') === '1'; sessionStorage.removeItem('el-film'); seen = sessionStorage.getItem('el-in') === '1'; } catch (e) {}
    if (!asked && (seen || location.hash === '#frequency')) { g.remove(); return; }
    g.hidden = false;
    document.body.classList.add('gated');
    const enter = $('#gate-enter'), msg = $('#gate-msg'), load = $('#gate-load'), snd = $('#gate-sound');
    /* music only for those who turn it on */
    let sound = false; try { sound = localStorage.getItem('el-sound') === '1'; } catch (e) {}
    snd.setAttribute('aria-pressed', sound);
    snd.onclick = () => { sound = !sound; snd.setAttribute('aria-pressed', sound); try { localStorage.setItem('el-sound', sound ? '1' : '0'); } catch (e) {} };
    /* on wide screens the flight's vanishing point sits to the right of the title */
    const shiftFor = () => (innerWidth / Math.max(1, innerHeight) >= 1.25 ? 0.22 : 0);
    let st = null;
    const relayout = () => { if (st && st.resize) { st.resize(); st.shift(shiftFor()); } };
    let ready = false;
    const bar = $('i', load);
    const setReady = () => { if (ready) return; ready = true; bar.style.width = '100%'; load.setAttribute('aria-valuenow', '100'); load.classList.add('done'); msg.hidden = true; enter.disabled = false; if (!g.querySelector('details[open]')) enter.focus({ preventScroll: true }); };
    requestAnimationFrame(() => { bar.style.width = '70%'; load.setAttribute('aria-valuenow', '70'); });
    const begin = () => {
      st = startFilm($('#gate-film'), shiftFor());
      if (st && st.supported !== false) addEventListener('resize', relayout);
      else document.body.classList.add('nostage');
      setTimeout(setReady, 300);
    };
    script(`js/el-journey.js?v=${V}`).then(begin, () => { document.body.classList.add('nostage'); setReady(); });
    /* the film follows the screen colour */
    const onTheme = () => { if (st && st.theme) st.theme(EL.theme.get() === 'light'); };
    document.addEventListener('el-theme', onTheme);
    let closed = false;
    const close = () => {
      if (closed || !ready) return; closed = true;
      try { sessionStorage.setItem('el-in', '1'); } catch (e) {}
      if (sound && EL.journey && EL.journey.music) { try { EL.journey.music(); } catch (e) {} }
      g.classList.add('out');
      const done = () => { document.body.classList.remove('gated'); removeEventListener('resize', relayout); document.removeEventListener('el-theme', onTheme); endFilm(); route(); setTimeout(() => g.remove(), 900); };
      if (st && st.outro) st.outro(done); else done();
    };
    enter.onclick = close;
    document.addEventListener('keydown', function k(e) {
      if (!document.getElementById('gate')) { document.removeEventListener('keydown', k); return; }
      if (e.key === 'Escape' || (e.key === 'Enter' && !e.target.closest('summary, button, a, input'))) { e.preventDefault(); close(); }
    });
  }

  /* ---------- small builders ---------- */
  const book = (id) => EL.books.find((b) => b.id === id);
  const counts = (b, ch) => { const list = EL.ofBook(b).filter((t) => (ch ? t.ch === ch : EL.my.takes(t))); return { n: list.length, qed: list.filter((t) => EL.state(t.id) === 'qed').length, begun: list.filter((t) => EL.state(t.id) !== 'new').length }; };
  const chev = '<span class="chev" aria-hidden="true">›</span>';
  const STATUS = { qed: ['qed', 'Mastered'], begun: ['begun', 'Started'], new: ['new', 'Not started'] };
  const dot = (id) => { const [c, l] = STATUS[EL.state(id)]; return `<span class="sd ${c}" title="${l}"><span class="sr">${l}</span></span>`; };
  const unitName = (t) => EL.chapters[t.b].find((c) => c[0] === t.ch)[1];
  /* the lesson to do next in a course: the first one not yet mastered after the last one opened */
  const nextIn = (b) => { const list = EL.ofBook(b).filter((t) => EL.my.takes(t)).concat(EL.ofBook(b).filter((t) => !EL.my.takes(t))), last = EL.P.last && EL.byId[EL.P.last]; if (last && last.b === b && EL.state(last.id) !== 'qed') return last; return list.find((t) => EL.state(t.id) !== 'qed') || list[0]; };
  const steps = (id) => ({ watch: (EL.P.w[id] || 0) > 300, learn: !!EL.P.r[id], practise: EL.state(id) === 'qed' });
  /* line drawings for the courses */
  const ART = {
    ig: `<svg viewBox="0 0 300 200" aria-hidden="true"><circle cx="120" cy="120" r="60"/><circle cx="180" cy="120" r="60"/><path class="a" d="M120 120H180L150 68Z"/><circle class="d" cx="120" cy="120" r="3.5"/><circle class="d" cx="180" cy="120" r="3.5"/><circle class="d" cx="150" cy="68" r="3.5"/></svg>`,
    am: `<svg viewBox="0 0 300 200" aria-hidden="true"><path class="g" d="M30 150H270M150 190V20"/><path d="M30 50Q50 110 70 150M230 150Q250 110 270 50"/><path class="a" d="M70 150Q150 -10 230 150"/><circle class="d" cx="70" cy="150" r="4"/><circle class="d" cx="230" cy="150" r="4"/></svg>`,
    ma: `<svg viewBox="0 0 300 200" aria-hidden="true"><path d="M40 170C90 168 120 150 150 118S210 40 262 30"/><path class="a" d="M70 196L250 46"/><circle class="d" cx="160" cy="105" r="4"/><path class="g" d="M40 180H270M50 190V20"/></svg>`,
    fm: `<svg viewBox="0 0 300 200" aria-hidden="true"><path class="g" d="M40 110H260M150 190V20"/><circle cx="150" cy="110" r="70"/><path class="a" d="M150 110L211 75"/><path d="M150 110L115 49"/><path class="a" d="M190 95A40 40 0 0 1 172 78"/><circle class="d" cx="211" cy="75" r="4"/><circle class="d" cx="115" cy="49" r="4"/></svg>`
  };

  let io = [], cleanup = [], lecture = null;
  function teardown() {
    if (lecture) { lecture.destroy(); lecture = null; }
    io.forEach((o) => o.disconnect()); io = [];
    cleanup.forEach((f) => f()); cleanup = [];
    EL.act.lecture(false);
  }
  const watchIn = (els, fn, opts) => { const o = new IntersectionObserver(fn, opts); els.forEach((e) => e && o.observe(e)); io.push(o); return o; };

  /* ---------- the bar on every page: your courses, the study pages, the calculators, and Continue ---------- */
  function navbar(b, sec) {
    const cl = $('.gn-courses');
    if (cl) {
      const list = EL.my.chosen() ? EL.my.courses() : EL.books.map((x) => x.id);
      cl.innerHTML = list.map((id) => `<a href="#book/${id}" data-b="${id}">${esc(book(id).short)}</a>`).join('') + '<a href="#courses" class="gn-add" data-s="courses" title="Choose your courses" aria-label="Choose your courses">+</a>';
    }
    $$('.gn-links a').forEach((a) => { const on = (a.dataset.b && a.dataset.b === b) || (a.dataset.s && a.dataset.s === sec); a.classList.toggle('on', !!on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const tl = $('.gn-tools'); if (tl && !tl.firstChild && EL.tools) tl.innerHTML = EL.tools.buttons();
    const go = $('#gn-go'), last = EL.P.last && EL.byId[EL.P.last];
    if (!go) return;
    if (last) { go.href = '#t/' + last.id; go.textContent = 'Continue'; go.title = 'Continue: ' + last.title; }
    else if (!EL.my.chosen()) { go.href = '#courses'; go.textContent = 'Start'; go.title = 'Choose your courses'; }
    else { const c = EL.my.courses()[0]; go.href = '#book/' + c; go.textContent = 'Start'; go.title = 'Start ' + book(c).title; }
  }

  /* ---------- home ---------- */
  const DEMO = ['ig-quadratic', 7];

  /* today at a glance, for a student who has chosen courses */
  function todayHtml() {
    const t = EL.act.get(EL.day()), streak = EL.act.streak(), due = EL.rev.due().length, plan = EL.plan.get();
    const pt = plan ? (plan.days[EL.day()] || []) : [], pd = pt.filter((x, i) => plan.done[EL.day() + ':' + i] || (x.k === 'lesson' && EL.state(x.id) === 'qed')).length;
    return `<div class="today" aria-label="Today">
        <a class="td" href="#activity"><span class="td-k">Today</span><span class="td-v">${EL.mins(t.s || 0)}</span></a>
        <a class="td" href="#activity"><span class="td-k">Streak</span><span class="td-v">${streak} day${streak === 1 ? '' : 's'}</span></a>
        <a class="td" href="#study/review"><span class="td-k">Due for review</span><span class="td-v">${due} lesson${due === 1 ? '' : 's'}</span></a>
        <a class="td" href="#plan"><span class="td-k">Today’s plan</span><span class="td-v">${plan ? (pt.length ? `${pd} of ${pt.length} done` : 'Rest day') : 'No plan yet'}</span></a>
      </div>
      <div class="quick"><a class="pill" href="#study">Random question</a><a class="pill glass" href="#test">Start a test</a><a class="pill glass" href="#plan">${plan ? 'Open my plan' : 'Make a plan'}</a></div>`;
  }
  function home(view) {
    const last = EL.P.last && EL.byId[EL.P.last], chosen = EL.my.chosen(), shown = chosen ? EL.books.filter((b) => EL.my.has(b.id)) : EL.books;
    view.innerHTML = `
      <section class="hm" id="hm" aria-labelledby="hero-h">
        <canvas class="hm-art" data-art="hero" data-reveal="1" aria-hidden="true"></canvas>
        <div class="hm-in">
          <h1 id="hero-h" class="ax-word">Elements</h1>
          <p class="ax-tag">Maths, from first principles.</p>
          <p class="hm-sub">Choose your course. Every lesson has a lecture, notes with worked examples, and practice that never runs out.</p>
          ${chosen ? todayHtml() : `<div class="choose"><p class="choose-t">Start by choosing your courses.</p><p class="choose-s">IGCSE, Add Maths, A Level, Further, or any mix. It is saved in this browser, and you can change it any time.</p><a class="pill" href="#courses">Choose my courses</a></div>`}
          ${last ? `<a class="resume" href="#t/${last.id}"><span class="resume-b"><span class="resume-k">Continue where you left off</span><span class="resume-t">${esc(book(last.b).short)}, lesson ${EL.num(last.id)}: ${esc(last.title)}</span></span>${chev}</a>` : ''}
          <div class="courses${shown.length < 3 ? ' few' : ''}">${shown.map((b) => { const c = counts(b.id), n = nextIn(b.id); return `
            <a class="cc" href="#book/${b.id}">
              <span class="cc-art">${ART[b.id]}</span>
              <span class="cc-k">${esc(b.board)}</span>
              <span class="cc-t">${esc(b.title)}</span>
              <span class="cc-u">${EL.chapters[b.id].length} units · ${c.n} lessons</span>
              <span class="cc-bar" aria-hidden="true"><i style="width:${((c.qed / c.n) * 100).toFixed(1)}%"></i></span>
              <span class="cc-go">${c.begun ? 'Continue' : 'Start'} with ${esc(EL.num(n.id))} ${esc(n.title)} ${chev}</span>
            </a>`; }).join('')}${chosen && shown.length < EL.books.length ? `<a class="cc cc-add" href="#courses"><span class="cc-plus" aria-hidden="true">+</span><span class="cc-t">Add a course</span><span class="cc-u">${EL.books.filter((b) => !EL.my.has(b.id)).map((b) => esc(b.short)).join(' or ')}</span></a>` : ''}</div>
        </div>
      </section>
      <section class="hm-how" aria-labelledby="how-h">
        <h2 class="ax-h2 ax-c" id="how-h">How a lesson works.</h2>
        <ol class="flow">
          <li><b>Watch</b><span>A seventeen-minute lecture drawn on the board, which stops so you can try each question first. Every lesson has one.</span></li>
          <li><b>Learn</b><span>The key ideas on one page, worked examples you reveal one step at a time, and the usual trap.</span></li>
          <li><b>Practise</b><span>Fresh questions every time, checked as you type them, each with a full worked solution.</span></li>
          <li><b>Master</b><span>Eight answers at 80% or better, and the lesson is marked ∎. Your progress stays in this browser.</span></li>
        </ol>
      </section>
      <section class="ax-lect" id="ax-lect" aria-labelledby="lect-h">
        <div class="ax-split">
          <div class="ax-copy">
            <h2 class="ax-h2" id="lect-h">Lectures,<br>drawn live.</h2>
            <p class="ax-p">Every curve is drawn as it is explained, every formula builds itself from the line above, and the lecture stops so you can try the question first.</p>
            <ul class="lect-links">${Object.keys(HAND).map((id) => { const t = EL.byId[id]; return `<li><a href="#t/${id}/watch"><span class="ll-t">${esc(t.title)} ${chev}</span><span class="ll-k">${esc(book(t.b).short)} · ${LEN[id]} minutes</span></a></li>`; }).join('')}</ul>
          </div>
          <div class="ax-board"><canvas id="ax-board" aria-hidden="true"></canvas>
            <div class="ax-bt ax-bt1">${EL.tex('m = \\dfrac{(3 + h)^2 - 3^2}{h}', true)}</div>
            <div class="ax-bt ax-bt2">${EL.tex('\\lim_{h \\to 0} m = 6', true)}</div>
          </div>
        </div>
      </section>
      <section class="ax-prac" id="ax-prac" aria-labelledby="prac-h">
        <div class="ax-split">
          <div class="ax-copy">
            <h2 class="ax-h2" id="prac-h">Practice that<br>never runs out.</h2>
            <p class="ax-p">Numbers are checked by value. Algebra is checked by testing your expression at random points, so any correct form is right.</p>
          </div>
          <div class="ax-demo" aria-hidden="true"><div class="demo-card"><p class="demo-k">An example question</p><div class="demo-q"></div><div class="demo-in"><span class="demo-type"></span></div><p class="demo-fb">Right.</p></div></div>
        </div>
      </section>
      <section class="ax-end">
        <canvas class="end-art" data-art="end" aria-hidden="true"></canvas>
        <h2 class="ax-h2 ax-c">${last ? 'Pick up where you left off.' : 'Start with IGCSE.'}</h2>
        <div class="ax-cta ax-c"><a class="pill" href="${last ? '#t/' + last.id : '#book/ig'}">${last ? esc(last.title) : 'Open IGCSE Mathematics'}</a><a class="ax-link" href="#book/ma">A Level ${chev}</a><a class="ax-link" href="#book/fm">Further ${chev}</a><button type="button" class="ax-link" id="hero-replay">Watch the opening film ${chev}</button></div>
        <p class="ax-local">No account and no sign-in. Your progress stays in this browser.</p>
      </section>`;
    $('#hero-replay').onclick = () => { try { sessionStorage.setItem('el-film', '1'); } catch (e) {} location.hash = ''; location.reload(); };

    /* the lecture board: a still from a lecture, with its two formulae */
    const bcv = $('#ax-board');
    EL.loadLecture('ma-diff1').then(() => {
      const board = bcv.isConnected && EL.lec.thumb(bcv, 'ma-diff1'); if (!board) return;
      const draw = () => board.at(0.85, 0); draw();
      const ro = new ResizeObserver(draw); ro.observe(bcv); cleanup.push(() => ro.disconnect());
    }).catch(() => {});
    /* the example question, already answered */
    const q = (EL.gens[DEMO[0]] || EL.gens['ig-quadratic'])(EL.rng(DEMO[1]));
    $('.demo-q', view).innerHTML = EL.mtext(q.q);
    $('.demo-type', view).textContent = q.nums ? q.nums.map((v) => +v.toFixed(2)).join(', ') : EL.texToTyped(q.a);
  }
  /* a worked answer in TeX → what a student would type (only for the demo) */
  EL.texToTyped = (t) => String(t).replace(/\\dfrac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)').replace(/\^\{([^}]*)\}/g, '^$1').replace(/\\[a-z]+/gi, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();

  /* ---------- a course: units in order, lessons in order ---------- */
  function bookPage(view, b) {
    const B = book(b); if (!B) return home(view);
    const list = EL.ofBook(b), n = nextIn(b);
    let c = counts(b); /* a course the student hasn't chosen counts all its lessons, not none */
    if (!c.n) c = { n: list.length, qed: list.filter((t) => EL.state(t.id) === 'qed').length, begun: list.filter((t) => EL.state(t.id) !== 'new').length };
    view.innerHTML = `
      <header class="cp" id="cp">
        <span class="cp-art" aria-hidden="true">${ART[b]}</span>
        <p class="cp-k">${esc(B.board)}</p>
        <h1 class="cp-t">${esc(B.title)}.</h1>
        <p class="cp-sub">${esc(B.blurb)}</p>
        <div class="cp-row">
          <a class="pill" href="#t/${n.id}">${c.begun ? 'Continue' : 'Start'}: Lesson ${EL.num(n.id)}</a>
          <div class="cp-prog"><span class="cp-bar" aria-hidden="true"><i style="width:${((c.qed / c.n) * 100).toFixed(1)}%"></i></span><span>${c.qed} of ${c.n} lessons mastered</span></div>
          ${EL.my.chosen() && !EL.my.has(b) ? '<button type="button" class="pill glass" id="cp-add">Add to my courses</button>' : ''}
          ${b === 'ig' ? '<a class="pill glass" href="#frequency">Past-paper frequency</a>' : ''}
        </div>
      </header>
      <div class="cb">
        <div class="cb-in">
          <nav class="toc" aria-label="Units">
            <p class="toc-h">Units</p>
            <ol>${EL.chapters[b].map(([ch, name], i) => { const cc = counts(b, ch); return `<li><button type="button" data-ch="${ch}"><span class="toc-n">${i + 1}</span><span class="toc-t">${esc(name)}</span><span class="toc-c">${cc.qed}/${cc.n}</span></button></li>`; }).join('')}</ol>
          </nav>
          <div class="units">${EL.chapters[b].map(([ch, name], i) => { const items = list.filter((t) => t.ch === ch), cc = counts(b, ch); return `
            <section class="unit" id="u-${ch}" aria-labelledby="uh-${ch}">
              <header class="unit-h"><p class="unit-k">Unit ${i + 1}</p><h2 id="uh-${ch}">${esc(name)}</h2><p class="unit-c">${cc.n} lesson${cc.n > 1 ? 's' : ''} · ${cc.qed} mastered${EL.my.has(b) && items[0] && !EL.my.takes(items[0]) ? ' · <a href="#courses">not one of your options</a>' : ''}</p></header>
              <ol class="lessons">${items.map((t) => { const lec = LECTURES.includes(t.id), sp = steps(t.id); return `
                <li><a class="lr${t.id === n.id ? ' next' : ''}" href="#t/${t.id}">
                  <span class="lr-n">${EL.num(t.id)}</span>
                  ${dot(t.id)}
                  <span class="lr-b"><span class="lr-t">${esc(t.title)}</span><span class="lr-s">${EL.mtext(t.s)}</span></span>
                  <span class="lr-tags">${lec ? `<span class="tag lec">▶ ${LEN[t.id]} min</span>` : ''}${t.id === n.id ? '<span class="tag up">Up next</span>' : ''}${sp.learn && !sp.practise ? '<span class="tag">Notes read</span>' : ''}</span>
                  ${chev}
                </a></li>`; }).join('')}</ol>
            </section>`; }).join('')}</div>
        </div>
      </div>`;
    if ($('#cp-add')) $('#cp-add').onclick = () => { EL.my.set(EL.my.courses().concat(b), EL.my.opts()); EL.toast(B.title + ' added'); route(); };
    const tocB = $$('.toc button', view);
    tocB.forEach((bt) => (bt.onclick = () => $('#u-' + bt.dataset.ch).scrollIntoView({ behavior: EL.reduced() ? 'auto' : 'smooth', block: 'start' })));
    /* the unit being read is marked in the list of units */
    watchIn($$('.unit', view), (es) => es.forEach((e) => { if (e.isIntersecting) tocB.forEach((bt) => bt.classList.toggle('on', 'u-' + bt.dataset.ch === e.target.id)); }), { rootMargin: '-30% 0px -60% 0px' });
  }

  /* ---------- a lesson: Watch → Learn → Practise ---------- */
  function topicPage(view, id, tab) {
    const t = EL.byId[id]; if (!t) return home(view);
    EL.P.last = id; EL.save();
    const B = book(t.b), list = EL.ofBook(t.b), i = list.indexOf(t), prev = list[i - 1], next = list[i + 1];
    const unit = list.filter((x) => x.ch === t.ch), ui = unit.indexOf(t);
    const hasLec = LECTURES.includes(id), gen = EL.gens[id], wr = EL.written[id];
    if (tab === 'read') tab = 'learn';
    tab = tab || (hasLec ? 'watch' : 'learn');
    const sp = steps(id);
    const STEPS = [['watch', 'Watch', hasLec ? LEN[id] + '-minute lecture' : 'Lecture coming soon'], ['learn', 'Learn', 'Key ideas and examples'], ['practise', 'Practise', gen ? 'Endless questions' : wr ? 'Written questions' : 'Coming soon']];
    view.innerHTML = `
      <header class="lp" id="lp">
        <canvas class="lp-art" data-art="${EL.art ? EL.art.forLesson(id) : ''}" aria-hidden="true"></canvas>
        <p class="lp-crumb"><a href="#book/${t.b}">${esc(B.title)}</a> ${chev} ${esc(unitName(t))}</p>
        <p class="lp-num">Lesson ${EL.num(id)} · ${esc(t.ref)}</p>
        <h1 class="lp-t">${esc(t.title)}${EL.state(id) === 'qed' ? ' <span class="qed-mark" title="Mastered">∎</span>' : ''}</h1>
        <p class="lp-sum">${EL.mtext(t.s)}</p>
        <ol class="steps" role="tablist" aria-label="Steps in this lesson">${STEPS.map(([k, l, s], n) => `<li><a role="tab" href="#t/${id}/${k}" aria-selected="${k === tab}" class="step${k === tab ? ' on' : ''}${sp[k] ? ' done' : ''}${k === 'watch' && !hasLec ? ' off' : ''}"><span class="step-i">${sp[k] ? '✓' : n + 1}</span><span class="step-b"><b>${l}</b><small>${s}</small></span></a></li>`).join('')}</ol>
      </header>
      <div class="lb tab-${tab}">
        <div class="lb-in">
          <aside class="side" id="side" aria-label="Lessons in this unit">
            <button type="button" class="side-tog" aria-expanded="false" aria-controls="side-p"><span><b>${esc(unitName(t))}</b> · lesson ${ui + 1} of ${unit.length}</span><span class="side-ar" aria-hidden="true">›</span></button>
            <div class="side-p" id="side-p">
              <p class="side-k">${esc(unitName(t))}<span class="side-c">Lesson ${ui + 1} of ${unit.length}</span></p>
              <ol>${unit.map((x) => `<li><a href="#t/${x.id}" class="${x.id === id ? 'on' : ''}"${x.id === id ? ' aria-current="page"' : ''}>${dot(x.id)}<span class="side-n">${EL.num(x.id)}</span><span class="side-t">${esc(x.title)}</span></a></li>`).join('')}</ol>
              <a class="side-all" href="#book/${t.b}">All units in ${esc(B.short)} ${chev}</a>
            </div>
          </aside>
          <div class="main" id="pane"></div>
        </div>
      </div>
      <nav class="pn" aria-label="Neighbouring lessons"><div class="pn-in">${prev ? `<a href="#t/${prev.id}" class="pn-p"><small>Previous · ${EL.num(prev.id)}</small><span>${esc(prev.title)}</span></a>` : '<span></span>'}${next ? `<a href="#t/${next.id}" class="pn-n"><small>Next · ${EL.num(next.id)}</small><span>${esc(next.title)}</span></a>` : '<span></span>'}</div></nav>`;
    const pane = $('#pane'), tog = $('.side-tog', view);
    tog.onclick = () => { const o = $('#side').classList.toggle('open'); tog.setAttribute('aria-expanded', o); };
    const nextStep = (label, href) => `<p class="nextstep"><a class="pill" href="${href}">${label}</a></p>`;
    if (tab === 'watch') watch(pane, t, hasLec, nextStep('Next: Learn the key ideas', `#t/${id}/learn`));
    else if (tab === 'practise') practise(pane, t, next);
    else learn(pane, t, nextStep('Next: Practise', `#t/${id}/practise`));
  }

  function watch(pane, t, hasLec, after) {
    if (!hasLec) {
      pane.innerHTML = `<div class="card soon"><h2 class="card-h">The lecture for this lesson is being made.</h2><p>Everything else is ready: the key ideas, worked examples and practice. The lecture will cover:</p>
        <ol class="keys">${t.k.map((k) => `<li>${EL.mtext(k)}</li>`).join('')}</ol></div>${after}`;
      return;
    }
    pane.innerHTML = `<div class="lec-host" id="lec-host"><p class="loading">Setting up the board…</p></div><p class="lec-note">The narration uses your browser’s own voice. Turn it off with Voice and follow the captions instead. Space pauses; the arrow keys skip five seconds.</p>${after}`;
    EL.loadLecture(t.id).then(() => {
      if (!document.getElementById('lec-host')) return;
      lecture = EL.lec.mount($('#lec-host'), t.id, { onPlay: () => { EL.act.lecture(true); EL.rev.add(t.id); }, onPause: () => EL.act.lecture(false) });
    }).catch(() => { $('#lec-host').innerHTML = '<p class="loading">The lecture could not be loaded. Check your connection and reload the page.</p>'; });
  }

  /* Learn: the lesson's opening, each key idea with its explanation and a picture from the lecture, worked examples
     revealed a step at a time, a quick check, and the usual trap. The words and pictures come from the lecture script. */
  function learn(pane, t, after) {
    pane.innerHTML = '<p class="loading">Opening the notes…</p>';
    const ready = HAND[t.id] ? Promise.resolve(null) : EL.loadLecture(t.id).then(() => (EL.lec.specs || {})[t.id] || null, () => null);
    ready.then((Lz) => { if (pane.isConnected) learnPage(pane, t, Lz, after); });
  }
  function learnPage(pane, t, Lz, after) {
    const gen = EL.gens[t.id], wr = EL.written[t.id];
    const seed = [...t.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const authored = Lz && Lz.examples && Lz.examples.length ? Lz.examples.map((e) => ({ q: e.q, sol: e.steps, a: e.a })) : null;
    const ex = authored ? authored.slice(0, 4) : gen ? [gen(EL.rng(seed + 1)), gen(EL.rng(seed + 2))] : [];
    /* a picture for the first idea, and for any later idea the lecture draws differently */
    const words = (Lz && Lz.ideas) || [], hasViz = (i) => !!(Lz && ((Lz.iv && Lz.iv[i]) || (i === 0 && Lz.viz)));
    const checks = gen ? [EL.genAt(t.id, seed + 101, 1) || EL.genAt(t.id, seed + 101, 0), EL.genAt(t.id, seed + 307, 2) || EL.genAt(t.id, seed + 307, 0)].filter(Boolean) : [];
    pane.innerHTML = `
      ${Lz && Lz.hook ? `<p class="hook">${EL.mtext(esc(Lz.hook))}</p>` : ''}
      <h2 class="sec-t">Key ideas</h2>
      <ol class="ideas">${t.k.map((k, i) => `<li class="card idea${hasViz(i) ? ' has-viz' : ''}"><span class="idea-n">${i + 1}</span><div class="idea-m"><div class="idea-b">${EL.mtext(k)}</div>${words[i] ? `<p class="idea-x">${EL.mtext(esc(words[i]))}</p>` : ''}</div>${hasViz(i) ? `<canvas class="idea-viz" data-i="${i}" aria-hidden="true"></canvas>` : ''}</li>`).join('')}</ol>
      ${ex.length ? `<h2 class="sec-t">Worked examples</h2><p class="sec-p">Try each one first. Then reveal the working a step at a time.</p>
        ${ex.map((q, n) => `<div class="card ex" data-n="${n}"><p class="ex-k">Example ${n + 1}</p><div class="ex-q">${EL.mtext(q.q)}</div><ol class="ex-s">${q.sol.map((s) => `<li hidden>${EL.tex(s, true)}</li>`).join('')}<li class="ex-a" hidden>Answer: ${EL.tex(q.a)}</li></ol><button type="button" class="ax-link dark ex-go">Show the first step ${chev}</button></div>`).join('')}` : ''}
      ${!gen && wr ? `<h2 class="sec-t">A worked example</h2><div class="card ex"><div class="ex-q">${EL.mtext(wr[0].q)}</div><details><summary>Show a model answer</summary><div class="wq-a">${EL.mtext(wr[0].a)}</div></details></div>` : ''}
      ${checks.length ? `<h2 class="sec-t">Check yourself</h2><p class="sec-p">Two quick questions on the ideas above. They count towards mastering the lesson.</p>${checks.map((_, i) => `<div class="qslot" id="ck-${i}"></div>`).join('')}` : ''}
      ${t.x ? `<h2 class="sec-t">Watch out</h2><aside class="card trap"><p>${EL.mtext(t.x)}</p></aside>` : ''}
      ${after}`;
    $$('.ex', pane).forEach((card) => {
      const go = $('.ex-go', card); if (!go) return;
      go.onclick = () => {
        const hidden = $$('.ex-s li[hidden]', card); if (!hidden.length) return;
        hidden[0].hidden = false;
        const left = hidden.length - 1;
        if (!left) go.hidden = true; else go.innerHTML = (left === 1 ? 'Show the answer ' : 'Show the next step ') + chev;
      };
    });
    checks.forEach((it, i) => EL.qcard($('#ck-' + i), it, { num: `Check ${i + 1}`, link: false, uid: 'ck' + i, save: true, onDone: (sc, it2) => { EL.record(it2, sc); refreshSteps(t.id); } }));
    /* each picture is drawn once it scrolls into view, and again if its size changes */
    const cvs = $$('.idea-viz', pane);
    if (cvs.length && EL.lec.ideaStill) {
      const paint = (c) => { c._done = EL.lec.ideaStill(c, t.id, +c.dataset.i); };
      watchIn(cvs, (es) => es.forEach((e) => { if (e.isIntersecting && !e.target._done) paint(e.target); }), { rootMargin: '200px' });
      let rt = 0; const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => cvs.forEach((c) => { if (c._done) paint(c); }), 200); });
      cvs.forEach((c) => ro.observe(c)); cleanup.push(() => ro.disconnect());
    }
    /* reaching the bottom of Learn marks the notes as read */
    const end = $('.nextstep', pane);
    watchIn([end], (e) => { if (e[0].isIntersecting && !EL.P.r[t.id]) { EL.P.r[t.id] = 1; EL.save(); EL.rev.add(t.id); refreshSteps(t.id); } }, { threshold: 1 });
  }
  function refreshSteps(id) {
    const sp = steps(id);
    $$('.steps .step').forEach((a, n) => { const k = ['watch', 'learn', 'practise'][n]; a.classList.toggle('done', !!sp[k]); const i = $('.step-i', a); if (i) i.textContent = sp[k] ? '✓' : n + 1; });
    $$('.side a.on .sd').forEach((d) => { const [c, l] = STATUS[EL.state(id)]; d.className = 'sd ' + c; d.title = l; });
  }

  /* Practise: exam-style questions by level (Easy, Medium, Hard, as on Save My Exams), endless generated questions,
     and Quick practice, the endless drill that counts towards mastering the lesson */
  function practise(pane, t, nextLesson) {
    const gen = EL.gens[t.id], wr = EL.written[t.id], has = (d) => EL.bank.count(t.id, d);
    const written = (list) => list.map((w, k) => `<div class="card wq"><p class="wq-n">Question ${k + 1}</p><div class="wq-q">${EL.mtext(w.q)}</div><details><summary>Show a model answer</summary><div class="wq-a">${EL.mtext(w.a)}</div></details></div>`).join('') + '<p class="wq-tip">Write your answer on paper first, then compare it with the model, line by line.</p>';
    const onward = nextLesson ? `<p class="nextstep"><a class="pill" href="#t/${nextLesson.id}">Next lesson: ${esc(nextLesson.title)}</a></p>` : '';
    const more = (d) => !!EL.xq.at(t.id, d, 0);
    const tabs = [1, 2, 3].map((d) => [String(d), EL.LEVEL[d], more(d) ? 'Endless exam questions' : has(d) ? `${has(d)} exam question${has(d) === 1 ? '' : 's'}` : 'Being written']).concat(gen ? [['q', 'Quick practice', 'Endless drill']] : []);
    if (!gen && !EL.bank.count(t.id) && wr) { pane.innerHTML = `<h2 class="sec-t">Written practice</h2>${written(wr)}${onward}`; return; }
    let lv = EL.get('el-lv', '2'); if (!tabs.some((x) => x[0] === lv)) lv = tabs[0][0];
    pane.innerHTML = `
      <div class="lvtabs" role="tablist" aria-label="Questions by level">${tabs.map(([k, l, sub]) => `<button type="button" role="tab" data-lv="${k}" aria-selected="${k === lv}" class="lvt lvt${k}"><b>${l}</b><small>${sub}</small></button>`).join('')}</div>
      <p class="lv-note" aria-live="polite"></p>
      <div id="lvpane"></div>
      ${wr ? `<h2 class="sec-t">Written questions</h2>${written(wr)}` : ''}
      <div id="onward"></div>`;
    const host = $('#lvpane', pane);
    const refresh = () => {
      const [ok, n] = EL.P.p[t.id] || [0, 0], studied = !!EL.P.r[t.id] || (EL.P.w[t.id] || 0) > 300;
      $('.lv-note', pane).innerHTML = EL.state(t.id) === 'qed' ? '<b>Mastered ∎</b> Keep practising to keep it.' : n ? `<b>${ok}</b> right of ${n} so far. ${n >= 8 && ok / n >= 0.8 && !studied ? `Read <a href="#t/${t.id}/learn">Learn</a> to finish mastering this lesson.` : 'Eight answers at 80% or better, after reading Learn, master this lesson.'}` : 'Every question you finish counts. Eight answers at 80% or better, after reading Learn, master this lesson.';
      $('#onward').innerHTML = EL.state(t.id) === 'qed' ? onward : '';
      refreshSteps(t.id);
    };
    /* after the written questions, exam questions at the same level that never run out */
    const endless = (box, d, n0) => {
      let k = n0;
      const nx = async () => { const it = EL.xq.at(t.id, d); if (!it) return; await EL.itemReady(it); if (!box.isConnected) return; k++; EL.qcard(box, it, { num: `Question ${k}`, link: false, next: 'Another question', uid: 'e' + d, onNext: nx, onDone: (sc, it2) => { EL.record(it2, sc); refresh(); }, focus: k > n0 + 1 }); };
      nx();
    };
    const INTRO = ['', 'Short questions on one idea at a time, worth a mark or two each.', 'Exam questions in several parts, like most of a real paper.', 'The longest questions on a paper: several steps, and sometimes an idea from another lesson.'];
    const levelPane = (d) => {
      const list = EL.bank.of(t.id, d);
      if (list.length) {
        host.innerHTML = `<p class="sec-p">${INTRO[d]} Type an answer to have it checked, or open the mark scheme and give yourself the marks you earned.</p>${list.map((x, i) => `<div class="qslot" id="qs-${i}"></div>`).join('')}${more(d) ? '<h3 class="sub-t">More at this level, written fresh each time</h3><div class="qslot" id="qs-more"></div>' : ''}`;
        list.forEach((x, i) => EL.qcard($('#qs-' + i), { k: 'bank', q: x.qid }, { num: `Question ${i + 1}`, link: false, uid: 'b' + d + '-' + i, onDone: (sc, it) => { EL.record(it, sc); refresh(); } }));
        if (more(d)) endless($('#qs-more'), d, list.length);
      } else if (more(d)) { host.innerHTML = `<p class="sec-p">${INTRO[d]} Each question is written fresh, so they never run out.</p><div class="qslot" id="qs-more"></div>`; endless($('#qs-more'), d, 0); }
      else host.innerHTML = '<div class="card soon"><p>Hard questions for this lesson are being written. Try Medium, or a topic test from <a href="#test">Tests</a>.</p></div>';
    };
    const show = async (k) => {
      lv = k; EL.put('el-lv', k);
      $$('.lvt', pane).forEach((b) => b.setAttribute('aria-selected', b.dataset.lv === k));
      if (k === 'q') return quick(host, t, refresh);
      host.innerHTML = '<p class="loading">Finding the questions…</p>';
      await EL.bank.load(t.id); if (!host.isConnected || lv !== k) return;
      levelPane(+k);
    };
    $('.lvtabs', pane).onclick = (e) => { const b = e.target.closest('.lvt'); if (b) show(b.dataset.lv); };
    refresh(); show(lv);
  }
  /* the endless drill: fresh questions every time, checked as you type, eight of the last answers shown as dots */
  function quick(host, t, refresh) {
    const gen = EL.gens[t.id];
    let seed = (Date.now() % 1e9) | 0, q = null, s0 = 0, tries = 0;
    EL.P.h = EL.P.h || {};
    host.innerHTML = `<div class="card prac">
      <div class="prac-top"><div class="dots" aria-hidden="true"></div><p class="prac-score">Quick practice: short questions that keep coming.</p><span class="qc-tools">${EL.tools.buttons()}</span></div>
      <div class="q-q" id="q-q"></div>
      <form class="q-form" id="q-form" autocomplete="off"><label class="sr" for="q-in">Your answer</label><input id="q-in" class="q-in" inputmode="text" spellcheck="false" placeholder="Your answer"><button class="pill" type="submit">Check</button></form>
      <p class="q-how" id="q-how"></p><div class="q-fb" id="q-fb" aria-live="polite"></div>
      <div class="q-sol" id="q-sol" hidden></div>
      <p class="q-go"><button type="button" class="ax-link dark" id="q-show">Show the solution ${chev}</button><button type="button" class="pill" id="q-next" hidden>Next question</button></p>
      <span class="stamp" aria-hidden="true">∎</span>
    </div>`;
    const sheet = $('.prac', host);
    const dots = () => { const h = (EL.P.h[t.id] || []).slice(-8); $('.dots', host).innerHTML = Array.from({ length: 8 }, (_, k) => `<i class="${h[k] == null ? '' : h[k] ? 'y' : 'n'}"></i>`).join(''); };
    const record = (ok) => { EL.record({ k: 'gen', t: t.id, s: s0 }, { got: ok ? 1 : 0, of: 1 }); dots(); refresh(); };
    function fresh() {
      s0 = seed++; q = gen(EL.rng(s0)); tries = 0; sheet.classList.remove('won');
      $('#q-q').innerHTML = EL.mtext(q.q); $('#q-how').textContent = q.how || '';
      $('#q-in').value = ''; $('#q-in').disabled = false; $('#q-fb').innerHTML = ''; $('#q-sol').hidden = true; $('#q-next').hidden = true; $('#q-show').hidden = false;
      $('#q-in').focus({ preventScroll: true });
    }
    function solution() {
      $('#q-sol').innerHTML = `<p class="sol-h">Worked solution</p>${q.sol.map((s) => `<div class="sol-l">${EL.tex(s, true)}</div>`).join('')}<p class="sol-a">Answer: ${EL.tex(q.a)}</p>`;
      $('#q-sol').hidden = false; $('#q-show').hidden = true; $('#q-next').hidden = false; $('#q-next').focus({ preventScroll: true });
    }
    const check = (src) => EL.checkPart({ n: q.nums, e: q.expr, vars: q.vars, tol: q.tol, sf: q.sf, dp: q.dp, ord: q.ordered, diffConst: q.diffConst }, src);
    $('#q-form').onsubmit = (e) => {
      e.preventDefault(); const v = $('#q-in').value.trim(); if (!v || $('#q-in').disabled) return;
      const ok = check(v); tries++;
      if (ok || tries >= 2) {
        record(ok && tries === 1); $('#q-in').disabled = true;
        if (ok && tries === 1) { sheet.classList.remove('won'); void sheet.offsetWidth; sheet.classList.add('won'); }
        $('#q-fb').innerHTML = ok ? `<p class="fb ok">${tries === 1 ? 'Right.' : 'Right on the second try, scored as a miss.'}</p>` : `<p class="fb no">Not this time. The answer is ${EL.tex(q.a)}.</p>`;
        solution();
      } else $('#q-fb').innerHTML = '<p class="fb try">Not quite. Check your working and try once more.</p>';
    };
    $('#q-show').onclick = () => { if (!$('#q-in').disabled) { record(false); $('#q-in').disabled = true; } solution(); };
    $('#q-next').onclick = fresh;
    dots(); fresh();
  }

  /* ---------- router ---------- */
  function frequencyPage(view) {
    view.innerHTML = `
      <header class="cp">
        <p class="cp-k">Cambridge IGCSE Mathematics · 0580</p>
        <h1 class="cp-t">Past-paper frequency.</h1>
        <p class="cp-sub">Rank concepts by past-paper marks and practise the individual question parts that tested them.</p>
        <div class="cp-row"><a class="pill glass" href="#book/ig">Back to IGCSE Mathematics</a></div>
      </header>
      <section class="frequency" aria-label="Skill frequency">
        <p class="frequency-status" role="status">Loading reviewed papers…</p>
      </section>`;
    const panel = $('.frequency', view);
    import('./el-frequency.mjs?v=6')
      .then(({ mountFrequency }) => mountFrequency(panel))
      .catch(() => {
        $('.frequency-status', panel).textContent = 'The reviewed papers could not load. Reload the page to try again.';
      });
  }

  const PAGE_T = { study: 'Study', test: 'Tests', plan: 'Plan', activity: 'Activity', courses: 'Your courses', frequency: 'Past-paper frequency' };
  function route() {
    teardown();
    const view = $('#view'), h = location.hash.replace(/^#/, '').split('/');
    if (!(h[0] === 'test' && h[1] === 'run')) EL.tools.allow(true);
    let sec = '';
    if (h[0] === 'book' && book(h[1])) bookPage(view, h[1]);
    else if (h[0] === 't' && EL.byId[h[1]]) topicPage(view, h[1], h[2]);
    else if (h[0] === 'frequency') { sec = 'frequency'; frequencyPage(view); }
    else if (PAGE_T[h[0]] && EL.pages[h[0]]) { sec = h[0]; EL.pages[h[0]](view, h[1], h[2], h[3]); }
    else home(view);
    const cur = h[0] === 'book' ? h[1] : h[0] === 't' && EL.byId[h[1]] ? EL.byId[h[1]].b : '';
    EL.act.at(cur || null);
    navbar(cur, sec);
    view.classList.remove('in'); void view.offsetWidth; view.classList.add('in');
    if (EL.art) cleanup.push(EL.art.mount(view));
    document.body.dataset.page = h[0] === 't' ? 'topic' : h[0] === 'book' ? 'book' : sec ? 'tool' : 'home';
    document.title = h[0] === 't' && EL.byId[h[1]] ? EL.byId[h[1]].title + ' · Elements' : h[0] === 'book' && book(h[1]) ? book(h[1]).title + ' · Elements' : sec ? PAGE_T[sec] + ' · Elements' : 'Elements · Mathematics';
    window.scrollTo(0, 0); const f = view.querySelector('h1'); if (f && h[0]) { f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: true }); }
  }
  window.addEventListener('hashchange', () => { if (!document.body.classList.contains('gated')) route(); });
  /* the screen colour buttons (in the bar and on the start screen) */
  const themeButtons = () => { const w = EL.theme.get() === 'light'; $$('.el-theme-b').forEach((b) => { b.setAttribute('aria-pressed', w); b.title = w ? 'Dark screen' : 'White screen'; b.setAttribute('aria-label', 'White screen'); }); };
  document.addEventListener('el-theme', themeButtons);
  document.addEventListener('click', (e) => { if (e.target.closest('.el-theme-b')) EL.theme.toggle(); });
  document.addEventListener('DOMContentLoaded', () => { themeButtons(); gate(); if (!document.body.classList.contains('gated')) route(); });
})();
