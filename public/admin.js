/* ═══════════════════════════════════════════
   CRLX1Q ADMIN — CLIENT LOGIC v2
   ═══════════════════════════════════════════ */

let adminToken = localStorage.getItem('crlx_admin_token');

const loginScreen = document.getElementById('login-screen');
const appScreen   = document.getElementById('app-screen');
const loginForm   = document.getElementById('login-form');
const loginErr    = document.getElementById('login-err');

if (adminToken) showApp();

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pwd = document.getElementById('login-pwd').value;
    try {
        const res = await fetch('/api/admin/auth', {
            method: 'POST',
            body: JSON.stringify({ password: pwd })
        });
        const data = await res.json();
        if (data.token) {
            adminToken = data.token;
            localStorage.setItem('crlx_admin_token', adminToken);
            showApp();
        } else {
            showLoginError();
        }
    } catch {
        showLoginError();
    }
});

let shakeTimeout;
function showLoginError() {
    const row = document.getElementById('login-row');
    row.classList.remove('animate-error-shake');
    void row.offsetWidth; // trigger reflow
    row.classList.add('animate-error-shake');
    
    loginErr.classList.add('show');
    
    clearTimeout(shakeTimeout);
    shakeTimeout = setTimeout(() => {
        row.classList.remove('animate-error-shake');
    }, 3000);
}

document.getElementById('logout-btn').addEventListener('click', () => {
    localStorage.removeItem('crlx_admin_token');
    location.reload();
});

function showApp() {
    loginScreen.classList.add('gone');
    appScreen.classList.add('show');
    loadDashboard();
}

async function api(path, method = 'GET', body = null) {
    const opts = { method, headers: { 'Authorization': 'Bearer ' + adminToken } };
    if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const res = await fetch(path, opts);
    if (res.status === 401) { localStorage.removeItem('crlx_admin_token'); location.reload(); return; }
    return res.json();
}

// Navigation
document.querySelectorAll('.sb-link[data-target]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.sb-link').forEach(n => n.classList.remove('on'));
        btn.classList.add('on');
        document.querySelectorAll('.view').forEach(v => v.classList.remove('on'));
        const t = btn.getAttribute('data-target');
        document.getElementById('view-' + t).classList.add('on');
        if (t === 'dashboard') loadDashboard();
        if (t === 'articles')  loadArticles();
        if (t === 'projects')  loadProjects();
        if (t === 'board')     loadBoard();
        if (t === 'space-users') loadSpaceUsers();
    });
});

/* ── DASHBOARD ─────────────────────────────── */
async function loadDashboard() {
    const s = await api('/api/admin/stats');
    if (!s) return;
    const grid = document.getElementById('stats-grid');
    const d = Math.floor(s.uptime / 86400);
    const h = Math.floor((s.uptime % 86400) / 3600);
    const m = Math.round(s.memory.rss / 1024 / 1024);

    grid.innerHTML = `
        <div class="stat">
            <div class="stat-label">uptime</div>
            <div class="stat-val g">${d}d ${h}h</div>
            <div class="stat-sub">${Math.floor(s.uptime)}s total</div>
        </div>
        <div class="stat">
            <div class="stat-label">memory (rss)</div>
            <div class="stat-val">${m}<span style="font-size:14px;color:var(--dim)"> MB</span></div>
            <div class="stat-sub">heap: ${Math.round(s.memory.heapUsed / 1024 / 1024)} MB</div>
        </div>
        <div class="stat">
            <div class="stat-label">projects</div>
            <div class="stat-val">${s.projectsCount}</div>
            <div class="stat-sub">registered</div>
        </div>
        <div class="stat">
            <div class="stat-label">articles</div>
            <div class="stat-val">${s.articlesCount}</div>
            <div class="stat-sub">published</div>
        </div>
    `;
}

