document.addEventListener('DOMContentLoaded', () => {
    // ==========================================================================
    // CONEXÃO COM O SUPABASE
    // ==========================================================================
    const SUPABASE_URL = 'https://fjcowturzyfxzbzammsh.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_5NlvxkBZSJUuKAwL6Ewj9Q__53Zql1q';
    const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    // ==========================================================================
    // ELEMENTOS DO DOM
    // ==========================================================================
    const loginView = document.getElementById('login-view');
    const resetPasswordView = document.getElementById('reset-password-view');
    const confirmationView = document.getElementById('confirmation-view');
    const signupView = document.getElementById('signup-view');
    const signupConfirmationView = document.getElementById('signup-confirmation-view');
    
    const loginForm = document.getElementById('login-form');
    const resetPasswordForm = document.getElementById('reset-password-form');
    const signupForm = document.getElementById('signup-form');
    
    const forgotPasswordLink = document.getElementById('forgot-password-link');
    const createAccountLink = document.getElementById('create-account-link');
    const backToLoginLink = document.getElementById('back-to-login-link');
    const backToLoginLink2 = document.getElementById('back-to-login-link-2');
    const backToLoginLink3 = document.getElementById('back-to-login-link-3');
    const backToLoginLink4 = document.getElementById('back-to-login-link-4');

    // ==========================================================================
    // FUNÇÕES DE NAVEGAÇÃO ENTRE TELAS
    // ==========================================================================
    function showView(view) {
        loginView.classList.add('hidden');
        resetPasswordView.classList.add('hidden');
        confirmationView.classList.add('hidden');
        signupView.classList.add('hidden');
        signupConfirmationView.classList.add('hidden');
        view.classList.remove('hidden');
    }

    forgotPasswordLink.addEventListener('click', (e) => {
        e.preventDefault();
        showView(resetPasswordView);
    });

    createAccountLink.addEventListener('click', (e) => {
        e.preventDefault();
        showView(signupView);
    });

    backToLoginLink.addEventListener('click', (e) => {
        e.preventDefault();
        showView(loginView);
    });
    
    backToLoginLink2.addEventListener('click', (e) => {
        e.preventDefault();
        showView(loginView);
    });

    backToLoginLink3.addEventListener('click', (e) => {
        e.preventDefault();
        showView(loginView);
    });

    backToLoginLink4.addEventListener('click', (e) => {
        e.preventDefault();
        showView(loginView);
    });

    // ==========================================================================
    // LÓGICA DE LOGIN
    // ==========================================================================
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const emailInput = document.getElementById('email');
        const passwordInput = document.getElementById('password');
        const errorMessage = document.getElementById('error-message');
        const loginButton = document.getElementById('btn-login');

        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();
        
        loginButton.disabled = true;
        loginButton.textContent = 'Entrando...';
        errorMessage.textContent = '';

        try {
            const { data, error } = await supabaseClient.auth.signInWithPassword({
                email: email,
                password: password,
            });

            if (error) {
                console.error('Erro de login:', error.message);
                if (error.message.includes("Email not confirmed")) {
                    errorMessage.textContent = 'Por favor, confirme seu e-mail para entrar.';
                } else {
                    errorMessage.textContent = 'Email ou senha inválidos. Tente novamente.';
                }
                throw new Error(error.message);
            }

            if (data.session) {
                window.location.href = 'index.html';
            }

        } catch (error) {
            loginButton.disabled = false;
            loginButton.textContent = 'Entrar';
        }
    });

    // ==========================================================================
    // LÓGICA DE RECUPERAÇÃO DE SENHA
    // ==========================================================================
    resetPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const resetEmailInput = document.getElementById('reset-email');
        const resetEmail = resetEmailInput.value.trim();
        const resetButton = document.getElementById('btn-reset');

        resetButton.disabled = true;
        resetButton.textContent = 'Enviando...';

        const { error } = await supabaseClient.auth.resetPasswordForEmail(resetEmail, {
            redirectTo: window.location.origin,
        });

        if (error) {
            console.error('Erro ao resetar senha:', error.message);
        }
        
        showView(confirmationView);
        
        setTimeout(() => {
            resetButton.disabled = false;
            resetButton.textContent = 'Enviar Link de Recuperação';
        }, 5000);
    });

    // ==========================================================================
    // LÓGICA DE CRIAR CONTA (SIGN UP)
    // ==========================================================================
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const emailInput = document.getElementById('signup-email');
        const passwordInput = document.getElementById('signup-password');
        const confirmPasswordInput = document.getElementById('confirm-password');
        const errorMessage = document.getElementById('signup-error-message');
        const signupButton = document.getElementById('btn-signup');

        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();
        const confirmPassword = confirmPasswordInput.value.trim();

        signupButton.disabled = true;
        signupButton.textContent = 'Criando...';
        errorMessage.textContent = '';

        if (password !== confirmPassword) {
            errorMessage.textContent = 'As senhas não coincidem.';
            signupButton.disabled = false;
            signupButton.textContent = 'Criar Conta';
            return;
        }

        const { data, error } = await supabaseClient.auth.signUp({
            email: email,
            password: password,
        });

        if (error) {
            console.error('Erro ao criar conta:', error.message);
            errorMessage.textContent = 'Não foi possível criar a conta. O e-mail pode já estar em uso ou a senha é muito fraca.';
            signupButton.disabled = false;
            signupButton.textContent = 'Criar Conta';
        } else {
            showView(signupConfirmationView);
        }
    });


    // ==========================================================================
    // VERIFICAÇÃO DE SESSÃO INICIAL
    // ==========================================================================
    const checkSession = async () => {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if(session) {
            window.location.href = 'index.html';
        }
    };

    checkSession();
});