"""
Echowalk — Day 7: Context Manager
Priority-based announcement engine with smart debouncing.

Audio Hierarchy:
  P1 (CRITICAL): Obstacles/Vehicles — interrupt ALL audio immediately
  P2 (SOCIAL):   Recognized faces   — interrupt INFO only
  P3 (INFO):     General objects     — never interrupts
"""

import time
from dataclasses import dataclass, field
from enum import IntEnum
from typing import Optional


# ─── Priority Tiers ─────────────────────────────────────────

class AudioPriority(IntEnum):
    CRITICAL = 1   # Hazards — cars, stairs, bikes
    SOCIAL   = 2   # Face ID — recognized people
    INFO     = 3   # General objects — chairs, cups


# ─── Hazard & Category Maps ────────────────────────────────

HAZARD_LABELS = frozenset({
    "car", "truck", "bus", "bicycle", "motorcycle",
    "fire hydrant", "stop sign", "dog", "cat",
    "train", "boat", "traffic light",
})

SOCIAL_LABELS = frozenset({
    "person",
})

# Labels that are too noisy to announce (background clutter)
IGNORE_LABELS = frozenset({
    "potted plant", "vase", "teddy bear",
    "sports ball", "frisbee", "kite",
})

# ─── Haptic Patterns ───────────────────────────────────────
# Pattern: [vibrate_ms, pause_ms, vibrate_ms, ...]

HAPTIC_PATTERNS = {
    AudioPriority.CRITICAL: [200, 100, 200, 100, 200],  # urgent triple-pulse
    AudioPriority.SOCIAL:   [80, 60, 80],                 # friendly double-tap
    AudioPriority.INFO:     [40],                          # subtle single tap
}


# ─── Spatial Text Helpers ───────────────────────────────────

def get_spatial_direction(x_norm: float) -> str:
    """Convert normalized X (0.0–1.0) to a human direction."""
    if x_norm < 0.33:
        return "on your left"
    elif x_norm > 0.66:
        return "on your right"
    else:
        return "ahead"


def get_distance_hint(bbox_height_ratio: float) -> str:
    """Rough distance estimate from bounding box height ratio."""
    if bbox_height_ratio > 0.6:
        return "very close"
    elif bbox_height_ratio > 0.3:
        return "nearby"
    else:
        return ""


# ─── Announcement Data ─────────────────────────────────────

@dataclass
class Announcement:
    """A single audio announcement to send to the frontend."""
    label: str
    text: str
    x: float
    priority: int
    haptic: list[int]
    interrupt: bool = False


# ─── Context Manager (The Brain) ───────────────────────────

class ContextManager:
    """
    Stateful engine that decides WHAT to say and WHEN.
    
    Rules:
    1. Each label has a 30-second "silence window" — once announced,
       it won't be repeated until 30s have passed.
    2. Position changes > 0.25 in normalized X reset the silence window
       (e.g., person moved from left to right).
    3. CRITICAL labels always interrupt current audio.
    4. SOCIAL labels only interrupt INFO-level audio.
    5. INFO labels never interrupt anything.
    """

    SILENCE_WINDOW_S = 30.0        # Don't repeat same label for 30 seconds
    POSITION_CHANGE_THRESHOLD = 0.25  # Reset silence if position shifts this much

    def __init__(self):
        # label -> (last_announced_time, last_x_position)
        self._announced: dict[str, tuple[float, float]] = {}
        # Track what priority is currently "playing" on the frontend
        self._current_priority: AudioPriority = AudioPriority.INFO

    def classify_priority(self, label: str) -> AudioPriority:
        """Classify a detection label into a priority tier."""
        if label in HAZARD_LABELS:
            return AudioPriority.CRITICAL
        elif label in SOCIAL_LABELS:
            return AudioPriority.SOCIAL
        else:
            return AudioPriority.INFO

    def should_announce(
        self,
        label: str,
        x_norm: float,
        person_name: Optional[str] = None,
    ) -> Optional[Announcement]:
        """
        Determine if this detection should generate an audio announcement.
        
        Returns an Announcement if it should be spoken, or None if it should
        be silently dropped (debounced).
        
        Args:
            label: Detection label from MediaPipe (e.g., "car", "person")
            x_norm: Normalized X position (0.0 = left, 1.0 = right)
            person_name: If face recognition matched, the person's name
        """
        # Skip noisy background objects
        if label in IGNORE_LABELS:
            return None

        now = time.time()
        priority = self.classify_priority(label)

        # Use person_name as the dedup key if available
        dedup_key = person_name if person_name else label

        # ── Check silence window ────────────────────────────
        if dedup_key in self._announced:
            last_time, last_x = self._announced[dedup_key]
            time_elapsed = now - last_time
            position_shift = abs(x_norm - last_x)

            # Still within silence window AND position hasn't changed much
            if time_elapsed < self.SILENCE_WINDOW_S and position_shift < self.POSITION_CHANGE_THRESHOLD:
                # Exception: CRITICAL labels have a shorter cooldown (5s)
                if priority == AudioPriority.CRITICAL and time_elapsed > 5.0:
                    pass  # Allow re-announcement for hazards after 5s
                else:
                    return None  # Debounced — stay silent

        # ── Build announcement text ─────────────────────────
        direction = get_spatial_direction(x_norm)

        if priority == AudioPriority.CRITICAL:
            text = f"Caution, {label} {direction}"
            interrupt = True
        elif person_name:
            text = f"{person_name} is {direction}"
            interrupt = False
        elif label == "person":
            text = f"Person {direction}"
            interrupt = False
        else:
            text = f"{label} {direction}"
            interrupt = False

        # ── Record this announcement ────────────────────────
        self._announced[dedup_key] = (now, x_norm)

        return Announcement(
            label=dedup_key,
            text=text,
            x=x_norm,
            priority=int(priority),
            haptic=HAPTIC_PATTERNS.get(priority, [40]),
            interrupt=interrupt,
        )

    def process_frame_detections(
        self,
        detections: list[dict],
        recognize_fn=None,
        img_path: Optional[str] = None,
    ) -> list[Announcement]:
        """
        Process all detections from a single frame and return
        a sorted list of announcements (highest priority first).
        
        Args:
            detections: List of {"label": str, "x": float, "y": float}
            recognize_fn: Optional face recognition function
            img_path: Path to temp image for face recognition
        """
        announcements: list[Announcement] = []
        has_person = any(d["label"] == "person" for d in detections)

        # Try face recognition if there's a person in frame
        person_name = None
        if has_person and recognize_fn and img_path:
            try:
                person_name = recognize_fn(img_path)
            except Exception as e:
                print(f"Face recognition error: {e}")

        for det in detections:
            label = det["label"]
            x_norm = det.get("x", 0.5)

            # If this is a "person" detection and we recognized a face
            name = person_name if label == "person" else None

            announcement = self.should_announce(label, x_norm, person_name=name)
            if announcement:
                announcements.append(announcement)

        # Sort by priority (CRITICAL first)
        announcements.sort(key=lambda a: a.priority)

        return announcements

    def reset(self):
        """Clear all announcement history (e.g., when user changes scene)."""
        self._announced.clear()
        self._current_priority = AudioPriority.INFO
