from fastapi import FastAPI, Request, Form, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, Any, List
import uuid
import json
import os
import sys
from datetime import datetime, timedelta
from fastapi.staticfiles import StaticFiles


app = FastAPI(title="WishGenius - Price Tracker & Wishlist API")

app.mount("/static", StaticFiles(directory="static"), name="static")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_TEMPLATES_DIR = os.path.join(_BASE_DIR, "templates")
templates = Jinja2Templates(directory=_TEMPLATES_DIR)

users_db = {}
products_db = {}
sellers_db = {
    "amazon.com": {
        "name": "Amazon",
        "info": "World's largest online retailer and marketplace",
        "trust": "A+ rated seller with 30-day return policy and Amazon Prime free shipping.",
        "shipping": "Free 2-day shipping for Prime members. Standard 5-7 days otherwise.",
        "returns": "Easy 30-day return window on most items. Pre-paid labels provided.",
        "founded": "1994",
        "customers": "300M+ active customers worldwide"
    },
    "ebay.com": {
        "name": "eBay",
        "info": "Global marketplace for new & used goods with auction & buy-now formats",
        "trust": "Buyer Protection covers eligible purchases up to $10,000.",
        "shipping": "Varies by seller. Many offer free economy shipping (3-10 days).",
        "returns": "Return policy set by individual seller. eBay Money Back Guarantee backs eligible orders.",
        "founded": "1995",
        "customers": "138M+ active buyers worldwide"
    },
    "etsy.com": {
        "name": "Etsy",
        "info": "Marketplace for handmade, vintage, and custom creative goods",
        "trust": "Etsy Purchase Protection covers eligible orders for full refund + shipping.",
        "shipping": "Varies by artisan seller. Most items ship within 1-3 business days.",
        "returns": "Return policy set by individual shop. Etsy Support mediates disputes.",
        "founded": "2005",
        "customers": "95M+ active buyers, 7.5M+ sellers"
    },
    "bestbuy.com": {
        "name": "Best Buy",
        "info": "Leading consumer electronics retailer with Geek Squad support",
        "trust": "Authorized retailer with manufacturer warranty. Low price guarantee matches competitors.",
        "shipping": "Free 2-day shipping on orders $35+. Same-day delivery available in many areas.",
        "returns": "15-day return period on most items (30-day for My Best Buy members).",
        "founded": "1966",
        "customers": "100M+ annual visitors to stores and website"
    },
    "target.com": {
        "name": "Target",
        "info": "General merchandise retailer known for wide selection and stylish exclusives",
        "trust": "Target-owned brands backed by quality guarantee. Price match within 14 days.",
        "shipping": "Free 2-day shipping on orders $35+. Target Circle members get free standard shipping.",
        "returns": "Most items: 90 days. Electronics and registry items: 30 days. Opened items accepted.",
        "founded": "1902",
        "customers": "200M+ annual store visitors"
    },
    "walmart.com": {
        "name": "Walmart",
        "info": "World's largest retailer with grocery, general merchandise, and marketplace",
        "trust": "Walmart+ membership benefits. Savings Catcher matches advertised prices.",
        "shipping": "Free 2-day shipping on orders $35+. NextDay delivery available in select areas.",
        "returns": "90-day return window on most items. Free in-store or curbside returns.",
        "founded": "1962",
        "customers": "265M+ weekly customers worldwide"
    },
    "default": {
        "name": "Online Seller",
        "info": "Independent online store or marketplace listing",
        "trust": "Check seller reviews and return policy before purchasing. Use insured payment methods.",
        "shipping": "Shipping speed and cost vary by seller. Look for free shipping thresholds.",
        "returns": "Return policy varies - check product page details before purchase.",
        "founded": "N/A",
        "customers": "N/A"
    }
}

class ProductData(BaseModel):
    title: str
    seller: str
    price: str
    rating: str
    image: Optional[str] = ""
    description: Optional[str] = ""
    url: str

class UserAuth(BaseModel):
    email: str
    password: str

class TokenResponse(BaseModel):
    token: str
    user_id: str

active_tokens = {}

def get_seller_info(url: str) -> Dict[str, Any]:
    domain = url.split('/')[2] if len(url.split('/')) > 2 else url
    
    for seller_domain, info in sellers_db.items():
        if seller_domain in domain:
            return info
    
    return sellers_db["default"]

def parse_price(price_str: str) -> Optional[float]:
    try:
        cleaned = price_str.replace('$', '').replace(',', '').replace(' USD', '').strip()
        return float(cleaned.split()[0])
    except (ValueError, AttributeError):
        return None

