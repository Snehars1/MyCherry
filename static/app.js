document.addEventListener('DOMContentLoaded', () => {
    const chatForm = document.getElementById('chatForm');
    const messageInput = document.getElementById('messageInput');
    const chatMessages = document.getElementById('chatMessages');
    const typingIndicator = document.getElementById('typingIndicator');
    const actionYoutube = document.getElementById('actionYoutube');
    
    // Theme toggle elements
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    
    // Load saved theme preference (default to dark)
    const savedTheme = localStorage.getItem('cherry_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', newTheme);
            localStorage.setItem('cherry_theme', newTheme);
            updateThemeIcon(newTheme);
        });
    }

    // --- Sidebar Collapsible Logic ---
    const toggleLeftSidebar = document.getElementById('toggleLeftSidebar');
    const toggleRightSidebar = document.getElementById('toggleRightSidebar');
    const sidebarLeft = document.getElementById('sidebarLeft');
    const sidebarRight = document.getElementById('sidebarRight');

    // Load saved sidebar preferences
    const leftCollapsed = localStorage.getItem('cherry_left_collapsed') === 'true';
    const rightCollapsed = localStorage.getItem('cherry_right_collapsed') === 'true';

    if (sidebarLeft && toggleLeftSidebar) {
        if (leftCollapsed) {
            sidebarLeft.classList.add('collapsed');
            toggleLeftSidebar.classList.add('collapsed-active');
        }
        toggleLeftSidebar.addEventListener('click', () => {
            const isCollapsed = sidebarLeft.classList.toggle('collapsed');
            toggleLeftSidebar.classList.toggle('collapsed-active', isCollapsed);
            localStorage.setItem('cherry_left_collapsed', isCollapsed);
        });
    }

    if (sidebarRight && toggleRightSidebar) {
        if (rightCollapsed) {
            sidebarRight.classList.add('collapsed');
            toggleRightSidebar.classList.add('collapsed-active');
        }
        toggleRightSidebar.addEventListener('click', () => {
            const isCollapsed = sidebarRight.classList.toggle('collapsed');
            toggleRightSidebar.classList.toggle('collapsed-active', isCollapsed);
            localStorage.setItem('cherry_right_collapsed', isCollapsed);
        });
    }

    function updateThemeIcon(theme) {
        if (!themeToggleBtn) return;
        const icon = themeToggleBtn.querySelector('i');
        if (!icon) return;
        if (theme === 'light') {
            icon.className = 'fa-solid fa-moon';
            themeToggleBtn.title = 'Switch to Dark Mode';
        } else {
            icon.className = 'fa-solid fa-sun';
            themeToggleBtn.title = 'Switch to Light Mode';
        }
    }

    // File upload elements
    const fileUpload = document.getElementById('fileUpload');
    const attachmentPreview = document.getElementById('attachmentPreview');
    const previewFileName = document.getElementById('previewFileName');
    const previewFileIcon = document.getElementById('previewFileIcon');
    const clearFileBtn = document.getElementById('clearFileBtn');

    let selectedFile = null;

    // Generate or retrieve session ID to persist conversation state in backend
    let sessionId = localStorage.getItem('cherry_session_id');
    if (!sessionId) {
        sessionId = 'cherry_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();
        localStorage.setItem('cherry_session_id', sessionId);
    }

    // --- Memory Badge Logic ---
    const memoryCountEl = document.getElementById('memoryCount');
    async function updateMemoryCount() {
        if (!memoryCountEl) return;
        try {
            const res = await fetch('/api/memory/count');
            if (res.ok) {
                const data = await res.json();
                const count = data.count || 0;
                
                // If count changed, add a cute bump animation
                if (memoryCountEl.textContent !== String(count)) {
                    memoryCountEl.textContent = count;
                    memoryCountEl.classList.add('bump');
                    setTimeout(() => {
                        memoryCountEl.classList.remove('bump');
                    }, 400);
                }
            }
        } catch (e) {
            console.error('Failed to fetch memory count:', e);
        }
    }
    // Load initial memory count
    updateMemoryCount();

    // --- Chat History Persistence ---
    let chatHistory = [];
    function saveMessageToHistory(sender, text) {
        // Prevent saving temporary connection error messages to history
        if (text.startsWith('⚠️ Oops!')) return;
        
        chatHistory.push({ sender, text });
        try {
            localStorage.setItem('cherry_chat_history_' + sessionId, JSON.stringify(chatHistory));
        } catch (e) {
            console.error('Failed to save chat history:', e);
        }
    }

    // Load and render chat history on start
    try {
        const storedHistory = localStorage.getItem('cherry_chat_history_' + sessionId);
        if (storedHistory) {
            chatHistory = JSON.parse(storedHistory);
            chatHistory.forEach(msg => {
                appendMessage(msg.sender, msg.text, false); // false = do not re-save
            });
            setTimeout(scrollToBottom, 50); // slight delay to ensure UI has rendered
        }
    } catch (e) {
        console.error('Failed to load chat history:', e);
    }

    // Quick Action Button: Click to automatically send "open youtube"
    if (actionYoutube) {
        actionYoutube.addEventListener('click', () => {
            messageInput.value = "open youtube";
            chatForm.dispatchEvent(new Event('submit'));
        });
    }

    // Handle file selection
    if (fileUpload) {
        fileUpload.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            selectedFile = file;
            previewFileName.textContent = file.name;

            // Change icon based on file type
            if (file.name.toLowerCase().endsWith('.pdf')) {
                previewFileIcon.className = 'fa-solid fa-file-pdf file-icon';
            } else {
                previewFileIcon.className = 'fa-solid fa-file-lines file-icon';
            }

            attachmentPreview.classList.remove('hidden');
            
            // Clear input value to allow selecting the same file again
            fileUpload.value = '';
            scrollToBottom();
        });
    }

    // Handle clearing selected file
    if (clearFileBtn) {
        clearFileBtn.addEventListener('click', () => {
            selectedFile = null;
            attachmentPreview.classList.add('hidden');
        });
    }

    // Submit handler for sending messages
    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const messageText = messageInput.value.trim();
        
        // Block sending if both input text and file attachment are missing
        if (!messageText && !selectedFile) return;

        // Clear input field immediately
        messageInput.value = '';

        // Add user's message to the chat display (with file indicator if attached)
        let displayMsgText = messageText;
        if (selectedFile) {
            displayMsgText = messageText 
                ? `${messageText}\n\n📎 Attached: ${selectedFile.name}`
                : `📎 Attached: ${selectedFile.name}`;
        }
        appendMessage('user', displayMsgText);

        // Show typing indicator and scroll down
        showTyping(true);
        scrollToBottom();

        // Create FormData payload for multipart request
        const formData = new FormData();
        formData.append('message', messageText);
        formData.append('session_id', sessionId);
        if (selectedFile) {
            formData.append('file', selectedFile);
        }

        // Cache file for resetting states
        const sentFile = selectedFile;
        
        // Clear attachment state immediately from UI
        selectedFile = null;
        if (attachmentPreview) {
            attachmentPreview.classList.add('hidden');
        }

        try {
            // Make POST request with Form Data
            const response = await fetch('/api/chat', {
                method: 'POST',
                body: formData // Browser sets Content-Type to multipart/form-data with boundary
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Failed to communicate with Cherry.');
            }

            const data = await response.json();
            
            // Hide typing indicator
            showTyping(false);

            // Add Cherry's response to the chat
            appendMessage('cherry', data.response);

            // Refresh memory count
            updateMemoryCount();

        } catch (error) {
            console.error('Error sending message:', error);
            showTyping(false);
            
            // Render error bubble in chat
            appendMessage('cherry', `⚠️ Oops! I ran into an error: ${error.message}. Please make sure the backend is running and your .env file is set up correctly.`);
        }

        scrollToBottom();
    });

    // Helper to format messages (basic markdown support for **bold** and newlines)
    function formatMessageText(text) {
        // Escape HTML to prevent XSS
        let escaped = text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

        // Convert **bold** to a styled document title heading
        escaped = escaped.replace(/\*\*(.*?)\*\*/g, '<span class="doc-title">$1</span>');

        // Convert • bullet lines into styled list items
        escaped = escaped.replace(/(^|<br>)(• )(.*?)(?=<br>|$)/g, (match, br, bullet, content) => {
            return `${br}<span class="bullet-item"><span class="bullet-dot">•</span><span class="bullet-text">${content}</span></span>`;
        });

        // Convert newlines to <br>
        return escaped.replace(/\n/g, '<br>');
    }

    // Helper to append message rows to the container
    function appendMessage(sender, text, save = true) {
        const row = document.createElement('div');
        row.className = `message-row ${sender}-msg-row animate-fade-in`;

        // Create avatar image
        const avatar = document.createElement('img');
        avatar.className = 'message-avatar';
        avatar.src = sender === 'cherry' ? '/static/cherry_avatar.png' : '/static/user_avatar.png';
        avatar.alt = sender === 'cherry' ? 'Cherry' : 'User';

        // Create bubble container
        const bubble = document.createElement('div');
        bubble.className = `message-bubble ${sender}-bubble`;

        // Content
        const content = document.createElement('div');
        content.className = 'bubble-content';
        content.innerHTML = formatMessageText(text);

        // Time tag
        const time = document.createElement('div');
        time.className = 'bubble-time';
        time.textContent = getFormattedTime();

        bubble.appendChild(content);
        bubble.appendChild(time);
        
        row.appendChild(avatar);
        row.appendChild(bubble);

        chatMessages.appendChild(row);

        if (save) {
            saveMessageToHistory(sender, text);
        }
    }

    // Get current time formatted as HH:MM
    function getFormattedTime() {
        const now = new Date();
        let hours = now.getHours();
        let minutes = now.getMinutes();
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12; // the hour '0' should be '12'
        minutes = minutes < 10 ? '0' + minutes : minutes;
        return `${hours}:${minutes} ${ampm}`;
    }

    // Show/Hide the typing indicator row
    function showTyping(show) {
        if (show) {
            typingIndicator.classList.remove('hidden');
        } else {
            typingIndicator.classList.add('hidden');
        }
    }

    // Smooth scroll the messages container to the bottom
    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    // --- Weather Widget Logic ---
    const weatherSearchInput = document.getElementById('weatherSearchInput');
    const weatherSearchBtn = document.getElementById('weatherSearchBtn');
    const weatherBody = document.getElementById('weatherBody');

    async function fetchWeather(city) {
        if (!weatherBody) return;
        weatherBody.innerHTML = `
            <div class="weather-loading">
                <i class="fa-solid fa-spinner fa-spin"></i>
                <p>Fetching weather...</p>
            </div>
        `;
        try {
            // 1. Geocode city name to lat/lon using Open-Meteo's free geocoding API
            const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
            if (!geoRes.ok) throw new Error('City lookup failed');
            const geoData = await geoRes.json();
            if (!geoData.results || geoData.results.length === 0) {
                throw new Error('City not found 🌸');
            }
            const location = geoData.results[0];
            const lat = location.latitude;
            const lon = location.longitude;
            const cityName = location.name;
            const countryCode = location.country_code ? location.country_code.toLowerCase() : '';

            // 2. Fetch weather using lat/lon using Open-Meteo's free weather API
            const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`);
            if (!weatherRes.ok) throw new Error('Weather fetch failed');
            const weatherData = await weatherRes.json();
            const current = weatherData.current;

            // Map weather code to icon and description
            const weatherMap = {
                0: { icon: 'fa-sun', desc: 'Sunny', color: '#ffb703' },
                1: { icon: 'fa-cloud-sun', desc: 'Mainly Clear', color: '#ffd166' },
                2: { icon: 'fa-cloud-sun', desc: 'Partly Cloudy', color: '#a8dadc' },
                3: { icon: 'fa-cloud', desc: 'Overcast', color: '#90e0ef' },
                45: { icon: 'fa-smog', desc: 'Foggy', color: '#b8c0ff' },
                48: { icon: 'fa-smog', desc: 'Depositing Rime Fog', color: '#b8c0ff' },
                51: { icon: 'fa-cloud-rain', desc: 'Light Drizzle', color: '#457b9d' },
                53: { icon: 'fa-cloud-rain', desc: 'Drizzle', color: '#457b9d' },
                55: { icon: 'fa-cloud-rain', desc: 'Dense Drizzle', color: '#1d3557' },
                61: { icon: 'fa-cloud-showers-heavy', desc: 'Light Rain', color: '#457b9d' },
                63: { icon: 'fa-cloud-showers-heavy', desc: 'Rain', color: '#457b9d' },
                65: { icon: 'fa-cloud-showers-heavy', desc: 'Heavy Rain', color: '#1d3557' },
                71: { icon: 'fa-snowflake', desc: 'Light Snow', color: '#e0f2fe' },
                73: { icon: 'fa-snowflake', desc: 'Snow', color: '#e0f2fe' },
                75: { icon: 'fa-snowflake', desc: 'Heavy Snow', color: '#bae6fd' },
                80: { icon: 'fa-cloud-showers-water', desc: 'Light Showers', color: '#457b9d' },
                81: { icon: 'fa-cloud-showers-water', desc: 'Showers', color: '#457b9d' },
                82: { icon: 'fa-cloud-showers-water', desc: 'Violent Showers', color: '#1d3557' },
                95: { icon: 'fa-cloud-bolt', desc: 'Thunderstorm', color: '#f72585' }
            };

            const code = current.weather_code;
            const wInfo = weatherMap[code] || (code >= 95 ? weatherMap[95] : code >= 80 ? weatherMap[81] : code >= 71 ? weatherMap[73] : code >= 51 ? weatherMap[53] : weatherMap[3]);

            const temp = Math.round(current.temperature_2m);
            const feelsLike = Math.round(current.apparent_temperature);
            const humidity = current.relative_humidity_2m;
            const wind = Math.round(current.wind_speed_10m);
            const precipitation = current.precipitation;
            
            const flagUrl = countryCode ? `https://flagcdn.com/16x12/${countryCode}.png` : '';

            weatherBody.innerHTML = `
                <div class="weather-info animate-fade-in">
                    <div class="weather-location">
                        <span class="city-name">${cityName}</span>
                        ${flagUrl ? `<img src="${flagUrl}" alt="${countryCode}" class="country-flag">` : ''}
                    </div>
                    
                    <div class="weather-main">
                        <i class="fa-solid ${wInfo.icon} weather-main-icon" style="color: ${wInfo.color};"></i>
                        <div class="weather-temp-container">
                            <span class="weather-temp">${temp}</span>
                            <span class="weather-unit">°C</span>
                        </div>
                        <span class="weather-desc">${wInfo.desc}</span>
                    </div>
                    
                    <div class="weather-details">
                        <div class="w-detail-item">
                            <i class="fa-solid fa-temperature-half detail-icon"></i>
                            <div class="detail-text">
                                <span class="detail-label">Feels Like</span>
                                <span class="detail-value">${feelsLike}°C</span>
                            </div>
                        </div>
                        <div class="w-detail-item">
                            <i class="fa-solid fa-droplet detail-icon"></i>
                            <div class="detail-text">
                                <span class="detail-label">Humidity</span>
                                <span class="detail-value">${humidity}%</span>
                            </div>
                        </div>
                        <div class="w-detail-item">
                            <i class="fa-solid fa-wind detail-icon"></i>
                            <div class="detail-text">
                                <span class="detail-label">Wind</span>
                                <span class="detail-value">${wind} km/h</span>
                            </div>
                        </div>
                        <div class="w-detail-item">
                            <i class="fa-solid fa-cloud-showers-heavy detail-icon"></i>
                            <div class="detail-text">
                                <span class="detail-label">Rain</span>
                                <span class="detail-value">${precipitation} mm</span>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            // Cache city in localStorage
            localStorage.setItem('cherry_weather_city', cityName);
        } catch (error) {
            weatherBody.innerHTML = `
                <div class="weather-error">
                    <i class="fa-solid fa-circle-exclamation error-icon"></i>
                    <p>${error.message}</p>
                </div>
            `;
        }
    }

    if (weatherSearchBtn) {
        weatherSearchBtn.addEventListener('click', () => {
            const city = weatherSearchInput.value.trim();
            if (city) {
                fetchWeather(city);
                weatherSearchInput.value = '';
            }
        });
    }

    if (weatherSearchInput) {
        weatherSearchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const city = weatherSearchInput.value.trim();
                if (city) {
                    fetchWeather(city);
                    weatherSearchInput.value = '';
                }
            }
        });
    }

    // Load initial weather
    const savedCity = localStorage.getItem('cherry_weather_city') || 'New York';
    fetchWeather(savedCity);

    // --- Calendar Events & Reminders Logic ---
    const eventTitleInput = document.getElementById('eventTitleInput');
    const eventTimeInput = document.getElementById('eventTimeInput');
    const addEventBtn = document.getElementById('addEventBtn');
    const eventList = document.getElementById('eventList');

    let events = [];
    let currentCalDate = new Date(); // Month currently viewed in mini-calendar
    let selectedCalDate = null;      // Date clicked for filtering/adding
    let activeFilter = 'all';        // Event category filter ('all', 'upcoming', 'completed')

    // Helper to format local date to HTML5 datetime-local string
    function formatLocalDateTime(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}`;
    }

    // Set initial date picker value
    if (eventTimeInput) {
        eventTimeInput.value = formatLocalDateTime(new Date());
    }

    // Load events from localStorage
    try {
        const storedEvents = localStorage.getItem('cherry_events');
        if (storedEvents) {
            events = JSON.parse(storedEvents);
        }
    } catch (e) {
        console.error('Failed to load events:', e);
    }

    // Save events to localStorage
    function saveEvents() {
        try {
            localStorage.setItem('cherry_events', JSON.stringify(events));
        } catch (e) {
            console.error('Failed to save events:', e);
        }
    }

    // --- Mini Month Calendar Logic ---
    const prevMonthBtn = document.getElementById('prevMonthBtn');
    const nextMonthBtn = document.getElementById('nextMonthBtn');
    const currentMonthYear = document.getElementById('currentMonthYear');
    const miniCalendarDays = document.getElementById('miniCalendarDays');

    function renderMiniCalendar() {
        if (!miniCalendarDays || !currentMonthYear) return;

        const year = currentCalDate.getFullYear();
        const month = currentCalDate.getMonth();

        // Set month header
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        currentMonthYear.textContent = `${monthNames[month]} ${year}`;

        // Get first day of month and number of days
        const firstDayIndex = new Date(year, month, 1).getDay();
        const lastDay = new Date(year, month + 1, 0).getDate();

        miniCalendarDays.innerHTML = '';

        // Render empty cells for days before the 1st
        for (let i = 0; i < firstDayIndex; i++) {
            const emptyCell = document.createElement('div');
            emptyCell.className = 'calendar-day-cell empty-cell';
            miniCalendarDays.appendChild(emptyCell);
        }

        // Today's date info
        const today = new Date();

        // Render month days
        for (let day = 1; day <= lastDay; day++) {
            const cell = document.createElement('div');
            cell.className = 'calendar-day-cell';
            cell.textContent = day;

            const thisDate = new Date(year, month, day);

            // Check if matches today
            if (day === today.getDate() && month === today.getMonth() && year === today.getFullYear()) {
                cell.classList.add('current-day');
            }

            // Check if matches selected day
            if (selectedCalDate && 
                day === selectedCalDate.getDate() && 
                month === selectedCalDate.getMonth() && 
                year === selectedCalDate.getFullYear()) {
                cell.classList.add('selected-day');
            }

            // Check if this date has any events
            const hasEvent = events.some(event => {
                const eventDate = new Date(event.time);
                return eventDate.getDate() === day && 
                       eventDate.getMonth() === month && 
                       eventDate.getFullYear() === year;
            });

            if (hasEvent) {
                const dot = document.createElement('span');
                dot.className = 'event-dot';
                cell.appendChild(dot);
            }

            // Handle day click (toggle selection)
            cell.addEventListener('click', () => {
                if (selectedCalDate && 
                    selectedCalDate.getDate() === day && 
                    selectedCalDate.getMonth() === month && 
                    selectedCalDate.getFullYear() === year) {
                    // Toggle off selected date
                    selectedCalDate = null;
                } else {
                    selectedCalDate = thisDate;
                    
                    // Update input date time input
                    const now = new Date();
                    const targetTime = new Date(year, month, day, now.getHours(), now.getMinutes());
                    eventTimeInput.value = formatLocalDateTime(targetTime);
                }
                renderMiniCalendar();
                renderEvents();
            });

            miniCalendarDays.appendChild(cell);
        }
    }

    if (prevMonthBtn) {
        prevMonthBtn.addEventListener('click', () => {
            currentCalDate.setMonth(currentCalDate.getMonth() - 1);
            renderMiniCalendar();
        });
    }

    if (nextMonthBtn) {
        nextMonthBtn.addEventListener('click', () => {
            currentCalDate.setMonth(currentCalDate.getMonth() + 1);
            renderMiniCalendar();
        });
    }

    // --- Quick Filters Logic ---
    const filterBtns = document.querySelectorAll('.event-filters-container .filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.getAttribute('data-filter');
            renderEvents();
        });
    });

    // Render events list
    function renderEvents() {
        if (!eventList) return;
        eventList.innerHTML = '';

        // Filter out completed events that were triggered more than 5 minutes ago to keep list tidy
        const nowTime = Date.now();
        events = events.filter(e => {
            if (e.triggered && (nowTime - e.triggeredTime > 5 * 60 * 1000)) {
                return false;
            }
            return true;
        });

        // Filter events by selected category (All, Upcoming, Completed)
        let filteredEvents = [...events];

        if (activeFilter === 'upcoming') {
            filteredEvents = filteredEvents.filter(e => !e.triggered);
        } else if (activeFilter === 'completed') {
            filteredEvents = filteredEvents.filter(e => e.triggered);
        }

        // Filter events by selected date (if a date is clicked on mini calendar)
        if (selectedCalDate) {
            filteredEvents = filteredEvents.filter(e => {
                const eDate = new Date(e.time);
                return eDate.getDate() === selectedCalDate.getDate() &&
                       eDate.getMonth() === selectedCalDate.getMonth() &&
                       eDate.getFullYear() === selectedCalDate.getFullYear();
            });
        }

        // Sort events chronologically
        filteredEvents.sort((a, b) => new Date(a.time) - new Date(b.time));

        if (filteredEvents.length === 0) {
            let emptyMsg = 'No upcoming events 🌸';
            if (activeFilter === 'completed') {
                emptyMsg = 'No completed events 🌸';
            }
            if (selectedCalDate) {
                const dateStr = selectedCalDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
                emptyMsg = `No events on ${dateStr} 🌸`;
            }
            eventList.innerHTML = `<li class="no-events">${emptyMsg}</li>`;
            return;
        }

        filteredEvents.forEach((event) => {
            // Find global index in the original list for deletion
            const globalIndex = events.indexOf(event);

            const li = document.createElement('li');
            li.className = 'event-item';
            
            const infoBlock = document.createElement('div');
            infoBlock.className = 'event-info-block';

            const title = document.createElement('span');
            title.className = 'event-title';
            title.textContent = event.title;
            if (event.triggered) {
                title.style.textDecoration = 'line-through';
                title.style.opacity = '0.6';
            }

            const time = document.createElement('span');
            time.className = 'event-time';
            
            const eventDate = new Date(event.time);
            time.textContent = eventDate.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

            infoBlock.appendChild(title);
            infoBlock.appendChild(time);

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-event-btn';
            deleteBtn.title = 'Delete Event';
            deleteBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
            deleteBtn.addEventListener('click', () => deleteEvent(globalIndex));

            li.appendChild(infoBlock);
            li.appendChild(deleteBtn);
            eventList.appendChild(li);
        });
    }

    // Add new event
    function addEvent() {
        const title = eventTitleInput.value.trim();
        const timeVal = eventTimeInput.value;
        
        if (!title) {
            alert('Please enter an event title 🌸');
            return;
        }
        if (!timeVal) {
            alert('Please select a date and time 📅');
            return;
        }

        const newEvent = {
            title: title,
            time: timeVal,
            triggered: false
        };

        events.push(newEvent);
        saveEvents();
        renderEvents();
        renderMiniCalendar(); // Redraw mini calendar to show event indicator dot!

        // Clear inputs
        eventTitleInput.value = '';
        
        // Reset date time input to either selected date or current date/time
        if (selectedCalDate) {
            const now = new Date();
            const targetTime = new Date(selectedCalDate.getFullYear(), selectedCalDate.getMonth(), selectedCalDate.getDate(), now.getHours(), now.getMinutes());
            eventTimeInput.value = formatLocalDateTime(targetTime);
        } else {
            eventTimeInput.value = formatLocalDateTime(new Date());
        }

        // Request browser notification permission if not yet granted
        if (window.Notification && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    }

    // Delete event
    function deleteEvent(index) {
        events.splice(index, 1);
        saveEvents();
        renderEvents();
        renderMiniCalendar(); // Redraw mini calendar to update event indicator dots!
    }

    // Check reminders every 5 seconds
    function checkReminders() {
        const now = new Date();
        let changed = false;

        events.forEach(event => {
            if (!event.triggered) {
                const eventTime = new Date(event.time);
                // Check if current time is equal or past the event time
                if (now >= eventTime) {
                    event.triggered = true;
                    event.triggeredTime = Date.now();
                    changed = true;

                    // Trigger browser system notification
                    if (window.Notification && Notification.permission === 'granted') {
                        new Notification('Cherry Reminder 🍒', {
                            body: `Don't forget: ${event.title}!`,
                            icon: '/static/cherry_avatar.png'
                        });
                    }

                    // Append a cute reminder message directly in the chat!
                    appendMessage('cherry', `🌸 <strong>Reminder:</strong> Don't forget: <em>${event.title}</em>! ✨`);
                    scrollToBottom();
                }
            }
        });

        if (changed) {
            saveEvents();
            renderEvents();
            renderMiniCalendar();
        }
    }

    if (addEventBtn) {
        addEventBtn.addEventListener('click', addEvent);
    }

    if (eventTitleInput) {
        eventTitleInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                addEvent();
            }
        });
    }

    // Initial render and start check interval
    renderMiniCalendar();
    renderEvents();
    setInterval(checkReminders, 5000);
});
