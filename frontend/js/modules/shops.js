/**
 * Shops Module
 * Handles shops management
 */

import api from '../api/index.js';
import * as dom from '../utils/dom.js';

/**
 * Initialize shops module
 * @param {Object} app - Main application object
 */
export function init(app) {
    setupEventListeners(app);
}

/**
 * Load shops data
 * @param {Object} app - Main application object
 */
export async function loadData(app) {
    try {
        // Show loading indicator
        const shopsList = dom.get('.shops-list');
        
        if (shopsList) {
            dom.empty(shopsList);
            shopsList.innerHTML = '<div class="loading-indicator">Loading shops...</div>';
        }
        
        // Load shops
        const shops = await api.getShops();
        app.data.shops = shops || [];
        
        // Render shops
        renderShops(app);
        
    } catch (error) {
        console.error('Error loading shops data:', error);
        dom.showNotification('Error loading shops data. Please try again.', 'error');
    }
}

/**
 * Setup shops event listeners
 * @param {Object} app - Main application object
 */
function setupEventListeners(app) {
    // Add shop button
    const addShopBtn = dom.getById('add-shop-btn');
    if (addShopBtn) {
        dom.on(addShopBtn, 'click', () => {
            showShopModal(app);
        });
    }
    
    // Shop search
    const shopSearch = dom.getById('shop-search');
    if (shopSearch) {
        dom.on(shopSearch, 'input', () => {
            filterShops(app);
        });
    }
    
    // Shop form
    const shopForm = dom.getById('shop-form');
    if (shopForm) {
        dom.on(shopForm, 'submit', (e) => {
            e.preventDefault();
            saveShop(app);
        });
    }
    
    // Close modal buttons
    dom.getAll('.close-modal, .cancel-modal').forEach(btn => {
        dom.on(btn, 'click', () => {
            closeAllModals();
        });
    });
    
    // Confirm delete button
    const confirmDeleteBtn = dom.getById('shop-confirm-delete-btn');
    if (confirmDeleteBtn) {
        dom.on(confirmDeleteBtn, 'click', () => {
            confirmDelete(app);
        });
    }
}

/**
 * Render shops
 * @param {Object} app - Main application object
 */