def generate_product_summary(product_data: ProductData) -> str:
    price_num = parse_price(product_data.price)
    price_tip = ""
    if price_num:
        if price_num < 50:
            price_tip = f"Great entry-point price at ${price_num:.2f} — low commitment to try it out."
        elif price_num < 200:
            price_tip = f"Priced at ${price_num:.2f} — solid mid-range. Consider waiting for a 10-15% sale."
        else:
            price_tip = f"Premium price point at ${price_num:.2f}. Track for seasonal sales (Black Friday, Prime Day) for best savings."
    else:
        price_tip = "Enable price tracking to catch the best deal."

    return f"{product_data.title} from {product_data.seller}. {price_tip} Rating: {product_data.rating}."

def check_price_drops() -> List[Dict[str, Any]]:
    alerts = []
    for pid, product in products_db.items():
        if product.get("priceHistory") and len(product["priceHistory"]) >= 2:
            old_price = parse_price(product["priceHistory"][-2]["price"])
            new_price = parse_price(product["priceHistory"][-1]["price"])
            if old_price and new_price and new_price < old_price:
                savings_pct = round(((old_price - new_price) / old_price) * 100)
                alerts.append({
                    "title": product["title"],
                    "oldPrice": product["priceHistory"][-2]["price"],
                    "newPrice": product["priceHistory"][-1]["price"],
                    "savings": f"{savings_pct}%"
                })
    return alerts

@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "WishGenius API", "timestamp": datetime.utcnow().isoformat() + "Z"}

@app.get("/", response_class=HTMLResponse)
async def root(request: Request):
    context = {"request": request, "service": "WishGenius API", "endpoints": [
        {"method": "GET", "path": "/login", "desc": "Extension login page"},
        {"method": "GET", "path": "/dashboard", "desc": "Main wishlist dashboard"},
        {"method": "GET", "path": "/seller-profile", "desc": "Seller trust & shipping info"},
        {"method": "POST", "path": "/product-tracker", "desc": "Analyze product & pricing"},
        {"method": "POST", "path": "/products/save", "desc": "Save product to wishlist"},
        {"method": "GET", "path": "/products", "desc": "List all saved products"},
        {"method": "GET", "path": "/products/price-check", "desc": "Check for price drop alerts"},
        {"method": "GET", "path": "/health", "desc": "Health check (for extension ping)"}
    ]}
    html = """
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>WishGenius API</title>
</head>
<body class="bg-gray-50 min-h-screen">
<div class="max-w-2xl mx-auto p-8">
<div class="bg-white rounded-xl shadow-sm p-8 border border-gray-100">
<div class="flex items-center mb-6">
<div class="w-14 h-14 rounded-xl bg-emerald-600 flex items-center justify-center text-white text-2xl font-bold mr-4">W</div>
<div><h1 class="text-2xl font-bold text-gray-800">WishGenius API</h1>
<p class="text-gray-500">Smart shopping wishlist & price-drop tracker backend</p></div></div>
<div class="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
<p class="text-sm text-emerald-800"><strong>Status:</strong> ✅ Running — Chrome extension can now connect.</p>
</div>
<h2 class="font-semibold text-gray-700 mb-3">Available Endpoints</h2>
<div class="space-y-2">
"""
    for ep in context["endpoints"]:
        color = "bg-emerald-100 text-emerald-700" if ep["method"]=="GET" else "bg-blue-100 text-blue-700"
        html += f'<div class="flex items-center p-3 bg-gray-50 rounded-md"><span class="text-xs font-mono font-bold px-2 py-1 rounded mr-3 {color}">{ep["method"]}</span><code class="text-sm font-mono text-gray-800 mr-auto">{ep["path"]}</code><span class="text-xs text-gray-500">{ep["desc"]}</span></div>'
    html += """
</div>
<div class="mt-8 pt-6 border-t border-gray-200">
<h3 class="font-semibold text-gray-700 mb-2">Quick Start</h3>
<ol class="list-decimal list-inside space-y-1 text-sm text-gray-600">
<li>Open <code class="bg-gray-100 px-1 rounded">chrome://extensions</code> in Chrome</li>
<li>Enable <strong>Developer mode</strong> (top-right)</li>
<li>Click <strong>Load unpacked</strong> and select the <code class="bg-gray-100 px-1 rounded">extension/</code> folder</li>
<li>Navigate to any Amazon/eBay product page and click the WishGenius icon</li>
</ol></div></div></div></body></html>"""
    return HTMLResponse(html)

