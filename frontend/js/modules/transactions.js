/**
 * Transactions Module
 * Handles transfers, incomes, and expenses
 */

import api from '../api/index.js';
import * as dom from '../utils/dom.js';

/**
 * Initialize transactions module
 * @param {Object} app - Main application object
 */
export function init(app) {
    setupEventListeners(app);
}

/**
 * Load transfers data
 * @param {Object} app - Main application object
 */
export async function loadTransfersData(app) {
    try {
        // Show loading indicator
        const transfersList = dom.get('.transfers-list');
        
        if (transfersList) {
            dom.empty(transfersList);
            transfersList.innerHTML = '<div class="loading-indicator">Loading transfers...</div>';
        }
        
        // Load transfers
        const transfers = await api.getTransfers();
        app.data.transfers = transfers || [];
        
        // Load bank accounts if not already loaded
        if (!app.data.bankAccounts || app.data.bankAccounts.length === 0) {
            const bankAccounts = await api.getBankAccounts();
            app.data.bankAccounts = bankAccounts || [];
        }
        
        // Load currencies if not already loaded
        if (!app.data.currencies || app.data.currencies.length === 0) {
            const currencies = await api.getCurrencies();
            app.data.currencies = currencies || [];
        }
        
        // Render transfers
        renderTransfers(app);
        
    } catch (error) {
        console.error('Error loading transfers data:', error);
        dom.showNotification('Error loading transfers data. Please try again.', 'error');
    }
}

/**
 * Setup transactions event listeners
 * @param {Object} app - Main application object
 */
function setupEventListeners(app) {
    // Add transfer button
    const addTransferBtn = dom.getById('add-transfer-btn');
    if (addTransferBtn) {
        dom.on(addTransferBtn, 'click', () => {
            showTransferModal(app);
        });
    }
    
    // Transfer search
    const transferSearch = dom.getById('transfer-search');
    if (transferSearch) {
        dom.on(transferSearch, 'input', () => {
            filterTransfers(app);
        });
    }
    
    // Transfer form
    const transferForm = dom.getById('transfer-form');
    if (transferForm) {
        dom.on(transferForm, 'submit', (e) => {
            e.preventDefault();
            saveTransfer(app);
        });
    }
    
    // Close modal buttons
    dom.getAll('.close-modal, .cancel-modal').forEach(btn => {
        dom.on(btn, 'click', () => {
            closeAllModals();
        });
    });
    
    // Confirm delete button
    const confirmDeleteBtn = dom.getById('transfer-confirm-delete-btn');
    if (confirmDeleteBtn) {
        dom.on(confirmDeleteBtn, 'click', () => {
            confirmDelete(app);
        });
    }
    
    // From account select - update currency info
    const fromAccountSelect = dom.getById('transfer-from-account');
    if (fromAccountSelect) {
        dom.on(fromAccountSelect, 'change', () => {
            updateCurrencyInfo(app);
        });
    }
    
    // To account select - update currency info
    const toAccountSelect = dom.getById('transfer-to-account');
    if (toAccountSelect) {
        dom.on(toAccountSelect, 'change', () => {
            updateCurrencyInfo(app);
        });
    }
    
    // Source amount input - calculate destination amount
    const sourceAmountInput = dom.getById('transfer-source-amount');
    if (sourceAmountInput) {
        dom.on(sourceAmountInput, 'input', () => {
            calculateDestinationAmount(app);
        });
    }
}

/**
 * Render transfers
 * @param {Object} app - Main application object
 */