function renderShops(app) {
    const shopsList = dom.get('.shops-list');
    const emptyState = dom.getById('shops-empty');
    
    if (!shopsList) return;
    
    // Clear shops list
    dom.empty(shopsList);
    
    // Check if there are shops
    if (!app.data.shops || app.data.shops.length === 0) {
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Render each shop
    app.data.shops.forEach(shop => {
        const shopCard = createShopCard(app, shop);
        shopsList.appendChild(shopCard);
    });
}

/**
 * Create shop card
 * @param {Object} app - Main application object
 * @param {Object} shop - Shop data
 * @returns {HTMLElement} - Shop card element
 */
function createShopCard(app, shop) {
    const card = document.createElement('div');
    card.className = 'card shop-card';
    card.dataset.id = shop.id;
    
    card.innerHTML = `
        <div class="card-header">
            <h4>🏪 ${dom.escapeHtml(shop.name)}</h4>
            <div class="card-actions">
                <button class="btn icon-btn edit-shop-btn" data-id="${shop.id}" title="Edit Shop">
                    ✏️
                </button>
                <button class="btn icon-btn delete-shop-btn" data-id="${shop.id}" title="Delete Shop">
                    🗑️
                </button>
            </div>
        </div>
        <div class="card-body">
            ${shop.note ? `<p class="note">${dom.escapeHtml(shop.note)}</p>` : ''}
        </div>
    `;
    
    // Add event listeners
    const editBtn = card.querySelector('.edit-shop-btn');
    dom.on(editBtn, 'click', () => {
        editShop(app, shop.id);
    });
    
    const deleteBtn = card.querySelector('.delete-shop-btn');
    dom.on(deleteBtn, 'click', () => {
        showDeleteConfirmation(app, shop.id, shop.name);
    });
    
    return card;
}

/**
 * Filter shops based on search input
 * @param {Object} app - Main application object
 */
function filterShops(app) {
    const searchInput = dom.getById('shop-search');
    const searchTerm = searchInput.value.toLowerCase().trim();
    
    const shopsList = dom.get('.shops-list');
    const emptyState = dom.getById('shops-empty');
    
    if (!shopsList) return;
    
    // Clear shops list
    dom.empty(shopsList);
    
    // Filter shops
    const filteredShops = app.data.shops.filter(shop => 
        shop.name.toLowerCase().includes(searchTerm) ||
        (shop.note && shop.note.toLowerCase().includes(searchTerm))
    );
    
    // Check if there are filtered shops
    if (filteredShops.length === 0) {
        emptyState.innerHTML = '<p>No shops match your search. Try a different term or add a new shop.</p>';
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Render filtered shops
    filteredShops.forEach(shop => {
        const shopCard = createShopCard(app, shop);
        shopsList.appendChild(shopCard);
    });
}

/**
 * Show shop modal for adding a new shop
 * @param {Object} app - Main application object
 */
function showShopModal(app) {
    // Reset form
    const shopForm = dom.getById('shop-form');
    shopForm.reset();
    
    // Clear hidden ID field
    dom.getById('shop-id').value = '';
    
    // Set modal title
    dom.getById('shop-modal-title').textContent = 'Add Shop';
    
    // Show modal
    dom.show(dom.getById('shop-modal'));
}

/**
 * Show shop modal for editing an existing shop
 * @param {Object} app - Main application object
 * @param {number} shopId - Shop ID
 */
function editShop(app, shopId) {
    // Find shop
    const shop = app.data.shops.find(s => s.id === shopId);
    if (!shop) {
        dom.showNotification('Shop not found.', 'error');
        return;
    }
    
    // Set form values
    dom.getById('shop-id').value = shop.id;
    dom.getById('shop-name').value = shop.name;
    dom.getById('shop-note').value = shop.note || '';
    
    // Set modal title
    dom.getById('shop-modal-title').textContent = 'Edit Shop';
    
    // Show modal
    dom.show(dom.getById('shop-modal'));
}

/**
 * Save shop (create or update)
 * @param {Object} app - Main application object
 */
async function saveShop(app) {
    try {
        // Get form values
        const shopId = dom.getById('shop-id').value;
        const name = dom.getById('shop-name').value;
        const note = dom.getById('shop-note').value;
        
        // Prepare shop data
        const shopData = {
            name,
            note
        };
        
        let shop;
        
        // Create or update shop
        if (shopId) {
            // Update existing shop
            shop = await api.updateShop(parseInt(shopId), shopData);
            dom.showNotification('Shop updated successfully.', 'success');
        } else {
            // Create new shop
            shop = await api.createShop(shopData);
            dom.showNotification('Shop created successfully.', 'success');
        }
        
        // Close modal
        closeAllModals();
        
        // Reload shops data
        await loadData(app);
        
    } catch (error) {
        console.error('Error saving shop:', error);
        dom.showNotification('Error saving shop. Please try again.', 'error');
    }
}

/**
 * Show delete confirmation modal
 * @param {Object} app - Main application object
 * @param {number} shopId - Shop ID
 * @param {string} shopName - Shop name
 */
function showDeleteConfirmation(app, shopId, shopName) {
    // Set shop ID as data attribute
    const confirmModal = dom.getById('shop-confirm-modal');
    confirmModal.dataset.id = shopId;
    
    // Set confirmation message
    dom.getById('shop-confirm-message').textContent = `Are you sure you want to delete "${shopName}"?`;
    
    // Show modal
    dom.show(confirmModal);
}

/**
 * Confirm and execute shop deletion
 * @param {Object} app - Main application object
 */
async function confirmDelete(app) {
    try {
        // Get shop ID from data attribute
        const confirmModal = dom.getById('shop-confirm-modal');
        const shopId = parseInt(confirmModal.dataset.id);
        
        // Delete shop
        await api.deleteShop(shopId);
        
        // Close modal
        closeAllModals();
        
        // Show success message
        dom.showNotification('Shop deleted successfully.', 'success');
        
        // Reload shops data
        await loadData(app);
        
    } catch (error) {
        console.error('Error deleting shop:', error);
        dom.showNotification('Error deleting shop. Please try again.', 'error');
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