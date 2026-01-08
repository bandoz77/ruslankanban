// Глобальные переменные
let cards = [];
let trashCards = [];
let draggedCard = null;
let cardIdCounter = 1;
let db;
let useRealtimeDB = false;

// Firebase конфигурация будет загружена из firebase-config.js

// Инициализация Firebase
try {
    if (typeof firebaseConfig !== 'undefined') {
        firebase.initializeApp(firebaseConfig);
        db = firebase.database();
        useRealtimeDB = true;
        console.log('Firebase Realtime Database initialized successfully');
    } else {
        console.warn('Firebase config not found, using localStorage');
        useRealtimeDB = false;
    }
} catch (error) {
    console.warn('Firebase initialization failed, using localStorage:', error);
    useRealtimeDB = false;
}

// Инициализация приложения
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM loaded, starting initialization...');
    console.log('Firebase config available:', typeof firebaseConfig !== 'undefined');
    
    initializeApp();
    
    // Обработчик формы
    document.getElementById('cardForm').addEventListener('submit', handleFormSubmit);
    
    console.log('Initialization complete');
});

// Инициализация приложения
async function initializeApp() {
    if (useRealtimeDB) {
        await loadCardsFromRealtimeDB();
        await loadTrashFromRealtimeDB();
        setupRealtimeListeners();
    } else {
        loadCardsFromStorage();
        loadTrashFromStorage();
    }
    
    cleanupOldTrash(); // Автоочистка корзины
    renderAllCards();
    updateCardCounts();
    updateAssigneeFilters();
    setupContainers(); // Настройка контейнеров для drag & drop
}

// Загрузка карточек из Realtime Database
async function loadCardsFromRealtimeDB() {
    try {
        const snapshot = await db.ref('cards').once('value');
        const data = snapshot.val();
        if (data) {
            cards = Object.values(data);
            // Находим максимальный ID для счетчика
            if (cards.length > 0) {
                cardIdCounter = Math.max(...cards.map(card => card.id)) + 1;
            }
        }
    } catch (error) {
        console.error('Error loading cards from Realtime DB:', error);
        loadCardsFromStorage();
    }
}

// Загрузка карточек из localStorage
function loadCardsFromStorage() {
    const storedCards = localStorage.getItem('kanbanCards');
    if (storedCards) {
        try {
            cards = JSON.parse(storedCards);
            // Находим максимальный ID для счетчика
            if (cards.length > 0) {
                cardIdCounter = Math.max(...cards.map(card => card.id)) + 1;
            }
        } catch (error) {
            console.error('Error parsing cards from localStorage:', error);
            cards = [];
        }
    } else {
        // Добавляем несколько примеров при первом запуске
        cards = [
            {
                id: cardIdCounter++,
                title: 'Спланировать спринт',
                description: 'Определить задачи на следующую неделю и распределить их по команде',
                assignee: 'Александр',
                priority: 'high',
                column: 'todo',
                deadline: ''
            },
            {
                id: cardIdCounter++,
                title: 'Обновить документацию',
                description: 'Добавить описание нового API в техническую документацию',
                assignee: 'Мария',
                priority: 'medium',
                column: 'in-progress',
                deadline: ''
            },
            {
                id: cardIdCounter++,
                title: 'Код-ревью',
                description: 'Проверить pull request от разработчика',
                assignee: 'Иван',
                priority: 'low',
                column: 'review',
                deadline: ''
            }
        ];
        saveCardsToStorage();
    }
}

// Загрузка корзины из Realtime Database
async function loadTrashFromRealtimeDB() {
    try {
        const snapshot = await db.ref('trash').once('value');
        const data = snapshot.val();
        if (data) {
            trashCards = Object.values(data);
        }
    } catch (error) {
        console.error('Error loading trash from Realtime DB:', error);
        loadTrashFromStorage();
    }
}

// Загрузка корзины из localStorage
function loadTrashFromStorage() {
    const storedTrash = localStorage.getItem('kanbanTrash');
    if (storedTrash) {
        try {
            trashCards = JSON.parse(storedTrash);
        } catch (error) {
            console.error('Error parsing trash from localStorage:', error);
            trashCards = [];
        }
    }
}

