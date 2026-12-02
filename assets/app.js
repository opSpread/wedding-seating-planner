const state = {
  guests: [],
  tables: [],
  zoom: 1,
  editingTableId: null
};

const els = {
  csvFile: document.querySelector('#csvFile'),
  guestCount: document.querySelector('#guestCount'),
  unseatedList: document.querySelector('#unseatedList'),
  tableCanvas: document.querySelector('#tableCanvas'),
  summary: document.querySelector('#summary'),
  searchInput: document.querySelector('#searchInput'),
  groupFilter: document.querySelector('#groupFilter'),
  addTableBtn: document.querySelector('#addTableBtn'),
  resetBtn: document.querySelector('#resetBtn'),
  exportGuestsBtn: document.querySelector('#exportGuestsBtn'),
  tableDialog: document.querySelector('#tableDialog'),
  tableForm: document.querySelector('#tableForm'),
  tableName: document.querySelector('#tableName'),
  tableCapacity: document.querySelector('#tableCapacity'),
  cancelTableBtn: document.querySelector('#cancelTableBtn'),
  toast: document.querySelector('#toast'),
  copyImageBtn: document.querySelector('#copyImageBtn')
};

function uid(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function parseCSV(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(value.trim()); value = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(value.trim());
      if (row.some(cell => cell !== '')) rows.push(row);
      row = []; value = '';
    } else value += char;
  }
  row.push(value.trim());
  if (row.some(cell => cell !== '')) rows.push(row);
  if (!rows.length) return [];

  const headers = rows.shift().map(header => header.trim());
  return rows.map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
}

function normalizeKey(key) {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getField(record, aliases) {
  const entries = Object.entries(record);
  for (const alias of aliases) {
    const found = entries.find(([key]) => normalizeKey(key) === normalizeKey(alias));
    if (found) return found[1];
  }
  return '';
}

function loadCSV(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const records = parseCSV(reader.result);
      if (!records.length) throw new Error('CSV 沒有資料列');
      const newGuests = records.map(record => {
        const name = getField(record, ['姓名', 'Name', '名字']);
        if (!name) return null;
        const party = getField(record, ['人數', 'Party', '人數量']);
        const count = Number.parseInt(party, 10);
        return {
          id: uid('guest'),
          name,
          group: getField(record, ['組別', '群組', 'Group']) || '未分類',
          count: Number.isFinite(count) && count > 0 ? count : 1,
          note: getField(record, ['備註', 'Note', '注意事項'])
        };
      }).filter(Boolean);

      if (!newGuests.length) throw new Error('找不到「姓名」欄位，請確認 CSV 標題');
      state.guests = newGuests;
      saveState();
      render();
      showToast(`已匯入 ${newGuests.length} 位賓客`);
    } catch (error) {
      showToast(error.message);
    }
  };
  reader.readAsText(file, 'UTF-8');
}

function saveState() {
  localStorage.setItem('wedding-seating-state', JSON.stringify(state));
}

function createDefaultLayout() {
  const tables = [];
  tables.push({
    id: uid('table'),
    name: '主桌',
    capacity: 12,
    guestIds: [],
    seatAssignments: {},
    x: 461,
    y: 180,
    kind: 'main'
  });

  for (let i = 1; i <= 8; i++) {
    tables.push({
      id: uid('table'),
      name: `男方桌 ${i}`,
      capacity: 10,
      guestIds: [],
      seatAssignments: {},
      x: 220,
      y: 270 + (i - 1) * 210,
      kind: 'round'
    });
  }

  for (let i = 1; i <= 8; i++) {
    tables.push({
      id: uid('table'),
      name: `女方桌 ${i}`,
      capacity: 10,
      guestIds: [],
      seatAssignments: {},
      x: 700,
      y: 270 + (i - 1) * 210,
      kind: 'round'
    });
  }

  state.tables = tables;
  state.layoutVersion = 3;
}

