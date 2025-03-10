/**
 * Accounts Module
 * Handles bank accounts and account groups management
 */

import api from '../api/index.js';
import * as dom from '../utils/dom.js';

/**
 * Initialize accounts module
 * @param {Object} app - Main application object
 */
export function init(app) {
    setupEventListeners(app);
}

/**
 * Load accounts data
 * @param {Object} app - Main application object
 */
export async function loadData(app) {
    try {
        // Show loading indicators
        const accountGroupsList = dom.get('.account-groups-list');
        const accountsList = dom.get('.accounts-list');
        
        if (accountGroupsList) {
            dom.empty(accountGroupsList);
            accountGroupsList.innerHTML = '<div class="loading-indicator">Loading account groups...</div>';
        }
        
        if (accountsList) {
            dom.empty(accountsList);
            accountsList.innerHTML = '<div class="loading-indicator">Loading accounts...</div>';
        }
        
        // Load account groups
        const accountGroups = await api.getAccountGroups();
        app.data.accountGroups = accountGroups || [];
        
        // Load bank accounts
        const bankAccounts = await api.getBankAccounts();
        app.data.bankAccounts = bankAccounts || [];
        
        // Load currencies if not already loaded
        if (!app.data.currencies || app.data.currencies.length === 0) {
            const currencies = await api.getCurrencies();
            app.data.currencies = currencies || [];
        }
        
        // Render account groups and accounts
        renderAccountGroups(app);
        renderAccounts(app);
        
    } catch (error) {
        console.error('Error loading accounts data:', error);
        dom.showNotification('Error loading accounts data. Please try again.', 'error');
    }
}

/**
 * Setup accounts event listeners
 * @param {Object} app - Main application object
 */
function setupEventListeners(app) {
    // Add account group button
    const addAccountGroupBtn = dom.getById('add-account-group-btn');
    if (addAccountGroupBtn) {
        dom.on(addAccountGroupBtn, 'click', () => {
            showAccountGroupModal(app);
        });
    }
    
    // Add account button
    const addAccountBtn = dom.getById('add-account-btn');
    if (addAccountBtn) {
        dom.on(addAccountBtn, 'click', () => {
            showAccountModal(app);
        });
    }
    
    // Account search
    const accountSearch = dom.getById('account-search');
    if (accountSearch) {
        dom.on(accountSearch, 'input', () => {
            filterAccounts(app);
        });
    }
    
    // Account group form
    const accountGroupForm = dom.getById('account-group-form');
    if (accountGroupForm) {
        dom.on(accountGroupForm, 'submit', (e) => {
            e.preventDefault();
            saveAccountGroup(app);
        });
    }
    
    // Account form
    const accountForm = dom.getById('account-form');
    if (accountForm) {
        dom.on(accountForm, 'submit', (e) => {
            e.preventDefault();
            saveAccount(app);
        });
    }
    
    // Close modal buttons
    dom.getAll('.close-modal, .cancel-modal').forEach(btn => {
        dom.on(btn, 'click', () => {
            closeAllModals();
        });
    });
    
    // Confirm delete button
    const confirmDeleteBtn = dom.getById('account-confirm-delete-btn');
    if (confirmDeleteBtn) {
        dom.on(confirmDeleteBtn, 'click', () => {
            confirmDelete(app);
        });
    }
}

/**
 * Render account groups
 * @param {Object} app - Main application object
 */