// Сохранение корзины в Realtime Database
async function saveTrashToRealtimeDB() {
    if (!useRealtimeDB) return;
    
    try {
        const trashObject = {};
        trashCards.forEach(card => {
            // Удаляем undefined значения перед сохранением
            const cleanCard = {
                id: card.id,
                title: card.title,
                description: card.description || '',
                assignee: card.assignee || 'Не назначен',
                priority: card.priority,
                column: card.originalColumn || 'todo',
                deletedAt: card.deletedAt
            };
            
            // Добавляем дедлайн только если он существует
            if (card.deadline) {
                cleanCard.deadline = card.deadline;
            }
            
            trashObject[card.id] = cleanCard;
        });
        await db.ref('trash').set(trashObject);
    } catch (error) {
        console.error('Error saving trash to Realtime DB:', error);
    }
}

// Сохранение корзины в localStorage
function saveTrashToStorage() {
    localStorage.setItem('kanbanTrash', JSON.stringify(trashCards));
    if (useRealtimeDB) {
        saveTrashToRealtimeDB();
    }
}

// Настройка слушателей реального времени
function setupRealtimeListeners() {
    if (!useRealtimeDB) return;
    
    // Слушатель изменений карточек
    db.ref('cards').on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            cards = Object.values(data);
            // Обновляем все колонки при изменении из Firebase
            renderAllCards();
            updateCardCounts();
            updateAssigneeFilters();
        }
    });
    
    // Слушатель изменений корзины
    db.ref('trash').on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            trashCards = Object.values(data);
        } else {
            trashCards = [];
        }
        renderTrashCards(); // Обновляем только корзину
    });
}

// Очистка старых записей в корзине (старше 30 дней)
function cleanupOldTrash() {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const initialCount = trashCards.length;
    trashCards = trashCards.filter(card => {
        const deletedDate = new Date(card.deletedAt);
        return deletedDate > thirtyDaysAgo;
    });
    
    if (trashCards.length < initialCount) {
        saveTrashToStorage();
    }
}

// Сохранение карточек в Realtime Database
async function saveCardsToRealtimeDB() {
    if (!useRealtimeDB) return;
    
    try {
        const cardsObject = {};
        cards.forEach(card => {
            // Удаляем undefined значения перед сохранением
            const cleanCard = {
                id: card.id,
                title: card.title,
                description: card.description || '',
                assignee: card.assignee || 'Не назначен',
                priority: card.priority,
                column: card.column
            };
            
            // Добавляем дедлайн только если он существует
            if (card.deadline) {
                cleanCard.deadline = card.deadline;
            }
            
            cardsObject[card.id] = cleanCard;
        });
        await db.ref('cards').set(cardsObject);
        console.log('Cards saved to Realtime DB successfully');
    } catch (error) {
        console.error('Error saving cards to Realtime DB:', error);
    }
}

// Сохранение карточек в localStorage
function saveCardsToStorage() {
    localStorage.setItem('kanbanCards', JSON.stringify(cards));
    console.log('Cards saved to localStorage, useRealtimeDB:', useRealtimeDB);
    if (useRealtimeDB) {
        saveCardsToRealtimeDB();
    }
}

// Обновление только одной колонки
function renderColumn(columnId) {
    const container = document.querySelector(`[data-column="${columnId}"] .cards-container`);
    container.innerHTML = '';
    
    const columnCards = cards.filter(card => card.column === columnId);
    
    if (columnCards.length > 0) {
        columnCards.forEach(card => {
            container.appendChild(createCardElement(card));
        });
    }
}

// Отображение всех карточек (только при инициализации)
function renderAllCards() {
    const columns = ['todo', 'in-progress', 'review', 'done'];
    
    columns.forEach(columnId => {
        renderColumn(columnId);
    });
}

