const components = { core: ['1', '3'], extended: ['2', '4'] };
const sessions = { mar: 'Feb/Mar', jun: 'May/Jun', nov: 'Oct/Nov' };
const archiveSessions = { mar: 'feb-march', jun: 'may-june', nov: 'oct-nov' };
const paperKey = ({ year, session, variant }) => year + ':' + session + ':' + variant;
const paperOrder = (a, b) => b.year - a.year
  || Object.keys(sessions).indexOf(b.session) - Object.keys(sessions).indexOf(a.session)
  || a.variant.localeCompare(b.variant);

function archivePapers() {
  const papers = [];
  for (let year = 2018; year <= 2025; year++) {
    for (const session of Object.keys(sessions)) {
      for (const component of ['1', '2', '3', '4']) {
        for (const variant of session === 'mar' ? ['2'] : ['1', '2', '3']) {
          papers.push({ year, session, variant: component + variant });
        }
      }
    }
  }
  return papers.sort(paperOrder);
}

function archiveUrl({ year, session, variant }) {
  return 'https://nobleeducators.com/past-papers/igcse/mathematics-0580/'
    + year + '-' + archiveSessions[session] + '/paper-' + variant;
}
const plural = (count, word) => count + ' ' + word + (count === 1 ? '' : 's');
const markNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const fmt = number => markNumber.format(number);
const bands = [
  ['high', 'High priority', 'At least 2% of the available marks'],
  ['medium', 'Medium priority', '1% to less than 2%'],
  ['low', 'Lower priority', 'Less than 1%, with at least one appearance'],
  ['unseen', 'No recorded marks', 'No matching question parts in the selected papers'],
];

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

function paperLabel(paper) {
  return sessions[paper.session] + ' ' + paper.year + ' · 0580/' + paper.variant;
}

function paperUrl(paper, type, page) {
  if (paper.session !== 'mar') {
    const session = paper.session === 'jun' ? 's' : 'w';
    return 'https://papers.xtremepape.rs/CAIE/IGCSE/Mathematics%20%280580%29/0580_'
      + session + paper.year % 100 + '_' + type + '_' + paper.variant + '.pdf' + (page ? '#page=' + page : '');
  }
  return 'https://files.askzbot.com/papers/cie/0580/' + paper.year + '-' + paper.session
    + '/' + type + '-' + paper.variant + '.pdf' + (page ? '#page=' + page : '');
}

function tally(papers) {
  const bySkill = new Map();
  const seen = new Set();
  let taggedMarks = 0;
  for (const paper of papers) {
    for (const [ref, marks, page, codes] of paper.questions) {
      const key = paperKey(paper) + ':' + ref;
      if (seen.has(key)) continue;
      seen.add(key);
      const skills = [...new Set(codes)];
      if (!skills.length) continue;
      taggedMarks += marks;
      const credit = marks / skills.length;
      for (const code of skills) {
        if (!bySkill.has(code)) bySkill.set(code, { marks: 0, papers: new Set(), questions: [] });
        const stats = bySkill.get(code);
        stats.marks += credit;
        stats.papers.add(paper);
        stats.questions.push({ paper, ref, marks, page, credit });
      }
    }
  }
  return { bySkill, taggedMarks };
}

function bandFor(marks, total) {
  const share = total ? marks / total : 0;
  if (share >= 0.02) return 'high';
  if (share >= 0.01) return 'medium';
  return marks ? 'low' : 'unseen';
}

function questionRow({ paper, ref, marks, page, credit }) {
  const row = element('li', '', 'frequency-question');
  const target = link('Q' + ref, paperUrl(paper, 'qp', page));
  target.setAttribute('aria-label', 'Question ' + ref + ', ' + paperLabel(paper));
  const detail = plural(marks, 'mark') + (credit < marks ? ' · ' + fmt(credit) + ' credited to this concept' : '');
  row.append(target, element('span', paperLabel(paper), 'frequency-meta'), element('span', detail));
  return row;
}

