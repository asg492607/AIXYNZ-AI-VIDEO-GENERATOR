import os
import json
import uuid
import time
import psutil
import requests
import subprocess
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from gtts import gTTS
from dotenv import load_dotenv

# Load env variables
load_dotenv()

app = Flask(__name__, static_folder='../frontend', static_url_path='')
CORS(app)

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")

# Setup directories
STATIC_AUDIO_DIR = os.path.join(app.static_folder, 'assets', 'audio')
os.makedirs(STATIC_AUDIO_DIR, exist_ok=True)

# Firebase initialization fallback (in case user db is offline or needs server admin auth)
import firebase_admin
from firebase_admin import credentials, db

firebase_initialized = False
try:
    cred_path = os.path.join(os.path.dirname(__file__), 'firebase_key.json')
    if os.path.exists(cred_path):
        cred = credentials.Certificate(cred_path)
        firebase_admin.initialize_app(cred, {
            'databaseURL': 'https://vdoai-c7032-default-rtdb.firebaseio.com'
        })
        firebase_initialized = True
        print("[Firebase] Admin SDK initialized successfully.")
    else:
        print("[Firebase] Warning: firebase_key.json not found. Backend will operate in local fallback state.")
except Exception as e:
    print(f"[Firebase] Error initializing Firebase Admin SDK: {e}")

# In-memory Model Registry state - Cloud Model Pipelines
MODEL_REGISTRY = [
    {
        "id": "llama-3-8b",
        "name": "Llama 3 (8B Instruct)",
        "category": "Language Models",
        "provider": "Groq Cloud API",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "High-speed cloud LLM for screenplays, storyboard generation and character dialogues."
    },
    {
        "id": "qwen-2.5-coder",
        "name": "Qwen 2.5 Coder (7B)",
        "category": "Language Models",
        "provider": "Cloud Pipeline",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "Specialized model for automation scripts and workflow structures."
    },
    {
        "id": "flux-schnell",
        "name": "FLUX.1 Schnell",
        "category": "Image Generation",
        "provider": "Replicate Cloud API",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "State-of-the-art fast image diffusion model for character rendering."
    },
    {
        "id": "sdxl-turbo",
        "name": "SDXL Turbo 1.0",
        "category": "Image Generation",
        "provider": "Cloud API Node",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "Single-step Stable Diffusion model for fast storyboard frames."
    },
    {
        "id": "cogvideo-x-2b",
        "name": "CogVideoX (2B)",
        "category": "Video Generation",
        "provider": "RunPod Render Nodes",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "Open-source video diffusion model for generating clean scene movement."
    },
    {
        "id": "wan-2.1-1.3b",
        "name": "Wan Video 2.1 (1.3B)",
        "category": "Video Generation",
        "provider": "RunPod Render Nodes",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "High-efficiency video model optimized for character motion."
    },
    {
        "id": "kokoro-82m",
        "name": "Kokoro v0.19 (82M)",
        "category": "Voice Generation",
        "provider": "Kokoro Cloud Host",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "Ultra-lightweight high-quality TTS model with expressive character voices."
    },
    {
        "id": "xtts-v2",
        "name": "XTTS v2.0 (Coqui)",
        "category": "Voice Generation",
        "provider": "Cloud Pipeline",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "Advanced multi-lingual voice cloner and emotional audio generator."
    },
    {
        "id": "wav2lip",
        "name": "Wav2Lip HQ",
        "category": "Lip Sync",
        "provider": "Cloud API Pipeline",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "Audio-to-video lip sync pipeline for characters animation frames."
    },
    {
        "id": "real-esrgan",
        "name": "Real-ESRGAN (4x+)",
        "category": "Upscaling",
        "provider": "Cloud Upscale Cluster",
        "size": "Cloud Hosted",
        "vram": "Server Managed",
        "status": "Active (Cloud)",
        "active": True,
        "description": "Super-resolution model for upscaling rendered video frames to 4K."
    }
]

# Cache directory for model installation simulations
DOWNLOAD_QUEUE = {}


