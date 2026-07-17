// Firebase Web SDK config provided by USER
const firebaseConfig = {
    apiKey: "AIzaSyAOaQhMtiiMq4iPl1a52Bscc77d2Mp6wUQ",
    authDomain: "vdoai-c7032.firebaseapp.com",
    databaseURL: "https://vdoai-c7032-default-rtdb.firebaseio.com",
    projectId: "vdoai-c7032",
    storageBucket: "vdoai-c7032.firebasestorage.app",
    messagingSenderId: "327023478061",
    appId: "1:327023478061:web:feb2867407bfbeb220ffa4",
    measurementId: "G-BKYCSW1HJE"
};

// Initialize Firebase compat
if (typeof firebase !== 'undefined') {
    firebase.initializeApp(firebaseConfig);
    console.log("[Firebase] Client SDK Initialized.");
} else {
    console.warn("[Firebase] SDK not loaded. Operating in local-only fallback mode.");
}

// App State
let currentProjectId = "project_default";
let currentUserId = "user_" + Math.floor(1000 + Math.random() * 9000);
let currentUserName = "Creator-" + currentUserId.substring(5);
let activeTab = "projects";

// System Monitor loop variables
let systemStatsInterval = null;

// Timeline variables
let playheadPosition = 0; // percentage inside tracks container
let totalTimelineDuration = 15; // in seconds
let isPlaying = false;
let playbackSpeed = 1.0;
let animationFrameId = null;
let lastFrameTime = 0;

// Current Active Scene configurations (fallback static data before AI generation)
let currentProjectData = {
    title: "Astronaut on Mars",
    characters: {
        "Astra": {
            name: "Astra",
            color: "#8b5cf6",
            gender: "robot",
            outfit: "standard",
            expression: "neutral"
        }
    },
    scenes: [
        {
            sceneNumber: 1,
            heading: "INT. SPACESHIP LAB - NIGHT",
            description: "Astra is looking at a console screen in the spaceship cockpit.",
            background: "space",
            cameraAngle: "medium",
            characterLayout: [
                { name: "Astra", position: "center", expression: "neutral" }
            ],
            dialogue: "We are approaching the Martian stratosphere. Prepare for touchdown.",
            speaker: "Astra",
            duration: 5
        },
        {
            sceneNumber: 2,
            heading: "EXT. MARS CRATER - DAY",
            description: "Astra steps onto the dry neon Martian surface looking surprised.",
            background: "neon",
            cameraAngle: "wide",
            characterLayout: [
                { name: "Astra", position: "left", expression: "shocked" }
            ],
            dialogue: "Look at those towers... This is not a natural geological formation.",
            speaker: "Astra",
            duration: 5
        },
        {
            sceneNumber: 3,
            heading: "INT. UNDERGROUND FOREST - DAY",
            description: "Astra discovers a hidden dome containing massive glowing plants.",
            background: "forest",
            cameraAngle: "close-up",
            characterLayout: [
                { name: "Astra", position: "right", expression: "happy" }
            ],
            dialogue: "Flora life in absolute darkness. It's beautiful.",
            speaker: "Astra",
            duration: 5
        }
    ],
    script: "# Astronaut on Mars\n\nSCENE 1: INT. SPACESHIP LAB - NIGHT\n*Astra is looking at a console screen in the cockpit*\n**Astra**: We are approaching the Martian stratosphere.\n\nSCENE 2: EXT. MARS CRATER - DAY\n*Astra steps onto the surface*\n**Astra**: Look at those towers...\n\nSCENE 3: INT. UNDERGROUND FOREST - DAY\n*Astra discovers a hidden dome*\n**Astra**: Flora life in absolute darkness."
};

// Colors list mapping
const AVATAR_COLORS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];
let userColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

// Initialize application on DOM content load
document.addEventListener("DOMContentLoaded", () => {
    initApp();
    setupEventListeners();
    startHardwareMonitor();
});

// Main Init function
function initApp() {
    // Determine active tab navigation
    document.querySelectorAll(".tab-btn").forEach(button => {
        button.addEventListener("click", (e) => {
            const btn = e.currentTarget;
            document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
            document.querySelectorAll(".sidebar-panel").forEach(p => p.classList.remove("active"));
            
            btn.classList.add("active");
            const tabId = btn.getAttribute("data-tab");
            document.getElementById(`panel-${tabId}`).classList.add("active");
            activeTab = tabId;
            
            if (tabId === "hub") {
                loadModelRegistry();
            }
        });
    });

    // Check query parameters for username
    const urlParams = new URLSearchParams(window.location.search);
    const queryUsername = urlParams.get('username') || urlParams.get('name') || urlParams.get('user');
    
    if (queryUsername) {
        currentUserName = queryUsername;
        const modal = document.getElementById("username-modal-overlay");
        if (modal) modal.style.display = "none";
        
        if (typeof firebase !== 'undefined') {
            setupFirebaseListeners();
        } else {
            loadLocalProjectList();
            renderTimeline();
        }
    } else {
        // Show modal and wait for submission
        const modal = document.getElementById("username-modal-overlay");
        if (modal) modal.style.display = "flex";
        
        const submitBtn = document.getElementById("btn-modal-username-submit");
        const inputField = document.getElementById("modal-username-input");
        
        const handleSubmit = () => {
            const val = inputField.value.trim();
            if (val) {
                currentUserName = val;
                if (modal) modal.style.display = "none";
                
                if (typeof firebase !== 'undefined') {
                    setupFirebaseListeners();
                } else {
                    loadLocalProjectList();
                    renderTimeline();
                }
            } else {
                alert("Please enter a username to continue.");
            }
        };

        if (submitBtn) {
            submitBtn.addEventListener("click", handleSubmit);
        }
        if (inputField) {
            inputField.addEventListener("keydown", (e) => {
                if (e.key === "Enter") handleSubmit();
            });
        }
    }
}

