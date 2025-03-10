/**
 * DOM Utility Functions
 * Helper functions for DOM manipulation
 */

/**
 * Get element by ID
 * @param {string} id - Element ID
 * @returns {HTMLElement|null} - Element or null if not found
 */
export function getById(id) {
    return document.getElementById(id);
}

/**
 * Get elements by selector
 * @param {string} selector - CSS selector
 * @param {HTMLElement} [parent=document] - Parent element
 * @returns {NodeList} - List of elements
 */
export function getAll(selector, parent = document) {
    return parent.querySelectorAll(selector);
}

/**
 * Get first element by selector
 * @param {string} selector - CSS selector
 * @param {HTMLElement} [parent=document] - Parent element
 * @returns {HTMLElement|null} - Element or null if not found
 */
export function get(selector, parent = document) {
    return parent.querySelector(selector);
}

/**
 * Create an element with attributes and children
 * @param {string} tag - Tag name
 * @param {Object} [attrs={}] - Attributes
 * @param {Array|string} [children=[]] - Children elements or text
 * @returns {HTMLElement} - Created element
 */
export function create(tag, attrs = {}, children = []) {
    const element = document.createElement(tag);
    
    // Set attributes
    Object.entries(attrs).forEach(([key, value]) => {
        if (key === 'className') {
            element.className = value;
        } else if (key === 'dataset') {
            Object.entries(value).forEach(([dataKey, dataValue]) => {
                element.dataset[dataKey] = dataValue;
            });
        } else if (key.startsWith('on') && typeof value === 'function') {
            element.addEventListener(key.substring(2).toLowerCase(), value);
        } else {
            element.setAttribute(key, value);
        }
    });
    
    // Add children
    if (Array.isArray(children)) {
        children.forEach(child => {
            if (child instanceof HTMLElement) {
                element.appendChild(child);
            } else {
                element.appendChild(document.createTextNode(child));
            }
        });
    } else {
        element.textContent = children;
    }
    
    return element;
}

/**
 * Show an element
 * @param {HTMLElement|string} element - Element or selector
 */
export function show(element) {
    const el = typeof element === 'string' ? get(element) : element;
    if (el) {
        el.classList.remove('hidden');
    }
}

/**
 * Hide an element
 * @param {HTMLElement|string} element - Element or selector
 */
export function hide(element) {
    const el = typeof element === 'string' ? get(element) : element;
    if (el) {
        el.classList.add('hidden');
    }
}

/**
 * Toggle element visibility
 * @param {HTMLElement|string} element - Element or selector
 */
export function toggle(element) {
    const el = typeof element === 'string' ? get(element) : element;
    if (el) {
        el.classList.toggle('hidden');
    }
}

/**
 * Empty an element (remove all children)
 * @param {HTMLElement|string} element - Element or selector
 */
export function empty(element) {
    const el = typeof element === 'string' ? get(element) : element;
    if (el) {
        while (el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }
}

/**
 * Add event listener
 * @param {HTMLElement|string} element - Element or selector
 * @param {string} event - Event name
 * @param {Function} callback - Event handler
 */
export function on(element, event, callback) {
    const el = typeof element === 'string' ? get(element) : element;
    if (el) {
        el.addEventListener(event, callback);
    }
}

/**
 * Remove event listener
 * @param {HTMLElement|string} element - Element or selector
 * @param {string} event - Event name
 * @param {Function} callback - Event handler
 */
export function off(element, event, callback) {
    const el = typeof element === 'string' ? get(element) : element;
    if (el) {
        el.removeEventListener(event, callback);
    }
}

/**
 * Show a notification message
 * @param {string} message - Message to display
 * @param {string} [type='info'] - Notification type (info, success, error, warning)
 * @param {number} [duration=3000] - Duration in milliseconds
 */
export function showNotification(message, type = 'info', duration = 3000) {
    // Check if notification container exists, create if not
    let container = getById('notification-container');
    if (!container) {
        container = create('div', { id: 'notification-container' });
        document.body.appendChild(container);
        
        // Add styles if not already in CSS
        const style = document.createElement('style');
        style.textContent = `
            #notification-container {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 9999;
                display: flex;
                flex-direction: column;
                gap: 10px;
                max-width: 300px;
            }
            .notification {
                padding: 12px 16px;
                border-radius: 4px;
                color: white;
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
                animation: notification-slide-in 0.3s ease-out forwards;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            .notification.closing {
                animation: notification-slide-out 0.3s ease-in forwards;
            }
            .notification-info {
                background-color: #2196F3;
            }
            .notification-success {
                background-color: #4CAF50;
            }
            .notification-warning {
                background-color: #FF9800;
            }
            .notification-error {
                background-color: #F44336;
            }
            .notification-close {
                background: none;
                border: none;
                color: white;
                font-size: 16px;
                cursor: pointer;
                margin-left: 10px;
                opacity: 0.7;
            }
            .notification-close:hover {
                opacity: 1;
            }
            @keyframes notification-slide-in {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes notification-slide-out {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    }
    
    // Create notification element
    const notification = create('div', { 
        className: `notification notification-${type}`
    });
    
    // Create message element
    const messageEl = create('div', { className: 'notification-message' }, message);
    notification.appendChild(messageEl);
    
    // Create close button
    const closeBtn = create('button', { 
        className: 'notification-close',
        onclick: () => closeNotification(notification)
    }, '×');
    notification.appendChild(closeBtn);
    
    // Add to container
    container.appendChild(notification);
    
    // Auto-remove after duration
    setTimeout(() => {
        closeNotification(notification);
    }, duration);
    
    // Helper function to close notification
    function closeNotification(notificationEl) {
        if (notificationEl.classList.contains('closing')) return;
        
        notificationEl.classList.add('closing');
        notificationEl.addEventListener('animationend', () => {
            if (notificationEl.parentNode) {
                notificationEl.parentNode.removeChild(notificationEl);
            }
        });
    }
}

/**
 * Escape HTML special characters
 * @param {string} text - Text to escape
 * @returns {string} - Escaped text
 */
export function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
} 