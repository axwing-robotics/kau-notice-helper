/* 홈페이지에 붙인 모습을 보여 주는 게시판 예시. 공개 자료의 공지 목록을 학교 게시판처럼 그린다.
 * 목록, 쪽 넘기기, 글 보기가 모두 실제 페이지 이동이라, 도우미를 열어 둔 채 옮겨 다니면 대화가 이어지는 것을 볼 수 있다.
 * 도우미를 띄우는 것은 loader.js 한 줄뿐이고, 이 파일은 도우미와 아무것도 주고받지 않는다. */
(async () => {
  'use strict';
  const PER_PAGE = 10;
  const query = new URLSearchParams(location.search);
  const main = document.getElementById('board'),
    menu = document.getElementById('boards');
  const el = (name, props, ...kids) => {
    const e = Object.assign(document.createElement(name), props);
    e.append(...kids);
    return e;
  };
  const link = (to, text, className = '') => el('a', { href: '?' + new URLSearchParams(to), textContent: text, className });
  const read = async file => {
    const r = await fetch('../data/' + file);
    if (!r.ok) throw new Error(file + ' ' + r.status);
    return r.json();
  };

  /** 공개 자료에서 가린 연락처 자리에는 원문을 보라고 적는다 */
  const unmask = text =>
    text?.replace(/\(\s*\[메일\]\s*\)|\[메일\]/g, '(메일은 원문에서 확인)').replace(/\(\s*\[전화\]\s*\)|\[전화\]/g, '(전화는 원문에서 확인)');
  /** 목록 파일을 한 게시판의 글 목록으로 편다. seq는 바로 앞 글과의 차이로 적혀 있다 */
  function postsOf(index, board) {
    const { b, seq, t, dp, dt } = index.cols,
      posts = [];
    for (let i = 0, no = 0; i < index.n; i++) {
      no += seq[i];
      if (index.boards[b[i]] === board) posts.push({ i, no, title: t[i], dept: index.depts[dp[i]], date: dt[i] });
    }
    return posts;
  }
  function listPage(board, posts) {
    const last = Math.ceil(posts.length / PER_PAGE),
      page = Math.min(Math.max(Math.trunc(query.get('page')) || 1, 1), last),
      first = page - ((page - 1) % 5);
    const row = p =>
      el(
        'tr',
        {},
        el('td', {}, link({ code: board.code, mode: 'read', seq: p.no }, p.title)),
        el('td', { textContent: p.dept }),
        el('td', { textContent: p.date }),
      );
    const pages = el('p', { className: 'pages' });
    if (first > 1) pages.append(link({ code: board.code, page: first - 1 }, '이전'));
    for (let n = first; n < first + 5 && n <= last; n++) {
      const a = link({ code: board.code, page: n }, n);
      if (n === page) a.ariaCurrent = 'page';
      pages.append(a);
    }
    if (first + 5 <= last) pages.append(link({ code: board.code, page: first + 5 }, '다음'));
    return [
      el(
        'table',
        {},
        el('thead', {}, el('tr', {}, ...['제목', '작성자', '등록일'].map(textContent => el('th', { textContent, scope: 'col' })))),
        el('tbody', {}, ...posts.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(row)),
      ),
      pages,
    ];
  }
  async function readPage(index, board, posts) {
    const at = posts.findIndex(p => String(p.no) === query.get('seq')),
      post = posts[at];
    const back = link({ code: board.code }, '목록', 'button');
    if (!post) return [el('p', { className: 'note', textContent: '이 번호의 공지를 찾지 못했어요.' }), el('p', { className: 'acts' }, back)];
    const bucket = index.hb.find(h => h.i === post.i)?.k,
      body = bucket && unmask((await read('bodies/' + bucket + '.json').catch(() => null))?.['n' + post.no]?.x);
    const near = (word, p) => p && el('li', {}, el('span', { textContent: word }), link({ code: board.code, mode: 'read', seq: p.no }, p.title));
    return [
      el(
        'article',
        {},
        el('h2', { textContent: post.title }),
        el('p', { className: 'by', textContent: post.dept + ' · ' + post.date }),
        el('p', { className: 'text', textContent: body || '글로 옮긴 내용이 없는 공지예요. 학교 원문에서 확인하세요.' }),
        el('p', { className: 'note', textContent: body ? '공지의 일부만 옮긴 글이에요. 전체 내용은 학교 원문에서 확인하세요.' : '' }),
      ),
      el(
        'p',
        { className: 'acts' },
        el('a', {
          href: `${index.base_url}${board.php}.php?code=${board.code}&page=&mode=read&seq=${post.no}`,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'button',
          textContent: '학교 원문 열기',
        }),
        back,
      ),
      el('ul', {}, ...[near('다음 글', posts[at - 1]), near('이전 글', posts[at + 1])].filter(Boolean)),
    ];
  }

  try {
    const index = await read('corpus_index.json'),
      board = index.boards.find(b => b.code === query.get('code')) || index.boards[0],
      posts = postsOf(index, board);
    for (const b of [...index.boards].sort((x, y) => x.code.localeCompare(y.code))) {
      const a = link({ code: b.code }, b.name);
      if (b === board) a.ariaCurrent = 'page';
      menu.append(a);
    }
    const inside = query.get('mode') === 'read' ? await readPage(index, board, posts) : listPage(board, posts);
    main.replaceChildren(el('h1', { textContent: board.name }), ...inside);
  } catch (e) {
    console.error(e.message);
    main.replaceChildren(el('p', { className: 'note', textContent: '공지 목록을 불러오지 못했어요. 새로 고쳐 다시 시도해 주세요.' }));
  }
})();