/* ── ARTICLES ──────────────────────────────── */
let currentArticles = [];
async function loadArticles() {
    const data = await fetch('/api/articles').then(r => r.json());
    currentArticles = data;
    const tbody = document.getElementById('articles-table-body');
    tbody.innerHTML = data.map(a => {
        const title = a.title?.ru || a.title?.en || '—';
        return `<tr>
            <td style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--dim)">${a.date || ''}</td>
            <td class="td-b">${title}</td>
            <td><span class="likes"><svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>${a.likes||0}</span></td>
            <td class="td-r">
                <button class="act act-e" onclick="editArticle('${a.id}')">edit</button>
                <button class="act act-d" onclick="deleteArticle('${a.id}')">del</button>
            </td>
        </tr>`;
    }).join('');
}

function openArticleModal() {
    document.getElementById('article-modal').classList.add('show');
    document.getElementById('article-modal-title').textContent = 'new article';
    document.getElementById('article-id').value = '';
    document.getElementById('article-title-en').value = '';
    document.getElementById('article-title-ru').value = '';
    document.getElementById('article-desc-en').value = '';
    document.getElementById('article-desc-ru').value = '';
    document.getElementById('article-date').value = new Date().toISOString().split('T')[0].replace(/-/g, '.');
    document.getElementById('article-readTime').value = '';
    document.getElementById('article-tags').value = '';
    document.getElementById('article-cover').value = '';
    document.getElementById('article-cover-preview').classList.remove('show');
    document.getElementById('article-content-en').value = '';
    document.getElementById('article-content-ru').value = '';
}

function editArticle(id) {
    const a = currentArticles.find(x => x.id === id);
    if (!a) return;
    openArticleModal();
    document.getElementById('article-modal-title').textContent = 'edit article';
    document.getElementById('article-id').value = a.id;
    document.getElementById('article-title-en').value = a.title?.en || '';
    document.getElementById('article-title-ru').value = a.title?.ru || '';
    document.getElementById('article-desc-en').value = a.desc?.en || '';
    document.getElementById('article-desc-ru').value = a.desc?.ru || '';
    document.getElementById('article-date').value = a.date || '';
    document.getElementById('article-readTime').value = a.readTime || '';
    document.getElementById('article-tags').value = (a.tags || []).join(', ');
    document.getElementById('article-cover').value = a.coverImage || '';
    const pv = document.getElementById('article-cover-preview');
    if (a.coverImage) { pv.style.backgroundImage = `url(${a.coverImage})`; pv.classList.add('show'); }
    else { pv.classList.remove('show'); }
    document.getElementById('article-content-en').value = a.content?.en || '';
    document.getElementById('article-content-ru').value = a.content?.ru || '';
}

async function saveArticle() {
    const id = document.getElementById('article-id').value;
    const cEn = document.getElementById('article-content-en').value;
    const cRu = document.getElementById('article-content-ru').value;
    let rt = document.getElementById('article-readTime').value;
    if (!rt) {
        const w = (cEn.length + cRu.length) / 5;
        rt = Math.max(1, Math.ceil(w / 200)) + ' min read';
    }
    const payload = {
        title: { en: document.getElementById('article-title-en').value, ru: document.getElementById('article-title-ru').value },
        desc: { en: document.getElementById('article-desc-en').value, ru: document.getElementById('article-desc-ru').value },
        date: document.getElementById('article-date').value, readTime: rt,
        tags: document.getElementById('article-tags').value.split(',').map(x => x.trim()).filter(Boolean),
        coverImage: document.getElementById('article-cover').value,
        content: { en: cEn, ru: cRu }
    };
    if (id) await api('/api/admin/articles/' + id, 'PUT', payload);
    else await api('/api/admin/articles', 'POST', payload);
    closeModal('article-modal');
    loadArticles();
}

async function deleteArticle(id) {
    if (confirm('Delete this article?')) { await api('/api/admin/articles/' + id, 'DELETE'); loadArticles(); }
}

