"""
Echowalk — FastAPI Backend (Day 7: Contextual Intelligence)
Endpoints: /health, /process-image, /process-vision, /ws/stream, /ai/describe, /preferences
"""

import time
import uuid
import json
import base64
import io
import os
import asyncio
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import easyocr
import google.generativeai as genai
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import numpy as np
from gtts import gTTS
from twilio.rest import Client

# ─── Day 7 Imports ──────────────────────────────────────────
from context_manager import ContextManager, AudioPriority

import setup_models
try:
    setup_models.download_model()
except Exception as e:
    print(f"Warning: model download failed: {e}")

base_options = python.BaseOptions(model_asset_path='models/efficientdet_lite0.tflite')
options = vision.ObjectDetectorOptions(base_options=base_options, score_threshold=0.5)
try:
    detector = vision.ObjectDetector.create_from_options(options)
except Exception as e:
    print("Failed to init MediaPipe detector:", e)
    detector = None

# Day 7: Replace raw seen_objects with ContextManager
context_mgr = ContextManager()

def synthesize_audio_b64(text: str) -> str:
    tts = gTTS(text=text, lang='en')
    mp3_fp = io.BytesIO()
    tts.write_to_fp(mp3_fp)
    mp3_fp.seek(0)
    return base64.b64encode(mp3_fp.read()).decode('utf-8')


from models import (
    ApiError,
    DetectedObject,
    HealthCheckResponse,
    HealthStatus,
    HealthStatusLevel,
    ImageProcessingRequest,
    ImageProcessingResponse,
    OCRResult,
    SceneDescription,
    SpatialPosition,
    Lighting,
    UserPreferences,
    UserPreferencesUpdateRequest,
    # Day 7 models
    SceneDescribeRequest,
    SceneDescribeResponse,
    AnnouncementModel,
    # Phase 3 models
    EmergencyContactRequest,
    EmergencyContactResponse,
)

# ─── App Setup ──────────────────────────────────────────────

app = FastAPI(
    title="Echowalk AI Service",
    description="AI-powered vision analysis backend for accessibility (Day 7: Contextual Intelligence)",
    version="0.7.0",
)

# CORS — allow Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Track server start time for uptime
SERVER_START_TIME = time.time()

# ─── Day 3 Context Setup ────────────────────────────────────

# Initialize EasyOCR Reader globally
try:
    reader = easyocr.Reader(['en'])
except Exception:
    reader = None

# Configure Gemini
api_key = os.environ.get("GEMINI_API_KEY", "")
if api_key:
    genai.configure(api_key=api_key)

def check_framing_issues(img_height: int, ocr_results) -> str | None:
    """Checks if text is cut off near the bottom of the frame."""
    if not ocr_results:
        return None
    for (bbox, text, prob) in ocr_results:
        # bbox = [top_left, top_right, bottom_right, bottom_left]
        bottom_right = bbox[2]
        bottom_left = bbox[3]
        max_y = max(bottom_right[1], bottom_left[1])
        if img_height - max_y < img_height * 0.08: # Within bottom 8%
            return "Move the camera slightly up"
    return None

from pydantic import BaseModel
class VisionRequest(BaseModel):
    image: str  # Base64 data url from react-webcam


# ─── Face Engine Integration ────────────────────────────────

try:
    from face_engine import recognize_face, memory_buffer, face_router
    app.include_router(face_router, prefix="/face")
    HAS_FACE_ENGINE = True
except ImportError:
    HAS_FACE_ENGINE = False
    recognize_face = None
    print("Warning: face_engine not available")


# ─── Health Endpoint ────────────────────────────────────────

