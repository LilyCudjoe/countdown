// --- WebGL Shader (Frozen Light) ---
const canvas = document.getElementById('bg-shader');
const gl = canvas.getContext('webgl');
if (gl) {
    const vs = `attribute vec2 p; varying vec2 v; void main() { v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
    const fs = `
        precision highp float;
        uniform float t; uniform vec2 r; uniform vec2 m; varying vec2 v;
        void main() {
            vec2 uv = v; vec2 mouse = m / r;
            vec3 col = vec3(0.02, 0.05, 0.1);
            for(float i = 1.0; i < 4.0; i++) {
                float s = i * 0.2; float o = i * 2.0; float b = 0.05 / i;
                float w = sin(uv.x * 2.0 + t * s + o) * 0.1;
                float l = abs(uv.y - 0.5 + w);
                col += (vec3(0.49, 0.83, 0.99) * b) / pow(l, 0.8);
            }
            float d = distance(uv, vec2(mouse.x, 1.0 - mouse.y));
            col += vec3(0.49, 0.83, 0.99) * (0.05 / (d + 0.5));
            gl_FragColor = vec4(col, 1.0);
        }
    `;
    const prog = gl.createProgram();
    const shader = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog); gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const pl = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(pl);
    gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    const tl = gl.getUniformLocation(prog, 't'), rl = gl.getUniformLocation(prog, 'r'), ml = gl.getUniformLocation(prog, 'm');
    let mx = 0, my = 0; window.addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; });
    function anim(tm) {
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform1f(tl, tm * 0.001); gl.uniform2f(rl, canvas.width, canvas.height); gl.uniform2f(ml, mx, my);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); requestAnimationFrame(anim);
    }
    requestAnimationFrame(anim);
}

// --- App State ---
let events = JSON.parse(localStorage.getItem('glacier_events')) || [];
let activeEventId = localStorage.getItem('glacier_active_id') || (events[0] ? events[0].id : null);
let countdownInterval = null;
let countdownEndedNotified = false;
let selectedCategory = 'Travel';

// --- Helper: Save State ---
function saveToStorage() {
    localStorage.setItem('glacier_events', JSON.stringify(events));
    localStorage.setItem('glacier_active_id', activeEventId);
}

function playCountdownEndedSound() {
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = 520;
        gain.gain.value = 0.15;
        oscillator.connect(gain);
        gain.connect(audioCtx.destination);
        oscillator.start();
        oscillator.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
        oscillator.stop(audioCtx.currentTime + 0.45);
    } catch (e) {
        console.warn('Audio notification unavailable', e);
    }
}

function notifyCountdownEnded(eventName) {
    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
        new Notification('Countdown complete', {
            body: `${eventName} is now live!`,
            icon: 'https://www.google.com/s2/favicons?domain=example.com',
        });
        return;
    }

    if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
                new Notification('Countdown complete', {
                    body: `${eventName} is now live!`,
                    icon: 'https://www.google.com/s2/favicons?domain=example.com',
                });
            }
        });
    }
}

// --- UI Interactions ---
const modal = document.getElementById('add-event-modal');
const modalContent = document.getElementById('modal-content');
const fab = document.getElementById('fab-add');

function openAddModal() {
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        modalContent.classList.remove('translate-y-8');
    }, 10);
}

function closeAddModal() {
    modal.classList.add('opacity-0');
    modalContent.classList.add('translate-y-8');
    setTimeout(() => modal.classList.add('hidden'), 300);
}

fab.addEventListener('click', openAddModal);

// --- Core Logic ---
function deleteEvent(e, id) {
    e.stopPropagation();
    events = events.filter(ev => ev.id != id);
    if (activeEventId == id) {
        activeEventId = events.length > 0 ? events[0].id : null;
    }
    saveToStorage();
    renderDashboard();
}

function renderDashboard() {
    const container = document.getElementById('events-container');
    const empty = document.getElementById('empty-state');
    
    // Clear existing list
    container.innerHTML = '';

    if (events.length === 0) {
        empty.classList.remove('hidden');
        document.getElementById('active-event-title').innerText = "No Event Selected";
        document.getElementById('timer-container').classList.add('hidden');
        document.getElementById('event-passed-msg').classList.add('hidden');
        return;
    }

    empty.classList.add('hidden');
    
    // Sort by date (nearest first)
    const sortedEvents = [...events].sort((a, b) => new Date(a.date) - new Date(b.date));

    sortedEvents.forEach(event => {
        const isActive = event.id == activeEventId;
        const card = document.createElement('div');
        card.className = `glass-panel p-5 rounded-lg flex items-center gap-4 transition-all duration-300 cursor-pointer active:scale-[0.98] hover:bg-surface-container-highest/40 relative group ${isActive ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20' : ''}`;
        
        const timeLeft = new Date(event.date) - new Date();
        const daysLeft = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60 * 24)));
        
        card.innerHTML = `
            <div class="w-12 h-12 rounded-full ${isActive ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-on-surface-variant'} flex items-center justify-center border border-primary/10 shrink-0">
                <span class="material-symbols-outlined text-xl">${timeLeft < 0 ? 'check_circle' : 'schedule'}</span>
            </div>
            <div class="flex-grow">
                <h4 class="font-semibold text-on-surface text-sm">${event.name}</h4>
                <p class="text-[10px] text-on-surface-variant uppercase font-medium">${new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
            </div>
            <div class="text-right flex items-center gap-3">
                <div class="flex flex-col items-end">
                    <span class="text-primary font-bold text-lg leading-none">${daysLeft}d</span>
                    <p class="text-[8px] text-on-surface-variant uppercase tracking-tighter">Left</p>
                </div>
                <button onclick="deleteEvent(event, ${event.id})" class="text-on-surface-variant/40 hover:text-error transition-colors p-1">
                    <span class="material-symbols-outlined text-lg">delete</span>
                </button>
            </div>
        `;
        card.onclick = () => {
            activeEventId = event.id;
            saveToStorage();
            renderDashboard();
        };
        container.appendChild(card);
    });

    startCountdown();
}

