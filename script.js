document.addEventListener('DOMContentLoaded', () => {
    // ==========================================================================
    // CONEXÃO COM O SUPABASE
    // ==========================================================================
    const SUPABASE_URL = 'https://fjcowturzyfxzbzammsh.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_5NlvxkBZSJUuKAwL6Ewj9Q__53Zql1q';
    const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    // ==========================================================================
    // AUTENTICAÇÃO E SEGURANÇA
    // ==========================================================================
    let currentUser = null;
    supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (!session) {
            window.location.href = 'login.html';
        } else {
            currentUser = session.user;
            const userEmailDisplay = document.getElementById('user-email-display');
            const headerUserEmail = document.getElementById('header-user-email');
            
            if (currentUser.email) {
                if (userEmailDisplay) userEmailDisplay.value = currentUser.email;
                if (headerUserEmail) headerUserEmail.textContent = currentUser.email;
            }
        }
    });

    async function logout() {
        const { error } = await supabaseClient.auth.signOut();
        if (error) { 
            console.error('Erro ao fazer logout:', error); 
            showToast('Erro ao sair.', 'error');
        }
    }
    
    async function handleSupabaseQuery(queryPromise) {
        const { data, error, count } = await queryPromise; // Adicionado 'count' para paginação

        if (error) {
            const errorMessage = error.message.toLowerCase();
            if (errorMessage.includes('jwt expired') || errorMessage.includes('claim timestamp check failed')) {
                console.error('Sessão expirada detectada. Redirecionando para o login.');
                showToast('Sua sessão expirou. Faça login novamente.', 'error');
                await logout();
                return { data: null, error, count: 0 };
            }
        }

        return { data, error, count };
    }
    
    function showToast(text, type = 'success') {
        let backgroundColor;
        switch(type) {
            case 'error':
                backgroundColor = "linear-gradient(to right, #e74c3c, #c0392b)";
                break;
            case 'info':
                backgroundColor = "linear-gradient(to right, #3498db, #2980b9)";
                break;
            default:
                backgroundColor = "linear-gradient(to right, #2ecc71, #27ae60)";
        }
        
        Toastify({
            text: text, duration: 3000, close: true, gravity: "bottom", position: "right", stopOnFocus: true, 
            style: { background: backgroundColor, borderRadius: "8px" },
        }).showToast();
    }

    // ==========================================================================
    // ESTADO INICIAL E VARIÁVEIS GLOBAIS
    // ==========================================================================
    let initialTeam = [
        { name: 'Silvio', role: 'Instalador' }, { name: 'Adriano', role: 'Instalador' }, { name: 'Francisco', role: 'Instalador' },
        { name: 'José Pedro', role: 'Vendedor' }, { name: 'Danilo Lima', role: 'Vendedor' }, { name: 'Iara Cavalcante', role: 'Vendedor' },
        { name: 'Beatriz', role: 'Designer' }, { name: 'Samuel', role: 'Instalador' }, { name: 'Jorge Estruc', role: 'Instalador' },
        { name: 'Alessandro', role: 'Instalador' }
    ];
    let boardFilters = { priority: null, overdue: false };
    let selectedImageFile = null;
    
    // NOVO: Variáveis de estado para paginação
    let currentPage = 1;
    let reportsPerPage = 15; // Defina quantos itens por página
    let totalReports = 0;

    // ==========================================================================
    // ELEMENTOS DO DOM
    // ==========================================================================
    // ... (outros elementos do DOM permanecem os mesmos)
    const reportTableBody = document.querySelector('#relatorios-table tbody');
    const reportSearchFilter = document.getElementById('report-search-filter');
    const reportDateFilter = document.getElementById('report-date-filter');
    const reportInstallerFilter = document.getElementById('report-installer-filter');
    const reportVendedorFilter = document.getElementById('report-vendedor-filter');
    const btnPrintReport = document.getElementById('btn-print-report');
    const btnClearFilters = document.getElementById('btn-clear-filters');
    // NOVO: Elementos de paginação
    const reportPaginationContainer = document.getElementById('report-pagination');
    const btnPrevPage = document.getElementById('btn-prev-page');
    const btnNextPage = document.getElementById('btn-next-page');
    const reportPageInfo = document.getElementById('report-page-info');

    // ... (outros elementos do DOM permanecem os mesmos)
    const modal = document.getElementById('add-task-modal');
    const moveChoiceModal = document.getElementById('move-choice-modal');
    const notesModal = document.getElementById('notes-modal');
    const installerModal = document.getElementById('installer-modal');
    const taskForm = document.getElementById('task-form');
    const installerForm = document.getElementById('installer-form');
    const searchInput = document.getElementById('searchInput');
    const navItems = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.main-content > div[id$="-view"]');
    const themeToggleButton = document.getElementById('btn-theme-toggle');
    const addMemberForm = document.getElementById('add-member-form');
    const teamList = document.getElementById('team-list');
    const btnLogout = document.getElementById('btn-logout');
    const btnTvMode = document.getElementById('btn-tv-mode');
    const btnExitTvMode = document.getElementById('btn-exit-tv-mode');
    const btnFilterDelivery = document.getElementById('btn-filter-delivery');
    const summaryActive = document.getElementById('summary-active');
    const summaryUrgent = document.getElementById('summary-urgent');
    const summaryOverdue = document.getElementById('summary-overdue');
    const notesCardId = document.getElementById('notes-card-id');
    const notesTextarea = document.getElementById('notes-textarea');
    const btnSaveNotes = document.getElementById('btn-save-notes');
    const btnCancelNotes = document.getElementById('btn-cancel-notes');
    const btnAttachImage = document.getElementById('btn-attach-image');
    const imageUploadInput = document.getElementById('image-upload-input');
    const imagePreviewContainer = document.getElementById('image-preview-container');
    const imagePreview = document.getElementById('image-preview');
    const btnRemoveImage = document.getElementById('btn-remove-image');
    const lightboxModal = document.getElementById('image-lightbox-modal');
    const lightboxImage = document.getElementById('lightbox-image');
    const lightboxCloseBtn = document.querySelector('.lightbox-close-btn');

    // ==========================================================================
    // LÓGICA DE RELATÓRIOS (TOTALMENTE REFEITA COM PAGINAÇÃO)
    // ==========================================================================
    async function loadReports(page = 1) {
        if (!reportTableBody) return;
        reportTableBody.innerHTML = `<tr><td colspan="6">Carregando relatórios...</td></tr>`;

        // 1. Calcular o range da página
        const from = (page - 1) * reportsPerPage;
        const to = from + reportsPerPage - 1;

        // 2. Construir a query base
        let query = supabaseClient
            .from('servicos')
            .select('*, criado_por', { count: 'exact' }) // 'exact' é crucial para obter a contagem total
            .eq('status', 'finalizado');

        // 3. Aplicar filtros dinamicamente
        const searchTerm = reportSearchFilter.value.toLowerCase();
        if (searchTerm) {
            query = query.or(`servico.ilike.%${searchTerm}%,cliente.ilike.%${searchTerm}%,os.ilike.%${searchTerm}%`);
        }
        const selectedInstaller = reportInstallerFilter.value;
        if (selectedInstaller) {
            query = query.eq('instalador', selectedInstaller);
        }
        const selectedVendedor = reportVendedorFilter.value;
        if (selectedVendedor) {
            query = query.eq('vendedor', selectedVendedor);
        }
        const dateRange = reportDateFilter._flatpickr.selectedDates;
        if (dateRange.length === 2) {
            query = query.gte('updated_at', dateRange[0].toISOString());
            query = query.lte('updated_at', dateRange[1].toISOString());
        }
        
        // 4. Adicionar ordenação e range (paginação)
        query = query.order('updated_at', { ascending: false }).range(from, to);

        // 5. Executar a query
        const { data: servicos, error, count } = await handleSupabaseQuery(query);

        if (error) {
            console.error('Erro ao buscar relatórios:', error);
            reportTableBody.innerHTML = '<tr><td colspan="6">Não foi possível carregar os relatórios.</td></tr>';
            return;
        }

        // 6. Atualizar estado e renderizar
        totalReports = count;
        currentPage = page;
        renderReportTable(servicos);
        renderPaginationControls();
    }

    function renderReportTable(servicos) {
        reportTableBody.innerHTML = '';
        if (!servicos || servicos.length === 0) {
            reportTableBody.innerHTML = '<tr><td colspan="6">Nenhum serviço encontrado com os filtros aplicados.</td></tr>';
            return;
        }
        servicos.forEach(servico => {
            const row = document.createElement('tr');
            const finalizadoEm = servico.updated_at ? new Date(servico.updated_at).toLocaleDateString('pt-BR') : 'N/A';
            row.innerHTML = `<td>${servico.os || ''}</td><td>${servico.servico || ''}</td><td>${servico.cliente || ''}</td><td>${servico.vendedor || ''}</td><td>${finalizadoEm}</td><td>${servico.instalador || ''}</td>`;
            reportTableBody.appendChild(row);
        });
    }
    
    // NOVA FUNÇÃO: Renderiza os controles de paginação
    function renderPaginationControls() {
        if (!reportPaginationContainer) return;

        if (totalReports <= 0) {
            reportPaginationContainer.classList.add('hidden');
            return;
        }

        reportPaginationContainer.classList.remove('hidden');
        const totalPages = Math.ceil(totalReports / reportsPerPage);
        
        reportPageInfo.textContent = `Página ${currentPage} de ${totalPages}`;
        btnPrevPage.disabled = currentPage === 1;
        btnNextPage.disabled = currentPage >= totalPages;
    }
    
    // ... (As outras funções do painel principal, como fetchAndRenderCards, permanecem as mesmas)
    // ==========================================================================
    // FUNÇÕES DO PAINEL PRINCIPAL (KANBAN)
    // ==========================================================================
    async function fetchAndRenderCards() {
        //... sem alterações
    }
    async function moveCardWithEffect(cardEl, targetColumnEl) {
        //... sem alterações
    }
    function createCardElement(cardData) {
        //... sem alterações
    }
    //... e assim por diante para todas as outras funções não relacionadas aos relatórios
    
    
    // ==========================================================================
    // EVENT LISTENERS (ATUALIZADOS PARA PAGINAÇÃO)
    // ==========================================================================
    
    function setupPrimaryEventListeners() {
        // ... (listeners de navegação, tema, etc. permanecem os mesmos)
        
        // ATUALIZADO: Listeners dos filtros agora recarregam da página 1
        if (reportSearchFilter) reportSearchFilter.addEventListener('input', () => loadReports(1));
        if (reportDateFilter) reportDateFilter._flatpickr.config.onChange.push(() => loadReports(1));
        if (reportInstallerFilter) reportInstallerFilter.addEventListener('change', () => loadReports(1));
        if (reportVendedorFilter) reportVendedorFilter.addEventListener('change', () => loadReports(1));
        
        if (btnClearFilters) btnClearFilters.addEventListener('click', () => {
            reportSearchFilter.value = '';
            reportDateFilter._flatpickr.clear();
            reportInstallerFilter.value = '';
            reportVendedorFilter.value = '';
            loadReports(1); // Recarrega da página 1
        });

        // NOVO: Listeners para os botões de paginação
        if (btnPrevPage) btnPrevPage.addEventListener('click', () => {
            if (currentPage > 1) loadReports(currentPage - 1);
        });
        if (btnNextPage) btnNextPage.addEventListener('click', () => {
            loadReports(currentPage + 1);
        });
        
        // ... (outros listeners como summary, logout, etc., permanecem os mesmos)
    }

    // ==========================================================================
    // INICIALIZAÇÃO
    // ==========================================================================
    async function initialize() {
        // ...
        
        // A função showView agora aciona a primeira carga dos relatórios paginados
        function showView(viewId, activeNavItem) {
            views.forEach(v => v.classList.add('hidden'));
            document.getElementById(viewId).classList.remove('hidden');
            
            if (navItems && activeNavItem) {
                navItems.forEach(i => i.classList.remove('active'));
                activeNavItem.classList.add('active');
            }

            if (viewId === 'relatorios-view') {
                loadReports(1); // Carga inicial da página 1
            }
        }

        // Restante da inicialização...
    }
    
    // O código completo do script.js é muito longo. Aqui estão apenas as seções alteradas.
    // Cole o script.js completo abaixo, substituindo as funções antigas pelas novas.
});

