// content.js - Content Script for product data extraction

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'scrapeProductData') {
        const productData = scrapeProductData();
        sendResponse(productData);
    }
});

function scrapeProductData() {
    const selectors = {
        title: [
            '#productTitle',
            'h1 span[itemprop="name"]',
            '[data-asin] h1',
            '.product-title h1',
            'h1.product-title',
            '[data-testid="product-title"]',
            '.x-item-title__mainTitle',
            '.it-ttl',
            '.pdp-header__title',
            '.pdp-title',
            '[data-automation-id="product-title"]',
            '.product-name h1',
            '.page-title h1',
            'h1.title',
            'h1'
        ],
        price: [
            '.a-price .a-offscreen',
            '#priceblock_ourprice',
            '#priceblock_dealprice',
            '.a-price-whole',
            '[data-testid="price"]',
            '.x-price-primary span',
            '.it-price',
            '.pdp-price',
            '.product-price',
            '.price-display',
            '[data-automation-id="product-price"]',
            '.current-price',
            '.sale-price',
            '.price-value',
            '.Price::text',
            '[itemprop="price"]',
            '.price'
        ],
        seller: [
            '#sellerProfileTriggerId',
            '.seller-name',
            '.store-name',
            '[data-seller]',
            '.merchant-info a',
            '.shop-name',
            '.x-sellercard-atf__info__about-seller a',
            '.seller-info__name',
            '[data-testid="seller-name"]',
            '.sold-by',
            '.vendor-name',
            '.brand-name',
            '[itemprop="brand"]'
        ],
        rating: [
            '#acrPopover span.a-icon-alt',
            '#averageCustomerReviews .a-icon-alt',
            '[data-testid="rating"]',
            '.ebay-review-start-rating',
            '.rating',
            '.stars',
            '.product-rating',
            '[data-rating]',
            '[itemprop="ratingValue"]',
            '.review-rating',
            '.bvrRRatingValue'
        ]
    };

    const extractText = (selectorsArray) => {
        for (const selector of selectorsArray) {
            const element = document.querySelector(selector);
            if (element && element.textContent.trim()) {
                return element.textContent.trim();
            }
        }
        return null;
    };

    const title = extractText(selectors.title) || 'Product Title Not Found';
    const price = extractText(selectors.price) || 'Price Not Listed';
    const seller = extractText(selectors.seller) || document.domain;
    const rating = extractText(selectors.rating) || 'No Rating';

    const description = document.querySelector('#productDescription, .product-description, [data-testid="product-description"], .description, .pdp-description')?.textContent?.trim() || '';
    
    const image = document.querySelector('#landingImage, #imgTagWrapperId img, .pdp-image img, .product-image img, [data-testid="product-image"], [itemprop="image"]')?.src || '';

    return {
        title,
        price,
        seller,
        rating,
        image,
        description: description.substring(0, 500),
        url: window.location.href,
        domain: window.location.hostname,
        scrapedAt: new Date().toISOString()
    };
}
