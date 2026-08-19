// popup.js
const API_BASE = 'http://localhost:8000';

class WishGeniusApp {
    constructor() {
        this.init();
    }

    async init() {
        try {
            const serverAlive = await this.pingServer();
            if (!serverAlive) {
                this.showServerOffline();
                return;
            }

            const isAuthenticated = await this.checkAuth();
            if (isAuthenticated) {
                await this.loadDashboard();
            } else {
                await this.loadLogin();
            }
        } catch (error) {
            console.error('Initialization error:', error);
            this.showServerOffline();
        }
    }

    async pingServer() {
        try {
            const tryFetch = async (path) => {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 2500);
                try {
                    const response = await fetch(`${API_BASE}${path}`, { signal: controller.signal, cache: 'no-store' });
                    clearTimeout(timeoutId);
                    return response.ok;
                } catch {
                    clearTimeout(timeoutId);
                    return false;
                }
            };
            const healthOk = await tryFetch('/health');
            if (healthOk) return true;
            return await tryFetch('/');
        } catch {
            return false;
        }
    }

    showServerOffline() {
        document.getElementById('app').innerHTML = `
            <div class="p-6 text-center">
                <div class="w-16 h-16 mx-auto mb-4 bg-red-100 rounded-full flex items-center justify-center">
                    <svg class="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                </div>
                <h2 class="text-lg font-semibold text-gray-800 mb-2">Backend Server is Offline</h2>
                <p class="text-sm text-gray-500 mb-4">
                    WishGenius needs its FastAPI backend running to work. Start it in PowerShell:
                </p>
                <div class="bg-gray-900 border border-gray-800 rounded-md p-3 text-left mb-4 text-left">
                    <p class="text-xs text-emerald-400 font-mono leading-relaxed whitespace-pre-wrap"># Activate venv:
.\.venv\Scripts\Activate.ps1

# Start server:
$env:PYTHONPATH = "src"
uvicorn wishgenius.main:app --host 0.0.0.0 --port 8000 --reload</p>
                </div>
                <button 
                    onclick="location.reload()"
                    class="w-full py-2 px-4 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-md text-sm"
                >
                    Retry Connection
                </button>
            </div>
        `;
    }

    async checkAuth() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['auth_token'], (result) => {
                resolve(!!result.auth_token);
            });
        });
    }

    async loadLogin() {
        try {
            const response = await fetch(`${API_BASE}/login`);
            if (!response.ok) throw new Error('Login page failed');
            const html = await response.text();
            document.getElementById('app').innerHTML = html;
            this.attachEventListeners();
        } catch (error) {
            this.showServerOffline();
        }
    }

    async loadDashboard() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const response = await fetch(`${API_BASE}/dashboard?url=${encodeURIComponent(tab.url)}`);
            if (!response.ok) throw new Error('Dashboard failed');
            const html = await response.text();
            document.getElementById('app').innerHTML = html;
            this.attachEventListeners();
        } catch (error) {
            this.showServerOffline();
        }
    }

    async loadSellerProfile() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const response = await fetch(`${API_BASE}/seller-profile?url=${encodeURIComponent(tab.url)}`);
            if (!response.ok) throw new Error('Seller profile failed');
            const html = await response.text();
            document.getElementById('app').innerHTML = html;
            this.attachEventListeners();
        } catch (error) {
            this.showServerOffline();
        }
    }

    async loadProductTracker() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const productData = await this.scrapeProductData(tab);
            
            const response = await fetch(`${API_BASE}/product-tracker`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ productData, url: tab.url })
            });
            if (!response.ok) throw new Error('Product tracker failed');
            const html = await response.text();
            document.getElementById('app').innerHTML = html;
            this.attachEventListeners();
        } catch (error) {
            this.showServerOffline();
        }
    }

    async scrapeProductData(tab) {
        return new Promise((resolve) => {
            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                function: () => {
                    const title = document.querySelector('#productTitle, h1 span, [data-asin] h1, .product-title h1, h1')?.textContent?.trim() || 
                                 document.querySelector('[data-testid="product-title"]')?.textContent?.trim() ||
                                 'Product Title Not Found';
                    
                    const price = document.querySelector('.a-price .a-offscreen, #priceblock_ourprice, .price, [data-testid="price"]')?.textContent?.trim() ||
                                  document.querySelector('.x-price-primary, .it-price, .pdp-price, .product-price')?.textContent?.trim() ||
                                  'Price Not Listed';
                    
                    const seller = document.querySelector('#sellerProfileTriggerId, .seller-name, .store-name, [data-seller]')?.textContent?.trim() ||
                                   document.querySelector('.merchant-info a, .shop-name')?.textContent?.trim() ||
                                   'Seller Not Found';
                    
                    const rating = document.querySelector('#acrPopover span.a-icon-alt, .rating, [data-testid="rating"]')?.textContent?.trim() ||
                                   document.querySelector('.stars, .product-rating')?.textContent?.trim() ||
                                   'No Rating';

                    return { title, price, seller, rating };
                }
            }, (results) => {
                resolve(results[0]?.result || {
                    title: 'Product Title Not Found',
                    price: 'Price Not Listed',
                    seller: 'Seller Not Found',
                    rating: 'No Rating'
                });
            });
        });
    }

    async loadSettings() {
        try {
            const response = await fetch(`${API_BASE}/settings`);
            if (!response.ok) throw new Error('Settings failed');
            const html = await response.text();
            document.getElementById('app').innerHTML = html;
            this.attachEventListeners();
        } catch (error) {
            this.showServerOffline();
        }
    }

    async openSidebar() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.sidePanel.open({ windowId: tab.windowId });
        window.close();
    }    

    attachEventListeners() {
        const app = document.getElementById('app');
        if (!app) return;
        
        app.addEventListener('click', (e) => {
            if (e.target.closest('[data-action="google-login"]')) {
                this.handleGoogleLogin();
            }
        });

        app.addEventListener('click', (e) => {
            if (e.target.closest('[data-action="email-login"]')) {
                this.handleEmailLogin();
            }
        });

        app.addEventListener('click', (e) => {
            if (e.target.closest('[data-action="show-seller-profile"]')) {
                this.loadSellerProfile();
            } else if (e.target.closest('[data-action="show-product-tracker"]')) {
                this.loadProductTracker();
            } else if (e.target.closest('[data-action="show-dashboard"]')) {
                this.loadDashboard();
            } else if (e.target.closest('[data-action="show-settings"]')) {
                this.loadSettings();
            } else if (e.target.closest('[data-action="logout"]')) {
                this.handleLogout();
            } else if (e.target.closest('[data-action="toggle-sidebar"]')) {
                this.openSidebar();
            }
        });

        app.addEventListener('click', async (e) => {
            if (e.target.closest('[data-action="save-product"]')) {
                await this.saveProduct();
            }
        });
    }

    async handleGoogleLogin() {
        try {
            const token = await new Promise((resolve, reject) => {
                chrome.identity.getAuthToken({ interactive: true }, (token) => {
                    if (chrome.runtime.lastError) {
                        reject(chrome.runtime.lastError);
                    } else {
                        resolve(token);
                    }
                });
            });

            chrome.storage.local.set({ auth_token: token }, () => {
                this.loadDashboard();
            });
        } catch (error) {
            console.error('Google login failed:', error);
            alert('Google login requires a valid OAuth client ID in manifest.json. Use email login for now.');
        }
    }

    async handleEmailLogin() {
        const email = document.querySelector('input[name="email"]')?.value;
        const password = document.querySelector('input[name="password"]')?.value;

        if (!email || !password) {
            alert('Please enter email and password');
            return;
        }

        try {
            const response = await fetch(`${API_BASE}/auth/email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();
            if (data.token) {
                chrome.storage.local.set({ auth_token: data.token }, () => {
                    this.loadDashboard();
                });
            } else {
                alert('Login failed');
            }
        } catch (error) {
            console.error('Email login failed:', error);
            alert('Login failed - check server is running');
        }
    }

    async saveProduct() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const productData = await this.scrapeProductData(tab);
        
        try {
            const response = await fetch(`${API_BASE}/products/save`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...productData, url: tab.url })
            });

            if (response.ok) {
                this.showNotification('Added to wishlist! Price tracking activated.');
                setTimeout(() => this.loadDashboard(), 1500);
            }
        } catch (error) {
            console.error('Save product failed:', error);
            alert('Could not save - is the backend running?');
        }
    }

    async handleLogout() {
        chrome.storage.local.remove(['auth_token'], () => {
            this.loadLogin();
        });
    }

    showNotification(message) {
        const notification = document.createElement('div');
        notification.className = 'fixed top-4 right-4 bg-green-500 text-white px-4 py-2 rounded shadow-lg z-50';
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.remove();
        }, 3000);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new WishGeniusApp();
});
