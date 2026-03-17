// UI rendering helpers

const CLASS_LABELS = { economy: 'Эконом', middle: 'Средний', sport: 'Спорт', premium: 'Премиум' };
const CLASS_EMOJI = { economy: '🚙', middle: '🚗', sport: '🏎️', premium: '👑' };
const TUNING_LABELS = { engine: 'Двигатель', suspension: 'Подвеска', body: 'Кузов' };
const TUNING_EMOJI = { engine: '⚡', suspension: '🔩', body: '🎨' };

function renderCarCard(car, actions) {
  return `
    <div class="car-card">
      <span class="car-emoji">${CLASS_EMOJI[car.class]}</span>
      <div class="car-header">
        <span class="car-name">${car.brand} ${car.model}</span>
        <span class="car-class class-${car.class}">${CLASS_LABELS[car.class]}</span>
      </div>
      <div class="car-stats">
        <span class="stat">⚡ <span class="stat-val">${car.power}</span> л.с.</span>
        <span class="stat">🏁 <span class="stat-val">${car.speed}</span> км/ч</span>
      </div>
      <div class="car-price">$${car.price.toLocaleString()}</div>
      <div class="actions">${actions}</div>
    </div>`;
}

function renderGarageCard(item, car) {
  const ep = item.tuning_engine, sp = item.tuning_suspension, bp = item.tuning_body;
  const totalPower = car.power + ep * 15;
  const totalSpeed = car.speed + ep * 5 + sp * 3;
  const sellPrice = Math.floor(car.price * 0.7) + (ep + sp + bp) * 500;

  return `
    <div class="car-card" data-garage-id="${item.id}">
      <span class="car-emoji">${CLASS_EMOJI[car.class]}</span>
      <div class="car-header">
        <span class="car-name">${car.brand} ${car.model}</span>
        <span class="car-class class-${car.class}">${CLASS_LABELS[car.class]}</span>
      </div>
      <div class="car-stats">
        <span class="stat">⚡ <span class="stat-val">${totalPower}</span> л.с.</span>
        <span class="stat">🏁 <span class="stat-val">${totalSpeed}</span> км/ч</span>
      </div>
      ${renderTuning(item)}
      <div class="actions">
        <button class="btn-sell" onclick="sellCar(${item.id})">Продать $${sellPrice.toLocaleString()}</button>
        <button class="btn-trade" onclick="initTrade(${item.id})">Обменять</button>
      </div>
    </div>`;
}

function renderTuning(item) {
  let html = '<div class="tuning-section">';
  for (const [key, label] of Object.entries(TUNING_LABELS)) {
    const level = item[`tuning_${key}`];
    const cost = (level + 1) * 2000;
    const maxed = level >= 5;
    let pips = '';
    for (let i = 0; i < 5; i++) {
      pips += `<div class="tuning-pip ${i < level ? 'filled' : ''}"></div>`;
    }
    html += `
      <div class="tuning-row">
        <span class="tuning-label">${TUNING_EMOJI[key]} ${label}</span>
        <div class="tuning-bar">${pips}</div>
        ${maxed
          ? '<span class="tuning-max">MAX</span>'
          : `<button class="btn-tune" onclick="tuneCar(${item.id},'${key}')">+$${cost.toLocaleString()}</button>`}
      </div>`;
  }
  return html + '</div>';
}

function renderTradeCard(trade, playerId) {
  const isIncoming = trade.to_player === playerId;
  const otherName = isIncoming ? trade.fromUsername : trade.toUsername;
  const offName = trade.offeredCar ? `${trade.offeredCar.brand} ${trade.offeredCar.model}` : '???';
  const reqName = trade.requestedCar ? `${trade.requestedCar.brand} ${trade.requestedCar.model}` : '???';

  let actions = '';
  if (isIncoming) {
    actions = `
      <div class="trade-actions">
        <button class="btn-accept" onclick="respondTrade(${trade.id}, true)">Принять</button>
        <button class="btn-reject" onclick="respondTrade(${trade.id}, false)">Отклонить</button>
      </div>`;
  } else {
    actions = '<div style="color:var(--text3);font-size:0.82rem">⏳ Ожидание ответа...</div>';
  }

  return `
    <div class="trade-card">
      <div class="trade-info">
        ${isIncoming ? `<strong>${esc(otherName)}</strong> предлагает обмен:` : `Вы предложили <strong>${esc(otherName)}</strong>:`}
      </div>
      <div class="trade-swap">
        <div class="trade-swap-car">${isIncoming ? offName : offName}</div>
        <span class="trade-swap-arrow">⇄</span>
        <div class="trade-swap-car">${isIncoming ? reqName : reqName}</div>
      </div>
      ${actions}
    </div>`;
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function notify(text, type = 'info', duration = 3000) {
  const container = document.getElementById('notifications');
  const el = document.createElement('div');
  el.className = `notification ${type}`;
  el.textContent = text;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add('hiding');
    setTimeout(() => el.remove(), 300);
  }, duration);
}