function normalizeLayout() {
  state.tables.forEach(table => {
    table.seatAssignments = table.seatAssignments || {};
    table.guestIds = Array.isArray(table.guestIds) ? table.guestIds : [];

    const occupied = new Set();
    Object.entries(table.seatAssignments).forEach(([seat, guestId]) => {
      if (!state.guests.some(guest => guest.id === guestId)) delete table.seatAssignments[seat];
      else occupied.add(String(seat));
    });

    let nextSeat = 0;
    table.guestIds.forEach(guestId => {
      if (!Object.values(table.seatAssignments).includes(guestId)) {
        while (table.seatAssignments[nextSeat]) nextSeat++;
        table.seatAssignments[nextSeat++] = guestId;
      }
    });
  });
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem('wedding-seating-state'));
    if (!saved) {
      createDefaultLayout();
      return;
    }
    state.guests = Array.from(saved.guests || []);
    state.tables = Array.from(saved.tables || []);
    state.zoom = saved.zoom || 1;
    state.layoutVersion = saved.layoutVersion || 1;

    if (!state.tables.length || state.layoutVersion !== 4) {
      const guestsToKeep = state.guests;
      createDefaultLayout();
      state.guests = guestsToKeep;
    }
    normalizeLayout();
  } catch (_) {
    createDefaultLayout();
  }
}

function getTwoCharacterName(name) {
  const trimmed = String(name || '').trim().replace(/\s+/g, '');
  if (!trimmed) return '';
  if (/^[\u4e00-\u9fff]{2,}$/.test(trimmed)) {
    return trimmed.length >= 3 ? trimmed.slice(1, 3) : trimmed;
  }
  const parts = String(name || '').trim().split(/\s+/);
  if (parts.length > 1) return parts.slice(-1)[0].slice(0, 2);
  return trimmed.slice(0, 2);
}

function guestCard(guest) {
  const initials = guest.name.slice(0, 1);
  const meta = [guest.group, guest.count > 1 ? `${guest.count} 人` : '', guest.note].filter(Boolean).join(' · ');
  return `<div class="guest-card" draggable="true" data-guest-id="${escapeHtml(guest.id)}" title="${escapeHtml(guest.name)}">
    <div class="guest-avatar">${escapeHtml(initials)}</div>
    <div class="guest-info">
      <span class="guest-name">${escapeHtml(guest.name)}</span>
      <span class="guest-meta">${escapeHtml(meta)}</span>
    </div>
  </div>`;
}

function renderGuestList() {
  const search = els.searchInput.value.trim().toLowerCase();
  const group = els.groupFilter.value;
  const seatedIds = new Set(state.tables.flatMap(table => table.guestIds));
  const guests = state.guests.filter(guest => !seatedIds.has(guest.id) &&
    (!group || String(guest.group || '').trim() === group) &&
    (!search || `${guest.name} ${guest.group} ${guest.note}`.toLowerCase().includes(search)));

  els.unseatedList.innerHTML = guests.length ? guests.map(guestCard).join('') :
    `<div class="empty-state">${state.guests.length ? '沒有符合條件的賓客' : '匯入 CSV 後，賓客會出現在這裡'}</div>`;
  bindGuestDrag(els.unseatedList);
}