// Ctrl+V image upload
document.getElementById('article-cover').addEventListener('paste', async (e) => {
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    for (const item of items) {
        if (item.kind === 'file') {
            e.preventDefault();
            const blob = item.getAsFile();
            const reader = new FileReader();
            reader.onload = async (ev) => {
                const input = document.getElementById('article-cover');
                input.value = 'uploading...';
                try {
                    const res = await api('/api/admin/upload', 'POST', { image: ev.target.result });
                    if (res && res.url) {
                        input.value = res.url;
                        const pv = document.getElementById('article-cover-preview');
                        pv.style.backgroundImage = `url(${res.url})`;
                        pv.classList.add('show');
                    }
                } catch { alert('upload failed'); input.value = ''; }
            };
            reader.readAsDataURL(blob);
        }
    }
});

/* ── PROJECTS ──────────────────────────────── */
let currentProjects = [];
const projectForm = document.getElementById('project-form');
const projectError = document.getElementById('project-error');

function projectHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}

function projectDescription(project) {
    if (project.description && typeof project.description === 'object') return project.description;
    const doc = new DOMParser().parseFromString(project.desc || '', 'text/html');
    const fallback = doc.body.textContent.trim();
    return {
        ru: doc.querySelector('.lang-ru')?.textContent.trim() || fallback,
        en: doc.querySelector('.lang-en')?.textContent.trim() || fallback
    };
}

async function loadProjects() {
    const tbody = document.getElementById('projects-table-body');
    try {
        const response = await fetch('/api/projects', { cache: 'no-store' });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error();
        currentProjects = data;
        tbody.innerHTML = data.map((p, index) => {
            const sc = p.status === 'live' ? 'tag-g' : p.status === 'wip' ? 'tag-y' : 'tag-r';
            const id = projectHtml(p.id || p.name);
            const badge = p.badge?.ru || p.badge?.en || '';
            return `<tr>
                <td>${projectHtml(p.order ?? (index + 1) * 10)}</td>
                <td class="td-b">${projectHtml(p.name)}${badge ? `<span class="project-name-note">${projectHtml(badge)}</span>` : ''}</td>
                <td>${projectHtml(p.kind || 'web')}</td>
                <td><span class="tag ${sc}">${projectHtml(p.status || 'offline')}</span></td>
                <td>${p.flagship ? '★' : '—'}</td>
                <td class="td-r">
                    <button class="act act-e" data-project-edit="${id}">edit</button>
                    <button class="act act-d" data-project-delete="${id}">del</button>
                </td>
            </tr>`;
        }).join('');
        tbody.querySelectorAll('[data-project-edit]').forEach(btn => btn.addEventListener('click', () => editProject(btn.dataset.projectEdit)));
        tbody.querySelectorAll('[data-project-delete]').forEach(btn => btn.addEventListener('click', () => deleteProject(btn.dataset.projectDelete)));
    } catch {
        tbody.innerHTML = '<tr><td colspan="6">Could not load projects. Try opening this section again.</td></tr>';
    }
}

function openProjectModal() {
    projectForm.reset();
    document.getElementById('project-modal').classList.add('show');
    document.getElementById('project-modal-title').textContent = 'new project';
    document.getElementById('project-id').value = '';
    document.getElementById('project-status').value = 'wip';
    document.getElementById('project-name-size').value = 'text-2xl';
    document.getElementById('project-desc-size').value = 'text-sm';
    document.getElementById('project-order').value = Math.max(0, ...currentProjects.map((p, i) => p.order ?? (i + 1) * 10)) + 10;
    projectError.classList.remove('show');
    document.querySelector('#project-modal .m-body').scrollTop = 0;
    document.getElementById('project-name').focus();
}

