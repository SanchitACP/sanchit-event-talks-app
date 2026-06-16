// State variables
let allReleases = [];
let filteredReleases = [];
let selectedRelease = null;
let currentFilter = 'all';
let searchQuery = '';

// DOM Elements
const skeletonLoader = document.getElementById('skeletonLoader');
const cardsContainer = document.getElementById('cardsContainer');
const emptyState = document.getElementById('emptyState');
const resultsCount = document.getElementById('resultsCount');
const syncStatus = document.getElementById('syncStatus');
const refreshBtn = document.getElementById('refreshBtn');
const refreshIcon = document.getElementById('refreshIcon');
const searchInput = document.getElementById('searchInput');
const filterTabs = document.getElementById('filterTabs');

// Composer DOM Elements
const composerBody = document.getElementById('composerBody');
const composerEmpty = document.getElementById('composerEmpty');
const composerBadge = document.getElementById('composerBadge');
const composerDate = document.getElementById('composerDate');
const tweetTextarea = document.getElementById('tweetTextarea');
const charCount = document.getElementById('charCount');
const resetComposerBtn = document.getElementById('resetComposerBtn');
const tweetBtn = document.getElementById('tweetBtn');

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases();
    setupEventListeners();
});

// Event Listeners
function setupEventListeners() {
    // Refresh button
    refreshBtn.addEventListener('click', () => {
        fetchReleases(true);
    });

    // Search input with debounce
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            searchQuery = e.target.value.trim().toLowerCase();
            applyFilters();
        }, 300);
    });

    // Filter tabs
    filterTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;

        // Remove active class from all tabs
        filterTabs.querySelectorAll('.tab-btn').forEach(tab => tab.classList.remove('active'));
        btn.classList.add('active');

        currentFilter = btn.dataset.filter;
        applyFilters();
    });

    // Textarea input character count check
    tweetTextarea.addEventListener('input', updateCharCount);

    // Reset composer
    resetComposerBtn.addEventListener('click', clearComposerSelection);

    // Tweet button
    tweetBtn.addEventListener('click', () => {
        const tweetText = encodeURIComponent(tweetTextarea.value.trim());
        const twitterUrl = `https://twitter.com/intent/tweet?text=${tweetText}`;
        window.open(twitterUrl, '_blank');
    });
}