function renderAccountGroups(app) {
    const accountGroupsList = dom.get('.account-groups-list');
    const emptyState = dom.getById('account-groups-empty');
    
    if (!accountGroupsList) return;
    
    // Clear account groups list
    dom.empty(accountGroupsList);
    
    // Check if there are account groups
    if (!app.data.accountGroups || app.data.accountGroups.length === 0) {
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Render each account group
    app.data.accountGroups.forEach(group => {
        const groupCard = createAccountGroupCard(app, group);
        accountGroupsList.appendChild(groupCard);
    });
}

/**
 * Create account group card
 * @param {Object} app - Main application object
 * @param {Object} group - Account group data
 * @returns {HTMLElement} - Account group card element
 */
function createAccountGroupCard(app, group) {
    const card = document.createElement('div');
    card.className = 'card account-group-card';
    card.dataset.id = group.id;
    
    // Get accounts in this group
    const accountsInGroup = app.data.bankAccounts.filter(account => account.bank_account_group_id === group.id);
    const accountCount = accountsInGroup.length;
    
    card.innerHTML = `
        <div class="card-header">
            <h4>📁 ${dom.escapeHtml(group.name)}</h4>
            <div class="card-actions">
                <button class="btn icon-btn edit-account-group-btn" data-id="${group.id}" title="Edit Group">
                    ✏️
                </button>
                <button class="btn icon-btn delete-account-group-btn" data-id="${group.id}" title="Delete Group" ${accountCount > 0 ? 'disabled' : ''}>
                    🗑️
                </button>
            </div>
        </div>
        <div class="card-body">
            <p class="account-count">${accountCount} account${accountCount !== 1 ? 's' : ''}</p>
            ${group.note ? `<p class="note">${dom.escapeHtml(group.note)}</p>` : ''}
        </div>
    `;
    
    // Add event listeners
    const editBtn = card.querySelector('.edit-account-group-btn');
    dom.on(editBtn, 'click', () => {
        editAccountGroup(app, group.id);
    });
    
    const deleteBtn = card.querySelector('.delete-account-group-btn');
    if (accountCount === 0) {
        dom.on(deleteBtn, 'click', () => {
            showDeleteConfirmation(app, 'account-group', group.id, group.name);
        });
    }
    
    return card;
}

/**
 * Render accounts
 * @param {Object} app - Main application object
 */
function renderAccounts(app) {
    const accountsList = dom.get('.accounts-list');
    const emptyState = dom.getById('accounts-empty');
    
    if (!accountsList) return;
    
    // Clear accounts list
    dom.empty(accountsList);
    
    // Check if there are accounts
    if (!app.data.bankAccounts || app.data.bankAccounts.length === 0) {
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Render each account
    app.data.bankAccounts.forEach(account => {
        const accountCard = createAccountCard(app, account);
        accountsList.appendChild(accountCard);
    });
}

/**
 * Create account card
 * @param {Object} app - Main application object
 * @param {Object} account - Bank account data
 * @returns {HTMLElement} - Account card element
 */
function createAccountCard(app, account) {
    const card = document.createElement('div');
    card.className = 'card account-card';
    card.dataset.id = account.id;
    
    // Add visibility and inclusion classes
    if (!account.is_visible) {
        card.classList.add('hidden-account');
    }
    if (!account.is_included_in_total) {
        card.classList.add('excluded-account');
    }
    
    // Find account group and currency
    const group = app.data.accountGroups.find(g => g.id === account.bank_account_group_id);
    const currency = app.data.currencies.find(c => c.id === account.currency_id);
    
    const groupName = group ? group.name : 'Unknown Group';
    const currencyCode = currency ? currency.iso_code : 'Unknown';
    
    // Format balance safely
    const balance = account.balance !== undefined && account.balance !== null 
        ? parseFloat(account.balance).toFixed(2)
        : '0.00';

    card.innerHTML = `
        <div class="card-header">
            <h4>💰 ${dom.escapeHtml(account.name)}</h4>
            <div class="card-actions">
                <button class="btn icon-btn edit-account-btn" data-id="${account.id}" title="Edit Account">
                    ✏️
                </button>
                <button class="btn icon-btn delete-account-btn" data-id="${account.id}" title="Delete Account">
                    🗑️
                </button>
            </div>
        </div>
        <div class="card-body">
            <div class="account-details">
                <span class="account-group">📁 ${dom.escapeHtml(groupName)}</span>
                <span class="account-currency">💱 ${dom.escapeHtml(currencyCode)}</span>
            </div>
            <div class="account-balance">
                <strong>Balance:</strong> ${dom.escapeHtml(currencyCode)} ${balance}
            </div>
            ${account.note ? `<p class="note">${dom.escapeHtml(account.note)}</p>` : ''}
            <div class="account-status">
                ${!account.is_visible ? '<span class="status-badge hidden-badge">Hidden</span>' : ''}
                ${!account.is_included_in_total ? '<span class="status-badge excluded-badge">Excluded from totals</span>' : ''}
            </div>
        </div>
    `;
    
    // Add event listeners
    const editBtn = card.querySelector('.edit-account-btn');
    dom.on(editBtn, 'click', () => {
        editAccount(app, account.id);
    });
    
    const deleteBtn = card.querySelector('.delete-account-btn');
    dom.on(deleteBtn, 'click', () => {
        showDeleteConfirmation(app, 'account', account.id, account.name);
    });
    
    return card;
}

/**
 * Filter accounts based on search input
 * @param {Object} app - Main application object
 */
function filterAccounts(app) {
    const searchInput = dom.getById('account-search');
    if (!searchInput) return;
    
    const searchTerm = searchInput.value.toLowerCase().trim();
    const accountCards = dom.getAll('.account-card');
    
    accountCards.forEach(card => {
        const accountId = parseInt(card.dataset.id);
        const account = app.data.bankAccounts.find(a => a.id === accountId);
        
        if (!account) return;
        
        // Find account group and currency
        const group = app.data.accountGroups.find(g => g.id === account.bank_account_group_id);
        const currency = app.data.currencies.find(c => c.id === account.currency_id);
        
        const groupName = group ? group.name.toLowerCase() : '';
        const currencyCode = currency ? currency.iso_code.toLowerCase() : '';
        const accountName = account.name.toLowerCase();
        const accountNote = account.note ? account.note.toLowerCase() : '';
        
        // Check if account matches search term
        const matches = accountName.includes(searchTerm) || 
                        groupName.includes(searchTerm) || 
                        currencyCode.includes(searchTerm) || 
                        accountNote.includes(searchTerm);
        
        if (matches) {
            dom.show(card);
        } else {
            dom.hide(card);
        }
    });
}

/**
 * Show account group modal for adding or editing
 * @param {Object} app - Main application object
 * @param {number} [groupId=null] - Account group ID for editing, null for adding
 */
function showAccountGroupModal(app, groupId = null) {
    // Get modal elements
    const modal = dom.getById('account-group-modal');
    const modalTitle = dom.getById('account-group-modal-title');
    const form = dom.getById('account-group-form');
    const idInput = dom.getById('account-group-id');
    
    // Clear form
    form.reset();
    
    // Set modal title and group ID
    if (groupId) {
        modalTitle.textContent = 'Edit Account Group';
        idInput.value = groupId;
        
        // Find account group
        const group = app.data.accountGroups.find(g => g.id === groupId);
        if (group) {
            // Populate form
            dom.getById('account-group-name').value = group.name;
            dom.getById('account-group-note').value = group.note || '';
            
            // Store current account group
            app.data.currentAccountGroup = group;
        }
    } else {
        modalTitle.textContent = 'Add Account Group';
        idInput.value = '';
        app.data.currentAccountGroup = null;
    }
    
    // Show modal
    dom.show(modal);
}

/**
 * Show account modal for adding or editing
 * @param {Object} app - Main application object
 * @param {number} [accountId=null] - Account ID for editing, null for adding
 */
function showAccountModal(app, accountId = null) {
    // Get modal elements
    const modal = dom.getById('account-modal');
    const modalTitle = dom.getById('account-modal-title');
    const form = dom.getById('account-form');
    const idInput = dom.getById('account-id');
    
    // Clear form
    form.reset();
    
    // Populate account groups dropdown
    const accountGroupSelect = dom.getById('account-group');
    dom.empty(accountGroupSelect);
    
    if (app.data.accountGroups && app.data.accountGroups.length > 0) {
        app.data.accountGroups.forEach(group => {
            const option = document.createElement('option');
            option.value = group.id;
            option.textContent = group.name;
            accountGroupSelect.appendChild(option);
        });
    } else {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'No account groups available';
        option.disabled = true;
        accountGroupSelect.appendChild(option);
    }
    
    // Populate currencies dropdown
    const currencySelect = dom.getById('account-currency');
    dom.empty(currencySelect);
    
    if (app.data.currencies && app.data.currencies.length > 0) {
        app.data.currencies.forEach(currency => {
            const option = document.createElement('option');
            option.value = currency.id;
            option.textContent = `${currency.name} (${currency.iso_code})`;
            currencySelect.appendChild(option);
        });
    } else {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'No currencies available';
        option.disabled = true;
        currencySelect.appendChild(option);
    }
    
    // Set modal title and account ID
    if (accountId) {
        modalTitle.textContent = 'Edit Account';
        idInput.value = accountId;
        
        // Find account
        const account = app.data.bankAccounts.find(a => a.id === accountId);
        if (account) {
            // Populate form
            dom.getById('account-name').value = account.name;
            dom.getById('account-group').value = account.bank_account_group_id;
            dom.getById('account-currency').value = account.currency_id;
            dom.getById('account-note').value = account.note || '';
            dom.getById('account-is-included-in-total').checked = account.is_included_in_total;
            dom.getById('account-is-visible').checked = account.is_visible;
            
            // Store current account
            app.data.currentAccount = account;
        }
    } else {
        modalTitle.textContent = 'Add Account';
        idInput.value = '';
        app.data.currentAccount = null;
    }
    
    // Show modal
    dom.show(modal);
}

/**
 * Save account group
 * @param {Object} app - Main application object
 */
async function saveAccountGroup(app) {
    try {
        const form = dom.getById('account-group-form');
        const groupId = dom.getById('account-group-id').value;
        
        // Get form data
        const formData = new FormData(form);
        const groupData = {
            name: formData.get('name'),
            note: formData.get('note') || ''
        };
        
        let savedGroup;
        
        if (groupId) {
            // Update existing account group
            savedGroup = await api.updateAccountGroup(groupId, groupData);
            dom.showNotification('Account group updated successfully', 'success');
        } else {
            // Create new account group
            savedGroup = await api.createAccountGroup(groupData);
            dom.showNotification('Account group created successfully', 'success');
        }
        
        // Close modal
        closeAllModals();
        
        // Reload data
        await loadData(app);
        
    } catch (error) {
        console.error('Error saving account group:', error);
        dom.showNotification('Error saving account group. Please try again.', 'error');
    }
}

/**
 * Save account
 * @param {Object} app - Main application object
 */
async function saveAccount(app) {
    try {
        const form = dom.getById('account-form');
        const accountId = dom.getById('account-id').value;
        
        // Get form data
        const formData = new FormData(form);
        const accountData = {
            name: formData.get('name'),
            bank_account_group_id: parseInt(formData.get('bank_account_group_id')),
            currency_id: parseInt(formData.get('currency_id')),
            note: formData.get('note') || '',
            is_included_in_total: formData.get('is_included_in_total') === 'on',
            is_visible: formData.get('is_visible') === 'on'
        };
        
        let savedAccount;
        
        if (accountId) {
            // Update existing account
            savedAccount = await api.updateBankAccount(accountId, accountData);
            dom.showNotification('Account updated successfully', 'success');
        } else {
            // Create new account
            savedAccount = await api.createBankAccount(accountData);
            dom.showNotification('Account created successfully', 'success');
        }
        
        // Close modal
        closeAllModals();
        
        // Reload data
        await loadData(app);
        
    } catch (error) {
        console.error('Error saving account:', error);
        dom.showNotification('Error saving account. Please try again.', 'error');
    }
}

/**
 * Edit account group
 * @param {Object} app - Main application object
 * @param {number} groupId - Account group ID
 */
function editAccountGroup(app, groupId) {
    console.log(`Editing account group ${groupId}`);
    showAccountGroupModal(app, groupId);
}

/**
 * Edit account
 * @param {Object} app - Main application object
 * @param {number} accountId - Account ID
 */
function editAccount(app, accountId) {
    console.log(`Editing account ${accountId}`);
    showAccountModal(app, accountId);
}

/**
 * Show delete confirmation modal
 * @param {Object} app - Main application object
 * @param {string} type - Item type ('account' or 'account-group')
 * @param {number} id - Item ID
 * @param {string} name - Item name
 */
function showDeleteConfirmation(app, type, id, name) {
    const modal = dom.getById('account-confirm-modal');
    const message = dom.getById('account-confirm-message');
    const warningText = dom.getById('account-warning-text');
    
    // Set confirmation message
    if (type === 'account-group') {
        message.textContent = `Are you sure you want to delete the account group "${name}"?`;
        warningText.textContent = 'Warning: This action cannot be undone.';
    } else {
        message.textContent = `Are you sure you want to delete the account "${name}"?`;
        warningText.textContent = 'Warning: This will delete all transactions associated with this account. This action cannot be undone.';
    }
    
    // Store delete target info
    app.data.deleteTarget = id;
    app.data.deleteType = type;
    
    // Show modal
    dom.show(modal);
}

/**
 * Confirm delete operation
 * @param {Object} app - Main application object
 */
async function confirmDelete(app) {
    try {
        const id = app.data.deleteTarget;
        const type = app.data.deleteType;
        
        if (!id || !type) {
            console.error('Delete target or type not set');
            return;
        }
        
        if (type === 'account-group') {
            // Delete account group
            await api.deleteAccountGroup(id);
            dom.showNotification('Account group deleted successfully', 'success');
        } else {
            // Delete account
            await api.deleteBankAccount(id);
            dom.showNotification('Account deleted successfully', 'success');
        }
        
        // Close modal
        closeAllModals();
        
        // Clear delete target
        app.data.deleteTarget = null;
        app.data.deleteType = null;
        
        // Reload data
        await loadData(app);
        
    } catch (error) {
        console.error('Error deleting item:', error);
        dom.showNotification('Error deleting item. Please try again.', 'error');
    }
}

/**
 * Close all modals
 */
function closeAllModals() {
    dom.getAll('.modal').forEach(modal => {
        dom.hide(modal);
    });
} 