// Создание элемента карточки
function createCardElement(card) {
    const cardDiv = document.createElement('div');
    cardDiv.className = `card priority-${card.priority}`;
    cardDiv.draggable = true;
    cardDiv.dataset.cardId = card.id;
    
    // Добавляем touch-события для мобильных устройств
    cardDiv.addEventListener('touchstart', handleTouchStart, {passive: false});
    cardDiv.addEventListener('touchmove', handleTouchMove, {passive: false});
    cardDiv.addEventListener('touchend', handleTouchEnd, {passive: false});
    
    // Форматируем дедлайн
    let deadlineHtml = '';
    if (card.deadline) {
        const deadline = new Date(card.deadline);
        const now = new Date();
        const diffTime = deadline - now;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        let deadlineClass = 'card-deadline';
        if (diffDays < 0) {
            deadlineClass += ' overdue';
        } else if (diffDays <= 3) {
            deadlineClass += ' soon';
        }
        
        const formattedDeadline = deadline.toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        deadlineHtml = `<span class="${deadlineClass}">📅 ${formattedDeadline}</span>`;
    }
    
    cardDiv.innerHTML = `
        <div class="card-header">
            <div class="card-title">${escapeHtml(card.title)}</div>
            <button class="card-delete" onclick="deleteCard(${card.id})" title="Удалить задачу">×</button>
        </div>
        ${card.description ? `<div class="card-description">${escapeHtml(card.description)}</div>` : ''}
        <div class="card-footer">
            <span class="card-assignee">${card.assignee ? '👤 ' + escapeHtml(card.assignee) : '👤 Не назначен'}</span>
            ${deadlineHtml}
            <button class="card-edit" onclick="editCard(${card.id})">✏️</button>
            <span class="card-priority priority-${card.priority}">${getPriorityText(card.priority)}</span>
        </div>
    `;
    
    // Добавляем обработчики drag & drop
    cardDiv.addEventListener('dragstart', handleDragStart);
    cardDiv.addEventListener('dragend', handleDragEnd);
    
    return cardDiv;
}

// Получение текста приоритета
function getPriorityText(priority) {
    const priorityMap = {
        'low': 'Низкий',
        'medium': 'Средний',
        'high': 'Высокий'
    };
    return priorityMap[priority] || 'Средний';
}

// Защита от XSS
function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

// Drag & Drop функции
function allowDrop(ev) {
    ev.preventDefault();
    const container = ev.currentTarget;
    container.classList.add('drag-over');
}

function handleDragStart(ev) {
    draggedCard = ev.target;
    ev.target.classList.add('dragging');
    ev.dataTransfer.effectAllowed = 'move';
    ev.dataTransfer.setData('text/html', ev.target.innerHTML);
}

function handleDragEnd(ev) {
    ev.target.classList.remove('dragging');
    
    // Убираем подсветку со всех контейнеров
    document.querySelectorAll('.cards-container').forEach(container => {
        container.classList.remove('drag-over');
    });
}

function drop(ev) {
    ev.preventDefault();
    const container = ev.currentTarget;
    container.classList.remove('drag-over');
    
    if (draggedCard && container.classList.contains('cards-container')) {
        const cardId = parseInt(draggedCard.dataset.cardId);
        const newColumn = container.parentElement.dataset.column;
        const oldColumn = cards.find(c => c.id === cardId)?.column;
        
        // Обновляем колонку карточки в данных
        const card = cards.find(c => c.id === cardId);
        if (card) {
            card.column = newColumn;
            saveCardsToStorage();
            
            // Удаляем карточку из старого контейнера и добавляем в новый
            if (draggedCard.parentNode) {
                draggedCard.parentNode.removeChild(draggedCard);
            }
            container.appendChild(draggedCard);
            
            // Обновляем только затронутые колонки
            if (oldColumn) renderColumn(oldColumn);
            renderColumn(newColumn);
            updateCardCounts();
        }
    }
    
    draggedCard = null;
}

// Обработчик формы добавления/редактирования карточки
function handleFormSubmit(ev) {
    ev.preventDefault();
    
    const editingCardId = document.getElementById('editingCardId').value;
    const title = document.getElementById('cardTitle').value.trim();
    const description = document.getElementById('cardDescription').value.trim();
    const assignee = document.getElementById('cardAssignee').value.trim();
    const priority = document.getElementById('cardPriority').value;
    const deadline = document.getElementById('cardDeadline').value;
    
    if (!title) {
        alert('Пожалуйста, введите заголовок задачи');
        return;
    }
    
    let affectedColumn = 'todo'; // по умолчанию
    
    if (editingCardId) {
        // Редактирование существующей карточки
        const card = cards.find(c => c.id === parseInt(editingCardId));
        if (card) {
            affectedColumn = card.column;
            card.title = title;
            card.description = description;
            card.assignee = assignee || 'Не назначен';
            card.priority = priority;
            card.deadline = deadline || null;
        }
    } else {
        // Добавление новой карточки
        const newCard = {
            id: cardIdCounter++,
            title: title,
            description: description,
            assignee: assignee || 'Не назначен',
            priority: priority,
            deadline: deadline || null,
            column: 'todo'
        };
        cards.push(newCard);
    }
    
    saveCardsToStorage();
    
    // Обновляем только затронутую колонку
    renderColumn(affectedColumn);
    updateCardCounts();
    updateAssigneeFilters();
    closeModal();
    
    // Очищаем форму
    document.getElementById('cardForm').reset();
    document.getElementById('editingCardId').value = '';
}