function renderGroupFilter() {
  const current = els.groupFilter.value;
  const groups = [...new Set(state.guests.map(guest => String(guest.group || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  els.groupFilter.innerHTML = '<option value="">全部組別</option>' + groups.map(group =>
    `<option value="${escapeHtml(group)}">${escapeHtml(group)}</option>`).join('');
  if (groups.includes(current)) els.groupFilter.value = current;
}

function renderTables() {
  els.tableCanvas.innerHTML = `
    <div class="venue-stage">主桌舞台</div>
    <div class="side-label left">男方親友席</div>
    <div class="side-label right">女方親友席</div>
  ` + state.tables.map(table => {
    table.seatAssignments = table.seatAssignments || {};
    table.guestIds = table.guestIds || [];
    const guests = table.guestIds.map(id => state.guests.find(guest => guest.id === id)).filter(Boolean);
    const total = guests.reduce((sum, guest) => sum + guest.count, 0);
    const over = total > table.capacity;

    const seats = Array.from({ length: table.capacity }, (_, seatIndex) => {
      const guestId = table.seatAssignments[seatIndex];
      const guest = guestId ? state.guests.find(item => item.id === guestId) : null;
      const angle = (seatIndex * 360 / table.capacity) - 90;
      const radius = table.capacity > 10 ? 70 : 68;
      const left = 89 + Math.cos(angle * Math.PI / 180) * radius;
      const top = 89 + Math.sin(angle * Math.PI / 180) * radius;
      return `<div class="seat-slot dropzone${guest ? ' occupied' : ''}" data-table-id="${escapeHtml(table.id)}" data-seat-index="${seatIndex}" style="left:${left}px;top:${top}px">
        ${guest ? `<div class="seat-person guest-card" draggable="true" data-guest-id="${escapeHtml(guest.id)}" title="${escapeHtml(guest.name)}">${escapeHtml(getTwoCharacterName(guest.name))}</div>` : `<span class="seat-number">${seatIndex + 1}</span>`}
      </div>`;
    }).join('');

    return `<div class="table${table.kind === 'main' ? ' main-table' : ''}${over ? ' table-over' : ''}" data-table-id="${escapeHtml(table.id)}" style="left:${table.x}px;top:${table.y}px">
      <div class="table-head">
        <div><span class="table-title">${escapeHtml(table.name)}</span><span class="table-count">${total}/${table.capacity} 人</span></div>
        <div class="table-actions">
          <button type="button" class="edit-table" title="編輯桌位">✎</button>
          <button type="button" class="delete-table" title="刪除桌位">×</button>
        </div>
      </div>
      <div class="table-seats">${seats}</div>
    </div>`;
  }).join('');

  document.querySelectorAll('.seat-slot').forEach(bindGuestDrag);
  bindTableDrag();
  document.querySelectorAll('.edit-table').forEach(button => button.addEventListener('click', event => {
    const table = event.target.closest('.table');
    openTableDialog(table.dataset.tableId);
  }));
  document.querySelectorAll('.delete-table').forEach(button => button.addEventListener('click', event => {
    const table = event.target.closest('.table');
    state.tables = state.tables.filter(item => item.id !== table.dataset.tableId);
    saveState(); render();
  }));
}

function render() {
  renderGroupFilter();
  renderGuestList();
  renderTables();
  els.guestCount.textContent = `${state.guests.length} 位賓客`;
  const seatedCount = state.tables.reduce((sum, table) => sum + table.guestIds.reduce((subtotal, id) => {
    const guest = state.guests.find(item => item.id === id);
    return subtotal + (guest?.count || 0);
  }, 0), 0);
  els.summary.textContent = `${state.tables.length} 桌 · ${seatedCount} 位已安排`;
  els.tableCanvas.style.transform = `scale(${state.zoom})`;
}

let draggedGuestId = null;

function removeGuestFromTables(guestId) {
  state.tables.forEach(table => {
    table.guestIds = (table.guestIds || []).filter(id => id !== guestId);
    table.seatAssignments = table.seatAssignments || {};
    Object.keys(table.seatAssignments).forEach(seat => {
      if (table.seatAssignments[seat] === guestId) delete table.seatAssignments[seat];
    });
  });
}

function findGuestSeat(guestId) {
  for (const table of state.tables) {
    for (const [seat, seatedGuestId] of Object.entries(table.seatAssignments || {})) {
      if (seatedGuestId === guestId) return { table, seat: Number(seat) };
    }
  }
  return null;
}

function bindGuestDrag(container) {
  container.querySelectorAll('.guest-card').forEach(card => {
    card.addEventListener('dragstart', event => {
      draggedGuestId = card.dataset.guestId;
      card.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
  });

  container.addEventListener('dragover', event => {
    event.preventDefault();
    container.classList.add('drag-over');
  });
  container.addEventListener('dragleave', () => container.classList.remove('drag-over'));
  container.addEventListener('drop', event => {
    event.preventDefault();
    container.classList.remove('drag-over');
    if (!draggedGuestId) return;

    const source = findGuestSeat(draggedGuestId);

    if (container.dataset.tableId === 'unseated') {
      removeGuestFromTables(draggedGuestId);
    } else {
      const targetTable = state.tables.find(table => table.id === container.dataset.tableId);
      if (!targetTable) return;
      targetTable.seatAssignments = targetTable.seatAssignments || {};
      targetTable.guestIds = targetTable.guestIds || [];

      const targetSeat = Number(container.dataset.seatIndex);
      if (!Number.isInteger(targetSeat)) {
        draggedGuestId = null;
        return;
      }

      const targetGuestId = targetTable.seatAssignments[targetSeat];

      removeGuestFromTables(draggedGuestId);

      if (targetGuestId && targetGuestId !== draggedGuestId && !source) {
        removeGuestFromTables(targetGuestId);
      }

      targetTable.seatAssignments[targetSeat] = draggedGuestId;
      if (!targetTable.guestIds.includes(draggedGuestId)) targetTable.guestIds.push(draggedGuestId);

      targetTable.guestIds = [...new Set(targetTable.guestIds)];
    }

    draggedGuestId = null;
    saveState();
    render();
  });
}

function bindTableDrag() {
  document.querySelectorAll('.table').forEach(tableEl => {
    const handle = tableEl.querySelector('.table-head');
    handle.addEventListener('mousedown', startTableDrag);

    function startTableDrag(event) {
      if (event.target.closest('button')) return;
      event.preventDefault();
      tableEl.classList.add('dragging-table');
      const table = state.tables.find(item => item.id === tableEl.dataset.tableId);
      const rect = tableEl.getBoundingClientRect();
      const offsetX = (event.clientX - rect.left) / state.zoom;
      const offsetY = (event.clientY - rect.top) / state.zoom;

      function move(event) {
        const canvasRect = els.tableCanvas.getBoundingClientRect();
        table.x = Math.max(0, Math.min(1550, (event.clientX - canvasRect.left) / state.zoom - offsetX));
        table.y = Math.max(0, Math.min(930, (event.clientY - canvasRect.top) / state.zoom - offsetY));
        tableEl.style.left = `${table.x}px`;
        tableEl.style.top = `${table.y}px`;
      }
      function stop() {
        tableEl.classList.remove('dragging-table');
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', stop);
        saveState();
      }
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', stop);
    }
  });
}

function openTableDialog(tableId = null) {
  state.editingTableId = tableId;
  const table = state.tables.find(item => item.id === tableId);
  els.tableName.value = table?.name || `桌位 ${state.tables.length + 1}`;
  els.tableCapacity.value = table?.capacity || 10;
  els.tableDialog.showModal();
  els.tableName.select();
}

function addTable() {
  openTableDialog();
}

function exportAssignment() {
  const rows = [['姓名', '組別', '人數', '備註', '桌位', '座位號']];
  state.guests.forEach(guest => {
    const table = state.tables.find(item => item.guestIds.includes(guest.id));
    let seatNumber = '';
    if (table) {
      const seat = Object.entries(table.seatAssignments || {}).find(([, guestId]) => guestId === guest.id);
      if (seat) seatNumber = Number(seat[0]) + 1;
    }
    rows.push([guest.name, guest.group, guest.count, guest.note, table?.name || '未安排', seatNumber]);
  });
  const csv = '\uFEFF' + rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', `賓客座位安排.csv`);
  a.click();
  URL.revokeObjectURL(url);
}

els.searchInput.addEventListener('input', renderGuestList);
els.groupFilter.addEventListener('change', renderGuestList);

els.csvFile.addEventListener('change', event => {
  const file = event.target.files[0];
  if (file) loadCSV(file);
});

els.addTableBtn.addEventListener('click', addTable);

els.resetBtn.addEventListener('click', () => {
  if (!confirm('確定要清除賓客並恢復預設桌位配置嗎？')) return;
  state.guests = [];
  createDefaultLayout();
  localStorage.removeItem('wedding-seating-state');
  saveState();
  render();
});

els.exportGuestsBtn.addEventListener('click', exportAssignment);
els.copyImageBtn.addEventListener('click', copyVenueImage);

els.tableForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = els.tableName.value.trim();
  const capacity = Number.parseInt(els.tableCapacity.value, 10);
  if (!name) return;
  if (state.editingTableId) {
    const table = state.tables.find(item => item.id === state.editingTableId);
    if (table) {
      table.name = name;
      table.capacity = capacity;
    }
  } else {
    const index = state.tables.length;
    state.tables.push({
      id: uid('table'),
      name,
      capacity,
      guestIds: [],
      seatAssignments: {},
      x: 450 + (index % 4) * 220,
      y: 250 + Math.floor(index / 4) * 210,
      kind: 'round'
    });
  }
  saveState();
  render();
  els.tableDialog.close();
});

els.cancelTableBtn.addEventListener('click', () => els.tableDialog.close());

loadState();
render();

async function copyVenueImage() {
  if (!window.html2canvas) {
    showToast('圖片功能載入中，請稍後再試');
    return;
  }
  if (!navigator.clipboard || !window.ClipboardItem) {
    showToast('此瀏覽器不支援複製圖片');
    return;
  }

  try {
    const canvas = await html2canvas(els.tableCanvas, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#f8f4ed',
      onclone: clonedDoc => {
        clonedDoc.querySelectorAll('.table-actions').forEach(element => element.remove());
      }
    });

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('圖片產生失敗');

    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    showToast('會場圖片已複製，可直接貼上');
  } catch (error) {
    showToast('無法複製圖片，請在 HTTPS 或 localhost 中使用');
  }
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  setTimeout(() => els.toast.classList.remove('show'), 3000);
}

state.layoutVersion = 4;