# 1. System Metrics Endpoint (Cloud Cluster Telemetry)
@app.route('/api/system/hardware', methods=['GET'])
def get_hardware_status():
    import random
    
    # Simulating Cloud API gateway load
    gateway_load = random.randint(12, 28)
    
    # Simulating cloud GPU cluster load (stochastic but realistic)
    cluster_load = random.randint(40, 72)
    vram_allocated = round(32.4 + (cluster_load / 10), 1)
    
    return jsonify({
        "cpu": {
            "cores": 64,
            "usage": gateway_load
        },
        "ram": {
            "total_gb": 256.0,
            "used_gb": 108.4,
            "percent": 42.3
        },
        "disk": {
            "total_gb": 2048.0,
            "free_gb": 1242.0,
            "percent": 39.3
        },
        "gpu": {
            "detected": True,
            "name": "VDIO AI Cloud Cluster (AWS H100)",
            "vram_total_gb": 96.0,
            "vram_used_gb": vram_allocated,
            "vram_percent": round((vram_allocated / 96.0) * 100, 1),
            "load_percent": cluster_load,
            "temperature_c": 64,
            "cuda_version": "38ms Latency",
            "driver": "Active Nodes: 12/16"
        }
    })


# 2. Model Registry endpoints
@app.route('/api/models/registry', methods=['GET'])
def get_model_registry():
    return jsonify(MODEL_REGISTRY)

# 3. AI Script studio (using Groq API via Llama 3)
@app.route('/api/ai/script', methods=['POST'])
def generate_ai_script():
    data = request.json
    prompt = data.get('prompt')
    genre = data.get('genre', 'Sci-Fi')
    tone = data.get('tone', 'Dramatic')
    
    if not prompt:
        return jsonify({"error": "Prompt is required"}), 400

    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }
    
    system_instruction = (
        "You are an expert Hollywood Screenwriter and Creative Director. "
        "Write a complete, formatted script sequence based on the user's prompt. "
        "Keep the script concise (around 3 to 5 scenes). "
        "Structure each scene clearly with header details (e.g. SCENE 1: INT. MARS LAB - DAY), "
        "character cues, descriptions, parentheticals, and dialogue. "
        "Format it using clean Markdown so that it displays beautifully in dark-mode code viewers."
    )
    
    payload = {
        "model": "llama3-8b-8192",
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": f"Write a short {tone} {genre} screenplay about: {prompt}"}
        ],
        "temperature": 0.7,
        "max_tokens": 1500
    }
    
    try:
        response = requests.post("https://api.groq.com/openai/v1/chat/completions", headers=headers, json=payload, timeout=25)
        if response.status_code == 200:
            result = response.json()
            script_text = result['choices'][0]['message']['content']
            return jsonify({"script": script_text})
        else:
            return jsonify({"error": f"Groq API Error: {response.text}"}), response.status_code
    except Exception as e:
        return jsonify({"error": f"Failed to call Groq API: {str(e)}"}), 500