@app.get(
    "/health",
    response_model=HealthCheckResponse,
    summary="Health check for server, OCR engine, and database",
)
async def health_check():
    """
    Checks the health of:
    - Server itself
    - OCR engine (stub — will integrate Tesseract/EasyOCR on Day 3)
    - Database connection (stub — will integrate Prisma on Day 4)
    """
    now = datetime.now(timezone.utc).isoformat()
    uptime = time.time() - SERVER_START_TIME

    # Server is always healthy if we can respond
    server_status = HealthStatus(
        healthy=True,
        message="Server is running",
        responseTimeMs=0.1,
    )

    # OCR engine — stub check
    ocr_status = HealthStatus(
        healthy=True,
        message="OCR engine ready (stub)",
        responseTimeMs=0.0,
    )

    # Database — stub check
    db_status = HealthStatus(
        healthy=True,
        message="Database connected (stub)",
        responseTimeMs=0.0,
    )

    return HealthCheckResponse(
        status=HealthStatusLevel.HEALTHY,
        uptimeSeconds=uptime,
        timestamp=now,
        services={
            "server": server_status,
            "ocrEngine": ocr_status,
            "database": db_status,
        },
    )


# ─── Process Image Endpoint (Stub) ─────────────────────────

@app.post(
    "/process-image",
    response_model=ImageProcessingResponse,
    summary="Process an image for object detection, OCR, and scene description",
)
async def process_image(request: ImageProcessingRequest):
    """
    Stub endpoint — returns mock AI results.
    Will integrate YOLOv8 + Tesseract on Day 3.
    """
    start_time = time.time()
    request_id = str(uuid.uuid4())

    # Mock detected objects with spatial info
    objects = [
        DetectedObject(
            label="chair",
            confidence=0.92,
            boundingBox=[0.1, 0.3, 0.25, 0.5],
            spatialPosition=SpatialPosition.LEFT,
            spatialDescription="A chair is on your left",
        ),
        DetectedObject(
            label="table",
            confidence=0.88,
            boundingBox=[0.35, 0.4, 0.3, 0.4],
            spatialPosition=SpatialPosition.CENTER,
            spatialDescription="A table is in the center",
        ),
        DetectedObject(
            label="laptop",
            confidence=0.85,
            boundingBox=[0.7, 0.35, 0.2, 0.25],
            spatialPosition=SpatialPosition.RIGHT,
            spatialDescription="A laptop is on your right",
        ),
    ]

    # Mock OCR result
    ocr_result = None
    if request.include_ocr:
        ocr_result = OCRResult(
            rawText="Welcome to VisionAssist™ — v0.1",
            cleanedText="Welcome to VisionAssist — v0.1",
            confidence=0.94,
            detectedLanguage="en",
        )

    # Mock scene description
    scene = None
    if request.include_scene_description:
        scene = SceneDescription(
            summary="An indoor office space with a desk, chair, and laptop. Well-lit room.",
            environment="indoor",
            lighting=Lighting.BRIGHT,
            peopleCount=0,
        )

    processing_time = int((time.time() - start_time) * 1000)

    # Build narration
    narration_parts = []
    if scene:
        narration_parts.append(scene.summary)
    for obj in objects:
        narration_parts.append(obj.spatial_description)
    if ocr_result and ocr_result.cleaned_text:
        narration_parts.append(f"Text detected: {ocr_result.cleaned_text}")

    narration = ". ".join(narration_parts)

    return ImageProcessingResponse(
        requestId=request_id,
        success=True,
        timestamp=datetime.now(timezone.utc).isoformat(),
        processingTimeMs=processing_time,
        objects=objects,
        ocrResult=ocr_result,
        sceneDescription=scene,
        narration=narration,
    )


# ─── Day 3: Streaming Vision Endpoint ───────────────────────