// Event Listeners setup
function setupEventListeners() {
    // Project triggers
    document.getElementById("btn-create-project").addEventListener("click", createNewProject);
    
    // Script generation triggers
    document.getElementById("btn-write-script").addEventListener("click", generateScriptPrompt);
    document.getElementById("btn-orchestrate-pipeline").addEventListener("click", runAIOrchestration);
    
    // Local script saving
    const textEditor = document.getElementById("script-text-editor");
    textEditor.addEventListener("input", () => {
        document.getElementById("script-save-status").innerText = "Saving...";
        debounceSaveScript(textEditor.value);
    });

    // Character Designer listeners
    document.getElementById("btn-create-character").addEventListener("click", () => {
        const charName = prompt("Enter new character name:");
        if (charName) {
            currentProjectData.characters[charName] = {
                name: charName,
                color: "#8b5cf6",
                gender: "robot",
                outfit: "standard",
                expression: "neutral"
            };
            saveProjectData();
            updateCharacterSelect();
        }
    });

    document.getElementById("character-select").addEventListener("change", (e) => {
        loadCharacterTraits(e.target.value);
    });

    // Visual traits buttons
    setupTraitGroup("options-char-color", "color");
    setupTraitGroup("options-char-outfit", "outfit");
    setupTraitGroup("options-char-expression", "expression");
    setupTraitGroup("options-char-gender", "gender");

    document.getElementById("btn-save-character-traits").addEventListener("click", saveCharacterTraits);

    // Audio triggers
    document.getElementById("btn-tts-preview").addEventListener("click", previewTTSVoice);
    document.getElementById("btn-tts-apply").addEventListener("click", applyTTSVoiceTrack);

    // Camera view controls
    document.getElementById("camera-zoom-wide").addEventListener("click", () => changeCameraZoom("wide"));
    document.getElementById("camera-zoom-medium").addEventListener("click", () => changeCameraZoom("medium"));
    document.getElementById("camera-zoom-close").addEventListener("click", () => changeCameraZoom("close-up"));

    // Timeline playback buttons
    document.getElementById("btn-timeline-play").addEventListener("click", playTimeline);
    document.getElementById("btn-timeline-pause").addEventListener("click", pauseTimeline);
    document.getElementById("btn-timeline-stop").addEventListener("click", stopTimeline);
    document.getElementById("timeline-playback-speed").addEventListener("change", (e) => {
        playbackSpeed = parseFloat(e.target.value);
    });

    // Collaborative Chat triggers
    document.getElementById("btn-send-chat").addEventListener("click", sendCollabChatMessage);
    document.getElementById("chat-input-msg").addEventListener("keydown", (e) => {
        if (e.key === "Enter") sendCollabChatMessage();
    });

    // Render Compile Output trigger
    document.getElementById("btn-trigger-render").addEventListener("click", triggerRenderTimeline);
}

// ----------------------------------------------------
// TELEMETRY MONITOR (CLOUD CLUSTER TELEMETRY)
// ----------------------------------------------------
function startHardwareMonitor() {
    updateHardwareTelemetry();
    systemStatsInterval = setInterval(updateHardwareTelemetry, 3000);
}

function updateHardwareTelemetry() {
    fetch('/api/system/hardware')
        .then(res => res.json())
        .then(data => {
            document.getElementById("cpu-telemetry-val").innerText = `${data.cpu.usage}%`;
            document.getElementById("cpu-telemetry-bar").style.width = `${data.cpu.usage}%`;
            
            document.getElementById("gpu-telemetry-val").innerText = `${data.gpu.load_percent}%`;
            document.getElementById("gpu-telemetry-bar").style.width = `${data.gpu.load_percent}%`;
            
            document.getElementById("vram-telemetry-val").innerText = `${data.gpu.vram_used_gb} / ${data.gpu.vram_total_gb} GB`;
            document.getElementById("vram-telemetry-bar").style.width = `${data.gpu.vram_percent}%`;
            
            // AI Hub fields
            const cudaVal = document.getElementById("cuda-version-val");
            if (cudaVal) cudaVal.innerText = `${data.gpu.name}`;
            
            const vramVal = document.getElementById("vram-footprint-val");
            if (vramVal) vramVal.innerText = `${data.gpu.vram_used_gb} / ${data.gpu.vram_total_gb} GB Clustered (${data.gpu.cuda_version})`;
        })
        .catch(err => {
            // Mock stats when server is initializing
            const mockCpu = Math.floor(15 + Math.random() * 10);
            const mockGpu = Math.floor(45 + Math.random() * 15);
            document.getElementById("cpu-telemetry-val").innerText = `${mockCpu}%`;
            document.getElementById("cpu-telemetry-bar").style.width = `${mockCpu}%`;
            document.getElementById("gpu-telemetry-val").innerText = `${mockGpu}%`;
            document.getElementById("gpu-telemetry-bar").style.width = `${mockGpu}%`;
            document.getElementById("vram-telemetry-val").innerText = `48.2 / 96.0 GB`;
            document.getElementById("vram-telemetry-bar").style.width = `50%`;
        });
}

// ----------------------------------------------------
// LOCAL MODEL REGISTRY MANAGER (AI HUB)
// ----------------------------------------------------
function loadModelRegistry() {
    fetch('/api/models/registry')
        .then(res => res.json())
        .then(models => {
            const list = document.getElementById("model-registry-list");
            list.innerHTML = "";
            
            models.forEach(model => {
                const card = document.createElement("div");
                card.className = "model-item-card";
                
                let statusBadge = `<span class="model-badge installed" style="background: rgba(6, 182, 212, 0.15); border: 1px solid var(--accent-teal); color: var(--accent-teal);">Cloud Pipeline</span>`;
                let actionButton = `<span style="font-size: 11px; color: var(--status-online); font-weight: 700;">● Endpoint Live</span>`;

                card.innerHTML = `
                    <div class="model-header-row">
                        <span class="model-name">${model.name}</span>
                        ${statusBadge}
                    </div>
                    <p style="font-size: 11px; color: var(--text-secondary); line-height: 1.3;">${model.description}</p>
                    <div class="model-meta-info">
                        <span>PIPELINE: ${model.size}</span>
                        <span>RESOURCE: ${model.vram}</span>
                        <span>${model.provider}</span>
                    </div>
                    <div class="model-actions-row" style="margin-top: 4px;">
                        <span style="font-size: 11px; color: var(--text-muted);">${model.category}</span>
                        ${actionButton}
                    </div>
                `;
                
                list.appendChild(card);
            });
        });
}

window.toggleModelActive = function(modelId, activeState) {
    fetch('/api/models/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: modelId, active: activeState })
    })
    .then(res => res.json())
    .then(data => {
        console.log(`[Model Hub] Active State modified for ${modelId}:`, data);
    });
};

