// app.js — Joinnus-style frontend (mismo comportamiento que antes)

const URL_DATA = "events.json";
const pageSize = 10;

let state = {
  events: [],
  filtered: [],
  view: "grid",
  page: 1,
  cart: loadJSON("cart") || [],
  favorites: loadJSON("favorites") || []
};

// -------- storage helpers
function saveJSON(k,v){ localStorage.setItem(k, JSON.stringify(v)); }
function loadJSON(k){ try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }

// -------- load data
async function loadData(){
  try{
    const res = await fetch(URL_DATA);
    if(!res.ok) throw new Error("no data");
    state.events = await res.json();
  }catch(e){
    console.warn("No se cargó data/events.json — usando demo");
    state.events = [{
      id:"evt-demo",title:"Evento Demo",category:"musica",artists:["Artista X"],city:"Lima",venue:"Lugar",datetime:"2025-12-01T20:00:00-05:00",
      priceFrom:120,currency:"PEN",stock:500,soldOut:false,popularity:50,images:["/assets/placeholder.jpg"],policies:{age:"Todas",refund:"No"},description:"Demo"
    }];
  }
}

// -------- DOM
const $catalog = document.getElementById("catalog");
const $search = document.getElementById("search");
const $category = document.getElementById("category");
const $minDate = document.getElementById("minDate");
const $maxDate = document.getElementById("maxDate");
const $sort = document.getElementById("sort");
const $toggleView = document.getElementById("toggle-view");
const $pagination = document.getElementById("pagination");
const $detail = document.getElementById("detail");
const $cartCount = document.getElementById("cart-count");
const $cartModal = document.getElementById("cartModal");

// -------- init
window.addEventListener("hashchange", router);
document.addEventListener("DOMContentLoaded", async ()=>{
  await loadData();
  bindControls();
  restoreStateFromURL();
  applyFiltersAndRender();
  updateCartUI();
  router();
});

// -------- bind
function bindControls(){
  $search.addEventListener("input", ()=>{ state.page=1; updateURL(); applyFiltersAndRender(); });
  $category.addEventListener("change", ()=>{ state.page=1; updateURL(); applyFiltersAndRender(); });
  $minDate.addEventListener("change", ()=>{ state.page=1; updateURL(); applyFiltersAndRender(); });
  $maxDate.addEventListener("change", ()=>{ state.page=1; updateURL(); applyFiltersAndRender(); });
  $sort.addEventListener("change", ()=>{ state.page=1; updateURL(); applyFiltersAndRender(); });

  document.getElementById("clear-filters").addEventListener("click", clearFilters);
  $toggleView.addEventListener("click", ()=>{ state.view = state.view==="grid"?"list":"grid"; $toggleView.textContent = `Ver: ${state.view==="grid"?"Grid":"List"}`; updateURL(); renderCatalog(); });

  document.getElementById("view-cart").addEventListener("click", ()=>openCart());
  document.getElementById("view-favorites").addEventListener("click", ()=>showFavorites());
  document.getElementById("closeCart").addEventListener("click", ()=>$cartModal.close());
  document.getElementById("checkoutForm").addEventListener("submit", handleCheckout);
}

function clearFilters(){ $search.value=''; $category.value=''; $minDate.value=''; $maxDate.value=''; $sort.value='date_asc'; state.page=1; updateURL(); applyFiltersAndRender(); }

// -------- filter + sort
function applyFiltersAndRender(){
  const q = $search.value.trim().toLowerCase();
  const cat = $category.value;
  const minD = $minDate.value ? new Date($minDate.value) : null;
  const maxD = $maxDate.value ? new Date($maxDate.value) : null;

  let list = state.events.filter(ev=>{
    if(cat && ev.category !== cat) return false;
    if(q){
      const hay = [ev.title, ...(ev.artists||[]), ev.city].join(' ').toLowerCase();
      if(!hay.includes(q)) return false;
    }
    const evDate = new Date(ev.datetime);
    if(minD && evDate < minD) return false;
    if(maxD && evDate > new Date(maxD.getTime()+86400000)) return false;
    return true;
  });

  const s = $sort.value;
  if(s==='date_asc') list.sort((a,b)=>new Date(a.datetime)-new Date(b.datetime));
  if(s==='date_desc') list.sort((a,b)=>new Date(b.datetime)-new Date(a.datetime));
  if(s==='price_asc') list.sort((a,b)=>a.priceFrom - b.priceFrom);
  if(s==='price_desc') list.sort((a,b)=>b.priceFrom - a.priceFrom);
  if(s==='popularity') list.sort((a,b)=>b.popularity - a.popularity);

  state.filtered = list;
  renderCatalog();
}