function editProject(id) {
    const p = currentProjects.find(x => x.id === id || x.name === id);
    if (!p) return;
    openProjectModal();
    document.getElementById('project-modal-title').textContent = 'edit project';
    const description = projectDescription(p);
    const fields = {
        'project-id': p.id || p.name,
        'project-name': p.name,
        'project-kind': p.kind || 'web',
        'project-url': p.url,
        'project-repo-url': p.repoUrl,
        'project-download-url': p.downloadUrl,
        'project-health-url': p.healthUrl,
        'project-order': p.order ?? (currentProjects.indexOf(p) + 1) * 10,
        'project-rating': p.rating,
        'project-status': p.status || 'wip',
        'project-tags': (p.tags || []).join(', '),
        'project-platforms': (p.platforms || []).join(', '),
        'project-desc-ru': description.ru,
        'project-desc-en': description.en,
        'project-badge-ru': p.badge?.ru,
        'project-badge-en': p.badge?.en,
        'project-name-size': p.nameSize || 'text-2xl',
        'project-desc-size': p.descSize || 'text-sm'
    };
    Object.entries(fields).forEach(([field, value]) => { document.getElementById(field).value = value ?? ''; });
    document.getElementById('project-flagship').checked = !!p.flagship;
    document.getElementById('project-wide').checked = !!p.wide;
    document.getElementById('project-monitor').checked = p.monitorUptime !== false && !!(p.healthUrl || p.url);
}

async function saveProject() {
    projectError.classList.remove('show');
    const value = id => document.getElementById(id).value.trim();
    for (const id of ['project-url', 'project-repo-url', 'project-download-url', 'project-health-url']) {
        const field = document.getElementById(id);
        if (field.value.trim() && !/^[a-z][a-z\d+.-]*:/i.test(field.value.trim())) field.value = 'https://' + field.value.trim();
    }
    if (!projectForm.reportValidity()) return;
    if (!value('project-desc-ru') && !value('project-desc-en')) {
        projectError.textContent = 'Добавь описание хотя бы на одном языке.';
        projectError.classList.add('show');
        document.getElementById('project-desc-ru').focus();
        return;
    }
    const commaList = id => [...new Set(value(id).split(',').map(s => s.trim()).filter(Boolean))];
    const id = value('project-id');
    const payload = {
        name: value('project-name'),
        kind: value('project-kind'),
        url: value('project-url'),
        repoUrl: value('project-repo-url'),
        downloadUrl: value('project-download-url'),
        healthUrl: value('project-health-url'),
        order: Number(value('project-order')),
        rating: value('project-rating') === '' ? null : Number(value('project-rating')),
        flagship: document.getElementById('project-flagship').checked,
        wide: document.getElementById('project-wide').checked,
        monitorUptime: document.getElementById('project-monitor').checked,
        status: value('project-status'),
        tags: commaList('project-tags'),
        platforms: commaList('project-platforms'),
        description: { ru: value('project-desc-ru'), en: value('project-desc-en') },
        badge: { ru: value('project-badge-ru'), en: value('project-badge-en') },
        nameSize: value('project-name-size'),
        descSize: value('project-desc-size')
    };
    const button = document.getElementById('project-save');
    button.disabled = true;
    button.textContent = 'saving…';
    try {
        const saved = await api(id ? '/api/admin/projects/' + encodeURIComponent(id) : '/api/admin/projects', id ? 'PUT' : 'POST', payload);
        if (!saved || saved.error) throw new Error(saved?.error || 'Could not save project');
        closeModal('project-modal');
        await loadProjects();
    } catch (error) {
        projectError.textContent = error.message || 'Could not save project';
        projectError.classList.add('show');
        projectError.scrollIntoView({ block: 'nearest' });
    } finally {
        button.disabled = false;
        button.textContent = 'save';
    }
}

projectForm.addEventListener('submit', e => { e.preventDefault(); saveProject(); });
projectForm.addEventListener('input', () => projectError.classList.remove('show'));

async function deleteProject(id) {
    if (confirm('Delete project?')) { await api('/api/admin/projects/' + encodeURIComponent(id), 'DELETE'); loadProjects(); }
}

/* ── BOARD ─────────────────────────────────── */
async function loadBoard() {
    const data = await fetch('/api/board').then(r => r.json());
    const grid = document.getElementById('board-grid');
    grid.innerHTML = data.map(b => `
        <div class="b-card">
            <button class="b-del" onclick="deleteBoardMsg('${b.id}')">
                <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
            <div class="b-who">
                <div class="b-av">${(b.author||'?')[0]}</div>
                <span class="b-name">${b.author}</span>
                <span class="b-cc">GUEST</span>
            </div>
            <div class="b-msg">${b.text}</div>
            <div class="b-date">${new Date(b.date || b.createdAt).toLocaleString()}</div>
        </div>
    `).join('');
}

