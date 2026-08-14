const SHEET_ID = '1kN5JdbL_LcFY5VqEaygEadElvDnPt7ibLxicKApaQUM';
const SHEET_URL = `https://opensheet.elk.sh/${SHEET_ID}/1`;
const TELEGRAM_USERNAME = 'tsmaksim';
const FREE_SHIPPING_THRESHOLD = 45000;

// Картинки очков (прозрачные PNG)
const GLASSES_IMAGES = {
    'gen 2': 'https://i.imgur.com/YqGAcgy.png',
    'gen1': 'https://i.imgur.com/YqGAcgy.png',
    'wayfarer': 'https://i.imgur.com/YqGAcgy.png',
    'oakley': 'https://i.imgur.com/8QZ5Q9L.png',
    'hstn': 'https://i.imgur.com/8QZ5Q9L.png',
    'default': 'https://i.imgur.com/8QZ5Q9L.png'
};

let allProducts = [];
let currentTab = 'instock';
let cart = JSON.parse(localStorage.getItem('cart')) || [];
let currentProduct = null;

// MediaPipe
let faceMesh = null;
let camera = null;
let tryOnActive = false;
let glassesImg = new Image();
let currentGlassesUrl = GLASSES_IMAGES['default'];

// ========== Утилиты ==========
function parsePrice(str) {
    if (!str) return 0;
    return parseInt(String(str).replace(/[^\d]/g, '')) || 0;
}

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast success show';
    setTimeout(() => toast.classList.remove('show'), 2800);
}

function getBadge(product) {
    if (!product.inStock) return null;
    if (product.stock === 1) return { text: 'Последний', class: 'badge-last' };
    if (product.name.toLowerCase().includes('gen 2')) return { text: 'Хит', class: 'badge-hit' };
    if (Math.random() > 0.65) return { text: 'Новинка', class: 'badge-new' };
    return null;
}

function getDeliveryText(inStock) {
    return inStock ? 'Отправим завтра' : 'Под заказ 7–14 дней';
}

function isGlasses(product) {
    const name = product.name.toLowerCase();
    return (
        name.includes('ray-ban') ||
        name.includes('rayban') ||
        name.includes('oakley') ||
        (name.includes('meta') && (name.includes('wayfarer') || name.includes('hstn') || name.includes('glasses') || name.includes('gen')))
    );
}

function getGlassesImage(product) {
    const name = product.name.toLowerCase();
    if (name.includes('gen 2') || name.includes('gen2')) return GLASSES_IMAGES['gen 2'];
    if (name.includes('gen 1') || name.includes('gen1')) return GLASSES_IMAGES['gen1'];
    if (name.includes('oakley') || name.includes('hstn')) return GLASSES_IMAGES['oakley'];
    if (name.includes('wayfarer')) return GLASSES_IMAGES['wayfarer'];
    return GLASSES_IMAGES['default'];
}

// ========== Таймер ==========
function startDiscountTimer() {
    let totalSeconds = 2 * 3600 + 15 * 60;
    function update() {
        const h = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
        const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
        const s = String(totalSeconds % 60).padStart(2, '0');
        document.getElementById('timer-text').textContent = `${h}:${m}:${s}`;
        if (totalSeconds > 0) totalSeconds--;
    }
    update();
    setInterval(update, 1000);
}

// ========== Загрузка товаров ==========
async function loadProducts() {
    try {
        const response = await fetch(SHEET_URL);
        const rows = await response.json();
        const map = new Map();

        rows.forEach(row => {
            const name = (row['Название'] || '').trim();
            if (!name || name.length < 3) return;

            const stock = parseInt(row['Остаток']) || 0;
            const recPrice = parsePrice(row['Рек. цена']);
            const finalPrice = recPrice > 0 ? recPrice + 3000 : 0;

            if (!map.has(name) || stock > 0) {
                map.set(name, {
                    id: name,
                    name: name,
                    price: finalPrice,
                    stock: stock,
                    inStock: stock > 0,
                    image: 'https://picsum.photos/seed/' + encodeURIComponent(name.substring(0, 25)) + '/600/600',
                    description: name
                });
            }
        });

        allProducts = Array.from(map.values()).filter(p => p.price > 0);
        document.getElementById('skeleton-loader').style.display = 'none';
        renderProducts();
    } catch (err) {
        console.error(err);
        document.getElementById('skeleton-loader').innerHTML = '<p style="grid-column:1/-1;text-align:center;color:#888;padding:40px;">Ошибка загрузки данных</p>';
    }
}

function switchTab(tab) {
    currentTab = tab;
    document.getElementById('tab-instock').classList.toggle('active', tab === 'instock');
    document.getElementById('tab-order').classList.toggle('active', tab === 'order');
    renderProducts();
}