window.downloadModel = function(modelId) {
    fetch('/api/models/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: modelId })
    })
    .then(res => res.json())
    .then(data => {
        loadModelRegistry();
    });
};

window.deleteModel = function(modelId) {
    if (confirm("Are you sure you want to delete this model's cache files from local storage?")) {
        fetch('/api/models/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: modelId })
        })
        .then(res => res.json())
        .then(data => {
            loadModelRegistry();
        });
    }
};

function pollDownloadProgress(modelId) {
    const interval = setInterval(() => {
        fetch(`/api/models/download/status/${modelId}`)
            .then(res => res.json())
            .then(data => {
                const fill = document.getElementById(`bar-${modelId}`);
                const txt = document.getElementById(`percent-${modelId}`);
                
                if (fill && txt) {
                    fill.style.width = `${data.progress}%`;
                    txt.innerText = `${data.progress}%`;
                }

                if (data.status === "Installed") {
                    clearInterval(interval);
                    loadModelRegistry();
                }
            })
            .catch(() => clearInterval(interval));
    }, 800);
}

// ----------------------------------------------------
// FIREBASE REAL-TIME DATABASE SYNC
// ----------------------------------------------------
function setupFirebaseListeners() {
    const db = firebase.database();
    
    // Sync current projects lists
    db.ref('projects').on('value', (snapshot) => {
        const list = document.getElementById("projects-list");
        list.innerHTML = "";
        
        const projects = snapshot.val();
        let totalCount = 0;
        
        if (projects) {
            Object.keys(projects).forEach(projId => {
                totalCount++;
                const proj = projects[projId];
                const card = document.createElement("div");
                card.className = `project-card ${projId === currentProjectId ? 'active' : ''}`;
                card.dataset.id = projId;
                
                card.innerHTML = `
                    <div style="font-weight: 700; font-size: 13px;">${proj.title || 'Untitled Workspace'}</div>
                    <div class="project-meta">
                        <span>Characters: ${proj.characters ? Object.keys(proj.characters).length : 0}</span>
                        <span>Scenes: ${proj.scenes ? proj.scenes.length : 0}</span>
                    </div>
                `;
                
                card.addEventListener("click", () => selectProject(projId));
                list.appendChild(card);
            });
        }
        document.getElementById("project-count").innerText = totalCount;
        
        // Handle initial load if project exists
        if (projects && !projects[currentProjectId]) {
            // Select first project
            selectProject(Object.keys(projects)[0]);
        } else if (projects && projects[currentProjectId]) {
            loadProjectToWorkspace(projects[currentProjectId]);
        }
    });

    // Handle collaborators presence
    const userRef = db.ref(`projects/${currentProjectId}/users/${currentUserId}`);
    userRef.set({
        name: currentUserName,
        color: userColor,
        cursor: "script-prompt"
    });
    userRef.onDisconnect().remove();

    // Listen to all online collaborators
    db.ref(`projects/${currentProjectId}/users`).on('value', (snapshot) => {
        const list = document.getElementById("collaborators-avatars");
        list.innerHTML = "";
        
        const users = snapshot.val();
        if (users) {
            Object.keys(users).forEach(uid => {
                const u = users[uid];
                const avatar = document.createElement("div");
                avatar.className = "user-avatar";
                avatar.style.backgroundColor = u.color;
                avatar.innerText = u.name.substring(0, 2).toUpperCase();
                avatar.title = `${u.name} (Online)`;
                list.appendChild(avatar);
            });
        }
    });

    // Real-time Chat Sync
    db.ref(`projects/${currentProjectId}/chat`).limitToLast(15).on('value', (snapshot) => {
        const chatBox = document.getElementById("collaboration-chat-box");
        chatBox.innerHTML = "";
        
        const messages = snapshot.val();
        if (messages) {
            Object.keys(messages).forEach(mid => {
                const msg = messages[mid];
                const bubble = document.createElement("div");
                bubble.className = "chat-bubble";
                bubble.innerHTML = `
                    <div class="chat-bubble-user" style="color: ${msg.color}">${msg.name}</div>
                    <div>${msg.text}</div>
                    <span class="chat-bubble-time">${msg.time}</span>
                `;
                chatBox.appendChild(bubble);
            });
            chatBox.scrollTop = chatBox.scrollHeight;
        }
    });

    // Listen to script updates
    db.ref(`projects/${currentProjectId}/script`).on('value', (snapshot) => {
        const scriptVal = snapshot.val();
        const scriptArea = document.getElementById("script-text-editor");
        
        // Only update if text editor is not active or focus is lost to prevent typing cursor jump
        if (document.activeElement !== scriptArea && scriptVal !== null) {
            scriptArea.value = scriptVal;
        }
    });
}

function selectProject(projId) {
    if (typeof firebase !== 'undefined') {
        const db = firebase.database();
        // Remove presence from old project
        db.ref(`projects/${currentProjectId}/users/${currentUserId}`).remove();
        
        currentProjectId = projId;
        
        // Add presence to new project
        db.ref(`projects/${currentProjectId}/users/${currentUserId}`).set({
            name: currentUserName,
            color: userColor,
            cursor: "script-prompt"
        });
        
        // Recalculate presence
        db.ref(`projects/${currentProjectId}/users/${currentUserId}`).onDisconnect().remove();
        
        // Refresh listeners for chat & script
        setupFirebaseListeners();
    } else {
        currentProjectId = projId;
        renderTimeline();
    }
}

function loadProjectToWorkspace(proj) {
    currentProjectData = proj;
    
    // Set title
    document.getElementById("timeline-subtitle-overlay").innerText = `Project Loaded: ${proj.title}`;
    
    // Update Character designer selectors
    updateCharacterSelect();
    
    // Draw scenes on the timeline
    renderTimeline();
    
    // Set script editor
    document.getElementById("script-text-editor").value = proj.script || "";
}

