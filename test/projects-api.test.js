'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const vm = require('node:vm');
const projectModel = require('../src/projects');

// Exercise the real project routes without loading production secrets, MongoDB or R2.
test('project API validates, persists atomically and preserves server-owned fields', async t => {
    const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
    const handler = source.slice(source.indexOf('async function handleRequest('), source.indexOf('// TRASH CLEANUP'));
    const saveStart = source.indexOf('function saveProjects(');
    const save = source.slice(saveStart, source.indexOf('let uptimeDB', saveStart));
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'crlx-projects-'));
    const file = path.join(directory, 'projects.json');
    fs.writeFileSync(file, '[]');
    let failWrite = false;
    const context = {
        ...projectModel, projects: [], PROJECTS_FILE: file, crypto, URL,
        fs: { ...fs, renameSync: (...args) => { if (failWrite) throw new Error('Simulated disk error'); return fs.renameSync(...args); } },
        isAdmin: req => req.headers.authorization === 'Bearer local-test',
        getSecurityHeaders: type => ({ 'Content-Type': type }),
        parseBody: async req => { let body = ''; for await (const chunk of req) body += chunk; return JSON.parse(body); }
    };
    vm.createContext(context);
    vm.runInContext(save + '\n' + handler, context);
    const server = http.createServer((req, res) => context.handleRequest(req, res).catch(() => { res.writeHead(500); res.end(); }));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const request = (url, method = 'GET', body, authorized = true) => fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(authorized ? { Authorization: 'Bearer local-test' } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    try {
        const input = { name: 'First project', kind: 'mobile', status: 'wip', monitorUptime: false, order: 30,
            description: { ru: 'Тестовое описание', en: 'Test description' }, repoUrl: 'https://github.com/example/project',
            downloadUrl: 'https://example.com/releases', platforms: ['Android'], rating: null };
        assert.equal((await request('/api/admin/projects', 'POST', input, false)).status, 401);
        assert.equal((await request('/api/admin/projects', 'POST', { ...input, repoUrl: 'javascript:alert(1)' })).status, 400);
        const createdResponse = await request('/api/admin/projects', 'POST', { ...input, id: 'client-supplied-id' });
        assert.equal(createdResponse.status, 200);
        const created = await createdResponse.json();
        assert.notEqual(created.id, 'client-supplied-id');
        assert.equal(created.description.en, input.description.en);
        assert.equal(created.rating, null);
        assert.equal(created.monitorUptime, false);
        assert.equal(JSON.parse(fs.readFileSync(file))[0].downloadUrl, input.downloadUrl);
        assert.equal((await request('/api/admin/projects', 'POST', { ...input, name: 'first PROJECT' })).status, 400);
        assert.equal((await request('/api/admin/projects/missing', 'PUT', { name: 'Missing' })).status, 404);
        assert.equal((await request('/api/admin/projects/%E0%A4%A', 'PUT', { name: 'Missing' })).status, 400);

        context.projects[0].uptime = '87.50';
        context.projects[0].totalChecks = 5;
        const updatedResponse = await request('/api/admin/projects/' + created.id, 'PUT', {
            ...input, name: 'Renamed project', id: 'replacement', uptime: '100.00', totalChecks: 0,
            wide: true, nameSize: 'text-3xl', badge: { ru: 'Дипломный проект', en: 'Diploma project' }
        });
        assert.equal(updatedResponse.status, 200);
        const updated = await updatedResponse.json();
        assert.equal(updated.id, created.id);
        assert.equal(updated.uptime, '87.50');
        assert.equal(updated.totalChecks, 5);
        assert.equal(updated.badge.ru, 'Дипломный проект');
        const secondResponse = await request('/api/admin/projects', 'POST', { ...input, name: 'Earlier card', order: 5 });
        assert.equal(secondResponse.status, 200);
        const second = await secondResponse.json();
        assert.deepEqual((await (await request('/api/projects')).json()).map(p => p.name), ['Earlier card', 'Renamed project']);

        const onDisk = fs.readFileSync(file, 'utf8');
        failWrite = true;
        assert.equal((await request('/api/admin/projects/' + created.id, 'PUT', { name: 'Should not persist' })).status, 500);
        assert.equal(fs.readFileSync(file, 'utf8'), onDisk);
        assert.equal((await (await request('/api/projects')).json()).find(p => p.id === created.id).name, 'Renamed project');
        failWrite = false;
        assert.equal((await request('/api/admin/projects/' + second.id, 'DELETE')).status, 200);
        assert.equal((await (await request('/api/projects')).json()).length, 1);
        assert.equal(JSON.parse(fs.readFileSync(file)).length, 1);
    } finally {
        await new Promise(resolve => server.close(resolve));
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
