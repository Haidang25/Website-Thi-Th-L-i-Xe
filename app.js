'use strict';
{
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const SRC = window.PACK ? 'data-img' : 'src';   // bản đăng thử gói hình vào JSON, xem goi-hinh.js
const TOPICS = {quytac: 'Quy tắc giao thông', vanhoa: 'Văn hóa, đạo đức, PCCC và cứu hộ', kythuat: 'Kỹ thuật lái xe', cautao: 'Cấu tạo và sửa chữa', bienbao: 'Báo hiệu đường bộ', sahinh: 'Sa hình và xử lý tình huống'};
const KEY = 'thithu-b-v1';
const DB = Object.assign({seen: {}, saved: [], hist: [], cur: null, mode: null, note: null, p: null, g: {}, v: null}, load());   // p: phần ôn đang mở, g: câu trả lời theo nhóm, v: bài đang xem lại
const LOAI = {sai: ['Đáp án có vẻ sai', 'Trang vẫn chấm theo file, nhưng đáp án này có vẻ không đúng.'], luat: ['Luật đã đổi', 'Đáp án trong file không còn khớp với quy định hiện hành.'], xem: ['Cần xem lại', 'Câu chữ, hình hoặc mũi tên trong file chưa rõ.'], doi: ['Chi tiết đã đổi', 'Vẫn chọn đáp án này, nhưng quy định hiện hành khác ở một số chi tiết.'], ten: ['Tên luật cũ', 'Trang không thấy đáp án phải đổi, chỉ có tên luật đã cũ.']};
let Q = [], byId = new Map(), R = null, N = null, L = null, paper = 0, notes = 'chinh';
let P = {filter: 'quytac', text: '', i: 0, pick: {}};   // ôn tập
let V = null;                                            // {rec, i, wrong}: xem lại bài

function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function keep() {   // ghi lại phần ôn tập và bài đang xem để tải lại trang không mất
  DB.p = P; DB.v = V && {at: V.rec.at, i: V.i, wrong: V.wrong};
  if (!P.text.trim() && P.list && !/^(wrong|new)$/.test(P.filter)) DB.g[P.filter] = {id: P.list[P.i], pick: P.pick};
  save();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch { /* trình duyệt chặn lưu trữ */ } }
const mode = id => R.modes.find(m => m.id === id) || R.modes[0];
const num = q => `câu ${q.id - 1000} trong file`;   // id = 1000 + số câu trong file
const ghi = q => N.cau[q.id - 1000];
const liet = id => id - 1000 in L.cau;   // câu điểm liệt
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const left = () => Math.max(0, Math.ceil((DB.cur.end - Date.now()) / 1000));

/* ---------- Tạo đề và chấm ---------- */
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(list, rand) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makePaper(m, no) {
  const rand = no ? rng(no * 7919 + m.count) : Math.random, ids = [];
  ids.push(...shuffle(Q.filter(q => liet(q.id)), rand).slice(0, m.liet).map(q => q.id));
  for (const [k, n] of Object.entries(m.mix)) {   // các câu điểm liệt đã lấy tính vào số câu của chủ đề đó
    const had = ids.filter(id => byId.get(id).topic === k).length;
    ids.push(...shuffle(Q.filter(q => q.topic === k && !liet(q.id)), rand).slice(0, n - had).map(q => q.id));
  }
  return shuffle(ids, rand);
}
function grade(ids, ans, m) {
  const right = ids.filter(id => ans[id] === byId.get(id).answer).length;
  const crit = ids.filter(id => liet(id) && ans[id] !== byId.get(id).answer);
  return {right, crit, need: m.pass, pass: right >= m.pass && !crit.length};
}
function mark(id, ok) { const s = DB.seen[id] || [0, 0, 0]; s[ok ? 0 : 1]++; s[2] = ok ? 1 : 0; DB.seen[id] = s; }
function start(modeId, no) {
  const m = mode(modeId), now = Date.now();
  DB.cur = {mode: m.id, no, ids: makePaper(m, no), ans: {}, flag: [], i: 0, start: now, end: now + m.minutes * 60000};
  DB.mode = m.id; save(); go('lam-bai');
}
function finish() {
  const c = DB.cur; if (!c) return;
  const m = mode(c.mode), g = grade(c.ids, c.ans, m);
  c.ids.forEach(id => { if (id in c.ans) mark(id, c.ans[id] === byId.get(id).answer); });
  const rec = {mode: m.id, no: c.no, ids: c.ids, ans: c.ans, at: Date.now(), used: Math.round((Math.min(Date.now(), c.end) - c.start) / 1000), ...g};
  DB.hist = [rec, ...DB.hist].slice(0, 30); DB.cur = null; save();
  V = {rec, i: 0, wrong: false}; if ($('#dlg').open) $('#dlg').close(); go('ket-qua');
}

/* ---------- Mảnh giao diện ---------- */
function question(q, pick, show, label, tag = true) {
  return `<p class="dim small">${label} · ${TOPICS[q.topic]}${tag && liet(q.id) ? ' <span class="tag">Điểm liệt</span>' : ''}${show && ghi(q) && ghi(q).loai !== 'ten' ? ` <span class="tag ${ghi(q).loai}">${LOAI[ghi(q).loai][0]}</span>` : ''}</p>
  <p class="q">${esc(q.text)}</p>
  ${q.image ? `<button class="pic${q.full ? ' full' : ''}" data-act="zoom" data-v="${esc(q.image)}" aria-label="Phóng to hình"><img ${SRC}="${esc(q.image)}" alt="${q.full ? 'Đề bài và các phương án' : 'Hình minh họa'}, câu ${num(q)}"></button>` : ''}
  <div>${q.options.map((o, i) => {
    const ok = show && i === q.answer, no = show && i === pick && !ok;
    return `<button class="opt${ok ? ' ok' : no ? ' no' : i === pick ? ' sel' : ''}" data-act="pick" data-v="${i}" aria-pressed="${i === pick}"${show ? ' disabled' : ''}><i>${i + 1}</i><span>${esc(o)}</span>${ok ? `<em>${/^(sai|luat)$/.test(ghi(q)?.loai) ? 'Theo file' : 'Đúng'}</em>` : no ? '<em>Bạn chọn</em>' : ''}</button>`;
  }).join('')}</div>
  ${show ? noteBox(q) : ''}`;
}
function noteBox(q) {
  const g = ghi(q); if (!g) return '';
  const m = /^bo600-(\d+)$/.exec(g.nguon), n = N.nguon[g.nguon];
  const src = m ? `Đối chiếu với câu ${m[1]}, bộ 600 câu của Cục CSGT năm 2025.` : n ? `Nguồn: <a href="${esc(n[1])}" target="_blank" rel="noopener">${esc(n[0])}</a>.` : '';
  return `<div class="note ${g.loai}"><p><b>${LOAI[g.loai][0]}.</b> ${esc(g.text)}</p>${g.ten ? '<p class="small">Câu này còn dẫn tên Luật Giao thông đường bộ 2008, đã hết hiệu lực từ 01/01/2025.</p>' : ''}${src ? `<p class="small">${src}</p>` : ''}</div>`;
}
const saveBtn = id => `<button class="ghost" data-act="save" data-v="${id}" aria-pressed="${DB.saved.includes(id)}">${DB.saved.includes(id) ? 'Bỏ lưu' : 'Lưu câu'}</button>`;
const art = `<svg viewBox="0 0 520 400" role="img" aria-label="Con đường với biển cấm, biển nguy hiểm và biển hiệu lệnh">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f8fe0" stop-opacity="0"/><stop offset="1" stop-color="#8cc4f5"/></linearGradient></defs>
<path d="M0 60H520V250H0z" fill="url(#sky)"/>
<path d="M0 222C70 170 120 190 180 214S310 160 380 196 480 190 520 176V270H0z" fill="#2f78c2"/>
<path d="M0 250C90 226 190 246 270 240S430 226 520 238V400H0z" fill="#123f74"/>
<path d="M248 240h24L470 400H50z" fill="#2b3440"/><path d="M248 240h3L74 400H50zM269 240h3L470 400h-24z" fill="#fff"/>
<path d="M258.800 248h2.400l1 14h-4.400zM257 274h6l2 22h-10zM254 310h12l3 32h-18zM250 358h20l4 42h-28z" fill="#fff"/>
<g><path d="M96 150h9v220h-9z" fill="#c9d3dd"/><path d="M102 150h3v220h-3z" fill="#8b98a6"/><circle cx="100" cy="112" r="62" fill="#fff"/><circle cx="100" cy="112" r="59" fill="#d3222a"/><circle cx="100" cy="112" r="43" fill="#fff"/><text x="100" y="129" text-anchor="middle" font-family="Overpass,Arial" font-weight="800" font-size="48" fill="#14202c">50</text></g>
<g><path d="M416 150h9v220h-9z" fill="#c9d3dd"/><path d="M422 150h3v220h-3z" fill="#8b98a6"/><path d="M420 36l70 120a8 8 0 0 1-7 12H357a8 8 0 0 1-7-12z" fill="#d3222a" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M420 68l47 84h-94z" fill="#ffc629"/><path d="M415 96h10l-2 30h-6z" fill="#14202c"/><circle cx="420" cy="137" r="6" fill="#14202c"/></g>
<g><path d="M333 226h5v84h-5z" fill="#c9d3dd"/><circle cx="335" cy="212" r="27" fill="#fff"/><circle cx="335" cy="212" r="24.500" fill="#0b4ea2"/><path d="M335 194l13 15h-8v19h-10v-19h-8z" fill="#fff"/></g></svg>`;

/* ---------- Các trang ---------- */
const views = {
  'trang-chu'() {
    const m = R.modes[0];
    const c = DB.cur, n = Q.filter(q => DB.seen[q.id]).length;
    return `${c ? `<div class="resume"><div class="in"><p><b>Bạn đang làm dở một bài.</b> Đã trả lời ${Object.keys(c.ans).length}/${c.ids.length} câu, đồng hồ vẫn chạy.</p><button class="main" data-act="go" data-v="lam-bai">Làm tiếp</button></div></div>` : ''}
    <section class="hero"><div class="in"><div class="form">
      <h1>Thi thử lý thuyết lái xe hạng B</h1>
      <p>Dành cho cán bộ, chiến sĩ và học viên Công an nhân dân tự ôn.</p>
      <div class="luat-thi"><b>${m.count} câu, ${m.minutes} phút</b><p>Đạt từ ${m.pass}/${m.count} câu đúng và không sai câu điểm liệt.</p></div>
      <div class="row"><select id="paper" aria-label="Chọn đề"><option value="0">Đề ngẫu nhiên</option>${Array.from({length: 20}, (_, i) => `<option value="${i + 1}"${paper === i + 1 ? ' selected' : ''}>Đề số ${i + 1}</option>`).join('')}</select><button class="go" data-act="start">Bắt đầu thi</button></div>
    </div>${art}</div></section>
    <section class="in"><h2>Ôn theo chủ đề</h2><p class="dim">Bạn đã làm ${n}/${Q.length} câu. Thanh xanh là số câu trả lời đúng ở lần gần nhất.</p>
    <div class="topics">${[['liet', 'Câu điểm liệt'], ...Object.entries(TOPICS), ['wrong', 'Câu hay sai của tôi']].map(([k, name]) => {
      const list = pool(k), ok = list.filter(q => DB.seen[q.id]?.[2]).length;
      return `<button class="topic" data-act="topic" data-v="${k}"><b><span>${name}</span><span>${k === 'wrong' ? `${list.length} câu` : `${ok}/${list.length}`}</span></b>${k === 'wrong' ? '<span class="dim small">Các câu bạn trả lời sai ở lần gần nhất</span>' : `<div class="bar"><i style="width:${list.length ? ok / list.length * 100 : 0}%"></i></div>`}</button>`;
    }).join('')}</div></section>`;
  },
  'lam-bai'() {
    const c = DB.cur; if (!c) return go('trang-chu');
    const q = byId.get(c.ids[c.i]), m = mode(c.mode), done = Object.keys(c.ans).length, fl = c.flag.includes(q.id);
    return `<div class="status"><div class="in"><span><b>${c.no ? `Đề số ${c.no}` : 'Đề ngẫu nhiên'}</b> <span class="dim small">${done}/${m.count} câu đã làm</span></span><span class="time" id="time" role="timer">${clock(left())}</span><button class="main" data-act="submit">Nộp bài</button></div></div>
    <div class="in exam"><section>${question(q, c.ans[q.id], false, `Câu ${c.i + 1}/${m.count}`, false)}
      <div class="row move"><button class="ghost" data-act="step" data-v="-1"${c.i ? '' : ' disabled'}>Câu trước</button><button class="ghost" data-act="flag" aria-pressed="${fl}">${fl ? 'Bỏ đánh dấu' : 'Đánh dấu'}</button><button class="main" data-act="step" data-v="1"${c.i < m.count - 1 ? '' : ' disabled'}>Câu sau</button></div></section>
    <aside><h2>Bảng câu hỏi</h2><div class="grid">${c.ids.map((id, i) => `<button data-act="jump" data-v="${i}" aria-label="Câu ${i + 1}${id in c.ans ? ', đã làm' : ''}${c.flag.includes(id) ? ', đánh dấu' : ''}" class="${id in c.ans ? 'done ' : ''}${c.flag.includes(id) ? 'flag ' : ''}${i === c.i ? 'cur' : ''}">${i + 1}</button>`).join('')}</div><p class="dim small">Chấm vàng là câu đánh dấu xem lại. Trên máy tính, bấm phím 1 đến 4 để chọn, mũi tên để chuyển câu.</p></aside></div>`;
  },
  'ket-qua'() {
    if (!V) return go('lich-su');
    DB.v = {at: V.rec.at, i: V.i, wrong: V.wrong}; save();
    const r = V.rec, m = mode(r.mode), ok = id => r.ans[id] === byId.get(id).answer;
    const list = V.wrong ? r.ids.filter(id => !ok(id)) : r.ids; V.i = Math.max(0, Math.min(V.i, list.length - 1));
    const q = byId.get(list[V.i]);
    const need = r.need || {cand: 26, cand2027: 45}[r.mode] || m.pass, crit = r.crit || [];   // bài cũ giữ mức đạt lúc làm bài
    const why = (crit.length ? `Bạn ${crit.some(id => id in r.ans) ? 'sai' : 'bỏ trống'} câu điểm liệt (câu ${crit.map(id => r.ids.indexOf(id) + 1).join(', ')}) nên không đạt.` : '') + (r.right < need ? ` Còn thiếu ${need - r.right} câu để đạt mức ${need}.` : r.pass ? `Cần ${need} câu đúng.` : '');
    return `<section class="verdict${r.pass ? ' pass' : ''}"><div class="in"><div><h1>${r.pass ? 'Đạt' : 'Chưa đạt'}</h1><p>${why} Thời gian làm bài ${clock(r.used)}.</p></div><strong>${r.right}/${r.ids.length}</strong></div></section>
    <div class="in"><h2>Kết quả theo chủ đề</h2><div class="topics">${Object.entries(TOPICS).map(([k, name]) => { const t = r.ids.filter(id => byId.get(id).topic === k), g = t.filter(ok).length; return `<div class="topic"><b><span>${name}</span><span>${g}/${t.length}</span></b><div class="bar"><i style="width:${t.length ? g / t.length * 100 : 0}%"></i></div></div>`; }).join('')}</div>
    <div class="row" style="margin:20px 0 34px"><button class="main" data-act="again">Làm đề khác</button>${r.ids.length === m.count ? '<button class="ghost" data-act="retry">Làm lại đề này</button>' : ''}</div>
    <div class="exam"><section><h2>Xem lại bài</h2>${q ? question(q, r.ans[q.id], true, `Câu ${r.ids.indexOf(q.id) + 1}, ${num(q)}${q.id in r.ans ? '' : ', bạn bỏ trống'}`) + `<div class="row move"><button class="ghost" data-act="vstep" data-v="-1"${V.i ? '' : ' disabled'}>Câu trước</button>${saveBtn(q.id)}<button class="main" data-act="vstep" data-v="1"${V.i < list.length - 1 ? '' : ' disabled'}>Câu sau</button></div>` : '<p>Không có câu sai nào.</p>'}</section>
    <aside><button class="ghost" data-act="vwrong" aria-pressed="${V.wrong}">${V.wrong ? 'Hiện tất cả câu' : 'Chỉ hiện câu sai'}</button><div class="grid">${list.map((id, i) => `<button data-act="vjump" data-v="${i}" aria-label="Câu ${r.ids.indexOf(id) + 1}, ${ok(id) ? 'đúng' : 'sai'}" class="${ok(id) ? 'ok' : 'no'}${i === V.i ? ' cur' : ''}">${r.ids.indexOf(id) + 1}</button>`).join('')}</div></aside></div></div>`;
  },
  'on-tap'() {
    return `<div class="in"><h1>Ôn tập ${Q.length} câu</h1><div class="filters"><label>Nhóm câu hỏi<select id="p-filter">${[['all', 'Tất cả các câu'], ['liet', `Câu điểm liệt (${pool('liet').length})`], ...Object.entries(TOPICS), ['wrong', 'Câu hay sai của tôi'], ['saved', 'Câu đã lưu'], ['new', 'Câu chưa làm'], ['note', 'Câu có ghi chú']].map(([k, n]) => `<option value="${k}"${k === P.filter ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Tìm theo từ hoặc số câu<input type="search" id="p-text" value="${esc(P.text)}" placeholder="Ví dụ: vòng xuyến, hoặc 306"></label></div><p class="small dim" id="p-note"${P.filter === 'liet' ? '' : ' hidden'}>Danh sách này do trang đối chiếu với 60 câu điểm liệt của Cục CSGT, chưa phải danh sách chính thức của bộ 500 câu.</p><div id="p-body">${practice()}</div></div>`;
  },
  'lich-su'() {
    const h = DB.hist, p = h.filter(r => r.pass).length;
    return `<div class="in"><h1>Kết quả của bạn</h1>${h.length ? `<p>Đạt ${p} trong ${h.length} bài gần nhất.</p><ul class="hist">${h.map((r, i) => `<li><strong>${r.right}/${r.ids.length}</strong><span><span class="${r.pass ? 'pass-t">Đạt' : 'fail-t">Chưa đạt'}</span><br><span class="small dim">${r.no ? `đề số ${r.no}` : 'đề ngẫu nhiên'}, ${new Date(r.at).toLocaleString('vi-VN', {dateStyle: 'short', timeStyle: 'short'})}</span></span><button class="ghost" data-act="open" data-v="${i}">Xem lại bài</button></li>`).join('')}</ul><button class="ghost" data-act="wipe">Xóa kết quả và tiến độ</button>` : '<p>Chưa có bài nào. Làm một đề để xem điểm và các câu cần ôn.</p><button class="main" data-act="go" data-v="trang-chu">Chọn đề thi</button>'}</div>`;
  },
  'luu-y'() {
    const all = Q.filter(ghi), cnt = k => all.filter(q => ghi(q).loai === k).length;
    const list = all.filter(q => notes === 'chinh' ? ghi(q).loai !== 'ten' : ghi(q).loai === notes).sort((x, y) => Object.keys(LOAI).indexOf(ghi(x).loai) - Object.keys(LOAI).indexOf(ghi(y).loai) || x.id - y.id);
    return `<div class="in"><h1>Câu cần lưu ý</h1><p>Trang chấm theo đáp án trong file. Các câu dưới đây được ghi chú vì đáp án có vẻ sai, luật đã đổi hoặc file chưa rõ. Kiểm tra ngày ${esc(N.kiem_tra)}.</p>
    <div class="filters one"><label>Loại ghi chú<select id="n-filter">${[['chinh', `Tất cả, trừ câu chỉ cũ tên luật (${all.length - cnt('ten')})`], ...Object.entries(LOAI).map(([k, v]) => [k, `${v[0]} (${cnt(k)})`])].map(([k, t]) => `<option value="${k}"${k === notes ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
    ${notes === 'chinh' ? '' : `<p>${LOAI[notes][1]}</p>`}
    <ul class="ylist">${list.map(q => `<li><div><b>Câu ${q.id - 1000}</b> <span class="tag ${ghi(q).loai}">${LOAI[ghi(q).loai][0]}</span></div>${q.full ? `<button class="pic full" data-act="zoom" data-v="${esc(q.image)}" aria-label="Phóng to hình"><img loading="lazy" ${SRC}="${esc(q.image)}" alt="Đề bài câu ${q.id - 1000}"></button>` : `<p class="yq">${esc(q.text)}</p>`}<p><b>Đáp án trong file:</b> ${q.full ? '' : `${q.answer + 1}. `}${esc(q.options[q.answer])}</p>${noteBox(q)}</li>`).join('')}</ul></div>`;
  },
  'quy-che'() {
    const a = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
    return `<div class="in"><h1>Quy chế thi và nguồn</h1><p>Trang kiểm tra văn bản lần cuối ngày ${esc(R.checked)}.</p>
    <div class="rules">${R.modes.map(m => `<div><b>${esc(m.name)}</b><strong>${m.pass}/${m.count} câu</strong><p>${m.minutes} phút, mỗi đề có ${m.liet} câu điểm liệt. ${esc(m.note)}</p></div>`).join('')}</div>
    <div class="note"><p><b>Nên hỏi lại đơn vị tổ chức thi:</b> Thông tư 109/2026/TT-BCA không nêu số câu đạt hay câu điểm liệt mà dẫn sang thông tư khác, áp dụng từ 01/7/2027. Mức 26/30 của Thông tư 66/2024 không nằm trong các phần được giữ lại sau 01/7/2026. Trang chấm theo mức 27/30.</p></div>
    <h3>Câu điểm liệt</h3><p>File của bộ 500 câu không đánh dấu câu nào là điểm liệt. Trang chọn ${pool('liet').length} câu có nội dung trùng hoặc gần trùng với 60 câu điểm liệt trong bộ 600 câu của Cục CSGT. Đây chưa phải danh sách chính thức của bộ 500. Khi thi, câu điểm liệt không được báo trước, chỉ hiện sau khi nộp bài. Xem và luyện ở <a href="#on-tap" data-act="topic" data-v="liet">nhóm Câu điểm liệt</a>.</p>
    <h3>Bộ 500 câu</h3><p>Câu hỏi và đáp án lấy từ 4 file PowerPoint, gồm 260 câu chữ và 240 câu dạng hình. Trang luôn chấm theo đáp án trong file, kể cả khi đáp án có vẻ sai hoặc luật đã đổi. Những câu đó có ghi chú, xem ở <a href="#luu-y">Câu cần lưu ý</a>.</p><p>Các file này dẫn Luật Giao thông đường bộ 2008 và hạng bằng cũ. Trang chưa tìm thấy tỷ lệ chủ đề chính thức cho đề thi từ bộ này nên đang chia theo số câu mỗi phần.</p>
    <h3>Văn bản</h3><p>${a('https://congbao.chinhphu.vn/van-ban/thong-tu-so-109-2026-tt-bca-470056/67076.htm', 'Thông tư 109/2026/TT-BCA')} về sát hạch lái xe trong CAND<br>${a('https://lawplayer.com/vn/article/vn-vbpl-178044/e0029', 'Văn bản hợp nhất 15/VBHN-BCA')} của Thông tư 66/2024 và 13/2025</p></div>`;
  }
};
function pool(k) {
  return Q.filter(q => k === 'all' || (k === 'liet' ? liet(q.id) : k === 'note' ? ghi(q) && ghi(q).loai !== 'ten' : k === 'wrong' ? DB.seen[q.id] && !DB.seen[q.id][2] : k === 'saved' ? DB.saved.includes(q.id) : k === 'new' ? !DB.seen[q.id] : q.topic === k));
}
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
function setList() {   // giữ danh sách cố định để câu không biến mất ngay khi vừa trả lời
  const t = fold(P.text.trim());
  P.list = pool(P.filter).filter(q => !t || (/^\d+$/.test(t) ? q.id % 1000 === +t : fold(q.text + ' ' + q.options.join(' ')).includes(t))).map(q => q.id);
  const g = !t && !/^(wrong|new)$/.test(P.filter) && DB.g[P.filter];   // quay lại nhóm đã ôn thì giữ câu trả lời
  P.i = g ? Math.max(0, P.list.indexOf(g.id)) : 0; P.pick = g ? g.pick : {}; keep();
}
function practice() {
  const q = byId.get(P.list[P.i]);
  if (!q) return `<p>${P.filter === 'wrong' ? 'Chưa có câu sai nào. Làm vài câu hoặc một đề trước.' : P.filter === 'saved' ? 'Bạn chưa lưu câu nào.' : 'Không tìm thấy câu phù hợp.'}</p>`;
  const show = q.id in P.pick, n = P.list.filter(id => id in P.pick).length;
  return question(q, P.pick[q.id], show, `Câu ${P.i + 1}/${P.list.length}, ${num(q)}`) + `<div class="row move"><button class="ghost" data-act="pstep" data-v="-1"${P.i ? '' : ' disabled'}>Câu trước</button>${saveBtn(q.id)}<button class="main" data-act="pstep" data-v="1"${P.i < P.list.length - 1 ? '' : ' disabled'}>Câu sau</button></div>${n ? `<p class="small dim redo">Đã trả lời ${n}/${P.list.length} câu, tự lưu trên trình duyệt này. <button class="ghost" data-act="predo">Làm lại nhóm này</button></p>` : ''}`;
}

/* ---------- Điều hướng và sự kiện ---------- */
const route = () => { const h = location.hash.slice(1); return views[h] ? h : 'trang-chu'; };
function go(name) { if (route() === name && location.hash) render(true); else location.hash = name; return ''; }
function render(top) {
  const r = route(), a = document.activeElement, act = a?.dataset?.act, v = a?.dataset?.v;
  if (r === 'on-tap' && !P.list) setList();
  app.innerHTML = views[r]();
  document.querySelectorAll('nav a').forEach(x => x.hash === '#' + (r === 'lam-bai' ? 'trang-chu' : r === 'ket-qua' ? 'lich-su' : r) ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  if (top) { scrollTo(0, 0); app.focus({preventScroll: true}); }
  else if (act) [...app.querySelectorAll(`[data-act="${act}"]`)].find(x => x.dataset.v === v)?.focus({preventScroll: true});
}
let onYes = null;
function ask(text, yes, fn) { $('#dlg-text').textContent = text; $('#dlg-yes').textContent = yes; onYes = fn; $('#dlg').showModal(); }
function pickAnswer(i) {
  const r = route();
  if (r === 'lam-bai' && DB.cur) { const c = DB.cur, id = c.ids[c.i]; if (i < byId.get(id).options.length) { c.ans[id] = i; save(); render(); } }
  if (r === 'on-tap') { const id = P.list[P.i]; if (id && !(id in P.pick) && i < byId.get(id).options.length) { P.pick[id] = i; mark(id, i === byId.get(id).answer); keep(); render(); } }
}
function move(d) {
  const r = route(), lim = (x, n) => Math.max(0, Math.min(n - 1, x));
  if (r === 'lam-bai' && DB.cur) { DB.cur.i = lim(DB.cur.i + d, DB.cur.ids.length); save(); }
  else if (r === 'on-tap') { P.i = lim(P.i + d, P.list.length); keep(); }
  else if (r === 'ket-qua' && V) V.i += V.i + d < 0 ? 0 : d;
  else return;
  render();
}
const acts = {
  go: v => go(v), pick: v => pickAnswer(+v), step: v => move(+v), pstep: v => move(+v), vstep: v => move(+v),
  start() {
    const m = R.modes[0].id, n = +$('#paper').value;
    if (DB.cur) ask('Bắt đầu đề mới sẽ bỏ bài đang làm dở.', 'Bắt đầu đề mới', () => start(m, n)); else start(m, n);
  },
  jump(v) { DB.cur.i = +v; save(); render(); },
  flag() { const c = DB.cur, id = c.ids[c.i]; c.flag = c.flag.includes(id) ? c.flag.filter(x => x !== id) : [...c.flag, id]; save(); render(); },
  submit() { const n = DB.cur.ids.length - Object.keys(DB.cur.ans).length; ask(n ? `Còn ${n} câu chưa trả lời, sẽ tính là sai. Nộp bài?` : 'Bạn đã trả lời hết. Nộp bài?', 'Nộp bài', finish); },
  again() { go('trang-chu'); }, retry() { const r = V.rec; if (DB.cur) ask('Làm lại đề này sẽ bỏ bài đang làm dở.', 'Làm lại', () => redo(r)); else redo(r); },
  vjump(v) { V.i = +v; render(); }, vwrong() { V.wrong = !V.wrong; V.i = 0; render(); },
  open(v) { V = {rec: DB.hist[+v], i: 0, wrong: false}; go('ket-qua'); },
  save(v) { const id = +v; DB.saved = DB.saved.includes(id) ? DB.saved.filter(x => x !== id) : [...DB.saved, id]; save(); render(); },
  topic(v) { P.filter = v; P.text = ''; setList(); go('on-tap'); },
  predo() { ask('Xóa các câu trả lời trong nhóm này để làm lại từ đầu? Kết quả thi và tiến độ vẫn giữ.', 'Làm lại', () => { P.pick = {}; P.i = 0; keep(); render(true); }); },
  wipe() { ask('Xóa mọi kết quả, câu đã lưu và tiến độ ôn trên trình duyệt này? Không khôi phục được.', 'Xóa', () => { Object.assign(DB, {seen: {}, saved: [], hist: [], p: null, g: {}, v: null}); V = null; P = {filter: 'quytac', text: '', i: 0, pick: {}}; save(); render(true); }); },
  zoom(v) { $('#zoom-img').removeAttribute('src'); $('#zoom-img').setAttribute(SRC, v); $('#zoom').showModal(); }
};
function redo(r) { start(r.mode, r.no); DB.cur.ids = [...r.ids]; save(); render(true); }
app.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) acts[b.dataset.act](b.dataset.v); });
app.addEventListener('change', e => {
  if (e.target.id === 'n-filter') { notes = e.target.value; render(); $('#n-filter').focus({preventScroll: true}); }
  if (e.target.id === 'paper') paper = +e.target.value;
  if (e.target.id === 'p-filter') { P.filter = e.target.value; setList(); $('#p-note').hidden = P.filter !== 'liet'; $('#p-body').innerHTML = practice(); }
});
app.addEventListener('input', e => { if (e.target.id === 'p-text') { P.text = e.target.value; if (P.text.trim() && P.filter !== 'all') { P.filter = 'all'; $('#p-filter').value = 'all'; } setList(); $('#p-note').hidden = P.filter !== 'liet'; $('#p-body').innerHTML = practice(); } });
$('#dlg-no').onclick = () => $('#dlg').close();
$('#dlg-yes').onclick = () => { $('#dlg').close(); onYes?.(); };
$('#zoom-close').onclick = () => $('#zoom').close();
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
  if (/^[1-4]$/.test(e.key)) pickAnswer(+e.key - 1);
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') move(e.key === 'ArrowRight' ? 1 : -1);
});
addEventListener('hashchange', () => render(true));
setInterval(() => {
  if (!DB.cur || !Q.length) return;
  const s = left(), t = $('#time'); if (t) { t.textContent = clock(s); t.classList.toggle('low', s <= 120); }
  if (!s) finish();
}, 500);

const get = u => fetch(u, {cache: 'no-cache'}).then(r => { if (!r.ok) throw Error(u + ' ' + r.status); return r.json(); });
Promise.all(['quy-che', 'cau-hoi-500', 'ghi-chu-500', 'diem-liet-500'].map(f => get(`data/${f}.json`)))
  .then(([r, q, n, l]) => {
    R = r; Q = q; N = n; L = l; byId = new Map(Q.map(x => [x.id, x]));
    const ok = x => x.ids.every(id => byId.has(id));   // bỏ bài cũ làm từ bộ câu hỏi không còn dùng
    DB.hist = DB.hist.filter(ok); if (DB.cur && (!ok(DB.cur) || !R.modes.some(m => m.id === DB.cur.mode))) DB.cur = null;
    if (DB.p?.list?.every(id => byId.has(id))) P = DB.p;
    const rec = DB.v && DB.hist.find(x => x.at === DB.v.at); if (rec) V = {rec, i: DB.v.i, wrong: DB.v.wrong};
    render();
  })
  .catch(e => { app.innerHTML = `<p class="wait">Không tải được câu hỏi. Hãy tải lại trang. Nếu mở từ máy, cần chạy qua máy chủ web (xem README).<br><span class="small">${esc(e.message)}</span></p>`; });
}