@app.post(
    "/process-vision",
    summary="Process an image for dynamic text and scene descriptions (SSE)",
)
async def process_vision_stream(request: VisionRequest):
    """
    Day 3 endpoint: Uses SSE to minimize latency for OCR and Gemini descriptions.
    """
    async def event_generator():
        try:
            yield f"data: {json.dumps({'type': 'status', 'message': 'Image received'})}\n\n"
            await asyncio.sleep(0.01)

            # Parse base64
            image_b64 = request.image.split(",")[1] if "," in request.image else request.image
            image_bytes = base64.b64decode(image_b64)
            img = Image.open(io.BytesIO(image_bytes))

            # 1. Very Fast Path: OCR
            yield f"data: {json.dumps({'type': 'status', 'message': 'Running fast OCR'})}\n\n"
            await asyncio.sleep(0.01)

            if reader is not None:
                ocr_records = reader.readtext(image_bytes)
                text_lines = [r[1] for r in ocr_records if r[2] > 0.4]
                
                # Check Edge Framing heuristics
                framing_warning = check_framing_issues(img.height, ocr_records)
                if framing_warning:
                    yield f"data: {json.dumps({'type': 'warning', 'message': framing_warning})}\n\n"
                
                if text_lines:
                    combined_text = ". ".join(text_lines)
                    yield f"data: {json.dumps({'type': 'text', 'message': combined_text})}\n\n"

            # 2. Medium Path: Scene Description with LLM
            yield f"data: {json.dumps({'type': 'status', 'message': 'Analyzing scene'})}\n\n"
            await asyncio.sleep(0.01)
            
            api_key = os.environ.get("GEMINI_API_KEY")
            if api_key:
                model = genai.GenerativeModel('gemini-1.5-flash')
                prompt = "You are an assistant for a visually impaired user. Describe the scene objectively, using present-tense. Be highly concise. Focus on spatial orientation (e.g., 'A blue coffee mug is on the center of the table'). If there are notable objects, mention their relative positions (left, right, center)."
                
                # Call generative API
                response = model.generate_content([prompt, img], stream=True)
                for chunk in response:
                    if chunk.text:
                        yield f"data: {json.dumps({'type': 'scene_chunk', 'text': chunk.text})}\n\n"
            else:
                # Mock streaming generator if no key is set
                yield f"data: {json.dumps({'type': 'scene_chunk', 'text': 'A laptop is in the center '})}\n\n"
                await asyncio.sleep(0.4)
                yield f"data: {json.dumps({'type': 'scene_chunk', 'text': 'and a chair is on your left. '})}\n\n"
                await asyncio.sleep(0.1)
                yield f"data: {json.dumps({'type': 'object', 'label': 'chair', 'position': 'left'})}\n\n"

            yield f"data: {json.dumps({'type': 'done'})}\n\n"

        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


# ═════════════════════════════════════════════════════════════
# Day 7: Scene Description Endpoint (/ai/describe)
#
# User-triggered only (button press). Takes a high-res frame,
# sends to Gemini VLM, returns a one-sentence spatial summary.
# Privacy: Image bytes are NEVER written to disk.
# ═════════════════════════════════════════════════════════════

SCENE_DESCRIBE_PROMPT = """You are a concise spatial assistant for a visually impaired person.
Describe the scene in ONE sentence (max 25 words).
Focus on: what room/space this is, key objects, and their spatial positions (left, right, center, ahead).
Example: "You are in a café with a menu board on the left wall and an empty chair 2 meters ahead."
Do NOT mention image quality, colors the user can't see, or camera angles."""

MOCK_SCENE_DESCRIPTIONS = [
    "You are in a room with a desk ahead and a door on your left.",
    "A living space with a couch on the right and a table in the center.",
    "An office environment with a computer screen ahead and shelves on the left wall.",
    "A hallway stretching ahead with a door on the right side.",
    "A kitchen area with countertops on your left and a window ahead.",
]