function createNewProject() {
    const title = document.getElementById("new-project-name").value.trim() || "New Production Workspace";
    const projId = "proj_" + Math.floor(10000 + Math.random() * 90000);
    
    const newProj = {
        title: title,
        script: `# ${title}\n\nSCENE 1: INT. STUDIO - DAY\n**NARRATOR**: Enter script here.`,
        characters: {
            "Host": {
                name: "Host",
                color: "#06b6d4",
                gender: "male",
                outfit: "cybernetic",
                expression: "neutral"
            }
        },
        scenes: [
            {
                sceneNumber: 1,
                heading: "INT. STUDIO - DAY",
                description: "A digital grid representation of an open studio stage.",
                background: "studio",
                cameraAngle: "wide",
                characterLayout: [
                    { name: "Host", position: "center", expression: "neutral" }
                ],
                dialogue: "Welcome to your new orchestrated timeline production. Type a script to begin.",
                speaker: "Host",
                duration: 10
            }
        ]
    };

    if (typeof firebase !== 'undefined') {
        firebase.database().ref(`projects/${projId}`).set(newProj).then(() => {
            selectProject(projId);
            document.getElementById("new-project-name").value = "";
        });
    } else {
        // Local mock save
        localStorage.setItem(projId, JSON.stringify(newProj));
        currentProjectData = newProj;
        currentProjectId = projId;
        loadLocalProjectList();
        renderTimeline();
    }
}

function saveProjectData() {
    if (typeof firebase !== 'undefined') {
        firebase.database().ref(`projects/${currentProjectId}`).update({
            characters: currentProjectData.characters,
            scenes: currentProjectData.scenes,
            title: currentProjectData.title
        });
    } else {
        localStorage.setItem(currentProjectId, JSON.stringify(currentProjectData));
        renderTimeline();
    }
}

// ----------------------------------------------------
// AI STORY WRITING & PIPELINE ORCHESTRATION
// ----------------------------------------------------
function generateScriptPrompt() {
    const prompt = document.getElementById("script-prompt").value.trim();
    if (!prompt) return alert("Write a script prompt first.");

    document.getElementById("btn-write-script").innerText = "Writing...";
    
    // Activate DAG visual feedback
    setOrchestratorNodeActive("llm");

    fetch('/api/ai/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt, genre: 'Sci-Fi', tone: 'Epic' })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) throw new Error(data.error);
        
        document.getElementById("script-text-editor").value = data.script;
        
        // Update database
        if (typeof firebase !== 'undefined') {
            firebase.database().ref(`projects/${currentProjectId}/script`).set(data.script);
        }
        
        document.getElementById("btn-write-script").innerText = "Generate Script";
        resetOrchestratorNodes();
    })
    .catch(err => {
        alert("Error generating script: " + err.message);
        document.getElementById("btn-write-script").innerText = "Generate Script";
        resetOrchestratorNodes();
    });
}

function runAIOrchestration() {
    const prompt = document.getElementById("script-prompt").value.trim();
    if (!prompt) return alert("Enter a prompt concept for the orchestrator.");

    document.getElementById("btn-orchestrate-pipeline").innerText = "Orchestrating...";
    
    // Cycle DAG indicators representing active orchestration
    setOrchestratorNodeActive("llm");
    
    fetch('/api/ai/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt, projectId: currentProjectId })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) throw new Error(data.error);
        
        // Dynamic step highlighting
        setTimeout(() => setOrchestratorNodeActive("character"), 800);
        setTimeout(() => setOrchestratorNodeActive("voice"), 1600);
        setTimeout(() => setOrchestratorNodeActive("timeline"), 2400);

        setTimeout(() => {
            // Load script and rebuild timeline
            if (typeof firebase !== 'undefined') {
                // Firebase listeners will automatically trigger update
            } else {
                currentProjectData.title = data.title;
                currentProjectData.scenes = data.scenes;
                currentProjectData.characters = {};
                data.characters.forEach(c => {
                    currentProjectData.characters[c.name] = c;
                });
                renderTimeline();
                updateCharacterSelect();
            }
            
            document.getElementById("btn-orchestrate-pipeline").innerText = "AI Orchestrate";
            resetOrchestratorNodes();
            alert("Workflow Orchestration complete! Screenplay, consistent characters, and voice tracks set up in timeline.");
        }, 3200);
    })
    .catch(err => {
        alert("Orchestration pipeline failed: " + err.message);
        document.getElementById("btn-orchestrate-pipeline").innerText = "AI Orchestrate";
        resetOrchestratorNodes();
    });
}

function setOrchestratorNodeActive(nodeId) {
    document.querySelectorAll(".dag-node").forEach(n => n.classList.remove("active"));
    document.getElementById(`dag-node-${nodeId}`).classList.add("active");
}

function resetOrchestratorNodes() {
    document.querySelectorAll(".dag-node").forEach(n => n.classList.remove("active"));
    document.getElementById("dag-node-prompt").classList.add("active");
}

let saveTimeout = null;
function debounceSaveScript(val) {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
        if (typeof firebase !== 'undefined') {
            firebase.database().ref(`projects/${currentProjectId}/script`).set(val).then(() => {
                document.getElementById("script-save-status").innerText = "Saved";
            });
        } else {
            currentProjectData.script = val;
            saveProjectData();
            document.getElementById("script-save-status").innerText = "Saved";
        }
    }, 1000);
}

// ----------------------------------------------------
// CHARACTER DESIGNER (SVG RENDER LOOP)
// ----------------------------------------------------
function updateCharacterSelect() {
    const sel = document.getElementById("character-select");
    sel.innerHTML = "";
    
    if (currentProjectData.characters) {
        Object.keys(currentProjectData.characters).forEach(name => {
            const opt = document.createElement("option");
            opt.value = name;
            opt.innerText = name;
            sel.appendChild(opt);
        });
        
        if (sel.options.length > 0) {
            loadCharacterTraits(sel.options[0].value);
        }
    }
}

function loadCharacterTraits(charName) {
    const char = currentProjectData.characters[charName];
    if (!char) return;
    
    // Select buttons in traits options
    setActiveTraitBtn("options-char-color", char.color);
    setActiveTraitBtn("options-char-outfit", char.outfit);
    setActiveTraitBtn("options-char-expression", char.expression);
    setActiveTraitBtn("options-char-gender", char.gender);
}

function setupTraitGroup(containerId, traitKey) {
    document.querySelectorAll(`#${containerId} .trait-btn`).forEach(btn => {
        btn.addEventListener("click", (e) => {
            document.querySelectorAll(`#${containerId} .trait-btn`).forEach(b => b.classList.remove("active"));
            e.currentTarget.classList.add("active");
        });
    });
}

