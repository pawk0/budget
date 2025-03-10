/**
 * Currencies Module
 * Handles currencies management
 */

import api from '../api/index.js';
import * as dom from '../utils/dom.js';

/**
 * Initialize currencies module
 * @param {Object} app - Main application object
 */
export function init(app) {
    setupEventListeners(app);
}

/**
 * Setup currencies event listeners
 * @param {Object} app - Main application object
 */
function setupEventListeners(app) {
    // Add currency button
    const addCurrencyBtn = dom.getById('add-currency-btn');
    if (addCurrencyBtn) {
        dom.on(addCurrencyBtn, 'click', () => {
            showCurrencyModal(app);
        });
    }
    
    // Currency search
    const currencySearch = dom.getById('currency-search');
    if (currencySearch) {
        dom.on(currencySearch, 'input', () => {
            filterCurrencies(app);
        });
    }
    
    // Currency form
    const currencyForm = dom.getById('currency-form');
    if (currencyForm) {
        dom.on(currencyForm, 'submit', (e) => {
            e.preventDefault();
            saveCurrency(app);
        });
    }
    
    // Close modal buttons
    dom.getAll('.close-modal, .cancel-modal').forEach(btn => {
        dom.on(btn, 'click', () => {
            closeAllModals();
        });
    });
    
    // Confirm delete button
    const confirmDeleteBtn = dom.getById('currency-confirm-delete-btn');
    if (confirmDeleteBtn) {
        dom.on(confirmDeleteBtn, 'click', () => {
            confirmDeleteCurrency(app);
        });
    }
}

/**
 * Load currencies data
 * @param {Object} app - Main application object
 */
export async function loadData(app) {
    console.log('Loading currencies page data');
    
    // Show loading indicator
    const currenciesList = dom.get('.currencies-list');
    
    if (currenciesList) {
        currenciesList.innerHTML = '<div class="loading-indicator">Loading currencies...</div>';
    }
    
    try {
        // Fetch user data to get base currency
        if (!app.data.user) {
            app.data.user = await api.getCurrentUser();
        }
        
        // Fetch currencies
        const currencies = await api.getCurrencies();
        app.data.currencies = currencies;
        
        // Render currencies
        renderCurrencies(app);
    } catch (error) {
        console.error('Error loading currencies data:', error);
        
        if (currenciesList) {
            currenciesList.innerHTML = `<div class="error-message">Error loading currencies: ${error.message}</div>`;
        }
    }
}

/**
 * Render currencies
 * @param {Object} app - Main application object
 */
