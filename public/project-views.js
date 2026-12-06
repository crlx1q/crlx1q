(() => {
    'use strict';

    const preferenceKey = 'crlx1q_project_view';
    const orbitSize = 18;
    const number = index => String(index + 1).padStart(2, '0');

    window.initProjectViews = (projects, buildCard, projectStatus) => {
        const controls = document.getElementById('project-view-controls');
        if (!controls || !projects.length) return;

        const views = {
            grid: document.getElementById('projects-grid'),
            orbit: document.getElementById('projects-orbit'),
            index: document.getElementById('projects-index')
        };
        const viewButtons = [...controls.querySelectorAll('button[data-project-view]')];
        const stage = views.orbit.querySelector('.project-orbit-stage');
        const canvas = stage.querySelector('canvas');
        const context = canvas.getContext('2d');
        const notes = stage.querySelector('.project-orbit-nodes');
        const orbitDetail = views.orbit.querySelector('.project-orbit-detail');
        const footer = views.orbit.querySelector('.project-orbit-legend');
        const pages = footer.querySelector('.project-orbit-pages');
        const prev = pages.querySelector('.project-orbit-prev');
        const next = pages.querySelector('.project-orbit-next');
        const pageCount = Math.ceil(projects.length / orbitSize);
        const list = views.index.querySelector('.project-index-list');
        const query = views.index.querySelector('#project-index-query');
        const count = views.index.querySelector('output');
        const empty = views.index.querySelector('.project-index-empty');
        const indexDetail = views.index.querySelector('.project-index-detail');
        const motion = matchMedia('(prefers-reduced-motion: reduce)');

        let view = 'grid';
        let selected = 0;
        let orbitPage = -1;
        let orbitNotes = [];
        let orbitVisible = false;
        let width = 0;
        let height = 0;
        let frame = 0;
        let lastPaint = -Infinity;

        const catalog = projects.map((project, index) => {
            const { status, html } = projectStatus(project);
            const platforms = project.platforms || [];
            const tags = (project.tags || []).map(tag => tag.toLowerCase());
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'project-index-row';

            const id = document.createElement('span');
            id.className = 'project-index-row-id';
            id.textContent = number(index);
            id.setAttribute('aria-hidden', 'true');
            const name = document.createElement('span');
            name.className = 'project-index-row-name';
            name.textContent = project.name;
            if (platforms.length) {
                const platform = document.createElement('small');
                platform.className = 'project-index-row-platform';
                platform.textContent = platforms.join(' / ');
                name.append(platform);
            }
            button.append(id, name);
            button.insertAdjacentHTML('beforeend', html);
            button.addEventListener('click', () => select(index));
            list.append(button);

            return { button, status, tags, search: [project.name, ...platforms, ...tags].join(' ').toLowerCase() };
        });

        function sharedStack(a, b) {
            return catalog[a].tags.some(tag => catalog[b].tags.includes(tag));
        }

        function showDetail(host) {
            const project = projects[selected];
            const path = document.createElement('div');
            path.className = 'project-detail-path';
            path.textContent = `~/projects/${number(selected)}`;
            host.replaceChildren(path, buildCard(project, true));
            host.scrollTop = 0;
        }

        function renderOrbitPage() {
            orbitPage = Math.floor(selected / orbitSize);
            const start = orbitPage * orbitSize;
            const entries = projects.slice(start, start + orbitSize);
            orbitNotes = entries.map((project, offset) => {
                const index = start + offset;
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'project-orbit-note';
                button.setAttribute('aria-label', project.name);
                button.title = project.name;

                const id = document.createElement('span');
                id.className = 'project-orbit-note-id';
                id.textContent = number(index);
                const dot = document.createElement('i');
                dot.className = 'project-view-dot ' + catalog[index].status;
                id.append(dot);
                const name = document.createElement('span');
                name.className = 'project-orbit-note-name';
                name.textContent = project.name;
                button.append(id, name);
                button.addEventListener('click', () => select(index));

                const angle = offset * Math.PI * 2 / entries.length - Math.PI / 2;
                return { button, index, cos: Math.cos(angle), sin: Math.sin(angle) };
            });
            notes.replaceChildren(...orbitNotes.map(note => note.button));
            pages.hidden = pageCount === 1;
            pages.querySelector('output').textContent = `${orbitPage + 1}/${pageCount}`;
            prev.disabled = orbitPage === 0;
            next.disabled = orbitPage === pageCount - 1;
        }

        function select(index) {
            selected = index;
            if (view === 'orbit') {
                if (Math.floor(selected / orbitSize) !== orbitPage) renderOrbitPage();
                orbitNotes.forEach(({ button, index }) => {
                    button.setAttribute('aria-pressed', String(index === selected));
                    button.classList.toggle('is-related', index !== selected && sharedStack(selected, index));
                });
                showDetail(orbitDetail);
                paintOrbit(lastPaint);
            }
            if (view === 'index') {
                catalog.forEach(({ button }, index) => button.setAttribute('aria-pressed', String(index === selected)));
                showDetail(indexDetail);
            }
        }

        function filterIndex() {
            const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
            const matches = [];
            catalog.forEach(({ button, search }, index) => {
                const match = terms.every(term => search.includes(term));
                button.hidden = !match;
                if (match) matches.push(index);
            });
            count.textContent = `${matches.length}/${projects.length}`;
            empty.hidden = matches.length > 0;
            indexDetail.hidden = !matches.length;
            if (matches.length) select(matches.includes(selected) ? selected : matches[0]);
        }

        function paintOrbit(time) {
            if (!width || !height || !orbitNotes.length) return;
            const elapsed = !motion.matches && Number.isFinite(time) ? time / 1000 : 0;
            const points = orbitNotes.map(({ cos, sin, button, index }, offset) => {
                const phase = elapsed * .65 + offset * 1.56;
                const x = width * (.5 + .415 * cos) + Math.sin(phase) * 4;
                const y = height * (.5 + .398 * sin) + Math.cos(phase * 1.22) * 5;
                const rotation = width < 700 ? 0 : (offset % 3 - 1) * 2 + Math.sin(phase) * 1.2;
                button.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${rotation}deg)`;
                return { x, y, index };
            });
            if (!context) return;

            context.clearRect(0, 0, width, height);
            context.strokeStyle = '#68766165';
            context.setLineDash([2, 6]);
            context.beginPath();
            context.ellipse(width / 2, height / 2, width * .382, height * .35, 0, 0, 2 * Math.PI);
            context.stroke();
            context.setLineDash([]);

            // Draw the same coordinates used by the floating notes, so the threads move with them.
            function thread(a, b, bend) {
                context.beginPath();
                context.moveTo(a.x, a.y);
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                context.quadraticCurveTo(mx + (b.y - a.y) * bend, my - (b.x - a.x) * bend, b.x, b.y);
                context.stroke();
            }

            context.strokeStyle = '#85997b88';
            if (points.length > 2) points.forEach((point, index) => thread(point, points[(index + 1) % points.length], .16));
            else if (points.length === 2) thread(points[0], points[1], .1);
            const active = points.find(point => point.index === selected);
            if (active) {
                context.strokeStyle = '#b7d59ca8';
                points.forEach(point => {
                    if (point !== active && sharedStack(active.index, point.index)) thread(active, point, -.12);
                });
            }
        }

        function resizeOrbit() {
            width = stage.clientWidth;
            height = stage.clientHeight;
            if (!width || !height) return;
            const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.round(width * pixelRatio);
            canvas.height = Math.round(height * pixelRatio);
            context?.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            views.orbit.style.setProperty('--orbit-footer-height', footer.offsetHeight + 'px');
            paintOrbit(lastPaint);
        }

        function animate(time) {
            frame = 0;
            if (time - lastPaint >= 32) {
                lastPaint = time;
                paintOrbit(time);
            }
            updateAnimation();
        }

        function updateAnimation() {
            if (view === 'orbit' && orbitVisible && !motion.matches) {
                if (!frame) frame = requestAnimationFrame(animate);
            } else if (frame) {
                cancelAnimationFrame(frame);
                frame = 0;
            }
        }

        function switchView(mode) {
            view = mode;
            for (const [name, panel] of Object.entries(views)) panel.hidden = mode !== name;
            viewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.projectView === mode)));
            try { localStorage.setItem(preferenceKey, mode); } catch {}
            if (mode === 'orbit') {
                select(selected);
                resizeOrbit();
            }
            if (mode === 'index') filterIndex();
            updateAnimation();
        }

        query.addEventListener('input', () => {
            list.scrollTop = 0;
            filterIndex();
        });
        function updatePlaceholder() {
            query.placeholder = document.documentElement.lang === 'ru' ? 'Название, платформа, стек…' : 'Name, platform, stack…';
            if (view === 'orbit') resizeOrbit();
        }
        new MutationObserver(updatePlaceholder).observe(document.documentElement, { attributeFilter: ['lang'] });
        updatePlaceholder();

        function moveFocus(container, event) {
            const buttons = [...container.querySelectorAll('button:not([hidden])')];
            const current = buttons.indexOf(event.target);
            if (current < 0) return;
            let target;
            if (['ArrowDown', 'ArrowRight'].includes(event.key)) target = (current + 1) % buttons.length;
            else if (['ArrowUp', 'ArrowLeft'].includes(event.key)) target = (current + buttons.length - 1) % buttons.length;
            else if (event.key === 'Home') target = 0;
            else if (event.key === 'End') target = buttons.length - 1;
            else return;
            event.preventDefault();
            buttons[target].focus();
            buttons[target].click();
        }
        for (const container of [notes, list]) container.addEventListener('keydown', event => moveFocus(container, event));
        prev.addEventListener('click', () => select((orbitPage - 1) * orbitSize));
        next.addEventListener('click', () => select((orbitPage + 1) * orbitSize));
        viewButtons.forEach(button => button.addEventListener('click', () => switchView(button.dataset.projectView)));
        motion.addEventListener('change', () => {
            if (view === 'orbit') paintOrbit(lastPaint);
            updateAnimation();
        });
        new ResizeObserver(resizeOrbit).observe(stage);
        new IntersectionObserver(([entry]) => {
            orbitVisible = entry.isIntersecting;
            updateAnimation();
        }).observe(stage);

        let saved;
        try { saved = localStorage.getItem(preferenceKey); } catch {}
        controls.hidden = false;
        switchView(Object.hasOwn(views, saved) ? saved : 'grid');
    };
})();
