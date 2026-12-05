const components = { core: ['1', '3'], extended: ['2', '4'] };
const sessions = { mar: 'Feb/Mar', jun: 'May/Jun', nov: 'Oct/Nov' };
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
  return 'https://files.askzbot.com/papers/cie/0580/' + paper.year + '-' + paper.session
    + '/' + type + '-' + paper.variant + '.pdf' + (page ? '#page=' + page : '');
}

function tally(papers) {
  const bySkill = new Map();
  let taggedMarks = 0;
  for (const paper of papers) {
    for (const [ref, marks, page, codes] of paper.questions) {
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

function packButton(code, filters) {
  const area = element('div', '', 'frequency-pack');
  const button = element('button', 'Download practice PDF', 'pill');
  button.type = 'button';
  const status = element('p', '', 'frequency-meta');
  status.setAttribute('role', 'status');
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Making your practice PDF…';
    try {
      const params = new URLSearchParams({ code, ...filters });
      const response = await fetch('/__fresh_maths_pack/download?' + params);
      if (response.status === 422) throw new Error(await response.text());
      if (!response.ok) throw new Error('The practice PDF could not be made. Please try again.');
      const file = await response.blob();
      const url = URL.createObjectURL(file);
      const download = link('', url);
      download.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1]
        || 'maths-practice.pdf';
      area.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      status.textContent = 'Practice PDF downloaded.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  area.append(button, status);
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
    if (packFilters) body.append(packButton(code, packFilters));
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
  const response = await fetch(new URL('../data/reviewed-papers.json?v=2', import.meta.url));
  if (!response.ok) throw new Error('Reviewed papers HTTP ' + response.status);
  const data = await response.json();
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const canDownload = local && await fetch('/__fresh_maths_pack/status')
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
      <p>The sample covers the February/March sitting from 2018 to 2025. Filter to the 2025 format to compare papers that use the current structure.</p>
      <p>Each question part uses its printed mark value. For a part tagged with several concepts, we divide the marks evenly between them for the ranking. A concept’s share uses the full marks available in the selected papers. Questions on removed topics stay outside the rankings.</p>
      <p>Expand a concept to see its question parts. Each reference opens the source at the relevant page when available.</p>
      <ul></ul>
    </details>
    <div class="frequency-toolbar">
      <p class="frequency-status" role="status"></p>
      <div class="frequency-actions" hidden>
        <button type="button" data-open="true">Expand all groups</button>
        <button type="button" data-open="false">Collapse all groups</button>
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
    const papers = data.papers.filter(paper => components[tier.value].includes(paper.variant[0])
      && (period.value === 'all' || (period.value === 'current' ? paper.year >= 2025 : paper.year < 2025))
      && (!component.value || paper.variant[0] === component.value))
      .sort((a, b) => b.year - a.year || a.variant.localeCompare(b.variant));
    const total = papers.reduce((sum, paper) => sum + paper.maxMarks, 0);
    const { bySkill, taggedMarks } = tally(papers);
    const ranked = catalogue
      .filter(({ topic, skill: [code, name] }) => (tier.value !== 'core' || code.startsWith('C') || bySkill.has(code))
        && words.every(word => (name + ' ' + topic + ' ' + code).toLowerCase().includes(word)))
      .map(entry => ({ ...entry, stats: bySkill.get(entry.skill[0]) }))
      .sort((a, b) => (b.stats?.marks ?? 0) - (a.stats?.marks ?? 0) || a.skill[1].localeCompare(b.skill[1]));

    const packFilters = canDownload ? { tier: tier.value, period: period.value, component: component.value } : null;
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
    actions.hidden = !ranked.length;
    const years = papers.map(paper => paper.year);
    const yearLabel = years.length ? (Math.min(...years) === Math.max(...years)
      ? String(years[0]) : Math.min(...years) + '–' + Math.max(...years)) : '';
    const sample = papers.length ? plural(papers.length, 'reviewed paper') + ' · Feb/Mar ' + yearLabel
      + ' · ' + fmt(taggedMarks) + ' of ' + fmt(total) + ' marks tagged.' : 'No reviewed papers match these filters.';
    status.textContent = sample + ' ' + (ranked.length ? plural(ranked.length, 'concept') + '.' : 'No concepts match your search.');

    coverage.replaceChildren(...papers.map(paper => {
      const item = element('li');
      item.append(link(paperLabel(paper) + ' mark scheme', paperUrl(paper, 'ms')));
      return item;
    }));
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