@app.post(
    "/ai/describe",
    response_model=SceneDescribeResponse,
    summary="Generate a one-sentence scene description using VLM (user-triggered)",
)
async def describe_scene(request: SceneDescribeRequest):
    """
    Day 7 endpoint: Takes a webcam frame and returns a concise
    spatial scene description. Uses Gemini Vision if API key is
    available, otherwise returns a smart mock.
    
    Privacy: Image is processed entirely in-memory. No temp files.
    """
    start_time = time.time()

    try:
        # Parse base64 image (in-memory only — never written to disk)
        image_data = request.image
        if "," in image_data:
            image_data = image_data.split(",")[1]
        
        image_bytes = base64.b64decode(image_data)
        img = Image.open(io.BytesIO(image_bytes))

        # Try Gemini VLM first
        current_api_key = os.environ.get("GEMINI_API_KEY")
        if current_api_key:
            try:
                model = genai.GenerativeModel('gemini-1.5-flash')
                response = model.generate_content([SCENE_DESCRIBE_PROMPT, img])
                description = response.text.strip()
                processing_time = int((time.time() - start_time) * 1000)

                return SceneDescribeResponse(
                    description=description,
                    processingTimeMs=processing_time,
                    source="gemini",
                )
            except Exception as e:
                print(f"Gemini VLM error, falling back to mock: {e}")

        # ── Smart Mock Fallback ─────────────────────────────
        # Analyze the image dimensions and basic properties to pick
        # a somewhat-relevant mock description
        await asyncio.sleep(1.2)  # Simulate API latency

        # Use image hash to deterministically pick a mock description
        import hashlib
        img_hash = int(hashlib.md5(image_bytes[:1024]).hexdigest(), 16)
        mock_description = MOCK_SCENE_DESCRIPTIONS[img_hash % len(MOCK_SCENE_DESCRIPTIONS)]

        processing_time = int((time.time() - start_time) * 1000)

        return SceneDescribeResponse(
            description=mock_description,
            processingTimeMs=processing_time,
            source="mock",
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Scene description failed: {str(e)}")


# ═════════════════════════════════════════════════════════════
# Day 7: Event-Based WebSocket (/ws/stream)
#
# Refactored from Day 5's raw coordinate stream to priority-
# aware announcements. Each frame now returns:
#   - event: "detection"
#   - objects: raw detection list
#   - announcements: priority-sorted, debounced announcements
#   - audio: pre-synthesized TTS for the top announcement
# ═════════════════════════════════════════════════════════════

@app.websocket("/ws/stream")
async def websocket_stream(websocket: WebSocket):
    await websocket.accept()
    
    # Each WebSocket connection gets its own ContextManager
    # so multiple clients don't interfere with each other's debounce state
    session_ctx = ContextManager()
    
    try:
        while True:
            # Receive frame
            data = await websocket.receive_text()
            if "," in data:
                data = data.split(",")[1]
            image_bytes = base64.b64decode(data)
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            numpy_array = np.array(img)
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=numpy_array)
            
            raw_objects = []
            announcements_data = []
            audio_to_send = None
            
            if detector:
                detection_result = detector.detect(mp_image)
                
                # Build raw detection list
                for detection in detection_result.detections:
                    if not detection.categories:
                        continue
                    label = detection.categories[0].category_name
                    cx = detection.bounding_box.origin_x + detection.bounding_box.width / 2
                    x_norm = cx / img.width
                    
                    raw_objects.append({
                        "label": label,
                        "x": round(x_norm, 3),
                        "y": 0.5,
                    })

                # ── Day 7: ContextManager processes all detections ──
                # Try face recognition for "person" detections
                face_recognize_fn = None
                temp_img_path = None
                
                if HAS_FACE_ENGINE:
                    face_recognize_fn = recognize_face
                    # Save temp image for DeepFace (in-memory would be better
                    # but DeepFace requires a file path)
                    temp_img_path = f"tmp_ws_{uuid.uuid4()}.jpg"
                    has_person = any(d["label"] == "person" for d in raw_objects)
                    if has_person:
                        img.save(temp_img_path)
                
                try:
                    announcements = session_ctx.process_frame_detections(
                        raw_objects,
                        recognize_fn=face_recognize_fn,
                        img_path=temp_img_path,
                    )
                finally:
                    # Privacy: Always delete temp file
                    if temp_img_path and os.path.exists(temp_img_path):
                        os.remove(temp_img_path)

                # Convert announcements to dicts for JSON
                for ann in announcements:
                    announcements_data.append({
                        "label": ann.label,
                        "text": ann.text,
                        "x": ann.x,
                        "priority": ann.priority,
                        "haptic": ann.haptic,
                        "interrupt": ann.interrupt,
                    })

                # Synthesize TTS audio for the highest-priority announcement
                if announcements:
                    top = announcements[0]
                    try:
                        audio_b64 = synthesize_audio_b64(top.text)
                        audio_to_send = {
                            "label": top.label,
                            "text": top.text,
                            "x": top.x,
                            "priority": top.priority,
                            "audio_b64": audio_b64,
                        }
                    except Exception as e:
                        print(f"TTS Error: {e}")
            
            # ── Send event-based message ────────────────────────
            await websocket.send_json({
                "event": "detection",
                "objects": raw_objects,
                "announcements": announcements_data,
                "audio": audio_to_send,
            })
            
    except WebSocketDisconnect:
        print("Client disconnected from WebSocket stream")
    except Exception as e:
        print(f"WebSocket processing error: {e}")

