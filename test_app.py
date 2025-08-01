import os
import cadquery as cq
from app import save_model, MODEL_STATE_FILE, MODEL_VIEW_FILE

def test_model_creation():
    """
    Tests the core CadQuery model creation and export logic.
    """
    print("--- Running Test: Model Creation ---")

    # 1. Define a test object
    test_box = cq.Workplane("XY").box(5, 5, 5)

    # 2. Use the save_model function from the app
    print(f"Saving test model...")
    save_model(test_box)

    # 3. Verify that the files were created
    print("Verifying file creation...")
    if not os.path.exists(MODEL_STATE_FILE):
        raise FileNotFoundError(f"State file not found: {MODEL_STATE_FILE}")
    if not os.path.exists(MODEL_VIEW_FILE):
        raise FileNotFoundError(f"View file not found: {MODEL_VIEW_FILE}")

    # 4. Verify that the files have content
    state_size = os.path.getsize(MODEL_STATE_FILE)
    view_size = os.path.getsize(MODEL_VIEW_FILE)

    if state_size == 0:
        raise ValueError(f"State file is empty: {MODEL_STATE_FILE}")
    if view_size == 0:
        raise ValueError(f"View file is empty: {MODEL_VIEW_FILE}")

    print(f"State file size: {state_size} bytes")
    print(f"View file size: {view_size} bytes")

    print("--- Test Passed ---")

if __name__ == "__main__":
    test_model_creation()