function packViewer(code, name, filters) {
  const area = element('div', '', 'frequency-pack');
  const button = element('button', 'Show practice PDF', 'pill');
  button.type = 'button';
  button.setAttribute('aria-expanded', 'false');
  const container = element('div', '', 'frequency-pack-container');
  container.id = 'practice-pdf-' + code;
  container.hidden = true;
  button.setAttribute('aria-controls', container.id);

  button.addEventListener('click', () => {
    const show = container.hidden;
    if (show && !container.firstChild) {
      const params = new URLSearchParams({ code, ...filters });
      const viewer = element('iframe', '', 'frequency-pack-viewer');
      viewer.title = name + ' practice PDF';
      viewer.src = '/__fresh_maths_pack/view?' + params;
      container.append(viewer);
    }
    container.hidden = !show;
    button.setAttribute('aria-expanded', String(show));
    button.textContent = show ? 'Hide practice PDF' : 'Show practice PDF';
  });
  area.append(button, container);
  return area;
}
function skillRow({ skill: [code, name, lesson], topic, stats }, total, packFilters) {
  const row = element('li', '', 'frequency-skill');
  const details = element('details', '', 'frequency-refs');
  details.dataset.code = code;
  const summary = element('summary');
  const title = element('strong', name);
  const topicLabel = element('span', topic, 'frequency-meta');
  const marks = stats?.marks ?? 0;
  const share = total ? 100 * marks / total : 0;
  const parts = stats?.questions.length ?? 0;
  const paperCount = stats?.papers.size ?? 0;
  const detail = fmt(marks) + ' of ' + fmt(total) + ' marks (' + fmt(share) + '%)'
    + (parts ? ' · ' + plural(parts, 'question part') + ' across ' + plural(paperCount, 'paper') : '');
  summary.append(title, topicLabel, element('span', detail, 'frequency-marks'));
  const body = element('div', '', 'frequency-skill-body');
  if (parts) {
    if (packFilters) body.append(packViewer(code, name, packFilters));
    const questions = element('ul', '', 'frequency-question-list');
    for (const question of stats.questions) questions.append(questionRow(question));
    body.append(questions);
  } else {
    body.append(element('p', 'No matching past questions in this selection.', 'frequency-meta'));
  }
  if (lesson) body.append(link('Open Elements lesson', '#t/' + lesson));
  details.append(summary, body);
  row.append(details);
  return row;
}