function startCountdown() {
    if (countdownInterval) clearInterval(countdownInterval);
    
    const activeEvent = events.find(e => e.id == activeEventId);
    const timerContainer = document.getElementById('timer-container');
    const passedMsg = document.getElementById('event-passed-msg');

    if (!activeEvent) {
        document.getElementById('active-event-title').innerText = "Select an Event";
        timerContainer.classList.add('hidden');
        passedMsg.classList.add('hidden');
        return;
    }

    document.getElementById('active-event-title').innerText = activeEvent.name;

    const update = () => {
        const now = new Date().getTime();
        const target = new Date(activeEvent.date).getTime();
        const distance = target - now;

        if (distance < 0) {
            timerContainer.classList.add('hidden');
            passedMsg.classList.remove('hidden');

            if (!countdownEndedNotified) {
                countdownEndedNotified = true;
                playCountdownEndedSound();
                notifyCountdownEnded(activeEvent.name);
            }
            return;
        }

        timerContainer.classList.remove('hidden');
        passedMsg.classList.add('hidden');
        countdownEndedNotified = false;

        const d = Math.floor(distance / (1000 * 60 * 60 * 24));
        const h = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const m = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const s = Math.floor((distance % (1000 * 60)) / 1000);

        document.getElementById('days').innerText = d.toString().padStart(2, '0');
        document.getElementById('hours').innerText = h.toString().padStart(2, '0');
        document.getElementById('minutes').innerText = m.toString().padStart(2, '0');
        document.getElementById('seconds').innerText = s.toString().padStart(2, '0');
    };

    update();
    countdownInterval = setInterval(update, 1000);
}

document.getElementById('save-event-btn').addEventListener('click', () => {
    const name = document.getElementById('event_name').value;
    const date = document.getElementById('event_datetime').value;
    
    if (!name || !date) {
        alert('Please fill in both event name and target date.');
        return;
    }

    const newEvent = { 
        id: Date.now(), 
        name, 
        date 
    };
    
    events.push(newEvent);
    activeEventId = newEvent.id; // Switch to the newly created event
    
    saveToStorage();
    
    // Clear inputs
    document.getElementById('event_name').value = '';
    document.getElementById('event_datetime').value = '';
    
    // Transition back to dashboard
    closeAddModal();
    renderDashboard();
});

document.getElementById('clear-events-btn').addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all events?')) {
        events = [];
        activeEventId = null;
        saveToStorage();
        renderDashboard();
    }
});

// Initialize view
renderDashboard();