// -------- render catalog
function renderCatalog(){
  $catalog.innerHTML = '';
  $detail.hidden = true;
  $catalog.hidden = false;

  const start = (state.page-1)*pageSize;
  const pageItems = state.filtered.slice(start, start+pageSize);

  if(pageItems.length===0){
    $catalog.innerHTML = `<div class="no-results">No hay resultados. <button id="clearNow" class="btn outline">Limpiar filtros</button></div>`;
    document.getElementById("clearNow").addEventListener("click", clearFilters);
    $pagination.innerHTML = '';
    return;
  }

  for(const ev of pageItems){
    const el = document.createElement('article');
    el.className = 'card';
    el.innerHTML = `
      <div class="card-image">
        <img src="${ev.images?.[0]||'/assets/placeholder.jpg'}" alt="${escapeHtml(ev.title)}">
        <span class="category-badge">${escapeHtml(ev.category)}</span>
      </div>
      <div class="card-body">
        <h3>${escapeHtml(ev.title)}</h3>
        <div class="meta">${escapeHtml(ev.city)} • ${new Date(ev.datetime).toLocaleString()}</div>
        <div class="card-footer">
          <div class="price">${ev.soldOut?'<span class="sold-out">AGOTADO</span>':formatPrice(ev)}</div>
          <div>
            <button class="btn" data-id="${ev.id}" data-action="detail">Ver detalle</button>
            <button class="btn" data-id="${ev.id}" data-action="fav">${state.favorites.includes(ev.id)?'💚':'♡'}</button>
          </div>
        </div>
      </div>
    `;
    $catalog.appendChild(el);
  }

  $catalog.querySelectorAll('button[data-action="detail"]').forEach(b=>b.addEventListener('click',e=>{ location.hash = `#/event/${e.currentTarget.dataset.id}` }));
  $catalog.querySelectorAll('button[data-action="fav"]').forEach(b=>b.addEventListener('click', e=>toggleFavorite(e.currentTarget.dataset.id)));

  renderPagination();
}

// -------- pagination
function renderPagination(){
  const total = state.filtered.length;
  const pages = Math.max(1, Math.ceil(total/pageSize));
  $pagination.innerHTML = '';
  for(let i=1;i<=pages;i++){
    const btn = document.createElement('button'); btn.textContent = i; btn.className='btn'; if(i===state.page) btn.disabled=true;
    btn.addEventListener('click', ()=>{ state.page = i; updateURL(); renderCatalog(); });
    $pagination.appendChild(btn);
  }
}

// -------- router
function router(){
  const hash = location.hash || '#/catalog';
  if(hash.startsWith('#/event/')){ const id = hash.split('/')[2]; showDetail(id); }
  else if(hash.startsWith('#/favorites')) showFavorites();
  else { restoreStateFromURL(); applyFiltersAndRender(); }
}

// -------- detail
function showDetail(id){
  const ev = state.events.find(x=>x.id===id);
  if(!ev){ $detail.innerHTML = '<p>Evento no encontrado</p>'; $detail.hidden=false; $catalog.hidden=true; return; }
  $catalog.hidden = true; $detail.hidden = false;
  $detail.innerHTML = `
    <button id="backToCatalog" class="btn outline">← Volver</button>
    <h2>${escapeHtml(ev.title)}</h2>
    <div class="meta">${escapeHtml(ev.city)} • ${escapeHtml(ev.venue)} • ${new Date(ev.datetime).toLocaleString()}</div>
    <div class="gallery">${(ev.images||[]).slice(0,6).map(i=>`<img src="${i}" alt="${escapeHtml(ev.title)}">`).join('')}</div>
    <p>${escapeHtml(ev.description)}</p>
    <p><strong>Políticas:</strong> Edad: ${escapeHtml(ev.policies?.age||'—')}, ${escapeHtml(ev.policies?.refund||'—')}</p>
    <p><strong>Disponibles:</strong> ${ev.stock} ${ev.soldOut?'<span class="sold-out">AGOTADO</span>':''}</p>
    <div style="margin-top:10px;">
      <label>Cantidad <input id="buyQty" type="number" min="1" value="1" style="width:80px"></label>
      <button id="addToCartBtn" class="btn primary">Agregar al carrito</button>
      <button id="favBtn" class="btn">${state.favorites.includes(ev.id)?'💚 Quitar':'♡ Favorito'}</button>
      <button id="shareBtn" class="btn">Compartir</button>
    </div>
  `;
  document.getElementById("backToCatalog").addEventListener('click', ()=>{ location.hash = '#/catalog' });
  document.getElementById("addToCartBtn").addEventListener('click', ()=>{ const qty = Number(document.getElementById("buyQty").value)||1; addToCart(ev.id, qty); });
  document.getElementById("favBtn").addEventListener('click', ()=>toggleFavorite(ev.id));
  document.getElementById("shareBtn").addEventListener('click', ()=>{ navigator.clipboard?.writeText(location.href); alert('URL copiada al portapapeles') });
}