export async function mountFrequency(panel) {
  const response = await fetch(new URL('../data/reviewed-papers.json?v=3', import.meta.url));
  if (!response.ok) throw new Error('Reviewed papers HTTP ' + response.status);
  const data = await response.json();
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const canPreview = local && await fetch('/__fresh_maths_pack/status')
    .then(result => result.ok && result.headers.get('Content-Type')?.startsWith('application/json'))
    .catch(() => false);
  if (!panel.isConnected) return;

  panel.innerHTML = `
    <div class="frequency-filters">
      <label>Find a concept <input type="search" name="skill" placeholder="e.g. quadratics"></label>
      <label>Tier <select name="tier"><option value="extended">Extended</option><option value="core">Core</option></select></label>
      <label>Exam format <select name="period"><option value="all">2018–2025</option><option value="current">2025 format</option><option value="legacy">2018–2024</option></select></label>
      <label>Paper <select name="component"></select></label>
    </div>
    <details class="frequency-coverage">
      <summary>Which papers are included and how marks are counted</summary>
      <p>Rankings and topic practice use the papers marked Topic indexed below. Papers awaiting topic review are available in the archive.</p>
      <p>Each question part uses its printed mark value. For a part tagged with several concepts, we divide the marks evenly between them for the ranking. A concept’s share uses the full marks available in the selected papers. Questions on removed topics stay outside the rankings.</p>
      <p>Expand a concept to see its question parts. Each reference opens the source at the relevant page when available.</p>
      <p>May/June 2020 papers were published for practice. The exams were cancelled, so these papers are outside the rankings.</p>
      <ul></ul>
    </details>
    <div class="frequency-toolbar">
      <p class="frequency-status" role="status"></p>
    </div>
    <div class="frequency-results"></div>`;

  const search = panel.querySelector('[name="skill"]');
  const tier = panel.querySelector('[name="tier"]');
  const period = panel.querySelector('[name="period"]');
  const component = panel.querySelector('[name="component"]');
  const status = panel.querySelector('.frequency-status');
  const coverage = panel.querySelector('.frequency-coverage ul');
  const results = panel.querySelector('.frequency-results');
  const archive = archivePapers();
  const catalogue = Object.entries(data.topics).flatMap(([topic, skills]) => skills.map(skill => ({ topic, skill })));
  let openGroups = new Set(['high']);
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
    if (results.childElementCount && !wasSearching) {
      openGroups = new Set([...results.querySelectorAll('.frequency-topic[open]')].map(group => group.dataset.band));
    }
    const openSkills = new Set([...results.querySelectorAll('.frequency-refs[open]')].map(skill => skill.dataset.code));
    const query = search.value.trim().toLowerCase();
    const words = query ? query.split(/\s+/) : [];
    const matchesFilters = paper => components[tier.value].includes(paper.variant[0])
      && (period.value === 'all' || (period.value === 'current' ? paper.year >= 2025 : paper.year < 2025))
      && (!component.value || paper.variant[0] === component.value);
    const archiveSelection = archive.filter(matchesFilters);
    const papers = data.papers.filter(paper => matchesFilters(paper) && !(paper.year === 2020 && paper.session === 'jun'))
      .sort(paperOrder);
    const indexed = new Set(papers.map(paperKey));
    const total = papers.reduce((sum, paper) => sum + paper.maxMarks, 0);
    const { bySkill, taggedMarks } = tally(papers);
    const ranked = catalogue
      .filter(({ topic, skill: [code, name] }) => (tier.value !== 'core' || code.startsWith('C') || bySkill.has(code))
        && words.every(word => (name + ' ' + topic + ' ' + code).toLowerCase().includes(word)))
      .map(entry => ({ ...entry, stats: bySkill.get(entry.skill[0]) }))
      .sort((a, b) => (b.stats?.marks ?? 0) - (a.stats?.marks ?? 0) || a.skill[1].localeCompare(b.skill[1]));

    const packFilters = canPreview ? { tier: tier.value, period: period.value, component: component.value } : null;
    const groups = document.createDocumentFragment();
    for (const [key, title, description] of bands) {
      const entries = ranked.filter(entry => bandFor(entry.stats?.marks ?? 0, total) === key);
      if (!entries.length) continue;
      const group = element('details', '', 'frequency-topic');
      group.dataset.band = key;
      group.open = Boolean(query) || openGroups.has(key);
      const summary = element('summary', '', 'frequency-topic-summary');
      summary.append(element('strong', title), element('span',
        plural(entries.length, 'concept') + ' · ' + description, 'frequency-meta'));
      const list = element('ol', '', 'frequency-skills');
      for (const entry of entries) {
        const row = skillRow(entry, total, packFilters);
        row.firstElementChild.open = openSkills.has(entry.skill[0]);
        list.append(row);
      }
      group.append(summary, list);
      groups.append(group);
    }
    results.replaceChildren(groups);
    wasSearching = Boolean(query);
    const sample = fmt(indexed.size) + ' of ' + plural(archiveSelection.length, 'archived paper')
      + ' topic indexed' + (papers.length ? ' · ' + fmt(taggedMarks) + ' of ' + fmt(total) + ' marks tagged.' : '.');
    status.textContent = sample + ' ' + (ranked.length ? plural(ranked.length, 'concept') + '.' : 'No concepts match your search.');

    coverage.replaceChildren(...archiveSelection.map(paper => {
      const item = element('li');
      const reviewed = indexed.has(paperKey(paper));
      const cancelled = paper.year === 2020 && paper.session === 'jun';
      item.append(link(paperLabel(paper), reviewed ? paperUrl(paper, 'qp') : archiveUrl(paper)),
        reviewed ? ' · Topic indexed · ' : cancelled ? ' · Practice only (exam cancelled)' : ' · Topic review pending');
      if (reviewed) item.append(link('Mark scheme', paperUrl(paper, 'ms')));
      return item;
    }));
  }
  for (const select of [tier, period]) select.addEventListener('change', () => {
    setComponents();
    render();
  });
  component.addEventListener('change', render);
  search.addEventListener('input', render);
  setComponents();
  render();
}
