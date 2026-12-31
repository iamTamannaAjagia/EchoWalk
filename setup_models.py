import os
import requests
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

MODEL_URL = "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/efficientdet_lite0.tflite"
# Note: Google changed their storage URLs for tflite models sometimes. Let's use mediapipe's official mirror.
# Actually mediapipe models are hosted at: https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite
MODEL_PATH = "models/efficientdet_lite0.tflite"

def download_model():
    if not os.path.exists(MODEL_PATH):
        logger.info(f"Downloading {MODEL_PATH}...")
        os.makedirs("models", exist_ok=True)
        # Alternate URL if the first fails: "https://storage.googleapis.com/mediapipe-tasks/object_detector/efficientdet_lite0_uint8.tflite"
        url = "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite"
        
        try:
            response = requests.get(url)
            response.raise_for_status()
            with open(MODEL_PATH, "wb") as f:
                f.write(response.content)
            logger.info("Download complete.")
        except Exception as e:
            logger.error(f"Failed to download model: {e}")
            raise e
    else:
        logger.info("Model already exists. Skipping download.")

if __name__ == "__main__":
    download_model()