// Удаление карточки
function deleteCard(cardId) {
    const card = cards.find(c => c.id === cardId);
    if (card) {
        const oldColumn = card.column;
        
        // Добавляем карточку в корзину с сохранением исходной колонки
        const trashCard = {
            ...card,
            deletedAt: new Date().toISOString(),
            originalColumn: card.column // Сохраняем текущую колонку
        };
        trashCards.push(trashCard);
        saveTrashToStorage();
        
        // Удаляем из основных карточек
        cards = cards.filter(card => card.id !== cardId);
        saveCardsToStorage();
        
        // Обновляем только затронутую колонку
        renderColumn(oldColumn);
        updateCardCounts();
        updateAssigneeFilters();
    }
}

// Редактирование карточки
function editCard(cardId) {
    const card = cards.find(c => c.id === cardId);
    if (card) {
        // Заполняем форму данными карточки
        document.getElementById('editingCardId').value = card.id;
        document.getElementById('modalTitle').textContent = 'Редактировать задачу';
        document.getElementById('submitBtn').textContent = 'Сохранить изменения';
        document.getElementById('cardTitle').value = card.title;
        document.getElementById('cardDescription').value = card.description || '';
        document.getElementById('cardAssignee').value = card.assignee === 'Не назначен' ? '' : card.assignee;
        document.getElementById('cardPriority').value = card.priority;
        document.getElementById('cardDeadline').value = card.deadline || '';
        
        // Открываем модальное окно
        document.getElementById('cardModal').style.display = 'block';
        document.getElementById('cardTitle').focus();
    }
}

// Обновление фильтров исполнителей
function updateAssigneeFilters() {
    const assignees = [...new Set(cards.map(card => card.assignee).filter(Boolean))];
    
    const columns = ['todo', 'in-progress', 'review', 'done'];
    columns.forEach(columnId => {
        const filter = document.querySelector(`[data-column="${columnId}"] .filter-assignee`);
        if (filter) {
            const currentValue = filter.value;
            filter.innerHTML = '<option value="">Все исполнители</option>';
            assignees.forEach(assignee => {
                filter.innerHTML += `<option value="${assignee}">${assignee}</option>`;
            });
            filter.value = currentValue;
        }
    });
}

// Фильтрация карточек
function filterCards() {
    const columns = ['todo', 'in-progress', 'review', 'done'];
    
    columns.forEach(columnId => {
        const container = document.querySelector(`[data-column="${columnId}"] .cards-container`);
        const filterValue = document.querySelector(`[data-column="${columnId}"] .filter-assignee`).value;
        const sortValue = document.querySelector(`[data-column="${columnId}"] .sort-order`).value;
        
        // Получаем все карточки для этой колонки
        let columnCards = cards.filter(card => card.column === columnId);
        
        // Применяем фильтр по исполнителю
        if (filterValue) {
            columnCards = columnCards.filter(card => card.assignee === filterValue);
        }
        
        // Применяем сортировку
        columnCards = sortCardsArray(columnCards, sortValue);
        
        // Отображаем карточки
        container.innerHTML = '';
        columnCards.forEach(card => {
            container.appendChild(createCardElement(card));
        });
    });
}

// Сортировка карточек
function sortCards() {
    filterCards(); // Вызываем фильтрацию, которая включает сортировку
}

// Сортировка массива карточек
function sortCardsArray(cardsArray, sortType) {
    const sorted = [...cardsArray];
    
    switch (sortType) {
        case 'deadline-asc':
            return sorted.sort((a, b) => {
                if (!a.deadline) return 1;
                if (!b.deadline) return -1;
                return new Date(a.deadline) - new Date(b.deadline);
            });
        case 'deadline-desc':
            return sorted.sort((a, b) => {
                if (!a.deadline) return 1;
                if (!b.deadline) return -1;
                return new Date(b.deadline) - new Date(a.deadline);
            });
        case 'priority':
            const priorityOrder = { high: 0, medium: 1, low: 2 };
            return sorted.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
        default:
            return sorted;
    }
}