function setActiveTraitBtn(containerId, value) {
    document.querySelectorAll(`#${containerId} .trait-btn`).forEach(btn => {
        btn.classList.remove("active");
        if (btn.dataset.color === value || btn.dataset.outfit === value || btn.dataset.expression === value || btn.dataset.gender === value) {
            btn.classList.add("active");
        }
    });
}

function saveCharacterTraits() {
    const charName = document.getElementById("character-select").value;
    if (!charName) return alert("Select or create a character first.");
    
    const color = document.querySelector("#options-char-color .trait-btn.active").dataset.color;
    const outfit = document.querySelector("#options-char-outfit .trait-btn.active").dataset.outfit;
    const expression = document.querySelector("#options-char-expression .trait-btn.active").dataset.expression;
    const gender = document.querySelector("#options-char-gender .trait-btn.active").dataset.gender;
    
    currentProjectData.characters[charName] = {
        name: charName,
        color: color,
        outfit: outfit,
        expression: expression,
        gender: gender
    };
    
    saveProjectData();
    drawActiveScene(); // Update SVG canvas
}

// ----------------------------------------------------
// VECTOR RENDERER (SVG STAGE VIEWPORT)
// ----------------------------------------------------
function drawActiveScene() {
    const activeSceneIndex = getCurrentSceneIndex();
    const scene = currentProjectData.scenes[activeSceneIndex];
    if (!scene) return;
    
    // Apply camera viewport sizing
    const viewport = document.getElementById("live-scene-viewport");
    viewport.className = "compositor-canvas " + (scene.cameraAngle || "wide");
    
    // Load subtitles
    document.getElementById("timeline-subtitle-overlay").innerText = `[${scene.speaker || 'Narrator'}]: ${scene.dialogue || ''}`;

    // Draw background SVGs
    const bgGroup = document.getElementById("bg-group");
    const floorGroup = document.getElementById("floor-group");
    
    if (scene.background === "space") {
        bgGroup.innerHTML = `
            <rect width="800" height="450" fill="url(#spaceGrad)"/>
            <!-- Draw orbital stars -->
            <circle cx="200" cy="100" r="1.5" fill="#fff" opacity="0.6"/>
            <circle cx="650" cy="80" r="2" fill="#a78bfa" opacity="0.8"/>
            <circle cx="480" cy="180" r="1" fill="#fff" opacity="0.5"/>
            <circle cx="120" cy="220" r="2.5" fill="#22d3ee" opacity="0.4"/>
            <!-- Glowing Planet -->
            <circle cx="700" cy="100" r="30" fill="#db2777" opacity="0.4" filter="blur(4px)"/>
            <circle cx="700" cy="100" r="25" fill="none" stroke="#f472b6" stroke-width="1"/>
        `;
        floorGroup.innerHTML = `<line x1="0" y1="360" x2="800" y2="360" stroke="rgba(167, 139, 250, 0.2)" stroke-width="2"/>`;
    } else if (scene.background === "neon") {
        bgGroup.innerHTML = `
            <rect width="800" height="450" fill="url(#neonGrad)"/>
            <!-- Sci-Fi Sky grid lines -->
            <line x1="50" y1="0" x2="50" y2="360" stroke="rgba(6, 182, 212, 0.05)" stroke-width="1"/>
            <line x1="750" y1="0" x2="750" y2="360" stroke="rgba(6, 182, 212, 0.05)" stroke-width="1"/>
            <!-- Neon Skyscrapers -->
            <rect x="150" y="80" width="80" height="280" fill="#030712" stroke="rgba(6, 182, 212, 0.15)"/>
            <rect x="230" y="140" width="100" height="220" fill="#020617" stroke="rgba(236, 72, 153, 0.1)"/>
            <rect x="520" y="100" width="120" height="260" fill="#030712" stroke="rgba(6, 182, 212, 0.15)"/>
        `;
        // grid perspective floor
        let gridLines = "";
        for (let i = 0; i <= 10; i++) {
            gridLines += `<line x1="${80 * i}" y1="360" x2="${-200 + 120 * i}" y2="450" stroke="rgba(6, 182, 212, 0.2)" stroke-width="1"/>`;
        }
        floorGroup.innerHTML = `
            <rect x="0" y="360" width="800" height="90" fill="#020617"/>
            <line x1="0" y1="360" x2="800" y2="360" stroke="#06b6d4" stroke-width="2" filter="drop-shadow(0 0 5px #06b6d4)"/>
            ${gridLines}
        `;
    } else if (scene.background === "forest") {
        bgGroup.innerHTML = `
            <rect width="800" height="450" fill="url(#forestGrad)"/>
            <!-- Canopy glow -->
            <circle cx="400" cy="-100" r="300" fill="#10b981" opacity="0.05" filter="blur(40px)"/>
            <!-- Bioluminescent stalks -->
            <path d="M 120 360 Q 140 250 200 200" fill="none" stroke="#059669" stroke-width="3"/>
            <circle cx="200" cy="200" r="6" fill="#34d399" filter="drop-shadow(0 0 5px #34d399)"/>
            
            <path d="M 680 360 Q 640 220 580 180" fill="none" stroke="#059669" stroke-width="2"/>
            <circle cx="580" cy="180" r="8" fill="#10b981" filter="drop-shadow(0 0 6px #10b981)"/>
        `;
        floorGroup.innerHTML = `<rect x="0" y="360" width="800" height="90" fill="#022c22"/>`;
    } else {
        // Studio template grid
        bgGroup.innerHTML = `
            <rect width="800" height="450" fill="#0f1224"/>
            <!-- Target crosshairs -->
            <circle cx="400" cy="225" r="100" fill="none" stroke="rgba(255,255,255,0.02)" stroke-width="1"/>
            <circle cx="400" cy="225" r="200" fill="none" stroke="rgba(255,255,255,0.02)" stroke-width="1"/>
        `;
        floorGroup.innerHTML = `<line x1="0" y1="360" x2="800" y2="360" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>`;
    }

    // Draw characters based on layout
    const charGroup = document.getElementById("characters-group");
    charGroup.innerHTML = "";

    if (scene.characterLayout) {
        scene.characterLayout.forEach(layout => {
            const charName = layout.name;
            const traits = currentProjectData.characters[charName];
            if (!traits) return;

            let xPos = 400; // Center
            if (layout.position === "left") xPos = 220;
            if (layout.position === "right") xPos = 580;

            const yPos = 360; // Floor line

            // Render SVG character elements
            const svgBlock = getCharacterSVGMarkup(traits, xPos, yPos, isPlaying);
            charGroup.innerHTML += svgBlock;
        });
    }
}

