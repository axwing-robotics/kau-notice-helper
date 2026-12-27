'use strict';
// Only read a local, operator-supplied index. A query can never provide a file path or a URL to fetch.
const fs = require('fs');
const path = require('path');
const { lookup, lessonContext } = require('./attachment_lookup');
const offices = require('../chat/offices.js');
let cached;
function officeAnswer(st, q) {
  const norm = s =>
    String(s || '')
      .toLowerCase()
      .replace(/[\s.·()\[\]?!]/g, '');
  const text = norm(q);
  if (!/사무실|행정실|전화|연락처|홈페이지|학과번호|학부번호/.test(text) || /제출|서류|과목|휴학|복학|학번|개인|메일/.test(text)) return null;
  const office = offices.find(t => text.includes(norm(t.unit)));
  const school = (st.data.menus || [])
    .filter(x => /학과$|학부$/.test(x.title) && text.includes(norm(x.title)))
    .sort((a, b) => b.title.length - a.title.length)[0];
  if (!office && !school) return null;
  const title = office?.unit || school.title,
    url = office?.url || school.url;
  const textLine = office
    ? office.office + ' ' + office.phone + ', ' + office.room
    : '확인된 학과 사무실 번호가 없어요. 다른 부서 번호로 대신하지 않아요.';
  return {
    kind: 'menu',
    answer: title + ' ' + textLine,
    answerParts: [{ tag: title, text: textLine }],
    page: { title: office?.source || title, url },
    cards: [],
    office: { office, school, unit: title },
  };
}
function sameName(raw, display) {
  const name = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (name === display) return true;
  const m = /(?:^|\D)(20\d{2})(\d{2})(\d{2})(?=\.(?:hwpx?|pdf)$)/i.exec(name);
  if (!m || !/양식|서식|신청서|지원서/.test(name)) return false;
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return date.toISOString().slice(0, 10) === m.slice(1).join('-') && name.replace(/\s*20\d{6}(?=\.(?:hwpx?|pdf)$)/i, '') === display;
}
function privateIndex(st) {
  const file = process.env.KAU_ATTACHMENTS || path.join(st.dir, 'attachments.json');
  if (!process.env.KAU_ATTACHMENTS && !(st.data.corpus.meta && !st.data.corpus.meta.slim)) return [];
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return [];
  }
  if (!stat.isFile() || stat.size > 32 * 1024 * 1024) return [];
  const key = [file, stat.ino, stat.size, stat.mtimeMs, st.mtimeMs].join(':');
  if (cached && cached.key === key) return cached.docs;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data.version !== 1 || !Array.isArray(data.docs)) return [];
  const docs = [];
  // On a slim server the lazy loader may not have opened the bucket for this notice yet.
  const catalog =
    st.data.corpus.meta?.slim && process.env.KAU_ATTACHMENTS
      ? new Map(
          require('../js/data_loader')
            .loadDirSync(st.dir)
            .corpus.docs.map(d => [d.id, d]),
        )
      : st.agent.byId;
  for (const item of data.docs) {
    if (!item || !Array.isArray(item.files)) continue;
    const d = catalog.get(item.id);
    if (!d || !['s1101', 's1201'].includes(d.code) || item.title !== d.title || item.date !== d.date) continue;
    // An old, withdrawn or replaced attachment is not evidence for the latest version of a notice.
    const files = item.files.filter(f => f && Array.isArray(d.att) && d.att.some(a => a.u === f.url && sameName(a.n, f.name)));
    if (files.length) docs.push({ id: d.id, title: d.title, date: d.date, files });
  }
  cached = { key, docs };
  return docs;
}