// Обновление контейнеров для поддержки drag & drop
function setupContainers() {
    const containers = document.querySelectorAll('.cards-container');
    containers.forEach(container => {
        // Улучшаем контейнеры для мобильных устройств
        container.addEventListener('dragover', allowDrop);
        container.addEventListener('drop', drop);
        container.addEventListener('dragleave', handleDragLeave);
        
        // Добавляем визуальную индикацию для мобильных устройств
        container.addEventListener('touchenter', handleTouchEnter);
        container.addEventListener('touchleave', handleTouchLeave);
    });
}

function handleDragLeave(ev) {
    ev.currentTarget.classList.remove('drag-over');
}

function handleTouchEnter(e) {
    e.currentTarget.classList.add('drag-over');
}

function handleTouchLeave(e) {
    e.currentTarget.classList.remove('drag-over');
}

// Touch-обработчики для мобильных устройств
let touchItem = null;
let touchOffset = { x: 0, y: 0 };

function handleTouchStart(e) {
    touchItem = e.target.closest('.card');
    if (!touchItem) return;
    
    const touch = e.touches[0];
    const rect = touchItem.getBoundingClientRect();
    touchOffset.x = touch.clientX - rect.left;
    touchOffset.y = touch.clientY - rect.top;
    
    touchItem.style.position = 'fixed';
    touchItem.style.zIndex = '1000';
    touchItem.style.opacity = '0.8';
    touchItem.style.transform = 'rotate(5deg)';
}

function handleTouchMove(e) {
    if (!touchItem) return;
    e.preventDefault();
    
    const touch = e.touches[0];
    touchItem.style.left = (touch.clientX - touchOffset.x) + 'px';
    touchItem.style.top = (touch.clientY - touchOffset.y) + 'px';
}

function handleTouchEnd(e) {
    if (!touchItem) return;
    
    touchItem.style.position = '';
    touchItem.style.zIndex = '';
    touchItem.style.opacity = '';
    touchItem.style.transform = '';
    
    // Определяем над каким элементом было завершено касание
    const dropTarget = document.elementFromPoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    const container = dropTarget?.closest('.cards-container');
    
    if (container && touchItem) {
        const cardId = parseInt(touchItem.dataset.cardId);
        const newColumn = container.parentElement.dataset.column;
        const oldColumn = cards.find(c => c.id === cardId)?.column;
        
        // Обновляем колонку карточки в данных
        const card = cards.find(c => c.id === cardId);
        if (card) {
            card.column = newColumn;
            saveCardsToStorage();
            
            // Обновляем только затронутые колонки
            if (oldColumn) renderColumn(oldColumn);
            renderColumn(newColumn);
            updateCardCounts();
        }
    }
    
    touchItem = null;
    touchOffset = { x: 0, y: 0 };
}
function updateCardCounts() {
    const columns = ['todo', 'in-progress', 'review', 'done'];
    
    columns.forEach(columnId => {
        const count = cards.filter(card => card.column === columnId).length;
        const countElement = document.querySelector(`[data-column="${columnId}"] .card-count`);
        if (countElement) {
            countElement.textContent = count;
        }
    });
}

// Модальное окно
function addNewCard() {
    // Сбрасываем форму в режим добавления
    document.getElementById('editingCardId').value = '';
    document.getElementById('modalTitle').textContent = 'Добавить новую задачу';
    document.getElementById('submitBtn').textContent = 'Добавить задачу';
    document.getElementById('cardForm').reset();
    
    document.getElementById('cardModal').style.display = 'block';
    document.getElementById('cardTitle').focus();
}

function closeModal() {
    document.getElementById('cardModal').style.display = 'none';
    document.getElementById('cardForm').reset();
    document.getElementById('editingCardId').value = '';
    document.getElementById('modalTitle').textContent = 'Добавить новую задачу';
    document.getElementById('submitBtn').textContent = 'Добавить задачу';
}

// Корзина
function toggleTrash() {
    document.getElementById('trashModal').style.display = 'block';
    renderTrashCards();
}

function closeTrashModal() {
    document.getElementById('trashModal').style.display = 'none';
}

// Отображение карточек в корзине
function renderTrashCards() {
    const container = document.getElementById('trashContainer');
    
    if (trashCards.length === 0) {
        container.innerHTML = '<p class="empty-trash">Корзина пуста</p>';
    } else {
        container.innerHTML = '';
        trashCards.forEach(card => {
            container.appendChild(createTrashCardElement(card));
        });
    }
}