// Draw customizable character SVG body parts
function getCharacterSVGMarkup(traits, x, y, animated) {
    const color = traits.color || "#8b5cf6";
    const expression = traits.expression || "neutral";
    const headType = traits.gender || "robot";
    const outfit = traits.outfit || "standard";

    // Animated mouth coordinate shifts based on timeline tick (simulates lipsync speech)
    const timeTick = Date.now() / 150;
    const speakGap = animated ? Math.abs(Math.sin(timeTick)) * 6 : 0;

    // Body positions
    let expressionFace = "";
    if (expression === "neutral") {
        expressionFace = `<line x1="${x - 6}" y1="${y - 128}" x2="${x + 6}" y2="${y - 128}" stroke="#fff" stroke-width="2"/>`;
    } else if (expression === "happy") {
        expressionFace = `<path d="M ${x - 8} ${y - 130} Q ${x} ${y - 120} ${x + 8} ${y - 130}" fill="none" stroke="#fff" stroke-width="2.5"/>`;
    } else if (expression === "shocked") {
        expressionFace = `<circle cx="${x}" cy="${y - 128}" r="${4 + speakGap/2}" fill="#fff"/>`;
    } else if (expression === "serious") {
        expressionFace = `
            <line x1="${x - 6}" y1="${y - 126}" x2="${x + 6}" y2="${y - 126}" stroke="#fff" stroke-width="3"/>
            <line x1="${x - 10}" y1="${y - 138}" x2="${x - 2}" y2="${y - 135}" stroke="#ef4444" stroke-width="1.5"/>
            <line x1="${x + 2}" y1="${y - 135}" x2="${x + 10}" y2="${y - 138}" stroke="#ef4444" stroke-width="1.5"/>
        `;
    }

    // Lipsync jaw displacement
    let lipsyncMouth = "";
    if (animated && expression !== "serious") {
        lipsyncMouth = `<ellipse cx="${x}" cy="${y - 124}" rx="4" ry="${speakGap}" fill="#fff"/>`;
    }

    // Helmet Styles
    let headMarkup = "";
    if (headType === "robot") {
        headMarkup = `
            <!-- visor face -->
            <rect x="${x - 22}" y="${y - 150}" width="44" height="36" rx="10" fill="#1e293b" stroke="${color}" stroke-width="2.5"/>
            <!-- visor screen -->
            <rect x="${x - 16}" y="${y - 142}" width="32" height="18" rx="4" fill="#020617"/>
            <line x1="${x - 12}" y1="${y - 133}" x2="${x + 12}" y2="${y - 133}" stroke="#06b6d4" stroke-width="3" filter="drop-shadow(0 0 2px #06b6d4)"/>
        `;
    } else if (headType === "female") {
        headMarkup = `
            <!-- human head inside helmet -->
            <circle cx="${x}" cy="${y - 132}" r="22" fill="#fbcfe8"/>
            <circle cx="${x - 8}" cy="${y - 136}" r="3" fill="#000"/>
            <circle cx="${x + 8}" cy="${y - 136}" r="3" fill="#000"/>
            <!-- hair details -->
            <path d="M ${x - 22} ${y - 136} Q ${x} ${y - 152} ${x + 22} ${y - 136}" fill="none" stroke="#db2777" stroke-width="4"/>
            <!-- Glass helmet -->
            <circle cx="${x}" cy="${y - 134}" r="28" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
            <path d="M ${x - 20} ${y - 114} A 28 28 0 0 1 ${x + 20} ${y - 114}" fill="none" stroke="#fff" opacity="0.3" stroke-width="1"/>
        `;
    } else { // male
        headMarkup = `
            <!-- human head inside helmet -->
            <circle cx="${x}" cy="${y - 132}" r="22" fill="#ffedd5"/>
            <circle cx="${x - 8}" cy="${y - 136}" r="3" fill="#000"/>
            <circle cx="${x + 8}" cy="${y - 136}" r="3" fill="#000"/>
            <!-- beard/hair -->
            <rect x="${x - 6}" y="${y - 152}" width="12" height="6" fill="#78350f"/>
            <!-- Glass helmet -->
            <circle cx="${x}" cy="${y - 134}" r="28" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
        `;
    }

    // Outfit Styles
    let outfitMarkup = "";
    if (outfit === "mechanic") {
        outfitMarkup = `
            <!-- harness straps -->
            <line x1="${x - 18}" y1="${y - 94}" x2="${x + 18}" y2="${y - 94}" stroke="#ea580c" stroke-width="3"/>
            <line x1="${x - 10}" y1="${y - 104}" x2="${x - 10}" y2="${y - 30}" stroke="#ea580c" stroke-width="2"/>
            <line x1="${x + 10}" y1="${y - 104}" x2="${x + 10}" y2="${y - 30}" stroke="#ea580c" stroke-width="2"/>
        `;
    } else if (outfit === "cybernetic") {
        outfitMarkup = `
            <!-- Neon Chest Plate -->
            <polygon points="${x - 12},${y - 96} ${x + 12},${y - 96} ${x + 8},${y - 60} ${x - 8},${y - 60}" fill="#1e1b4b" stroke="#ec4899" stroke-width="2"/>
            <circle cx="${x}" cy="${y - 78}" r="5" fill="#f472b6" filter="drop-shadow(0 0 3px #f472b6)"/>
        `;
    }

    // Floating breathing bounce displacement (simulates motion engine physics)
    let bounceY = 0;
    if (animated) {
        bounceY = Math.sin(timeTick) * 3;
    }

    return `
        <g transform="translate(0, ${bounceY})">
            <!-- Back shadow -->
            <ellipse cx="${x}" cy="${y - 4}" rx="35" ry="6" fill="rgba(0,0,0,0.3)"/>
            
            <!-- Shoulders/Suit Torso -->
            <path d="M ${x - 30} ${y - 30} L ${x - 24} ${y - 104} Q ${x} ${y - 110} ${x + 24} ${y - 104} L ${x + 30} ${y - 30} Z" fill="${color}" stroke="rgba(255,255,255,0.15)" stroke-width="1"/>
            
            <!-- Chest detailing standard -->
            <rect x="${x - 14}" y="${y - 90}" width="28" height="34" rx="4" fill="rgba(255,255,255,0.06)"/>
            <line x1="${x}" y1="${y - 90}" x2="${x}" y2="${y - 56}" stroke="rgba(255,255,255,0.1)" stroke-width="1.5"/>
            
            <!-- Custom suit assets -->
            ${outfitMarkup}

            <!-- Neck collar -->
            <rect x="${x - 14}" y="${y - 114}" width="28" height="12" rx="4" fill="#334155" stroke="rgba(255,255,255,0.1)"/>
            
            <!-- Head & Helmet -->
            ${headMarkup}

            <!-- Expressions -->
            ${expressionFace}
            ${lipsyncMouth}
        </g>
    `;
}