function renderTransfers(app) {
    const transfersList = dom.get('.transfers-list');
    const emptyState = dom.getById('transfers-empty');
    
    if (!transfersList) return;
    
    // Clear transfers list
    dom.empty(transfersList);
    
    // Check if there are transfers
    if (!app.data.transfers || app.data.transfers.length === 0) {
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Sort transfers by date (newest first)
    const sortedTransfers = [...app.data.transfers].sort((a, b) => {
        return new Date(b.transfer_date) - new Date(a.transfer_date);
    });
    
    // Render each transfer
    sortedTransfers.forEach(transfer => {
        const transferCard = createTransferCard(app, transfer);
        transfersList.appendChild(transferCard);
    });
}

/**
 * Create transfer card
 * @param {Object} app - Main application object
 * @param {Object} transfer - Transfer data
 * @returns {HTMLElement} - Transfer card element
 */
function createTransferCard(app, transfer) {
    const card = document.createElement('div');
    card.className = 'card transfer-card';
    card.dataset.id = transfer.id;
    
    // Find source and destination accounts
    const sourceAccount = app.data.bankAccounts.find(a => a.id === transfer.from_account_id);
    const destAccount = app.data.bankAccounts.find(a => a.id === transfer.to_account_id);
    
    // Find currencies
    const sourceCurrency = sourceAccount ? 
        app.data.currencies.find(c => c.id === sourceAccount.currency_id) : null;
    const destCurrency = destAccount ? 
        app.data.currencies.find(c => c.id === destAccount.currency_id) : null;
    
    // Format date
    const transferDate = new Date(transfer.transfer_date);
    const formattedDate = transferDate.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
    
    // Source account name and currency
    const sourceAccountName = sourceAccount ? sourceAccount.name : 'Unknown Account';
    const sourceIsoCode = sourceCurrency ? sourceCurrency.iso_code : 'Unknown';
    
    // Destination account name and currency
    const destAccountName = destAccount ? destAccount.name : 'Unknown Account';
    const destIsoCode = destCurrency ? destCurrency.iso_code : 'Unknown';
    
    card.innerHTML = `
        <div class="card-header">
            <h4>🔄 Transfer on ${dom.escapeHtml(formattedDate)}</h4>
            <div class="card-actions">
                <button class="btn icon-btn edit-transfer-btn" data-id="${transfer.id}" title="Edit Transfer">
                    ✏️
                </button>
                <button class="btn icon-btn delete-transfer-btn" data-id="${transfer.id}" title="Delete Transfer">
                    🗑️
                </button>
            </div>
        </div>
        <div class="card-body">
            <div class="transfer-details">
                <div class="transfer-accounts">
                    <div class="transfer-account source-account">
                        <span class="account-label">From:</span>
                        <span class="account-name">${dom.escapeHtml(sourceAccountName)}</span>
                        <span class="account-amount">${dom.escapeHtml(sourceIsoCode)} ${transfer.amount_in_source_currency}</span>
                    </div>
                    <div class="transfer-arrow">➡️</div>
                    <div class="transfer-account dest-account">
                        <span class="account-label">To:</span>
                        <span class="account-name">${dom.escapeHtml(destAccountName)}</span>
                        <span class="account-amount">${dom.escapeHtml(destIsoCode)} ${transfer.amount_in_destination_currency}</span>
                    </div>
                </div>
                ${transfer.note ? `<p class="note">${dom.escapeHtml(transfer.note)}</p>` : ''}
            </div>
        </div>
    `;
    
    // Add event listeners
    const editBtn = card.querySelector('.edit-transfer-btn');
    dom.on(editBtn, 'click', () => {
        editTransfer(app, transfer.id);
    });
    
    const deleteBtn = card.querySelector('.delete-transfer-btn');
    dom.on(deleteBtn, 'click', () => {
        showDeleteConfirmation(app, transfer.id);
    });
    
    return card;
}

/**
 * Filter transfers based on search input
 * @param {Object} app - Main application object
 */
function filterTransfers(app) {
    const searchInput = dom.getById('transfer-search');
    const searchTerm = searchInput.value.toLowerCase().trim();
    
    const transfersList = dom.get('.transfers-list');
    const emptyState = dom.getById('transfers-empty');
    
    if (!transfersList) return;
    
    // Clear transfers list
    dom.empty(transfersList);
    
    // Find accounts that match the search term
    const matchingAccounts = app.data.bankAccounts.filter(account => 
        account.name.toLowerCase().includes(searchTerm)
    );
    
    // Filter transfers
    const filteredTransfers = app.data.transfers.filter(transfer => {
        // Check if transfer note contains search term
        const noteMatch = transfer.note && transfer.note.toLowerCase().includes(searchTerm);
        
        // Check if transfer involves matching accounts
        const accountMatch = matchingAccounts.some(account => 
            account.id === transfer.from_account_id || account.id === transfer.to_account_id
        );
        
        // Check if transfer date contains search term
        const dateMatch = new Date(transfer.transfer_date)
            .toLocaleDateString()
            .toLowerCase()
            .includes(searchTerm);
        
        return noteMatch || accountMatch || dateMatch;
    });
    
    // Sort filtered transfers by date (newest first)
    const sortedTransfers = [...filteredTransfers].sort((a, b) => {
        return new Date(b.transfer_date) - new Date(a.transfer_date);
    });
    
    // Check if there are filtered transfers
    if (sortedTransfers.length === 0) {
        emptyState.innerHTML = '<p>No transfers match your search. Try a different term or add a new transfer.</p>';
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Render filtered transfers
    sortedTransfers.forEach(transfer => {
        const transferCard = createTransferCard(app, transfer);
        transfersList.appendChild(transferCard);
    });
}

/**
 * Show transfer modal for adding a new transfer
 * @param {Object} app - Main application object
 */
function showTransferModal(app) {
    // Reset form
    const transferForm = dom.getById('transfer-form');
    transferForm.reset();
    
    // Clear hidden ID field
    dom.getById('transfer-id').value = '';
    
    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    dom.getById('transfer-date').value = today;
    
    // Populate account selects
    populateAccountSelects(app);
    
    // Set modal title
    dom.getById('transfer-modal-title').textContent = 'Add Transfer';
    
    // Show modal
    dom.show(dom.getById('transfer-modal'));
    
    // Update currency info
    updateCurrencyInfo(app);
}

/**
 * Populate account select dropdowns
 * @param {Object} app - Main application object
 */
function populateAccountSelects(app) {
    const fromAccountSelect = dom.getById('transfer-from-account');
    const toAccountSelect = dom.getById('transfer-to-account');
    
    // Clear existing options
    fromAccountSelect.innerHTML = '<option value="">Select source account</option>';
    toAccountSelect.innerHTML = '<option value="">Select destination account</option>';
    
    // Group accounts by account group
    const accountsByGroup = {};
    
    app.data.bankAccounts.forEach(account => {
        const groupId = account.bank_account_group_id;
        if (!accountsByGroup[groupId]) {
            accountsByGroup[groupId] = [];
        }
        accountsByGroup[groupId].push(account);
    });
    
    // Add options for each group
    Object.keys(accountsByGroup).forEach(groupId => {
        const group = app.data.accountGroups.find(g => g.id === parseInt(groupId));
        const groupName = group ? group.name : 'Other Accounts';
        
        // Create optgroup
        const fromOptgroup = document.createElement('optgroup');
        fromOptgroup.label = groupName;
        
        const toOptgroup = document.createElement('optgroup');
        toOptgroup.label = groupName;
        
        // Add accounts to optgroup
        accountsByGroup[groupId].forEach(account => {
            // Find currency
            const currency = app.data.currencies.find(c => c.id === account.currency_id);
            const currencyCode = currency ? currency.iso_code : '';
            
            // Create option
            const fromOption = document.createElement('option');
            fromOption.value = account.id;
            fromOption.textContent = `${account.name} (${currencyCode})`;
            fromOption.dataset.currencyId = account.currency_id;
            
            const toOption = document.createElement('option');
            toOption.value = account.id;
            toOption.textContent = `${account.name} (${currencyCode})`;
            toOption.dataset.currencyId = account.currency_id;
            
            // Add to optgroup
            fromOptgroup.appendChild(fromOption);
            toOptgroup.appendChild(toOption);
        });
        
        // Add optgroup to select
        fromAccountSelect.appendChild(fromOptgroup);
        toAccountSelect.appendChild(toOptgroup);
    });
}

/**
 * Update currency information based on selected accounts
 * @param {Object} app - Main application object
 */
function updateCurrencyInfo(app) {
    const fromAccountSelect = dom.getById('transfer-from-account');
    const toAccountSelect = dom.getById('transfer-to-account');
    const sourceCurrencyLabel = dom.getById('source-currency-label');
    const destCurrencyLabel = dom.getById('dest-currency-label');
    
    // Get selected accounts
    const fromAccountId = parseInt(fromAccountSelect.value);
    const toAccountId = parseInt(toAccountSelect.value);
    
    // Find accounts
    const fromAccount = app.data.bankAccounts.find(a => a.id === fromAccountId);
    const toAccount = app.data.bankAccounts.find(a => a.id === toAccountId);
    
    // Find currencies
    const fromCurrency = fromAccount ? 
        app.data.currencies.find(c => c.id === fromAccount.currency_id) : null;
    const toCurrency = toAccount ? 
        app.data.currencies.find(c => c.id === toAccount.currency_id) : null;
    
    // Update currency labels
    if (fromCurrency) {
        sourceCurrencyLabel.textContent = fromCurrency.iso_code;
    } else {
        sourceCurrencyLabel.textContent = '';
    }
    
    if (toCurrency) {
        destCurrencyLabel.textContent = toCurrency.iso_code;
    } else {
        destCurrencyLabel.textContent = '';
    }
    
    // If both accounts are selected and have different currencies, show exchange rate info
    const exchangeRateInfo = dom.getById('exchange-rate-info');
    
    if (fromCurrency && toCurrency && fromCurrency.id !== toCurrency.id) {
        // Calculate exchange rate
        const fromRate = parseFloat(fromCurrency.exchange_rate);
        const toRate = parseFloat(toCurrency.exchange_rate);
        const exchangeRate = fromRate / toRate;
        
        // Show exchange rate info
        exchangeRateInfo.textContent = `Exchange rate: 1 ${fromCurrency.iso_code} = ${exchangeRate.toFixed(4)} ${toCurrency.iso_code}`;
        dom.show(exchangeRateInfo);
    } else {
        dom.hide(exchangeRateInfo);
    }
    
    // Calculate destination amount if source amount is entered
    calculateDestinationAmount(app);
}

/**
 * Calculate destination amount based on source amount and exchange rates
 * @param {Object} app - Main application object
 */
function calculateDestinationAmount(app) {
    const sourceAmountInput = dom.getById('transfer-source-amount');
    const destAmountInput = dom.getById('transfer-dest-amount');
    const fromAccountSelect = dom.getById('transfer-from-account');
    const toAccountSelect = dom.getById('transfer-to-account');
    
    // Get source amount
    const sourceAmount = parseFloat(sourceAmountInput.value);
    
    // If source amount is not a valid number, clear destination amount
    if (isNaN(sourceAmount)) {
        destAmountInput.value = '';
        return;
    }
    
    // Get selected accounts
    const fromAccountId = parseInt(fromAccountSelect.value);
    const toAccountId = parseInt(toAccountSelect.value);
    
    // Find accounts
    const fromAccount = app.data.bankAccounts.find(a => a.id === fromAccountId);
    const toAccount = app.data.bankAccounts.find(a => a.id === toAccountId);
    
    // If either account is not selected, clear destination amount
    if (!fromAccount || !toAccount) {
        destAmountInput.value = '';
        return;
    }
    
    // Find currencies
    const fromCurrency = app.data.currencies.find(c => c.id === fromAccount.currency_id);
    const toCurrency = app.data.currencies.find(c => c.id === toAccount.currency_id);
    
    // If either currency is not found, clear destination amount
    if (!fromCurrency || !toCurrency) {
        destAmountInput.value = '';
        return;
    }
    
    // Calculate destination amount
    const fromRate = parseFloat(fromCurrency.exchange_rate);
    const toRate = parseFloat(toCurrency.exchange_rate);
    const exchangeRate = fromRate / toRate;
    const destAmount = sourceAmount * exchangeRate;
    
    // Update destination amount
    destAmountInput.value = destAmount.toFixed(2);
}

/**
 * Show transfer modal for editing an existing transfer
 * @param {Object} app - Main application object
 * @param {number} transferId - Transfer ID
 */
async function editTransfer(app, transferId) {
    try {
        // Find transfer
        const transfer = app.data.transfers.find(t => t.id === transferId);
        if (!transfer) {
            dom.showNotification('Transfer not found.', 'error');
            return;
        }
        
        // Populate account selects
        populateAccountSelects(app);
        
        // Set form values
        dom.getById('transfer-id').value = transfer.id;
        dom.getById('transfer-from-account').value = transfer.from_account_id;
        dom.getById('transfer-to-account').value = transfer.to_account_id;
        dom.getById('transfer-source-amount').value = transfer.amount_in_source_currency;
        dom.getById('transfer-dest-amount').value = transfer.amount_in_destination_currency;
        
        // Format date for input
        const transferDate = new Date(transfer.transfer_date);
        const formattedDate = transferDate.toISOString().split('T')[0];
        dom.getById('transfer-date').value = formattedDate;
        
        dom.getById('transfer-note').value = transfer.note || '';
        
        // Set modal title
        dom.getById('transfer-modal-title').textContent = 'Edit Transfer';
        
        // Show modal
        dom.show(dom.getById('transfer-modal'));
        
        // Update currency info
        updateCurrencyInfo(app);
        
    } catch (error) {
        console.error('Error editing transfer:', error);
        dom.showNotification('Error editing transfer. Please try again.', 'error');
    }
}

/**
 * Save transfer (create or update)
 * @param {Object} app - Main application object
 */
async function saveTransfer(app) {
    try {
        // Get form values
        const transferId = dom.getById('transfer-id').value;
        const fromAccountId = parseInt(dom.getById('transfer-from-account').value);
        const toAccountId = parseInt(dom.getById('transfer-to-account').value);
        const sourceAmount = dom.getById('transfer-source-amount').value;
        const destAmount = dom.getById('transfer-dest-amount').value;
        const transferDate = dom.getById('transfer-date').value;
        const note = dom.getById('transfer-note').value;
        
        // Validate form
        if (!fromAccountId) {
            dom.showNotification('Please select a source account.', 'error');
            return;
        }
        
        if (!toAccountId) {
            dom.showNotification('Please select a destination account.', 'error');
            return;
        }
        
        if (fromAccountId === toAccountId) {
            dom.showNotification('Source and destination accounts cannot be the same.', 'error');
            return;
        }
        
        if (!sourceAmount || isNaN(parseFloat(sourceAmount)) || parseFloat(sourceAmount) <= 0) {
            dom.showNotification('Please enter a valid source amount.', 'error');
            return;
        }
        
        if (!destAmount || isNaN(parseFloat(destAmount)) || parseFloat(destAmount) <= 0) {
            dom.showNotification('Please enter a valid destination amount.', 'error');
            return;
        }
        
        if (!transferDate) {
            dom.showNotification('Please select a transfer date.', 'error');
            return;
        }
        
        // Prepare transfer data
        const transferData = {
            from_account_id: fromAccountId,
            to_account_id: toAccountId,
            amount_in_source_currency: sourceAmount,
            amount_in_destination_currency: destAmount,
            transfer_date: new Date(transferDate).toISOString(),
            note
        };
        
        let transfer;
        
        // Create or update transfer
        if (transferId) {
            // Update existing transfer
            transfer = await api.updateTransfer(parseInt(transferId), transferData);
            dom.showNotification('Transfer updated successfully.', 'success');
        } else {
            // Create new transfer
            transfer = await api.createTransfer(transferData);
            dom.showNotification('Transfer created successfully.', 'success');
        }
        
        // Close modal
        closeAllModals();
        
        // Reload transfers data
        await loadTransfersData(app);
        
    } catch (error) {
        console.error('Error saving transfer:', error);
        dom.showNotification('Error saving transfer. Please try again.', 'error');
    }
}

/**
 * Show delete confirmation modal
 * @param {Object} app - Main application object
 * @param {number} transferId - Transfer ID
 */
function showDeleteConfirmation(app, transferId) {
    // Set transfer ID as data attribute
    const confirmModal = dom.getById('transfer-confirm-modal');
    confirmModal.dataset.id = transferId;
    
    // Show modal
    dom.show(confirmModal);
}

/**
 * Confirm and execute transfer deletion
 * @param {Object} app - Main application object
 */
async function confirmDelete(app) {
    try {
        // Get transfer ID from data attribute
        const confirmModal = dom.getById('transfer-confirm-modal');
        const transferId = parseInt(confirmModal.dataset.id);
        
        // Delete transfer
        await api.deleteTransfer(transferId);
        
        // Close modal
        closeAllModals();
        
        // Show success message
        dom.showNotification('Transfer deleted successfully.', 'success');
        
        // Reload transfers data
        await loadTransfersData(app);
        
    } catch (error) {
        console.error('Error deleting transfer:', error);
        dom.showNotification('Error deleting transfer. Please try again.', 'error');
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