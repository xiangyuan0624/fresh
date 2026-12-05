const components = { core: ['1', '3'], extended: ['2', '4'] };
const sessions = { mar: 'Feb/Mar', jun: 'May/Jun', nov: 'Oct/Nov' };
const plural = (count, word) => count + ' ' + word + (count === 1 ? '' : 's');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, href) {
  const node = element('a', text);
  node.href = href;
  return node;
}

function paperLink(paper, type = 'qp') {
  const label = sessions[paper.session] + ' ' + paper.year + ' · 0580/' + paper.variant;
  const href = 'https://files.askzbot.com/papers/cie/0580/' + paper.year + '-' + paper.session
    + '/' + type + '-' + paper.variant + '.pdf';
  return link(type === 'qp' ? label : 'Mark scheme', href);
}

function countSkills(papers) {
  const stats = new Map();
  for (const paper of papers) {
    for (const [question, codes] of Object.entries(paper.questions)) {
      for (const code of new Set(codes)) {
        if (!stats.has(code)) stats.set(code, new Map());
        const matches = stats.get(code);
        if (!matches.has(paper)) matches.set(paper, []);
        matches.get(paper).push(question);
      }
    }
  }
  return stats;
}

function skillRow([code, name, lesson], matches, total, core) {
  const row = element('li', '', 'frequency-skill');
  const count = matches?.size ?? 0;
  const parts = matches ? [...matches.values()].reduce((sum, refs) => sum + refs.length, 0) : 0;
  const title = element('strong', name);
  const meta = element('span', '', 'frequency-meta');
  const detail = total
    ? count + ' of ' + plural(total, 'paper') + ' (' + Math.round(count / total * 100) + '%)'
      + ' · ' + plural(parts, 'question part')
    : 'No reviewed papers for this selection';
  meta.textContent = core && code.startsWith('E') ? detail + ' · Outside current Core' : detail;

  if (count) {
    const details = element('details', '', 'frequency-refs');
    const summary = element('summary');
    const refs = element('ul');
    summary.append(title, meta);
    for (const [paper, questions] of matches) {
      const ref = element('li');
      ref.append(paperLink(paper), ' · Q' + questions.join(', Q'));
      refs.append(ref);
    }
    details.append(summary, refs);
    row.append(details);
  } else {
    const label = element('div', '', 'frequency-skill-name');
    label.append(title, meta);
    row.append(label);
  }

  if (lesson) {
    const lessonLink = link('Open lesson', '#t/' + lesson);
    lessonLink.setAttribute('aria-label', 'Open lesson: ' + name);
    row.append(lessonLink);
  }
  return row;
}

export async function mountFrequency(panel) {
  const response = await fetch(new URL('../data/reviewed-papers.json?v=1', import.meta.url));
  if (!response.ok) throw new Error('Reviewed papers HTTP ' + response.status);
  const data = await response.json();
  if (!panel.isConnected) return;

  panel.innerHTML = `
    <div class="frequency-filters">
      <label>Find a skill <input type="search" name="skill" placeholder="e.g. quadratics"></label>
      <label>Tier <select name="tier"><option value="extended">Extended</option><option value="core">Core</option></select></label>
      <label>Exam format <select name="period"><option value="current">2025 onward</option><option value="legacy">2022–2024</option></select></label>
      <label>Paper <select name="component"></select></label>
    </div>
    <details class="frequency-coverage">
      <summary>Reviewed papers and how we count</summary>
      <p>Paper frequency counts each reviewed paper once per skill. The question-part count shows how many tagged parts used that skill. A part can count toward more than one skill.</p>
      <p>These figures cover a sample of real papers. Use them alongside the full syllabus when planning revision.</p>
      <ul></ul>
    </details>
    <div class="frequency-toolbar">
      <p class="frequency-status" role="status"></p>
      <div class="frequency-actions" hidden>
        <button type="button" data-open="true">Expand all</button>
        <button type="button" data-open="false">Collapse all</button>
      </div>
    </div>
    <div class="frequency-results"></div>`;

  const search = panel.querySelector('[name="skill"]');
  const tier = panel.querySelector('[name="tier"]');
  const period = panel.querySelector('[name="period"]');
  const component = panel.querySelector('[name="component"]');
  const status = panel.querySelector('.frequency-status');
  const coverage = panel.querySelector('.frequency-coverage ul');
  const actions = panel.querySelector('.frequency-actions');
  const results = panel.querySelector('.frequency-results');
  let openTopics = new Set();
  let wasSearching = false;

  function setComponents() {
    const previous = component.value;
    component.replaceChildren(new Option('All papers', ''));
    for (const paper of components[tier.value]) {
      const format = period.value === 'current' ? (paper < '3' ? ' · Non-calculator' : ' · Calculator') : '';
      component.append(new Option('Paper ' + paper + format, paper));
    }
    if (components[tier.value].includes(previous)) component.value = previous;
  }

  function render() {
    if (!wasSearching) {
      openTopics = new Set([...results.querySelectorAll('.frequency-topic[open]')].map(topic => topic.dataset.name));
    }
    const query = search.value.trim().toLowerCase();
    const words = query ? query.split(/\s+/) : [];
    const core = tier.value === 'core';
    const papers = data.papers.filter(paper => components[tier.value].includes(paper.variant[0])
      && (period.value === 'current' ? paper.year >= 2025 : paper.year < 2025)
      && (!component.value || paper.variant[0] === component.value));
    const stats = countSkills(papers);
    const groups = document.createDocumentFragment();
    let count = 0;

    for (const [name, skills] of Object.entries(data.topics)) {
      const ranked = skills.filter(([code, title]) =>
        (!core || code.startsWith('C') || stats.has(code))
        && words.every(word => (name + ' ' + title + ' ' + code).toLowerCase().includes(word)));
      if (!ranked.length) continue;

      const appearances = ([code]) => stats.get(code)?.size ?? 0;
      ranked.sort((a, b) => appearances(b) - appearances(a));
      const seen = ranked.filter(skill => appearances(skill) > 0).length;
      count += ranked.length;

      const group = element('details', '', 'frequency-topic');
      group.dataset.name = name;
      group.open = Boolean(query) || openTopics.has(name);
      const summary = element('summary', '', 'frequency-topic-summary');
      summary.append(element('strong', name), element('span',
        plural(ranked.length, 'skill') + (papers.length ? ' · ' + seen + ' seen in sample' : ''),
        'frequency-meta'));
      const list = element('ul', '', 'frequency-skills');
      for (const skill of ranked) list.append(skillRow(skill, stats.get(skill[0]), papers.length, core));
      group.append(summary, list);
      groups.append(group);
    }

    results.replaceChildren(groups);
    wasSearching = Boolean(query);
    actions.hidden = count === 0;
    coverage.replaceChildren(...papers.map(paper => {
      const item = element('li');
      item.append(paperLink(paper), ' · ', paperLink(paper, 'ms'));
      return item;
    }));
    const years = [...new Set(papers.map(paper => paper.year))].sort((a, b) => a - b);
    const sample = papers.length
      ? plural(papers.length, 'reviewed paper') + ' · ' + years.join(', ')
      : 'No reviewed papers match these filters';
    status.textContent = sample + '. ' + (count ? plural(count, 'skill') + '.' : 'No skills match your search.');
  }

  actions.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const group of results.querySelectorAll('.frequency-topic')) group.open = button.dataset.open === 'true';
  });
  for (const select of [tier, period]) select.addEventListener('change', () => {
    setComponents();
    render();
  });
  component.addEventListener('change', render);
  search.addEventListener('input', render);
  setComponents();
  render();
}