# 4. Orchestration Engine Endpoint (Automated Storyboarding Pipeline)
@app.route('/api/ai/orchestrate', methods=['POST'])
def orchestrate_workflow():
    data = request.json
    prompt = data.get('prompt')
    project_id = data.get('projectId')
    
    if not prompt:
        return jsonify({"error": "Prompt is required"}), 400

    # The workflow planner orchestrates multiple steps:
    # 1. LLM: Generate Story Script & Scenes breakdown.
    # 2. Extract Character Profiles & visual descriptors.
    # 3. Create Scene composition parameters (Camera layout, background color themes, poses).
    # 4. Generate TTS voice markers for dialogues.
    
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }
    
    orchestration_instruction = (
        "You are the Core Planning Engine of VDIO AI Studio. "
        "Your task is to parse the user's high-level content idea and orchestrate it into a highly structured JSON timeline production structure. "
        "You must output ONLY valid, parsable JSON. Do not include markdown wraps (like ```json), introduction, or commentary. "
        "JSON structure must follow this format:\n"
        "{\n"
        "  \"title\": \"Creative Project Title\",\n"
        "  \"characters\": [\n"
        "     { \"name\": \"CharName\", \"description\": \"Visual trait description\", \"gender\": \"male/female/robot\", \"color\": \"#hex-color-theme\", \"expression\": \"neutral/happy/shocked\" }\n"
        "  ],\n"
        "  \"scenes\": [\n"
        "     {\n"
        "        \"sceneNumber\": 1,\n"
        "        \"heading\": \"INT. ROOM - NIGHT\",\n"
        "        \"description\": \"Visual description of storyboard frame.\",\n"
        "        \"background\": \"space/neon/forest/studio\",\n"
        "        \"cameraAngle\": \"wide/medium/close-up\",\n"
        "        \"characterLayout\": [\n"
        "           { \"name\": \"CharName\", \"position\": \"left/center/right\", \"expression\": \"happy\" }\n"
        "        ],\n"
        "        \"dialogue\": \"What character says.\",\n"
        "        \"speaker\": \"CharName\",\n"
        "        \"duration\": 5\n"
        "     }\n"
        "  ]\n"
        "}"
    )

    payload = {
        "model": "llama3-8b-8192",
        "messages": [
            {"role": "system", "content": orchestration_instruction},
            {"role": "user", "content": f"Orchestrate this video concept: {prompt}"}
        ],
        "temperature": 0.4,
        "max_tokens": 2000
    }
    
    try:
        response = requests.post("https://api.groq.com/openai/v1/chat/completions", headers=headers, json=payload, timeout=30)
        if response.status_code == 200:
            raw_content = response.json()['choices'][0]['message']['content'].strip()
            # In case it added markdown wraps anyway, strip them:
            if raw_content.startswith("```"):
                lines = raw_content.split('\n')
                if lines[0].startswith("```json") or lines[0].startswith("```"):
                    raw_content = "\n".join(lines[1:-1]).strip()
            
            structured_data = json.loads(raw_content)
            
            # If Firebase is active, we can push this structured project setup directly
            if firebase_initialized and project_id:
                try:
                    ref = db.reference(f'projects/{project_id}')
                    ref.update({
                        "title": structured_data.get("title", "AI Project"),
                        "characters": {char["name"]: char for char in structured_data.get("characters", [])},
                        "scenes": structured_data.get("scenes", []),
                        "script": f"# {structured_data.get('title')}\n\n" + "\n\n".join([
                            f"## SCENE {s['sceneNumber']}: {s['heading']}\n*{s['description']}*\n\n**{s.get('speaker', 'NARRATOR')}**: {s.get('dialogue', '')}" 
                            for s in structured_data.get("scenes", [])
                        ])
                    })
                except Exception as fb_err:
                    print(f"Error updating Firebase during orchestration: {fb_err}")
                    
            return jsonify(structured_data)
        else:
            return jsonify({"error": f"Groq Orchestration failure: {response.text}"}), response.status_code
    except json.JSONDecodeError as jde:
        # Fallback structured JSON in case LLM output was malformed
        print(f"JSON parsing error: {jde}")
        return jsonify({
            "error": "Failed to generate structured JSON configuration. Please try again.",
            "raw_response": response.json()['choices'][0]['message']['content'] if 'response' in locals() else ""
        }), 422
    except Exception as e:
        return jsonify({"error": f"Failed to run orchestrator pipeline: {str(e)}"}), 500

# 5. Local TTS Audio generator
@app.route('/api/voice/generate', methods=['POST'])
def generate_tts():
    data = request.json
    text = data.get('text')
    voice_name = data.get('voice', 'default') # In future, map to Kokoro profiles
    
    if not text:
        return jsonify({"error": "Text is required"}), 400
        
    try:
        # Use gTTS to generate a clean local audio file
        filename = f"tts_{uuid.uuid4().hex[:12]}.mp3"
        filepath = os.path.join(STATIC_AUDIO_DIR, filename)
        
        # Select lang tag based on voice string if applicable
        lang = 'en'
        tld = 'com'
        if 'uk' in voice_name.lower():
            lang = 'en'
            tld = 'co.uk'
        elif 'india' in voice_name.lower() or 'in' in voice_name.lower():
            lang = 'en'
            tld = 'co.in'
        elif 'french' in voice_name.lower():
            lang = 'fr'
            
        tts = gTTS(text=text, lang=lang, tld=tld, slow=False)
        tts.save(filepath)
        
        # Return static url path relative to client
        relative_url = f"/assets/audio/{filename}"
        return jsonify({
            "success": True,
            "audioUrl": relative_url,
            "text": text,
            "voice": voice_name
        })
    except Exception as e:
        return jsonify({"error": f"TTS Voice generation failed: {str(e)}"}), 500

# Server SPA static files
@app.route('/')
def index():
    return send_from_directory(app.static_folder, 'index.html')

if __name__ == '__main__':
    port = int(os.getenv("PORT", 5000))
    print(f"Starting VDIO AI Orchestration backend on port {port}...")
    app.run(host='0.0.0.0', port=port, debug=True)