function renderProducts() {
    const grid = document.getElementById('products-grid');
    grid.innerHTML = '';

    const filtered = allProducts.filter(p => currentTab === 'instock' ? p.inStock : !p.inStock);

    if (filtered.length === 0) {
        grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:#666;padding:50px;">
            ${currentTab === 'instock' ? 'Нет товаров в наличии' : 'Нет товаров под заказ'}
        </p>`;
        return;
    }

    filtered.forEach((product, index) => {
        const card = document.createElement('div');
        card.className = 'product-card';
        card.onclick = () => openProductModal(product);

        const badge = getBadge(product);
        const badgeHTML = badge ? `<div class="badge ${badge.class}">${badge.text}</div>` : '';
        const deliveryClass = product.inStock ? '' : 'order';
        const btnClass = product.inStock ? '' : 'out-of-stock';
        const btnText = product.inStock ? 'Выбрать' : 'Под заказ';

        card.innerHTML = `
            ${badgeHTML}
            <img src="${product.image}" alt="${product.name}" loading="lazy">
            <div class="product-info">
                <h3>${product.name}</h3>
                <div class="delivery ${deliveryClass}">${getDeliveryText(product.inStock)}</div>
                <div class="product-bottom">
                    <span class="price">${product.price.toLocaleString()} ₽</span>
                    <button class="${btnClass}" ${product.inStock ? '' : 'disabled'}>${btnText}</button>
                </div>
            </div>
        `;
        grid.appendChild(card);
        setTimeout(() => card.classList.add('show'), 40 + index * 35);
    });
}

function openProductModal(product) {
    currentProduct = product;

    document.getElementById('modal-image').src = product.image;
    document.getElementById('modal-title').textContent = product.name;
    document.getElementById('modal-description').textContent = product.description;
    document.getElementById('modal-price').textContent = product.price.toLocaleString() + ' ₽';

    const badgesEl = document.getElementById('modal-badges');
    const badge = getBadge(product);
    badgesEl.innerHTML = badge ? `<span class="badge ${badge.class}">${badge.text}</span>` : '';

    const deliveryEl = document.getElementById('modal-delivery');
    deliveryEl.textContent = getDeliveryText(product.inStock);
    deliveryEl.className = 'delivery-info' + (product.inStock ? '' : ' order');

    const btn = document.getElementById('modal-add-btn');
    if (product.inStock) {
        btn.textContent = 'В корзину';
        btn.disabled = false;
        btn.classList.remove('out-of-stock');
    } else {
        btn.textContent = 'Под заказ';
        btn.disabled = true;
        btn.classList.add('out-of-stock');
    }

    const tryOnBtn = document.querySelector('.try-on-btn');
    if (tryOnBtn) {
        tryOnBtn.style.display = isGlasses(product) ? 'block' : 'none';
    }

    renderSimilar(product);
    document.getElementById('product-modal').classList.add('active');
    document.getElementById('overlay').classList.add('active');
}

function renderSimilar(product) {
    const grid = document.getElementById('similar-grid');
    const similar = allProducts
        .filter(p => p.id !== product.id && p.inStock)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);

    grid.innerHTML = similar.map(p => `
        <div class="similar-item" onclick="openProductModal(allProducts.find(x => x.id === \`${p.id.replace(/`/g, '')}\`))">
            <img src="${p.image}" alt="">
            <p>${p.name}</p>
        </div>
    `).join('');
}

function closeProductModal() {
    document.getElementById('product-modal').classList.remove('active');
    document.getElementById('overlay').classList.remove('active');
}

function closeAll() {
    closeProductModal();
    document.getElementById('cart-sidebar').classList.remove('active');
    document.getElementById('overlay').classList.remove('active');
}

// ========== Корзина ==========
function addToCartFromModal() {
    if (!currentProduct || !currentProduct.inStock) return;

    const existing = cart.find(item => item.id === currentProduct.id);
    if (existing) {
        existing.quantity += 1;
        showToast('Количество увеличено');
    } else {
        cart.push({
            id: currentProduct.id,
            name: currentProduct.name,
            price: currentProduct.price,
            image: currentProduct.image,
            quantity: 1
        });
        showToast('Товар добавлен в корзину');
    }

    flyToCart(document.getElementById('modal-image'));
    saveCart();
    updateCartUI();
    closeProductModal();
}

function flyToCart(imgElement) {
    const cartIcon = document.querySelector('.cart-icon');
    if (!cartIcon || !imgElement) return;

    const imgRect = imgElement.getBoundingClientRect();
    const cartRect = cartIcon.getBoundingClientRect();

    const flying = document.createElement('img');
    flying.src = imgElement.src;
    flying.className = 'flying-img';
    flying.style.left = imgRect.left + 'px';
    flying.style.top = imgRect.top + 'px';
    flying.style.width = imgRect.width + 'px';
    flying.style.height = imgRect.height + 'px';
    document.body.appendChild(flying);

    requestAnimationFrame(() => {
        flying.style.left = (cartRect.left + cartRect.width / 2 - 20) + 'px';
        flying.style.top = cartRect.top + 'px';
        flying.style.width = '40px';
        flying.style.height = '40px';
        flying.style.opacity = '0.3';
    });

    setTimeout(() => flying.remove(), 900);
}

function saveCart() {
    localStorage.setItem('cart', JSON.stringify(cart));
}

function updateCartUI() {
    const cartItems = document.getElementById('cart-items');
    const cartCount = document.getElementById('cart-count');
    const cartTotal = document.getElementById('cart-total');

    const totalQty = cart.reduce((s, i) => s + i.quantity, 0);
    const totalSum = cart.reduce((s, i) => s + i.price * i.quantity, 0);

    cartCount.textContent = totalQty;

    const progress = Math.min((totalSum / FREE_SHIPPING_THRESHOLD) * 100, 100);
    document.getElementById('progress-fill').style.width = progress + '%';

    if (totalSum >= FREE_SHIPPING_THRESHOLD) {
        document.getElementById('progress-text').textContent = '🎉 Бесплатная доставка!';
    } else {
        const left = FREE_SHIPPING_THRESHOLD - totalSum;
        document.getElementById('progress-text').textContent = `Ещё ${left.toLocaleString()} ₽ до бесплатной доставки`;
    }

    if (cart.length === 0) {
        cartItems.innerHTML = '<p class="empty-cart">Корзина пуста</p>';
        cartTotal.textContent = '0';
        return;
    }

    cartItems.innerHTML = '';
    cart.forEach(item => {
        const el = document.createElement('div');
        el.className = 'cart-item';
        el.innerHTML = `
            <img src="${item.image}" alt="">
            <div class="cart-item-info">
                <h4>${item.name}</h4>
                <p>${item.price.toLocaleString()} ₽ × ${item.quantity}</p>
            </div>
            <button class="remove-btn" onclick="removeFromCart(\`${item.id.replace(/`/g, '')}\`)">✕</button>
        `;
        cartItems.appendChild(el);
    });

    cartTotal.textContent = totalSum.toLocaleString();
}

function removeFromCart(id) {
    cart = cart.filter(i => i.id !== id);
    saveCart();
    updateCartUI();
}

function toggleCart() {
    document.getElementById('cart-sidebar').classList.toggle('active');
    document.getElementById('overlay').classList.toggle('active');
}

function checkout() {
    if (cart.length === 0) {
        showToast('Корзина пуста');
        return;
    }

    let message = `🛒 *Новый заказ с сайта*\n\n`;
    let total = 0;

    cart.forEach((item, i) => {
        message += `${i + 1}. *${item.name}*\n`;
        message += `   ${item.quantity} шт. × ${item.price.toLocaleString()} ₽\n\n`;
        total += item.price * item.quantity;
    });

    message += `💰 *Итого: ${total.toLocaleString()} ₽*`;

    const url = `https://t.me/${TELEGRAM_USERNAME}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
    showToast('Открываем Telegram...');
}

function shareProduct() {
    if (!currentProduct) return;
    const text = `🕶️ ${currentProduct.name}\n💰 ${currentProduct.price.toLocaleString()} ₽\n\nСмотри в MetaGlasses`;

    if (navigator.share) {
        navigator.share({ title: currentProduct.name, text });
    } else {
        navigator.clipboard.writeText(text).then(() => showToast('Скопировано')).catch(() => {
            window.open(`https://t.me/share/url?url=&text=${encodeURIComponent(text)}`, '_blank');
        });
    }
}

function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.addEventListener('scroll', () => {
    const btn = document.getElementById('back-to-top');
    if (btn) {
        if (window.scrollY > 450) btn.classList.add('show');
        else btn.classList.remove('show');
    }
});

// ========== MEDIA PIPE — УЛУЧШЕННАЯ ПРИМЕРКА ==========

function onFaceMeshResults(results) {
    const canvas = document.getElementById('tryon-canvas');
    const ctx = canvas.getContext('2d');
    const video = document.getElementById('tryon-video');

    if (!video || !video.videoWidth) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];

        // Ключевые точки
        const leftEyeOuter  = landmarks[33];
        const rightEyeOuter = landmarks[263];

        const leftX  = leftEyeOuter.x * canvas.width;
        const leftY  = leftEyeOuter.y * canvas.height;
        const rightX = rightEyeOuter.x * canvas.width;
        const rightY = rightEyeOuter.y * canvas.height;

        const eyeDistance = Math.hypot(rightX - leftX, rightY - leftY);

        // === НАСТРОЙКИ ПОД РЕАЛЬНЫЕ RAY-BAN WAYFARER ===
        const scale = 2.95;                     // основной размер (увеличь если узко)
        const glassesWidth  = eyeDistance * scale;
        const glassesHeight = glassesWidth * 0.42;

        const centerX = (leftX + rightX) / 2;
        const centerY = (leftY + rightY) / 2 - (glassesHeight * 0.12);

        const angle = Math.atan2(rightY - leftY, rightX - leftX);

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(angle);

        if (glassesImg.complete && glassesImg.naturalWidth > 0) {
            ctx.drawImage(
                glassesImg,
                -glassesWidth / 2,
                -glassesHeight / 2,
                glassesWidth,
                glassesHeight
            );
        }

        ctx.restore();
    }

    ctx.restore();
}