function renderCurrencies(app) {
    const currenciesList = dom.get('.currencies-list');
    const emptyState = dom.getById('currencies-empty');
    
    if (!currenciesList) return;
    
    // Clear currencies list
    dom.empty(currenciesList);
    
    // Check if there are currencies
    if (!app.data.currencies || app.data.currencies.length === 0) {
        dom.empty(currenciesList);
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Render each currency
    app.data.currencies.forEach(currency => {
        const currencyCard = createCurrencyCard(app, currency);
        currenciesList.appendChild(currencyCard);
    });
}

/**
 * Create currency card
 * @param {Object} app - Main application object
 * @param {Object} currency - Currency data
 * @returns {HTMLElement} - Currency card element
 */
function createCurrencyCard(app, currency) {
    // Check if this is the base currency
    const isBaseCurrency = app.data.user && app.data.user.base_currency_id === currency.id;
    
    // Format exchange rate
    const exchangeRate = parseFloat(currency.exchange_rate).toFixed(4);
    
    // Format updated date
    const updatedDate = new Date(currency.updated_at).toLocaleDateString();
    const updatedTime = new Date(currency.updated_at).toLocaleTimeString();
    
    // Create card element
    const card = dom.create('div', {
        className: `currency-card ${isBaseCurrency ? 'base-currency' : ''}`,
        dataset: { id: currency.id }
    });
    
    // Create card content
    card.innerHTML = `
        ${isBaseCurrency ? '<div class="base-currency-badge">Base Currency</div>' : ''}
        <div class="currency-header">
            <h4 class="currency-title">${currency.name} (${currency.iso_code})</h4>
            <div class="currency-actions">
                ${!isBaseCurrency ? '<button class="action-btn set-base" title="Set as Base Currency">🔄</button>' : ''}
                <button class="action-btn edit" title="Edit Currency">✏️</button>
                ${!isBaseCurrency ? '<button class="action-btn delete" title="Delete Currency">🗑️</button>' : ''}
            </div>
        </div>
        <div class="currency-details">
            <div class="currency-detail">
                <span class="detail-label">ISO Code:</span>
                <span class="detail-value">${currency.iso_code}</span>
            </div>
            <div class="currency-detail">
                <span class="detail-label">Exchange Rate:</span>
                <span class="detail-value">${exchangeRate}</span>
            </div>
            <div class="currency-detail">
                <span class="detail-label">Custom:</span>
                <span class="detail-value">${currency.is_custom ? 'Yes' : 'No'}</span>
            </div>
        </div>
        <div class="currency-updated">
            Last updated: ${updatedDate} at ${updatedTime}
        </div>
    `;
    
    // Add event listeners
    const editBtn = dom.get('.edit', card);
    dom.on(editBtn, 'click', () => {
        editCurrency(app, currency.id);
    });
    
    // Add set base button event listener if not already base currency
    if (!isBaseCurrency) {
        const setBaseBtn = dom.get('.set-base', card);
        dom.on(setBaseBtn, 'click', () => {
            setBaseCurrency(app, currency.id);
        });
        
        // Add delete button event listener
        const deleteBtn = dom.get('.delete', card);
        dom.on(deleteBtn, 'click', () => {
            deleteCurrency(app, currency.id);
        });
    }
    
    return card;
}

/**
 * Filter currencies
 * @param {Object} app - Main application object
 */
function filterCurrencies(app) {
    const searchInput = dom.getById('currency-search');
    
    if (!searchInput) return;
    
    const searchTerm = searchInput.value.toLowerCase();
    
    // Get all currency cards
    const currencyCards = dom.getAll('.currency-card');
    
    // Filter currencies
    currencyCards.forEach(card => {
        const currencyId = parseInt(card.dataset.id);
        const currency = app.data.currencies.find(c => c.id === currencyId);
        
        if (!currency) return;
        
        // Check if currency matches search term
        const searchMatch = currency.name.toLowerCase().includes(searchTerm) || 
                           currency.iso_code.toLowerCase().includes(searchTerm);
        
        // Show or hide currency card
        if (searchMatch) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

/**
 * Set a currency as the base currency
 * @param {Object} app - Main application object
 * @param {number} currencyId - Currency ID to set as base
 */
async function setBaseCurrency(app, currencyId) {
    console.log(`Setting currency ${currencyId} as base currency`);
    
    try {
        // Update user's base currency
        const updatedUser = await api.setBaseCurrency(currencyId);
        
        // Update user data in app state
        app.data.user = updatedUser;
        
        // Show success message
        console.log(`Base currency updated successfully!`);
        
        // Reload currencies data to update UI
        await loadData(app);
    } catch (error) {
        console.error(`Error setting base currency to ${currencyId}:`, error);
        alert(`Error setting base currency: ${error.message}`);
    }
}

/**
 * Show currency modal for adding or editing a currency
 * @param {Object} app - Main application object
 * @param {number} [currencyId=null] - Currency ID for editing, null for adding
 */
function showCurrencyModal(app, currencyId = null) {
    // Get modal elements
    const modal = dom.getById('currency-modal');
    const modalTitle = dom.getById('currency-modal-title');
    const form = dom.getById('currency-form');
    const idInput = dom.getById('currency-id');
    
    // Clear form
    form.reset();
    
    // Set modal title and currency ID
    if (currencyId) {
        modalTitle.textContent = 'Edit Currency';
        idInput.value = currencyId;
        
        // Find currency
        const currency = app.data.currencies.find(c => c.id === currencyId);
        if (currency) {
            // Populate form
            dom.getById('currency-name').value = currency.name;
            dom.getById('currency-iso-code').value = currency.iso_code;
            dom.getById('currency-exchange-rate').value = currency.exchange_rate;
            dom.getById('currency-is-custom').checked = currency.is_custom;
            
            // Store current currency
            app.data.currentCurrency = currency;
        }
    } else {
        modalTitle.textContent = 'Add Currency';
        idInput.value = '';
        app.data.currentCurrency = null;
    }
    
    // Show modal
    dom.show(modal);
}

/**
 * Close all modals
 */
function closeAllModals() {
    dom.getAll('.modal').forEach(modal => {
        dom.hide(modal);
    });
}

/**
 * Save currency
 * @param {Object} app - Main application object
 */
async function saveCurrency(app) {
    // Get form data
    const currencyId = dom.getById('currency-id').value;
    
    // Create currency data object
    const currencyData = {
        name: dom.getById('currency-name').value,
        iso_code: dom.getById('currency-iso-code').value,
        exchange_rate: dom.getById('currency-exchange-rate').value,
        is_custom: dom.getById('currency-is-custom').checked
    };
    
    try {
        let savedCurrency;
        
        if (currencyId) {
            // Update existing currency
            savedCurrency = await api.updateCurrency(parseInt(currencyId), currencyData);
            console.log('Currency updated:', savedCurrency);
            
            // Update currency in data
            const index = app.data.currencies.findIndex(c => c.id === parseInt(currencyId));
            if (index !== -1) {
                app.data.currencies[index] = savedCurrency;
            }
        } else {
            // Create new currency
            savedCurrency = await api.createCurrency(currencyData);
            console.log('Currency created:', savedCurrency);
            
            // Add currency to data
            app.data.currencies.push(savedCurrency);
        }
        
        // Close modal
        closeAllModals();
        
        // Render currencies
        renderCurrencies(app);
    } catch (error) {
        console.error('Error saving currency:', error);
        alert(`Error saving currency: ${error.message}`);
    }
}

/**
 * Edit currency
 * @param {Object} app - Main application object
 * @param {number} currencyId - Currency ID
 */
function editCurrency(app, currencyId) {
    console.log(`Editing currency ${currencyId}`);
    showCurrencyModal(app, currencyId);
}

/**
 * Delete currency
 * @param {Object} app - Main application object
 * @param {number} currencyId - Currency ID
 */
function deleteCurrency(app, currencyId) {
    console.log(`Deleting currency ${currencyId}`);
    
    // Find currency
    const currency = app.data.currencies.find(c => c.id === currencyId);
    if (!currency) return;
    
    // Check if this is the base currency
    if (app.data.user && app.data.user.base_currency_id === currencyId) {
        alert('Cannot delete the base currency. Please set another currency as base first.');
        return;
    }
    
    // Set delete target
    app.data.deleteTarget = currencyId;
    
    // Show confirmation modal
    const confirmModal = dom.getById('currency-confirm-modal');
    const confirmMessage = dom.getById('currency-confirm-message');
    
    confirmMessage.textContent = `Are you sure you want to delete the currency "${currency.name} (${currency.iso_code})"?`;
    dom.show(confirmModal);
}

/**
 * Confirm delete currency
 * @param {Object} app - Main application object
 */
async function confirmDeleteCurrency(app) {
    const currencyId = app.data.deleteTarget;
    
    if (!currencyId) {
        closeAllModals();
        return;
    }
    
    try {
        // Delete currency
        await api.deleteCurrency(currencyId);
        console.log(`Currency ${currencyId} deleted`);
        
        // Remove currency from data
        app.data.currencies = app.data.currencies.filter(c => c.id !== currencyId);
        
        // Close modal
        closeAllModals();
        
        // Render currencies
        renderCurrencies(app);
    } catch (error) {
        console.error(`Error deleting currency ${currencyId}:`, error);
        alert(`Error deleting currency: ${error.message}`);
    }
} 