// Создание элемента карточки в корзине
function createTrashCardElement(card) {
    const cardDiv = document.createElement('div');
    cardDiv.className = 'trash-card';
    
    const deletedDate = new Date(card.deletedAt);
    const formattedDate = deletedDate.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    
    // Форматируем дедлайн
    let deadlineHtml = '';
    if (card.deadline) {
        const deadline = new Date(card.deadline);
        const formattedDeadline = deadline.toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
        deadlineHtml = `<div style="font-size: 0.75rem; color: #9ca3af; margin-bottom: 0.5rem;">📅 Дедлайн: ${formattedDeadline}</div>`;
    }
    
    cardDiv.innerHTML = `
        <div class="trash-card-header">
            <div class="trash-card-title">${escapeHtml(card.title)}</div>
        </div>
        <div class="trash-card-date">Удалена: ${formattedDate}</div>
        ${deadlineHtml}
        ${card.description ? `<div class="trash-card-description">${escapeHtml(card.description)}</div>` : ''}
        <div class="trash-card-footer">
            <span class="trash-card-assignee">👤 ${card.assignee ? escapeHtml(card.assignee) : 'Не назначен'}</span>
            <button class="btn btn-restore" onclick="restoreCard(${card.id})">Восстановить</button>
        </div>
    `;
    
    return cardDiv;
}

// Восстановление карточки из корзины
function restoreCard(cardId) {
    const trashCard = trashCards.find(c => c.id === cardId);
    if (trashCard) {
        // Восстанавливаем карточку в исходную колонку
        const restoredCard = {
            id: trashCard.id,
            title: trashCard.title,
            description: trashCard.description,
            assignee: trashCard.assignee,
            priority: trashCard.priority,
            deadline: trashCard.deadline,
            column: trashCard.originalColumn || 'todo'
        };
        
        cards.push(restoredCard);
        
        // Удаляем из корзины
        trashCards = trashCards.filter(card => card.id !== cardId);
        
        saveCardsToStorage();
        saveTrashToStorage();
        
        // Обновляем только нужные колонки
        renderColumn(restoredCard.column);
        updateCardCounts();
        updateAssigneeFilters();
        renderTrashCards(); // Обновляем отображение корзины
    }
}

// Очистка корзины
function emptyTrash() {
    if (confirm('Вы уверены, что хотите окончательно удалить все задачи из корзины?')) {
        trashCards = [];
        saveTrashToStorage();
        renderTrashCards();
    }
}

// Закрытие модального окна при клике вне его
window.onclick = function(event) {
    const cardModal = document.getElementById('cardModal');
    const trashModal = document.getElementById('trashModal');
    
    if (event.target == cardModal) {
        closeModal();
    }
    if (event.target == trashModal) {
        closeTrashModal();
    }
}

// Горячие клавиши
document.addEventListener('keydown', function(event) {
    // Ctrl/Cmd + N для новой задачи
    if ((event.ctrlKey || event.metaKey) && event.key === 'n') {
        event.preventDefault();
        addNewCard();
    }
    
    // Escape для закрытия модальных окон
    if (event.key === 'Escape') {
        const cardModal = document.getElementById('cardModal');
        const trashModal = document.getElementById('trashModal');
        
        if (cardModal.style.display === 'block') {
            closeModal();
        }
        if (trashModal.style.display === 'block') {
            closeTrashModal();
        }
    }
});

// Автосохранение при изменении окна
window.addEventListener('beforeunload', function() {
    saveCardsToStorage();
    saveTrashToStorage();
});

// Функция для экспорта данных
function exportData() {
    const dataStr = JSON.stringify(cards, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `kanban-board-${new Date().toISOString().split('T')[0]}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
}

// Функция для импорта данных
function importData(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const importedCards = JSON.parse(e.target.result);
                if (Array.isArray(importedCards)) {
                    if (confirm('Импорт заменит все текущие задачи. Продолжить?')) {
                        cards = importedCards;
                        // Обновляем счетчик ID
                        if (cards.length > 0) {
                            cardIdCounter = Math.max(...cards.map(card => card.id)) + 1;
                        } else {
                            cardIdCounter = 1;
                        }
                        saveCardsToStorage();
                        renderAllCards();
                        updateCardCounts();
                        alert('Задачи успешно импортированы!');
                    }
                } else {
                    alert('Неверный формат файла');
                }
            } catch (error) {
                alert('Ошибка при чтении файла: ' + error.message);
            }
        };
        reader.readAsText(file);
    }
}