async function initFaceMesh() {
    faceMesh = new FaceMesh({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
        }
    });

    faceMesh.setOptions({
        maxNumFaces: 1,
        refineLandmarks: true,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });

    faceMesh.onResults(onFaceMeshResults);
}

async function openTryOn() {
    if (!currentProduct || !isGlasses(currentProduct)) {
        showToast('Примерка доступна только для очков');
        return;
    }

    const modal = document.getElementById('tryon-modal');
    const video = document.getElementById('tryon-video');

    currentGlassesUrl = getGlassesImage(currentProduct);
    glassesImg = new Image();
    glassesImg.crossOrigin = 'anonymous';
    glassesImg.src = currentGlassesUrl;

    modal.classList.add('active');
    tryOnActive = true;

    if (!faceMesh) {
        await initFaceMesh();
    }

    camera = new Camera(video, {
        onFrame: async () => {
            if (tryOnActive && faceMesh) {
                await faceMesh.send({ image: video });
            }
        },
        width: 640,
        height: 480
    });

    camera.start()
        .catch(err => {
            console.error(err);
            showToast('Нет доступа к камере');
            closeTryOn();
        });
}

function closeTryOn() {
    tryOnActive = false;
    document.getElementById('tryon-modal').classList.remove('active');

    if (camera) {
        camera.stop();
        camera = null;
    }

    const video = document.getElementById('tryon-video');
    if (video && video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
        video.srcObject = null;
    }
}

