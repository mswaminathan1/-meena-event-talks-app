// JavaScript Core Logic for BigQuery Release Hub

document.addEventListener('DOMContentLoaded', () => {
    // App State
    let allReleases = [];
    let activeFilter = 'all';
    let searchQuery = '';

    // DOM Elements
    const feedContainer = document.getElementById('feed-container');
    const loadingContainer = document.getElementById('loading-container');
    const emptyState = document.getElementById('empty-state');
    const totalDaysEl = document.getElementById('total-days');
    const totalUpdatesEl = document.getElementById('total-updates');
    
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshIcon = document.getElementById('refresh-icon');
    const searchInput = document.getElementById('search-input');
    const filterPills = document.querySelectorAll('.filter-pill');
    const btnClearSearch = document.getElementById('btn-clear-search');

    // Tweet Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const btnSimulateTweet = document.getElementById('btn-simulate-tweet');
    const btnPostTwitter = document.getElementById('btn-post-twitter');
    const charCounter = document.querySelector('.char-counter');
    const progressCircle = document.querySelector('.progress-ring__circle');

    // Toast Elements
    const toastNotification = document.getElementById('toast-notification');
    const toastMessage = document.getElementById('toast-message');

    // Constants for SVG progress ring
    const radius = progressCircle.r.baseVal.value;
    const circumference = 2 * Math.PI * radius;
    progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    progressCircle.style.strokeDashoffset = circumference;

    // Fetch releases from Backend API
    async function fetchReleases(forceRefresh = false) {
        setLoading(true);
        try {
            const response = await fetch(`/api/releases?refresh=${forceRefresh}`);
            if (!response.ok) throw new Error('Failed to fetch release notes');
            
            const data = await response.ok ? await response.json() : null;
            if (data && data.releases) {
                allReleases = data.releases;
                renderFeed();
                showToast(forceRefresh ? 'Feed refreshed successfully!' : 'Release feed loaded.');
            } else if (data && data.error) {
                throw new Error(data.error);
            }
        } catch (error) {
            console.error(error);
            showToast(`Error: ${error.message || 'Unable to update releases'}`, true);
        } finally {
            setLoading(false);
        }
    }

    // Toggle Loading Screen / Spinner State
    function setLoading(isLoading) {
        if (isLoading) {
            loadingContainer.classList.remove('hidden');
            feedContainer.classList.add('hidden');
            emptyState.classList.add('hidden');
            refreshIcon.classList.add('rotate-spin');
            btnRefresh.disabled = true;
        } else {
            loadingContainer.classList.add('hidden');
            feedContainer.classList.remove('hidden');
            refreshIcon.classList.remove('rotate-spin');
            btnRefresh.disabled = false;
        }
    }

    // Renders the feed timeline based on active filter and search text
    function renderFeed() {
        feedContainer.innerHTML = '';
        
        let filteredDaysCount = 0;
        let filteredUpdatesCount = 0;
        let searchLower = searchQuery.toLowerCase();

        allReleases.forEach((day, index) => {
            // Filter updates within each day
            const matchedUpdates = day.updates.filter(update => {
                const matchesType = activeFilter === 'all' || update.type.toLowerCase() === activeFilter.toLowerCase();
                const matchesSearch = !searchLower || 
                    day.title.toLowerCase().includes(searchLower) ||
                    update.type.toLowerCase().includes(searchLower) ||
                    update.text.toLowerCase().includes(searchLower);
                return matchesType && matchesSearch;
            });

            if (matchedUpdates.length > 0) {
                filteredDaysCount++;
                filteredUpdatesCount += matchedUpdates.length;

                // Create day block HTML
                const dayBlock = document.createElement('div');
                dayBlock.className = 'day-block fade-in';
                dayBlock.style.animationDelay = `${index * 0.05}s`;

                // Sub-elements
                const node = document.createElement('div');
                node.className = 'day-node';
                dayBlock.appendChild(node);

                const title = document.createElement('div');
                title.className = 'day-title';
                title.innerHTML = `
                    <span>${day.title}</span>
                    <a href="${day.link}" target="_blank" class="source-link" title="Open source documentation">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                `;
                dayBlock.appendChild(title);

                const list = document.createElement('div');
                list.className = 'updates-list';

                matchedUpdates.forEach(update => {
                    const card = document.createElement('div');
                    card.className = 'update-card glass';
                    
                    // Assign CSS variables dynamically for update types
                    const typeColor = getTypeColor(update.type);
                    const typeRgb = getTypeRgb(update.type);
                    card.style.setProperty('--type-color', typeColor);
                    card.style.setProperty('--type-rgb', typeRgb);

                    // Card header with type badge and share actions
                    const cardHeader = document.createElement('div');
                    cardHeader.className = 'update-header';
                    
                    const badge = document.createElement('span');
                    badge.className = 'update-badge';
                    badge.textContent = update.type;
                    cardHeader.appendChild(badge);

                    const actions = document.createElement('div');
                    actions.className = 'update-actions';

                    const copyBtn = document.createElement('button');
                    copyBtn.className = 'action-btn';
                    copyBtn.title = 'Copy update text';
                    copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i>';
                    copyBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        navigator.clipboard.writeText(update.text)
                            .then(() => showToast('Update text copied to clipboard!'))
                            .catch(err => console.error('Failed to copy: ', err));
                    });
                    actions.appendChild(copyBtn);

                    const tweetBtn = document.createElement('button');
                    tweetBtn.className = 'action-btn btn-tweet-action';
                    tweetBtn.title = 'Compose a Tweet';
                    tweetBtn.innerHTML = '<i class="fa-brands fa-x-twitter"></i>';
                    tweetBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        openTweetComposer(day.title, update, day.link);
                    });
                    actions.appendChild(tweetBtn);

                    cardHeader.appendChild(actions);
                    card.appendChild(cardHeader);

                    // Card content (HTML markup parsed from CDATA)
                    const content = document.createElement('div');
                    content.className = 'update-content';
                    content.innerHTML = update.html;
                    card.appendChild(content);

                    list.appendChild(card);
                });

                dayBlock.appendChild(list);
                feedContainer.appendChild(dayBlock);
            }
        });

        // Update stats
        totalDaysEl.textContent = filteredDaysCount;
        totalUpdatesEl.textContent = filteredUpdatesCount;

        // Show/hide empty state
        if (filteredUpdatesCount === 0) {
            emptyState.classList.remove('hidden');
            feedContainer.classList.add('hidden');
        } else {
            emptyState.classList.add('hidden');
            feedContainer.classList.remove('hidden');
        }
    }

    // Helper functions for styles based on update categories
    function getTypeColor(type) {
        const key = type.toLowerCase();
        if (key.includes('feature')) return 'var(--type-feature)';
        if (key.includes('breaking')) return 'var(--type-breaking)';
        if (key.includes('announcement')) return 'var(--type-announcement)';
        if (key.includes('change')) return 'var(--type-change)';
        if (key.includes('issue')) return 'var(--type-issue)';
        return 'var(--type-default)';
    }

    function getTypeRgb(type) {
        const key = type.toLowerCase();
        if (key.includes('feature')) return '16, 185, 129'; // emerald
        if (key.includes('breaking')) return '244, 63, 94'; // rose
        if (key.includes('announcement')) return '6, 182, 212'; // cyan
        if (key.includes('change')) return '168, 85, 247'; // purple
        if (key.includes('issue')) return '251, 191, 36'; // amber
        return '100, 116, 139'; // gray
    }

    // Toast Notification controller
    let toastTimeout;
    function showToast(message, isError = false) {
        clearTimeout(toastTimeout);
        toastMessage.textContent = message;
        
        const icon = toastNotification.querySelector('.toast-icon');
        if (isError) {
            icon.className = 'fa-solid fa-circle-exclamation toast-icon';
            icon.style.color = 'var(--type-breaking)';
        } else {
            icon.className = 'fa-solid fa-circle-check toast-icon';
            icon.style.color = 'var(--type-feature)';
        }

        toastNotification.classList.remove('hidden');
        toastNotification.classList.add('fade-in');
        
        toastTimeout = setTimeout(() => {
            toastNotification.classList.add('hidden');
            toastNotification.classList.remove('fade-in');
        }, 3000);
    }

    // Twitter modal character limit circle UI
    function setProgress(percent) {
        const offset = circumference - (percent / 100 * circumference);
        progressCircle.style.strokeDashoffset = offset;
    }

    function updateTweetProgress() {
        const text = tweetTextarea.value;
        const currentLength = text.length;
        const remaining = 280 - currentLength;
        
        charCounter.textContent = remaining;
        
        // Progress ring percentage
        const percent = Math.min((currentLength / 280) * 100, 100);
        setProgress(percent);

        // Styling based on length warning stages
        if (remaining < 0) {
            charCounter.className = 'char-counter error';
            progressCircle.style.stroke = 'var(--type-breaking)';
        } else if (remaining <= 20) {
            charCounter.className = 'char-counter warning';
            progressCircle.style.stroke = 'var(--type-issue)';
        } else {
            charCounter.className = 'char-counter';
            progressCircle.style.stroke = 'var(--accent-primary)';
        }
    }

    // Modal Compose and Open
    function openTweetComposer(dateTitle, update, link) {
        // Construct pre-filled tweet details
        const prefix = `BigQuery ${update.type} (${dateTitle}): `;
        const hashtags = ` #BigQuery #GoogleCloud`;
        const linkUrl = link ? ` ${link}` : '';
        
        // Max characters left for description
        const overheadLength = prefix.length + hashtags.length + linkUrl.length;
        const maxDescLength = 280 - overheadLength;
        
        let descText = update.text;
        if (descText.length > maxDescLength) {
            descText = descText.substring(0, maxDescLength - 3) + '...';
        }
        
        const fullTweetText = `${prefix}${descText}${linkUrl}${hashtags}`;
        
        tweetTextarea.value = fullTweetText;
        updateTweetProgress();
        
        tweetModal.classList.add('active');
    }

    function closeTweetComposer() {
        tweetModal.classList.remove('active');
    }

    // Interactive event triggers
    btnRefresh.addEventListener('click', () => fetchReleases(true));
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderFeed();
    });

    // Clear filters action
    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        activeFilter = 'all';
        filterPills.forEach(pill => {
            if (pill.dataset.filter === 'all') pill.classList.add('active');
            else pill.classList.remove('active');
        });
        renderFeed();
    });

    // Pills filter controller
    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            activeFilter = pill.dataset.filter;
            renderFeed();
        });
    });

    // Modal Events
    btnCloseModal.addEventListener('click', closeTweetComposer);
    
    // Close modal on click outside modal-container
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetComposer();
    });

    tweetTextarea.addEventListener('input', updateTweetProgress);

    // Simulated Post to X Animation and workflow
    btnSimulateTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        if (text.length > 280) {
            showToast('Cannot tweet: text exceeds 280 characters!', true);
            return;
        }

        // Close the composer with active visual state
        closeTweetComposer();
        showToast('Simulating tweet dispatch...');

        // Simulate flight/dispatch latency
        setTimeout(() => {
            showToast('Tweet successfully posted inside workspace simulation! 🚀');
        }, 1500);
    });

    // Real Share via Twitter Web Intent
    btnPostTwitter.addEventListener('click', () => {
        const text = tweetTextarea.value;
        if (text.length > 280) {
            showToast('Cannot tweet: text exceeds 280 characters!', true);
            return;
        }

        const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(shareUrl, '_blank', 'width=550,height=420');
        closeTweetComposer();
        showToast('Redirected to X to complete composition!');
    });

    // Initial Load
    fetchReleases();
});
