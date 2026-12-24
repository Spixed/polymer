const container = document.getElementById('artalk');
const { server, site, pageKey, pageTitle, locale } = container.dataset;
const root = document.documentElement;
const isDark = () => root.dataset.theme === 'dark';
const comments = Artalk.init({ el: container, server, site, pageKey, pageTitle, locale, darkMode: isDark() });

const syncTheme = () => comments.setDarkMode(isDark());
comments.on('mounted', syncTheme);
new MutationObserver(syncTheme).observe(root, { attributeFilter: ['data-theme'] });

// The fixed footer toggles share the editor toolbar's space on small screens.
const controls = document.querySelector('.footer-controls');
if (controls) {
    new IntersectionObserver(([entry]) => {
        controls.classList.toggle('artalk-in-view', entry.isIntersecting);
    }).observe(container);
}

// Artalk 2.11 renders its methods asynchronously. Keep the plugin's own controls
// and OAuth handlers when moving the social providers below the email form.
function showEmailFirst(dialog) {
    const view = dialog?.querySelector('.atk-view-wrap');
    if (!view) return;
    dialog.classList.add('polymer-login');
    const social = document.createElement('div');
    social.className = 'artalk-social';

    const update = () => {
        const email = view.querySelector('[data-method="email"]');
        if (email) {
            const methods = view.querySelectorAll('[data-method]:not([data-method="email"], [data-method="skip"])');
            email.click();
            for (const method of methods) {
                const name = method.textContent.trim() || method.dataset.method;
                method.title = name;
                method.setAttribute('aria-label', name);
                const icon = method.querySelector('.atk-method-icon');
                if (!icon?.style.backgroundImage || icon.style.backgroundImage === 'url("")') {
                    method.textContent = name.slice(0, 2);
                }
                method.role = 'button';
                method.tabIndex = 0;
                method.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        method.click();
                    }
                });
            }
            social.replaceChildren(...methods);
        }
        const form = view.querySelector('.atk-login-page');
        if (!form || form.contains(social)) return;
        form.append(social);
        form.querySelector('input[type="email"]')?.focus();
    };
    new MutationObserver(update).observe(view, { childList: true, subtree: true });
    update();
}

comments.on('mounted', async () => {
    // The auth plugin installs its dialog as the submit hook.
    const ctx = comments.ctx;
    const { beforeSubmit, sendBtn } = comments.getConf();
    if (!window.ArtalkPlugins?.ArtalkAuthPlugin || !beforeSubmit) return;

    let providers;
    try {
        const { data } = await ctx.getApi().conf.getSocialLoginProviders();
        providers = data.providers;
    } catch (error) {
        console.warn('Unable to load Artalk login methods', error);
        return;
    }
    if (ctx.isDestroyed() || !providers?.some(method => method.name === 'skip')) return;

    const editor = ctx.inject('editor');
    const { $header, $submitBtn } = editor.getUI();
    const label = sendBtn || (locale.startsWith('zh') ? '评论' : 'Comment');
    // Use the same guest submission path as the plugin's “Skip” action.
    comments.update({ beforeSubmit: undefined, sendBtn: label });

    const login = document.createElement('button');
    login.type = 'button';
    login.className = 'artalk-login';
    login.textContent = ctx.$t('signIn');
    login.setAttribute('aria-haspopup', 'dialog');
    login.addEventListener('click', () => {
        beforeSubmit(editor, () => {});
        const layers = ctx.inject('layers').getEl();
        showEmailFirst(layers.querySelector('[data-layer-name="login"]:last-child .atk-auth-plugin-dialog'));
    });
    if (providers.some(method => method.name !== 'skip')) $submitBtn.before(login);

    const syncUser = () => {
        const signedIn = Boolean(ctx.getUser().getData().token);
        login.hidden = signedIn;
        if (editor.getState() === 'edit') return;
        $header.style.display = signedIn ? 'none' : '';
        $submitBtn.textContent = label;
    };
    comments.on('user-changed', syncUser);
    syncUser();
});
