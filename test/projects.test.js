'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeProject, monitoringUrl, sortProjects, ProjectValidationError } = require('../src/projects');
const catalog = require('../projects.json');

const project = extra => ({ name: 'Test project', description: { ru: 'Описание', en: 'Description' }, ...extra });

test('bilingual plain text stays safe for older HTML-based clients', () => {
    const p = normalizeProject(project({ description: { ru: '<img src=x onerror=alert(1)> & text', en: '' } }));
    assert.equal(p.description.en, p.description.ru);
    assert(!p.desc.includes('<img'));
    assert(p.desc.includes('&lt;img'));
    assert(p.desc.includes('&amp; text'));
});

test('editing legacy cards preserves IDs, scores and server-owned monitoring history', () => {
    const previous = { id: 'original', name: 'Legacy', desc: '<span class="lang-en">Legacy description</span>', rating: 9.8, uptime: '98.00', totalChecks: 12 };
    const result = normalizeProject({ name: 'Renamed', id: 'replacement', uptime: '100.00', totalChecks: 999 }, previous);
    assert.equal(result.id, 'original');
    assert.equal(result.rating, 9.8);
    assert.equal(result.uptime, '98.00');
    assert.equal(result.totalChecks, 12);
    assert.equal(result.desc, previous.desc);
    assert.equal(normalizeProject({ rating: null }, result).rating, null);
});

test('manual WIP and downloadable apps are never probed as live websites', () => {
    assert.equal(monitoringUrl(project({ status: 'wip', monitorUptime: true, url: 'https://example.com' })), '');
    assert.equal(monitoringUrl(project({ status: 'live', monitorUptime: false, downloadUrl: 'https://github.com/example/releases', url: 'https://github.com/example' })), '');
    assert.equal(monitoringUrl(project({ status: 'offline', monitorUptime: true, url: 'https://example.com/', healthUrl: 'https://example.com/api/health' })), 'https://example.com/api/health');
    assert.equal(monitoringUrl({ status: 'live', url: 'http://example.com/' }), 'http://example.com/');
    assert.equal(monitoringUrl({ status: 'live', url: 'javascript:alert(1)' }), '');
});

test('URLs support pasted domains and reject executable schemes or embedded credentials', () => {
    assert.equal(normalizeProject(project({ url: 'example.com' })).url, 'https://example.com/');
    for (const url of ['javascript:alert(1)', 'data:text/html,test', 'https://user:password@example.com/']) {
        assert.throws(() => normalizeProject(project({ repoUrl: url })), ProjectValidationError);
    }
});

test('invalid ratings, ordering, status and CSS choices cannot enter the catalog', () => {
    for (const rating of [-1, 11, NaN, Infinity, false, [], 'not a score']) {
        assert.throws(() => normalizeProject(project({ rating })), ProjectValidationError);
    }
    for (const data of [{ order: -1 }, { order: 1.5 }, { order: true }, { status: 'unknown' }, { kind: 'unknown' }, { nameSize: 'fixed inset-0' }, { monitorUptime: 'false' }, { tags: 'not an array' }]) {
        assert.throws(() => normalizeProject(project(data)), ProjectValidationError);
    }
    assert.deepEqual(normalizeProject(project({ tags: [' Flutter ', 'Flutter', ''] })).tags, ['Flutter']);
});

test('ordering is stable, including legacy entries without an explicit position', () => {
    const entries = [{ name: 'Legacy' }, { name: 'First', order: 1 }, { name: 'Tie A', order: 20 }, { name: 'Tie B', order: 20 }];
    assert.deepEqual(sortProjects(entries).map(p => p.name), ['First', 'Legacy', 'Tie A', 'Tie B']);
    assert.equal(entries[0].name, 'Legacy');
});

test('published selection matches the approved products and excludes unavailable Capsule', () => {
    const expected = ['UMA', 'GlukVPN', 'GlukWave', 'AiStudyMate', 'Floevale', 'Oil', 'WalkGuard', 'WayPoint AI', 'Sprout AI', 'Detox', 'FoodLensAI', 'AntiMat', 'DrawTogether', 'Tasco', 'FitLock', 'Focus Duel', 'AR Camera Translate', 'AdMute', 'GlukHub'];
    assert.deepEqual(sortProjects(catalog).map(p => p.name), expected);
    assert.equal(new Set(catalog.map(p => p.id)).size, catalog.length);
    for (const name of ['GlukHub', 'FitLock', 'Focus Duel', 'AR Camera Translate']) assert.equal(catalog.find(p => p.name === name).status, 'wip');
    assert.equal(catalog.find(p => p.name === 'Detox').badge.ru, 'Дипломный проект');
    assert.equal(catalog.find(p => p.name === 'GlukWave').repoUrl, '');
    const original = new Set(['UMA', 'AiStudyMate', 'Tasco', 'AntiMat', 'FoodLensAI']);
    for (const p of catalog) {
        assert(p.description.ru && p.description.en);
        assert.doesNotThrow(() => normalizeProject(p, p));
        if (!original.has(p.name)) assert.equal(p.rating, null);
    }
});