// ========================================================================
// Abaixo está o CÓDIGO COMPLETO e ATUALIZADO para `script.js`
// Copie e cole todo o conteúdo abaixo no seu arquivo.
// ========================================================================

document.addEventListener('DOMContentLoaded', () => {
    // ==========================================================================
    // CONEXÃO COM O SUPABASE
    // ==========================================================================
    const SUPABASE_URL = 'https://fjcowturzyfxzbzammsh.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_5NlvxkBZSJUuKAwL6Ewj9Q__53Zql1q';
    const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    // ==========================================================================
    // AUTENTICAÇÃO E SEGURANÇA
    // ==========================================================================
    let currentUser = null;
    supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (!session) {
            window.location.href = 'login.html';
        } else {
            currentUser = session.user;
            const userEmailDisplay = document.getElementById('user-email-display');
            const headerUserEmail = document.getElementById('header-user-email');
            
            if (currentUser.email) {
                if (userEmailDisplay) userEmailDisplay.value = currentUser.email;
                if (headerUserEmail) headerUserEmail.textContent = currentUser.email;
            }
        }
    });

    async function logout() {
        const { error } = await supabaseClient.auth.signOut();
        if (error) { 
            console.error('Erro ao fazer logout:', error); 
            showToast('Erro ao sair.', 'error');
        }
    }
    
    async function handleSupabaseQuery(queryPromise) {
        const { data, error, count } = await queryPromise; 

        if (error) {
            const errorMessage = error.message.toLowerCase();
            if (errorMessage.includes('jwt expired') || errorMessage.includes('claim timestamp check failed')) {
                console.error('Sessão expirada detectada. Redirecionando para o login.');
                showToast('Sua sessão expirou. Faça login novamente.', 'error');
                await logout();
                return { data: null, error, count: 0 };
            }
        }

        return { data, error, count };
    }
    
    function showToast(text, type = 'success') {
        let backgroundColor;
        switch(type) {
            case 'error':
                backgroundColor = "linear-gradient(to right, #e74c3c, #c0392b)";
                break;
            case 'info':
                backgroundColor = "linear-gradient(to right, #3498db, #2980b9)";
                break;
            default:
                backgroundColor = "linear-gradient(to right, #2ecc71, #27ae60)";
        }
        
        Toastify({
            text: text, duration: 3000, close: true, gravity: "bottom", position: "right", stopOnFocus: true, 
            style: { background: backgroundColor, borderRadius: "8px" },
        }).showToast();
    }


    // ==========================================================================
    // ESTADO INICIAL E VARIÁVEIS GLOBAIS
    // ==========================================================================
    let initialTeam = [
        { name: 'Silvio', role: 'Instalador' }, { name: 'Adriano', role: 'Instalador' }, { name: 'Francisco', role: 'Instalador' },
        { name: 'José Pedro', role: 'Vendedor' }, { name: 'Danilo Lima', role: 'Vendedor' }, { name: 'Iara Cavalcante', role: 'Vendedor' },
        { name: 'Beatriz', role: 'Designer' }, { name: 'Samuel', role: 'Instalador' }, { name: 'Jorge Estruc', role: 'Instalador' },
        { name: 'Alessandro', role: 'Instalador' }
    ];
    let boardFilters = { priority: null, overdue: false };
    let selectedImageFile = null;
    
    let currentPage = 1;
    let reportsPerPage = 15;
    let totalReports = 0;

    // ==========================================================================
    // ELEMENTOS DO DOM
    // ==========================================================================
    const modal = document.getElementById('add-task-modal');
    const moveChoiceModal = document.getElementById('move-choice-modal');
    const notesModal = document.getElementById('notes-modal');
    const installerModal = document.getElementById('installer-modal');
    const taskForm = document.getElementById('task-form');
    const installerForm = document.getElementById('installer-form');
    const searchInput = document.getElementById('searchInput');
    const navItems = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.main-content > div[id$="-view"]');
    const themeToggleButton = document.getElementById('btn-theme-toggle');
    const addMemberForm = document.getElementById('add-member-form');
    const teamList = document.getElementById('team-list');
    const btnLogout = document.getElementById('btn-logout');
    const btnTvMode = document.getElementById('btn-tv-mode');
    const btnExitTvMode = document.getElementById('btn-exit-tv-mode');
    const btnFilterDelivery = document.getElementById('btn-filter-delivery');
    const summaryActive = document.getElementById('summary-active');
    const summaryUrgent = document.getElementById('summary-urgent');
    const summaryOverdue = document.getElementById('summary-overdue');
    const reportTableBody = document.querySelector('#relatorios-table tbody');
    const reportSearchFilter = document.getElementById('report-search-filter');
    const reportDateFilter = document.getElementById('report-date-filter');
    const reportInstallerFilter = document.getElementById('report-installer-filter');
    const reportVendedorFilter = document.getElementById('report-vendedor-filter');
    const btnPrintReport = document.getElementById('btn-print-report');
    const btnClearFilters = document.getElementById('btn-clear-filters');
    const reportPaginationContainer = document.getElementById('report-pagination');
    const btnPrevPage = document.getElementById('btn-prev-page');
    const btnNextPage = document.getElementById('btn-next-page');
    const reportPageInfo = document.getElementById('report-page-info');
    const notesCardId = document.getElementById('notes-card-id');
    const notesTextarea = document.getElementById('notes-textarea');
    const btnSaveNotes = document.getElementById('btn-save-notes');
    const btnCancelNotes = document.getElementById('btn-cancel-notes');
    const btnAttachImage = document.getElementById('btn-attach-image');
    const imageUploadInput = document.getElementById('image-upload-input');
    const imagePreviewContainer = document.getElementById('image-preview-container');
    const imagePreview = document.getElementById('image-preview');
    const btnRemoveImage = document.getElementById('btn-remove-image');
    const lightboxModal = document.getElementById('image-lightbox-modal');
    const lightboxImage = document.getElementById('lightbox-image');
    const lightboxCloseBtn = document.querySelector('.lightbox-close-btn');

    // ==========================================================================
    // FUNÇÕES DE DADOS (PAINEL KANBAN)
    // ==========================================================================
    async function fetchAndRenderCards() {
        const { data: servicos, error } = await handleSupabaseQuery(
            supabaseClient
                .from('servicos')
                .select('*, criado_por')
                .in('status', ['producao', 'instalacao', 'retirada'])
        );
        if (error && !servicos) { console.error('Erro ao buscar serviços:', error); return; }

        document.querySelectorAll('.cards-container').forEach(c => c.innerHTML = '');
        for (const servico of servicos) {
            const cardData = {
                id: servico.id, servico: servico.servico, cliente: servico.cliente, os: servico.os,
                vendedor: servico.vendedor, entrega: String(servico.entrega), instalador: servico.instalador,
                dueDate: servico.prazo_entrega ? new Date(servico.prazo_entrega + 'T00:00:00').toLocaleDateString('pt-BR') : '',
                priority: servico.prioridade, inicio: new Date(servico.created_at).toLocaleDateString('pt-BR'),
                notes: servico.observacoes || '',
                imageUrl: servico.imagem_url || '',
                criadoPor: servico.criado_por || ''
            };
            const cardElement = createCardElement(cardData);
            const container = document.getElementById(`${servico.status}-cards`);
            if (container) container.appendChild(cardElement);
        }
        updateDashboard();
        updateCardCounts();
        applyBoardFilters();
    }
    
    async function moveCardWithEffect(cardEl, targetColumnEl) {
        if (!cardEl || !targetColumnEl || !targetColumnEl.classList.contains('column')) return;
        const cardId = cardEl.dataset.id;
        const newStatus = targetColumnEl.id.replace('coluna-', '');
        const { error } = await handleSupabaseQuery(
            supabaseClient.from('servicos').update({ status: newStatus, updated_at: new Date() }).eq('id', cardId)
        );
        if (error) { 
            console.error('Erro ao mover o card:', error.message); 
            showToast('Não foi possível mover o card.', 'error');
            return; 
        }
        
        showToast(`Serviço movido para ${newStatus.charAt(0).toUpperCase() + newStatus.slice(1)}.`, 'info');
        fetchAndRenderCards();
        if (newStatus === 'finalizado') {
            loadReports(1);
        }
    }

    // ==========================================================================
    // LÓGICA DE RELATÓRIOS COM PAGINAÇÃO
    // ==========================================================================
    async function loadReports(page = 1) {
        if (!reportTableBody) return;
        reportTableBody.innerHTML = `<tr><td colspan="6">Carregando relatórios...</td></tr>`;

        const from = (page - 1) * reportsPerPage;
        const to = from + reportsPerPage - 1;

        let query = supabaseClient
            .from('servicos')
            .select('*, criado_por', { count: 'exact' })
            .eq('status', 'finalizado');

        const searchTerm = reportSearchFilter.value.toLowerCase();
        if (searchTerm) {
            query = query.or(`servico.ilike.%${searchTerm}%,cliente.ilike.%${searchTerm}%,os.ilike.%${searchTerm}%`);
        }
        const selectedInstaller = reportInstallerFilter.value;
        if (selectedInstaller) {
            query = query.eq('instalador', selectedInstaller);
        }
        const selectedVendedor = reportVendedorFilter.value;
        if (selectedVendedor) {
            query = query.eq('vendedor', selectedVendedor);
        }
        const dateRange = reportDateFilter._flatpickr.selectedDates;
        if (dateRange.length === 2) {
            query = query.gte('updated_at', dateRange[0].toISOString());
            query = query.lte('updated_at', dateRange[1].toISOString());
        }
        
        query = query.order('updated_at', { ascending: false }).range(from, to);

        const { data: servicos, error, count } = await handleSupabaseQuery(query);

        if (error) {
            console.error('Erro ao buscar relatórios:', error);
            reportTableBody.innerHTML = '<tr><td colspan="6">Não foi possível carregar os relatórios.</td></tr>';
            return;
        }

        totalReports = count;
        currentPage = page;
        renderReportTable(servicos);
        renderPaginationControls();
    }

    function renderReportTable(servicos) {
        reportTableBody.innerHTML = '';

        if (!servicos || servicos.length === 0) {
            reportTableBody.innerHTML = '<tr><td colspan="6">Nenhum serviço encontrado com os filtros aplicados.</td></tr>';
            return;
        }

        servicos.forEach(servico => {
            const row = document.createElement('tr');
            const finalizadoEm = servico.updated_at ? new Date(servico.updated_at).toLocaleDateString('pt-BR') : 'N/A';
            row.innerHTML = `
                <td>${servico.os || ''}</td>
                <td>${servico.servico || ''}</td>
                <td>${servico.cliente || ''}</td>
                <td>${servico.vendedor || ''}</td>
                <td>${finalizadoEm}</td>
                <td>${servico.instalador || ''}</td>
            `;
            reportTableBody.appendChild(row);
        });
    }

    function renderPaginationControls() {
        if (!reportPaginationContainer) return;

        if (totalReports === null || totalReports <= 0) {
            reportPaginationContainer.classList.add('hidden');
            return;
        }

        reportPaginationContainer.classList.remove('hidden');
        const totalPages = Math.ceil(totalReports / reportsPerPage);
        
        reportPageInfo.textContent = `Página ${currentPage} de ${totalPages}`;
        btnPrevPage.disabled = currentPage === 1;
        btnNextPage.disabled = currentPage >= totalPages;
    }

    function populateReportFilters() {
        const installers = new Set(initialTeam.filter(m => m.role === 'Instalador').map(m => m.name));
        const vendedores = new Set(initialTeam.filter(m => m.role === 'Vendedor').map(m => m.name));

        reportInstallerFilter.innerHTML = '<option value="">Todos Instaladores</option>';
        installers.forEach(name => {
            reportInstallerFilter.innerHTML += `<option value="${name}">${name}</option>`;
        });

        reportVendedorFilter.innerHTML = '<option value="">Todos Vendedores</option>';
        vendedores.forEach(name => {
            reportVendedorFilter.innerHTML += `<option value="${name}">${name}</option>`;
        });
    }

    // ==========================================================================
    // FUNÇÕES DE RENDERIZAÇÃO E UI (PAINEL KANBAN)
    // ==========================================================================
    function createCardElement(cardData) {
        const card = document.createElement('div');
        card.className = 'card';
        card.draggable = true;
        for (const key in cardData) { card.dataset[key] = cardData[key]; }
        renderCardContent(card);
        addCardEventListeners(card);
        return card;
    }

    function renderCardContent(card) {
        const hasNotes = card.dataset.notes;
        const hasImage = card.dataset.imageUrl;
        const imageIcon = hasImage ? `<button class="btn-view-image" title="Ver Imagem de Referência"><i class="ph-fill ph-image"></i></button>` : '';
        const deliveryIndicator = card.dataset.entrega === 'true' ? `<span class="delivery-indicator"><i class="ph-fill ph-truck"></i> Entrega</span>` : '';
        const priorityIcon = card.dataset.priority === 'urgente' ? `<i class="ph-fill ph-warning-circle priority-icon"></i>` : '';
        const installerName = card.dataset.instalador;
        const installerInfo = (installerName && installerName !== 'null') 
            ? `<span class="installer-info" title="Instalador"><i class="ph-fill ph-user"></i> ${installerName}</span>`
            : `<span class="installer-info" title="Instalador"><i class="ph-fill ph-user"></i></span>`;
        const createdByInfo = card.dataset.criadoPor ? `<div class="created-by">Criado por: ${card.dataset.criadoPor}</div>` : '';
        card.classList.toggle('priority-urgente', card.dataset.priority === 'urgente');
        let dueDateHTML = '';
        if (card.dataset.dueDate && card.dataset.dueDate !== 'Invalid Date' && card.dataset.dueDate.includes('/')) {
            const [day, month, year] = card.dataset.dueDate.split('/');
            const dueDate = new Date(year, month - 1, day);
            if (!isNaN(dueDate.getTime())) {
                const today = new Date(); today.setHours(0, 0, 0, 0);
                const isOverdue = dueDate < today;
                dueDateHTML = `<span class="due-date ${isOverdue ? 'overdue' : ''}" title="Prazo"><i class="ph-fill ph-calendar-check"></i> ${card.dataset.dueDate}</span>`;
            }
        }
        card.innerHTML = `<div class="card-content"><div class="card-header"><h4>${priorityIcon}${card.dataset.servico}</h4></div><div class="card-body"><p><strong>Cliente:</strong> ${card.dataset.cliente}</p><p><strong>OS:</strong> ${card.dataset.os}</p></div><div class="card-meta"><span class="card-date" title="Início"><i class="ph-fill ph-flag"></i> ${card.dataset.inicio}</span>${dueDateHTML}${installerInfo}${deliveryIndicator}</div>${createdByInfo}</div><div class="card-actions"><div class="card-actions-left"><button class="btn-edit" title="Editar"><i class="ph-fill ph-pencil-simple"></i></button><button class="btn-notes ${hasNotes ? 'has-notes' : ''}" title="Observações"><i class="ph-fill ph-note-pencil"></i></button>${imageIcon}</div><div class="card-actions-right"><button class="btn-release" title="Finalizar Serviço"><i class="ph-fill ph-check-circle"></i></button><button class="btn-move-back" title="Voltar Etapa"><i class="ph-fill ph-arrow-circle-left"></i></button><button class="btn-move-forward" title="Avançar Etapa"><i class="ph-fill ph-arrow-circle-right"></i></button></div></div>`;
    }

    function resetImageUploadArea() {
        imageUploadInput.value = '';
        selectedImageFile = null;
        imagePreview.src = '#';
        imagePreviewContainer.classList.add('hidden');
        btnAttachImage.classList.remove('hidden');
    }

    function openEditModal(card) {
        document.getElementById('modal-title').textContent = "Editar Serviço";
        taskForm.reset();
        resetImageUploadArea();
        taskForm['editing-card-id'].value = card.dataset.id;
        taskForm['servico-input'].value = card.dataset.servico;
        taskForm['cliente-input'].value = card.dataset.cliente;
        taskForm['os-input'].value = card.dataset.os;
        taskForm['vendedor-input'].value = card.dataset.vendedor;
        taskForm['due-date-input']._flatpickr.setDate(card.dataset.dueDate, false, "d/m/Y");
        taskForm['priority-input'].value = card.dataset.priority;
        taskForm['entrega-checkbox'].checked = (card.dataset.entrega === 'true');
        taskForm['image-url-current'].value = card.dataset.imageUrl || '';
        if (card.dataset.imageUrl) {
            imagePreview.src = card.dataset.imageUrl;
            imagePreviewContainer.classList.remove('hidden');
            btnAttachImage.classList.add('hidden');
        }
        modal.classList.add('visible');
    }

    function openInstallerModal(card, nextStatus) {
        const installerSelect = document.getElementById('installer-select');
        installerSelect.innerHTML = '<option value="" disabled selected>Selecione...</option>';
        initialTeam.filter(member => member.role === 'Instalador').forEach(installer => {
            const option = document.createElement('option');
            option.value = installer.name;
            option.textContent = installer.name;
            installerSelect.appendChild(option);
        });
        document.getElementById('installer-card-id').value = card.dataset.id;
        document.getElementById('installer-next-status').value = nextStatus;
        installerModal.classList.add('visible');
    }

    function updateCardCounts() { document.querySelectorAll('.column').forEach(c => { c.querySelector('.card-count').textContent = `(${c.querySelectorAll('.card:not(.hidden)').length})`; }); }

    function updateDashboard() {
        let ativos = 0, urgentes = 0, atrasados = 0;
        const today = new Date(); today.setHours(0,0,0,0);
        document.querySelectorAll('#painel-view .card').forEach(card => {
            ativos++;
            if(card.dataset.priority === 'urgente') urgentes++;
            if (card.dataset.dueDate && card.dataset.dueDate.includes('/')) {
                const [day, month, year] = card.dataset.dueDate.split('/');
                const dueDate = new Date(year, month - 1, day);
                if (dueDate < today) atrasados++;
            }
        });
        document.getElementById('stat-ativos').textContent = ativos;
        document.getElementById('stat-urgentes').textContent = urgentes;
        document.getElementById('stat-atrasados').textContent = atrasados;
    }

    function applyTheme(theme) {
        document.body.classList.toggle('dark-mode', theme === 'dark');
        const themeIcon = themeToggleButton.querySelector('i');
        if (theme === 'dark') {
            themeIcon.className = 'ph-fill ph-sun';
            themeToggleButton.title = "Alternar para Tema Claro";
        } else {
            themeIcon.className = 'ph-fill ph-moon';
            themeToggleButton.title = "Alternar para Tema Escuro";
        }
    }
    
    function showView(viewId, activeNavItem) {
        views.forEach(v => v.classList.add('hidden'));
        document.getElementById(viewId).classList.remove('hidden');
        
        if (navItems && activeNavItem) {
            navItems.forEach(i => i.classList.remove('active'));
            activeNavItem.classList.add('active');
        }

        if (viewId === 'relatorios-view') {
            loadReports(1);
        }
    }

    function applyBoardFilters() {
        const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
        const deliveryOnly = btnFilterDelivery ? btnFilterDelivery.classList.contains('active') : false;
        document.querySelectorAll('#painel-view .card').forEach(card => {
            const cardIsUrgent = card.dataset.priority === 'urgente';
            const cardIsOverdue = card.querySelector('.due-date.overdue') !== null;
            const matchesSearch = card.textContent.toLowerCase().includes(searchTerm);
            const matchesDelivery = !deliveryOnly || card.dataset.entrega === 'true';
            const matchesPriority = !boardFilters.priority || (boardFilters.priority === 'urgente' && cardIsUrgent);
            const matchesOverdue = !boardFilters.overdue || cardIsOverdue;
            card.classList.toggle('hidden', !(matchesSearch && matchesDelivery && matchesPriority && matchesOverdue));
        });
        updateCardCounts();
        document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('filter-active'));
        if(boardFilters.priority && summaryUrgent) summaryUrgent.classList.add('filter-active');
        else if(boardFilters.overdue && summaryOverdue) summaryOverdue.classList.add('filter-active');
        else if(summaryActive) summaryActive.classList.add('filter-active');
    }

    // ==========================================================================
    // EVENT LISTENERS
    // ==========================================================================
    function addCardEventListeners(card) {
        const btnMoveForward = card.querySelector('.btn-move-forward');
        const btnMoveBack = card.querySelector('.btn-move-back');
        card.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', e.target.dataset.id); setTimeout(() => e.target.classList.add('dragging'), 0); });
        card.addEventListener('dragend', (e) => e.target.classList.remove('dragging'));
        const btnEdit = card.querySelector('.btn-edit');
        if(btnEdit) btnEdit.addEventListener('click', () => openEditModal(card));
        if (btnMoveForward) {
            btnMoveForward.addEventListener('click', function() {
                if (this.disabled) return;
                const currentColumnOnClick = card.closest('.column');
                if (currentColumnOnClick && currentColumnOnClick.id === 'coluna-producao') {
                    document.getElementById('card-to-move-id').value = card.dataset.id;
                    moveChoiceModal.classList.add('visible');
                } else if (currentColumnOnClick && (currentColumnOnClick.id === 'coluna-instalacao' || currentColumnOnClick.id === 'coluna-retirada')) {
                    openInstallerModal(card, 'finalizado');
                }
            });
        }
        if(btnMoveBack) {
            const initialColumn = card.closest('.column');
            if (initialColumn && initialColumn.id === 'coluna-producao') btnMoveBack.disabled = true;
            btnMoveBack.addEventListener('click', function() {
                if (this.disabled) return;
                moveCardWithEffect(card, document.getElementById('coluna-producao'));
            });
        }
        const btnRelease = card.querySelector('.btn-release');
        if(btnRelease) btnRelease.addEventListener('click', () => openInstallerModal(card, 'finalizado'));
        const btnNotes = card.querySelector('.btn-notes');
        if(btnNotes) btnNotes.addEventListener('click', () => {
            notesCardId.value = card.dataset.id;
            notesTextarea.value = card.dataset.notes || '';
            notesModal.classList.add('visible');
        });
        const btnViewImage = card.querySelector('.btn-view-image');
        if (btnViewImage) {
            btnViewImage.addEventListener('click', () => {
                lightboxImage.src = card.dataset.imageUrl;
                lightboxModal.classList.remove('hidden');
            });
        }
    }

    function setupModalListeners() {
        const btnAddTask = document.getElementById('btn-add-task');
        if (btnAddTask) {
            btnAddTask.addEventListener('click', function() {
                taskForm.reset();
                resetImageUploadArea();
                taskForm['editing-card-id'].value = ''; 
                document.getElementById('modal-title').textContent = "Adicionar Novo Serviço";
                modal.classList.add('visible');
            });
        }

        const btnCancelar = document.getElementById('btn-cancelar');
        if (btnCancelar) btnCancelar.addEventListener('click', () => modal.classList.remove('visible'));
        
        if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('visible'); });
        if (moveChoiceModal) moveChoiceModal.addEventListener('click', (e) => { if (e.target === moveChoiceModal) moveChoiceModal.classList.remove('visible'); });
        
        const btnChoiceInstalacao = document.getElementById('btn-choice-instalacao');
        if (btnChoiceInstalacao) {
            btnChoiceInstalacao.addEventListener('click', () => { 
                const cardId = document.getElementById('card-to-move-id').value;
                const card = document.querySelector(`.card[data-id='${cardId}']`);
                if (card) {
                    moveChoiceModal.classList.remove('visible');
                    openInstallerModal(card, 'instalacao');
                }
            });
        }
        
        const btnChoiceRetirada = document.getElementById('btn-choice-retirada');
        if (btnChoiceRetirada) {
            btnChoiceRetirada.addEventListener('click', () => { 
                const cardId = document.getElementById('card-to-move-id').value;
                const card = document.querySelector(`.card[data-id='${cardId}']`);
                if (card) {
                    moveCardWithEffect(card, document.getElementById('coluna-retirada'));
                    moveChoiceModal.classList.remove('visible');
                }
            });
        }
        if (notesModal) notesModal.addEventListener('click', e => { if(e.target === notesModal) notesModal.classList.remove('visible') });
        if (btnCancelNotes) btnCancelNotes.addEventListener('click', () => notesModal.classList.remove('visible'));
        
        if (installerModal) installerModal.addEventListener('click', e => { if(e.target === installerModal) installerModal.classList.remove('visible') });
        
        btnAttachImage.addEventListener('click', () => imageUploadInput.click());
        imageUploadInput.addEventListener('change', (event) => {
            if (event.target.files && event.target.files[0]) {
                const file = event.target.files[0];
                selectedImageFile = file;
                const reader = new FileReader();
                reader.onload = (e) => {
                    imagePreview.src = e.target.result;
                    imagePreviewContainer.classList.remove('hidden');
                    btnAttachImage.classList.add('hidden');
                };
                reader.readAsDataURL(file);
            }
        });
        btnRemoveImage.addEventListener('click', () => {
            resetImageUploadArea();
            taskForm['image-url-current'].value = '';
        });
        lightboxCloseBtn.addEventListener('click', () => lightboxModal.classList.add('hidden'));
        lightboxModal.addEventListener('click', (e) => {
            if (e.target === lightboxModal) {
                lightboxModal.classList.add('hidden');
            }
        });
    }

    function toggleTvMode() {
        document.body.classList.toggle('tv-mode-active');
        const isActive = document.body.classList.contains('tv-mode-active');
        if (isActive && !document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {
                console.error(`Erro ao tentar entrar em tela cheia: ${err.message} (${err.name})`);
            });
        } else if (!isActive && document.fullscreenElement) {
            document.exitFullscreen();
        }
    }

    function setupPrimaryEventListeners() {
        document.getElementById('nav-painel')?.addEventListener('click', () => showView('painel-view', document.getElementById('nav-painel')));
        document.getElementById('nav-relatorios')?.addEventListener('click', () => showView('relatorios-view', document.getElementById('nav-relatorios')));
        document.getElementById('nav-configuracoes')?.addEventListener('click', () => showView('configuracoes-view', document.getElementById('nav-configuracoes')));
        
        btnFilterDelivery?.addEventListener('click', () => { btnFilterDelivery.classList.toggle('active'); applyBoardFilters(); });
        searchInput?.addEventListener('input', applyBoardFilters);
        
        themeToggleButton?.addEventListener('click', function() {
            const isDarkMode = document.body.classList.toggle('dark-mode');
            const newTheme = isDarkMode ? 'dark' : 'light';
            localStorage.setItem('theme', newTheme);
            applyTheme(newTheme);
        });

        btnTvMode?.addEventListener('click', toggleTvMode);
        btnExitTvMode?.addEventListener('click', toggleTvMode);
        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement) {
                document.body.classList.remove('tv-mode-active');
            }
        });
        
        reportSearchFilter?.addEventListener('input', () => loadReports(1));
        if (reportDateFilter?._flatpickr) reportDateFilter._flatpickr.config.onChange.push(() => loadReports(1));
        reportInstallerFilter?.addEventListener('change', () => loadReports(1));
        reportVendedorFilter?.addEventListener('change', () => loadReports(1));
        
        btnClearFilters?.addEventListener('click', () => {
            reportSearchFilter.value = '';
            reportDateFilter._flatpickr.clear();
            reportInstallerFilter.value = '';
            reportVendedorFilter.value = '';
            loadReports(1);
        });

        btnPrevPage?.addEventListener('click', () => { if (currentPage > 1) loadReports(currentPage - 1); });
        btnNextPage?.addEventListener('click', () => loadReports(currentPage + 1));

        summaryActive?.addEventListener('click', () => { boardFilters.priority = null; boardFilters.overdue = false; applyBoardFilters(); });
        summaryUrgent?.addEventListener('click', () => { boardFilters.priority = 'urgente'; boardFilters.overdue = false; applyBoardFilters(); });
        summaryOverdue?.addEventListener('click', () => { boardFilters.priority = null; boardFilters.overdue = true; applyBoardFilters(); });

        addMemberForm?.addEventListener('submit', (e) => { e.preventDefault(); addTeamMember(addMemberForm['new-member-name'].value, addMemberForm['new-member-role'].value); addMemberForm.reset(); });
        btnLogout?.addEventListener('click', (e) => { e.preventDefault(); logout(); });
    }

    taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const confirmButton = taskForm.querySelector('.btn-confirm');
        confirmButton.disabled = true;
        confirmButton.textContent = 'Salvando...';
        const editingCardId = taskForm['editing-card-id'].value;
        const currentImageUrl = taskForm['image-url-current'].value;
        let finalImageUrl = currentImageUrl;
        if (selectedImageFile) {
            const fileName = `${currentUser.id}/${Date.now()}-${selectedImageFile.name}`;
            const { error: uploadError } = await supabaseClient.storage.from('referencias_servicos').upload(fileName, selectedImageFile);
            if (uploadError) {
                console.error("Erro no upload da imagem:", uploadError);
                showToast(`Erro no upload: ${uploadError.message}`, 'error');
                confirmButton.disabled = false;
                confirmButton.textContent = 'Salvar';
                return;
            }
            const { data: urlData } = supabaseClient.storage.from('referencias_servicos').getPublicUrl(fileName);
            finalImageUrl = urlData.publicUrl;
        } else if (currentImageUrl && taskForm['image-url-current'].value === '') { 
            finalImageUrl = null;
        }
        const servicoData = {
            servico: taskForm['servico-input'].value,
            cliente: taskForm['cliente-input'].value,
            os: taskForm['os-input'].value,
            vendedor: taskForm['vendedor-input'].value,
            prazo_entrega: taskForm['due-date-input'].value ? taskForm['due-date-input']._flatpickr.selectedDates[0].toISOString().split('T')[0] : null,
            prioridade: taskForm['priority-input'].value,
            entrega: taskForm['entrega-checkbox'].checked,
            imagem_url: finalImageUrl,
            updated_at: new Date()
        };
        let error;
        if (editingCardId) {
            const { error: updateError } = await handleSupabaseQuery(supabaseClient.from('servicos').update(servicoData).eq('id', editingCardId));
            error = updateError;
        } else {
            const servicoPayload = { ...servicoData, status: 'producao', criado_por: currentUser.email };
            const { error: insertError } = await handleSupabaseQuery(supabaseClient.from('servicos').insert([servicoPayload]));
            error = insertError;
        }
        if (error) {
            console.error('Erro ao salvar o serviço:', error.message);
            showToast('Não foi possível salvar o serviço.', 'error');
        } else {
            modal.classList.remove('visible');
            showToast(editingCardId ? 'Serviço atualizado com sucesso!' : 'Serviço criado com sucesso!');
            fetchAndRenderCards();
        }
        confirmButton.disabled = false;
        confirmButton.textContent = 'Salvar';
        resetImageUploadArea();
    });

    btnSaveNotes.addEventListener('click', async () => {
        const cardId = notesCardId.value;
        const newNotes = notesTextarea.value;
        const { error } = await handleSupabaseQuery(
            supabaseClient.from('servicos').update({ observacoes: newNotes }).eq('id', cardId)
        );
        if (error) {
            console.error('Erro ao salvar observações:', error.message);
            showToast('Não foi possível salvar as observações.', 'error');
        } else {
            showToast('Observações salvas com sucesso!');
            notesModal.classList.remove('visible');
            const cardElement = document.querySelector(`.card[data-id='${cardId}']`);
            if (cardElement) {
                cardElement.dataset.notes = newNotes;
                cardElement.querySelector('.btn-notes').classList.toggle('has-notes', newNotes.trim() !== '');
            }
        }
    });

    function setupDragAndDropListeners() {
        document.querySelectorAll('.cards-container').forEach(container => {
            container.addEventListener('dragover', e => { e.preventDefault(); e.currentTarget.classList.add('drag-over'); });
            container.addEventListener('dragleave', e => e.currentTarget.classList.remove('drag-over'));
            container.addEventListener('drop', (e) => {
                e.preventDefault(); e.currentTarget.classList.remove('drag-over');
                const cardId = e.dataTransfer.getData('text/plain');
                const card = document.querySelector(`.card[data-id='${cardId}']`);
                const targetColumnEl = e.currentTarget.closest('.column');
                if (card && card.closest('.column') !== targetColumnEl) {
                    if (targetColumnEl.id === 'coluna-finalizado') openInstallerModal(card, 'finalizado');
                    else moveCardWithEffect(card, targetColumnEl);
                }
            });
        });
    }

    if (installerForm) {
        installerForm.addEventListener('submit', async function(e) { 
            e.preventDefault();
            const cardId = document.getElementById('installer-card-id').value;
            const installerName = document.getElementById('installer-select').value;
            const nextStatus = document.getElementById('installer-next-status').value;
            if (installerName && cardId && nextStatus) {
                const { error } = await handleSupabaseQuery(supabaseClient.from('servicos').update({ instalador: installerName, status: nextStatus, updated_at: new Date() }).eq('id', cardId));
                if(error) { 
                    console.error('Erro ao atualizar serviço com instalador:', error.message); 
                    showToast('Não foi possível atualizar o serviço.', 'error');
                    return; 
                }
                showToast(`Responsável ${installerName} definido.`, 'info');
                fetchAndRenderCards();
                if (nextStatus === 'finalizado') {
                    loadReports(1);
                }
                installerModal.classList.remove('visible');
            } else { 
                if (!installerName) showToast("Por favor, selecione um instalador.", 'error');
            }
        });
    }
    
    function addTeamMember(name, role) { 
        if (!teamList) return;
        const li = document.createElement('li'); 
        li.innerHTML = `<div class="team-member-info"><span>${name}</span><small>${role}</small></div><button class="btn-remove-member"><i class="ph-fill ph-trash"></i></button>`; 
        teamList.appendChild(li); 
        const removeButton = li.querySelector('.btn-remove-member');
        if(removeButton) removeButton.addEventListener('click', () => li.remove()); 
    }
    
    // ==========================================================================
    // INICIALIZAÇÃO
    // ==========================================================================
    async function initialize() {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session) { return; }
        currentUser = session.user;
        if (typeof flatpickr === 'function') {
            flatpickr("#due-date-input", { dateFormat: "d/m/Y", locale: "pt" });
            flatpickr("#report-date-filter", { mode: "range", dateFormat: "d/m/Y", locale: "pt" });
        }
        const savedTheme = localStorage.getItem('theme') || 'light';
        applyTheme(savedTheme);
        setupModalListeners();
        setupPrimaryEventListeners();
        setupDragAndDropListeners();
        if (teamList) {
            teamList.innerHTML = '';
            initialTeam.forEach(m => addTeamMember(m.name, m.role));
        }
        populateReportFilters();
        fetchAndRenderCards();
    }

    initialize();
});