// background.js - Service Worker

chrome.runtime.onInstalled.addListener(() => {
    console.log('WishGenius extension installed');
    setupAlarm();
});

function setupAlarm() {
    chrome.alarms.create('priceCheck', { periodInMinutes: 360 });
}

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'priceCheck') {
        checkPriceDrops();
    }
});

async function checkPriceDrops() {
    try {
        const response = await fetch('http://localhost:8000/products/price-check');
        const data = await response.json();
        if (data.alerts && data.alerts.length > 0) {
            data.alerts.forEach(alert => {
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: 'icons/icon48.png',
                    title: '🔔 Price Drop Alert!',
                    message: `${alert.title} is now ${alert.newPrice} (was ${alert.oldPrice}) - Save ${alert.savings}!`
                });
            });
        }
    } catch (error) {
        console.log('Price check skipped - server not available');
    }
}

chrome.action.onClicked.addListener((tab) => {
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getTabInfo') {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                sendResponse({
                    url: tabs[0].url,
                    title: tabs[0].title,
                    id: tabs[0].id
                });
            }
        });
        return true;
    }

    if (request.action === 'showPriceAlert') {
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icons/icon48.png',
            title: request.title || 'WishGenius',
            message: request.message || 'Price update available'
        });
    }
});