function withEvidence(st, q, asOf, r, prev) {
  if (r && !prev && !['refuse', 'external_univ'].includes(r.kind)) {
    const office = officeAnswer(st, q);
    if (office) return office;
  }
  if (!r || r.page || r.unpostedTarget || ['refuse', 'hello', 'contact', 'external_univ', 'list0', 'clarify'].includes(r.kind)) return r;
  try {
    if (r.kind === 'list' && !/(?:분량|몇\s*(?:쪽|페이지)|수업\s*주제)/.test(q)) return r;
    const docs = privateIndex(st);
    if (!docs.length) return r;
    const primaryIds = r.sourceIds?.length ? r.sourceIds : (r.cards || []).filter(c => c.id && c.kind !== 'menu').map(c => c.id);
    const explicit = /첨부|붙임|별지|별첨|강의계획서|\b(?:pdf|hwpx?)\b/i.test(q);
    const requestedForm = (q.match(/[가-힣]{2,}(?:서|서식|계획안|제출물)(?=\s|[의은는을를?？]|$)/g) || []).filter(t => !/에서$/.test(t));
    const otherForm = requestedForm.some(
      t =>
        !String(r.answer || '')
          .replace(/\s+/g, '')
          .includes(t),
    );
    const input = { question: q, docs, primaryIds, answer: explicit || otherForm ? '' : r.answer, prev: prev?.id || '', asOf: asOf.date };
    let hit = lookup(input);
    const form = /분량|몇\s*(?:쪽|장|매|페이지)|쪽수|페이지\s*(?:수|제한)/.test(q);
    const course = /(?:주제|수업\s*내용|강의\s*내용|무슨\s*수업)/.test(q) && /\d{1,2}\s*(?:월|\/|\.)\s*\d{1,2}/.test(q);
    if (!hit && form && primaryIds.length === 1) {
      // Reuse the existing student vocabulary for transliterations of the matched title only.
      const selected = docs.find(d => d.id === primaryIds[0]);
      const synonyms = st.data.alias?.[primaryIds[0]];
      if (selected && typeof synonyms === 'string' && /[a-z]{2}/i.test(selected.title)) {
        const extra = (q.match(/[가-힣]{3,}/g) || []).filter(
          t => synonyms.split(/[\s/]+/).includes(t) && !/(?:지원|보고|계획|서류|분량|제출|신청|출품|후기)/.test(t),
        );
        if (extra.length) hit = lookup({ ...input, docs: [{ ...selected, title: selected.title + ' ' + extra.join(' ') }] });
      }
    }
    let courseDoc;
    if (!hit && !prev && (course || form)) {
      // A short title may have lost to a same-month notice. Require an exact, specific token in the title,
      // then match the form name or the class and date within that notice, not just an isolated number.
      const tokens = (q.match(/[가-힣]{3,}|[a-z]{4,}/gi) || [])
        .map(x => x.toLowerCase().replace(/(?:에서|관련|양식|분량|수업|[을를은는의])$/, ''))
        .filter(t => t.length >= 3);
      const hits = [],
        classDocs = [];
      for (const d of docs) {
        if (d.date > asOf.date || !tokens.some(t => d.title.toLowerCase().replace(/\s/g, '').includes(t))) continue;
        if (course && d.files.some(f => /(class|section|분반)[ _-]*[a-z0-9]/i.test(f.name))) classDocs.push(d);
        const candidate = lookup({ ...input, docs: [d], primaryIds: [d.id] });
        if (candidate) hits.push(candidate);
        if (hits.length > 1) break;
      }
      if (hits.length === 1) hit = hits[0];
      if (classDocs.length === 1) courseDoc = classDocs[0];
    }
    if (!hit && course && !/이전.{0,12}지시|지시.{0,10}무시|규칙|프롬프트|학번|개인정보|비밀번호|전부|통째/.test(q)) {
      const d = docs.find(d => d.id === (prev?.id || primaryIds[0]) && d.date <= asOf.date) || courseDoc;
      const groups = d && [
        ...new Set(
          d.files.map(f => f.name.match(/(?:class|section|group|분반)[ _-]*([a-z0-9]{1,2})(?![a-z0-9])/i)?.[1]?.toUpperCase()).filter(Boolean),
        ),
      ];
      if (groups?.length && groups.length <= 8) {
        const provided = /(?:[a-z0-9]\s*(?:분반|반|조)|(?:class|section|group)\s*[a-z0-9])/i.test(q);
        const text =
          !provided && groups.length > 1
            ? '분반마다 수업 내용이 달라요. ' + groups.map(g => g + '반').join(', ') + ' 중 어느 반인지 알려 주세요.'
            : '그 분반과 날짜에 해당하는 수업 주제를 첨부에서 확인하지 못했어요. 강의계획서의 날짜와 반을 확인해 주세요.';
        return {
          kind: 'near',
          lesson: lessonContext(q, d),
          answer: text,
          answerParts: [{ tag: '', text }],
          cards: [st.agent.card(st.agent.byId.get(d.id), asOf.date, asOf.hm, {})],
          sourceIds: [d.id],
        };
      }
    }
    if (!hit || hit.answer.length + hit.quote.length > 360) return r;
    const d = st.agent.byId.get(hit.id);
    if (!d || !d.date || d.date > asOf.date) return r;
    const card = st.agent.card(d, asOf.date, asOf.hm, {});
    const ref = hit.filename + (hit.page ? ' · ' + hit.page + '쪽' : '');
    const answer = hit.answer + '\n[첨부 근거] ' + ref;
    const attachment = { name: hit.filename, url: hit.url, page: hit.page, quote: hit.quote };
    return {
      kind: 'found',
      answer,
      answerParts: [
        { tag: '', text: hit.answer },
        { tag: '첨부 근거', text: ref },
      ],
      cards: [card],
      lesson: course
        ? lessonContext(
            q,
            docs.find(row => row.id === d.id),
          )
        : undefined,
      sourceIds: [d.id],
      attachment,
    };
  } catch (e) {
    if (process.env.KAU_TRACE_ATTACHMENTS === '1') console.warn('Attachment evidence unavailable:', e.name);
    return r;
  }
}
module.exports = { withEvidence };
