"""
VisionAssist — Pydantic Models (mirrors TypeScript interfaces exactly)
"""

from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


# ─── Enums ──────────────────────────────────────────────────

class SpatialPosition(str, Enum):
    LEFT = "LEFT"
    CENTER = "CENTER"
    RIGHT = "RIGHT"


class SourceType(str, Enum):
    OBJECT_DETECTION = "object_detection"
    OCR = "ocr"
    SCENE_DESCRIPTION = "scene_description"
    COMBINED = "combined"


class Lighting(str, Enum):
    BRIGHT = "bright"
    DIM = "dim"
    DARK = "dark"
    MIXED = "mixed"


class HealthStatusLevel(str, Enum):
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    UNHEALTHY = "unhealthy"


# ─── Object Detection ──────────────────────────────────────

class DetectedObject(BaseModel):
    label: str
    confidence: float = Field(ge=0, le=1)
    bounding_box: list[float] = Field(alias="boundingBox", min_length=4, max_length=4)
    spatial_position: SpatialPosition = Field(alias="spatialPosition")
    spatial_description: str = Field(alias="spatialDescription")

    model_config = {"populate_by_name": True}


# ─── OCR ────────────────────────────────────────────────────

class OCRResult(BaseModel):
    raw_text: str = Field(alias="rawText")
    cleaned_text: str = Field(alias="cleanedText")
    confidence: float = Field(ge=0, le=1)
    detected_language: str = Field(alias="detectedLanguage")

    model_config = {"populate_by_name": True}


# ─── Scene Description ─────────────────────────────────────

class SceneDescription(BaseModel):
    summary: str
    environment: str
    lighting: Lighting
    people_count: int = Field(ge=0, alias="peopleCount")

    model_config = {"populate_by_name": True}


# ─── Image Processing ──────────────────────────────────────

class ImageProcessingRequest(BaseModel):
    image_data: str = Field(alias="imageData")
    mime_type: str = Field(alias="mimeType")
    include_ocr: bool = Field(default=True, alias="includeOCR")
    include_scene_description: bool = Field(default=True, alias="includeSceneDescription")
    privacy_mode: bool = Field(default=False, alias="privacyMode")

    model_config = {"populate_by_name": True}


class ImageProcessingResponse(BaseModel):
    request_id: str = Field(alias="requestId")
    success: bool
    timestamp: str
    processing_time_ms: int = Field(alias="processingTimeMs")
    objects: list[DetectedObject]
    ocr_result: Optional[OCRResult] = Field(default=None, alias="ocrResult")
    scene_description: Optional[SceneDescription] = Field(default=None, alias="sceneDescription")
    narration: str

    model_config = {"populate_by_name": True}


# ─── Health Check ───────────────────────────────────────────

class HealthStatus(BaseModel):
    healthy: bool
    message: str
    response_time_ms: float = Field(alias="responseTimeMs")

    model_config = {"populate_by_name": True}


class HealthCheckResponse(BaseModel):
    status: HealthStatusLevel
    uptime_seconds: float = Field(alias="uptimeSeconds")
    timestamp: str
    services: dict[str, HealthStatus]

    model_config = {"populate_by_name": True}


# ─── User Preferences ──────────────────────────────────────

class UserPreferences(BaseModel):
    id: str
    email: str
    name: Optional[str] = None
    high_contrast: bool = Field(default=False, alias="highContrast")
    high_contrast_scheme: str = Field(default="yellow", alias="highContrastScheme")
    speech_rate: float = Field(default=1.0, alias="speechRate")
    preferred_voice: str = Field(default="en-US", alias="preferredVoice")
    privacy_mode: bool = Field(default=False, alias="privacyMode")

    model_config = {"populate_by_name": True}


class UserPreferencesUpdateRequest(BaseModel):
    high_contrast: Optional[bool] = Field(default=None, alias="highContrast")
    high_contrast_scheme: Optional[str] = Field(default=None, alias="highContrastScheme")
    speech_rate: Optional[float] = Field(default=None, alias="speechRate")
    preferred_voice: Optional[str] = Field(default=None, alias="preferredVoice")
    privacy_mode: Optional[bool] = Field(default=None, alias="privacyMode")

    model_config = {"populate_by_name": True}


# ─── Day 7: Scene Description ──────────────────────────────

class SceneDescribeRequest(BaseModel):
    """Request payload for /ai/describe — takes a base64 frame."""
    image: str  # Base64 data URL or raw base64 from webcam


class SceneDescribeResponse(BaseModel):
    """Response from /ai/describe — one-sentence scene summary."""
    description: str
    processing_time_ms: int = Field(alias="processingTimeMs")
    source: str = "gemini"  # "gemini" or "mock"

    model_config = {"populate_by_name": True}


class AnnouncementModel(BaseModel):
    """A single priority-aware announcement sent via WebSocket."""
    label: str
    text: str
    x: float = Field(ge=0, le=1)
    priority: int = Field(ge=1, le=3)
    haptic: list[int] = Field(default_factory=lambda: [40])
    interrupt: bool = False

    model_config = {"populate_by_name": True}


# ─── Emergency Contact (Phase 3) ───────────────────────────

class UserLocation(BaseModel):
    lat: float
    lng: float


class EmergencyContactRequest(BaseModel):
    name: str
    phone: str
    relation: str
    user_location: Optional[UserLocation] = Field(default=None, alias="userLocation")

    model_config = {"populate_by_name": True}


class EmergencyContactResponse(BaseModel):
    success: bool
    contact_id: str = Field(alias="contactId")
    sms_sent: bool = Field(alias="smsSent")
    message: str

    model_config = {"populate_by_name": True}


# ─── API Error ──────────────────────────────────────────────

class ApiError(BaseModel):
    code: int
    message: str
    details: Optional[str] = None
