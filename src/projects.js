'use strict';

const KINDS = new Set(['web', 'mobile', 'desktop', 'game', 'bot', 'other']);
const STATUSES = new Set(['live', 'offline', 'wip']);
const NAME_SIZES = new Set(['text-xl', 'text-2xl', 'text-3xl', 'text-4xl tracking-tighter']);
const DESC_SIZES = new Set(['text-xs', 'text-sm', 'text-base', 'text-lg']);

class ProjectValidationError extends Error {}

function text(value, field, limit) {
    if (typeof value !== 'string') throw new ProjectValidationError(`${field}: expected text`);
    const result = value.trim();
    if (result.length > limit) throw new ProjectValidationError(`${field}: maximum ${limit} characters`);
    return result;
}

function projectUrl(value, field = 'url') {
    const raw = text(value ?? '', field, 2000);
    if (!raw) return '';
    try {
        const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
        return url.href;
    } catch {
        throw new ProjectValidationError(`${field}: enter an HTTP or HTTPS address`);
    }
}

function list(value, field) {
    if (!Array.isArray(value)) throw new ProjectValidationError(`${field}: expected a list`);
    if (value.length > 12) throw new ProjectValidationError(`${field}: maximum 12 items`);
    return [...new Set(value.map(v => text(v, field, 50)).filter(Boolean))];
}

function localized(value, field, limit) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new ProjectValidationError(`${field}: expected RU and EN text`);
    }
    const ru = text(value.ru ?? '', `${field} (RU)`, limit);
    const en = text(value.en ?? '', `${field} (EN)`, limit);
    return { ru: ru || en, en: en || ru };
}

function escapeHtml(value) {
    return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function normalizeProject(input, previous = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new ProjectValidationError('Expected a project object');
    }
    const merged = { ...previous, ...input };
    // Preserve server-owned IDs and monitoring history; accept only editable fields.
    const result = { ...previous };
    result.name = text(merged.name ?? '', 'name', 120);
    if (!result.name) throw new ProjectValidationError('Project name is required');
    result.kind = merged.kind ?? 'web';
    result.status = merged.status ?? 'wip';
    if (!KINDS.has(result.kind)) throw new ProjectValidationError('Unknown project type');
    if (!STATUSES.has(result.status)) throw new ProjectValidationError('Unknown project status');

    for (const field of ['url', 'repoUrl', 'downloadUrl', 'healthUrl']) result[field] = projectUrl(merged[field], field);
    for (const field of ['flagship', 'wide']) {
        if (merged[field] !== undefined && typeof merged[field] !== 'boolean') {
            throw new ProjectValidationError(`${field}: expected true or false`);
        }
        result[field] = merged[field] ?? false;
    }
    if (merged.monitorUptime !== undefined && typeof merged.monitorUptime !== 'boolean') {
        throw new ProjectValidationError('monitorUptime: expected true or false');
    }
    result.monitorUptime = merged.monitorUptime ?? (result.kind === 'web' && !!result.url);
    result.tags = list(merged.tags ?? [], 'tags');
    result.platforms = list(merged.platforms ?? [], 'platforms');
    result.badge = localized(merged.badge ?? { ru: '', en: '' }, 'badge', 80);
    result.nameSize = merged.nameSize || 'text-2xl';
    result.descSize = merged.descSize || 'text-sm';
    if (!NAME_SIZES.has(result.nameSize) || !DESC_SIZES.has(result.descSize)) {
        throw new ProjectValidationError('Unknown text size');
    }

    const rating = merged.rating;
    if (rating !== undefined && rating !== null && !['string', 'number'].includes(typeof rating)) {
        throw new ProjectValidationError('Rating must be a number or empty');
    }
    result.rating = rating === '' || rating == null ? null : Number(rating);
    if (result.rating !== null && (!Number.isFinite(result.rating) || result.rating < 0 || result.rating > 10)) {
        throw new ProjectValidationError('Rating must be between 0 and 10, or empty');
    }
    if (merged.order !== undefined && !['string', 'number'].includes(typeof merged.order)) {
        throw new ProjectValidationError('Order must be a number');
    }
    result.order = Number(merged.order ?? 0);
    if (!Number.isInteger(result.order) || result.order < 0 || result.order > 99999) {
        throw new ProjectValidationError('Order must be a whole number between 0 and 99999');
    }

    if (Object.hasOwn(input, 'description')) {
        result.description = localized(input.description, 'description', 4000);
        if (!result.description.ru) throw new ProjectValidationError('Project description is required');
        // Keep older cached clients and existing integrations readable during rollout.
        result.desc = `<span class="lang-en">${escapeHtml(result.description.en)}</span>` +
            `<span class="lang-ru">${escapeHtml(result.description.ru)}</span>`;
    } else if (Object.hasOwn(input, 'desc')) {
        result.desc = text(input.desc, 'description', 10000);
        delete result.description;
    }
    return result;
}

function sortProjects(projects) {
    return projects.map((project, index) => ({ project, index }))
        .sort((a, b) => {
            const order = entry => Number.isFinite(entry.project.order) ? entry.project.order : (entry.index + 1) * 10;
            return order(a) - order(b) || a.index - b.index;
        }).map(entry => entry.project);
}

function monitoringUrl(project) {
    if (project.status === 'wip' || project.monitorUptime === false) return '';
    try { return projectUrl(project.healthUrl || project.url); } catch { return ''; }
}

module.exports = { normalizeProject, sortProjects, monitoringUrl, ProjectValidationError };