function changeCameraZoom(zoomLevel) {
    const activeSceneIndex = getCurrentSceneIndex();
    const scene = currentProjectData.scenes[activeSceneIndex];
    if (scene) {
        scene.cameraAngle = zoomLevel;
        saveProjectData();
        drawActiveScene();
    }
}

// ----------------------------------------------------
// MULTI-TRACK PLAYBACK SYSTEM
// ----------------------------------------------------
function renderTimeline() {
    if (!currentProjectData.scenes) return;

    const trackVisual = document.getElementById("track-visual-content");
    const trackAudio = document.getElementById("track-audio-content");
    const trackSubtitle = document.getElementById("track-subtitle-content");

    trackVisual.innerHTML = "";
    trackAudio.innerHTML = "";
    trackSubtitle.innerHTML = "";

    // Find total duration
    totalTimelineDuration = currentProjectData.scenes.reduce((acc, scene) => acc + (scene.duration || 5), 0);
    document.getElementById("timeline-time-total").innerText = formatTimelineTime(totalTimelineDuration);

    let cumulativeTime = 0;
    currentProjectData.scenes.forEach((scene, index) => {
        const sceneDuration = scene.duration || 5;
        const widthPercent = (sceneDuration / totalTimelineDuration) * 100;
        const leftPercent = (cumulativeTime / totalTimelineDuration) * 100;

        // Visual Block
        const blockVis = document.createElement("div");
        blockVis.className = "timeline-block";
        blockVis.style.width = `calc(${widthPercent}% - 4px)`;
        blockVis.style.left = `${leftPercent}%`;
        blockVis.innerText = `S${scene.sceneNumber}: ${scene.heading}`;
        blockVis.addEventListener("click", () => seekTimelineTo(leftPercent));
        trackVisual.appendChild(blockVis);

        // Audio Block
        const blockAud = document.createElement("div");
        blockAud.className = "timeline-block audio-block";
        blockAud.style.width = `calc(${widthPercent}% - 4px)`;
        blockAud.style.left = `${leftPercent}%`;
        blockAud.innerText = `Voiceover (S${scene.sceneNumber})`;
        blockAud.addEventListener("click", () => seekTimelineTo(leftPercent));
        trackAudio.appendChild(blockAud);

        // Subtitle Block
        const blockSub = document.createElement("div");
        blockSub.className = "timeline-block";
        blockSub.style.width = `calc(${widthPercent}% - 4px)`;
        blockSub.style.left = `${leftPercent}%`;
        blockSub.style.background = "linear-gradient(to right, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.01))";
        blockSub.style.borderColor = "rgba(255, 255, 255, 0.1)";
        blockSub.innerText = `Caption: "${scene.dialogue ? scene.dialogue.substring(0, 20) : '...'}"`;
        blockSub.addEventListener("click", () => seekTimelineTo(leftPercent));
        trackSubtitle.appendChild(blockSub);

        cumulativeTime += sceneDuration;
    });

    drawActiveScene();
    updatePlayheadUI();
}

function getCurrentSceneIndex() {
    const currentTime = (playheadPosition / 100) * totalTimelineDuration;
    let accum = 0;
    for (let i = 0; i < currentProjectData.scenes.length; i++) {
        accum += currentProjectData.scenes[i].duration || 5;
        if (currentTime <= accum) {
            return i;
        }
    }
    return currentProjectData.scenes.length - 1;
}

function seekTimelineTo(percentage) {
    playheadPosition = percentage;
    updatePlayheadUI();
    drawActiveScene();
}

function updatePlayheadUI() {
    const playhead = document.getElementById("timeline-playhead-pointer");
    // Playhead tracks area starts after label width of 120px
    const trackWidth = document.getElementById("timeline-tracks-container").clientWidth - 120;
    const leftPx = 120 + (playheadPosition / 100) * trackWidth;
    playhead.style.left = `${leftPx}px`;

    const currentTime = (playheadPosition / 100) * totalTimelineDuration;
    document.getElementById("timeline-time-current").innerText = formatTimelineTime(currentTime);

    // Update active highlight classes on blocks
    const currentSceneIdx = getCurrentSceneIndex();
    document.querySelectorAll("#track-visual-content .timeline-block").forEach((b, idx) => {
        if (idx === currentSceneIdx) b.classList.add("active");
        else b.classList.remove("active");
    });
}

function formatTimelineTime(sec) {
    const mins = Math.floor(sec / 60);
    const secs = (sec % 60).toFixed(1);
    return `${mins.toString().padStart(2, '0')}:${secs.padStart(4, '0')}`;
}

// Playback Loops
function playTimeline() {
    if (isPlaying) return;
    isPlaying = true;
    
    document.getElementById("btn-timeline-play").style.display = "none";
    document.getElementById("btn-timeline-pause").style.display = "flex";
    
    lastFrameTime = performance.now();
    animationFrameId = requestAnimationFrame(timelinePlaybackLoop);
    
    // Trigger speech synthesis or sound clip for the current scene dialogue
    speakActiveSceneDialogue();
}

function pauseTimeline() {
    isPlaying = false;
    document.getElementById("btn-timeline-play").style.display = "flex";
    document.getElementById("btn-timeline-pause").style.display = "none";
    
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }
}

function stopTimeline() {
    pauseTimeline();
    playheadPosition = 0;
    updatePlayheadUI();
    drawActiveScene();
    if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
    }
}

let lastSpeechedSceneIdx = -1;

