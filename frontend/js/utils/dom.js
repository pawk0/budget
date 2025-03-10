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