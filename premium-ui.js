// =======================================================================
// PREMIUM-UI.JS v3.0 — 5 NOVAS FUNCIONALIDADES
// 1. Alerta Matinal (Briefing)  2. Histórico do card  3. Lead Time
// 4. Meta Diária gamificada     5. WhatsApp com telefone
// =======================================================================

document.addEventListener('DOMContentLoaded', () => {

    // Chart instances
    let pChart = null;
    let donutChart = null;

    // =======================================================================
    // UTILITÁRIO: Aguarda o supabaseClient ficar disponível
    // =======================================================================
    async function getSupabase() {
        let tries = 0;
        while (!window._supabaseForPremium && tries < 30) {
            await new Promise(r => setTimeout(r, 150));
            tries++;
        }
        return window._supabaseForPremium || null;
    }

    // =======================================================================
    // 1. CONFETTI ao finalizar
    // =======================================================================
    const finalizadoColumn = document.getElementById('finalizado-cards');
    if (finalizadoColumn) {
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((m) => {
                m.addedNodes.forEach((node) => {
                    if (node.classList?.contains('card')) {
                        triggerConfettiSpell();
                        updateDailyGoalProgress();
                    }
                });
            });
        });
        observer.observe(finalizadoColumn, { childList: true });
    }

    function triggerConfettiSpell() {
        if (typeof confetti !== 'function') return;
        const end = Date.now() + 3000;
        const colors = ['#6366f1', '#10b981', '#f59e0b', '#06b6d4', '#ec4899'];
        (function frame() {
            confetti({ particleCount: 6, angle: 60, spread: 55, origin: { x: 0 }, colors });
            confetti({ particleCount: 6, angle: 120, spread: 55, origin: { x: 1 }, colors });
            if (Date.now() < end) requestAnimationFrame(frame);
        }());
    }

    // =======================================================================
    // 2. META DIÁRIA — Barra de Progresso Gamificada
    // =======================================================================
    function getDailyGoal() {
        return parseInt(localStorage.getItem('daily_goal') || '10', 10);
    }

    function setDailyGoal(val) {
        localStorage.setItem('daily_goal', String(val));
    }

    function getTodayFinalized() {
        const key = `goal_today_${new Date().toDateString()}`;
        return parseInt(localStorage.getItem(key) || '0', 10);
    }

    function incrementTodayFinalized() {
        const key = `goal_today_${new Date().toDateString()}`;
        const val = getTodayFinalized() + 1;
        localStorage.setItem(key, String(val));
        return val;
    }

    async function fetchTodayFinalizedFromDB() {
        const client = await getSupabase();
        if (!client) return 0;
        const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
        const { data } = await client
            .from('servicos')
            .select('id', { count: 'exact' })
            .eq('status', 'finalizado')
            .gte('updated_at', todayStart.toISOString());
        return data ? data.length : 0;
    }

    async function updateDailyGoalProgress() {
        const goal = getDailyGoal();
        const done = await fetchTodayFinalizedFromDB();
        const pct = Math.min(100, Math.round((done / goal) * 100));

        const fill = document.getElementById('goal-fill');
        const status = document.getElementById('goal-status');
        const targetText = document.getElementById('goal-target-text');

        if (fill) fill.style.width = pct + '%';
        if (status) status.textContent = `${done} / ${goal}`;
        if (targetText) targetText.textContent = `${goal} OS`;

        // Cor progressiva
        if (fill) {
            if (pct >= 100) fill.style.background = 'linear-gradient(90deg, #10b981, #34d399)';
            else if (pct >= 60) fill.style.background = 'linear-gradient(90deg, #f59e0b, #fbbf24)';
            else fill.style.background = 'linear-gradient(90deg, #6366f1, #818cf8)';
        }

        // Explosão quando bate a meta!
        if (pct >= 100 && done === goal) {
            if (!localStorage.getItem(`goal_celebrated_${new Date().toDateString()}`)) {
                localStorage.setItem(`goal_celebrated_${new Date().toDateString()}`, '1');
                setTimeout(() => {
                    if (typeof confetti === 'function') {
                        confetti({ particleCount: 200, spread: 120, origin: { y: 0.6 }, colors: ['#10b981', '#fbbf24', '#6366f1'] });
                    }
                    if (window.Toastify) {
                        Toastify({
                            text: "🏆 META BATIDA! Parabéns à equipe!",
                            duration: 5000, gravity: "top", position: "center",
                            style: { background: "linear-gradient(to right, #10b981, #059669)", fontSize: "1.1rem", fontWeight: "bold", borderRadius: "12px", padding: "16px 24px" }
                        }).showToast();
                    }
                }, 500);
            }
        }
    }

    // Modal de Meta
    document.getElementById('btn-set-goal')?.addEventListener('click', () => {
        const input = document.getElementById('goal-input');
        if (input) input.value = getDailyGoal();
        document.getElementById('goal-modal')?.classList.add('visible');
    });
    document.getElementById('btn-cancel-goal')?.addEventListener('click', () => {
        document.getElementById('goal-modal')?.classList.remove('visible');
    });
    document.getElementById('btn-save-goal')?.addEventListener('click', () => {
        const val = parseInt(document.getElementById('goal-input')?.value || '10', 10);
        if (val > 0) { setDailyGoal(val); updateDailyGoalProgress(); }
        document.getElementById('goal-modal')?.classList.remove('visible');
    });

    // Inicia a barra de meta após 1s (aguarda DOM e auth)
    setTimeout(updateDailyGoalProgress, 1500);

    // =======================================================================
    // 3. ALERTA MATINAL — Briefing do Dia
    // =======================================================================
    async function showDailyBriefing() {
        const todayKey = `briefing_shown_${new Date().toDateString()}`;
        if (localStorage.getItem(todayKey)) return; // Só mostra 1x por dia

        await new Promise(r => setTimeout(r, 2000)); // Aguarda carregar os cards

        const cards = document.querySelectorAll('#painel-view .card');
        if (cards.length === 0) return;

        const today = new Date(); today.setHours(0, 0, 0, 0);
        let overdue = 0, dueToday = 0, noInstaller = 0, urgent = 0;

        cards.forEach(card => {
            if (card.dataset.priority === 'urgente') urgent++;
            if (!card.dataset.instalador || card.dataset.instalador === 'null') noInstaller++;
            if (card.dataset.dueDate?.includes('/')) {
                const [d, m, y] = card.dataset.dueDate.split('/');
                const due = new Date(y, m - 1, d);
                if (due < today) overdue++;
                else if (due.getTime() === today.getTime()) dueToday++;
            }
        });

        const hour = new Date().getHours();
        const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
        const emoji = hour < 12 ? '☀️' : hour < 18 ? '🌤️' : '🌙';

        document.getElementById('briefing-greeting').textContent = `${greeting}! ${emoji}`;
        document.getElementById('briefing-date').textContent = today.toLocaleDateString('pt-BR', {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
        });

        const items = [];
        if (overdue > 0) items.push({ icon: '🔴', text: `<strong>${overdue} serviço(s)</strong> com prazo já vencido!`, cls: 'brief-danger' });
        if (dueToday > 0) items.push({ icon: '🟡', text: `<strong>${dueToday} serviço(s)</strong> com prazo pra hoje`, cls: 'brief-warning' });
        if (urgent > 0) items.push({ icon: '⚡', text: `<strong>${urgent} serviço(s)</strong> marcados como urgentes`, cls: 'brief-warning' });
        if (noInstaller > 0) items.push({ icon: '👤', text: `<strong>${noInstaller} serviço(s)</strong> sem instalador definido`, cls: 'brief-info' });
        if (items.length === 0) items.push({ icon: '✅', text: 'Tudo em dia! Nenhuma pendência crítica encontrada.', cls: 'brief-ok' });

        const container = document.getElementById('briefing-items');
        container.innerHTML = items.map(item => `
            <div class="brief-item ${item.cls}">
                <span class="brief-icon">${item.icon}</span>
                <span>${item.text}</span>
            </div>
        `).join('');

        document.getElementById('briefing-modal')?.classList.add('visible');
        localStorage.setItem(todayKey, '1');
    }

    document.getElementById('btn-close-briefing')?.addEventListener('click', () => {
        document.getElementById('briefing-modal')?.classList.remove('visible');
    });

    setTimeout(showDailyBriefing, 2500);

    // =======================================================================
    // 4. BOTÕES MÁGICOS — WhatsApp com Telefone, Copy, Histórico
    // =======================================================================
    document.addEventListener('click', e => {
        // COPY
        const btnCopy = e.target.closest('.btn-copy-os');
        if (btnCopy) {
            const text = `OS: ${btnCopy.dataset.os} | Cliente: ${btnCopy.dataset.cliente} | Serviço: ${btnCopy.dataset.servico}`;
            navigator.clipboard.writeText(text).then(() => {
                if (window.Toastify) Toastify({
                    text: "✓ OS Copiada!", duration: 2000, gravity: "bottom", position: "right",
                    style: { background: "linear-gradient(to right, #3b82f6, #2563eb)", borderRadius: "8px" }
                }).showToast();
            });
        }

        // WHATSAPP — usa telefone se disponível
        const btnWs = e.target.closest('.btn-whatsapp');
        if (btnWs) {
            const text = `Olá *${btnWs.dataset.cliente}*, tudo bem? 😊\nSeu serviço *"${btnWs.dataset.servico}"* (OS: *${btnWs.dataset.os}*) teve uma atualização. Qualquer dúvida estamos à disposição!`;
            const phone = btnWs.dataset.telefone?.replace(/\D/g, '');
            const base = phone && phone.length >= 10
                ? `https://wa.me/55${phone}?text=${encodeURIComponent(text)}`
                : `https://wa.me/?text=${encodeURIComponent(text)}`;
            window.open(base, '_blank');
        }

        // HISTÓRICO
        const btnHistory = e.target.closest('.btn-history');
        if (btnHistory) openHistoryModal(btnHistory);
    });

    // =======================================================================
    // 5. HISTÓRICO DO CARD — Timeline
    // =======================================================================
    async function openHistoryModal(btn) {
        const modal = document.getElementById('history-modal');
        const timeline = document.getElementById('history-timeline');
        const title = document.getElementById('history-card-title');
        if (!modal || !timeline) return;

        title.textContent = `OS: ${btn.dataset.id?.substring(0, 8)}... | ${btn.dataset.servico} — ${btn.dataset.cliente}`;
        timeline.innerHTML = '<p style="color:var(--light-text-color);text-align:center;padding:20px">Carregando...</p>';
        modal.classList.add('visible');

        const client = await getSupabase();
        if (!client) {
            timeline.innerHTML = '<p style="color:var(--danger-color)">Erro ao conectar.</p>';
            return;
        }

        const { data } = await client
            .from('servicos')
            .select('created_at, updated_at, status, instalador, prioridade, vendedor')
            .eq('id', btn.dataset.id)
            .single();

        const statusLabels = { producao: '🔵 Em Produção', instalacao: '🟡 Em Instalação', retirada: '🔵 Para Retirada', finalizado: '✅ Finalizado' };
        const events = [];

        if (data) {
            events.push({
                date: new Date(data.created_at).toLocaleString('pt-BR'),
                icon: '🏁', label: 'Serviço Criado',
                info: `Vendedor: ${data.vendedor || '—'} | Prioridade: ${data.prioridade || 'normal'}`
            });
            if (data.updated_at && data.updated_at !== data.created_at) {
                events.push({
                    date: new Date(data.updated_at).toLocaleString('pt-BR'),
                    icon: statusLabels[data.status]?.split(' ')[0] || '📌',
                    label: `Movido para ${statusLabels[data.status] || data.status}`,
                    info: data.instalador ? `Responsável: ${data.instalador}` : ''
                });
            }
        }

        timeline.innerHTML = events.length > 0 ? events.map((ev, i) => `
            <div class="history-event ${i === events.length - 1 ? 'history-last' : ''}">
                <div class="history-dot">${ev.icon}</div>
                <div class="history-content">
                    <span class="history-label">${ev.label}</span>
                    <span class="history-date">${ev.date}</span>
                    ${ev.info ? `<span class="history-info">${ev.info}</span>` : ''}
                </div>
            </div>
        `).join('') : '<p style="color:var(--light-text-color);text-align:center">Nenhum evento registrado.</p>';
    }

    document.getElementById('btn-close-history')?.addEventListener('click', () => {
        document.getElementById('history-modal')?.classList.remove('visible');
    });
    document.getElementById('history-modal')?.addEventListener('click', e => {
        if (e.target === document.getElementById('history-modal')) document.getElementById('history-modal').classList.remove('visible');
    });
    document.getElementById('briefing-modal')?.addEventListener('click', e => {
        if (e.target === document.getElementById('briefing-modal')) document.getElementById('briefing-modal').classList.remove('visible');
    });
    document.getElementById('goal-modal')?.addEventListener('click', e => {
        if (e.target === document.getElementById('goal-modal')) document.getElementById('goal-modal').classList.remove('visible');
    });

    // =======================================================================
    // 6. ANALYTICS — Gráficos + Rankings (corrigidos)
    // =======================================================================
    async function loadAllAnalytics() {
        const client = await getSupabase();
        if (!client) return;

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        thirtyDaysAgo.setHours(0, 0, 0, 0);

        const { data, error } = await client
            .from('servicos')
            .select('updated_at, instalador, vendedor, servico')
            .eq('status', 'finalizado')
            .gte('updated_at', thirtyDaysAgo.toISOString())
            .order('updated_at', { ascending: true });

        if (error || !data) return;

        renderKPIs(data, thirtyDaysAgo);
        renderProductivityChart(data);
        renderDonutChart(data);
        renderRanking('ranking-instaladores', countBy(data, 'instalador'), '#6366f1');
        renderRanking('ranking-vendedores', countBy(data, 'vendedor'), '#f59e0b');
        renderRankingServicos('ranking-servicos', countBy(data, 'servico'));
    }

    function countBy(data, field) {
        const map = {};
        data.forEach(item => {
            const key = item[field];
            if (key && key !== 'null' && key !== 'undefined') map[key] = (map[key] || 0) + 1;
        });
        return Object.entries(map).sort((a, b) => b[1] - a[1]);
    }

    function renderKPIs(data, since) {
        const total = data.length;
        const days = Math.max(1, Math.ceil((new Date() - since) / (1000 * 60 * 60 * 24)));
        const avgPerDay = (total / days).toFixed(1);
        const byInstaller = countBy(data, 'instalador');
        const byVendedor  = countBy(data, 'vendedor');
        const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        set('kpi-total', total);
        set('kpi-top-installer', byInstaller[0] ? `${byInstaller[0][0]} (${byInstaller[0][1]})` : '—');
        set('kpi-top-vendedor',  byVendedor[0]  ? `${byVendedor[0][0]} (${byVendedor[0][1]})`  : '—');
        set('kpi-avg-day', avgPerDay + '/dia');
    }

    function renderProductivityChart(data) {
        const ctx = document.getElementById('productivityChart');
        if (!ctx) return;
        const sevenDaysAgo = new Date(); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6); sevenDaysAgo.setHours(0, 0, 0, 0);
        const daysMap = {};
        for (let i = 0; i < 7; i++) {
            const d = new Date(sevenDaysAgo); d.setDate(d.getDate() + i);
            daysMap[d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })] = 0;
        }
        data.filter(item => new Date(item.updated_at) >= sevenDaysAgo).forEach(item => {
            const key = new Date(item.updated_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
            if (daysMap[key] !== undefined) daysMap[key]++;
        });
        Chart.defaults.color = '#a1a1aa'; Chart.defaults.font.family = 'Outfit';
        if (pChart) { pChart.destroy(); pChart = null; }
        pChart = new Chart(ctx, {
            type: 'line',
            data: { labels: Object.keys(daysMap), datasets: [{ label: 'Finalizados', data: Object.values(daysMap), borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.15)', borderWidth: 3, pointBackgroundColor: '#10b981', pointBorderColor: '#fff', pointRadius: 6, fill: true, tension: 0.4 }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { backgroundColor: 'rgba(0,0,0,0.85)', padding: 12, cornerRadius: 8, displayColors: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.05)' } }, x: { grid: { display: false } } } }
        });
    }

    function renderDonutChart(data) {
        const ctx = document.getElementById('serviceDonutChart');
        if (!ctx) return;
        const counts = countBy(data, 'servico').slice(0, 6);
        if (!counts.length) return;
        const colors = ['#6366f1','#10b981','#f59e0b','#06b6d4','#ef4444','#8b5cf6'];
        if (donutChart) { donutChart.destroy(); donutChart = null; }
        donutChart = new Chart(ctx, {
            type: 'doughnut',
            data: { labels: counts.map(([n]) => n.substring(0, 18)), datasets: [{ data: counts.map(([,c]) => c), backgroundColor: colors, borderColor: '#0f172a', borderWidth: 3, hoverOffset: 6 }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#a1a1aa', font: { size: 11, family: 'Outfit' }, padding: 12, boxWidth: 12 } }, tooltip: { backgroundColor: 'rgba(0,0,0,0.85)', padding: 10, cornerRadius: 8 } } }
        });
    }

    const MEDALS = ['🥇','🥈','🥉'];
    const RANK_COLORS = ['#f59e0b','#94a3b8','#cd7c2f'];

    function renderRanking(id, entries, barColor) {
        const el = document.getElementById(id);
        if (!el) return;
        if (!entries.length) { el.innerHTML = '<li class="ranking-empty">Nenhum dado ainda</li>'; return; }
        const max = entries[0][1];
        el.innerHTML = entries.slice(0, 8).map(([name, count], i) => {
            const pct = Math.round((count / max) * 100);
            const color = i < 3 ? RANK_COLORS[i] : barColor;
            return `<li class="ranking-item ${i === 0 ? 'ranking-first' : ''}"><span class="rank-pos">${MEDALS[i] || '#'+(i+1)}</span><div class="rank-content"><div class="rank-top"><span class="rank-name">${name}</span><span class="rank-count" style="color:${color}">${count} OS</span></div><div class="rank-bar-bg"><div class="rank-bar-fill" style="width:${pct}%;background:${color}"></div></div></div></li>`;
        }).join('');
    }

    function renderRankingServicos(id, entries) {
        const el = document.getElementById(id);
        if (!el) return;
        if (!entries.length) { el.innerHTML = '<li class="ranking-empty">Nenhum dado ainda</li>'; return; }
        const max = entries[0][1];
        const colors = ['#06b6d4','#0891b2','#0e7490','#155e75','#164e63','#1e3a8a','#312e81','#4c1d95'];
        el.innerHTML = entries.slice(0, 8).map(([name, count], i) => {
            const pct = Math.round((count / max) * 100);
            const color = colors[i] || '#06b6d4';
            return `<li class="ranking-item ${i === 0 ? 'ranking-first' : ''}"><span class="rank-pos">${MEDALS[i] || '#'+(i+1)}</span><div class="rank-content"><div class="rank-top"><span class="rank-name">${name.substring(0, 22)}</span><span class="rank-count" style="color:${color}">${count}x</span></div><div class="rank-bar-bg"><div class="rank-bar-fill" style="width:${pct}%;background:${color}"></div></div></div></li>`;
        }).join('');
    }

    document.getElementById('nav-relatorios')?.addEventListener('click', () => {
        setTimeout(loadAllAnalytics, 300);
    });

});