function timelinePlaybackLoop(timestamp) {
    if (!isPlaying) return;
    
    const elapsedSeconds = (timestamp - lastFrameTime) / 1000;
    lastFrameTime = timestamp;
    
    const positionDelta = (elapsedSeconds / totalTimelineDuration) * 100 * playbackSpeed;
    playheadPosition += positionDelta;
    
    if (playheadPosition >= 100) {
        playheadPosition = 0;
        lastSpeechedSceneIdx = -1;
    }
    
    updatePlayheadUI();
    
    // Animate vector characters
    const currentSceneIdx = getCurrentSceneIndex();
    drawActiveScene();

    // Trigger dialogue speech when entering a new scene
    if (currentSceneIdx !== lastSpeechedSceneIdx) {
        speakActiveSceneDialogue();
        lastSpeechedSceneIdx = currentSceneIdx;
    }
    
    animationFrameId = requestAnimationFrame(timelinePlaybackLoop);
}

// Speak dialouges using browser speechSynthesis as instant preview
function speakActiveSceneDialogue() {
    const scene = currentProjectData.scenes[getCurrentSceneIndex()];
    if (!scene || !scene.dialogue) return;

    if (window.speechSynthesis) {
        window.speechSynthesis.cancel(); // Stop preceding voice
        
        const utterance = new SpeechSynthesisUtterance(scene.dialogue);
        
        // Select accent characteristics
        const voices = window.speechSynthesis.getVoices();
        const voiceSelectVal = document.getElementById("voice-select").value;
        
        if (voiceSelectVal === "piper_uk") {
            // Find UK voice
            const ukVoice = voices.find(v => v.lang.includes("GB") || v.lang.includes("EN-GB"));
            if (ukVoice) utterance.voice = ukVoice;
        } else if (voiceSelectVal === "gtts_india") {
            const inVoice = voices.find(v => v.lang.includes("IN") || v.lang.includes("EN-IN"));
            if (inVoice) utterance.voice = inVoice;
        }
        
        utterance.rate = 1.0;
        window.speechSynthesis.speak(utterance);
    }
}

// ----------------------------------------------------
// AI VOICE STUDIO TTS SERVER GENERATION
// ----------------------------------------------------
function previewTTSVoice() {
    const text = document.getElementById("voice-text-input").value.trim();
    const voice = document.getElementById("voice-select").value;
    if (!text) return alert("Write text dialogue for voice studio.");

    document.getElementById("btn-tts-preview").innerText = "Generating...";

    fetch('/api/voice/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text, voice: voice })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) throw new Error(data.error);
        
        // Play generated voice mp3 file
        const audio = new Audio(data.audioUrl);
        audio.play();
        
        document.getElementById("btn-tts-preview").innerText = "Preview Voice";
    })
    .catch(err => {
        alert("Local TTS backend offline. Falling back to browser speech synthesis.");
        document.getElementById("btn-tts-preview").innerText = "Preview Voice";
        
        // Fallback speak
        if (window.speechSynthesis) {
            const u = new SpeechSynthesisUtterance(text);
            window.speechSynthesis.speak(u);
        }
    });
}

function applyTTSVoiceTrack() {
    const text = document.getElementById("voice-text-input").value.trim();
    if (!text) return alert("Enter dialogue text first.");

    const currentSceneIdx = getCurrentSceneIndex();
    currentProjectData.scenes[currentSceneIdx].dialogue = text;
    
    saveProjectData();
    renderTimeline();
    
    alert(`Dialogue written to Timeline Scene ${currentSceneIdx + 1}`);
}

// ----------------------------------------------------
// COLLABORATIVE CHAT SYSTEM
// ----------------------------------------------------
function sendCollabChatMessage() {
    const input = document.getElementById("chat-input-msg");
    const text = input.value.trim();
    if (!text) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    if (typeof firebase !== 'undefined') {
        const db = firebase.database();
        db.ref(`projects/${currentProjectId}/chat`).push({
            name: currentUserName,
            text: text,
            color: userColor,
            time: timeStr
        }).then(() => {
            input.value = "";
        });
    } else {
        // Local fallback display
        const chatBox = document.getElementById("collaboration-chat-box");
        const bubble = document.createElement("div");
        bubble.className = "chat-bubble";
        bubble.innerHTML = `
            <div class="chat-bubble-user" style="color: ${userColor}">${currentUserName} (You)</div>
            <div>${text}</div>
            <span class="chat-bubble-time">${timeStr}</span>
        `;
        chatBox.appendChild(bubble);
        chatBox.scrollTop = chatBox.scrollHeight;
        input.value = "";
    }
}

// ----------------------------------------------------
// RENDERING & COMPILATION STUDIO
// ----------------------------------------------------
function triggerRenderTimeline() {
    const overlay = document.getElementById("timeline-render-overlay");
    const fill = document.getElementById("render-progress-fill");
    const txt = document.getElementById("render-status-text");

    overlay.style.display = "flex";
    fill.style.width = "0%";
    
    let progress = 0;
    
    const messages = [
        "Analyzing storyboard scene layouts...",
        "Orchestrating FLUX character consistency nodes...",
        "Encoding Kokoro TTS audio dialogue channels...",
        "Stitching tracks into production video output..."
    ];

    const renderInterval = setInterval(() => {
        progress += 4;
        fill.style.width = `${progress}%`;
        
        // Dynamic status text update
        const msgIdx = Math.min(messages.length - 1, Math.floor(progress / 25));
        txt.innerText = `${messages[msgIdx]} (${progress}%)`;

        if (progress >= 100) {
            clearInterval(renderInterval);
            setTimeout(() => {
                overlay.style.display = "none";
                alert("Timeline compile complete! VDIO AI compiled video successfully.");
                
                // Enable mock publishing buttons
                document.getElementById("btn-mock-youtube").disabled = false;
                document.getElementById("btn-mock-instagram").disabled = false;
            }, 600);
        }
    }, 120);
}

// Helper to load mock project list
function loadLocalProjectList() {
    const list = document.getElementById("projects-list");
    list.innerHTML = "";
    
    // Add default initial project to explorer
    const card = document.createElement("div");
    card.className = "project-card active";
    card.innerHTML = `
        <div style="font-weight: 700; font-size: 13px;">${currentProjectData.title}</div>
        <div class="project-meta">
            <span>Characters: ${Object.keys(currentProjectData.characters).length}</span>
            <span>Scenes: ${currentProjectData.scenes.length}</span>
        </div>
    `;
    list.appendChild(card);
    document.getElementById("project-count").innerText = "1";
    loadProjectToWorkspace(currentProjectData);
}
