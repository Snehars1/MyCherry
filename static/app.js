document.addEventListener('DOMContentLoaded', () => {
    const chatForm = document.getElementById('chatForm');
    const messageInput = document.getElementById('messageInput');
    const chatMessages = document.getElementById('chatMessages');
    const typingIndicator = document.getElementById('typingIndicator');
    const actionYoutube = document.getElementById('actionYoutube');
    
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
    function appendMessage(sender, text) {
        const row = document.createElement('div');
        row.className = `message-row ${sender}-msg-row animate-fade-in`;

        // Create avatar image
        const avatar = document.createElement('img');
        avatar.className = 'message-avatar';
        avatar.src = sender === 'cherry' ? '/static/cherry_avatar.png' : 'https://api.dicebear.com/7.x/adventurer/svg?seed=user_cherry';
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
});