@app.get("/login", response_class=HTMLResponse)
async def login_page(request: Request):
    return templates.TemplateResponse(request, "login.html", {})

@app.get("/dashboard", response_class=HTMLResponse)
async def dashboard(request: Request, url: Optional[str] = None):
    saved_count = len(products_db)
    alerts_count = len(check_price_drops())
    total_value = 0.0
    for p in products_db.values():
        pn = parse_price(p.get("price", "$0"))
        if pn:
            total_value += pn
    
    context = {
        "request": request,
        "current_url": url or "https://example.com",
        "user_name": "Shopper",
        "saved_count": saved_count,
        "alerts_count": alerts_count,
        "total_value": f"${total_value:,.2f}" if total_value > 0 else "$0.00",
        "recent_products": list(products_db.values())[-3:]
    }
    return templates.TemplateResponse(request, "dashboard.html", context)

@app.get("/seller-profile", response_class=HTMLResponse)
async def seller_profile(request: Request, url: Optional[str] = None):
    seller_info = get_seller_info(url or "default")
    context = {
        "request": request,
        "seller": seller_info,
        "current_url": url or "https://example.com"
    }
    return templates.TemplateResponse(request, "seller_profile.html", context)

@app.post("/product-tracker", response_class=HTMLResponse)
async def product_tracker(request: Request):
    body = await request.json()
    product_data = body.get("productData", {})
    url = body.get("url", "")
    
    product_obj = ProductData(
        title=product_data.get("title", "Unknown"),
        seller=product_data.get("seller", "Unknown"),
        price=product_data.get("price", "Not listed"),
        rating=product_data.get("rating", "No rating"),
        image=product_data.get("image", ""),
        description=product_data.get("description", ""),
        url=url
    )
    
    summary = generate_product_summary(product_obj)
    price_num = parse_price(product_obj.price)
    suggested_budget = (price_num * 0.85) if price_num else None
    seller_info = get_seller_info(url)
    
    sample_price_history = []
    if price_num:
        sample_price_history = [
            {"date": (datetime.now() - timedelta(days=30)).strftime("%b %d"), "price": f"${price_num * 1.1:.2f}"},
            {"date": (datetime.now() - timedelta(days=14)).strftime("%b %d"), "price": f"${price_num * 1.05:.2f}"},
            {"date": datetime.now().strftime("%b %d"), "price": product_obj.price}
        ]
    
    context = {
        "request": request,
        "product": product_data,
        "summary": summary,
        "suggested_budget": f"${suggested_budget:.2f}" if suggested_budget else "N/A",
        "price_history": sample_price_history,
        "seller_info": seller_info,
        "current_url": url
    }
    return templates.TemplateResponse(request, "product_tracker.html", context)

@app.get("/settings", response_class=HTMLResponse)
async def settings(request: Request):
    return templates.TemplateResponse(request, "settings.html", {"request": request})

@app.post("/auth/email")
async def email_auth(auth_data: UserAuth):
    if auth_data.email and auth_data.password:
        token = str(uuid.uuid4())
        user_id = str(uuid.uuid4())
        
        active_tokens[token] = {
            "user_id": user_id,
            "email": auth_data.email,
            "created_at": datetime.now()
        }
        
        return TokenResponse(token=token, user_id=user_id)
    
    raise HTTPException(status_code=401, detail="Invalid credentials")

@app.post("/products/save")
async def save_product(product_data: ProductData):
    product_id = str(uuid.uuid4())
    price_num = parse_price(product_data.price)
    
    price_history_entry = {
        "date": datetime.now().isoformat(),
        "price": product_data.price
    }
    
    products_db[product_id] = {
        "id": product_id,
        "title": product_data.title,
        "seller": product_data.seller,
        "price": product_data.price,
        "rating": product_data.rating,
        "image": product_data.image,
        "description": product_data.description,
        "url": product_data.url,
        "saved_at": datetime.now().isoformat(),
        "status": "watching",
        "targetPrice": f"${price_num * 0.85:.2f}" if price_num else None,
        "priceHistory": [price_history_entry]
    }
    
    return {"success": True, "product_id": product_id, "message": "Added to wishlist - price tracking active"}

@app.get("/products")
async def get_saved_products():
    return {"products": list(products_db.values())}

@app.get("/products/price-check")
async def price_check_endpoint():
    alerts = check_price_drops()
    return {"checked_at": datetime.now().isoformat(), "alerts": alerts, "total_tracked": len(products_db)}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now().isoformat(), "service": "WishGenius API"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
