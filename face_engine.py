import os
import json
import base64
import io
import time
import uuid
import numpy as np
from PIL import Image
from pydantic import BaseModel
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from cryptography.fernet import Fernet

try:
    from deepface import DeepFace
except Exception as e:
    print(f"DeepFace missing: {e}")
    DeepFace = None

try:
    from pymongo import MongoClient
except Exception as e:
    MongoClient = None

# MongoDB setup
mongo_client = None
face_vault = None
try:
    if MongoClient:
        mongo_client = MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=1000)
        mongo_client.server_info()
        db = mongo_client["visionbridge"]
        face_vault = db["face_vault"]
except Exception as e:
    print(f"Warning: MongoDB not available: {e}")
    face_vault = None

# Encryption
ENCRYPTION_KEY = os.environ.get("ENCRYPTION_KEY")
if not ENCRYPTION_KEY:
    ENCRYPTION_KEY = Fernet.generate_key().decode('utf-8')
cipher_suite = Fernet(ENCRYPTION_KEY.encode('utf-8'))

class EnrollRequest(BaseModel):
    person_name: str
    image_b64: str

# Memory Buffer
class MemoryBuffer:
    def __init__(self):
        self.history = {}
        
    def add(self, label):
        now = time.time()
        if label not in self.history:
            self.history[label] = []
        self.history[label].append(now)
        self.history[label] = [t for t in self.history[label] if now - t < 600]
        
    def get_context(self, label):
        now = time.time()
        times = self.history.get(label, [])
        if len(times) > 1:
            last_time = times[-2]
            diff_mins = int((now - last_time)/60)
            if diff_mins > 0:
                return f"{label} is back, they were here {diff_mins} minutes ago"
            else:
                return f"{label} tracked"
        return f"{label} detected"

memory_buffer = MemoryBuffer()

def encrypt_vector(embedding: list) -> str:
    serialized = json.dumps(embedding).encode('utf-8')
    return cipher_suite.encrypt(serialized).decode('utf-8')

def decrypt_vector(encrypted: str) -> list:
    decrypted = cipher_suite.decrypt(encrypted.encode('utf-8'))
    return json.loads(decrypted.decode('utf-8'))

face_router = APIRouter()

@face_router.post("/enroll")
async def enroll_face(req: EnrollRequest):
    if not DeepFace:
        return {"success": False, "error": "DeepFace not installed"}
    
    img_path = f"tmp_{uuid.uuid4()}.jpg"
    try:
        data = req.image_b64
        if "," in data:
            data = data.split(",")[1]
        
        img_bytes = base64.b64decode(data)
        with open(img_path, "wb") as f:
            f.write(img_bytes)
            
        embeddings = DeepFace.represent(img_path, enforce_detection=True, anti_spoofing=True)
        if len(embeddings) > 0:
            embedding = embeddings[0]["embedding"]
            is_real = embeddings[0].get("is_real", True)
            
            if not is_real:
                os.remove(img_path)
                return {"success": False, "error": "Spoofing detected."}
                
            enc_emb = encrypt_vector(embedding)
            
            if face_vault is not None:
                face_vault.insert_one({
                    "person_name": req.person_name,
                    "embedding": enc_emb,
                    "created_at": time.time()
                })
            os.remove(img_path)
            return {"success": True, "person_name": req.person_name}
        
        os.remove(img_path)
        return {"success": False, "error": "No face found"}
        
    except Exception as e:
        if os.path.exists(img_path): os.remove(img_path)
        return {"success": False, "error": str(e)}

@face_router.websocket("/ws/enroll-guidance")
async def ws_enroll_guidance(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            # Guidance check placeholder
            await websocket.send_json({"status": "READY", "instruction": "Perfect, capturing."})
    except WebSocketDisconnect:
        pass

def recognize_face(img_path):
    if not DeepFace or face_vault is None:
        return None
    try:
        embeddings = DeepFace.represent(img_path, enforce_detection=False, anti_spoofing=True)
        if len(embeddings) > 0:
            embedding = embeddings[0]["embedding"]
            best_match = None
            best_dist = 100.0
            
            for doc in face_vault.find():
                db_emb = decrypt_vector(doc["embedding"])
                
                a = np.array(embedding)
                b = np.array(db_emb)
                dist = 1 - (np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))
                
                if dist < 0.4:
                    if dist < best_dist:
                        best_dist = dist
                        best_match = doc["person_name"]
            
            return best_match
    except Exception as e:
        print("Recognize error:", e)
    return None
