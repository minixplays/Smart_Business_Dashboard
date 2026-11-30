/**
 * assets/iam.js
 * Universal Client-Side Identity & Access Management Gateway
 * Enforces session verification, route guarding, dynamic sidebar filtering, and user profile sync.
 */
(function () {
    'use strict';

    const SESSION_TOKEN_KEY = 'smart_dash_session_token';
    const ACTIVE_USER_KEY = 'smart_dash_active_user';
    const PERMISSIONS_KEY = 'smart_dash_permissions';

    const WEB_USERS_KEY = 'smart_dash_web_users';
    const WEB_ROLES_KEY = 'smart_dash_web_roles';
    const WEB_SESSIONS_KEY = 'smart_dash_web_sessions';

    // Map page filenames to app_id keys in apps_registry
    const PAGE_APP_MAP = {
        'index.html': 'dashboard',
        'quotationMaker.html': 'quotation',
        'gcMaker.html': 'global-count',
        'dsrMaker.html': 'dsrmaker',
        'knockoffMaker.html': 'knockoff',
        'unconfirmedStock.html': 'unconfirmed',
        'poMaker.html': 'poMaker',
        'Tailoring_Tracker.html': 'tailoring',
        'size_stocks.html': 'size-stocks',
        'allocate.html': 'allocation',
        'smartNotes.html': 'smartNotes',
        'calendar.html': 'calendar',
        'reports.html': 'reports',
        'Pending_PO.html': 'Pending_PO',
        'target.html': 'target',
        'notifications.html': 'notifications',
        'SmartSheet.html': 'smartSheet'
    };

    const DEFAULT_APPS = [
        { appId: 'dashboard', displayName: 'Dashboard Overview', entryFile: 'index.html', category: 'core' },
        { appId: 'tools', displayName: 'Tools Directory', entryFile: 'index.html?panel=tools', category: 'core' },
        { appId: 'smartNotes', displayName: 'Smart Notes', entryFile: 'smartNotes.html', category: 'productivity' },
        { appId: 'allocation', displayName: 'Stock Allocation', entryFile: 'allocate.html', category: 'inventory' },
        { appId: 'reports', displayName: 'Reports & Data Sync', entryFile: 'reports.html', category: 'analytics' },
        { appId: 'Pending_PO', displayName: 'Pending Purchase Orders', entryFile: 'Pending_PO.html', category: 'procurement' },
        { appId: 'calendar', displayName: 'Calendar & Schedule', entryFile: 'calendar.html', category: 'productivity' },
        { appId: 'target', displayName: 'Daily Sales Target', entryFile: 'target.html', category: 'sales' },
        { appId: 'smartSheet', displayName: 'SmartSheet Analytics', entryFile: 'SmartSheet.html', category: 'analytics' },
        { appId: 'quotation', displayName: 'Quotation Maker', entryFile: 'quotationMaker.html', category: 'sales' },
        { appId: 'global-count', displayName: 'Global Stock Count', entryFile: 'gcMaker.html', category: 'inventory' },
        { appId: 'dsrmaker', displayName: 'Daily Sales Report (DSR)', entryFile: 'dsrMaker.html', category: 'sales' },
        { appId: 'knockoff', displayName: 'Knockoff Maker', entryFile: 'knockoffMaker.html', category: 'finance' },
        { appId: 'unconfirmed', displayName: 'Unconfirmed Stock', entryFile: 'unconfirmedStock.html', category: 'inventory' },
        { appId: 'poMaker', displayName: 'PO / DO Lookup', entryFile: 'poMaker.html', category: 'procurement' },
        { appId: 'tailoring', displayName: 'Tailoring Tracker', entryFile: 'Tailoring_Tracker.html', category: 'operations' },
        { appId: 'size-stocks', displayName: 'Size Stock Matrix', entryFile: 'size_stocks.html', category: 'inventory' },
        { appId: 'notifications', displayName: 'Notification Center', entryFile: 'notifications.html', category: 'core' },
        { appId: 'iam_console', displayName: 'Access & Role Management', entryFile: 'index.html?panel=iam', category: 'admin', isAdminOnly: true }
    ];

    function initWebStorage() {
        if (!localStorage.getItem(WEB_ROLES_KEY)) {
            const initialRoles = [
                {
                    id: 1,
                    role_key: 'super_admin',
                    role_name: 'Super Administrator',
                    description: 'Full unrestricted control over all apps, user accounts, and system permissions.',
                    is_system_role: 1,
                    permissions: DEFAULT_APPS.reduce((acc, app) => {
                        acc[app.appId] = { canAccess: true, canExport: true, canEdit: true };
                        return acc;
                    }, {})
                },
                {
                    id: 2,
                    role_key: 'branch_manager',
                    role_name: 'Branch Manager',
                    description: 'Operational manager access to sales, reports, allocations, and stock.',
                    is_system_role: 0,
                    permissions: DEFAULT_APPS.reduce((acc, app) => {
                        acc[app.appId] = { canAccess: app.appId !== 'iam_console', canExport: true, canEdit: true };
                        return acc;
                    }, {})
                },
                {
                    id: 3,
                    role_key: 'store_staff',
                    role_name: 'Store Staff',
                    description: 'Standard sales associate with limited access to customer quotations and daily targets.',
                    is_system_role: 0,
                    permissions: DEFAULT_APPS.reduce((acc, app) => {
                        const can = ['dashboard', 'tools', 'quotation', 'target', 'smartNotes'].includes(app.appId);
                        acc[app.appId] = { canAccess: can, canExport: can, canEdit: can };
                        return acc;
                    }, {})
                }
            ];
            localStorage.setItem(WEB_ROLES_KEY, JSON.stringify(initialRoles));
        }

        if (!localStorage.getItem(WEB_USERS_KEY)) {
            const initialUsers = [
                {
                    id: 1,
                    username: 'admin',
                    full_name: 'Administrator',
                    email: 'admin@smartdashboard.local',
                    password: 'Admin@12345',
                    role_id: 1,
                    role_key: 'super_admin',
                    role_name: 'Super Administrator',
                    is_active: 1,
                    must_change_password: 0,
                    last_login_at: null,
                    created_at: new Date().toISOString()
                }
            ];
            localStorage.setItem(WEB_USERS_KEY, JSON.stringify(initialUsers));
        }

        if (!localStorage.getItem(WEB_SESSIONS_KEY)) {
            localStorage.setItem(WEB_SESSIONS_KEY, JSON.stringify({}));
        }
    }

    /**
     * Web Client-Side IAM Engine (Polyfills desktopAPI when running in browser)
     */
    const WebIAM = {
        isElectron: false,

        async login(usernameOrEmail, password) {
            initWebStorage();
            if (!usernameOrEmail || !password) {
                return { success: false, message: 'Username and password are required' };
            }

            const cleanId = String(usernameOrEmail).trim().toLowerCase();
            const users = JSON.parse(localStorage.getItem(WEB_USERS_KEY) || '[]');
            const user = users.find(u => 
                (u.username && u.username.toLowerCase() === cleanId) || 
                (u.email && u.email.toLowerCase() === cleanId)
            );

            if (!user || !user.is_active) {
                return { success: false, message: 'Invalid credentials or inactive account' };
            }

            if (user.password !== password) {
                return { success: false, message: 'Invalid credentials' };
            }

            // Generate session token
            const sessionToken = 'web_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
            const sessions = JSON.parse(localStorage.getItem(WEB_SESSIONS_KEY) || '{}');
            const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

            sessions[sessionToken] = {
                userId: user.id,
                expiresAt: expiresAt
            };
            localStorage.setItem(WEB_SESSIONS_KEY, JSON.stringify(sessions));

            // Update user last login
            user.last_login_at = new Date().toISOString();
            localStorage.setItem(WEB_USERS_KEY, JSON.stringify(users));

            // Get permissions
            const roles = JSON.parse(localStorage.getItem(WEB_ROLES_KEY) || '[]');
            const role = roles.find(r => r.id === user.role_id) || roles[0];
            const permissions = (role && role.permissions) ? role.permissions : {};

            return {
                success: true,
                sessionToken: sessionToken,
                user: {
                    id: user.id,
                    username: user.username,
                    fullName: user.full_name,
                    email: user.email,
                    roleKey: user.role_key || (role ? role.role_key : 'super_admin'),
                    roleName: user.role_name || (role ? role.role_name : 'Super Administrator'),
                    mustChangePassword: !!user.must_change_password
                },
                permissions: permissions
            };
        },

        async validateSession(sessionToken) {
            if (!sessionToken) return null;
            initWebStorage();

            const sessions = JSON.parse(localStorage.getItem(WEB_SESSIONS_KEY) || '{}');
            const session = sessions[sessionToken];
            if (!session || new Date(session.expiresAt) <= new Date()) {
                // If token exists in localStorage as saved active session, keep it valid
                const cachedUser = JSON.parse(localStorage.getItem(ACTIVE_USER_KEY) || 'null');
                const cachedPerms = JSON.parse(localStorage.getItem(PERMISSIONS_KEY) || 'null');
                if (cachedUser) {
                    return { user: cachedUser, permissions: cachedPerms };
                }
                return null;
            }

            const users = JSON.parse(localStorage.getItem(WEB_USERS_KEY) || '[]');
            const user = users.find(u => u.id === session.userId && u.is_active);
            if (!user) return null;

            const roles = JSON.parse(localStorage.getItem(WEB_ROLES_KEY) || '[]');
            const role = roles.find(r => r.id === user.role_id) || roles[0];
            const permissions = (role && role.permissions) ? role.permissions : {};

            return {
                user: {
                    id: user.id,
                    username: user.username,
                    fullName: user.full_name,
                    email: user.email,
                    roleKey: user.role_key || (role ? role.role_key : 'super_admin'),
                    roleName: user.role_name || (role ? role.role_name : 'Super Administrator'),
                    mustChangePassword: !!user.must_change_password
                },
                permissions: permissions
            };
        },

        async logout(sessionToken) {
            initWebStorage();
            if (sessionToken) {
                const sessions = JSON.parse(localStorage.getItem(WEB_SESSIONS_KEY) || '{}');
                delete sessions[sessionToken];
                localStorage.setItem(WEB_SESSIONS_KEY, JSON.stringify(sessions));
            }
            return { success: true };
        },

        async getUsers() {
            initWebStorage();
            const users = JSON.parse(localStorage.getItem(WEB_USERS_KEY) || '[]');
            return users.map(u => ({
                id: u.id,
                username: u.username,
                full_name: u.full_name,
                email: u.email,
                role_id: u.role_id,
                role_key: u.role_key,
                role_name: u.role_name,
                is_active: u.is_active,
                last_login_at: u.last_login_at,
                created_at: u.created_at
            }));
        },

        async createUser(token, userData) {
            initWebStorage();
            const users = JSON.parse(localStorage.getItem(WEB_USERS_KEY) || '[]');
            const roles = JSON.parse(localStorage.getItem(WEB_ROLES_KEY) || '[]');
            const role = roles.find(r => r.id === parseInt(userData.roleId, 10)) || roles[0];

            if (users.some(u => u.username.toLowerCase() === userData.username.trim().toLowerCase())) {
                return { success: false, message: 'Username already exists' };
            }

            const newUser = {
                id: users.length ? Math.max(...users.map(u => u.id)) + 1 : 1,
                username: userData.username.trim(),
                full_name: userData.fullName.trim(),
                email: (userData.email || '').trim(),
                password: userData.password || 'User@12345',
                role_id: role ? role.id : 1,
                role_key: role ? role.role_key : 'store_staff',
                role_name: role ? role.role_name : 'Store Staff',
                is_active: 1,
                must_change_password: 0,
                last_login_at: null,
                created_at: new Date().toISOString()
            };

            users.push(newUser);
            localStorage.setItem(WEB_USERS_KEY, JSON.stringify(users));
            return { success: true, user: newUser };
        },

        async getRoles() {
            initWebStorage();
            const roles = JSON.parse(localStorage.getItem(WEB_ROLES_KEY) || '[]');
            return {
                roles: roles.map(r => ({
                    id: r.id,
                    role_key: r.role_key,
                    role_name: r.role_name,
                    description: r.description,
                    is_system_role: r.is_system_role,
                    permissions: r.permissions || {}
                })),
                apps: DEFAULT_APPS
            };
        },

        async saveRole(token, roleData) {
            initWebStorage();
            const roles = JSON.parse(localStorage.getItem(WEB_ROLES_KEY) || '[]');
            const existing = roles.find(r => r.id === roleData.roleId || r.role_key === roleData.roleKey);
            if (existing) {
                if (roleData.roleName) existing.role_name = roleData.roleName;
                if (roleData.description) existing.description = roleData.description;
                if (roleData.permissions) existing.permissions = { ...existing.permissions, ...roleData.permissions };
            } else {
                roles.push({
                    id: roles.length ? Math.max(...roles.map(r => r.id)) + 1 : 1,
                    role_key: roleData.roleKey,
                    role_name: roleData.roleName,
                    description: roleData.description || '',
                    is_system_role: 0,
                    permissions: roleData.permissions || {}
                });
            }
            localStorage.setItem(WEB_ROLES_KEY, JSON.stringify(roles));
            return { success: true };
        },

        isFirstLoad: () => Promise.resolve(sessionStorage.getItem('app_session_loaded') !== 'true'),
        markLoaded: () => { sessionStorage.setItem('app_session_loaded', 'true'); }
    };

    window.WebIAM = WebIAM;
    if (!window.desktopAPI) {
        window.desktopAPI = WebIAM;
    }

    function getCurrentPageKey() {
        const path = window.location.pathname;
        const page = path.split('/').pop() || 'index.html';
        return PAGE_APP_MAP[page] || null;
    }

    /**
     * Session Verification & Route Guard
     */
    async function enforceRouteGuard() {
        const token = localStorage.getItem(SESSION_TOKEN_KEY);
        const isLoginPage = window.location.href.includes('login.html');

        // Loop detection guard to avoid rapid redirect blank screens in Electron
        const redirectCount = parseInt(sessionStorage.getItem('iam_redirect_count') || '0', 10);
        if (redirectCount > 3) {
            console.warn('[IAM] Redirect loop safeguard triggered. Clearing token and staying on login.');
            sessionStorage.removeItem('iam_redirect_count');
            localStorage.removeItem(SESSION_TOKEN_KEY);
            if (!isLoginPage) {
                window.location.href = 'login.html';
            }
            return;
        }

        if (!token) {
            if (!isLoginPage) {
                sessionStorage.setItem('iam_redirect_count', String(redirectCount + 1));
                window.location.href = 'login.html';
            } else {
                sessionStorage.removeItem('iam_redirect_count');
            }
            return;
        }

        // Validate session with Electron main process
        if (window.desktopAPI && typeof window.desktopAPI.validateSession === 'function') {
            try {
                const sessionContext = await window.desktopAPI.validateSession(token);
                if (!sessionContext || !sessionContext.user) {
                    // Session expired or revoked
                    localStorage.removeItem(SESSION_TOKEN_KEY);
                    localStorage.removeItem(ACTIVE_USER_KEY);
                    localStorage.removeItem(PERMISSIONS_KEY);
                    if (!isLoginPage) {
                        sessionStorage.setItem('iam_redirect_count', String(redirectCount + 1));
                        window.location.href = 'login.html';
                    }
                    return;
                }

                // Valid session verified
                sessionStorage.removeItem('iam_redirect_count');

                // If active session is valid and currently on login.html, redirect to dashboard
                if (isLoginPage) {
                    window.location.href = 'index.html';
                    return;
                }

                // Update cached user & permissions
                localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(sessionContext.user));
                localStorage.setItem(PERMISSIONS_KEY, JSON.stringify(sessionContext.permissions));

                // Check authorization for current page
                const currentAppKey = getCurrentPageKey();
                if (currentAppKey && currentAppKey !== 'dashboard') {
                    const perms = sessionContext.permissions;
                    const isSuperAdmin = sessionContext.user.roleKey === 'super_admin';

                    if (!isSuperAdmin && perms && perms[currentAppKey] && !perms[currentAppKey].canAccess) {
                        // Access Denied: User is not authorized to view this page
                        alert(`Access Denied: Your role (${sessionContext.user.roleName}) does not have permission to access this tool.`);
                        window.location.href = 'index.html';
                        return;
                    }
                }

                // Update UI elements with active user credentials
                updateUserUI(sessionContext.user, sessionContext.permissions);
            } catch (err) {
                console.warn('[IAM Warning] Session check error:', err);
            }
        } else {
            // Offline/Sandbox fallback: use cached localStorage context
            try {
                const cachedUser = JSON.parse(localStorage.getItem(ACTIVE_USER_KEY) || 'null');
                const cachedPerms = JSON.parse(localStorage.getItem(PERMISSIONS_KEY) || 'null');
                if (cachedUser) {
                    updateUserUI(cachedUser, cachedPerms);
                }
            } catch (e) {}
        }
    }

    /**
     * Update User Info & Filter Inaccessible Elements
     */
    function updateUserUI(user, permissions) {
        if (!user) return;

        // Initials (e.g. Omkar Belamkar -> OB, admin -> AD)
        const initials = user.fullName
            ? user.fullName.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase()
            : (user.username ? user.username.substring(0, 2).toUpperCase() : 'AU');

        const displayName = user.fullName || user.username || 'User';
        const displayRole = user.roleName || user.roleKey || 'Staff';

        // Sidebar avatar & name
        const avatarEls = document.querySelectorAll('#sidebarUserAvatar, .user-avatar, #headerUserAvatar');
        avatarEls.forEach(el => { el.textContent = initials; });

        const nameEls = document.querySelectorAll('#sidebarUserName, .user-name, #headerUserName');
        nameEls.forEach(el => { el.textContent = displayName; });

        const roleEls = document.querySelectorAll('#sidebarUserRole, .user-role, #headerUserRole');
        roleEls.forEach(el => { el.textContent = displayRole; });

        // Update dropdown username
        const ddName = document.getElementById('dropdownUsername');
        if (ddName) ddName.textContent = displayName;

        // Generic target for profile rows without explicit IDs
        document.querySelectorAll('.user-profile-row, .sidebar-user').forEach(row => {
            const avatar = row.querySelector('.rounded-full');
            if (avatar && (!avatar.id || avatar.id !== 'sidebarUserAvatar')) {
                avatar.textContent = initials;
            }
            const nameEl = row.querySelector('.profile-text > div:first-child');
            if (nameEl && (!nameEl.id || nameEl.id !== 'sidebarUserName')) {
                nameEl.textContent = displayName;
            }
            const roleEl = row.querySelector('.profile-text > div:last-child');
            if (roleEl && (!roleEl.id || roleEl.id !== 'sidebarUserRole')) {
                roleEl.textContent = displayRole;
            }

            // Ensure profile row can trigger the sign-out menu
            attachProfileDropdown(row, displayName);
        });

        // Filter sidebar links based on role permissions
        if (permissions && user.roleKey !== 'super_admin') {
            document.querySelectorAll('[onclick*="navigateTo("]').forEach(btn => {
                const match = btn.getAttribute('onclick').match(/navigateTo\(['"]([^'"]+)['"]\)/);
                if (match && match[1]) {
                    const pageId = match[1];
                    const appKey = PAGE_APP_MAP[pageId + '.html'] || pageId;
                    if (permissions[appKey] && !permissions[appKey].canAccess) {
                        btn.style.display = 'none';
                    }
                }
            });

            // Filter Tools Panel cards on index.html
            document.querySelectorAll('#tools-grid [data-app-id]').forEach(card => {
                const appId = card.getAttribute('data-app-id');
                if (permissions[appId] && !permissions[appId].canAccess) {
                    card.style.display = 'none';
                }
            });
        }

        // Show IAM Management Console button if Super Admin
        const iamNavBtn = document.getElementById('navIAM');
        if (iamNavBtn) {
            if (user.roleKey === 'super_admin' || (permissions && permissions['iam_console'] && permissions['iam_console'].canAccess)) {
                iamNavBtn.classList.remove('hidden');
            } else {
                iamNavBtn.classList.add('hidden');
            }
        }
    }

    /**
     * Dynamically attaches user profile dropdown if not already created
     */
    function attachProfileDropdown(profileRow, displayName) {
        if (!profileRow) return;

        let container = profileRow.parentElement;
        let dropdown = document.getElementById('userProfileDropdown');

        if (!dropdown) {
            // Check if wrapper is relative
            if (container && !container.classList.contains('relative')) {
                const wrapper = document.createElement('div');
                wrapper.className = 'relative w-full';
                profileRow.parentNode.insertBefore(wrapper, profileRow);
                wrapper.appendChild(profileRow);
                container = wrapper;
            }

            dropdown = document.createElement('div');
            dropdown.id = 'userProfileDropdown';
            dropdown.className = 'hidden absolute bottom-full left-0 mb-2 w-52 bg-[#1e2029] border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden py-1.5 z-50';
            dropdown.innerHTML = `
                \x3Cdiv class="px-3.5 py-2 border-b border-white/5">
                    \x3Cdiv class="text-[10px] text-neutral-400 uppercase font-bold tracking-wider">Signed in as\x3C/div>
                    \x3Cdiv class="text-xs font-bold text-white truncate" id="dropdownUsername">${displayName || 'Admin User'}\x3C/div>
                \x3C/div>
                \x3Cbutton onclick="logoutUser()" class="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 transition">
                    \x3Csvg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        \x3Cpath stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
                    \x3C/svg>
                    \x3Cspan>Sign Out\x3C/span>
                \x3C/button>
            `;
            if (container) {
                container.appendChild(dropdown);
            }
        }

        profileRow.onclick = function (e) {
            toggleUserDropdown(e);
        };
    }

    /**
     * User profile dropdown toggle
     */
    window.toggleUserDropdown = function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        const dropdown = document.getElementById('userProfileDropdown');
        if (dropdown) {
            dropdown.classList.toggle('hidden');
        }
    };

    // Global click listener to dismiss profile dropdown
    document.addEventListener('click', function (e) {
        const dropdown = document.getElementById('userProfileDropdown');
        const profile = document.querySelector('.sidebar-user, .user-profile-row');
        if (dropdown && !dropdown.classList.contains('hidden')) {
            if (!dropdown.contains(e.target) && (!profile || !profile.contains(e.target))) {
                dropdown.classList.add('hidden');
            }
        }
    });

    /**
     * Universal Password / PIN Input Preview Toggle
     */
    window.togglePasswordVisibility = function (inputId, iconOrBtn) {
        const input = document.getElementById(inputId);
        if (!input) return;

        let icon = null;
        if (typeof iconOrBtn === 'string') {
            icon = document.getElementById(iconOrBtn);
        } else if (iconOrBtn instanceof HTMLElement) {
            icon = iconOrBtn.querySelector('svg') || iconOrBtn;
        }

        if (input.type === 'password') {
            input.type = 'text';
            if (icon) {
                icon.innerHTML = '\x3Cpath stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />\x3C/path>';
            }
        } else {
            input.type = 'password';
            if (icon) {
                icon.innerHTML = '\x3Cpath stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />\x3Cpath stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />';
            }
        }
    };

    /**
     * Sign out user and return to login
     */
    window.logoutUser = async function () {
        const token = localStorage.getItem(SESSION_TOKEN_KEY);
        if (token && window.desktopAPI && typeof window.desktopAPI.logout === 'function') {
            try {
                await window.desktopAPI.logout(token);
            } catch (e) {}
        }
        localStorage.removeItem(SESSION_TOKEN_KEY);
        localStorage.removeItem(ACTIVE_USER_KEY);
        localStorage.removeItem(PERMISSIONS_KEY);
        sessionStorage.removeItem('app_session_loaded');
        window.location.href = 'login.html';
    };

    // Auto-run on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', enforceRouteGuard);
    } else {
        enforceRouteGuard();
    }
})();