# ─── Preferences Endpoints (Stubs) ─────────────────────────

# In-memory store for now; will connect to Prisma on Day 4
_mock_preferences = UserPreferences(
    id="default-user",
    email="user@visionassist.app",
    name="Default User",
    highContrast=False,
    highContrastScheme="yellow",
    speechRate=1.0,
    preferredVoice="en-US",
    privacyMode=False,
)


@app.get(
    "/preferences",
    response_model=UserPreferences,
    summary="Get current user preferences",
)
async def get_preferences():
    return _mock_preferences


@app.put(
    "/preferences",
    response_model=UserPreferences,
    summary="Update user preferences",
)
async def update_preferences(update: UserPreferencesUpdateRequest):
    global _mock_preferences

    data = _mock_preferences.model_dump(by_alias=True)
    update_data = update.model_dump(by_alias=True, exclude_none=True)
    data.update(update_data)
    _mock_preferences = UserPreferences(**data)

    return _mock_preferences


# ─── Emergency Contact ──────────────────────────────────────

@app.post(
    "/api/emergency/register",
    response_model=EmergencyContactResponse,
    summary="Register a new emergency contact and notify them via SMS",
)
async def register_emergency_contact(request: EmergencyContactRequest):
    db_path = os.path.join(os.path.dirname(__file__), "db.json")
    
    # 1. Persistent Storage
    if not os.path.exists(db_path):
        with open(db_path, "w") as f:
            json.dump({"emergency_contacts": []}, f)
            
    with open(db_path, "r") as f:
        try:
            db_data = json.load(f)
        except Exception:
            db_data = {"emergency_contacts": []}
            
    if "emergency_contacts" not in db_data:
        db_data["emergency_contacts"] = []
        
    contact_id = str(uuid.uuid4())
    contact_record = {
        "id": contact_id,
        "name": request.name,
        "phone": request.phone,
        "relation": request.relation,
        "user_location": request.user_location.model_dump() if request.user_location else None
    }
    
    db_data["emergency_contacts"].append(contact_record)
    
    with open(db_path, "w") as f:
        json.dump(db_data, f, indent=4)
        
    # 2. Prepare SMS message
    message_body = f"EMERGENCY ALERT: {request.name} has added you as their Guardian on EchoWalk Pro."
    if request.user_location:
        lat = request.user_location.lat
        lng = request.user_location.lng
        message_body += f" Live Telemetry: https://maps.google.com/?q={lat},{lng}"
        
    # 3. Send SMS Integration & Fallback
    sms_sent = False
    try:
        account_sid = os.environ.get("TWILIO_ACCOUNT_SID")
        auth_token = os.environ.get("TWILIO_AUTH_TOKEN")
        twilio_phone = os.environ.get("TWILIO_PHONE_NUMBER")
        
        if account_sid and auth_token and twilio_phone:
            client = Client(account_sid, auth_token)
            client.messages.create(
                body=message_body,
                from_=twilio_phone,
                to=request.phone
            )
            sms_sent = True
        else:
            raise ValueError("Missing Twilio credentials in environment variables")
    except Exception as e:
        print(f"[MOCK SMS SENT TO {request.phone}]: {message_body}")
        sms_sent = False
        
    return EmergencyContactResponse(
        success=True,
        contactId=contact_id,
        smsSent=sms_sent,
        message="Emergency contact registered successfully."
    )


# ─── Root ───────────────────────────────────────────────────

@app.get("/")
async def root():
    return {
        "service": "Echowalk AI Service",
        "version": "0.7.0",
        "day": 7,
        "features": [
            "object_detection",
            "face_recognition",
            "scene_description",
            "priority_audio",
            "smart_debounce",
        ],
        "docs": "/docs",
    }