// Fetch Release Notes
async function fetchReleases(forceRefresh = false) {
    showLoadingState(true);
    updateSyncStatus('syncing', 'Updating release notes...');
    
    try {
        const url = forceRefresh ? '/api/releases?refresh=true' : '/api/releases';
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const payload = await response.json();
        
        if (payload.status === 'error') {
            throw new Error(payload.message);
        }
        
        allReleases = payload.data || [];
        
        // Show status message
        const lastUpdated = new Date(payload.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        if (payload.status === 'warning') {
            updateSyncStatus('warning', `Showed cached. Update failed: ${payload.message}`);
        } else {
            updateSyncStatus('synced', `Last updated at ${lastUpdated}`);
        }
        
        applyFilters();
        
    } catch (error) {
        console.error('Error fetching release notes:', error);
        updateSyncStatus('error', 'Failed to fetch release notes.');
        showLoadingState(false);
        
        // If we don't have any releases in memory, show empty state
        if (allReleases.length === 0) {
            cardsContainer.style.display = 'none';
            emptyState.style.display = 'block';
        }
    }
}

// Control UI Loading States
function showLoadingState(isLoading) {
    if (isLoading) {
        skeletonLoader.style.display = 'flex';
        cardsContainer.style.display = 'none';
        emptyState.style.display = 'none';
        refreshIcon.classList.add('spinning');
        refreshBtn.disabled = true;
    } else {
        skeletonLoader.style.display = 'none';
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
    }
}

// Update the sync status bar
function updateSyncStatus(status, text) {
    const dot = syncStatus.querySelector('.status-dot');
    const label = syncStatus.querySelector('.status-text');
    
    dot.className = 'status-dot';
    label.textContent = text;
    
    if (status === 'syncing') {
        dot.classList.add('orange');
    } else if (status === 'synced') {
        dot.classList.add('green');
    } else {
        dot.classList.add('red');
    }
}

// Apply Category Filter and Search Query
function applyFilters() {
    filteredReleases = allReleases.filter(release => {
        // Filter by category
        const matchesCategory = currentFilter === 'all' || 
            release.type.toLowerCase() === currentFilter.toLowerCase();
            
        // Filter by search text (checks date, type, text, and html description)
        const matchesSearch = !searchQuery || 
            release.date.toLowerCase().includes(searchQuery) ||
            release.type.toLowerCase().includes(searchQuery) ||
            release.text.toLowerCase().includes(searchQuery);
            
        return matchesCategory && matchesSearch;
    });
    
    renderCards();
    showLoadingState(false);
}

// Render release cards to DOM
function renderCards() {
    cardsContainer.innerHTML = '';
    resultsCount.textContent = `${filteredReleases.length} update${filteredReleases.length !== 1 ? 's' : ''}`;
    
    if (filteredReleases.length === 0) {
        cardsContainer.style.display = 'none';
        emptyState.style.display = 'block';
        return;
    }
    
    emptyState.style.display = 'none';
    cardsContainer.style.display = 'flex';
    
    filteredReleases.forEach((release, index) => {
        const card = document.createElement('div');
        card.className = 'release-card';
        if (selectedRelease && selectedRelease.id === `release-${index}`) {
            card.classList.add('selected');
        }
        card.dataset.type = release.type;
        
        // Define unique key based on date and array index to keep selection stable
        const releaseId = `release-${index}`;
        card.dataset.id = releaseId;
        
        const typeBadgeClass = getTypeBadgeClass(release.type);
        
        card.innerHTML = `
            <div class="card-header">
                <div class="card-meta">
                    <span class="type-badge ${typeBadgeClass}">${release.type}</span>
                    <span class="release-date">
                        <i class="fa-regular fa-calendar"></i> ${release.date}
                    </span>
                </div>
                <button class="tweet-shortcut-btn" title="Tweet this update" data-id="${releaseId}">
                    <i class="fa-brands fa-x-twitter"></i>
                </button>
            </div>
            <div class="card-body">
                ${release.html}
            </div>
        `;
        
        // Click on card selects it
        card.addEventListener('click', (e) => {
            // If user clicked the shortcut tweet button directly, do not block
            if (e.target.closest('.tweet-shortcut-btn')) {
                return;
            }
            selectCard(release, releaseId, card);
        });
        
        // Shortcut tweet button handler
        const tweetShortcut = card.querySelector('.tweet-shortcut-btn');
        tweetShortcut.addEventListener('click', (e) => {
            e.stopPropagation(); // Avoid selecting the card unless wanted
            selectCard(release, releaseId, card);
            // Auto open tweet window
            tweetBtn.click();
        });
        
        cardsContainer.appendChild(card);
    });
}

// Map feed update type to styling classes
function getTypeBadgeClass(type) {
    switch (type.toLowerCase()) {
        case 'feature': return 'feature';
        case 'issue': return 'issue';
        case 'change': return 'change';
        case 'deprecation': return 'deprecation';
        default: return 'update';
    }
}

// Select update and populate composer
function selectCard(release, id, cardElement) {
    // Unselect previous selection
    document.querySelectorAll('.release-card').forEach(card => card.classList.remove('selected'));
    
    selectedRelease = { ...release, id };
    cardElement.classList.add('selected');
    
    // Populate Composer
    composerBadge.textContent = release.type;
    composerBadge.className = `selected-badge type-badge ${getTypeBadgeClass(release.type)}`;
    composerDate.textContent = release.date;
    
    // Generate draft text
    tweetTextarea.value = generateTweetDraft(release);
    updateCharCount();
    
    // Display Composer
    composerEmpty.style.display = 'none';
    composerBody.style.display = 'flex';
    
    // Smooth scroll composer into view on mobile
    if (window.innerWidth <= 1024) {
        composerBody.scrollIntoView({ behavior: 'smooth' });
    }
}

// Clear Composer selection
function clearComposerSelection() {
    selectedRelease = null;
    document.querySelectorAll('.release-card').forEach(card => card.classList.remove('selected'));
    
    composerBody.style.display = 'none';
    composerEmpty.style.display = 'flex';
}

// Generate formatted tweet draft
function generateTweetDraft(release) {
    const prefix = `BigQuery Release (${release.date}) - [${release.type}]: `;
    const link = release.link ? ` ${release.link}` : '';
    const hashtags = ` #GoogleCloud #BigQuery`;
    
    // Max characters available for custom text snippet
    const maxTextLength = 280 - prefix.length - link.length - hashtags.length;
    let snippet = release.text;
    
    if (snippet.length > maxTextLength) {
        // Cut slightly shorter to fit ellipses
        snippet = snippet.substring(0, maxTextLength - 3).trim();
        // Try to trim at word boundary
        const lastSpace = snippet.lastIndexOf(' ');
        if (lastSpace > maxTextLength * 0.7) {
            snippet = snippet.substring(0, lastSpace);
        }
        snippet += '...';
    }
    
    return `${prefix}${snippet}${link}${hashtags}`;
}

// Update Character Count indicator
function updateCharCount() {
    const length = tweetTextarea.value.length;
    charCount.textContent = `${length} / 280`;
    
    charCount.className = 'char-count';
    if (length > 280) {
        charCount.classList.add('danger');
        tweetBtn.disabled = true;
    } else if (length > 250) {
        charCount.classList.add('warning');
        tweetBtn.disabled = false;
    } else {
        tweetBtn.disabled = false;
    }
}