// -------- favorites
function toggleFavorite(id){ const idx = state.favorites.indexOf(id); if(idx===-1) state.favorites.push(id); else state.favorites.splice(idx,1); saveJSON('favorites', state.favorites); applyFiltersAndRender(); }
function showFavorites(){ state.filtered = state.events.filter(e=>state.favorites.includes(e.id)); state.page=1; renderCatalog(); }

// -------- cart
function addToCart(id, qty){
  const ev = state.events.find(e=>e.id===id);
  if(!ev) return;
  if(ev.soldOut) return alert('Evento agotado');
  qty = Math.max(1, Math.min(qty, ev.stock));
  const ex = state.cart.find(i=>i.id===id);
  if(ex) ex.qty = Math.min(ev.stock, ex.qty + qty); else state.cart.push({ id, qty, price: ev.priceFrom, currency: ev.currency });
  saveJSON('cart', state.cart); updateCartUI(); alert('Añadido al carrito');
}
function updateCartUI(){ $cartCount.textContent = state.cart.reduce((s,i)=>s+i.qty,0); }
function openCart(){
  const $items = document.getElementById("cartItems"); $items.innerHTML = '';
  if(state.cart.length===0) $items.innerHTML = '<p>Carrito vacío</p>';
  for(const it of state.cart){
    const ev = state.events.find(e=>e.id===it.id);
    const div = document.createElement('div');
    div.innerHTML = `<strong>${ev.title}</strong> — ${it.qty} x ${formatPrice(ev)} <button data-id="${it.id}" class="btn outline">Eliminar</button>`;
    $items.appendChild(div);
  }
  const total = state.cart.reduce((s,i)=>s + i.qty * (i.price||0), 0);
  document.getElementById("cartTotal").textContent = formatCurrency(total, state.cart[0]?.currency || '');
  $cartModal.showModal();
  $items.querySelectorAll('button[data-id]').forEach(b=>b.addEventListener('click', e=>{ const id = e.currentTarget.dataset.id; state.cart = state.cart.filter(x=>x.id!==id); saveJSON('cart', state.cart); updateCartUI(); openCart(); }));
}
function handleCheckout(e){
  e.preventDefault();
  const fm = new FormData(e.target);
  if(!fm.get('email')?.includes('@')) return alert('Email inválido');
  const order = { id:`EVT-${Date.now()}`, buyer:Object.fromEntries(fm.entries()), items:state.cart, total: state.cart.reduce((s,i)=>s + i.qty * i.price,0), date: new Date().toISOString() };
  const orders = loadJSON('orders') || []; orders.push(order); saveJSON('orders', orders);
  for(const it of state.cart){ const ev = state.events.find(e=>e.id===it.id); if(ev){ ev.stock = Math.max(0, ev.stock - it.qty); if(ev.stock===0) ev.soldOut = true; } }
  state.cart = []; saveJSON('cart', state.cart); updateCartUI(); $cartModal.close(); alert(`Compra simulada. Código: ${order.id}`); applyFiltersAndRender();
}

// -------- utils
function formatPrice(ev){ return formatCurrency(ev.priceFrom, ev.currency); }
function formatCurrency(amount, cur){ return `${Number(amount).toFixed(2)} ${cur}`; }
function escapeHtml(s){ return String(s).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

// -------- URL state
function updateURL(){
  const params = new URLSearchParams();
  if($search.value) params.set('query',$search.value);
  if($category.value) params.set('cat',$category.value);
  if($minDate.value) params.set('minDate',$minDate.value);
  if($maxDate.value) params.set('maxDate',$maxDate.value);
  if($sort.value) params.set('sort',$sort.value);
  if(state.view) params.set('view',state.view);
  params.set('page', state.page);
  location.hash = '#/catalog?' + params.toString();
}
function restoreStateFromURL(){
  const hash = location.hash || '#/catalog';
  const parts = hash.split('?');
  const qp = new URLSearchParams(parts[1] || '');
  $search.value = qp.get('query') || '';
  $category.value = qp.get('cat') || '';
  $minDate.value = qp.get('minDate') || '';
  $maxDate.value = qp.get('maxDate') || '';
  $sort.value = qp.get('sort') || 'date_asc';
  state.view = qp.get('view') || 'grid';
  state.page = Number(qp.get('page')) || 1;
  $toggleView.textContent = `Ver: ${state.view === 'grid' ? 'Grid' : 'List'}`;
}