// ========== Соц.доказательства ==========
const socialMessages = [
    'Кто-то только что добавил Ray-Ban Meta Gen 2 в корзину',
    'Покупатель из Москвы оформил заказ',
    'Товар «Oakley Meta» только что посмотрели',
    'Новый заказ на Elgato Wave XLR',
    'Кто-то примеряет очки прямо сейчас'
];

function showSocialProof() {
    const el = document.getElementById('social-proof');
    if (!el) return;
    const msg = socialMessages[Math.floor(Math.random() * socialMessages.length)];
    el.textContent = '👤 ' + msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 4500);
}

setInterval(() => {
    if (Math.random() > 0.4) showSocialProof();
}, 22000);

// ========== Частицы ==========
function initParticles() {
    const canvas = document.getElementById('particles');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let width, height;
    let particles = [];

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    }

    function createParticles() {
        particles = [];
        const count = Math.min(50, Math.floor(width / 30));
        for (let i = 0; i < count; i++) {
            particles.push({
                x: Math.random() * width,
                y: Math.random() * height,
                radius: Math.random() * 1.5 + 0.4,
                speedX: (Math.random() - 0.5) * 0.3,
                speedY: (Math.random() - 0.5) * 0.3,
                opacity: Math.random() * 0.4 + 0.1
            });
        }
    }

    function draw() {
        ctx.clearRect(0, 0, width, height);
        particles.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(5, 217, 232, ${p.opacity})`;
            ctx.fill();
            p.x += p.speedX;
            p.y += p.speedY;
            if (p.x < 0 || p.x > width) p.speedX *= -1;
            if (p.y < 0 || p.y > height) p.speedY *= -1;
        });
        requestAnimationFrame(draw);
    }

    resize();
    createParticles();
    draw();
    window.addEventListener('resize', () => {
        resize();
        createParticles();
    });
}

// ========== Запуск ==========
document.addEventListener('DOMContentLoaded', () => {
    loadProducts();
    updateCartUI();
    startDiscountTimer();
    initParticles();
    setTimeout(showSocialProof, 8000);
});