async function deleteBoardMsg(id) {
    if (confirm('Delete message?')) { await api('/api/admin/board/' + id, 'DELETE'); loadBoard(); }
}

function closeModal(id) { document.getElementById(id).classList.remove('show'); }

/* ── SPACE USERS ──────────────────────────────── */
let spaceUsers = [];

async function loadSpaceUsers() {
    const data = await api('/api/admin/space/users');
    if (!data) return;
    spaceUsers = data;

    const total   = data.length;
    const pending = data.filter(u => !u.newReg).length;
    const active  = data.filter(u => u.newReg).length;

    document.getElementById('su-total').textContent   = total;
    document.getElementById('su-pending').textContent = pending;
    document.getElementById('su-active').textContent  = active;

    // Show/hide pending badge in sidebar
    const badge = document.getElementById('pending-badge');
    if (badge) badge.style.display = pending > 0 ? 'inline' : 'none';

    const tbody = document.getElementById('space-users-tbody');
    if (!tbody) return;

    tbody.innerHTML = data.map(u => {
        const regDate  = u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—';
        const lastSeen = u.lastSeen  ? new Date(u.lastSeen).toLocaleString()      : '—';
        const statusTag = u.newReg
            ? `<span class="tag tag-g">approved</span>`
            : `<span class="tag tag-y">pending</span>`;
        const roleCls = u.role === 'owner' ? 'tag-g' : u.role === 'viewer' ? 'tag-r' : '';
        const toggleLabel = u.newReg ? 'Revoke' : 'Approve';
        const toggleCls   = u.newReg ? 'act-d' : 'act-e';

        return `<tr>
            <td>
                <div style="display:flex;align-items:center;gap:8px">
                    <div style="width:26px;height:26px;border:1px solid rgba(255,255,255,0.07);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;background:${u.color||'#111'}20;color:${u.color||'#888'}">${(u.username||'?')[0].toUpperCase()}</div>
                    <div>
                        <div style="font-weight:600;font-size:12px">${u.username}</div>
                        <div style="font-size:9px;color:var(--muted)">${u.email}</div>
                    </div>
                </div>
            </td>
            <td><span class="tag ${roleCls}">${u.role}</span></td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--muted)">${regDate}</td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--dim)">${lastSeen}</td>
            <td>${statusTag}</td>
            <td class="td-r">
                <button class="act ${toggleCls}" onclick="toggleSpaceApproval('${u._id}', ${!u.newReg})">${toggleLabel}</button>
                <button class="act" style="color:var(--dim)" onclick="changeSpaceRole('${u._id}', '${u.role}')">${u.role === 'owner' ? 'owner' : '&#8645; role'}</button>
                <button class="act act-d" onclick="deleteSpaceUser('${u._id}', '${u.username}')">del</button>
            </td>
        </tr>`;
    }).join('');
}

async function toggleSpaceApproval(id, approve) {
    const label = approve ? 'approve' : 'revoke';
    if (!confirm(`${label} access for this user?`)) return;
    await api('/api/admin/space/users/' + id, 'PATCH', { newReg: approve });
    loadSpaceUsers();
}

async function changeSpaceRole(id, currentRole) {
    const roles = ['member', 'viewer', 'owner'];
    const next = roles[(roles.indexOf(currentRole) + 1) % roles.length];
    if (!confirm(`Change role to "${next}"?`)) return;
    await api('/api/admin/space/users/' + id, 'PATCH', { role: next });
    loadSpaceUsers();
}

async function deleteSpaceUser(id, username) {
    if (!confirm(`Delete user "${username}" permanently?\n\nThis will NOT delete their canvas data.`)) return;
    await api('/api/admin/space/users/' + id, 'DELETE');
    loadSpaceUsers();
}

// Auto-check pending users after login
const _origShowApp = showApp;
